// What the app needs on a computer that somebody really uses, and that nobody touches meanwhile: memory and processor, with the
// compositor and the whole computer beside them, and the same without the app.
//
//   node desktop/tests/live/figures.mjs --app <Companions.app | companions.exe> --plan check --take-the-screen
//   node desktop/tests/live/figures.mjs --app <Companions.app | companions.exe> --plan <one of them> [--out <folder>] --take-the-screen
//
// `check` says in about a minute what can be read on this computer and what is in the way, a line for each, and then
// "ready" or "not ready, because ...". The plans, each row of them twice and in mirrored order between two turns without the app:
//   first      5 companions and 20, in Lively without snow                                                       about 20 minutes
//   snow       5 in Lively: without snow, in a shower, after an hour of snow                                           35
//   modes      5 in Ambient, Relaxed, Lively and Wild, without snow                                                    40
//   screens    with two screens only: 5 and nobody, 5 and 5, and 5 and nobody while it snows                           40
//   many       10 and 50 in Lively, and 20 in Wild while it snows                                                      45
//   rest       5 in Lively: awake, asleep, hidden ("Hide everyone"), and while the app takes the screen for off        40
// and up to 20 more when turns have to be played again, or 10 until the computer is calm. Each goes into a folder of its own.
//
// The app has to be built as for the live test (`--config tests/live/build.json`). Which commit it is from says --commit, or the file
// built.json beside it ({ commit, sha256: of its program }, as figures-pack.mjs writes it).
//   --out <folder>     where the results go. The same command again goes on there: blocks that were played to their end stay, the one that
//                      was broken off begins anew. With another build, other screens or another state of the plug it stops instead
//   --seconds <n>      turns with fewer seconds counted than the plan has, to see whether everything works. That is no measurement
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
import { clearUp, commitOf, isForTests, ownRun, TOOL } from './figures-own.mjs';
import { playing, playInto, readJson, resultsIn } from './figures-play.mjs';
import { aboutCheck, inTheWay, lengthOf, PLANS, reasonOf, releaseOf, ROWS, shortened, timesOf, Told } from './figures-table.mjs';
import { instancesNow, readingOf } from './processes.mjs';
import { begin, speed, system } from './unattended.mjs';
import { HELPER, openHelper } from './windows.mjs';

const usage = `node desktop/tests/live/figures.mjs --app <the built app> --plan <check | ${Object.keys(PLANS).join(' | ')}> [--commit <its digits>] [--seconds <n>] [--out <folder>] --take-the-screen`;

const own = ownRun({ startApp: how => startApp({ program, ...how }) }), tell = text => { if (!own.isLeaving()) console.log(text); };
// (Only when all of it was written: a pipe can take a moment.)
const last = (text, code) => process.stdout.write(`${text}\n`, () => own.leave(code));
// Whatever goes wrong, no folder and no name is told: only what, in our own words, and where in these scripts. (What fails because the run is being ended is nothing wrong.)
function stop(e) {
  if (own.isLeaving()) return;
  const at = String(e?.stack).split('\n').map(line => line.match(/^\s+at .*?([\w-]+\.mjs):(\d+):\d+\)?$/)).find(found => found && fs.existsSync(path.join(import.meta.dirname, found[1])));
  console.error(`Stopped: ${reasonOf(e)} (${at ? `${at[1]}:${at[2]}` : 'nobody knows where'})`);
  own.leave(1);
}
function interrupted(code) {
  tell('Stopped. One moment: the app is being ended.');
  own.leave(code);
}
process.on('uncaughtException', stop);
process.on('unhandledRejection', stop);

const { options, program, out, tmp } = begin({ name: TOOL, usage, takes: { plan: 'text', commit: 'commit', seconds: 'seconds' }, keep: true, told: reasonOf, programOf, leave: interrupted, clear: own.clear,
  does: ({ plan }) => `starts the app again and again${PLANS[plan] ? ` for about ${Math.round(lengthOf(PLANS[plan], timesOf(PLANS[plan])) / 60000)} minutes` : ''}, in which nobody may touch the computer` });
const checks = options.plan === 'check', plan = PLANS[checks ? 'first' : options.plan];
if (!plan) refuse(`Which plan? check, or ${Object.keys(PLANS).join(', ')}.`, usage);

// ---------- the app, and what ran before ----------
if (!fs.existsSync(program)) refuse('There is no such app.', usage);
const beside = path.dirname(program.match(/^.*?\.app(?=[\\/])/)?.[0] ?? program), { sha256, forTests } = aboutProgram(fs.readFileSync(program));
function aboutProgram(bytes) { return { sha256: createHash('sha256').update(bytes).digest('hex'), forTests: isForTests(program, bytes) }; }
const commit = commitOf(options.commit, readJson(path.join(beside, 'built.json')), sha256);
if (!forTests) refuse('This app is not built for tests: that takes --config tests/live/build.json (desktop/README.md, The live test).', usage);
if (!commit) refuse('Nothing says from which commit this app was built, so nobody would know what was measured. Name it with --commit.', usage);

own.begin(tmp, instancesNow().find(p => p.pid === process.pid));
const left = await clearUp({ own: tmp, tell });
if (left.busy) refuse('Another such measurement goes on. Wait until it is over.', usage);
if (left.others) refuse('Companions is running on this computer. Quit it first: two at once would be measured together.', usage);

// ---------- the computer ----------
// Windows' own answer: 0 off, 1 on, 2 it still decides.
function smartAppControl() {
  if (system !== 'Windows') return null;
  try { return /VerifiedAndReputablePolicyState\s+REG_DWORD\s+0x1\b/.test(execFileSync('reg.exe', ['query', 'HKLM\\SYSTEM\\CurrentControlSet\\Control\\CI\\Policy', '/v', 'VerifiedAndReputablePolicyState'], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] })); } catch { return null; }
}
const smart = smartAppControl(), packed = path.join(beside, HELPER);
if (smart) console.log("· Windows' Smart App Control is on. Nothing here is signed, so Windows may refuse to start it.");
const windows = await openHelper(tmp, { args: ['per-monitor'], quiet: true, ...(fs.existsSync(packed) && { program: packed }) });
own.helper(windows);
const look = await windows.look().catch(e => { throw new Told(`The helper that watches the computer did not start${smart ? ': Smart App Control may be the reason' : ''}. ${reasonOf(e)}`); });
const times = options.seconds ? shortened(options.seconds, timesOf(plan)) : timesOf(plan);
const product = () => { try { return execFileSync('sw_vers', ['-productVersion'], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim(); } catch { return null; } };
const setup = { system, release: releaseOf({ system, release: os.release(), version: os.version(), product: system === 'macOS' ? product() : null }), arch: os.arch(), chip: os.cpus()[0].model.trim(), cores: os.cpus().length, memory: os.totalmem(), screens: look.screens, power: { ac: look.power.ac, saver: look.power.saver },
  animations: look.animations, app: { sha256, commit }, plan: options.plan, rows: Object.fromEntries(plan.blocks.flatMap(b => b.turns).map(id => [id, ROWS[id]])), times };
const asleep = await windows.awake();
if (asleep) console.log(`· The screen may go off by itself: ${reasonOf(asleep)}.`);

const player = playing({ startApp: own.start, windows, work: (await windows.screen()).work, screens: look.screens.length, rest: () => readingOf(null, { helper: windows }), clock: { now: () => performance.now(), wall: Date.now, sleep }, arriving: times, cores: setup.cores, perMs: look.perMs,
  speed, tell });

// ---------- check ----------
if (checks) {
  console.log('The app is started once and watched for a minute.');
  const { lines, ready } = aboutCheck({ setup, ...await player.glance(plan) }, plan);
  last(lines.join('\n'), ready ? 0 : 1);
} else await measure();

// ---------- a plan ----------
async function measure() {
  const not = why => { console.error(`Not started: ${why}.`); return own.leave(1); };
  const reasons = inTheWay(setup, plan), results = resultsIn(out, setup, plan);
  if (reasons.length) return not(reasons.map(([what]) => what).join('; '));
  if (results.others.length) return not(`the results in the folder ${path.basename(out)} are from ${results.others.join(', ')}. Name a new one with --out`);
  await playInto({ results, player, plan, setup, tell });
  last(`\n${results.table()}\nDone. The results are in the folder ${path.basename(out)}.`, 0);
}
