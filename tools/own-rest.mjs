// The strip and the sizes, one after the other.
import { spawnSync } from 'node:child_process';
for (const args of [['tools/strip-out.mjs', 'fight-made'], ['tools/own-sizes.mjs'], ['tools/own-jumps.mjs']]) spawnSync(process.execPath, args, { stdio: 'inherit' });
