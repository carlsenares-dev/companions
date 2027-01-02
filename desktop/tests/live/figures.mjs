// What the app needs on a computer that somebody really uses, and that nobody touches meanwhile: memory and processor, with the
// compositor and the whole computer beside them, and the same without the app.
//
//   node desktop/tests/live/figures.mjs --app <Companions.app | companions.exe> --plan check --take-the-screen
//   node desktop/tests/live/figures.mjs --app <Companions.app | companions.exe> --plan first [--out <folder>] --take-the-screen
//
// `check` says in about a minute what can be read on this computer and what is in the way, a line for each, and then
// "ready" or "not ready, because ...". `first` has 5 companions and 20, in Lively without snow, each twice and in mirrored order
// between two turns without the app: about 20 minutes, and up to 20 more when turns have to be played again, or 10 until the computer is calm.
//
// The app has to be built as for the live test (`--config tests/live/build.json`). Which commit it is from says --commit, or the file
// built.json beside it ({ commit, sha256: of its program }, as figures-pack.mjs writes it).
//   --out <folder>     where the results go. The same command again goes on there: blocks that were played to their end stay, the one that
//                      was broken off begins anew. With another build, other screens or another state of the plug it stops instead
//   --seconds <n>      turns with so many seconds counted instead of 120, to see whether everything works. That is no measurement
//
// The folder gets table.md, results.json with every number the table is made of, and turns/ with each turn as soon as it is over. None
// of it, and no line on the screen, has a name of a program, a window, a person or a folder in it. What the app itself writes goes to a temporary folder,
// which is gone at the end, or with the next start when this program was killed.
// Exit code 0 when everything was played, or `check` says "ready"; 2 when it was asked for something that isn't there or may not be; else 1.
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';
import { refuse } from '../../../tools/soak/options.mjs';
import { programOf, startApp } from './app.mjs';
import { leftBehind, playing, readJson, resultsIn } from './figures-play.mjs';
import { aboutCheck, inTheWay, lengthOf, plain, PLANS, ROWS, shortened, TIMES } from './figures-table.mjs';
import { instancesNow, readingOf } from './processes.mjs';
import { begin, speed, system } from './unattended.mjs';
import { HELPER, openHelper } from './windows.mjs';

const NAME = 'companions-figures', NOTE = 'running.json', usage = `node desktop/tests/live/figures.mjs --app <the built app> --plan <check | ${Object.keys(PLANS).join(' | ')}> [--commit <its digits>] [--seconds <n>] [--out <folder>] --take-the-screen`;

// (Only when all of it was written: a pipe can take a moment.)
const last = (text, code) => process.stdout.write(`${text}\n`, () => process.exit(code));
// Whatever goes wrong, no folder and no name is told: only what, and where in these scripts.
function stop(e) {
  console.error(`Stopped: ${plain(e)} (${e.stack?.match(/[\w-]+\.m?js:\d+/)?.[0] ?? 'nobody knows where'})`);
  process.exit(1);
}
process.on('uncaughtException', stop);
process.on('unhandledRejection', stop);

const { options, program, out, tmp } = begin({ name: NAME, usage, takes: { plan: 'text', commit: 'commit', seconds: 'seconds' }, keep: true, told: plain, programOf,
  does: () => 'starts the app again and again for about 20 minutes, in which nobody may touch the computer' });
const checks = options.plan === 'check', plan = PLANS[checks ? 'first' : options.plan];
if (!plan) refuse(`Which plan? check, or ${Object.keys(PLANS).join(', ')}.`, usage);

// ---------- the app, and what ran before ----------
if (!fs.existsSync(program)) refuse('There is no such app.', usage);
const beside = path.dirname(program.match(/^.*?\.app(?=[\\/])/)?.[0] ?? program), sha256 = createHash('sha256').update(fs.readFileSync(program)).digest('hex');
const built = readJson(path.join(beside, 'built.json')), commit = options.commit ?? (built?.sha256 === sha256 ? built.commit : null);

const runs = fs.readdirSync(os.tmpdir()).filter(name => name.startsWith(`${NAME}-run-`)).map(name => path.join(os.tmpdir(), name)).filter(folder => folder !== path.resolve(tmp) && fs.existsSync(path.join(folder, NOTE)));
const left = leftBehind(runs.map(folder => readJson(path.join(folder, NOTE)) ?? {}), instancesNow());
if (left.busy) refuse('Another such measurement goes on. Wait until it is over.', usage);
for (const pid of left.end) { try { process.kill(pid, 'SIGKILL'); } catch { /* it has gone by itself */ } }
for (const folder of runs) fs.rmSync(folder, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
if (left.others) refuse('Companions is running on this computer. Quit it first: two at once would be measured together.', usage);

const tool = { pid: process.pid, at: Date.now() - process.uptime() * 1000 }, noteRun = app => fs.writeFileSync(path.join(tmp, NOTE), JSON.stringify({ tool, app }));
noteRun(null);
// Each start has a folder of its own, and the one of the start before goes.
let starts = 0;
function start(how) {
  fs.rmSync(path.join(tmp, `start-${starts}`), { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
  const app = startApp({ program, folder: path.join(tmp, `start-${++starts}`), ...how });
  noteRun({ pid: app.pid, at: Date.now() });
  return app;
}

// ---------- the computer ----------
// Windows' own answer: 0 off, 1 on, 2 it still decides.
function smartAppControl() {
  if (system !== 'Windows') return null;
  try { return /VerifiedAndReputablePolicyState\s+REG_DWORD\s+0x1\b/.test(execFileSync('reg.exe', ['query', 'HKLM\\SYSTEM\\CurrentControlSet\\Control\\CI\\Policy', '/v', 'VerifiedAndReputablePolicyState'], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] })); } catch { return null; }
}
const smart = smartAppControl(), packed = path.join(beside, HELPER);
if (smart) console.log("· Windows' Smart App Control is on. Nothing here is signed, so Windows may refuse to start it.");
const windows = await openHelper(tmp, { args: ['per-monitor'], quiet: true, ...(fs.existsSync(packed) && { program: packed }) });
const look = await windows.look().catch(e => { throw new Error(`The helper that watches the computer did not start${smart ? ': Smart App Control may be the reason' : ''}. ${plain(e)}`); });
const times = options.seconds ? shortened(options.seconds) : TIMES;
const setup = { system, release: os.release(), arch: os.arch(), chip: os.cpus()[0].model.trim(), cores: os.cpus().length, memory: os.totalmem(), screens: look.screens, power: { ac: look.power.ac, saver: look.power.saver },
  animations: look.animations, app: { sha256, commit }, plan: options.plan, rows: Object.fromEntries(plan.blocks.flatMap(b => b.turns).map(id => [id, ROWS[id]])), times };
const asleep = await windows.awake();
if (asleep) console.log(`· The screen may go off by itself: ${plain(asleep)}.`);

const { prepare, play, glance } = playing({ startApp: start, windows, work: (await windows.screen()).work, rest: () => readingOf(null, { helper: windows }), clock: { now: () => performance.now(), sleep }, cores: setup.cores, perMs: look.perMs,
  speed, tell: text => console.log(text) });
const firstRow = ROWS[plan.blocks[0].turns.find(id => ROWS[id].screens)];

// ---------- check ----------
if (checks) {
  console.log('The app is started once and watched for a minute.');
  const { lines, ready } = aboutCheck({ setup, ...await glance(firstRow) }, plan);
  await windows.quit();
  last(lines.join('\n'), ready ? 0 : 1);
} else await measure();

// ---------- a plan ----------
async function measure() {
  const not = why => { console.error(`Not started: ${why}.`); process.exit(1); };
  const reasons = inTheWay(setup, plan), results = resultsIn(out, setup, plan), { others, open, blocks, note, save } = results;
  if (reasons.length) not(reasons.map(([what]) => what).join('; '));
  if (others.length) not(`the results in the folder ${path.basename(out)} are from ${others.join(', ')}. Name a new one with --out`);
  if (open.length) {
    console.log(`This takes about ${Math.ceil(lengthOf({ blocks: open }, times) / 60000)} minutes, and longer when something has to be played again. Hands off until "Done".`);
    const calm = await prepare(firstRow, times);
    if (!calm.calm) console.log('The computer does not become calm: it begins all the same.');
    results.begin(calm);
    await play({ plan, blocks, setup, note, save });
  }
  await windows.quit();
  last(`\n${results.table()}\nDone. The results are in the folder ${path.basename(out)}.`, 0);
}
