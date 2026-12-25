// What sitting in a page costs: the finder looks into Chrome with the made-up page of twenty-five pictures, still and
// changing twice a second, with 1, 4 and 8 companions on its lines, on mains and on battery. For each it says how often
// it called the browser and how long it waited for it, both a second (src-tauri/src/system/macos/apps/tests.rs,
// live_costs_of_a_page), for companions as large as the app has them at first. The changing page may cost at most twice the still one.
//   node desktop/tests/lines/costs.mjs [seconds]      (60 for each of the twelve, so a quarter of an hour)
// Only for a Mac nobody works on. What runs it needs the Accessibility permission.
import { execFile, execFileSync } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { BROWSERS, served } from './browsers.mjs';

const DESKTOP = fileURLToPath(new URL('../../', import.meta.url)), MANIFEST = path.join(DESKTOP, 'src-tauri/Cargo.toml');
const TWICE = 2, seconds = process.argv[2] ?? '60';
if (process.platform !== 'darwin' || !process.env.CI) {
  console.error('This opens a browser in front of everything: only on a Mac of a test service (CI=1).');
  process.exit(2);
}
execFileSync(process.execPath, [path.join(DESKTOP, 'scripts/stage.mjs')], { stdio: 'inherit' });
execFileSync('cargo', ['test', '--manifest-path', MANIFEST, '--lib', '--no-run'], { stdio: 'inherit' });
// (Not one that waits for it: the page comes from this process, and a browser that starts slowly asks for it only then.)
const run = env => new Promise(resolve => execFile('cargo', ['test', '--manifest-path', MANIFEST, '--lib', 'live_costs_of_a_page', '--', '--ignored', '--nocapture'],
  { env: { ...process.env, ...env }, encoding: 'utf8' }, (error, stdout, stderr) => resolve({ stdout, stderr })));
const all = {};
for (const now of ['still', 'changing']) {
  const server = await served('changing.html', { now }), browser = await BROWSERS.chrome(server.url);
  try {
    const { stdout, stderr } = await run({ COMPANIONS_AX_WINDOW: String(browser.pid), COMPANIONS_WATCH_SECONDS: seconds, COMPANIONS_SIZE: '3' });
    all[now] = stdout.split('\n').filter(l => l.startsWith('cost ')).map(l => JSON.parse(l.slice(5)));
    if (all[now].length < 6) console.log(`${now}: only ${all[now].length} of 6 measured\n${stdout}\n${stderr}`.slice(0, 4000));
  } finally { await browser.close(); server.close(); }
}
const bad = [], of = c => (c ? `${c.calls.toFixed(1)} calls, ${c.ms.toFixed(2)} ms, ${c.reads} reads` : 'not measured');
console.log(`\nA second, over ${seconds} s each (${all.still[0]?.elements ?? '?'} elements):`);
for (const [k, c] of all.changing.entries()) {
  const still = all.still[k], times = still ? c.ms / still.ms : NaN;
  console.log(`${c.pace}, ${c.sitting} sitting: still ${of(still)}; changing ${of(c)}; ${times.toFixed(1)} times`);
  if (!(times <= TWICE)) bad.push(`${c.pace}, ${c.sitting} sitting: a changing page costs ${times.toFixed(1)} times a still one`);
}
if (all.still.length < 6 || all.changing.length < 6) bad.push('not all of it was measured');
console.log(bad.join('\n') || 'as it should be');
process.exit(bad.length ? 1 : 0);
