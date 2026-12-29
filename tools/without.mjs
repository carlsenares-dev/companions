// The test of a last blow just above the ground, without what it is for: it is to fail for that.
import { spawnSync } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';
const file = 'engine/abilities/playerbedend.js', was = readFileSync(file, 'utf8'), now = was.replace('if (high < 5) { b.vy = Math.min(b.vy, 0); await feet.lands(g, q); b.on = false; return; }', 'if (high < 5) return;');
if (now === was) throw new Error('Nothing taken out');
for (const [what, text] of [['without', now], ['with', was]]) {
  writeFileSync(file, text);
  const it = spawnSync(process.execPath, ['--test', '--test-reporter=spec', '--test-name-pattern=leaves the ground', 'tools/skins-bedfight.test.mjs'], { encoding: 'utf8' });
  console.log(`@${what} ${it.status}`); console.log(it.stdout.split('\n').filter(l => /✔|✖|Error|expected|actual/.test(l)).slice(0, 8).join('\n'));
}
