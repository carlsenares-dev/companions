// Scrolls and changes web pages at random while companions move about on them, and looks for one that falls, or is gone,
// although the line of text it was on its way to is still there. The website's own code (web/embed.js) runs on the test
// pages in web/test/world/, in a headless Chrome.
//
//   node tools/soak/scroll.mjs [--for <seconds>] [--seed <number>] [--round <number>]     (60 seconds, seed 1)
//
// It plays rounds: one page on a desktop or a phone, eight companions that get about in different ways, with the option
// scroll 'fall' or 'ride' (web/README.md), and twice 26 busy seconds and 13 quiet ones. While it's busy the page scrolls
// (a little, gliding, a jump and often back again, a box in it, by a script of its own), a text gets longer or shorter, an
// element is out for a moment or replaced by its copy, and the window gets narrower or wider. --round plays only that one.
//
// Time is the page's own: a pretend clock goes on by a sixtieth of a second with every frame, as fast as Chrome draws
// them, and every random number comes from the seed. So a round goes the same way again, as far as Chrome does.
//
// Reported, each with what plays it again:
//   - an error in the console, a companion taken off
//   - a page that "stands still": ten seconds without a frame, with where its code is then and for whom
//   - a companion under way that lost its line though it was there, says the page itself: it lay in view, and within a
//     second it has a place again and looks as it did then. Either it was "missing for a moment" (also right after its
//     text changed, which leaves the line where it is), or it has "another id" (its element was replaced by a copy between two frames;
//     one that was off the page for a frame or more really was gone, and its copy is rightly another). With 'ride' also a
//     line that was "not kept though the page only scrolled" (one that went out with the page: a fixed bar or a sticky
//     head that stays on the screen didn't, the page moved against it).
//   - one that "jumped": the line it is on or goes to went on in another element (the page drew a part of itself anew) that
//     doesn't look the same, or isn't where the old one was: on the other side of something that stayed, say
//   - one that is "nowhere": visible, but more than its own size off the page for two seconds, and not on its way to a
//     place in view (or for ten seconds, whatever it does)
//   - one that is "out of sight" for ten seconds on a quiet page that has room for it
// Counted: moves that ended because their ground was gone, rightly and wrongly. With 'ride' the page keeps the line
// somebody stands on or goes to, but not one in the middle of a route: those are counted on their own, with whether the
// companion was back in sight within ten quiet seconds.
//
// Exit code 1 with a finding, or when no move ended because its ground was gone: then it tested nothing. 2 for an option it
// doesn't know, or when a place in the code it looks inside of isn't there any more (LOOKS below).
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { ROOT, sleep, serve, launchBrowser, openTarget } from '../../web/test/harness.mjs';
import { randomFrom, seedOf } from '../../preview/gallery/random.js';
import { readOptions } from './options.mjs';

const PAGES = ['article', 'scroller', 'sticky', 'spa', 'blog', 'docs'];   // (long texts, one with a box that scrolls, fixed bars, one that swaps its content)
const SCREENS = { desktop: { width: 1280, height: 800, widths: [1280, 1080, 860, 680] }, phone: { width: 390, height: 844, mobile: true, widths: [390, 360, 320] } };
const COMPANIONS = 8, SIZE = { desktop: 4, phone: 3 };
const CHUNK = 300;                       // frames the page plays between two answers
const STILL = 10000;                     // ms without a frame after which a page stands still
const START = 60000;                     // ms a page may take to come up
const TELL = 4;                          // findings of one kind printed for a round (the last lines count them all)

// What it needs to see inside, written into the code on its way to the browser: [file, the place, what stands there then].
const LOOKS = [
  ['/web/page-world.js', 'if (!n) { n = nextId++; ids.set(el, n); }', "if (!n) { n = nextId++; ids.set(el, n); globalThis.__soak.elements.set('w' + n, el); }"],
  ['/web/page-world.js', 'ids.set(el, ids.get(old));', "ids.set(el, ids.get(old)); globalThis.__soak.elements.set(idOf(el), el);"],
  ['/runtime/index.js', 'const previous = me.anchor || me.dest, up = ', 'if (groundGone(me)) globalThis.__soak.lost(me); const previous = me.anchor || me.dest, up = '],
  ['/engine/travel.js', 'let ok = true;', 'globalThis.__soak.sent(me, way); let ok = true;'],
  ['/engine/travel.js', 'const me = g.me, s = me.s, ledges = byHand ? discoverLedges({ byHand }) : ledgesFor(me);', "const me = g.me, s = me.s, ledges = byHand ? discoverLedges({ byHand }) : ledgesFor(me); globalThis.__soak.sent(me, 'falling');"],
];
export async function changed(places) {
  const files = new Map();
  for (const [file, place, there] of places) {
    const text = files.get(file) ?? await readFile(path.join(ROOT, file), 'utf8');
    if (text.split(place).length !== 2) throw new Error(`${file.slice(1)} doesn't have this place once any more, so this run can't look inside:\n  ${place}\nBring tools/soak/scroll.mjs in line with it.`);
    files.set(file, text.replace(place, () => there));
  }
  return files;
}
// A page of web/test/world/ with the website's code in place of its test host. (Not the built script: it is made of the
// same modules, and here nothing has to be installed or built first.)
const HOST = '<script type="module" src="host.js"></script>';
function withEmbed(html, name) {
  if (!html.includes(HOST)) throw new Error(`web/test/world/${name}.html has no test host to replace.`);
  return html.replace(HOST, '<script type="module" src="/web/embed.js"></script>');
}

// Runs in the page before anything of its own: time that only goes on when step() says so, and random numbers from a seed.
function pretend(seed) {
  let a = seed;                          // mulberry32
  Math.random = () => { a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  let frames = new Map(), serial = 0;
  const timers = new Map(), call = (fn, ...args) => { try { fn(...args); } catch (e) { console.error(e); } };
  const T = window.__soak = { now: 1000, elements: new Map(), sent() {}, lost() {}, realFrame: window.requestAnimationFrame.bind(window),
    step(ms) {
      T.now += ms;
      for (const [id, timer] of [...timers].filter(([, q]) => q.at <= T.now).sort((p, q) => p[1].at - q[1].at || p[0] - q[0])) if (timers.delete(id)) call(timer.fn);
      const now = frames; frames = new Map();
      for (const fn of now.values()) call(fn, T.now);
    } };
  performance.now = () => T.now;
  Date.now = () => Date.UTC(2026, 0, 14, 10) + T.now;
  window.requestAnimationFrame = fn => { frames.set(++serial, fn); return serial; };
  window.cancelAnimationFrame = id => { frames.delete(id); };
  window.setTimeout = (fn, ms = 0, ...args) => { timers.set(++serial, { at: T.now + Math.max(0, ms || 0), fn: () => fn(...args) }); return serial; };
  window.clearTimeout = id => { timers.delete(id); };
}

// ---------- the rounds ----------
const shuffled = (list, random) => list.map(v => [random(), v]).sort((a, b) => a[0] - b[0]).map(([, v]) => v);
// Round 1, 2, 3... of a seed: every page on both screens with both kinds of scrolling, in an order the seed decides, then
// all of it again with others on it. Each of the eight gets about in a way (a walk or a journey) none before it has.
export function roundOf(seed, n, designs) {
  const all = PAGES.flatMap(page => Object.keys(SCREENS).flatMap(screen => ['fall', 'ride'].map(scroll => ({ page, screen, scroll }))));
  const random = randomFrom(seedOf(`scroll:${seed}:${n}`)), who = [], known = new Set();
  const mixed = shuffled(Object.values(designs), random);
  for (const { id, moves = {} } of mixed) {
    const ways = [moves.walk || 'walk', ...(moves.travel || [])];
    if (who.length < COMPANIONS && !ways.some(way => known.has(way))) { who.push(id); ways.forEach(way => known.add(way)); }
  }
  return { ...shuffled(all, randomFrom(seedOf(`scroll:${seed}`)))[(n - 1) % all.length], n, of: seed, who, seed: seedOf(`scroll:${seed}:${n}:page`) };
}

async function playRound(browser, base, round) {
  const { page, screen, scroll, who, seed } = round, { width, height, mobile = false, widths } = SCREENS[screen];
  const target = await openTarget(browser.cdp), { send, logs } = target;
  const metrics = w => send('Emulation.setDeviceMetricsOverride', { width: w, height, deviceScaleFactor: 1, mobile });
  // Where the page's code is when it doesn't answer any more, and for whom: in a loop that never ends, say.
  let paused = null;
  const scripts = new Map();
  target.on((method, p) => {
    if (method === 'Debugger.scriptParsed') scripts.set(p.scriptId, p.url.replace(`${base}/`, ''));
    if (method === 'Debugger.paused') paused = p.callFrames;
  });
  const whereItIs = async () => {
    send('Debugger.pause').catch(() => {});
    for (let i = 0; i < 30 && !paused; i++) await sleep(100);
    if (!paused) return 'none of its code runs';
    let who = '';
    for (const f of paused) {
      const { result } = await send('Debugger.evaluateOnCallFrame', { callFrameId: f.callFrameId, returnByValue: true,
        expression: "(typeof me === 'object' && me?.design) ? `${me.design.id} on ${me.anchor?.ledge.id ?? 'nothing'} at ${Math.round(me.x)}, ${Math.round(me.y)}` : ''" }).catch(() => ({ result: {} }));
      if (result.value) { who = `${result.value}: `; break; }
    }
    return `${who}${paused.map(f => `${f.functionName || '(nameless)'} (${scripts.get(f.location.scriptId)}:${f.location.lineNumber + 1})`).join(' in ')}`;
  };
  let beat = 0, seconds = '0';                                 // when the last sign of a frame came, and the page's own time then
  target.on((method, p) => { if (method === 'Runtime.bindingCalled') { beat = Date.now(); seconds = p.payload; } });
  const ask = async (expression, limit = START) => {
    beat = Date.now();
    let timer;
    const still = new Promise((_, no) => {
      timer = setInterval(async () => {
        if (Date.now() - beat < limit) return;
        clearInterval(timer);
        no(Object.assign(new Error(`${limit / 1000} seconds without a frame, after ${seconds} s of its own time. ${await whereItIs()}`), { cause: 'the page stands still' }));
      }, 250);
    });
    const r = await Promise.race([send('Runtime.evaluate', { expression: `(async () => { ${expression} })()`, awaitPromise: true, returnByValue: true }), still])
      .finally(() => clearInterval(timer));
    if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description || r.exceptionDetails.text);
    return r.result.value;
  };
  const found = [];
  let report = null, over = false;
  try {
    await send('Debugger.enable');
    await send('Runtime.addBinding', { name: '__beat' });
    await metrics(width);
    await send('Page.addScriptToEvaluateOnNewDocument', { source: `(${pretend})(${seed});` });
    await send('Page.navigate', { url: `${base}/web/test/world/${page}.html` });
    for (const end = Date.now() + START; !await ask('return !!window.Companions && document.readyState === "complete";').catch(() => false);) {
      if (Date.now() > end) throw new Error('the website\'s code never came up');
      await sleep(50);
    }
    const options = { companions: who, size: SIZE.desktop, phone: { companions: who, size: SIZE.phone }, activity: 'lively', scroll, language: 'en' };
    await ask(`const { createRound } = await import('/tools/soak/scroll-page.js');
      window.__off = [];
      Companions.on('change', c => { if (c.type === 'failed' || (c.type === 'onScreen' && !c.on)) window.__off.push(c.id + (c.text ? ': ' + c.text : '')); });
      await Companions.start(${JSON.stringify(options)});
      window.__round = createRound(${JSON.stringify({ seed, ride: scroll === 'ride', widths })});`);
    while (!over) {
      let resize;
      ({ report, over, resize } = await ask(`return window.__round.play(${CHUNK});`, STILL));
      if (!resize) continue;
      // (It goes on once the page has heard of it: on a busy machine that takes longer, and the round has to stay the same.)
      await ask('window.__heard = false; addEventListener("resize", () => { window.__heard = true; }, { once: true });');
      await metrics(resize);
      await ask('const frame = () => new Promise(done => __soak.realFrame(done)); for (let i = 0; i < 200 && !window.__heard; i++) await frame(); await frame(); await frame();');
    }
    for (const text of await ask('return window.__off;')) found.push({ cause: 'taken off', text: `taken off: ${text}` });
  } catch (e) {
    const cause = e.cause || 'the round broke off';
    found.push({ cause, text: `${cause} (seed ${round.of}, round ${round.n}, ${page} on a ${screen}): ${e.message}` });
  }
  found.unshift(...report?.found ?? []);
  for (const { level, text } of logs) if (level === 'error') found.push({ cause: 'an error in the console', text });
  await target.close().catch(() => {});
  return { found, over, notes: report?.notes ?? [], count: report?.count ?? null };
}

// Plays them. `more`: further changes to the code on its way to the browser, like LOOKS (a test breaks something on
// purpose). Gives { rounds, trips, right, wrong, midway, found }.
export async function soak({ for: seconds = 60, seed = 1, round = null, rounds = Infinity, more = [] } = {}, say = console.log) {
  const files = await changed([...LOOKS, ...more]), designs = {};
  for (const id of JSON.parse(await readFile(path.join(ROOT, 'companions/index.json'), 'utf8'))) designs[id] = JSON.parse(await readFile(path.join(ROOT, `companions/${id}/design.json`), 'utf8'));
  const server = await serve({ csp: "default-src 'self'", rewrite: (pathname, params, body) => files.get(pathname)
    ?? (/^\/web\/test\/world\/\w+\.html$/.test(pathname) ? withEmbed(String(body), path.basename(pathname, '.html')) : null) });
  const got = { rounds: 0, trips: 0, right: {}, wrong: {}, midway: { lost: 0, back: 0, late: 0, open: 0, longest: 0 }, found: {} };
  const plus = (sum, part) => { for (const [k, v] of Object.entries(part)) sum[k] = (sum[k] || 0) + v; };
  let browser;
  try {
    // (Frames as fast as they can be drawn: the pretend clock goes with them.)
    browser = await launchBrowser({ more: ['--disable-frame-rate-limit', '--lang=en-US'] });
    const until = Date.now() + 1000 * seconds;
    for (let n = round ?? 1; got.rounds < (round ? 1 : rounds) && (!got.rounds || Date.now() < until); n++) {
      const one = roundOf(seed, n, designs), { found, over, notes, count } = await playRound(browser, server.base, one), kinds = {};
      got.rounds++;
      if (count) {
        got.trips += count.trips; plus(got.right, count.right); plus(got.wrong, count.wrong);
        got.midway.longest = Math.max(got.midway.longest, count.midway.longest);
        for (const k of ['lost', 'back', 'late', 'open']) got.midway[k] += count.midway[k];
      }
      say(`round ${n}: ${one.page} on a ${one.screen}, ${one.scroll}: ${count ? `${count.trips} trips, ended on lost ground ${sum(count.right)} rightly, ${sum(count.wrong)} wrongly` : 'nothing played'}${over ? '' : ' (not played to its end)'}`);
      for (const { cause, text } of found) {
        kinds[cause] = (kinds[cause] || 0) + 1;
        if (kinds[cause] <= TELL) say(`    ${text}`);
      }
      for (const [cause, k] of Object.entries(kinds)) if (k > TELL) say(`    and ${k - TELL} more: ${cause}`);
      for (const text of notes.slice(0, TELL)) say(`    (${text})`);
      if (found.length) say(`    with ${one.who.join(', ')}; again: node tools/soak/scroll.mjs --seed ${seed} --round ${n}`);
      plus(got.found, kinds);
    }
  } finally {
    await browser?.close();
    server.close();
  }
  return got;
}

// The last lines, and whether it's all right: nothing found, and something tested.
const sum = counts => Object.values(counts).reduce((a, b) => a + b, 0);
const listed = counts => Object.entries(counts).sort((a, b) => b[1] - a[1]).map(([k, v]) => `${v} ${k}`).join(', ') || 'none';
export function verdict({ rounds, trips, right, wrong, midway, found }) {
  const ended = sum(right) + sum(wrong) + midway.lost, bad = sum(found);
  const lines = [`${rounds} rounds, ${trips} trips; ${ended} moves ended because their ground was gone`,
    `  rightly: ${listed(right)}`, `  wrongly: ${listed(wrong)}`,
    `  with 'ride', in the middle of a route that scrolled out: ${midway.lost}${midway.lost ? ` (${midway.back} back in sight within ten quiet seconds, the slowest after ${(midway.longest / 1000).toFixed(1)} s; ${midway.late} not${midway.open ? `, ${midway.open} the round ended first` : ''})` : ''}`];
  if (!ended) lines.push('No move ended because its ground was gone, so nothing was tested.');
  lines.push(bad ? `${bad} findings: ${listed(found)}` : ended ? 'nothing wrong' : 'no findings either');
  return { lines, ok: !bad && ended > 0 };
}

async function main() {
  const usage = 'node tools/soak/scroll.mjs [--for <seconds>] [--seed <number>] [--round <number>]';
  const options = readOptions(usage, { for: 'seconds', seed: 'seed', round: 'count' }, process.argv.slice(2));
  try {
    const { lines, ok } = verdict(await soak(options));
    console.log(`\n${lines.join('\n')}`);
    process.exitCode = ok ? 0 : 1;
  } catch (e) {
    console.error(e.message);
    process.exitCode = 2;
  }
}
if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) await main();
