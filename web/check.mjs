// Only for trying: one test again and again.
import { spawnSync } from 'node:child_process';
let red = 0, n = 0;
for (const end = Date.now() + 30 * 60000; n < 100 && Date.now() < end; n++) {
  const { status, stdout } = spawnSync('node', ['--test', '--test-reporter=tap', '--test-name-pattern', 'the switch changes the screen', 'desktop/tests/sharp.test.mjs'], { encoding: 'utf8' });
  const says = stdout.split('\n').filter(l => /fine \{|GONE \{/.test(l)).join(' ').slice(0, 6000);
  if (status) red++;
  if (status) console.log(`FAIL  round ${n}: ${status ? 'RED' : 'ok'} ${says}${status && !says ? stdout.slice(-900) : ''}`);
}
console.log(`${red} of ${n} checks failed`);
process.exit(red ? 1 : 0);
