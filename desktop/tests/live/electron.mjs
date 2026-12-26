// What an app made with Electron says about a screen reader while companions look for places in its window: a measurement.
// Editors ask Electron that (app.accessibilitySupportEnabled) and work another way then.
//
//   node desktop/tests/live/electron.mjs --app <Electron.app | electron.exe> [--for 60] [--note <text>] [--out <folder>] --take-the-screen
//
// It starts Electron as it was downloaded, with the small page in electron/, and beside it the code that looks for places in
// the app, as a test of its own (live_pages_off_on_and_off_again in src/system/tests.rs): --for so many seconds with the
// page of Electron's apps switched off, as long with it on, and as long off again; ten seconds before and after nobody looks.
// electron-said.mjs makes the table.
//
// Its window has to stay in front, so on a computer in use it runs only with --take-the-screen (a CI runner has CI=true).
// On macOS the program it is started from needs "Accessibility" in the system's settings. At GitHub: Actions > Long random
// runs, the kind electron.
//
// What Electron says is the result, whatever it is. Exit code 1 only when nothing was measured.
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { createInterface } from 'node:readline';
import { setTimeout as sleep } from 'node:timers/promises';
import { broken, parts, report } from './electron-said.mjs';
import { begin, end, system } from './unattended.mjs';

const QUIET = 10000, DESKTOP = path.resolve(import.meta.dirname, '../..');
const usage = 'node desktop/tests/live/electron.mjs --app <Electron.app or electron.exe> [--for <seconds>] [--note <text>] [--out <folder>] --take-the-screen';
const run = begin({ name: 'companions-electron', usage, takes: { for: 'count', note: 'text' }, does: () => 'opens a window and keeps it in front for a few minutes',
  programOf: app => (system === 'macOS' ? path.join(path.resolve(app), 'Contents/MacOS/Electron') : path.resolve(app)) });
const { for: seconds = 60, note } = run.options, file = path.join(run.tmp, 'says.jsonl'), outputs = { 'electron.output.txt': path.join(run.tmp, 'electron.txt'), 'reader.output.txt': path.join(run.tmp, 'reader.txt') };
const title = `What an app made with Electron says about a screen reader, on ${system}`;
// (The last line may be half written.)
const lines = () => (fs.existsSync(file) ? fs.readFileSync(file, 'utf8').split('\n').slice(0, -1).map(line => JSON.parse(line)) : []);

const read = [], children = [];
process.once('exit', () => { for (const child of children) child.kill(); });
const start = (program, args, env, output, stdout) => {
  const log = fs.openSync(output, 'w'), child = spawn(program, args, { env: { ...process.env, ...env }, stdio: ['ignore', stdout ?? log, log] });
  fs.closeSync(log);
  children.push(child);
  return Object.assign(child, { done: new Promise((resolve, reject) => { child.once('exit', code => resolve(code)); child.once('error', reject); }) });
};
// (The tests are compiled before, so that this only runs one: see soak.yml.)
async function look() {
  const child = start('cargo', ['test', '--manifest-path', path.join(DESKTOP, 'src-tauri/Cargo.toml'), '--lib', '--', '--exact', 'system::tests::live_pages_off_on_and_off_again', '--ignored', '--nocapture'],
    // (On Windows the window that is read is the one named here, whatever has the keyboard. On macOS it is the one in front.)
    { COMPANIONS_WATCH_SECONDS: String(seconds), COMPANIONS_PAGES_OF: system === 'macOS' ? 'com.github.Electron' : 'electron.exe', ...(system === 'Windows' && { COMPANIONS_DEBUG_PAGES_FRONT: 'electron.exe' }) }, outputs['reader.output.txt'], 'pipe');
  createInterface({ input: child.stdout }).on('line', line => {
    console.log(line);
    if (line.startsWith('{')) read.push({ t: Date.now(), ...JSON.parse(line) });
  });
  const late = sleep((3 * seconds + 300) * 1000, 'late', { ref: false }), code = await Promise.race([child.done, late]);
  if (code !== 0) throw new Error(code === 'late' ? 'the search for places did not end' : `the search for places ended with ${code}`);
}

let broke = null, all = [];
const about = [run.about[0], `Each part with the search took ${seconds} s`, ...(note ? [note] : [])];
try {
  const app = start(run.program, [path.join(import.meta.dirname, 'electron/app.cjs'), `--user-data-dir=${path.join(run.tmp, 'electron')}`], { COMPANIONS_ELECTRON_SAYS: file }, outputs['electron.output.txt']);
  const gone = app.done.then(code => { throw new Error(`the app made with Electron ended with ${code}`); });
  gone.catch(() => {});
  for (const last = Date.now() + 60000; !lines().some(l => l.pid || l.broke) && Date.now() < last;) await Promise.race([sleep(200), gone]);
  const its = lines().find(l => l.pid);
  if (its) {
    about.unshift(`Electron ${its.electron} with Chromium ${its.chromium}`);
    await Promise.race([sleep(QUIET), gone]);
    await Promise.race([look(), gone]);
    await Promise.race([sleep(QUIET), gone]);
  }
} catch (e) { broke = e.message; }
const said = lines();
all = parts({ said, read, until: Date.now() });
broke = [broken({ said, read, parts: all }), broke].filter(Boolean).join('; ') || null;
for (const child of children) child.kill();
await Promise.allSettled(children.map(child => Promise.race([child.done, sleep(5000)])));
end(run, { title, broke, findings: [], text: report({ title, about, all, broke }), outputs,
  files: { 'said.jsonl': said.map(l => JSON.stringify(l)).join('\n'), 'read.jsonl': read.map(l => JSON.stringify(l)).join('\n') } });
process.exit();
