// Several counts of fights, one after another (count.mjs).
import { spawnSync } from 'node:child_process';
for (const args of ['--chance 60 --each 6 --minutes 8', '--gods 1 --part 1 --of 4 --minutes 8', '--together 24 --case A', '--equals 8']) {
  console.log(`== ${args}`);
  spawnSync('node', ['tools/fights/count.mjs', ...args.split(' ')], { stdio: 'inherit' });
}
