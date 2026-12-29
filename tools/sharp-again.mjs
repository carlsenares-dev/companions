// Only for trying: one test again and again.
import { spawnSync } from 'node:child_process';
let red = 0, n = 0;
for (const end = Date.now() + 30 * 60000; n < 25 && Date.now() < end; n++) {
  const { status, stdout } = spawnSync('node', ['--test', '--test-reporter=tap', '--test-name-pattern', 'the switch changes the screen', 'desktop/tests/sharp.test.mjs'], { encoding: 'utf8' });
  const says = stdout.split('\n').filter(l => /fine \{|GONE \{/.test(l)).join(' ').slice(0, 900);
  if (status) red++;
  console.log(`round ${n}: ${status ? 'RED' : 'ok'} ${says}${status && !says ? stdout.slice(-900) : ''}`);
}
console.log(`${red} of ${n} red`);
process.exit(red ? 1 : 0);
