// What the runs have in common that live with the built app for long while nobody is there (long.mjs over hours,
// many.mjs with more and more companions): what they are asked for and refuse, a folder for what they write and one for
// what they need, the screen that stays on, how busy the computer is, and the end with report, numbers and exit code.
//
// Such a run opens and closes windows and takes the keyboard focus all the time, so on a computer in use it only starts
// with --take-the-screen (a CI runner has CI=true).
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { freshFolder } from '../../../tools/lib/out-folder.mjs';
import { readOptions, refuse } from '../../../tools/soak/options.mjs';
import { programOf as companionsIn } from './app.mjs';

export const system = process.platform === 'darwin' ? 'macOS' : 'Windows';
// Whether this is a machine GitHub lends out for the one job and throws away: only there a run changes a setting of the
// system or takes a picture of the whole screen. (CI alone says too little: somebody's own computer can have it set, and
// be a runner.)
export const lentOut = (env = process.env) => env.RUNNER_ENVIRONMENT === 'github-hosted';

// Whether somebody else needs this computer now: as long as anything is in that folder (a hidden file is nothing). When it
// can't be read nobody knows, so then too; but it has to be there at first, as a mistyped one would never be taken.
export function takenIn(folder) {
  if (!fs.statSync(folder, { throwIfNoEntry: false })?.isDirectory()) throw new Error(`--free ${folder}: there is no such folder.`);
  return () => {
    try { return fs.readdirSync(folder).some(name => !name.startsWith('.')); } catch { return true; }
  };
}

// `takes`: options of its own (tools/soak/options.mjs) beside --app, --out and --take-the-screen; `does(options)`:
// what it does to the screen, for whoever has to allow it; `name`: of its folders; `programOf`: the program of what --app
// names, when that isn't Companions; `keep`: what an earlier run left in the folder --out stays there; `told(text)`: how a
// reason not to start is told; `leave(code)`: what ends this process after Ctrl-C and the like, when that takes more than a moment; `clear(tmp)`: deletes
// the folder with what it needs, as the last thing it does. Ends the process when it can't start.
// `about` in what it gives: lines for the report on what computer this is.
export function begin({ usage, takes, does, name, programOf = companionsIn, keep = false, told = text => text, leave = code => process.exit(code), clear = folder => fs.rmSync(folder, { recursive: true, force: true }) }) {
  const options = readOptions(usage, { app: 'path', out: 'path', 'take-the-screen': 'flag', ...takes }, process.argv.slice(2));
  if (!options.app) refuse('Which app?', usage);
  if (!process.env.CI && !options['take-the-screen']) refuse(`This ${does(options)}. Add --take-the-screen to run it on this computer.`, usage);
  let program, out;
  try {
    program = programOf(options.app);
    out = freshFolder(options.out || path.join(os.tmpdir(), name), { keep });
  } catch (e) { refuse(told(e.message), usage); }
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), `${name}-run-`));
  // Nothing of a run stays behind, also after an error or Ctrl-C: the app is ended by app.mjs, the test's windows go when the
  // pipe to their helper closes, and caffeinate with this process.
  process.once('exit', () => { try { clear(tmp); } catch { /* somebody still has it open */ } });
  // (Each time: a second Ctrl-C would else end this process at once, in the middle of leave().)
  for (const [signal, number] of [['SIGHUP', 1], ['SIGINT', 2], ['SIGTERM', 15]]) process.on(signal, () => leave(128 + number));
  // The screen stays on: with the display off the companions stop, as they should. (A Windows runner: windows-screen.ps1.)
  if (system === 'macOS') spawn('caffeinate', ['-d', '-i', '-w', String(process.pid)], { stdio: 'ignore' }).unref();
  return { options, program, out, tmp,
    about: [`${system} ${os.release()}, ${os.cpus().length} cores (${os.cpus()[0]?.model.trim()}), ${Math.round(os.totalmem() / 1e9)} GB`, aboutSpeed(speed())] };
}

// How long the same piece of work takes this computer, in ms: the middle one of several. It is only there to be told, as two
// runs at GitHub can get machines of which one is a quarter slower, with the same name.
export function speed(times = 15) {
  const took = Array.from({ length: times }, () => {
    const from = performance.now();
    let v = 1;
    const list = Array.from({ length: 20000 }, () => (v = v * 48271 % 2147483647));
    for (const one of list.sort((a, b) => a - b)) v = (v + JSON.stringify([one, `${one}`]).length) % 1000;
    return performance.now() - from;
  });
  return took.sort((a, b) => a - b)[times >> 1];
}
export const aboutSpeed = ms => `The same piece of work took this computer ${ms.toFixed(1)} ms. Numbers of another run come from another computer, which may be a quarter faster or slower, so never set them beside these: two versions are compared in one run (many.mjs, --against).`;

// How busy the whole computer was since this was asked last, in percent.
let times = null;
export function computer() {
  const now = os.cpus().reduce((all, { times: t }) => ({ idle: all.idle + t.idle, all: all.all + t.user + t.nice + t.sys + t.irq + t.idle }), { idle: 0, all: 0 }), before = times ?? { idle: 0, all: 0 };
  times = now;
  return now.all > before.all ? 100 * (1 - (now.idle - before.idle) / (now.all - before.all)) : 0;
}

// `files`: { name: its text } beside the report; `outputs`: what the app wrote itself, as when it crashes, { name: file }.
export function end({ out, tmp }, { title, text, files, outputs, broke, findings }) {
  for (const [name, content] of Object.entries({ 'report.md': text, ...files })) fs.writeFileSync(path.join(out, name), content);
  for (const [name, file] of Object.entries(outputs)) if (fs.existsSync(file) && fs.statSync(file).size) fs.writeFileSync(path.join(out, name), fs.readFileSync(file, 'utf8').slice(-20000));
  if (process.env.GITHUB_STEP_SUMMARY) fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY, text + '\n');
  if (process.env.GITHUB_ACTIONS) for (const what of [...(broke ? [`not run to the end: ${broke}`] : []), ...findings]) console.log(`::error title=${title}::${what.replaceAll('\n', ' ')}`);
  console.log(`\n${text}\n${out}`);
  fs.rmSync(tmp, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
  process.exitCode = broke || findings.length ? 1 : 0;
}
