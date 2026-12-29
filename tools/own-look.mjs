// The three looks, one after the other.
import { spawnSync } from 'node:child_process';
for (const [file, env] of [['air'], ['back'], ['back', { WITHOUT: '1' }], ['room']]) { console.log('@look', file, env ? 'without' : ''); spawnSync(process.execPath, [`tools/look-${file}.mjs`], { stdio: 'inherit', env: { ...process.env, ...env } }); }
