import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
for (const [name, more] of [['day-30', '{"wild":false}'], ['wild-8', '{"wild":true}'], ['wild-109', '{"wild":true}'], ['day-213', '{"wild":false}'], ['day-351', '{"wild":false}'], ['day-380', '{"wild":false}']]) { const got = spawnSync(process.execPath, [fileURLToPath(new URL('./one-day.mjs', import.meta.url)), name, '0', more], { encoding: 'utf8' }); console.log(got.stdout.trimEnd(), got.stderr.slice(0, 600)); }
