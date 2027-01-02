// Whether the companions stand still while the settings window opens on a real Mac, when exactly, and what the app, the overlay's page and
// WebKit's graphics process do meanwhile. A measurement, not a check. standing.mjs says what is opened and what is told of it.
//
//   node desktop/tests/live/standstill.mjs [--app <Companions.app>] [--rounds 4] [--note <text>] [--out <folder>]
//
// It makes a checkout of its own, puts standstill-page.js into the overlay's page and the settings window's there and an almost empty page
// beside them, and builds that as the live test's app (tests/live/build.json), so the app itself has none of it; --app takes one that was
// built so. The windows come one after the other for about half an hour, macOS looks into other processes as root, and what comes of a slow
// moment is measured: so it runs only on a Mac that GitHub lends out. There: Actions > Long random runs, the kind tests, with this file as
// the script. The build takes another ten minutes.
//
// What it writes is in the folder standstill of the repository: report.md, results.json, and what each process did as far as macOS looked
// (stacks-<number>-<what>.txt), in functions and numbers.
import { execFileSync, spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';
import { pathToFileURL } from 'node:url';
import { freshFolder } from '../../../tools/lib/out-folder.mjs';
import { readOptions, refuse } from '../../../tools/soak/options.mjs';
import { programOf, startApp } from './app.mjs';
import { allDesigns, mix } from './cast.mjs';
import { SETTINGS } from './day.mjs';
import { planOf, standing, standingReport, STARTS, stackFiles, WHO, withScript } from './standing.mjs';
import { readSample, readSpindump, shape } from './stacks.mjs';
import { aboutSpeed, end, lentOut, speed } from './unattended.mjs';
import { openHelper } from './windows.mjs';

const HERE = import.meta.dirname, ROOT = path.resolve(HERE, '../../..'), MINUTE = 60000;
const LAST = 36 * MINUTE, LONGEST = 42 * MINUTE;   // (from the end of the build: no other opening begins then; and it ends, whatever holds it up)
const usage = 'node desktop/tests/live/standstill.mjs [--app <a copy that has standstill-page.js>] [--rounds 4] [--note <text>] [--out <folder>]';
const options = readOptions(usage, { app: 'path', rounds: 'count', note: 'text', out: 'path' }, process.argv.slice(2));
if (process.platform !== 'darwin' || !lentOut()) refuse('This takes the screen for half an hour and looks into processes as root: it runs only on a Mac that GitHub lends out.', usage);

// The app with the script in its pages, from a checkout of its own.
async function build(tmp) {
  const root = path.join(tmp, 'checkout'), app = path.join(root, 'desktop/app');
  execFileSync('git', ['worktree', 'add', '--detach', root, 'HEAD'], { cwd: ROOT, stdio: 'inherit' });
  for (const name of ['standstill-page.js', 'standstill-empty.html']) fs.copyFileSync(path.join(HERE, name), path.join(app, name));
  for (const name of ['settings.html', 'overlay.html']) {
    const file = path.join(app, name);
    fs.writeFileSync(file, withScript(fs.readFileSync(file, 'utf8')));
  }
  const { buildApp } = await import(pathToFileURL(path.join(root, 'desktop/tests/live/built.mjs')));
  return buildApp();
}

// ---------- macOS' tools ----------
const FOR = 8, EVERY = { sample: 5, spindump: 10 };   // seconds, and ms from one look to the next
// Starts one and waits until it says that it looks, or for as long as it takes to begin. Answers { ends() }, which waits for it: null, or why there is nothing to read.
async function begin(program, args, within) {
  const child = spawn('sudo', ['-n', program, ...args], { stdio: ['ignore', 'pipe', 'pipe'] });
  let said = '';
  const over = new Promise(done => { child.once('exit', code => done(code)); child.once('error', () => done(-1)); });
  await Promise.race([new Promise(done => { for (const from of [child.stdout, child.stderr]) from.on('data', text => { said += text; if (/Sampling/.test(said)) done(); }); }), over, sleep(1500, null, { ref: false })]);
  return { async ends() {
    const gone = await Promise.race([over, sleep(within, 'late', { ref: false })]);
    if (gone === 'late') child.kill('SIGKILL');
    return gone === 0 ? null : `${path.basename(program)} ${gone === 'late' ? `was not done after ${within / 1000} s` : `ended with ${gone}`}`;
  } };
}
// A file that one of them wrote, read and gone. (It can be that only root may read it.)
function take(file) {
  if (!fs.existsSync(file)) return '';
  try { return execFileSync('sudo', ['-n', 'cat', file], { encoding: 'utf8', maxBuffer: 1 << 29 }); } finally { execFileSync('sudo', ['-n', 'rm', '-f', file]); }
}
const toolsIn = tmp => {
  let count = 0;
  return {
    async sample(ids) {
      const number = ++count, all = await Promise.all(Object.entries(ids).map(async ([kind, pid]) => {
        const file = path.join(tmp, `sample-${number}-${kind}.txt`);
        return { who: WHO[kind], file, ...await begin('/usr/bin/sample', [String(pid), String(FOR), String(EVERY.sample), '-file', file], 90000) };
      }));
      return { async ends() {
        const why = (await Promise.all(all.map(one => one.ends()))).find(Boolean), threads = all.flatMap(({ file, who }) => readSample(take(file), who));
        return threads.length ? { ms: FOR * 1000, threads } : { why: why ?? 'no call graph could be read' };
      } };
    },
    async spindump(ids) {
      const file = path.join(tmp, `spindump-${++count}.txt`), { app, ...others } = ids;
      const it = await begin('/usr/sbin/spindump', [String(app), String(FOR), String(EVERY.spindump), '-onlyTarget', ...[...Object.values(others), 'com.apple.WebKit.WebContent', 'WindowServer'].flatMap(one => ['-proc', String(one)]), '-timeline', '-noBinary', '-o', file], 180000);
      const whose = ({ name, pid }) => WHO[Object.keys(ids).find(kind => ids[kind] === pid)] ?? (name.includes('WebContent') ? WHO.another : name === 'WindowServer' ? WHO.server : null);
      return { async ends() {
        const why = await it.ends(), text = take(file), read = readSpindump(text, whose);
        return read?.threads.some(one => one.stacks.length) ? read : { why: `${why ?? 'no stacks could be read'}; its lines look like this: ${shape(text)}` };
      } };
    },
  };
};

const out = freshFolder(options.out ?? path.join(ROOT, 'standstill')), tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'companions-standstill-'));
const version = execFileSync('sw_vers', ['-productVersion'], { encoding: 'utf8' }).trim(), title = `Whether the companions stand still while the settings window opens, on macOS ${version}`;
const about = [`macOS ${version}, ${os.cpus().length} cores (${os.cpus()[0]?.model.trim()}), ${Math.round(os.totalmem() / 1e9)} GB`, aboutSpeed(speed()), ...(options.note ? [options.note] : [])];
const told = { openings: [], memory: [], left: 0 }, started = [];
let windows = null, more = null, broke = null, watch = null;
function finish() {
  const stacks = stackFiles(told.openings);
  for (const { did } of told.openings) for (const piece of Object.values(did ?? {})) for (const thread of piece?.threads ?? []) delete thread.lines;   // (they are in the files)
  end({ out, tmp }, { title, broke, findings: [], text: standingReport({ title, about, broke, ...told }), files: { 'results.json': JSON.stringify({ about, broke, ...told }, null, 1), ...stacks }, outputs: {} });
}

try {
  const program = programOf(options.app ?? await build(tmp)), from = Date.now(), panel = path.join(tmp, 'panel');
  spawn('caffeinate', ['-d', '-i', '-w', String(process.pid)], { stdio: 'ignore' }).unref();   // (the screen stays on)
  // (The app and the helpers end with this process.)
  watch = setTimeout(() => { broke = `it was not done after ${LONGEST / MINUTE} minutes`; finish(); process.exit(1); }, LONGEST);
  windows = await openHelper(tmp);
  more = await openHelper(tmp);
  const { width, height, scale, work } = await windows.screen(), ids = mix(allDesigns().map(one => one.id), 5);
  about.push(`a screen of ${width} x ${height} (scale ${scale})`, `the companions ${ids.join(', ')}`);
  fs.writeFileSync(panel, '');
  const start = how => {
    const folder = path.join(tmp, `app-${started.length + 1}`), { env = {}, flags } = STARTS[how];
    fs.mkdirSync(folder);
    const app = startApp({ program, folder, settings: SETTINGS, flags: ['log,awake,measure', flags].filter(Boolean).join(),
      env: { COMPANIONS_DEBUG_COMPANIONS: ids.join(), COMPANIONS_DEBUG_APPS: '0', COMPANIONS_DEBUG_PANEL: panel, ...env } });
    started.push(app);
    return app;
  };
  await standing({ start, asks: text => fs.writeFileSync(panel, text), windows, more, tools: toolsIn(tmp), plan: planOf(options.rounds), clock: { now: Date.now, sleep }, told,
    places: { beside: { x: work.x + 10, y: work.y + work.height - 130, width: 160, height: 120 }, other: { x: work.x + Math.round(work.width / 4), y: work.y + 60, width: Math.round(work.width / 2), height: Math.round(work.height / 2) } },
    tell: ({ way, what, how, gaps }) => console.log(`${way}: ${what} (${how}): ${gaps.map(gap => `${gap.ms} ms from ${gap.from}`).join(', ') || 'no gap'}`), timeUp: () => Date.now() - from > LAST });
} catch (e) { broke = e.stack || String(e); } finally {
  clearTimeout(watch);
  for (const app of started) await app.end();
  await more?.quit();
  await windows?.quit();
}
finish();
