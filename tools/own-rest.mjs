// The strip, the sizes, the sudden steps, the missing parts and the ones that hover, one after the other.
import { spawnSync } from 'node:child_process';
for (const args of [['tools/strip-out.mjs', 'fight-made'], ['tools/own-sizes.mjs'], ['tools/own-jumps.mjs'], ['tools/own-without.mjs'], ['tools/own-high.mjs', '60']]) { const { status } = spawnSync(process.execPath, args, { stdio: 'inherit' }); if (status) { console.log('@rest', args.join(' '), 'ENDED WITH', status); process.exitCode = 1; } }
