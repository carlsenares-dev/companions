// Whether a page's places follow what a real browser shows on a real screen, in Chrome and in Safari: the made-up player,
// its queue closed, opened over the page, and closed again, and a page of pictures that opens with a notice over one row of
// them and closes it after a while. The bench asks elements it made itself what lies at a point; here the finder asks the
// browser (src-tauri/src/system/macos/apps/tests.rs, live_places_of_a_page).
//   node desktop/tests/lines/live.mjs [chrome|safari[:player|:notice][@<size>]] …
// Without any: both pages in both with companions as large as the app has them at first, and the player in Chrome once more
// with larger ones, whose heads come up to what is further above a line.
// Only for a Mac nobody works on: both browsers open in front of everything. What runs it needs the Accessibility
// permission. The pictures the places are held against come from the hidden test browser, in the window's own size.
import { execFileSync, spawn } from 'node:child_process';
import path from 'node:path';
import readline from 'node:readline';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { launchBrowser, sleep } from '../../../web/test/harness.mjs';
import { BROWSERS, PAGES, served } from './browsers.mjs';
import { again, closed, left, opened } from './follow.mjs';
import { measure } from './measure.mjs';
import { pictureOf, record } from './page.mjs';

const DESKTOP = fileURLToPath(new URL('../../', import.meta.url));
// Nothing tells the finder that the queue opened or closed: it asks for one line after the other again (ROUND in
// src-tauri/src/system/covered.rs), and once one isn't as before nobody chooses any other until that was asked for as well.
// So this long after it opened companions choose none of the places it hides any more; a person can still put one there for a
// moment. The lines it leaves free are chosen again while it is still open, and this long after it closed all are back. At the
// start the finder gets to know the whole page first. The notice is open so long, and what holds for the queue holds for it
// from when the finder first told of any place; only for coming back it has longer (NOTICE_GONE).
const SAFE = 3000, BACK = { chrome: 12000, safari: 20000 }, KNOWN = 20000, NOTICE_GONE = 20000;   // (a line under a notice was only a guess until then: Chrome took 11 s once)
// Which part of the places has to be on a line.
const ENOUGH = 0.9;
// How large the companions are that places are looked for: the app's own default (app/store.js), and a larger one.
const SIZE = 3, LARGER = 5;

// The finder's own look at that program's window. `latest()`: the places as it told them last; `asking`: what its questions took,
// second by second; `heard`: the questions and answers themselves.
function finder(pid, seconds, size) {
  const child = spawn('cargo', ['test', '--manifest-path', path.join(DESKTOP, 'src-tauri/Cargo.toml'), '--lib', 'live_places_of_a_page', '--', '--ignored', '--nocapture'],
    { env: { ...process.env, COMPANIONS_AX_WINDOW: String(pid), COMPANIONS_WATCH_SECONDS: String(seconds), COMPANIONS_SIZE: String(size) }, stdio: ['ignore', 'pipe', 'inherit'], detached: true });
  const told = [], asking = [], heard = [], said = [];
  readline.createInterface({ input: child.stdout }).on('line', line => {
    if (line.startsWith('places ')) told.push({ at: Date.now(), ...JSON.parse(line.slice(7)) });
    else if (line.startsWith('asking ')) asking.push({ at: Date.now(), ...JSON.parse(line.slice(7)) });
    else if (line.startsWith('said ')) heard.push(line.slice(5));
    else said.push(line);
  });
  // (cargo and the test it runs)
  return { told, asking, heard, said, latest: () => told.at(-1), close: () => { try { process.kill(-child.pid); } catch { /* gone */ } } };
}

const ms = t => (t === null ? 'never' : `after ${t} ms`);
// What the questions took since then: the passes, how many questions in one, and how long the browser needs for one.
function asked(asking, from) {
  const all = asking.filter(a => a.at > from + 1000), sum = f => all.reduce((n, a) => n + f(a), 0), passes = sum(a => a.passes), n = sum(a => a.asked), others = sum(a => a.others);
  if (!passes) return 'nothing told of the questions';
  return `${(passes / all.length).toFixed(1)} passes a second, ${(sum(a => a.pass * a.passes) / passes).toFixed(1)} ms each; ${(n / passes).toFixed(2)} questions a pass, ${(sum(a => a.each * a.asked) / Math.max(1, n)).toFixed(1)} ms each, the slowest ${Math.max(...all.map(a => a.slowest)).toFixed(1)} ms; ${others} other calls, ${(sum(a => a.other * a.others) / Math.max(1, others)).toFixed(1)} ms each; the page read ${all.at(-1).reads - all[0].reads} times`;
}

// What was told at one moment, held against the page as it is then.
function entry(seen, now, one, after, over) {
  const places = seen(now, one), on = places.filter(p => p.hidden);
  console.log(`  after ${after} ms: ${places.length} places; of those the ${over} hides ${on.filter(p => !p.byHand).length} that companions choose and ${on.filter(p => p.byHand).length} by hand`);
  return { after, places };
}

// The page changes its look: what the finder told just before that, and all it tells until `time` is over or it was `enough`.
async function follows({ find, look, seen }, now, over, time, enough) {
  const from = Date.now(), history = [{ after: 0, places: seen(now, find.latest()) }];
  let told = find.latest();
  look.now = now;
  while (Date.now() < from + time) {
    await sleep(50);
    for (const one of find.told.slice(find.told.indexOf(told) + 1)) {
      history.push(entry(seen, now, one, one.at - from, over));
      told = one;
    }
    if (enough(history) && Date.now() - from > 4000) break;
  }
  return { from, history };
}

// How the places are in the end; what is wrong about those that companions choose themselves.
function ends({ which, find }, what, { places }, from) {
  const free = places.filter(p => !p.byHand), right = free.filter(p => p.seen).length;
  console.log(`${which}, ${what}: ${places.length} places, ${places.filter(p => p.seen).length} on a line; of ${free.length} that companions choose ${right}; the browser's answers come up to ${find.latest().late ?? '?'} ms late`);
  for (const p of places) if (!p.seen) console.log(`  on none: ${p.x1} to ${p.x2}, ${p.y} down${p.byHand ? ', by hand' : ''}`);
  console.log(`  ${asked(find.asking, from)}`);
  return { free, wrong: right < free.length * ENOUGH ? [`${what}: ${right} of ${free.length} places that companions choose are on a line`] : [] };
}
const list = places => places.map(p => `${p.x1} to ${p.x2}, ${p.y} down${p.byHand ? ', by hand' : ''}`).join('; ');

// The player: its queue closed, open, and closed again.
async function player(at) {
  const { name, find, seen } = at, problems = [];
  const known = seen('closed', find.latest()), before = known.filter(p => p.seen);
  for (const [k, now] of ['closed', 'open', 'closed'].entries()) {
    const what = `queue ${now}${k > 1 ? ' again' : ''}`;
    const { from, history } = await follows(at, now, 'queue', k ? BACK[name] + 5000 : 0, history => {
      const free = left(before, history.at(-1));
      return k === 1 ? opened(history).gone !== null && free.chosen === free.all : closed(known, history).back !== null;
    });
    const does = k === 1 ? opened(history) : closed(known, history), { places } = history.at(-1), { free, wrong } = ends(at, what, history.at(-1), k ? from : 0);
    const visible = k === 1 ? left(before, history.at(-1)) : null;
    problems.push(...wrong);
    if (k !== 1 && !free.length) problems.push(`${what}: companions choose nothing at all`);
    if (k === 1) {
      const theirs = history[0].places.filter(p => p.hidden && !p.byHand).length;
      console.log(`  it hides ${does.hides} places, ${theirs} of them that companions choose; noticed ${ms(does.noticed)}, chosen by nobody ${ms(does.safe)}, gone by hand too ${ms(does.gone)}`);
      console.log(`  it leaves ${visible.all} lines free that companions chose, they choose ${visible.chosen} of them again; now ${list(places)}`);
      if (visible.chosen < visible.all) problems.push(`${what}: companions choose ${visible.chosen} of the ${visible.all} lines it leaves free`);
      if (!visible.all && !free.length) problems.push(`${what}: companions choose nothing at all, neither what it leaves free nor what is in it`);
      if (theirs < 3) problems.push(`${what}: it hides only ${theirs} places that companions choose, so this shows nothing`);
      if (does.safe === null || does.safe > SAFE) problems.push(`${what}: companions choose places it hides, ${does.safe === null ? 'to the end' : `for ${does.safe} ms`}`);
    } else if (k) {
      console.log(`  noticed ${ms(does.noticed)}, all back ${ms(does.back)}`);
      if (does.back === null || does.back > BACK[name]) problems.push(`${what}: all places back ${ms(does.back)}, not within ${BACK[name]} ms`);
    }
    await sleep(3000);
  }
  return problems;
}

// The page of pictures: a notice lies over one row of them when it opens, and the page tells of the words and buttons in it,
// but not of the notice. The finder knows it no other way. After a while it closes.
async function notice(at) {
  const { name, find, seen, pages } = at, problems = [], start = find.told.findIndex(t => t.places.length);
  // The tops of the pictures it hides: what has to be there once it closed, whatever the finder thought of them before.
  const tops = pages.closed.els.filter(e => e.role === 'AXImage').map(({ rect: [x1, y, x2] }) => [x1, x2, y, false, `picture at ${x1}, ${y}`]);
  const row = seen('closed', { places: tops }).filter(p => p.hidden), free = seen('open', { places: tops }).filter(p => p.seen && !p.hidden);
  if (row.length < 3) problems.push(`notice open: it hides only ${row.length} pictures, so this shows nothing`);
  const from = find.told[start].at, history = find.told.slice(start).map(one => entry(seen, 'open', one, one.at - from, 'notice'));
  const over = opened(history), then = history.at(-1), first = ends(at, 'notice open', then, 0);
  const behind = history.filter(h => h.places.some(p => p.hidden && !p.byHand)).map(h => h.after);
  console.log(`  open for ${Date.now() - from} ms; it hides ${row.length} pictures: chosen by nobody ${ms(over.safe)}${behind.length ? ` (chosen from ${behind[0]} ms on)` : ' (at no moment)'}, none by hand ${ms(over.gone)}`);
  console.log(`  of ${free.length} pictures that show companions choose ${free.filter(b => again(b, then.places)).length}; now ${list(then.places)}`);
  problems.push(...first.wrong);
  if (!first.free.length) problems.push('notice open: companions choose nothing at all, so this shows nothing');
  if (over.safe === null || over.safe > SAFE) problems.push(`notice open: companions choose places it hides, ${over.safe === null ? 'to the end' : `the last time until ${over.safe} ms after the first places`}`);
  const { from: shut, history: after } = await follows(at, 'closed', 'notice', NOTICE_GONE + 5000, history => closed(row, history).back !== null);
  const does = closed(row, after), last = ends(at, 'notice closed', after.at(-1), shut);
  console.log(`  noticed ${ms(does.noticed)}, all ${row.length} there ${ms(does.back)}; now ${list(after.at(-1).places)}`);
  problems.push(...last.wrong);
  if (does.back === null || does.back > NOTICE_GONE) problems.push(`notice closed: all places back ${ms(does.back)}, not within ${NOTICE_GONE} ms`);
  return problems;
}

// Each round: its page, the look that has at first, and what is done there.
const ROUNDS = { player: { file: 'player.html', first: 'closed', play: player }, notice: { file: 'notice.html', first: 'open', play: notice } };

async function check(which, hidden) {
  const [, name, round = 'player', size = SIZE] = /^(\w+)(?::(\w+))?(?:@(\d+))?$/.exec(which), { file, first, play } = ROUNDS[round];
  const look = { now: first }, server = await served(file, look);
  const browser = await BROWSERS[name](server.url), find = finder(browser.pid, 300, size);
  try {
    for (let k = 0; k < 240 && !find.latest()?.places.length; k++) await sleep(500);
    if (!find.latest()?.places.length) return [`no places in its page (${find.said.filter(Boolean).slice(-4).join('; ')})`];
    await sleep(KNOWN);
    const view = [0, 0, ...find.latest().size], pages = {}, pictures = {};
    for (const now of ['closed', 'open']) {
      pages[now] = await record(hidden.cdp, pathToFileURL(path.join(PAGES, file)).href, { view, then: `document.body.className = '${now}'` });
      pictures[now] = pictureOf(pages[now]);
    }
    const against = (now, places) => measure({ view }, pictures[now], places.map(([x1, x2, y, byHand, line], id) => ({ id, x1, x2, y, byHand, line })), +size).places;
    // The places as they are, each with whether it is on a line now and whether the queue or the notice hides it when it is open.
    const seen = (now, { places }) => { const open = against('open', places), is = against(now, places); return against('closed', places).map((p, i) => ({ ...p, seen: is[i].seen, hidden: p.seen && !open[i].seen })); };
    return await play({ which, name, find, look, seen, pages });
  } finally {
    find.close(); await browser.close(); server.close();
    console.log(`${which}, what the finder asked and heard:\n${find.heard.join('\n')}`);
  }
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
  for (const which of args.length ? args : ['chrome', 'safari', `chrome@${LARGER}`, 'chrome:notice', 'safari:notice']) {
    const problems = await check(which, hidden);
    for (const p of problems) console.log(`${which}: ${p}`);
    failed ||= problems.length > 0;
  }
} finally { await hidden.close(); }
process.exit(failed ? 1 : 0);
