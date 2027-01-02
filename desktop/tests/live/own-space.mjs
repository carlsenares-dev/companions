// The overlays in a Space of their own on a real Mac (src-tauri/src/overlay/space.rs): whether they stay where they are while another
// program's window goes to full screen and back, and go away for Mission Control. spaces.mjs says what is tried and what counts.
//
//   node desktop/tests/live/own-space.mjs [--app <Companions.app>] [--note <text>] [--out <folder>]
//
// It builds the app itself, as the live test's (tests/live/build.json) and with COMPANIONS_TRIALS=1, which only then has that Space;
// --app takes one that was built so. It changes how all of the Mac moves its windows, restarts the Dock, opens Mission Control, switches
// Stage Manager and adds a display: so it runs only on a Mac that GitHub lends out. There: Actions > Long random runs, the kind tests,
// with this file as the script. About a quarter of an hour, half of it for the build.
//
// What it writes is in the folder own-space of the repository: report.md, the numbers, the app's log, and two films as single pictures
// (films/<name>/+0120ms.jpg, by the time since it began) and as sheets of twelve. Exit code 1 when a check failed or could not be made.
import { execFileSync, spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';
import { freshFolder } from '../../../tools/lib/out-folder.mjs';
import { readOptions, refuse } from '../../../tools/soak/options.mjs';
import { programOf, startApp } from './app.mjs';
import { allDesigns, castOf } from './cast.mjs';
import { ownSpace } from './spaces.mjs';
import { end, lentOut } from './unattended.mjs';
import { openHelper, talkTo } from './windows.mjs';

const ROOT = path.resolve(import.meta.dirname, '../../..'), LONGEST = 20 * 60000;   // (the checks, without the build)
const usage = 'node desktop/tests/live/own-space.mjs [--app <a copy built with COMPANIONS_TRIALS=1>] [--note <text>] [--out <folder>]';
const options = readOptions(usage, { app: 'path', note: 'text', out: 'path' }, process.argv.slice(2));
if (process.platform !== 'darwin' || !lentOut()) refuse('This changes how the whole Mac moves its windows and takes its screen: it runs only on a Mac that GitHub lends out.', usage);

const run = (file, args, more = {}) => execFileSync(file, args, { stdio: 'inherit', ...more });
function build() {
  const desktop = path.join(ROOT, 'desktop');
  run('rustup', ['toolchain', 'install', 'stable', '--profile', 'minimal', '--no-self-update']);
  run('rustup', ['default', 'stable']);
  run('npm', ['ci'], { cwd: desktop });
  run('npx', ['tauri', 'build', '--bundles', 'app', '--config', 'tests/live/build.json'], { cwd: desktop, env: { ...process.env, COMPANIONS_TRIALS: '1' } });
  return path.join(desktop, 'src-tauri/target/release/bundle/macos/Companions.app');
}

// GitHub's Macs have all motion off, so nothing would slide there. (NSWorkspace says so afterwards as well, and it slides all the same.)
async function withMotion() {
  const domain = 'com.apple.universalaccess', less = ['reduceMotion', '-bool', 'false'];
  // (One of these not being there is no fault: whether windows slide is looked at in each check.)
  const quietly = (file, ...args) => { try { execFileSync(file, args, { stdio: 'pipe' }); } catch (e) { console.log(`(${file} ${args.join(' ')}: ${String(e.stderr || e.message).trim().split('\n')[0]})`); } };
  quietly('sudo', '-n', 'defaults', 'write', `/Library/Preferences/${domain}`, ...less);
  quietly('sudo', '-n', 'defaults', 'write', path.join(os.homedir(), 'Library/Preferences', domain), ...less);
  quietly('defaults', 'write', domain, ...less);
  quietly('defaults', 'delete', 'com.apple.dock', 'workspaces-swoosh-animation-off');
  quietly('sudo', '-n', 'killall', 'cfprefsd');
  quietly('killall', 'Dock');
  await sleep(4000);
}

function openSpaces(tmp) {
  const program = path.join(tmp, 'live-test-spaces');
  run('xcrun', ['swiftc', '-O', '-swift-version', '5', '-suppress-warnings', '-o', program, path.join(import.meta.dirname, 'own-space.swift')]);
  const { child, ask, isGone } = talkTo(program, { called: "The check's look at the window list" });
  return {
    async clock() { return (await ask({ do: 'clock' })).clock; },
    async watch(app, test) { await ask({ do: 'watch', app, test }); },
    async watched() { const { states, looks } = await ask({ do: 'watched' }); return { states, looks }; },
    // A word for the Dock. Answers when it was said, as clock().
    async dock(word) { return (await ask({ do: 'dock', word })).clock; },
    async film(folder) { await ask({ do: 'film', folder }); },
    async filmed() { const { frames, why = null } = await ask({ do: 'filmed' }); return { frames, why }; },
    async sheet(pictures, to) { await ask({ do: 'sheet', pictures, columns: 3, to }); },
    async display(on) { await ask({ do: 'display', on, width: 1280, height: 800 }); },
    async quit() { if (!isGone()) await ask({ do: 'quit' }).catch(() => {}); child.kill(); },
  };
}

// Each film has its pictures from a moment before something was asked for until two seconds later. That one can't be taken says nothing
// about the app.
function filming(helper, tmp, out) {
  const PICTURES = 12, APART = 60;   // on a sheet, and ms from one to the next there
  let count = 0, problem = null;
  return {
    async start() {
      const folder = path.join(tmp, `film-${++count}`);
      fs.mkdirSync(folder);
      problem = null;
      try { await helper.film(folder); } catch (e) { problem = e.message; }
    },
    async end(name, asked) {
      if (problem) { await helper.filmed().catch(() => {}); return `no film: ${problem}`; }
      const { frames, why } = await helper.filmed().catch(e => ({ frames: [], why: e.message })), folder = path.join(out, 'films', name);
      fs.mkdirSync(folder, { recursive: true });
      const all = frames.map(({ at, file }) => ({ ms: Math.round((at - asked) / 1e6), file })).filter(({ ms }) => ms > -150 && ms < 2000);
      const kept = all.map(({ ms, file }) => {
        const words = `${ms < 0 ? '-' : '+'}${String(Math.abs(ms)).padStart(4, '0')}ms`, to = path.join(folder, `${words}.jpg`);
        fs.copyFileSync(file, to);
        return { ms, file: to, words: `${name} ${words}` };
      });
      const chosen = [];
      for (const one of kept) if (!chosen.length || one.ms - chosen.at(-1).ms >= APART) chosen.push(one);
      try {
        for (let i = 0; i < chosen.length; i += PICTURES) await helper.sheet(chosen.slice(i, i + PICTURES), path.join(out, 'films', `${name}-${i / PICTURES + 1}.jpg`));
      } catch (e) { return `a film of ${kept.length} pictures without its sheets: ${e.message}`; }
      return `a film of ${kept.length} pictures${why ? ` (${why})` : ''}`;
    },
  };
}

const MARKS = { pass: '✅', FAIL: '❌', 'not tested': '⚠️ not tested' }, cell = text => String(text).replaceAll('|', '\\|').replaceAll('\n', ' ');
const report = ({ title, about, results, ways, broke }) => [`### ${title}`, '', ...about.map(line => `- ${line}`), ...(broke ? [`- **Not run to the end: ${broke}**`] : []), '',
  '| | Check | What was seen |', '|---|---|---|', ...results.map(({ name, status, detail }) => `| ${MARKS[status]} | ${cell(name)} | ${cell(detail)} |`), '',
  '#### What became of the companions meanwhile', '', 'One on the floor, one on the window that goes to full screen and one on the other, where they had found a place. Times since full screen was asked for, places in the page of the overlay.', '',
  ...ways.map(({ what, id, way }) => `- ${what}, ${id}: ${way.join('; ') || 'the app said nothing of it'}`), ''].join('\n');

const out = freshFolder(options.out ?? path.join(ROOT, 'own-space')), tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'companions-own-space-')), folder = path.join(tmp, 'app');
const version = execFileSync('sw_vers', ['-productVersion'], { encoding: 'utf8' }).trim(), title = `The overlays in a Space of their own, on macOS ${version}`;
const about = [`macOS ${version}`, ...(options.note ? [options.note] : [])], told = { results: [], ways: [] };
let app = null, windows = null, helper = null;
function finish(broke) {
  const log = path.join(folder, 'app.log'), findings = told.results.filter(one => one.status !== 'pass').map(({ name, status, detail }) => `${name}: ${status === 'FAIL' ? '' : 'not tested: '}${detail}`);
  end({ out, tmp }, { title, broke, findings, text: report({ title, about, broke, ...told }),
    files: { 'results.json': JSON.stringify({ about, broke, ...told }, null, 1), ...(fs.existsSync(log) && { 'app.log.jsonl': fs.readFileSync(log, 'utf8') }) },
    outputs: { 'app.output.txt': path.join(folder, 'output.txt') } });
}

let broke = null, watch = null;
try {
  const program = programOf(options.app ?? build());
  spawn('caffeinate', ['-d', '-i', '-w', String(process.pid)], { stdio: 'ignore' }).unref();   // (the screen stays on)
  await withMotion();
  windows = await openHelper(tmp);
  helper = openSpaces(tmp);
  const screen = await windows.screen(), ids = castOf(allDesigns()).four.slice(0, 3);
  about.push(`a screen of ${screen.width} x ${screen.height} (scale ${screen.scale}), the work area ${JSON.stringify(screen.work)}`, `the companions ${ids.join(', ')}`);
  // (Whatever holds it up then: the app, the helpers and what is on the screen end with this process.)
  watch = setTimeout(() => { finish(`it was not done after ${LONGEST / 60000} minutes`); process.exit(1); }, LONGEST);
  fs.mkdirSync(folder);
  app = startApp({ program, folder, env: { COMPANIONS_DEBUG_COMPANIONS: ids.join(), COMPANIONS_DEBUG_APPS: '0' },
    settings: { 'desktop.hinted': '1', 'desktop.flashingTold': '1', 'desktop.axOffered': 'again', language: 'en', weather: 'off', ...Object.fromEntries(ids.map(id => [`companion.${id}`, JSON.stringify({ activity: 'still' })])) } });
  await ownSpace({ app, ids, windows, helper, films: filming(helper, tmp, out), work: screen.work, clock: { now: Date.now, sleep }, told, tell: console.log });
} catch (e) { broke = e.stack || String(e); } finally {
  clearTimeout(watch);
  await app?.end();
  await helper?.quit();
  await windows?.quit();
}
finish(broke);
