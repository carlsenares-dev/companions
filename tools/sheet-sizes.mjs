// The sizes of both settings menus, and what is in the file of the new one: each source's share of it, by the source map.
import { spawnSync } from 'node:child_process';
import { readFileSync, readdirSync } from 'node:fs';
import { gzipSync } from 'node:zlib';
const DIGITS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
function numbers(text) {
  const all = []; let value = 0, shift = 0;
  for (const letter of text) { const digit = DIGITS.indexOf(letter); value += (digit & 31) << shift; if (digit & 32) shift += 5; else { all.push(value & 1 ? -(value >> 1) : value >> 1); value = shift = 0; } }
  return all;
}
// Characters of the minified file by source.
function shares(file) {
  const lines = readFileSync(file, 'utf8').split('\n'), map = JSON.parse(readFileSync(file + '.map', 'utf8')), of = new Map();
  let source = 0;
  map.mappings.split(';').forEach((line, n) => {
    let column = 0, from = null;
    const upTo = end => { if (from !== null) { const name = map.sources[source].replace(/^(\.\.\/)+/, ''); of.set(name, (of.get(name) ?? 0) + end - from); } };
    for (const [step, other] of line.split(',').filter(Boolean).map(numbers)) { column += step; upTo(column); source += other ?? 0; from = column; }
    upTo((lines[n] ?? '').length);
  });
  return of;
}
const found = {};
for (const menu of ['new', 'old']) {
  const { stdout, stderr } = spawnSync(process.execPath, ['web/build.mjs', '--menu', menu], { encoding: 'utf8' });
  console.log(`SIZES ${menu}:\n${stdout}${stderr}`);
  const folder = 'web/dist/companions/', file = folder + readdirSync(folder).find(name => /^menu-.*\.js$/.test(name));
  found[menu] = { of: shares(file), packed: gzipSync(readFileSync(file), { level: 9 }).length, long: readFileSync(file).length };
}
const { of, packed, long } = found.new, groups = new Map(), put = (group, n, name) => { const its = groups.get(group) ?? [0, []]; its[0] += n; its[1].push(`${name} ${n}`); groups.set(group, its); };
for (const [name, n] of of) put(found.old.of.has(name) ? 'the menu before has it, too' : name.startsWith('ui/menu/css/') ? 'styles' : name.startsWith('ui/menu/texts/') ? 'texts' : name.startsWith('ui/menu/pages/') ? 'pages' : name.startsWith('ui/menu/') ? 'frame, pictures and parts' : name.startsWith('web/') ? 'the head of the sheet' : 'else', n, name);
console.log(`SHARES of the new menu's file, ${long} minified, ${packed} packed`);
for (const [group, [n, names]] of [...groups].sort((a, b) => b[1][0] - a[1][0])) console.log(`SHARE ${group}: ${n} minified, about ${(n / long * packed / 1000).toFixed(1)} kB packed\n   ${names.sort((a, b) => b.split(' ').at(-1) - a.split(' ').at(-1)).slice(0, 40).join(', ')}`);
const gone = [...found.old.of].filter(([name]) => !of.has(name));
console.log(`SHARE only in the menu before: ${gone.reduce((sum, [, n]) => sum + n, 0)} of ${found.old.long} minified, ${found.old.packed} packed\n   ${gone.sort((a, b) => b[1] - a[1]).map(([name, n]) => `${name} ${n}`).join(', ')}`);
