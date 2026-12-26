const fs = require('node:fs');
const path = require('node:path');
const { spawnSync } = require('node:child_process');
const parser = require('../frontend/node_modules/@babel/parser');
let count = 0;
function walk(dir) {
  for (const name of fs.readdirSync(dir)) {
    if (['node_modules','build','__pycache__','.git'].includes(name)) continue;
    const file = path.join(dir, name);
    if (fs.statSync(file).isDirectory()) walk(file);
    else if (/\.(js|jsx|mjs|cjs)$/.test(name)) {
      if (dir.startsWith('frontend')) parser.parse(fs.readFileSync(file, 'utf8'), { sourceType: 'unambiguous', plugins: ['jsx'] });
      else if (spawnSync(process.execPath, ['--check', file], { encoding: 'utf8' }).status !== 0) throw new Error(`Syntax check failed: ${file}`);
      count++;
    } else if (name.endsWith('.json')) JSON.parse(fs.readFileSync(file, 'utf8'));
  }
}
for (const dir of ['backend','frontend','scripts','tests','n8n-samples']) walk(dir);
console.log(`Syntax/JSON validation passed (${count} JavaScript files).`);
