const fs = require('fs');
const path = require('path');

// Try to require the obfuscator; if not installed, print a helpful message
let JavaScriptObfuscator;
try {
  JavaScriptObfuscator = require('javascript-obfuscator');
} catch (e) {
  console.error('\nMissing dependency: javascript-obfuscator. Run `npm install` to install devDependencies and try again.');
  process.exit(1);
}

const buildDir = path.join(__dirname, '..', 'build');
const jsDir = path.join(buildDir, 'static', 'js');

function walkDir(dir, callback) {
  fs.readdirSync(dir).forEach((file) => {
    const fp = path.join(dir, file);
    let stat;
    try {
      stat = fs.statSync(fp);
    } catch (e) {
      // File may have been removed by earlier processing (race). Skip it.
      if (e && e.code === 'ENOENT') return;
      throw e;
    }
    if (stat.isDirectory()) {
      walkDir(fp, callback);
    } else {
      callback(fp);
    }
  });
}

if (!fs.existsSync(jsDir)) {
  console.log('No JS build output found at', jsDir, '\nSkipping obfuscation.');
  process.exit(0);
}

const obfuscationOptions = {
  compact: true,
  controlFlowFlattening: false,
  controlFlowFlatteningThreshold: 0.75,
  numbersToExpressions: true,
  simplify: true,
  stringArray: true,
  stringArrayEncoding: ['rc4'],
  stringArrayThreshold: 0.75,
  unicodeEscapeSequence: false,
};

const filesProcessed = [];
walkDir(jsDir, (filePath) => {
  if (!filePath.endsWith('.js')) return;
  if (filePath.endsWith('.map.js')) return;
  // Skip LICENSE or chunk metadata files that are not code
  const base = path.basename(filePath);
  if (base.endsWith('.LICENSE.txt')) return;

  try {
    const code = fs.readFileSync(filePath, 'utf8');
    const obfResult = JavaScriptObfuscator.obfuscate(code, obfuscationOptions);
    const obfCode = obfResult.getObfuscatedCode();

    // Overwrite the file atomically
    const tmp = filePath + '.tmp';
    fs.writeFileSync(tmp, obfCode, 'utf8');
    fs.renameSync(tmp, filePath);

    // Remove source map if present
    const mapFile = filePath + '.map';
    if (fs.existsSync(mapFile)) {
      try { fs.unlinkSync(mapFile); } catch (e) { /* ignore */ }
    }

    filesProcessed.push(filePath);
    console.log('Obfuscated:', filePath);
  } catch (err) {
    console.error('Failed to obfuscate', filePath, err.message);
  }
});

console.log('\nObfuscation complete. Files processed:', filesProcessed.length);
if (filesProcessed.length === 0) process.exit(0);

// Exit 0 for CI to continue; change to non-zero if you want to fail builds when obfuscation fails
process.exit(0);
