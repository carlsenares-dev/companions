// The sizes of both menus, with everything they have for other hosts still in them.
import { spawnSync } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';
const file = 'web/build.mjs', code = readFileSync(file, 'utf8');
for (const [what, text] of [['as they are', code], ['with everything', code.replace('const MENU_WITHOUT = {', 'const MENU_WITHOUT = {}, UNUSED = {')]]) for (const menu of ['new', 'old']) {
  writeFileSync(file, text);
  const { stdout, stderr } = spawnSync(process.execPath, [file, '--menu', menu], { encoding: 'utf8' });
  console.log(`SIZES ${what}, ${menu}:\n${stdout.split('\n').filter(line => /settings sheet|minified|designs|Show me|languages|colors/.test(line)).join('\n')}${stderr}`);
}
writeFileSync(file, code);
