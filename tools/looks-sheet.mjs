// The settings sheet of the website with the tab Looks open: its checks, and pictures of it written to the output as text.
import { spawnSync } from 'node:child_process';
import { mkdtempSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';

const from = resolve('web/test/sheet.mjs'), to = resolve('web/test/sheet-looks.mjs'), folder = mkdtempSync(join(tmpdir(), 'sheet-'));
const text = readFileSync(from, 'utf8'), begins = 'const PAGES = {\n';
if (!text.includes(begins)) throw new Error('its pages are written another way');
const kinds = ['hat', 'clothes', 'size'].map(kind => `  ${kind}: async page => { await go(page, 'roster:clawd'); await page.press(at('kind:${kind}')); },\n`).join('');
writeFileSync(to, text.replace(begins, begins + kinds));
const { status } = spawnSync(process.execPath, [to, '--only', 'looks,rows,narrow', '--shots', folder], { stdio: 'inherit' });
for (const name of readdirSync(folder).filter(one => /^(1040x744-light|760x532-light|phone-light|phone-dark)-(looks|hat|clothes)\.png$/.test(one))) {
  console.log(`PICTURE sheet-${name}`);
  for (const line of readFileSync(join(folder, name)).toString('base64').match(/.{1,2000}/g)) console.log(`P:${line}`);
}
process.exitCode = status ?? 1;
