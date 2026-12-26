// The check `behind` with the page's input as it was before: it has to fail there.
import { spawnSync } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';
const file = 'web/embed.js', text = readFileSync(file, 'utf8'), before = text.replace('createBrowserInput({ target: overlay.targets })', 'createBrowserInput({ target: overlay.host })');
if (before === text) throw new Error('There is nothing to put back.');
writeFileSync(file, before);
const { status, stdout, stderr } = spawnSync(process.execPath, ['web/test/sheet.mjs', '--only', 'behind'], { encoding: 'utf8' });
writeFileSync(file, text);
console.log(`${stdout}${stderr}`.split('\n').filter(line => /^(pass|FAIL|all|\d)/.test(line)).join('\n'));
const caught = status !== 0 && /^FAIL {2}behind: a press in the sheet/m.test(stdout);
console.log(caught ? 'as it was before, the check fails' : 'NOT CAUGHT');
process.exitCode = caught ? 0 : 1;
