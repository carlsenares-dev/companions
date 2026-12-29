// Only for trying: one test again and again.
import { spawnSync } from 'node:child_process';
let red = 0, n = 0;
for (const end = Date.now() + 40 * 60000; n < 100 && Date.now() < end; n++) {
  const began = Date.now(), { status, stdout } = spawnSync('node', ['--test', '--test-reporter=tap', '--test-name-pattern', 'the switch changes the screen', 'desktop/tests/sharp.test.mjs'], { encoding: 'utf8' });
  const says = stdout.split('\n').filter(l => /fine \{|GONE \{/.test(l)).join(' ');
  if (status) red++;
  console.log(`${status ? 'FAIL ' : 'pass '} round ${n}, ${Math.round((Date.now() - began) / 1000)} s: ${says || stdout.slice(-900)}`);
}
console.log(red ? `${red} of ${n} checks failed` : `all ${n} checks passed`);
process.exit(red ? 1 : 0);
