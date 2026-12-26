// Takes one mend out at a time and says which tests are red then.
import { readFileSync, writeFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
const at = file => new URL(`../${file}`, import.meta.url);
const WAYS = [
  ['the app isn’t told the look', 'desktop/tests/menu-host.test.mjs', 'desktop/app/settings.js', ["tell: look => invoke('settings_look', look)", 'tell: async () => {}']],
  ['the description comes first', 'tools/menu-looks.test.mjs', 'ui/menu/pages/one.js', ["notes: [around.aboutScreen(me), around.maker?.about(me), isTold ? { key: 'about', text: says } : null]", "notes: [isTold ? { key: 'about', text: says } : null, around.aboutScreen(me), around.maker?.about(me)]"]],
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
