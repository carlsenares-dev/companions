// Takes one mend out at a time and says which tests are red then.
import { readFileSync, writeFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
const at = file => new URL(`../${file}`, import.meta.url);
const WAYS = [
  ['a long name keeps one line', 'tools/menu-css.test.mjs', 'ui/menu/css/frame.js', ['& .stage h1 { min-width: 0; font-size: max(var(--text), min(var(--text-name), var(--name-room) / var(--long) / var(--letter))); line-height: 1.05; letter-spacing: -.02em; overflow-wrap: anywhere; }', '& .stage h1 { font-size: min(var(--text-name), var(--name-room) / var(--long) / var(--letter)); line-height: 1.05; letter-spacing: -.02em; white-space: nowrap; }']],
  ['a long text under the big picture takes its room from the page', 'tools/menu-make.test.mjs', 'ui/menu/css/frame.js', ['& :is(.head, .stage) ~ :is(.notices, .notes) {', '& .head ~ :is(.notices, .notes) {'], ['& :is(.head, .stage) ~ .body {', '& .head ~ .body {']],
  ['the app isn’t told the look', 'desktop/tests/menu-host.test.mjs', 'desktop/app/settings.js', ["tell: look => invoke('settings_look', look)", 'tell() {}']],
  ['nothing is taken out', 'tools/menu-css.test.mjs', 'ui/menu/css/frame.js'],
];
for (const [what, test, file, ...pairs] of WAYS) {
  const before = readFileSync(at(file), 'utf8');
  let now = before;
  for (const [a, b] of pairs) { if (now.split(a).length !== 2) throw new Error(`${file}: ${a}`); now = now.replace(a, () => b); }
  writeFileSync(at(file), now);
  const { stdout } = spawnSync(process.execPath, ['--test', test], { encoding: 'utf8', cwd: new URL('..', import.meta.url), maxBuffer: 1e9 });
  writeFileSync(at(file), before);
  console.log(`RED ${what}: ${stdout.split('\n').filter(line => /^ℹ (pass|fail)|^✖|AssertionError|did not match|expected/.test(line.trim())).join('\n    ')}`);
}
