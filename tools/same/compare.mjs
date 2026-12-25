// What every companion does on fixed seeds, here and with before.patch taken back: every line that isn't the same.
import { execFileSync, spawn } from 'node:child_process';
import { cpSync, mkdtempSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const newTree = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..'), oldTree = mkdtempSync(path.join(os.tmpdir(), 'before-')), parts = process.argv[2] ?? '3';
for (const dir of ['engine', 'runtime', 'ui', 'preview', 'tools/lib', 'companions', 'i18n', 'package.json']) cpSync(path.join(newTree, dir), path.join(oldTree, dir), { recursive: true });
execFileSync('git', ['apply', '-R', '-p1', path.join(newTree, 'tools/same/before.patch')], { cwd: oldTree, stdio: 'inherit' });
const trace = fileURLToPath(new URL('trace.mjs', import.meta.url));
const lines = (tree, part) => new Promise(resolve => {
  const run = spawn(process.execPath, [trace, tree, `${part}/${parts}`], { stdio: ['ignore', 'pipe', 'inherit'] });
  let out = '';
  run.stdout.on('data', d => { out += d; });
  run.on('close', code => resolve({ code, lines: out.trim().split('\n') }));
});
let same = 0, other = 0, bad = 0;
const kinds = {}, seen = {};
for (let part = 1; part <= Number(parts); part++) {
  const [a, b] = await Promise.all([lines(oldTree, part), lines(newTree, part)]);
  if (a.code || b.code) { bad++; console.log(`part ${part}: ended with ${a.code} and ${b.code}`); }
  for (let i = 0; i < Math.max(a.lines.length, b.lines.length); i++) {
    if (a.lines[i] !== b.lines[i]) { other++; console.log(`OLD ${a.lines[i]}\nNEW ${b.lines[i]}`); continue; }
    same++;
    const kind = a.lines[i].split(' ')[0], had = a.lines[i].split(', ')[2] ?? '';
    kinds[kind] = (kinds[kind] ?? 0) + 1;
    if (/^[a-z+]+$/.test(had)) for (const what of had.split('+')) seen[what] = (seen[what] ?? 0) + 1;
  }
}
console.log(`${same} the same, ${other} not. ${JSON.stringify(kinds)} seen in ${JSON.stringify(seen)}`);
process.exit(other || bad ? 1 : 0);
