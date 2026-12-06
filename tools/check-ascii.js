// The game is shared by copy/pasting into a Google Doc, so it must be ASCII-only.
// usage: node tools/check-ascii.js index.html
const fs = require('fs');
const file = process.argv[2];
if (!file) { console.error('usage: node tools/check-ascii.js <file>'); process.exit(2); }
const lines = fs.readFileSync(file, 'utf8').split('\n');
const bad = [];
lines.forEach((l, i) => { if (/[^\x00-\x7F]/.test(l)) bad.push(i + 1); });
if (bad.length) { console.log('Non-ASCII on lines: ' + bad.join(', ')); process.exit(1); }
console.log('OK');
