// What two tests say with the two attacks as they were.
import { copyFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
for (const name of ['ultracode', 'ultrathink']) copyFileSync(`tools/before/${name}.txt`, `engine/abilities/${name}.js`);
spawnSync(process.execPath, ['--test', '--test-name-pattern', 'goes over the head|goes up from wherever', 'tools/ultra-clawd.test.mjs', 'tools/ultra-ultrathink.test.mjs'], { stdio: 'inherit' });
