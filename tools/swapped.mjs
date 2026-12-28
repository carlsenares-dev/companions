// Puts other states of an ability (and of its test) in place, one after the other, and runs the named tests on each.
import { spawnSync } from 'node:child_process';
import { copyFileSync, readFileSync } from 'node:fs';
const at = new URL('./swapped/', import.meta.url);
for (const { title, files, test, only } of JSON.parse(readFileSync(new URL('list.json', at), 'utf8'))) {
  for (const [from, to] of Object.entries(files)) copyFileSync(new URL(from, at), new URL(`../${to}`, import.meta.url));
  console.log(`STATE ${title}`);
  spawnSync(process.execPath, ['--test', ...only ? ['--test-name-pattern', only] : [], test], { stdio: 'inherit' });
}
