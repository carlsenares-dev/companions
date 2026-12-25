// Whether a page's places follow what a real browser shows on a real screen: the made-up player in Chrome and in Safari,
// its queue closed, opened over the page, and closed again. The bench asks elements it made itself what lies at a point;
// here the finder asks the browser (src-tauri/src/system/macos/apps/tests.rs, live_places_of_a_page).
//   node desktop/tests/lines/live.mjs [chrome|safari]
// Only for a Mac nobody works on: both browsers open in front of everything. What runs it needs the Accessibility
// permission. The pictures the places are held against come from the hidden test browser, in the window's own size.
import { execFileSync, spawn } from 'node:child_process';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import readline from 'node:readline';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { findBrowser } from '../../../web/test/browser.mjs';
import { launchBrowser, sleep } from '../../../web/test/harness.mjs';
import { measure } from './measure.mjs';
import { pictureOf, record } from './page.mjs';

const PAGES = fileURLToPath(new URL('./pages/', import.meta.url)), DESKTOP = fileURLToPath(new URL('../../', import.meta.url));
// Within this time after the queue opened or closed the places have to follow, which nothing tells the finder: it asks for
// one line after the other again (ROUND in src-tauri/src/system/covered.rs), then for all others at once, and reads the
// page. And which part of the places has to be on a line then. At the start it gets to know the whole page first.
const FOLLOWS = 3000, KNOWN = 20000, ENOUGH = 0.9;
// The page asks a few times a second which of its two looks it has.
const FOLLOW = `<script>setInterval(async () => { const now = await (await fetch('/now')).text(); if (document.body.className !== now) document.body.className = now; }, 150);</script>`;

async function served(look) {
  const server = http.createServer((req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    if (req.url === '/now') return res.end(look.now);
    const file = req.url === '/pictures.js' ? 'pictures.js' : 'player.html';
    res.setHeader('Content-Type', file.endsWith('.js') ? 'text/javascript; charset=utf-8' : 'text/html; charset=utf-8');
    res.end(fs.readFileSync(path.join(PAGES, file), 'utf8') + (file === 'player.html' ? FOLLOW : ''));
  });
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  return { url: `http://127.0.0.1:${server.address().port}/`, close() { server.closeAllConnections(); server.close(); } };
}

const BROWSERS = {
  async chrome(url) {
    const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'companions-lines-live-'));
    const child = spawn(findBrowser(), ['--mute-audio', '--disable-audio-output', '--no-first-run', '--no-default-browser-check', `--user-data-dir=${profile}`, '--window-position=40,60', '--window-size=1200,760', url], { stdio: 'ignore' });
    await sleep(6000);
    return { pid: child.pid, async close() { child.kill(); await sleep(1500); fs.rmSync(profile, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 }); } };
  },
  async safari(url) {
    execFileSync('open', ['-a', 'Safari', url]);
    await sleep(8000);
    const pid = Number(execFileSync('pgrep', ['-x', 'Safari'], { encoding: 'utf8' }).trim().split('\n')[0]);
    return { pid, async close() { process.kill(pid); await sleep(1500); } };
  },
};

// The finder's own look at that program's window. `latest()`: the places as it told them last.
function finder(pid, seconds) {
  const child = spawn('cargo', ['test', '--manifest-path', path.join(DESKTOP, 'src-tauri/Cargo.toml'), '--lib', 'live_places_of_a_page', '--', '--ignored', '--nocapture'],
    { env: { ...process.env, COMPANIONS_AX_WINDOW: String(pid), COMPANIONS_WATCH_SECONDS: String(seconds) }, stdio: ['ignore', 'pipe', 'inherit'], detached: true });
  const told = [], said = [];
  readline.createInterface({ input: child.stdout }).on('line', line => {
    if (line.startsWith('places ')) told.push({ at: Date.now(), ...JSON.parse(line.slice(7)) }); else said.push(line);
  });
  // (cargo and the test it runs)
  return { told, said, latest: () => told.at(-1), close: () => { try { process.kill(-child.pid); } catch { /* gone */ } } };
}

async function check(name, hidden) {
  const look = { now: 'closed' }, server = await served(look), problems = [];
  const browser = await BROWSERS[name](server.url), find = finder(browser.pid, 300);
  try {
    for (let k = 0; k < 240 && !find.latest()?.places.length; k++) await sleep(500);
    if (!find.latest()?.places.length) return [`no places in its page (${find.said.filter(Boolean).slice(-4).join('; ')})`];
    await sleep(KNOWN);
    const view = [0, 0, ...find.latest().size], pictures = {};
    for (const now of ['closed', 'open']) pictures[now] = pictureOf(await record(hidden.cdp, pathToFileURL(path.join(PAGES, 'player.html')).href, { view, then: `document.body.className = '${now}'` }));
    const against = (now, { places }) => measure({ view }, pictures[now], places.map(([x1, x2, y, byHand], id) => ({ id, x1, x2, y, byHand })), 3).places;
    let covered = null;
    for (const [k, now] of ['closed', 'open', 'closed'].entries()) {
      const from = Date.now();
      look.now = now;
      // What is wrong with the places as they are now, for this look of the page.
      const wrong = () => {
        const places = against(now, find.latest()), right = places.filter(p => p.seen).length, out = [];
        if (!places.length || right < places.length * ENOUGH) out.push(`${right} of ${places.length} places are on a line`);
        // (The page's own lines that the queue hides: they have places before and after, and none while it is open.)
        if (!k) { const open = against('open', find.latest()); covered = places.filter((p, i) => p.seen && !open[i].seen); }
        const there = covered.filter(c => places.some(p => p.y === c.y && p.x1 < c.x2 && c.x1 < p.x2)).length;
        if (!covered.length) out.push('the queue hides none of the places, so this shows nothing');
        else if (now === 'open' ? there > 0 : there < covered.length) out.push(`${there} of the ${covered.length} places it hides are offered`);
        return { places, right, out };
      };
      let is = wrong(), told = find.latest(), after = 0;
      while (k && is.out.length && Date.now() - from < FOLLOWS * 3) {
        await sleep(100);
        if (find.latest() !== told) { told = find.latest(); is = wrong(); after = told.at - from; console.log(`  after ${after} ms: ${is.places.length} places, ${is.right} on a line${is.out.length ? `; ${is.out.join(', ')}` : ''}`); }
      }
      console.log(`${name}, queue ${now}${k > 1 ? ' again' : ''}: ${is.places.length} places, ${is.right} on a line${k ? is.out.length ? ', never right' : `, right after ${after} ms` : ''}; the browser's answers come up to ${find.latest().late ?? '?'} ms late`);
      for (const p of is.places) if (!p.seen) console.log(`  on none: ${p.x1} to ${p.x2}, ${p.y} down${p.byHand ? ', by hand' : ''}`);
      problems.push(...is.out.map(o => `queue ${now}${k > 1 ? ' again' : ''}: ${o}`));
      if (k && !is.out.length && after > FOLLOWS) problems.push(`queue ${now}${k > 1 ? ' again' : ''}: right only after ${after} ms`);
      await sleep(3000);
    }
  } finally { find.close(); await browser.close(); server.close(); }
  return problems;
}

const args = process.argv.slice(2);
if (process.platform !== 'darwin' || !process.env.CI) {
  console.error('This opens browsers in front of everything: only on a Mac of a test service (CI=1).');
  process.exit(2);
}
execFileSync(process.execPath, [path.join(DESKTOP, 'scripts/stage.mjs')], { stdio: 'inherit' });
execFileSync('cargo', ['test', '--manifest-path', path.join(DESKTOP, 'src-tauri/Cargo.toml'), '--lib', '--no-run'], { stdio: 'inherit' });
const hidden = await launchBrowser();
let failed = false;
try {
  for (const name of args.length ? args : ['chrome', 'safari']) {
    const problems = await check(name, hidden);
    for (const p of problems) console.log(`${name}: ${p}`);
    failed ||= problems.length > 0;
  }
} finally { await hidden.close(); }
process.exit(failed ? 1 : 0);
