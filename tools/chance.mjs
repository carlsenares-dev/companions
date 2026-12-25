import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
const t0 = Date.now(), at = what => console.log(`--- ${what} at ${((Date.now() - t0) / 1000).toFixed(1)} s`);
for (const [name, more] of [['day-30', '{"wild":false}'], ['wild-8', '{"wild":true}']]) { const got = spawnSync(process.execPath, [fileURLToPath(new URL('./one-day.mjs', import.meta.url)), name, '0', more], { encoding: 'utf8' }); console.log(got.stdout.trimEnd(), got.stderr.slice(0, 600)); at(name); }
const { days } = await import('./day.mjs');
days(100, 4000, { wild: false, time: 60000, show: 3 }); at('days');
days(100, 4000, { wild: true, name: 'wild', time: 30000, show: 3 }); at('wild');
