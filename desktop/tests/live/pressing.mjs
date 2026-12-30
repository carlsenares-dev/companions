// What becomes of a press when something of ours that isn't a companion takes it, on a real Mac and a real Windows computer: a
// measurement. The first try matters most: does somebody who types in another window notice when it is pressed and dragged?
// presses.mjs says what is tried, pressed.mjs what the numbers mean, pressing-page.js is the box that takes the presses.
//
//   node desktop/tests/live/pressing.mjs --into <checkout>
//   node desktop/tests/live/pressing.mjs --app <Companions.app | companions.exe> [--only T1,T6] [--note <text>] [--out <folder>] --take-the-screen
//
// --into puts the box into a checkout of its own (`git worktree add`), so the app people install has nothing for it; never into
// this one. Then that is built as the live test's app is (`--config tests/live/build.json`), and the second line tries it.
//
// It moves the pointer, presses, types and opens windows, under twelve minutes long, so on a computer in use it runs only
// with --take-the-screen (a CI runner has CI=true), and nobody may touch mouse or keyboard meanwhile. On macOS the program it
// is started from needs "Accessibility" in the system's settings; without it the table says so. On a machine of GitHub's, and
// only there, Windows shows everything at 150 % for a moment at the end. At GitHub: Actions > Long random runs, the kind press.
//
// Nothing here can fail but the app or this script: exit code 1 then, and the table has what was tried until then.
import fs from 'node:fs';
import path from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';
import { refuse } from '../../../tools/soak/options.mjs';
import { startApp } from './app.mjs';
import { NotTested } from './driving.mjs';
import { report } from './pressed.mjs';
import { TRIES, tryPresses } from './presses.mjs';
import { begin, end, lentOut, system } from './unattended.mjs';
import { openHelper } from './windows.mjs';

const HERE = path.resolve(import.meta.dirname, '../../..'), MINUTE = 60000, STARTED = Date.now();
const LAST = 9.5 * MINUTE, ALL = 11.5 * MINUTE;                   // no other try begins after the first; at the second it ends, whatever goes on
const usage = `node desktop/tests/live/pressing.mjs --app <the built app> [--only ${TRIES.slice(0, 2)}] [--note <text>] [--out <folder>] --take-the-screen, or --into <a checkout made for it>`;

if (process.argv[2] === '--into') {
  try { console.log(`${into(process.argv[3])} has the box now.`); } catch (e) { refuse(e.message, usage); }
  process.exit(0);
}
// The box in the weather's place, and one line in the overlay's page that asks it first. Once more changes nothing.
function into(folder) {
  if (!folder) throw new Error('--into which checkout?');
  const root = fs.realpathSync(folder), page = path.join(root, 'desktop/app/overlay.js');
  if (root === fs.realpathSync(HERE)) throw new Error('Not into this checkout: the box would be in the app people install. Give a checkout made for it (git worktree add).');
  const at = 'async function hostEvent(event) {\n', line = '  if (globalThis.pressing?.(event)) return;\n', text = fs.readFileSync(page, 'utf8').replaceAll('\r\n', '\n');
  if (text.split(at).length !== 2) throw new Error(`${page} has no place where the box could hear of the test: "${at.trim()}" is not there once`);
  if (!text.includes(at + line)) fs.writeFileSync(page, text.replace(at, at + line));
  fs.copyFileSync(path.join(import.meta.dirname, 'pressing-page.js'), path.join(root, 'engine/weather/index.js'));
  return root;
}

const run = begin({ name: 'companions-pressing', usage, takes: { only: 'list', note: 'text' }, does: () => 'moves the pointer, presses, types and opens windows, for up to twelve minutes' });
const { only = TRIES, note } = run.options, about = [...run.about, ...(note ? [note] : [])], folder = path.join(run.tmp, 'app');
if (only.some(id => !TRIES.includes(id))) refuse(`--only takes ${TRIES.join(', ')}.`, usage);

const tries = [], helpers = {}, title = `What becomes of a press over something of ours, on ${system}`;
const finish = broke => {
  const log = path.join(folder, 'app.log');
  end(run, { title, broke, findings: [], text: report({ title, about, tries, broke }),
    files: { 'results.json': JSON.stringify({ system, about, broke, tries }, null, 1), ...(fs.existsSync(log) && { 'app.log.jsonl': fs.readFileSync(log, 'utf8') }) },
    outputs: { 'app.output.txt': path.join(folder, 'output.txt') } });
};
// (Whatever holds it up then: the app, the helpers and what is on the screen end with this process.)
const watch = setTimeout(() => { finish(`it was not done after ${ALL / MINUTE} minutes`); process.exit(1); }, ALL);

// Everything on the screen larger than Windows recommends, by so many steps, and helpers that see it so. Only for a machine
// that is thrown away afterwards: it is a setting of the whole system.
async function larger(steps) {
  const why = await helpers.hand.scale(steps), opened = [];
  const back = async () => { for (const h of opened) await h.quit(); await helpers.hand.scale(0); };
  if (why) throw new NotTested(why);
  try {
    await sleep(3000);
    for (let nth = 0; nth < 2; nth++) opened.push(await openHelper(run.tmp, { args: ['per-monitor'] }));
  } catch (e) { await back(); throw e; }
  return { front: opened[0], hand: opened[1], back };
}

let broke = null;
try {
  for (const name of ['front', 'behind', 'hand', 'keys']) helpers[name] = await openHelper(run.tmp);
  const screen = await helpers.hand.screen();
  about.push(`A screen of ${screen.width} x ${screen.height} (scale ${screen.scale})`);
  for (const line of about) console.log(line);
  ({ broke } = await tryPresses({ helpers, screen, only, tries, limit: LAST - (Date.now() - STARTED), clock: { now: Date.now, sleep }, tell: text => console.log(text),
    larger: system === 'Windows' && lentOut() ? larger : null,
    startApp: () => startApp({ program: run.program, folder, flags: 'log,awake,freeze', env: { COMPANIONS_DEBUG_COMPANIONS: 'bit', COMPANIONS_DEBUG_APPS: '0' },
      settings: { 'desktop.hinted': '1', 'desktop.flashingTold': '1', 'desktop.axOffered': 'again', language: 'en', weather: 'snow', 'companion.bit': JSON.stringify({ activity: 'still' }) } }) }));
} catch (e) { broke = e.stack || String(e); } finally { for (const helper of Object.values(helpers)) await helper.quit().catch(() => {}); }
clearTimeout(watch);
finish(broke);
