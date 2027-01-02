// The overlays while the computer's displays change, on a real Mac: a second display comes and goes, and the only one gets another size.
// screens.mjs says what is tried and what counts.
//
//   node desktop/tests/live/displays.mjs [--app <Companions.app>] [--note <text>] [--out <folder>]
//
// It builds the app itself, as the live test's (tests/live/build.json); --app takes one that was built so. It changes the displays and uses
// the pointer: so it runs only on a Mac that GitHub lends out. There: Actions > Long random runs, the kind tests, with this file as the
// script. About a quarter of an hour, half of it for the build.
//
// What it writes is in the folder displays of the repository: report.md, results.json, for each of the three parts the app's log and what
// it wrote (with every exception thrown in it and by whom), what macOS reported when it crashed, and the pictures. Exit code 1 when
// a check failed or could not be made.
import { execFileSync, spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createInterface } from 'node:readline';
import { setTimeout as sleep } from 'node:timers/promises';
import { freshFolder } from '../../../tools/lib/out-folder.mjs';
import { readOptions, refuse } from '../../../tools/soak/options.mjs';
import { decodePng } from '../../../web/test/png.mjs';
import { programOf, startApp } from './app.mjs';
import { buildApp } from './built.mjs';
import { allDesigns, castOf, designOf } from './cast.mjs';
import { NotTested } from './driving.mjs';
import { shareOf } from './log.mjs';
import { cardHere } from './painted.mjs';
import { take, WINDOW } from './picture.mjs';
import { reportFiles } from './reports.mjs';
import { displaysChange, thrownIn } from './screens.mjs';
import { end, lentOut } from './unattended.mjs';
import { openHelper } from './windows.mjs';

const ROOT = path.resolve(import.meta.dirname, '../../..'), LONGEST = 20 * 60000;   // (the checks, without the build)
const usage = 'node desktop/tests/live/displays.mjs [--app <a copy built for the live test>] [--note <text>] [--out <folder>]';
const options = readOptions(usage, { app: 'path', note: 'text', out: 'path' }, process.argv.slice(2));
if (process.platform !== 'darwin' || !lentOut()) refuse('This changes the displays of the whole Mac and uses its pointer: it runs only on a Mac that GitHub lends out.', usage);

function openDisplays(tmp) {
  const program = path.join(tmp, 'live-test-displays');
  execFileSync('xcrun', ['swiftc', '-O', '-swift-version', '5', '-suppress-warnings', '-o', program, path.join(import.meta.dirname, 'displays.swift')], { stdio: 'inherit' });
  return {
    look: pid => JSON.parse(execFileSync(program, ['list', String(pid)], { encoding: 'utf8', timeout: 20000 })),
    // (What was changed lasts as long as the program that did it.)
    async change(...how) {
      const child = spawn(program, how, { stdio: ['pipe', 'pipe', 'inherit'] }), gone = new Promise(resolve => child.once('close', resolve));
      child.stdin.on('error', () => {});
      const line = await Promise.race([new Promise(resolve => createInterface({ input: child.stdout }).once('line', resolve)), gone.then(() => null), sleep(20000, null, { ref: false })]);
      const { error = null } = line ? JSON.parse(line) : { error: 'its helper said nothing' };
      if (error) { child.kill('SIGKILL'); throw new NotTested(error); }
      return async () => { child.stdin.end(); await Promise.race([gone, sleep(5000, null, { ref: false })]); child.kill('SIGKILL'); };
    },
  };
}

const out = freshFolder(options.out ?? path.join(ROOT, 'displays')), tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'companions-displays-'));
const colorsOf = id => Object.values(designOf(id).body.palette ?? {}).map(c => [1, 3, 5].map(i => parseInt(c.slice(i, i + 2), 16)));
function picture({ name, screen, frame, body, id }) {
  const file = path.join(out, `${name}.png`), why = take(file);
  if (why) return { why };
  let shown;
  try { shown = decodePng(fs.readFileSync(file)); } catch (e) { return { why: `a picture that can't be read here (${e.message})` }; }
  const scale = shown.width / screen.width, share = (b, colors) => shareOf(shown, { l: b.l * scale, t: b.t * scale, r: b.r * scale, b: b.b * scale }, colors);
  // (Inside the window, below its title bar.)
  return { window: share({ l: frame.x + 10, t: frame.y + 45, r: frame.x + frame.width - 10, b: frame.y + frame.height - 10 }, [WINDOW]), companion: share(body, colorsOf(id)) };
}

const version = execFileSync('sw_vers', ['-productVersion'], { encoding: 'utf8' }).trim(), title = `The overlays while the displays change, on macOS ${version}`;
const about = [`macOS ${version}`, ...(options.note ? [options.note] : [])], results = [], started = [];
const MARKS = { pass: '✅', FAIL: '❌', 'not tested': '⚠️ not tested', 'not judged': '➖ not judged' }, cell = text => String(text).replaceAll('|', '\\|').replaceAll('\n', ' ');
// (Whoever still runs at the end is killed.)
const crashed = app => /SIG(?!KILL)/.test(app.exit?.why ?? '');
const read = file => (fs.existsSync(file) ? fs.readFileSync(file, 'utf8') : '');

function finish(broke) {
  const files = {}, outputs = {}, thrown = [];
  for (const { scene, app, program, since } of started) {
    files[`${scene.name}.log.jsonl`] = read(app.log.file);
    outputs[`${scene.name}.output.txt`] = path.join(app.folder, 'output.txt');
    for (const report of reportFiles(program, since)) if (!files[path.basename(report)]) files[path.basename(report)] = read(report);
    const all = thrownIn(read(outputs[`${scene.name}.output.txt`])), last = all.at(-1);
    thrown.push(`#### Exceptions thrown in the app: ${scene.what}`, '', all.length ? `${all.length}: ${[...new Set(all.map(one => one.kind))].join(', ')}.${crashed(app) ? ` The app ended with ${app.exit.why}.` : ''} The last one, a ${last.kind}, was thrown by:` : 'None.', '',
      ...(last ? ['```', ...last.by, '```', ''] : []));
  }
  const findings = results.filter(one => !['pass', 'not judged'].includes(one.status)).map(({ name, status, detail }) => `${name}: ${status === 'FAIL' ? '' : 'not tested: '}${detail}`);
  const text = [`### ${title}`, '', ...about.map(line => `- ${line}`), ...(broke ? [`- **Not run to the end: ${broke}**`] : []), '',
    '| | Check | What was seen |', '|---|---|---|', ...results.map(({ name, status, detail }) => `| ${MARKS[status]} | ${cell(name)} | ${cell(detail)} |`), '', ...thrown].join('\n');
  end({ out, tmp }, { title, broke, findings, text, files: { 'results.json': JSON.stringify({ about, broke, results }, null, 1), ...files }, outputs });
}

let broke = null, watch = null, windows = null;
try {
  const program = programOf(options.app ?? buildApp());
  spawn('caffeinate', ['-d', '-i', '-w', String(process.pid)], { stdio: 'ignore' }).unref();   // (the screen stays on)
  windows = await openHelper(tmp);
  const displays = openDisplays(tmp), card = await cardHere(tmp), ids = castOf(allDesigns()).four.slice(0, 3);
  about.push(`at first: ${JSON.stringify(displays.look(0).displays)}`, `the companions ${ids.join(', ')}`, ...(card.note ? [card.note] : []));
  // (Whatever holds it up then: the app, the helpers and what is on the screen end with this process.)
  watch = setTimeout(() => { finish(`it was not done after ${LONGEST / 60000} minutes`); process.exit(1); }, LONGEST);
  const start = scene => {
    const folder = path.join(tmp, scene.name), since = Date.now();
    fs.mkdirSync(folder);
    const app = startApp({ program, folder, env: { COMPANIONS_DEBUG_COMPANIONS: ids.join(), COMPANIONS_DEBUG_APPS: '0', OBJC_PRINT_EXCEPTION_THROW: 'YES', ...card.env },
      settings: { 'desktop.hinted': '1', 'desktop.flashingTold': '1', 'desktop.axOffered': 'again', language: 'en', weather: 'off', ...Object.fromEntries(ids.map(id => [`companion.${id}`, JSON.stringify({ activity: 'still' })])) } });
    started.push({ scene, app, program, since });
    return app;
  };
  await displaysChange({ start, ids, displays, windows, picture, painted: card, clock: { now: Date.now, sleep }, results, tell: console.log });
  // (macOS takes a moment to write what it has to say about a crash.)
  const waits = started.filter(({ app }) => crashed(app));
  for (const until = Date.now() + 30000; waits.some(one => !reportFiles(one.program, one.since).length) && Date.now() < until;) await sleep(500);
} catch (e) { broke = e.stack || String(e); } finally {
  clearTimeout(watch);
  for (const { app } of started) await app.end();
  await windows?.quit();
}
finish(broke);
