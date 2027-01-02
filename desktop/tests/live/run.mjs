// The live test: starts the built app on a real desktop, opens ordinary windows of its own, and
// checks where the companions are from the app's debug log (positions, never pixels).
//
//   node desktop/tests/live/run.mjs --app <Companions.app | companions.exe> [--out <folder>] [--only windows,travel] [--all] --take-the-screen
//
// The app has to be built for it (`--config tests/live/build.json`): with an identity of its own it
// never asks to move to Applications and never meets a copy of Companions someone uses. It gets
// settings, a log and test commands of its own too (app.mjs).
//
// This opens and closes windows, makes one full screen, takes the keyboard focus and moves the pointer for a few
// minutes, so on a computer in use it only runs when told so (--take-the-screen; a CI runner has
// CI=true). Needs Node 22+, and on macOS Xcode's command line tools; no packages.
//
// Parts (--only): start, made, unseen, unsaved, files, own, windows, free, dock (macOS), taskbar (Windows), screen, travel, clicks, snow, modes, life,
// picture, rest.
// Each starts the app afresh (made: four times, files and own: three times, modes: twice, each with what the one before left). Prints a line per check and writes results.json, report.md,
// each part's app.log and, for failed checks, a picture of the screen with whatever is on it to --out: a new or
// an empty folder, or one from an earlier run. Exit code 1 on a failure, and with --all also when something
// could not be tested: for a computer that is known to manage everything. (What a computer can't show whatever the app does is
// "not judged", and fails nothing.) The checks themselves are in checks.mjs.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';
import { freshFolder } from '../../../tools/lib/out-folder.mjs';
import { decodePng } from '../../../web/test/png.mjs';
import { programOf, startApp } from './app.mjs';
import { allDesigns, castOf, CORNERS, designOf, RIBBONS, writeApp, writePicture, writeSkin } from './cast.mjs';
import { liveTest, PARTS } from './checks.mjs';
import { listeningPages } from './pages.mjs';
import { placesIn } from './places.mjs';
import { lentOut } from './unattended.mjs';
import { openHelper } from './windows.mjs';
import { cardHere, paintedHere } from './painted.mjs';
import { look, rowsUnder, take } from './picture.mjs';

const arg = name => { const i = process.argv.indexOf(name); return i > 0 ? process.argv[i + 1] : null; };
const stop = why => { console.error(why); process.exit(2); };
const system = process.platform === 'darwin' ? 'macOS' : 'Windows', GITHUB = Boolean(process.env.GITHUB_ACTIONS);
if (!arg('--app')) stop('Usage: node desktop/tests/live/run.mjs --app <the built app> [--out <folder>] [--only <parts>] [--all] --take-the-screen');
if (!process.env.CI && !process.argv.includes('--take-the-screen')) {
  stop('This opens windows, goes full screen, takes the focus and moves the pointer for a few minutes. Add --take-the-screen to run it on this computer.');
}
const only = arg('--only')?.split(',').map(s => s.trim()) ?? PARTS, unknown = only.filter(part => !PARTS.includes(part));
if (unknown.length) stop(`No such part: ${unknown.join(', ')} (${PARTS.join(', ')})`);
let program, OUT;
try {
  program = programOf(arg('--app'));
  OUT = freshFolder(arg('--out') || path.join(os.tmpdir(), 'companions-live'));
} catch (e) { stop(e.message); }
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'companions-live-test-'));

const MARKS = { pass: '✅', FAIL: '❌', 'not tested': '⚠️ not tested', 'not judged': '➖ not judged' };
function result({ part, name, status, detail }) {
  console.log(`${status.padEnd(10)}  ${part}: ${name}${detail ? `  (${detail})` : ''}`);
  if (GITHUB && status !== 'pass') console.log(`::${status === 'FAIL' ? 'error' : 'warning'} title=Live test on ${system}, ${status}::${part}: ${name}: ${detail.replaceAll('\n', ' ')}`);
}
const note = text => console.log(`note        ${text}`);
// What the part `files` sees of the system's window for saving and does to it, with the time.
const trace = text => fs.appendFileSync(path.join(OUT, 'files', 'saving.log'), `${new Date().toISOString()}  ${text}\n`);

// A picture of the screen for a failed check, one each. Where the first can't be taken, no other is
// tried: each could wait for a question on the screen that nobody answers.
const pictured = new Set();
let noPictures = false;
function picture(part, name) {
  const file = path.join(OUT, 'pictures', `${part}-${name.replace(/[^a-z0-9]+/gi, '-').slice(0, 60)}.png`);
  if (noPictures || pictured.has(file)) return;
  pictured.add(file);
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const problem = take(file);
  if (problem) { noPictures = true; note(`no pictures of failed checks: ${problem}`); }
}
// Whether a picture of the screen shows the test's window and a companion, and where only that is missing, whether this computer
// shows anything of the kind (`painted`).
async function tryPicture({ window, id, body }) {
  const file = path.join(tmp, 'try.png'), problem = take(file), seen = problem ? { why: problem } : look(file, { width: screen.width, frame: window.frame, body, colors: colorsOf(id) });
  return seen.window && !seen.companion && system === 'macOS' ? { ...seen, painted: await paintedHere(tmp, card.off) } : seen;
}
const colorsOf = id => Object.values(designOf(id).body.palette ?? {}).map(c => [1, 3, 5].map(i => parseInt(c.slice(i, i + 2), 16)));
// How close it stands to the edge it is on, by a picture that is kept: rowsUnder() in picture.mjs.
function underFeet({ id, body, edge, as }) {
  const file = path.join(OUT, 'pictures', `feet-${as}.png`);
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const why = take(file);
  return why ? { why } : rowsUnder(decodePng(fs.readFileSync(file)), { body, edge, colors: colorsOf(id) });
}

// (Its real name: macOS says that one of a folder. And somebody's own documents are left alone: how macOS is answered there
// holds from then on, for whoever started this. It would ask about the other usual folders, too, so nobody looks there.)
const home = (...folder) => path.join(os.homedir(), ...folder);
const places = placesIn(path.join(fs.realpathSync.native(tmp), 'saved'), {
  documents: system === 'macOS' && lentOut() ? home('Documents') : null,
  usual: system === 'macOS' ? [] : [home('Documents'), home('Desktop'), home('Downloads'), home()],
});
// (On macOS nobody can ask a page of the app.)
const pages = system === 'Windows' ? listeningPages({ program: lentOut() ? program : null }) : null;
// Nothing of a run stays behind, also after Ctrl-C: the app is ended by app.mjs, and the test's windows go when the pipe to their
// helper closes. (A folder that is still locked couldn't be taken away.)
process.once('exit', () => { try { pages?.end(); } catch { /* a web view still has it open */ } });
process.once('exit', () => { try { places.end(); fs.rmSync(tmp, { recursive: true, force: true }); } catch { /* somebody still has it open */ } });
for (const [signal, number] of [['SIGHUP', 1], ['SIGINT', 2], ['SIGTERM', 15]]) process.once(signal, () => process.exit(128 + number));
let windows, screen, card = null, done = { results: [], notes: [] };
const results = [];
try {
  windows = await openHelper(tmp, system === 'Windows' ? { args: ['per-monitor'] } : {});   // (the part `taskbar` changes the scale)
  screen = await windows.screen();
  const about = `${system} ${os.release()}, a screen of ${screen.width} x ${screen.height} (scale ${screen.scale}), the work area ${JSON.stringify(screen.work)}`;
  note(about);
  let running = null;
  try {
    done = await liveTest({ system, cast: castOf(allDesigns()), skin: await writeSkin(tmp), pictureFile: only.includes('own') ? await writePicture(tmp) : null,
      installed: writeApp(tmp, system), clicked: { corners: CORNERS, ribbons: RIBBONS }, windows, places, pages, screen, picture, tryPicture, underFeet, only, note, trace, lent: lentOut(),
      // A runner draws without a graphics card, so its limit is wide.
      cpuLimit: Number(process.env.LIVE_CPU_LIMIT) || (process.env.CI ? 60 : 20),
      ...(system === 'macOS' && { drawing: async () => (card = await cardHere(tmp)) }),
      clock: { now: Date.now, sleep }, result: r => { results.push(r); result(r); },
      startApp(part, options) {
        const folder = path.join(OUT, part);
        fs.mkdirSync(folder, { recursive: true });
        running = startApp({ program, folder, ...options });
        return running;
      } });
  } finally { await running?.end(); }
  done.notes.unshift(about);
} catch (e) {
  const broke = { part: 'all', name: 'the test itself', status: 'FAIL', detail: e.stack || String(e), seconds: 0 };
  results.push(broke);
  result(broke);
} finally {
  await windows?.quit();
  places.end();
  fs.rmSync(tmp, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
}

// ---------- the report ----------
const count = status => results.filter(r => r.status === status).length;
const sum = `${count('pass')} passed, ${count('FAIL')} failed, ${count('not tested')} not tested${count('not judged') ? `, ${count('not judged')} not judged` : ''}`;
const cell = text => String(text).replaceAll('|', '\\|').replaceAll('\n', ' ');
const report = [`### Live test on ${system}: ${sum}`, '', ...done.notes.map(n => `- ${n}`), '',
  '| | Part | Check | What was seen |', '|---|---|---|---|',
  ...results.map(r => `| ${MARKS[r.status]} | ${r.part} | ${cell(r.name)} | ${cell(r.detail)} |`), ''].join('\n');
fs.writeFileSync(path.join(OUT, 'report.md'), report);
fs.writeFileSync(path.join(OUT, 'results.json'), JSON.stringify({ system, notes: done.notes, results }, null, 2));
if (process.env.GITHUB_STEP_SUMMARY) fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY, report + '\n');
console.log(`\n${sum}. ${OUT}`);
process.exitCode = count('FAIL') || (process.argv.includes('--all') && count('not tested')) ? 1 : 0;
