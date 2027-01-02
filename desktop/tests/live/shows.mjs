// Only for trying: what of a canvas comes onto the screen of a Mac that GitHub lends out. The built app runs four times, with its 2d contexts as they are
// and made in memory (willReadFrequently: all of them, only the overlay's own canvas, all but that one), and each time a picture of
// the screen is taken. Beside the companions are squares made in ten ways (shows-page.js), in the app's overlay and in an ordinary
// window with a web view that has nothing of the app (shows.swift).
//
//   node desktop/tests/live/shows.mjs
//
// It puts one line into the overlay's window (src-tauri/src/overlay/desktop.rs) before it builds the app, and takes it out again
// afterwards: a script from a file that COMPANIONS_TRY_FILE names. So it runs only on a Mac that GitHub lends out. There: Actions >
// Long random runs, the kind tests, with this file as the script. About twelve minutes, most of it for the build.
//
// What it writes is in the folder shows of the repository: report.md, results.json, a picture for each of the four, and
// without-and-with.png, the first two beside each other. Exit code 1 when the companions aren't seen with every canvas in memory.
import { execFileSync, spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import readline from 'node:readline';
import { setTimeout as sleep } from 'node:timers/promises';
import { freshFolder } from '../../../tools/lib/out-folder.mjs';
import { decodePng } from '../../../web/test/png.mjs';
import { encodePng } from '../lines/png.mjs';
import { programOf, startApp } from './app.mjs';
import { allDesigns, castOf, designOf } from './cast.mjs';
import { companionIn, notResting, shareOf } from './log.mjs';
import { take } from './picture.mjs';
import { end, lentOut } from './unattended.mjs';

const HERE = import.meta.dirname, ROOT = path.resolve(HERE, '../../..');
if (process.platform !== 'darwin' || !lentOut()) { console.error('This changes the source before it builds the app: it runs only on a Mac that GitHub lends out.'); process.exit(2); }

const WAYS = { none: 'as it is', all: 'every canvas in memory', stage: "only the overlay's own canvas in memory", others: "all in memory but the overlay's own canvas" };
const SQUARES = ['an element, no canvas', 'plain, painted once', 'plain, painted in every frame', 'plain, filled by putImageData', 'plain, a plain one drawn onto it', 'plain, one in memory drawn onto it',
  'in memory, painted', 'in memory, filled by putImageData', 'in memory, a plain one drawn onto it', 'in memory, a plain one filled by putImageData drawn onto it'];
const [SIDE, STEP, LEFT] = [40, 48, 24], COLOR = [255, 128, 0], IN_APP = 130, IN_WINDOW = 20;   // (the squares' places: shows-page.js)
const SEEN = 0.25;   // so much of a companion's place in its colors counts as seen (picture.mjs)

const run = (file, args, more = {}) => execFileSync(file, args, { stdio: 'inherit', ...more });
const quietly = (file, args) => { try { return execFileSync(file, args, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim(); } catch (e) { return `(${e.message.split('\n')[0]})`; } };

function build() {
  const desktop = path.join(ROOT, 'desktop'), file = path.join(desktop, 'src-tauri/src/overlay/desktop.rs'), before = fs.readFileSync(file, 'utf8');
  const at = 'WebviewWindowBuilder::new(app, label, WebviewUrl::App(PAGE.into()))\n';
  if (before.split(at).length !== 2) throw new Error(`${file} makes its window in another way`);
  fs.writeFileSync(file, before.replace(at, `${at}        .initialization_script(std::env::var("COMPANIONS_TRY_FILE").ok().and_then(|f| std::fs::read_to_string(f).ok()).unwrap_or_default())\n`));
  try {
    run('rustup', ['toolchain', 'install', 'stable', '--profile', 'minimal', '--no-self-update']);
    run('rustup', ['default', 'stable']);
    run('npm', ['ci'], { cwd: desktop });
    run('npx', ['tauri', 'build', '--bundles', 'app', '--config', 'tests/live/build.json'], { cwd: desktop });
  } finally { fs.writeFileSync(file, before); }
  return path.join(desktop, 'src-tauri/target/release/bundle/macos/Companions.app');
}

const pageFile = (tmp, way, top) => {
  const file = path.join(tmp, `page-${way}-${top}.js`);
  fs.writeFileSync(file, fs.readFileSync(path.join(HERE, 'shows-page.js'), 'utf8').replace('%WAY%', way).replace('%TOP%', String(top)));
  return file;
};

// The ordinary window, and what it says of itself once its page is there.
async function openWindow(tmp) {
  const program = path.join(tmp, 'shows');
  run('xcrun', ['swiftc', '-O', '-swift-version', '5', '-suppress-warnings', '-o', program, path.join(HERE, 'shows.swift')]);
  const child = spawn(program, [pageFile(tmp, 'none', IN_WINDOW)], { stdio: ['pipe', 'pipe', 'inherit'] }), lines = readline.createInterface({ input: child.stdout });
  process.once('exit', () => child.kill('SIGKILL'));
  const said = await Promise.race([new Promise(done => lines.once('line', line => done(JSON.parse(line)))), new Promise(done => child.once('exit', () => done(null))), sleep(60000, null)]);
  if (!said) throw new Error("the ordinary window didn't come");
  return said;
}

async function settled(app, ids, longest = 90000) {
  let why = 'the app says nothing';
  for (const until = Date.now() + longest; Date.now() < until; await sleep(200)) {
    if (app.exit) throw new Error(`the app has ended: ${app.exit.why}`);
    app.log.read();
    const overlay = app.log.last('overlay', e => e.primary)?.overlay, where = overlay && app.log.last('where', e => e.overlay === overlay);
    if (!where) continue;
    why = ids.map(id => notResting(companionIn(where, id), where)).find(Boolean);
    if (!why) return { bounds: app.log.last('overlay', e => e.primary).bounds, unit: app.log.last('page', e => e.overlay === overlay && e.config)?.config.unit ?? 1, where };
  }
  throw new Error(`they don't come to rest: ${why}`);
}

const percent = share => `${Math.round(share * 100)} %`;
// The middle of each square, by the place of its page on the screen.
const squaresIn = (picture, scale, { left, top }, row) => SQUARES.map((_, i) => {
  const l = left + LEFT + i * STEP + 8, t = top + row + 8, size = SIDE - 16;
  return shareOf(picture, { l: l * scale, t: t * scale, r: (l + size) * scale, b: (t + size) * scale }, [COLOR], 60);
});
function beside(pictures, file) {
  const width = pictures.reduce((sum, p) => sum + p.width + 8, -8), height = Math.max(...pictures.map(p => p.height)), data = Buffer.alloc(width * height * 4, 255);
  let x = 0;
  for (const p of pictures) {
    for (let y = 0; y < p.height; y++) Buffer.from(p.data.buffer, p.data.byteOffset + y * p.width * 4, p.width * 4).copy(data, (y * width + x) * 4);
    x += p.width + 8;
  }
  fs.writeFileSync(file, encodePng({ width, height, data }));
}

const out = freshFolder(path.join(ROOT, 'shows')), tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'companions-shows-'));
const version = quietly('sw_vers', ['-productVersion']), title = `What of a canvas comes onto the screen, on macOS ${version}`;
const about = [`macOS ${version} (${quietly('sw_vers', ['-buildVersion'])}), WebKit ${quietly('defaults', ['read', '/System/Library/Frameworks/WebKit.framework/Resources/Info.plist', 'CFBundleVersion'])}`];
const tries = [], outputs = {}, pictures = {};
let broke = null, app = null;
try {
  const program = programOf(build()), window = await openWindow(tmp), ids = castOf(allDesigns()).four.slice(0, 3);
  spawn('caffeinate', ['-d', '-i', '-w', String(process.pid)], { stdio: 'ignore' }).unref();   // (the screen stays on)
  about.push(`graphics devices the system names: ${window.devices.join(', ') || 'none'}`, `the companions ${ids.join(', ')}`);
  for (const way of Object.keys(WAYS)) {
    const folder = path.join(tmp, way);
    fs.mkdirSync(folder);
    app = startApp({ program, folder, env: { COMPANIONS_TRY_FILE: pageFile(tmp, way, IN_APP), COMPANIONS_DEBUG_COMPANIONS: ids.join(), COMPANIONS_DEBUG_APPS: '0' },
      settings: { 'desktop.hinted': '1', 'desktop.flashingTold': '1', 'desktop.axOffered': 'again', language: 'en', weather: 'off', ...Object.fromEntries(ids.map(id => [`companion.${id}`, JSON.stringify({ activity: 'still' })])) } });
    outputs[`${way}.output.txt`] = path.join(folder, 'output.txt');
    await settled(app, ids);
    await sleep(2000);
    const { bounds, unit, where } = await settled(app, ids), file = path.join(out, `${way}.png`), problem = take(file);
    if (problem) throw new Error(problem);
    const picture = pictures[way] = decodePng(fs.readFileSync(file)), scale = picture.width / (bounds.right - bounds.left);
    const seen = ids.map(id => {
      const { l, t, r, b } = companionIn(where, id).body, x = v => (bounds.left + v * unit) * scale, y = v => (bounds.top + v * unit) * scale;
      const colors = Object.values(designOf(id).body.palette ?? {}).map(c => [1, 3, 5].map(i => parseInt(c.slice(i, i + 2), 16))).filter(c => Math.max(...c) - Math.min(...c) > 60);   // (not black, the color of the desktop there)
      return { id, share: shareOf(picture, { l: x(l), t: y(t), r: x(r), b: y(b) }, colors) };
    });
    const one = { way, seen, squares: { app: squaresIn(picture, scale, bounds, IN_APP), window: squaresIn(picture, scale, window, IN_WINDOW) } };
    tries.push(one);
    console.log(`${WAYS[way]}: ${seen.map(({ id, share }) => `${id} ${percent(share)}`).join(', ')}; squares in the app ${one.squares.app.map(percent).join(' ')}; in the window ${one.squares.window.map(percent).join(' ')}`);
    await app.end();
    await sleep(1500);
  }
  beside([pictures.none, pictures.all], path.join(out, 'without-and-with.png'));
} catch (e) { broke = e.stack || String(e); } finally { await app?.end(); }

const isSeen = one => one.seen.every(({ share }) => share >= SEEN), all = tries.find(one => one.way === 'all');
const findings = all && !isSeen(all) ? ['with every canvas in memory the companions are not seen either'] : [];
const text = [`### ${title}`, '', ...about.map(line => `- ${line}`), ...(broke ? [`- **Not run to the end: ${broke}**`] : []), '',
  'How much of each companion\'s place is in its colors:', '', '| | seen | |', '|---|---|---|',
  ...tries.map(one => `| ${WAYS[one.way]} | ${isSeen(one) ? 'yes' : 'NO'} | ${one.seen.map(({ id, share }) => `${id} ${percent(share)}`).join(', ')} |`), '',
  'How much of each square is in its color, in the app\'s overlay (in each of the four) and in an ordinary window:', '', '| | overlay | window |', '|---|---|---|',
  ...SQUARES.map((name, i) => `| ${i + 1}. ${name} | ${tries.map(one => percent(one.squares.app[i])).join(', ')} | ${tries.map(one => percent(one.squares.window[i])).join(', ')} |`), ''].join('\n');
end({ out, tmp }, { title, text, broke, findings, files: { 'results.json': JSON.stringify({ about, broke, tries }, null, 1) }, outputs });
process.exit();
