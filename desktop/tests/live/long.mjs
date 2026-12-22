// The long run: the built app over hours. Does it stay as small, as quick and as lively as in its first minutes? It
// lives through a person's day in quick motion (day.mjs), once a minute its memory and its processor time are read, and
// at the end growth.mjs says whether anything grew, got stuck or went missing.
//
//   node desktop/tests/live/long.mjs --app <Companions.app | companions.exe> [--for <minutes>] [--seed <number>] [--out <folder>] --take-the-screen
//
// The app has to be built as for the live test (`--config tests/live/build.json`). --for: 120 minutes unless said
// otherwise, in rounds of ten; under 50 there is too little to compare, and only the rest is looked at. The same --seed
// (1) plays the same day. The report, all numbers and what matters of the log go to --out.
//
// All that time it opens and closes windows and takes the keyboard focus, so on a computer in use it only runs with
// --take-the-screen (a CI runner has CI=true). At GitHub: Actions > Long random runs, the kind app.
// Exit code 1 with a finding, or when it couldn't run to the end.
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';
import { freshFolder } from '../../../tools/lib/out-folder.mjs';
import { readOptions, refuse } from '../../../tools/soak/options.mjs';
import { programOf, startApp } from './app.mjs';
import { allDesigns } from './cast.mjs';
import { dayOf, liveDay, ROUND } from './day.mjs';
import { cut, judge, report } from './growth.mjs';
import { openHelper } from './windows.mjs';

const USAGE = 'node desktop/tests/live/long.mjs --app <the built app> [--for <minutes>] [--seed <number>] [--out <folder>] --take-the-screen';
const options = readOptions(USAGE, { app: 'path', for: 'count', seed: 'seed', out: 'path', 'take-the-screen': 'flag' }, process.argv.slice(2));
const { app, for: minutes = 120, seed = 1 } = options, rounds = Math.max(1, Math.floor(minutes * 60000 / ROUND));
if (!app) refuse('Which app?', USAGE);
if (!process.env.CI && !options['take-the-screen']) refuse(`This opens and closes windows and takes the focus for ${minutes} minutes. Add --take-the-screen to run it on this computer.`, USAGE);
let program, out;
try {
  program = programOf(app);
  out = freshFolder(options.out || path.join(os.tmpdir(), 'companions-long'));
} catch (e) { refuse(e.message, USAGE); }

const system = process.platform === 'darwin' ? 'macOS' : 'Windows', GITHUB = Boolean(process.env.GITHUB_ACTIONS);
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'companions-long-run-'));
// The screen stays on: with the display off the companions stop, as they should. (A Windows runner: windows-screen.ps1.)
if (system === 'macOS') spawn('caffeinate', ['-d', '-i', '-w', String(process.pid)], { stdio: 'ignore' }).unref();

// How busy the whole computer was since this was asked last, in percent.
let times = null;
function computer() {
  const now = os.cpus().reduce((all, { times: t }) => ({ idle: all.idle + t.idle, all: all.all + t.user + t.nice + t.sys + t.irq + t.idle }), { idle: 0, all: 0 }), before = times ?? { idle: 0, all: 0 };
  times = now;
  return now.all > before.all ? 100 * (1 - (now.idle - before.idle) / (now.all - before.all)) : 0;
}

let windows, day, ran = { samples: [], stretches: [], expected: [], problems: [], entries: [], broke: 'it never started' };
const about = [`${system} ${os.release()}, ${os.cpus().length} cores (${os.cpus()[0]?.model.trim()}), ${Math.round(os.totalmem() / 1e9)} GB, seed ${seed}`];
try {
  windows = await openHelper(tmp);
  const { width, height, scale, work } = await windows.screen();
  day = dayOf({ seed, rounds, designs: allDesigns(), work });
  about.push(`A screen of ${width} x ${height} (scale ${scale}); ${day.cast.regulars.join(', ')}, and now and then ${day.cast.visitors.join(' and ')}`);
  for (const line of about) console.log(line);
  computer();
  ran = await liveDay({ day, windows, clock: { now: Date.now, sleep }, computer, tell: text => console.log(text),
    startApp: how => startApp({ program, folder: tmp, ...how }) });
} catch (e) { ran.broke = e.stack || String(e); } finally { await windows?.quit(); }

const judged = judge({ ...ran, regulars: day?.cast.regulars ?? [], system });
const text = report({ title: `The app over ${rounds * ROUND / 60000} minutes on ${system}`, about, ...judged, broke: ran.broke });
fs.writeFileSync(path.join(out, 'report.md'), text);
fs.writeFileSync(path.join(out, 'results.json'), JSON.stringify({ system, about, seed, minutes: rounds * ROUND / 60000, broke: ran.broke, ...judged, stretches: ran.stretches, samples: ran.samples, day }, null, 1));
fs.writeFileSync(path.join(out, 'log.jsonl'), cut(ran.entries, judged.findings).map(e => JSON.stringify(e) + '\n').join(''));
const output = path.join(tmp, 'output.txt');   // (what it wrote itself, as when it crashes)
if (fs.existsSync(output) && fs.statSync(output).size) fs.writeFileSync(path.join(out, 'output.txt'), fs.readFileSync(output, 'utf8').slice(-20000));
if (process.env.GITHUB_STEP_SUMMARY) fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY, text + '\n');
if (GITHUB) for (const what of [...(ran.broke ? [`not run to the end: ${ran.broke}`] : []), ...judged.findings.map(f => f.what)]) console.log(`::error title=The app over hours on ${system}::${what.replaceAll('\n', ' ')}`);
console.log(`\n${text}\n${out}`);
fs.rmSync(tmp, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
process.exitCode = ran.broke || judged.findings.length ? 1 : 0;
