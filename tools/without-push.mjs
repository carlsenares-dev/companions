import { spawnSync } from 'node:child_process';
const r = spawnSync(process.execPath, ['--import', './tools/no-push.mjs', '--test', '--test-reporter=tap', '--test-name-pattern=coming up out of its cover', 'tools/skins-bedfight-order.test.mjs'], { encoding: 'utf8' });
if (r.status !== 1 || !r.stdout.includes('the rising body gives a push')) {
  console.error(r.stdout, r.stderr);
  process.exitCode = 1;
} else console.log('The test fails at the push when that is taken out.');
