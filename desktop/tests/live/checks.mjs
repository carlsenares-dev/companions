// The live test's checks: what the companions have to do on a desktop, judged from the app's debug log
// (log.mjs). The app, the windows, the pictures and the clock are handed in (run.mjs has the real ones),
// so tests/live-checks.test.mjs runs all of it on a made-up desktop with things going wrong.
//
// A check passes, fails, or was "not tested": what it needs didn't come about here (the window never
// went full screen), so it says nothing about the app. That is counted and shown, never as a pass.
//
// Nothing the log said before a check asked for something counts as its result: `mark` is where the
// lines begin that do.
import { STRINGS } from '../../../ui/strings.js';
import { kindOf, readDraft, readKept } from '../../../engine/made-file.js';
import { blockChoice } from '../../../engine/made-name.js';
import { colorChoice } from '../../../engine/skins.js';
import { STARTS } from '../../../maker/editor/hat-starts.js';
import { looks, STRIPE } from './cast.mjs';
import { driving, NotJudged, NotTested } from './driving.mjs';
import { absent, companionIn, declined, drawnAt, notAsDrawn, notAsMade, notInPlace, notOn, notOnScreen, notPlayed, notResting, notShown, notStill, offScreenSpells, pressedIn, restedFor, savedAfter, settled, showMeResult, SNOWBALL, toPage, topsOf } from './log.mjs';
import { saving } from './saving.mjs';
import { NOTHING_OF_IT } from './windows.mjs';

export const PARTS = ['start', 'made', 'unseen', 'unsaved', 'files', 'own', 'windows', 'free', 'dock', 'taskbar', 'screen', 'travel', 'clicks', 'snow', 'modes', 'life', 'picture', 'rest'];

// The ways through the air (of those there are): a companion has to leave the ground, and one that
// has nowhere to go up to has to say so.
const RISES = new Set(['jetpack', 'parachute']);
const ROOM = 60;   // free above a window for anyone at the size they start with, in page pixels
// The animation that is picked in the editor: one for "Now and then", which has a Show me of its own by the name of the move, so
// the log says which one played. It is done on the spot, wherever there is a floor, and takes 5.4 s, always the same.
export const PICK = { as: 'idle', move: 'tailchase', least: 5000 };
const FIRST_APPS = 12;   // how many of the apps on the computer, the first in the list, are looked at
const PAGE_ENDS = 30000;   // the longest the page process of a settings window that is closed may stay (ms)
const GIVEN_BACK = 120000;   // the longest it may take until what closed settings windows took is given back (ms)
const SETTLES = 60000;   // how long that is waited for after the first one, to know what stays (ms)
const BUSY = 3000;   // so long the settings window's page has work without a break (ms; a line about everyone comes once a second, or oftener)
const AGAIN = 5, LEAVES = 5;   // so many settings windows more are opened and closed then, and each may leave so many MB at most
// The settled samples differed by 0 to 25 MB in completed runs with these timings. An extra
// 5 MB per close can still pass at the low end; a larger uniform increase on those samples
// would fail. The readings between closings are too variable to resolve 4 MB per close.
// A window that somebody has by its title bar goes there and back so many times: so far (desktop units), in so many ms each time.
// FOLLOWED is slow, so that a few frames between the window and the log are little of its way.
const FOLLOWED = { far: 360, ms: 2000, ways: 2 }, DRAGGED = { far: 360, ms: 900, ways: 3 }, JERKED = { far: 360, ms: 120, ways: 7 };
const SCALES = [0, 1, 2, 3];   // the steps from the scale Windows recommends: 100, 125, 150 and 175 %
const LARGER = 1.25;   // one scale so large has to be among those that were measured

// Use only new companion reports during observed native movement. Leave room at the ends
// for catching up and for the few frames that can lie between the window, drawing and log.
export function dragMotion(samples, far) {
  let moving = 0, together = 0;
  for (const [i, seen] of samples.entries()) {
    const before = samples[i - 1];
    if (!before || seen.way !== before.way || seen.at - before.at > 150 || seen.window === before.window) continue;
    if (seen.window < far / 5 || seen.window > far * 4 / 5 || seen.companion === null) continue;
    moving++;
    if (Math.abs(seen.companion - seen.window) <= far / 10) together++;
  }
  return { moving, together };
}

export function stableTaskbarTop(tops, bottom) {
  const top = tops.at(-1);
  return tops.length >= 3 && top != null && top < bottom - 10 && tops.slice(-3).every(y => y === top) ? top : null;
}

// env:
//   system        'macOS' or 'Windows'
//   cast          cast.mjs castOf()
//   skin          cast.mjs writeSkin(): a player skin's file, and the name and looks of its companion
//   pictureFile   cast.mjs writePicture(): a drawing to drop in the editor
//   installed     cast.mjs writeApp(): a file that stands for an app of this computer, and the app's name
//   clicked       cast.mjs CORNERS and RIBBONS: two companions somebody made, and where to click at them
//   windows       windows.mjs openHelper(), and `screen` what it says about the screen
//   places        places.mjs placesIn()
//   startApp      (part, { settings, made, env, start }) → app.mjs startApp()
//   pages         pages.mjs listeningPages(): what a page of the app says of itself. null where none can be asked
//   picture       (part, name) takes one of a failed check
//   tryPicture    ({ window, body, id }) → picture.mjs look(), and when only the companion is missing `painted`: painted.mjs paintedHere()
//   drawing       () → painted.mjs cardHere(): how the app has to be started to be seen in that picture
//   underFeet     ({ id, body, edge, as }) → { rows } of pixels between a companion's feet and the edge it is on, by a picture that is
//                 kept `as`, or { why } none can tell (picture.mjs rowsUnder(); `body` and `edge` in the screen's pixels)
//   clock         { now(), sleep(ms) }
//   cpuLimit      percent of one processor core at rest
//   lent          whether a setting of the whole computer may be changed for a moment (unattended.mjs lentOut())
//   only          the parts to run (all)
//   result, note  told about each result and note as they come
//   trace         told each step of the part `files` as it happens (saving.mjs)
// Returns { results: [{ part, name, status: 'pass' | 'FAIL' | 'not tested' | 'not judged', detail, seconds }], notes }.
export async function liveTest({ system, cast, skin, pictureFile, installed, clicked, windows, places, screen, startApp, pages = null, picture, tryPicture, drawing = async () => ({ env: {}, note: null }), underFeet, clock, cpuLimit, lent = false, only = PARTS, result = () => {}, note: tell = () => {}, trace = () => {} }) {
  const { sleep, now } = clock, { players: PLAYERS, ways: WAYS, four: FOUR } = cast, [ONE, TWO] = PLAYERS;
  // At Still they stay where they are until a test sends them somewhere or their place goes away.
  // (weather: with no choice it would snow now and then by itself.)
  const QUIET = { 'desktop.hinted': '1', 'desktop.flashingTold': '1', 'desktop.axOffered': 'again', language: 'en', weather: 'off' };
  const STILL = { ...QUIET, ...Object.fromEntries(PLAYERS.map(id => [`companion.${id}`, JSON.stringify({ activity: 'still' })])) };

  // ---------- results ----------
  const results = [], notes = [];
  const note = text => { notes.push(text); tell(text); };
  async function check(name, fn) {
    const from = now(), r = { part, name, status: 'pass', detail: '', seconds: 0 };
    try { r.detail = String(await fn() || ''); } catch (e) { r.status = e instanceof NotTested ? 'not tested' : e instanceof NotJudged ? 'not judged' : 'FAIL'; r.detail = e.message; }
    r.seconds = Math.round((now() - from) / 100) / 10;
    results.push(r);
    result(r);
    if (['FAIL', 'not judged'].includes(r.status)) picture(part, name);
    return r.status === 'pass';
  }

  // ---------- the running app ----------
  let app = null, part = '', mark = 0, testsScreenEdges = [], askedToQuit = false;
  const overlay = () => app.log.last('overlay', e => e.primary);
  const label = () => overlay()?.overlay;
  const where = () => app.log.last('where', e => e.overlay === label(), mark);
  const world = () => app.log.last('world', e => e.overlay === label())?.world;
  const here = id => companionIn(where(), id);
  // The primary overlay's place and the desktop units in one of its page's pixels.
  const page = () => ({ bounds: overlay().bounds, unit: app.log.last('page', e => e.overlay === label() && e.config)?.config.unit ?? 1 });

  // (Only what the log says after an answer counts from then on.)
  const { until, ask, openSettings, closeSettings, byHand, choose, dropSkin, isHeld, quit: ends } = driving({ clock, running: () => app, answered: at => { mark = at + 1; } });
  // What only one that somebody made has (its name, its file, Delete) is one of the kinds in the list on its page.
  const itsCard = () => byHand({ do: 'press', on: 'kind:made' });
  const quit = async () => {
    askedToQuit ||= !app.exit;
    const held = await ends();
    if (held) note(`${part}: ${held}`);
  };
  // Sends a companion to `to` (a window's key, or 'floor') and waits until it rests there. (It picks
  // its way by chance, and the longest take over 20 s on a busy computer.)
  // (`enough`: what else ends the wait. One that is there may be off again at once for something of its own.)
  async function go(id, to, { ms = 60000, enough = () => false } = {}) {
    const what = `${id} was sent to ${to}`;
    const { entry } = await ask(what, { do: 'go', id, to }, from => app.log.find(e => e.kind === 'go' && e.id === id && e.to === to, from), 5000);
    if (!entry.found) throw new Error(`${what} but finds no place there that shows and has room`);
    await until(what, () => (enough() ? null : notResting(here(id), where()) || (to === 'floor' ? (here(id).on === 'floor' ? null : `it is on ${here(id).on}`) : notOn(here(id), to))), ms);
  }
  const home = async id => { const c = here(id); if (!settled(c) || c.on !== 'floor') await go(id, 'floor'); };
  // Asks for a Show me and waits until the app says it's over and the companion rests again. The app
  // numbers each one: only the answer to this one counts.
  async function show(id, key, { fromSettings = false } = {}) {
    const start = here(id);
    const { from } = await ask(`Show me ${key} (${id})`, { do: 'showMe', id, key, ...(fromSettings ? { fromSettings } : {}) },
      at => { const r = showMeResult(app.log.since(at), id, key); return r.answered ? { at: at + r.answeredAt } : null; }, 60000);
    await until(`${id} after Show me ${key}`, () => notResting(here(id), where()), 30000);
    return showMeResult(app.log.since(from), id, key, start);
  }

  // One part: the app started afresh, its checks, and at the end a clean quit, a log without errors,
  // everyone still there, and nobody drawn off the screen for long. `expected`: who has to be on screen;
  // `checks` may return who has to be there at the end instead. `options.start`: 2 when the app starts for
  // the second time, with what it left the first time.
  async function run(name, expected, options, checks) {
    if (!only.includes(name)) return;
    part = name; mark = 0; testsScreenEdges = []; askedToQuit = false;
    app = startApp(name, options);
    const nth = options.start > 1 ? ` (start ${options.start})` : '';
    const started = await check(`the app starts, and everyone appears wholly on the screen${nth}`, async () => {
      const line = () => app.log.last('started', e => overlay() && e.overlay === label());
      await until('the app started', () => (line() ? null : 'no overlay page reported that it started'), 60000);
      const count = line().companions;
      if (!Number.isSafeInteger(count) || count < 0) throw new Error('the page did not report a companion count');
      await until('the starting cast', () => {
        const seen = where()?.companions;
        if (!seen) return 'no positions yet';
        const missing = expected.filter(id => !seen.some(c => c.id === id));
        if (missing.length) return `asked for ${expected.join(', ')}, but ${missing.join(', ')} did not come (${seen.length} on screen)`;
        return seen.length === count ? null : `the page started with ${count}, but shows ${seen.length}`;
      }, 15000);
      for (const id of expected) await until(`${id} appears`, () => notOnScreen(here(id), where()), 15000);
      const { width, height } = where();
      return `${expected.join(', ')} on ${width} x ${height}`;
    });
    let atEnd = expected;
    try { if (started) atEnd = await checks() ?? expected; } finally {
      await windows.closeAll();
      app.log.read();
      const gone = absent(app.log.entries, atEnd);
      if (!askedToQuit) await check(`it quits cleanly${nth}`, quit);
      await app.end();
      await check(`its log has no errors${nth}`, async () => {
        for (const e of app.log.entries) {
          if (e.kind === 'panel' && ('show' in e || ('cast' in e && !Number.isSafeInteger(e.cast)))) throw new Error('the settings log includes companion details');
        }
        const errors = app.log.entries.filter(e => e.kind === 'error');
        if (errors.length) throw new Error(`${errors.length} errors, the first: ${String(errors[0].message ?? errors[0].source).split('\n').slice(0, 3).join(' | ')}`);
      });
      if (started) await check(`everyone was there to the end, and nobody drawn off the screen for more than a moment${nth}`, async () => {
        if (gone.length) throw new Error(`${gone.join(', ')} went missing`);
        const spells = offScreenSpells(app.log.entries).filter(s => !testsScreenEdges.some(([a, b]) => s.from < b && s.to > a));
        if (spells.length) throw new Error(spells.slice(0, 4).map(s => `${s.id} for ${((s.to - s.from) / 1000).toFixed(1)} s, up to ${s.outside} px, ${s.resting ? `resting on ${s.on}` : 'on its way'}`).join('; '));
      });
    }
  }

  // ---------- the test's own windows ----------
  const { work } = screen, u = Math.round;
  // In the middle of the screen, with room above for anyone and far above the floor.
  const MIDDLE = { x: u(work.x + work.width * 0.3), y: u(work.y + work.height * 0.42), width: u(Math.min(640, work.width * 0.45)), height: u(work.height * 0.33) };
  // Whether the world has that window's top edge where the window is. Null when it has.
  function seesNot(w) {
    const tops = topsOf(world(), w.key), at = toPage(w.frame, page());
    if (!tops.length) return `the window (${w.key}) is not in it, only ${(world()?.surfaces ?? []).map(s => s.id).join(', ') || 'no surface at all'}`;
    const top = tops[0];
    if (Math.abs(top.y - at.t) > 2 || top.x1 < at.l - 2 || tops.at(-1).x2 > at.r + 2) return `its edge there is at y ${top.y} from ${top.x1} to ${tops.at(-1).x2}, the window at y ${at.t} from ${at.l} to ${at.r}`;
    return null;
  }
  // Whether the settings window is open, by the log.
  const isOpen = () => Boolean(app.log.last('panel', e => e.window || e.closed)?.window);
  const inWorld = key => world()?.occluders.find(o => o.id === key);
  const openMiddle = async () => {
    const w = await windows.open(MIDDLE);
    await until("the app's world has the test's window", () => seesNot(w), 5000);
    return w;
  };
  // Whoever stood on `key`, which just closed, falls and lands on something that is there.
  async function fall(ids, key) {
    for (const id of ids) {
      await until(`${id} notices`, () => (!where() ? 'the log says nothing new' : here(id)?.owner !== key ? null : `it still stands on ${here(id).on}, which is gone`), 5000);
      await until(`${id} lands`, () => notResting(here(id), where()), 15000);
    }
  }

  // ---------- the pointer ----------
  // The real one, for the parts `clicks` and `snow`, with one window of the test's behind whoever it clicks at.
  let behind = null, before = null, pressing = false;   // that window; where the pointer was before; its button is down
  const say = ({ x, y }) => `${x},${y}`;
  // A place in the overlay's page, and one on a companion ([right, down] in its squares, from its feet), in desktop units.
  const onDesktop = ({ x, y }) => { const { bounds, unit } = page(); return { x: u(bounds.left + x * unit), y: u(bounds.top + y * unit) }; };
  const placeOn = ({ id }, [right, down]) => { const c = here(id); return onDesktop({ x: c.x + right * c.size, y: c.y + down * c.size }); };
  const thereNow = at => drawnAt(app.log.last('regions', e => e.overlay === label()), at);

  // The pointer is at a place now. (Whether a program may move it and press its button is up to the system, so that's no
  // failure of the app. It is asked every time, as the pointer can be at the place without having been moved there.)
  async function isAt(to) {
    for (const end = now() + 2000; ; await sleep(50)) {
      const is = await windows.pointer();
      if (is.why) throw new NotTested(is.why);
      if (Math.abs(is.x - to.x) <= 1 && Math.abs(is.y - to.y) <= 1) return;
      if (now() > end) throw new NotTested(`the pointer was put at ${say(to)} but is at ${say(is)}`);
    }
  }
  // There at once, or on a way as a hand takes it.
  async function point(to, from = to) {
    for (let k = 1; k <= 15 && from !== to; k++) {
      await windows.point({ x: u(from.x + (to.x - from.x) * k / 15), y: u(from.y + (to.y - from.y) * k / 15) });
      await sleep(16);
    }
    await windows.point(to);
    await isAt(to);
  }
  // No other window is in front of the test's at that place: it would get the click, and the app has nothing to do with it.
  // (`above`: the place is over that window's upper edge, where only the desktop is.)
  async function isClear(at, above = false) {
    const over = await windows.over(behind, at, app.pid);
    if (over && !(above && over === NOTHING_OF_IT)) throw new NotTested(`at ${say(at)} the test's window is not in front: ${over}`);
  }
  const button = async down => { pressing = down; await windows.button(down); };
  // Goes to a place and presses the button there. What comes back is for after it was let go: it waits until somebody has
  // got the click (`dragged`: was picked up, or a ball was) and says who. `window` is how often the button went down and up on the test's
  // window, `ids`, `clicked` and `lost` are as in log.mjs pressedIn(), `who` is all of them in words, `there` who is at that
  // place by the log, and `text` has all of it. `above` as in isClear().
  async function press(at, { above = false } = {}) {
    await point(at);
    await sleep(300);                      // (as a hand does; the app looks 125 times a second where the pointer is)
    await isClear(at, above);
    app.log.read();
    const there = thereNow(at), had = await windows.clicks(behind), from = app.log.read();
    await button(true);
    await sleep(100);
    const sofar = async () => {
      app.log.read();
      const has = await windows.clicks(behind);
      return { window: { down: has.down - had.down, up: has.up - had.up }, ...pressedIn(app.log.since(from)) };
    };
    return async ({ dragged = false } = {}) => {
      const over = got => got.window.up || got.lost || (dragged ? got.ids : got.clicked).length;
      for (const end = now() + 5000; !over(await sofar()) && now() < end;) await sleep(50);
      await sleep(1000);                   // (and whoever else gets it)
      const got = await sofar(), { window: { down, up }, ids, lost } = got;
      if (!down && !up && !ids.length && !lost) await isClear(at, above);
      const who = [down || up ? `the window behind (${down} down, ${up} up)` : null, ...ids, lost ? "the app's window, which had nobody there" : null].filter(Boolean);
      return { ...got, who, there: there.ids, text: `at ${say(at)}, where ${there.text}, it went to ${who.join(' and ') || 'nobody'}` };
    };
  }
  async function click(at) {
    const got = await press(at);
    await button(false);
    return got();
  }
  // The test's window from a little above their heads down to the floor, as wide as the screen; the pointer is the test's from then on.
  async function openBehind(ids) {
    const { bounds, unit } = page(), top = Math.min(...ids.map(id => here(id).body.t)), y = Math.max(work.y, u(bounds.top + top * unit) - 160);
    behind = await windows.open({ x: work.x, y, width: work.width, height: work.y + work.height - y });
    await until("the app's world has the test's window", () => (inWorld(behind.key) ? null : `${behind.key} is not in it`), 5000);
    before ??= await windows.pointer();
  }
  // (The other parts find it where it was.)
  async function leavePointer() {
    if (pressing) await button(false).catch(() => {});
    if (before) await windows.point(before).catch(() => {});
    before = null;
  }

  // Somebody takes the window by its title bar, a little away from whoever stands on it, and it goes there and back. (By the clock and not
  // by steps: on a slow computer there are fewer of them, and the hand is as quick.) Answers from which line of the log on. `there()`: what is
  // looked at while the hand rests after the first way, with the window still in it.
  async function swing(w, { far, ms, ways }, { there, samples, was } = {}) {
    // How far along the window is, once it has caught up with the pointer: Windows moves it a moment later, and what is asked of the
    // app then is where the window came to rest.
    const cameAlong = async way => {
      for (const end = now() + 2000; ; await sleep(50)) {
        const went = (await windows.frame(w)).x - x;
        if (Math.abs(went - way) <= 2 || now() > end) return went;
      }
    };
    const { x, y, width } = w.frame, { bounds, unit } = page(), feet = bounds.left + here(ONE).x * unit;
    const at = [0.15, 0.5].map(share => ({ x: u(x + width * share), y: y + 16 })).find(p => Math.abs(p.x - feet) > width / 6);
    before ??= await windows.pointer();
    await point(at);
    const over = await windows.over(w, at, app.pid);
    if (over) throw new NotTested(`at ${say(at)} the test's window is not in front: ${over}`);
    await sleep(300);
    mark = app.log.read();
    const from = mark;
    let outline = false;
    await button(true);
    try {
      await windows.pointer();               // (Windows waits a moment for whether it becomes a drag, and the window's program with it.)
      for (let way = 0; way < ways; way++) {
        let nextLook = now(), read = app.log.read();
        for (const began = now(); ;) {
          const part = Math.min(1, (now() - began) / ms);
          await windows.point({ x: at.x + u(far * (way % 2 ? 1 - part : part)), y: at.y });
          if (part === 1) break;
          if (samples && now() >= nextLook && now() - began < ms - 100) {
            const frame = await windows.frame(w), seenAt = now(), end = app.log.read();
            const line = app.log.last('where', e => e.overlay === label(), read);
            const c = companionIn(line, ONE);
            samples.push({ way, at: seenAt, window: frame.x - x, companion: c ? (c.x - was.x) * unit : null });
            nextLook = seenAt + 40;
            read = end;
          }
          await sleep(5);
        }
        // (Asking takes a moment, so only where the hand has time.)
        if (way || !there) continue;
        if (await cameAlong(far) < far / 2) outline = true; else await there();
      }
    } finally { await button(false); }
    if (outline) throw new NotTested('this computer drags only the outline of a window');
    const wanted = ways % 2 ? far : 0, went = await cameAlong(wanted);
    if (Math.abs(went - wanted) > 20) throw new NotTested(`the pointer took the window ${u(went)} px along, not ${wanted}`);
    await sleep(1000);
    app.log.read();
    return from;
  }
  // What the log said of ONE since then; and the first time that it wasn't on that window, or nothing.
  const linesOf = from => app.log.since(from).filter(e => e.kind === 'where' && e.overlay === label()).map(e => companionIn(e, ONE)).filter(Boolean);
  const offIt = (from, key) => linesOf(from).find(c => c.owner !== key);
  // Whether ONE is on the window and went as far as that did, which was at `old` when ONE was as `was` says. Null when it is so.
  function leftBehind(w, old, was) {
    const { unit } = page(), is = here(ONE), x = was.x + (w.frame.x - old.x) / unit, y = was.y + (w.frame.y - old.y) / unit;
    return seesNot(w) || notOn(is, w.key) || (Math.abs(is.x - x) > 3 ? `it is at x ${is.x}, not ${x}` : null) || (Math.abs(is.y - y) > 3 ? `it is at y ${is.y}, not ${y}` : null);
  }

  // ---------- the first start ----------
  await run('start', ['bit'], {}, async () => {
    await check('Bit says once how to find the settings', async () => {
      await until('the hint', () => (app.log.last('hint') ? null : 'nobody has said it'), 20000);
      return app.log.last('hint').text;
    });
  });

  // ---------- a companion somebody makes ----------
  // Four starts, each with what the one before left: only the first gets settings, and who is on screen is what the
  // app saved. A file dropped on the settings window here is the page's own drop event with a file in it, so it
  // shows everything from there on, not that the web view hands the page a file from the system.
  const alone = { env: { COMPANIONS_DEBUG_APPS: '0' } }, renamed = { ...skin, name: 'Ada' }, again = { ...skin, name: 'Mila' };
  const isPaused = ({ lists }) => lists.includes(STRINGS.motionHidden);   // (what stands over the companions in the settings window's side bar)
  let mine = null, kept = false, named = skin, deleted = false;   // named: as it is kept by now
  const files = () => app.made();
  // Whether the folder has its file and no other, with the name and looks of `as`. Null when it has, else what is wrong.
  function notKept(as) {
    const there = files();
    if (there.length !== 1 || there[0].id !== mine) return `the folder has ${there.map(f => f.id).join(', ') || 'no companion'}, not just ${mine}`;
    const problem = notAsMade(there[0], as);
    return problem && `in its file ${problem}`;
  }
  // It rests on the screen as `as` says, and is kept so.
  const isThere = async (what, as) => {
    await until(what, () => notResting(here(mine), where()) || notAsDrawn(here(mine), as), 60000);
    const problem = notKept(as);
    if (problem) throw new Error(`${what}: ${problem}`);
    return `${as.name} (${mine}) on ${here(mine).on}`;
  };
  // Neither on the screen nor in the folder, where another one than `mine` may leave that.
  const gone = async (what, id = mine) => {
    await until(what, () => (absent(app.log.entries, [id]).length ? null : 'it is still on the screen'), 10000);
    const left = files().filter(f => f.id === id || f.id !== mine);
    if (left.length) throw new Error(`${what}: the folder still has ${left.map(f => f.id).join(', ')}`);
  };
  const remove = async (id = mine) => {
    await byHand({ do: 'press', on: `roster:${id}` });
    await itsCard();
    await byHand({ do: 'press', on: 'made:delete' });
    await gone('it was deleted', id);
  };
  const saysPaused = async () => isPaused(await byHand({ do: 'look' }));
  // Drops the skin on the open settings window: its companion is `mine` from then on, and kept as it should be.
  async function makeOne() {
    mine = await dropSkin(skin);
    const problem = notKept(skin);
    if (problem) throw new Error(problem);
  }
  // The settings window closes (asked in the log after `from`), and the name typed there is kept, `as` says how. Returns
  // how many ms after the last command `since` that was.
  async function closesAndKeeps(as, from, since) {
    // (It stays open once when its page has something to say first, also that a request took longer than ANSWER_TO_CLOSE in panel.rs.)
    const why = () => (app.log.find(e => e.kind === 'panel' && e.says_first, from) ? `to say something first; the new name is ${savedAfter(app.log.since(from), since, mine) === null ? 'not saved' : 'saved'}` : 'and says nothing');
    await until('the settings window closes', () => (app.log.find(e => e.kind === 'panel' && e.closed, from) ? null : `it is still open, ${why()}`), 10000);
    const ms = () => savedAfter(app.log.since(from), since, mine);
    await until('the new name', () => (ms() === null ? 'nothing was saved' : null), 5000);
    const problem = notKept(as);
    if (problem) throw new Error(problem);
    return ms();
  }
  // (The app waits three seconds for the page: CLOSE_WAIT in panel.rs. Close to that, a slower computer loses the name.)
  function inTime(ms) { if (ms > 2500) throw new Error(`it took ${ms} ms`); }

  // Out of the editor, back over the pages one came by: each Back goes one of them back, and the menu can be used again after the last.
  async function leaveEditor() {
    for (let times = 1; ; times++) {
      await byHand({ do: 'press', on: 'back' });
      try { return await byHand({ do: 'press', on: 'makeentry' }); } catch (e) { if (times === 4 || !/out of reach/.test(e.message)) throw e; }
    }
  }

  await run('made', ['bit'], { ...alone, settings: { ...QUIET, 'companion.bit': JSON.stringify({ activity: 'still' }) }, start: 1 }, async () => {
    if (!await check('a skin file dropped on the settings window becomes a companion, saved and on its page there', async () => {
      await openSettings();
      await makeOne();
      return `${skin.name} (${mine})`;
    })) return;
    kept = await check('it comes on the screen, whole, and stands somewhere, drawn like its file', () => isThere('it was dropped', skin));
    // (Only a worker makes them, and only here is it seen whether one starts in the app. Nothing is colored, so nothing is kept.)
    await check('in the editor the animations to pick have their pictures', async () => {
      for (const on of ['makeentry', 'make:companion', 'made:color', 'start:templates', 'start:shape:block', 'tab:moves', 'moment:sleep']) await byHand({ do: 'press', on });
      let seen;
      for (const end = now() + 20000; ; await sleep(250)) {
        const { tiles = 0, pictures = 0 } = seen = await byHand({ do: 'look' });
        if ((tiles && pictures === tiles) || now() > end) break;
      }
      await leaveEditor();                         // (either way: the next check opens the editor anew)
      const { tiles = 0, pictures = 0 } = seen;
      if (!tiles || pictures !== tiles) throw new Error(tiles ? `${pictures} of ${tiles} have one` : 'there are no animations');
      return `${pictures} pictures`;
    });
    // A skin for Bit. It is colored and the window told to close in one go, before the editor saves by itself.
    let begun = null;
    const FOR_BIT = 'bit', YELLOW = '#ffd34e', notKeptSkin = `${STRINGS['made.mySkin']}: ${STRINGS['made.draft.no.write-failed']}`;
    async function colorAndClose() {
      const from = app.log.read(), did = () => app.log.find(e => e.kind === 'settings_did' && e.on === 'grid', from)?.entry;
      app.command({ do: 'press', on: 'grid' }, { do: 'closeSettings' });
      await until('the part is colored', () => (did() ? null : "the window's page did not answer"), 5000);
      if (!did().done) throw new Error(`nothing was colored: ${did().why}`);
      return from;
    }
    const closed = from => until('the settings window closes', () => (app.log.find(e => e.kind === 'panel' && e.closed, from) ? null : 'it is still open'), 10000);
    await check('a skin that is still being colored when the settings window closes is there afterwards, as unfinished', async () => {
      for (const on of [`roster:${FOR_BIT}`, 'skins:make']) await byHand({ do: 'press', on });
      if (app.drafts().length) throw new Error('something unfinished was kept before anything was colored');
      await closed(await colorAndClose());
      const drafts = app.drafts();
      if (drafts.length !== 1) throw new Error(`${drafts.length} are kept, not one`);
      const { id } = JSON.parse(drafts[0].text).source;   // (the skin's: its file has a name of its own)
      await openSettings();
      for (const on of [`roster:${FOR_BIT}`, `skin:continue:${FOR_BIT}:${id}`]) await byHand({ do: 'press', on });
      begun = id;
      return id;
    });
    if (begun) await check('one that can not be saved then keeps the window open, which says so; as soon as it can be saved the window closes', async () => {
      const before = app.drafts()[0].text;
      await byHand({ do: 'press', on: `color:${YELLOW}` });
      app.refuseDrafts(true);
      try {
        await colorAndClose();
        for (const end = now() + 10000; ; await sleep(250)) {
          const { notices } = await byHand({ do: 'look' });
          if (notices.some(text => text.includes(notKeptSkin) && text.includes(STRINGS['closing.again']))) break;
          if (now() > end) throw new Error(`it does not say what is not saved, but ${JSON.stringify(notices)}`);
        }
        if (app.drafts()[0].text !== before) throw new Error('something was saved all the same');
      } finally { app.refuseDrafts(false); }
      const from = app.log.read();
      app.command({ do: 'closeSettings' });
      await closed(from);
      if (!app.drafts()[0]?.text.includes(YELLOW)) throw new Error('the last color was not kept');
    });
    if (begun) try {
      if (!app.log.last('panel', e => e.window || e.closed)?.window) await openSettings();
      for (const on of [`roster:${FOR_BIT}`, `skin:discard:${FOR_BIT}:${begun}`]) await byHand({ do: 'press', on });
      await until('it is gone', () => (app.drafts().length ? 'it is still kept' : null), 5000);
    } catch (e) { note(`the unfinished skin is still there: ${e.message}`); }
    // Another companion, from a ready shape. It is gone again before the next start, which is about the first one.
    let second = null;
    await check('an animation picked in the editor comes through "Use it", and is what the companion plays on the screen', async () => {
      const before = app.drafts().map(d => d.text);
      for (const on of ['makeentry', 'make:companion', 'made:color', 'start:templates', 'start:shape:block', 'tab:moves', `moment:${PICK.as}`, `move:${PICK.as}:${PICK.move}`]) await byHand({ do: 'press', on });
      const from = app.log.read(), saved = () => app.log.find(e => e.kind === 'made' && e.event === 'saved' && e.id !== mine, from);
      const unfinished = () => app.drafts().filter(({ text }) => !before.includes(text));
      await until('the drawing is kept while it is unfinished', () => (unfinished().length ? null : 'it is not'), 10000);
      await byHand({ do: 'press', on: 'use' });
      await until('"Use it"', () => (saved() ? null : 'the app saved no companion'), 20000);
      second = saved().entry.id;
      // (The page says which file it is in now and that file's number; the app takes the unfinished one away only if both are so.)
      await until('its drawing is no longer among the unfinished ones', () => (unfinished().length ? 'it is still kept' : null), 10000);
      const file = files().find(f => f.id === second), has = list => (list?.[PICK.as] ?? []).includes(PICK.move);
      if (!file || file.problem) throw new Error(`its file ${file ? `can't be read (${file.problem})` : 'is not there'}`);
      if (!has(file.moves)) throw new Error(`in its file it does ${file.moves?.[PICK.as]?.join(', ') || 'nothing'}, without ${PICK.move}`);
      if (!has(file.picks)) throw new Error(`its file does not say that ${PICK.move} was picked`);
      // (What a companion does is part of its looks in the log, so this is the design with the pick.)
      await until('it is on the screen', () => notResting(here(second), where()) || notAsDrawn(here(second), file), 60000);
      await go(second, 'floor');
      const asked = app.log.read();
      await show(second, PICK.move);
      await until('its page says what it played', () => (app.log.find(e => e.kind === 'shown' && e.id === second, asked) ? null : 'it says nothing'), 5000);
      const r = showMeResult(app.log.since(asked), second, PICK.move), problem = notPlayed(r, PICK.move, PICK.least);
      if (problem) throw new Error(problem);
      return `${PICK.move}, ${r.ms} ms`;
    });
    if (second) try { await remove(second); } catch (e) { note(`the companion with the picked animation is still there: ${e.message}`); }
    // One of an app's icon. Only here are there real apps: which ones is up to the computer, so of the list only counts are said.
    async function lookFor(what, ms) {
      for (const end = now() + ms; ; await sleep(250)) { const seen = await byHand({ do: 'look' }); if (what(seen) || now() > end) return seen; }
    }
    await check('the apps on this computer are listed with their icons, and one that is picked has companions to choose from', async () => {
      for (const on of ['makeentry', 'make:companion', 'made:app']) await byHand({ do: 'press', on });
      const from = now(), known = ({ apps = 0, icons = 0, without = 0 }) => apps > 0 && icons + without >= Math.min(apps, FIRST_APPS);
      const { apps = 0, icons = 0, without = 0, first } = await lookFor(known, 30000), ms = u(now() - from);
      if (!apps) throw new Error(`there are none after ${ms} ms`);
      if (!first || icons < without || icons + without < Math.min(apps, FIRST_APPS)) throw new Error(`${apps} apps, and after ${ms} ms ${icons} have their icon and ${without} have none`);
      await byHand({ do: 'press', on: first });
      const { ways = 0, line } = await lookFor(seen => seen.ways > 0, 15000);
      if (!ways) throw new Error(`nothing came of the first icon: ${line}`);
      return `${apps} apps; ${icons} icons and ${without} without one after ${ms} ms; ${ways} to choose from`;
    });
    let third = null;
    await check('an app dropped on the settings window becomes a companion, saved and on the screen', async () => {
      await byHand({ do: 'press', on: 'makeentry' });   // (away from the app before: what is there now would look like an answer)
      await byHand({ do: 'drop', file: installed.file });
      const { name } = installed, { ways = 0, line } = await lookFor(seen => seen.ways > 0, 15000);
      if (!ways) throw new Error(`nothing came of ${name}: ${line ?? 'its page did not open'}`);
      const from = app.log.read(), saved = () => app.log.find(e => e.kind === 'made' && e.event === 'saved' && e.id !== mine, from);
      await byHand({ do: 'press', on: 'apps:use' });
      await until('"Use it"', () => (saved() ? null : 'the app saved no companion'), 20000);
      third = saved().entry.id;
      const file = files().find(f => f.id === third);
      if (!file || file.problem) throw new Error(`its file ${file ? `can't be read (${file.problem})` : 'is not there'}`);
      if (file.name !== name) throw new Error(`it is called ${file.name}, not ${name}`);
      await until('it is on the screen', () => notResting(here(third), where()) || notAsDrawn(here(third), file), 60000);
      return `${name}, one of ${ways}, on ${here(third).on}`;
    });
    if (third) try { await remove(third); } catch (e) { note(`the companion of an app's icon is still there: ${e.message}`); }
    return kept ? ['bit', mine] : ['bit'];
  });

  if (kept) await run('made', ['bit', mine], { ...alone, start: 2 }, async () => {
    await check('after a restart the same companion is there, with its name, its looks and its file', () => isThere('the app started again', skin));
    await check('a new name is saved in time when the settings window closes while it is typed', async () => {
      await openSettings();
      await byHand({ do: 'press', on: `roster:${mine}` });
      // (Its page can take a second to come up on a slow machine, and nobody types before it's there. The name it has.)
      await itsCard();
      await byHand({ do: 'type', into: 'made:name', text: skin.name });
      const from = app.log.read();
      app.command({ do: 'type', into: 'made:name', text: renamed.name }, { do: 'closeSettings' });
      const typed = () => app.log.find(e => e.kind === 'settings_did' && e.does === 'type', from)?.entry;
      await until('the name is typed', () => (typed() ? null : "the window's page did not answer"), 5000);
      if (!typed().done) throw new Error(`the name was not typed: ${typed().why}`);
      const ms = await closesAndKeeps(renamed, from, 'type');
      named = renamed;
      inTime(ms);
      await until('the companion on the screen', () => notAsDrawn(here(mine), renamed), 10000);
      return `${ms} ms`;
    });
    await check('a name that is still being typed when the app quits is saved', async () => {
      await openSettings();
      await byHand({ do: 'press', on: `roster:${mine}` });
      // (Its page is busy at that moment, as it can be on a slow machine.)
      await itsCard();
      await byHand({ do: 'type', into: 'made:name', text: again.name, busy: 1500 });
      if (!notKept(again)) throw new Error('it was saved before Quit already');
      try { await quit(); } finally { if (!notKept(again)) named = again; }   // (saved, however the app ended)
      const problem = notKept(again);
      if (problem) throw new Error(problem);
    });
  });

  if (kept) await run('made', ['bit', mine], { ...alone, start: 3 }, async () => {
    await check('after another start it has its new name', () => {
      if (named === skin) throw new NotTested('it was not renamed');
      return isThere('the app started again', named);
    });
    const as = named;
    let stopped = null;   // where it was when everyone stopped
    const resume = () => ask('Resume', { do: 'pause' }, from => app.log.find(e => e.kind === 'paused' && !e.paused, from), 5000);
    await check('Pause stops everyone where they are, and the open settings window says so', async () => {
      await openSettings();
      if (await saysPaused()) throw new Error('the settings window says so before');
      // (On its way somewhere, so that stopping shows. Asked again when it was there already.)
      for (let times = 1; !stopped; times++) {
        app.command({ do: 'showMe', id: mine, key: 'far' });
        await until('it was sent somewhere', () => (here(mine)?.moving ? null : 'it never set off'), 60000);
        await ask('Pause', { do: 'pause' }, from => app.log.find(e => e.kind === 'paused' && e.paused, from), 5000);
        await until('Pause', () => (where()?.paused ? null : 'the overlay is not paused'), 5000);
        if (here(mine)?.moving) stopped = here(mine);
        else {
          await resume();
          if (times === 5) throw new NotTested('it was never on its way when everyone stopped');
        }
      }
      const from = app.log.entries.indexOf(where()), lines = () => app.log.since(from).filter(e => e.kind === 'where' && e.overlay === label());
      if (!await saysPaused()) throw new Error('the settings window does not say that everyone is paused');
      await sleep(4000);
      // (The page of a hidden overlay may be let to say something only now and then.)
      await until('while everyone is paused', () => (lines().length < 3 ? 'the log stopped saying where anyone is' : null), 30000);
      const problem = notStill(lines(), ['bit', mine]);
      if (problem) throw new Error(problem);
      return `${as.name} on its way at ${stopped.x},${stopped.y}`;
    });
    await check('Resume lets them go on, and the settings window says nothing more', async () => {
      if (!stopped) throw new NotTested('nobody was stopped on the way');
      await resume();
      await until('it goes on', () => (where()?.paused ? 'the overlay is still paused' : notResting(here(mine), where())), 60000);
      const { x, y, on } = here(mine), far = Math.round(Math.hypot(x - stopped.x, y - stopped.y));
      if (await saysPaused()) throw new Error('the settings window still says that everyone is paused');
      return `${far} px further, on ${on}`;
    });
    deleted = await check('deleted in the settings window, it is gone from the screen and from the folder', () => remove());
    if (!deleted) return ['bit'];
    const back = await check('Undo brings it back as it was', async () => {
      await byHand({ do: 'press', on: `undo:${mine}` });
      return isThere('it was brought back', as);
    });
    if (back) deleted = await check('deleted again, it is gone again', () => remove());
    else deleted = !files().length;
    return ['bit'];
  });

  if (kept) await run('made', ['bit'], { ...alone, start: 4 }, async () => {
    await check('a deleted companion is not back after a restart', async () => {
      if (!deleted) throw new NotTested('it was not deleted');
      await gone('the app started again');
    });
    await check('a change made just before Quit is saved, with the settings window open, and the app ends', async () => {
      await openSettings();
      await byHand({ do: 'press', on: 'roster:bit' });
      const from = app.log.read(), skin = 'gold', skinIn = () => JSON.parse(app.settings()['companion.bit'] ?? '{}').skin;
      await byHand({ do: 'press', on: `skin:${skin}` });
      // (An overlay heard of it, so the app has it. It writes its file half a second later.)
      const told = () => app.log.find(e => e.kind === 'host' && e.event === 'stored' && e.key === 'companion.bit', from)?.entry;
      await until('its new skin', () => (told() ? null : 'the companions never heard of it'), 5000);
      const before = skinIn() === skin;
      await quit();
      if (skinIn() !== skin) throw new Error(`the file has the skin ${skinIn()}, not ${skin}`);
      return before ? 'it was in the file before Quit already' : `Quit ${Math.round(app.log.last('quit').t - told().t)} ms after the change, which was not in the file yet`;
    });
  });

  // ---------- the settings window while nobody can see it ----------
  // Another window lies over all of it, it is minimized, or another app is full screen (on macOS on a Space of its
  // own). The system may stop drawing it then: its page gets no frames and slower timers, as long as that lasts. What
  // it promises has to hold all the same: it hears of what changes elsewhere and shows it in its first picture, the
  // tray brings it to the front, and closing it loses nothing that was typed.
  await run('unseen', ['bit'], { ...alone, settings: { ...QUIET, 'companion.bit': JSON.stringify({ activity: 'still' }) } }, async () => {
    let own = null, over = null;             // the settings window (its key), the test's window in front of it
    if (!await check('a companion somebody made is open in the settings window', async () => {
      own = await openSettings();
      await makeOne();
      await isThere('it was dropped', skin);
      await until('the settings window is on the screen', () => (inWorld(own) ? null : "it is not in the app's world"), 5000);
    })) return ['bit'];

    const inFront = () => { const s = inWorld(own), o = over && inWorld(over.key); return !s ? 'it is not on the screen' : o && o.z > s.z ? "the test's window is in front of it" : null; };
    const covered = () => {
      const s = inWorld(own), o = inWorld(over.key);
      return s && o && o.z > s.z && o.l <= s.l && o.t <= s.t && o.r >= s.r && o.b >= s.b ? null : `it isn't over all of it: ${JSON.stringify({ settings: s, window: o })}`;
    };
    // (Whether it comes about is up to the system, so it's no failure of the app.)
    const comesAbout = (what, problem) => until(what, problem, 10000).catch(e => { throw new NotTested(e.message); });
    // The ways out of sight.
    const AWAY = {
      async 'covered by another window'() {
        // (Beyond it on every side, on a small screen also beyond the screen's edges: one of the same size, with its
        // round corners, may leave some of it in sight. Only at the top it stays below a menu bar.)
        const { bounds, unit } = page(), { l, t, r, b } = inWorld(own), out = 40;
        const x = u(bounds.left + l * unit) - out, y = Math.max(work.y, u(bounds.top + t * unit) - out);
        over = await windows.open({ x, y, width: u(bounds.left + r * unit) + out - x, height: u(bounds.top + b * unit) + out - y });
        await comesAbout("the test's window comes over it", covered);
      },
      async minimized() {
        over = await windows.open(MIDDLE);
        app.command({ do: 'minimizeSettings' });
        await comesAbout('it is minimized', () => (inWorld(over.key) && !inWorld(own) ? null : 'it is still on the screen'));
      },
      async 'behind a full-screen window'() {
        over = await windows.open(MIDDLE);
        await until("the app's world has the test's window", () => (inWorld(over.key) ? null : `${over.key} is not in it`), 5000);
        const from = app.log.read(), answer = await windows.fullScreen(over);
        over.full = answer.full;
        if (!answer.full) throw new NotTested(`the test's window did not go full screen: ${answer.why ?? 'the system refused'}`);
        await until('a window went full screen', () => (app.log.find(e => e.kind === 'fullscreen' && e.overlay === label() && e.on, from) ? null : 'the app has not noticed'), 10000);
      },
    };
    // Returns once nobody can see the settings window any more: if it is in front afterwards, the app has put it there.
    async function goesAway(where) {
      await AWAY[where]();
      await comesAbout('it is out of sight', () => (inFront() ? null : 'it is still in front'));
    }
    // Whether the system tells its page that nobody can see it. (It may take a moment to notice. One that goes on
    // drawing it is no failure, but then the check has seen less: so it says which it was.)
    async function drawing() {
      for (const end = now() + 5000; now() < end; await sleep(250)) if ((await byHand({ do: 'look' })).hidden) return 'the system had stopped drawing it';
      return 'the system went on drawing it';
    }
    // What the page says when it draws its next picture: it is asked now, and answers as soon as it is drawn again.
    async function nextPicture() {
      const { from } = await ask('the settings window: look', { do: 'look', drawn: true }, at => app.log.find(e => e.kind === 'command' && !e.error && JSON.parse(e.line).drawn, at), 5000);
      const drawn = () => app.log.find(e => e.kind === 'settings_did' && e.drawn, from)?.entry;
      return async () => { await until('it can be seen again', () => (drawn() ? null : 'its page has drawn nothing'), 10000); return drawn(); };
    }
    const switchPause = on => ask(on ? 'Pause' : 'Resume', { do: 'pause' }, from => app.log.find(e => e.kind === 'paused' && e.paused === on, from), 5000);
    // Opened from the tray while it is open already.
    async function comesToTheFront() {
      app.command({ do: 'openSettings' });
      await until('it is opened from the tray', inFront, 10000);
    }
    const typeName = async name => {
      await byHand({ do: 'press', on: `roster:${mine}` });
      await itsCard();
      await byHand({ do: 'type', into: 'made:name', text: name });
    };
    const closes = () => { const from = app.log.read(); app.command({ do: 'closeSettings' }); return from; };
    // Each begins with the settings window open, none of the test's windows, and nobody paused. (These take their
    // picture before they clear up. A window that something went wrong with makes way for a new one.)
    const unseen = (name, fn) => check(name, async () => {
      app.log.read();
      if (!isOpen()) own = await openSettings();
      try { return await fn(); } catch (e) {
        if (!(e instanceof NotTested)) picture(part, name);
        if (isOpen()) closes();
        await until('it closes', () => (isOpen() ? 'it is still open' : null), 10000).catch(() => {});
        throw e;
      } finally {
        if (over?.full) await windows.fullScreen(over).catch(e => note(`the test's window did not leave full screen: ${e.message}`));
        await windows.closeAll();
        over = null;
        app.log.read();
        if (app.log.last('paused')?.paused) await switchPause(false);
      }
    });

    await unseen('a Pause while another window covers the settings window is said in the first picture of it when that window goes', async () => {
      await goesAway('covered by another window');
      const how = await drawing();
      await switchPause(true);
      const says = await nextPicture();
      await windows.close(over);
      if (!isPaused(await says())) throw new Error('the first picture of it does not say that everyone is paused');
      return how;
    });
    const NAMES = ['Ada', 'Mila', 'Juno'];
    for (const where of Object.keys(AWAY)) {
      await unseen(`opened from the tray while it is ${where}, the settings window comes to the front, and its first picture says what changed`, async () => {
        await goesAway(where);
        const how = await drawing();
        await switchPause(true);
        const says = await nextPicture();
        await comesToTheFront();
        if (!isPaused(await says())) throw new Error('the first picture of it does not say that everyone is paused');
        return how;
      });
      await unseen(`a name typed in the settings window is saved in time when it closes while it is ${where}`, async () => {
        const as = { ...skin, name: NAMES.shift() };
        await typeName(as.name);
        await goesAway(where);
        const how = await drawing();
        if (!notKept(as)) throw new NotTested('it was saved before the window closed already');
        const ms = await closesAndKeeps(as, closes(), 'closeSettings');
        inTime(ms);
        return `${ms} ms, ${how}`;
      });
    }
    // Closes the settings window, out of sight, while nothing can be saved. It stays open, `raised(from)` looks where it is
    // then, and its page has to name what isn't saved. The test's window has the keyboard, and has to keep it.
    async function closesInVain(where, name, raised) {
      const as = { ...skin, name }, unsaved = `${files()[0].name}: ${STRINGS['made.no.write-failed']}`;
      await typeName(as.name);
      await goesAway(where);
      const how = await drawing(), inUse = await windows.hasKeyboard(over);
      app.refuseCompanions(true);
      try {
        const from = closes();
        await until('it stays open', () => (app.log.find(e => e.kind === 'panel' && e.says_first && e.raised, from) ? null : 'the app does not say so'), 10000);
        await raised(from);
        // (Its page says it once it knows that the app has heard its answer.)
        for (const end = now() + 5000; ; await sleep(250)) {
          const { notices } = await byHand({ do: 'look' });
          if (notices.some(text => text.includes(unsaved) && text.includes(STRINGS['closing.again']))) break;
          if (now() > end) throw new Error(`it does not say what is not saved, but ${JSON.stringify(notices)}`);
        }
        if (inUse && !await windows.hasKeyboard(over)) throw new Error('it took the keyboard from the window in use');
      } finally { app.refuseCompanions(false); }
      await closesAndKeeps(as, closes(), 'closeSettings');
      return `${inUse ? 'the window in use kept the keyboard' : "not seen: whether it takes the keyboard, the test's window never had it"}, ${how}`;
    }
    const IN_VAIN = 'what can not be saved when the settings window closes while it is';
    await unseen(`${IN_VAIN} minimized is said in front, and the keyboard stays where it is`, () => closesInVain('minimized', 'Nils', async () => {
      await until('it comes to the front', inFront, 10000);
      await (await nextPicture())();
    }));
    await unseen(`${IN_VAIN} behind a full-screen window is said there, and nobody is pulled out of that`, () => closesInVain('behind a full-screen window', 'Olga', async from => {
      await sleep(3000);                     // (macOS takes about a second to change to another Space)
      app.log.read();
      if (!inFront()) throw new Error('it came in front of the full-screen window');
      if (app.log.find(e => e.kind === 'fullscreen' && e.overlay === label() && !e.on, from)) throw new Error('the full-screen window is no longer in front');
    }));
    return ['bit', mine];
  });

  // ---------- what isn't saved when the settings window closes or the app quits ----------
  // For a while the app keeps nothing, as with a disk that takes its time (`stall` in test_commands.rs). In that time one unfinished
  // skin gets another name and a second one another color. So neither is kept when the window is closed or Quit chosen then: the
  // window has to stay, once, and to name both.
  const QUIT_IN = 4000, NOTICED_IN = 2000;   // (QUIT_WAIT in panel.rs, and until the test hears of it: 0.6 to 1.1 s on a busy runner)
  await run('unsaved', ['bit'], { ...alone, settings: { ...QUIET, 'companion.bit': JSON.stringify({ activity: 'still' }) } }, async () => {
    const STALLS = 15000, NAMES = ['Sunset', 'Waves'], skins = [], press = on => byHand({ do: 'press', on });
    const drafts = () => app.drafts().map(({ text }) => ({ text, name: JSON.parse(text).name, id: JSON.parse(text).source.id }));
    if (!await check('two skins are begun, each with a name', async () => {
      await openSettings();
      await press('roster:bit');
      for (const name of NAMES) {
        for (const on of ['skins:make', 'grid']) await press(on);
        await byHand({ do: 'type', into: 'name', text: name });
        await press('back');
        await until(`${name} is kept`, () => (drafts().some(d => d.name === name) ? null : `only ${drafts().map(d => d.name).join(', ') || 'nothing'} is`), 5000);
        skins.push(drafts().find(d => d.name === name).id);
      }
    })) return;
    // The first gets the name `name` and the second the color `color` while the app keeps nothing, and then `command` is given:
    // the window has to stay for that, and to name both, with `last` at the end.
    async function staysFor(command, name, color, last) {
      const areKept = () => { const [one, two] = skins.map(id => drafts().find(d => d.id === id)); return one?.name === name && Boolean(two?.text.includes(color)); };
      await ask('the app keeps nothing for a while', { do: 'stall', ms: STALLS }, from => app.log.find(e => e.kind === 'command' && !e.error && JSON.parse(e.line).do === 'stall', from), 10000);
      await press(`skin:continue:bit:${skins[0]}`);
      await byHand({ do: 'type', into: 'name', text: name });
      for (const on of ['back', `skin:continue:bit:${skins[1]}`, `color:${color}`, 'grid']) await press(on);
      const from = app.log.read(), wanted = [name, NAMES[1]].map(which => `${which}: ${STRINGS['closing.notYet']}`);
      app.command(command);
      try {
        await until('the settings window stays open', () => {
          if (app.log.find(e => e.kind === 'panel' && e.closed, from)) throw new Error('the settings window closed and said nothing');
          return app.log.find(e => e.kind === 'panel' && e.says_first, from) ? null : 'the app does not say so';
        }, 10000);
        for (const end = now() + 5000; ; await sleep(250)) {
          const { notices } = await byHand({ do: 'look' });
          if (notices.some(text => [...wanted, last].every(words => text.includes(words)))) break;
          if (now() > end) throw new Error(`it does not say that both are not saved, and "${last}", but ${JSON.stringify(notices)}`);
        }
      } catch (e) { throw areKept() ? new NotTested(`both were kept before the window could say that they are not (${e.message})`) : e; }
      return { from, areKept };
    }
    await check('closed while the app can not keep it, the settings window stays and names each of two changes; closed again it goes, and both are there later', async () => {
      const { areKept } = await staysFor({ do: 'closeSettings' }, 'Sunrise', '#ffd34e', STRINGS['closing.again']);
      const from = app.log.read();
      app.command({ do: 'closeSettings' });
      await until('closed again', () => (app.log.find(e => e.kind === 'panel' && e.closed, from) ? null : 'the settings window is still open'), 5000);
      await until('both are kept', () => (areKept() ? null : `there is ${drafts().map(d => d.name).join(', ')}`), STALLS + 5000);
    });
    await until('the app keeps things again', () => (app.log.last('stall')?.over ? null : 'it does not say so'), STALLS + 5000).catch(e => note(`unsaved: ${e.message}`));
    await check('Quit while the app can not keep it: the app stays, and its window names each of two changes; a second Quit ends it', async () => {
      if (!isOpen()) await openSettings();
      await press('roster:bit');
      try {
        const { from } = await staysFor({ do: 'quit' }, 'Sundown', '#e5484d', STRINGS['closing.quitAgain']);
        if (!isHeld(from)) throw new Error('the window stays, but not since Quit was chosen');
        // (Nothing of the first one is left that ends the app later.)
        await sleep(QUIT_IN + NOTICED_IN);
        if (app.exit) throw new Error(`the app ended by itself (${app.exit.why})`);
      } catch (e) { askedToQuit = Boolean(app.exit); throw e; }
      askedToQuit = true;
      const again = now(), held = await ends(), ms = now() - again;
      if (held) throw new Error('the second Quit was held, too');
      if (ms > QUIT_IN + NOTICED_IN) throw new Error(`the second Quit took ${ms} ms, and should take ${QUIT_IN} at most`);
      return `the second one took ${ms} ms`;
    });
  });

  // ---------- "Save as a file" ----------
  // What somebody made goes out through the system's own window for saving (saving.mjs). Three starts: the first saves, the
  // second deletes the companion, and in the third it comes back.
  let own = null, as = skin, whole = null, which = null;   // the settings window; the companion as it is by now, its file, and as what it was deleted
  const { sees, asksWhere: asked, fillIn, press: pressThere, confirm, outcome, inWords, ended, endsAs, asksFirst, closeAll, unable } = saving({ clock, running: () => app, until, windows, settings: () => own, note, trace });
  // The name typed for every file is another than the app proposes. So a file with the proposed name tells that what was
  // typed didn't count, and none of somebody's own is ever meant.
  const NAME = 'companions-live-test.companion.json', RENAMED = 'Ada';
  const ours = () => [NAME, `${skin.name}.companion`, `${RENAMED}.companion`, `.companions-${app.pid}-`];
  let counts = false;                        // whether a file has gone yet where it was typed
  async function asksWhere(times) {
    const window = await asked(times);
    places.opensIn(window.at);
    return window;
  }
  // Whether that folder has these files ({ name: text }) and nothing else. Null when it has, else what is wrong.
  function notJust(folder, wanted) {
    const names = places.names(folder), all = Object.keys(wanted).sort();
    if (names.join() !== all.join()) return `the folder has ${names.join(', ') || 'no file'}, not ${all.length ? `just ${all.join(', ')}` : 'none'}`;
    for (const name of all) {
      const has = places.read(folder, name), text = wanted[name];
      if (has === text) continue;
      const same = [...has].findIndex((letter, i) => letter !== text[i]);
      return `${name} has another text, ${has.length} bytes and not ${text.length}, and differs from byte ${same < 0 ? has.length : same} on`;
    }
    return null;
  }
  const hasJust = (folder, wanted) => { const problem = notJust(folder, wanted); if (problem) throw new Error(problem); };
  // The app has said "saved": then the file is in that folder, to the byte what the app keeps, and nothing beside it. If it isn't
  // there at all, the error says where there is a new one instead, or that there is none.
  function arrivesIn(folder) {
    const text = app.text(mine), problem = notJust(folder, { [NAME]: text });
    counts ||= places.names(folder).includes(NAME);
    if (!problem) return;
    if (places.names(folder).includes(NAME)) throw new Error(problem);
    const instead = places.strays(ours()).map(({ folder: at, name }) => `${name} in ${at}, ${places.read(at, name) === text ? 'to the byte what the app keeps' : 'with another text'}`);
    throw new Error(`the app says "saved", and ${problem}. ${instead.length ? `Instead there is ${instead.join(', and ')}` : `There is no new one either in ${places.lookedIn().join(', ') || 'any other folder this test may look into'}`}`);
  }
  // Has the system's window save there. (Not when the file would go somewhere else, perhaps over one of somebody's.)
  async function saveIn(folder) {
    if (!counts) throw new NotTested('no file has gone yet where this test typed it');
    await confirm(folder, NAME);
  }
  // What the settings window says, and that it says something within a few seconds.
  const saysNow = async () => { const { title, notices, notes, said } = await byHand({ do: 'look' }); return { title, notices, notes, said }; };
  async function says(where, words) {
    for (const end = now() + 5000; ; await sleep(250)) {
      const all = await saysNow();
      if ([all[where]].flat().includes(words)) return;
      if (now() > end) throw new Error(`the page does not say "${words}", but ${JSON.stringify(all)}`);
    }
  }
  // The companion's page is open in the settings window.
  async function itsPage() {
    if (!isOpen()) own = await openSettings();
    await byHand({ do: 'press', on: `roster:${mine}` });
    for (const end = now() + 10000; ; await sleep(250)) {
      const { title } = await byHand({ do: 'look' });
      if (title === as.name) return;
      if (now() > end) throw new Error(`the settings window shows ${title}, not ${as.name}`);
    }
  }
  // Each begins on that page with nothing of the system's open, and ends so. (These take their picture before they clear up,
  // also of what could not be tested: it shows what there was instead.)
  const saves = (name, fn) => check(name, async () => {
    if (unable()) throw new NotTested(unable());
    app.log.read();
    await itsPage();
    trace(name);
    try { return await fn(); } catch (e) { trace(`${e.message} (now a picture is taken)`); picture(part, name); throw e; } finally {
      await closeAll();
      for (const file of places.clearStrays(ours())) note(`"Save as a file": a file went to ${file}, and was taken away there`);
    }
  });

  await run('files', ['bit'], { ...alone, settings: { ...QUIET, 'companion.bit': JSON.stringify({ activity: 'still' }) }, start: 1 }, async () => {
    mine = null;
    if (!await check('a companion somebody made is open in the settings window, to be saved as a file', async () => {
      own = await openSettings();
      await makeOne();
      // (A skin that nobody changed is offered no file: that would be the one that was dropped. With its arms chosen, as they are, it is more than that.)
      const from = app.log.read();
      await itsCard();
      await byHand({ do: 'press', on: 'made:arms:wide' });
      await until('its arms are kept', () => (app.log.find(e => e.kind === 'made' && e.event === 'saved' && e.id === mine, from) ? null : 'the app saved nothing'), 10000);
      return isThere('it was dropped', skin);
    })) return mine ? ['bit', mine] : ['bit'];
    const FILE = `${skin.name}.companion.json`, OLD = 'What was there before.';

    await saves(`"Save as a file" opens one window of the system's, above the settings window, with a name for the file`, async () => {
      await asksWhere();
      // (It slides or fades in. The system may leave out the name's ending.)
      const [one] = await sees('one window, above the settings window', open => {
        if (open.length > 1) return `there are ${open.length}`;
        if (![FILE, FILE.slice(0, FILE.lastIndexOf('.'))].includes(open[0]?.name)) return `its name for the file is "${open[0]?.name}"`;
        return open[0].above ? null : open[0].how;
      }, 5000);
      return `${one.name}, ${one.how}`;
    });
    // (Before anything is saved: afterwards the page says so rightly, and a wrong "saved" here couldn't be told from that.)
    await saves('cancelled, there is no file, and the page is as before', async () => {
      const folder = places.fresh('cancelled'), before = await saysNow(), { from } = await asksWhere();
      await fillIn(folder, NAME);
      await pressThere('cancel');
      await endsAs('closed', from);
      await sleep(1000);                     // (the page hears of it a moment later)
      hasJust(folder, {});
      const after = await saysNow();
      if (JSON.stringify(after) !== JSON.stringify(before)) throw new Error(`the page says ${JSON.stringify(after)}, before it was ${JSON.stringify(before)}`);
      if (after.said === STRINGS['made.fileSaved']) throw new Error(`the page says "${after.said}", and nothing was ever saved`);
    });
    await saves('confirmed into an empty folder, the file is there, to the byte what the app keeps, and nothing beside it', async () => {
      const folder = places.fresh('empty'), { from } = await asksWhere();
      await confirm(folder, NAME);
      await endsAs('saved', from);
      arrivesIn(folder);
      await says('said', STRINGS['made.fileSaved']);
      return `${app.text(mine).length} bytes`;
    });
    await saves('over a file that is there the system asks first, and after "yes" the new text is in it', async () => {
      const folder = places.fresh('taken');
      places.write(folder, NAME, OLD);
      const { from } = await asksWhere();
      await saveIn(folder);
      const words = await asksFirst(from), early = notJust(folder, { [NAME]: OLD });
      if (early) throw new Error(`before the answer ${early}`);
      await pressThere('yes');
      await endsAs('saved', from);
      arrivesIn(folder);
      return words;
    });
    await saves('pressed twice quickly, it opens one window all the same', async () => {
      const { from } = await asksWhere(2), none = open => { if (open.length > 1) throw new Error(`there are ${open.length} windows`); };
      // (On macOS a second one would wait until the first is gone.)
      for (const end = now() + 2000; now() < end; await sleep(250)) await sees('one window', none, 0);
      await pressThere('cancel');
      await endsAs('closed', from);
      for (const end = now() + 2000; now() < end; await sleep(250)) await sees('no window', open => { if (open.length) throw new Error('another one comes when the first is closed'); }, 0);
    });
    await saves('while it is open the companions go on, and a new name typed in the settings window is saved', async () => {
      const { from } = await asksWhere(), rests = () => notResting(here('bit'), where());
      await until('Bit rests', rests, 30000);
      const { x } = here('bit');
      app.command({ do: 'showMe', id: 'bit', key: 'far' });
      await until('Bit was sent somewhere', () => (here('bit')?.moving ? null : 'it never set off'), 20000);
      await until('Bit was sent somewhere', rests, 60000);
      const far = Math.abs(u(here('bit').x - x));
      const next = { ...skin, name: RENAMED };
      await itsCard();
      await byHand({ do: 'type', into: 'made:name', text: next.name });
      await byHand({ do: 'press', on: 'roster:bit' });
      try { await until('the new name', () => notKept(next), 5000); } finally { if (!notKept(next)) as = next; }
      await sees('the window for saving, meanwhile', open => (open.length ? null : 'it is gone'), 0);
      await pressThere('cancel');
      await endsAs('closed', from);
      return `Bit went ${far} px along the screen`;
    });
    await saves('where nothing can be written the page says so, and what was there is unchanged', async () => {
      const folder = places.fresh('locked');
      places.write(folder, NAME, OLD);
      try {
        if (!places.lock(folder)) throw new NotTested('here everything can be written to');
        const { from } = await asksWhere();
        await saveIn(folder);
        await sees('an answer', ([one]) => (one?.asks || outcome(from) ? null : 'there is none'), 10000, NotTested);
        if (!outcome(from)) { await asksFirst(from); await pressThere('yes'); }
        const did = await ended(from);
        places.unlock(folder);
        hasJust(folder, { [NAME]: OLD });
        if (did.code !== 'no-rights') throw new Error(`${inWords(did)}, not that it has no rights there`);
        await says('notes', STRINGS['made.save.no.no-rights']);
      } finally { places.unlock(folder); }
    });
    await saves("when the settings window closes with the system's window open nothing hangs, and opened again it saves", async () => {
      await asksWhere();
      const from = mark = app.log.read(), began = now();
      app.command({ do: 'closeSettings' });
      await until('the settings window closes', () => (app.log.find(e => e.kind === 'panel' && e.closed, from) ? null : 'it is still open'), 10000);
      const closed = now() - began;
      await until('the companions go on', () => (where() ? null : 'the log says nothing new'), 10000);
      // (Neither is wrong: what is confirmed in one that stays is still written.)
      const goes = await sees("the system's window", open => (open.length ? 'it stays' : null), 3000).then(() => true, e => { if (app.exit || e instanceof NotTested) throw e; return false; });
      await closeAll();
      await itsPage();
      const folder = places.fresh('again'), { from: again } = await asksWhere();
      await saveIn(folder);
      await endsAs('saved', again);
      arrivesIn(folder);
      return `closed after ${closed} ms, the system's window ${goes ? 'went with it' : 'stayed, until it was cancelled'}`;
    });
    await saves("Quit with the system's window open ends the app in time, and the system notes no hang", async () => {
      await asksWhere();
      const from = now();
      await quit();
      const ms = now() - from;
      if (ms > QUIT_IN + NOTICED_IN) throw new Error(`it took ${ms} ms, and should take ${QUIT_IN} at most`);
      await sleep(3000);                     // (such a report is written once the program is gone)
      const reports = app.reports();
      if (reports.length) throw new Error(`the system noted ${reports.join(', ')}`);
      return `${ms} ms`;
    });
    return ['bit', mine];
  });

  // Into somebody's documents, where macOS may ask first whether the app may. (It asks for whoever started the app, which is
  // this test, or not at all, as somebody has just chosen that place in the system's own window.) What happens is noted, and
  // whatever it is, it is no failure and nothing of it stays.
  async function intoDocuments() {
    const { folder, name } = places.documents, noted = text => note(`into the Documents folder: ${text}`);
    if (unable() || !counts) return noted(`not tried: ${unable() ?? 'no file has gone yet where this test typed it'}`);
    // Whatever macOS asks in front of everything gets a no. Returns what that was.
    const refuse = async () => {
      const asked = new Set();
      for (let times = 0; times < 5; times++) {
        const { text, why } = await windows.question({ refuse: true });
        if (!text) break;
        asked.add(`"${text}", ${why ? `which could not be answered: ${why}` : 'answered with no'}`);
        await sleep(1000);
      }
      return [...asked].join('; ');
    };
    try {
      await itsPage();
      const { from } = await asksWhere();
      await confirm(folder, name);
      let asked = '';
      for (const end = now() + 20000; !asked && now() < end; await sleep(500)) {
        asked = await refuse();
        app.log.read();
        if (outcome(from)) break;
      }
      noted(`macOS asks ${asked || 'nothing'}, and ${inWords(await ended(from))}`);
    } catch (e) { noted(e.message); } finally {
      const late = await refuse();
      if (late) noted(`macOS asks ${late}`);
      await closeAll();
      places.clearDocuments(app.pid);
    }
  }
  if (mine && only.includes('files')) await run('files', ['bit', mine], { ...alone, start: 2 }, async () => {
    if (places.documents) await intoDocuments();
    else if (system === 'macOS') note('into the Documents folder: not tried, that is only done on a computer that is lent out');
    const went = await check('deleted in the settings window, it is gone from the screen and from the folder, and the app says as what it is kept', async () => {
      await itsPage();
      whole = app.text(mine);
      const from = app.log.read();
      await remove();
      which = app.log.find(e => e.kind === 'made' && e.event === 'deleted' && e.id === mine, from)?.entry.which ?? null;
      if (which === null) throw new Error('its log does not say so');
      return which;
    });
    return went ? ['bit'] : ['bit', ...(files().length ? [mine] : [])];
  });
  if (which !== null) await run('files', ['bit'], { ...alone, start: 3 }, async () => {
    // (Whether it was on the screen when it was deleted, the app only knows until it is started again: `restore` in
    // runtime/README.md. So it isn't put there by itself.)
    const back = await check('after a restart it is among the deleted ones, comes back whole, and stands on the screen once it is switched on', async () => {
      own = await openSettings();
      for (const on of ['makeentry', 'made:bin', `back:${mine}:${which}`]) await byHand({ do: 'press', on });
      await until('it was brought back', () => notKept(as), 10000);
      if (app.text(mine) !== whole) throw new Error(`its file is another one: ${app.text(mine).length} bytes, before it had ${whole.length}`);
      await itsPage();
      await sleep(2000);                     // (by then it would be there)
      const off = absent(app.log.entries, [mine]).length > 0;
      if (off) await byHand({ do: 'press', on: `onscreen:${mine}` });
      return `${await isThere(off ? 'it was switched on' : 'it was brought back', as)}, ${off ? 'once it was switched on' : 'without being switched on'}`;
    });
    return back ? ['bit', mine] : ['bit'];
  });

  // ---------- making a hat, a color, a block and a companion ----------
  if (only.includes('own')) {
    const pink = '#FF6FA8', bit = 'bit', kept = new Map();
    const press = async (...keys) => { for (const on of keys) await byHand({ do: 'press', on }); };
    const bitHats = () => press('roster:bit', 'kind:hat');
    // (The square in the middle of the grid is one of the cap's blue ones, and so is the pencil at first: a press would change nothing, and a hat
    // nobody changed is not kept as an unfinished one.)
    const newHat = () => press('hats:make', 'start:cap', 'color:#e5484d', 'grid');
    const CAP = STARTS.find(({ key }) => key === 'cap'), redIn = (rows, colors) => [...rows.join('')].filter(letter => colors[letter]?.toLowerCase() === CAP.colors.b).length;
    const notColored = ({ rows, colors }) => { const red = redIn(rows, colors), wanted = redIn(CAP.art, CAP.colors) + 1; return red === wanted ? null : `the hat has ${red} red squares, expected ${wanted}: a cap with one more`; };
    const drop = file => byHand({ do: 'drop', file });
    const choice = id => JSON.parse(app.settings()[`companion.${id}`] ?? '{}');
    const noDrafts = () => {
      const count = app.drafts().length;
      return count ? `${count} ${count === 1 ? 'draft remains' : 'drafts remain'} after use` : null;
    };
    async function seesPage(what, sees) {
      for (const end = now() + 10000; ; await sleep(250)) {
        const page = await byHand({ do: 'look' });
        if (sees(page)) return page;
        if (now() > end) throw new Error(`${what}: the settings window shows ${page.title}, editor ${page.editor ? 'open' : 'closed'}`);
      }
    }
    async function newFile(kind, id) {
      const added = () => app.keptFiles().filter(file => !kept.has(file.id));
      await until(`${kind} was saved`, () => {
        const files = added();
        return files.length === 1 && (!id || files[0].id === id) && kindOf(files[0].text) === kind ? null
          : `expected one new ${kind} file, found ${files.map(f => `${f.id} (${kindOf(f.text) ?? 'unreadable'})`).join(', ') || 'none'}`;
      }, 20000);
      const [file] = added(), value = readKept(file.text, { id: file.id, source: true });
      if (value.problem || value.locked) throw new Error(`${file.id}: cannot read the whole ${kind} file (${value.problem ?? 'locked'})`);
      kept.set(file.id, { ...file, kind });
      return { id: file.id, ...value };
    }
    const wearsHat = hat => until('Bit wears the hat', () => choice(bit).outfit?.head !== hat ? `settings do not give Bit hat ${hat}`
      : notOnScreen(here(bit), where()) || (here(bit).hat === hat ? null : `the overlay does not show Bit wearing hat ${hat}`), 10000);
    const wearsColor = color => until('Bit wears the color', () => choice(bit).skin !== colorChoice(color) ? `settings do not give Bit color ${color}`
      : notOnScreen(here(bit), where()) || (here(bit).skinColor?.toUpperCase() === pink ? null : `the overlay shows Bit's skin as ${here(bit).skinColor ?? 'its original color'}, expected ${pink}`), 10000);
    const usesBlock = (player, block) => until('the player skin has the block', () => choice(player).block !== blockChoice(block) ? `settings do not give the player skin block ${block}`
      : notOnScreen(here(player), where()) || (here(player).block === block ? null : `the overlay does not have block ${block} for the player skin`), 10000);
    const showsDrawing = drawing => until('the picture companion appears as it was saved', () =>
      notOnScreen(here(drawing.id), where()) || notAsDrawn(here(drawing.id), drawing), 20000);
    const start = { ...alone, settings: { ...QUIET, 'desktop.cast': JSON.stringify([bit]), 'companion.bit': JSON.stringify({ activity: 'still' }) } };
    let hat, color, player, block, drawing, half, madeAll = false;
    const onScreen = () => [bit, ...[player, drawing?.id].filter(id => id && here(id))];

    await run('own', [bit], start, async () => {
      if (!await check('a hat is saved and Bit wears it with no draft left', async () => {
        await until('Bit starts alone and still', () => where()?.companions.length !== 1 ? 'Bit is not alone on the screen' : notResting(here(bit), where()), 10000);
        await openSettings();
        await bitHats();
        await newHat();
        await press('use');
        const file = await newFile('companion-hat'), wrong = notColored(file.hat);
        hat = file.id;
        if (wrong) throw new Error(wrong);
        await seesPage('the hat editor closes after use', page => !page.editor);
        await until('the used hat has no draft', noDrafts, 5000);
        await wearsHat(hat);
        return hat;
      })) return;
      if (!await check('a color is saved and Bit wears it on the screen', async () => {
        await press('kind:skin', 'colors:make');
        await byHand({ do: 'type', into: 'code', text: pink });
        await press('chooser:done');
        const file = await newFile('companion-color');
        color = file.id;
        if (file.color.colors[0].toUpperCase() !== pink) throw new Error(`the color file has ${file.color.colors[0]}, expected ${pink}`);
        await wearsColor(color);
        return pink;
      })) return;
      if (!await check('a block from a file is saved and chosen for the player skin', async () => {
        player = await dropSkin(skin);
        await newFile('companion', player);
        await drop(STRIPE);
        // (Whoever drops a file is asked first, and until then nothing of it is kept.)
        const { asks } = await seesPage('the question before a file is opened', page => page.asks);
        if (app.keptFiles().length !== kept.size) throw new Error('the block was kept before anybody said that it may be opened');
        await press(asks);
        block = (await newFile('companion-block')).id;
        await seesPage('the block import returns to Make your own', page => page.title === STRINGS['made.entry']);
        await press(`roster:${player}`, 'kind:blocks', blockChoice(block));
        await usesBlock(player, block);
        return block;
      })) return onScreen();
      madeAll = await check('a companion from a picture is saved and appears as drawn', async () => {
        await press('makeentry', 'make:companion', 'made:picture');
        await drop(pictureFile);
        await press('picture:go', 'use');
        const { id, design, source } = await newFile('companion');
        drawing = { id, looks: looks(design) };
        if (source?.plan !== 'free') throw new Error(`the picture companion has source plan ${source?.plan ?? 'missing'}, expected free`);
        await seesPage('the picture editor closes after use', page => !page.editor);
        await until('nothing used has a draft', noDrafts, 5000);
        await showsDrawing(drawing);
        return id;
      });
      return onScreen();
    });

    if (madeAll) await run('own', [bit, player, drawing.id], { ...alone, start: 2 }, async () => {
      if (!await check('the files and their choices survive a restart with no drafts left', async () => {
        const files = new Map(app.keptFiles().map(file => [file.id, file.text]));
        for (const { id, kind, text } of kept.values()) {
          if (!files.has(id)) throw new Error(`the ${kind} file ${id} is missing after restart`);
          if (files.get(id) !== text) throw new Error(`the ${kind} file ${id} changed after restart`);
        }
        if (files.size !== kept.size) throw new Error(`there are ${files.size} files after restart, expected ${kept.size}`);
        const drafts = noDrafts();
        if (drafts) throw new Error(drafts);
        await wearsHat(hat);
        await wearsColor(color);
        await usesBlock(player, block);
        await showsDrawing(drawing);
        return `${kept.size} files, including the player skin`;
      })) return;
      await check('a hat left in the editor is kept as exactly one draft', async () => {
        await openSettings();
        await bitHats();
        await newHat();
        // The first Back from a new hat returns to the starter choices.
        await press('back', 'back');
        await until('the unfinished hat was saved', () => app.drafts().length === 1 ? null : `there are ${app.drafts().length} drafts, expected one`, 10000);
        const [file] = app.drafts(), draft = readDraft(file.text), id = draft.source?.id;
        if (draft.kind !== 'hat' || draft.locked || draft.source?.start !== 'cap' || draft.source.over !== bit || !draft.source.hat.rows.length || kept.has(id)) {
          throw new Error('the draft is not a new cap for Bit');
        }
        const wrong = notColored(draft.source.hat);
        if (wrong) throw new Error(wrong);
        half = { ...file, hat: id };
        return id;
      });
    });

    if (half) await run('own', [bit, player, drawing.id], { ...alone, start: 3 }, async () => {
      if (!await check('the half-done hat survives a restart and Continue opens its editor', async () => {
        const drafts = app.drafts();
        if (drafts.length !== 1 || drafts[0].id !== half.id || drafts[0].text !== half.text) {
          throw new Error(`the half-done hat draft is missing or changed after restart (${drafts.length} drafts)`);
        }
        await openSettings();
        await bitHats();
        await press(`hats:continue:${half.hat}`);
        await seesPage('Continue opens the hat editor', page => page.editor);
        await press('back');
        await seesPage('Back leaves the resumed hat editor', page => !page.editor);
      })) return;
      await check('discarding the draft and deleting the creations leaves the folder empty', async () => {
        await press(`hats:discard:${half.hat}`, `hats:delete:${hat}`, 'kind:skin', `colors:delete:${color}`);
        await press(`roster:${player}`, 'kind:blocks', `blocks:delete:${block}`);
        for (const id of [drawing.id, player]) await press(`roster:${id}`, 'kind:made', 'made:delete');
        await until('the creations are gone', () => {
          if (!where()) return 'the overlay has not reported its cast since Delete';
          const files = app.keptFiles(), drafts = app.drafts(), left = [player, drawing.id].filter(id => here(id));
          return files.length || drafts.length || left.length ? `${files.length} files, ${drafts.length} drafts, ${left.length} new companions on screen` : null;
        }, 10000);
      });
      return onScreen();
    });
  }

  // ---------- ordinary windows, and the app's own ----------
  const both = { settings: STILL, env: { COMPANIONS_DEBUG_COMPANIONS: PLAYERS.join(), COMPANIONS_DEBUG_APPS: '0' } };
  await run('windows', PLAYERS, both, async () => {
    let w;
    if (!await check("the app sees an ordinary window's top edge", async () => { w = await openMiddle(); return `${w.key} at y ${w.frame.y}`; })) return;
    const stood = await check('a companion gets onto the top of an ordinary window', () => go(ONE, w.key));
    await check('when the window moves, the companion goes with it', async () => {
      if (!stood) throw new NotTested('nobody got onto the window');
      const was = here(ONE), old = w.frame;
      mark = app.log.read();
      await windows.place(w, { ...old, x: old.x + 80, y: old.y - 40 });
      await until('the window moved', () => leftBehind(w, old, was), 5000);
    });
    if (system === 'Windows') {
      await check('an ordinary drag by the title bar takes whoever stands on it along, and throws nobody off', async () => {
        if (!stood) throw new NotTested('nobody got onto the window');
        if (notOn(here(ONE), w.key)) await go(ONE, w.key);
        const was = here(ONE), old = w.frame, along = () => leftBehind(w, old, was), samples = [];
        const drag = async (how, looks) => {
          const from = await swing(w, how, looks), off = offIt(from, w.key);
          if (off) throw new Error(`${ONE} went off it, to ${off.on ?? 'the air'}`);
          await until(`${ONE} is where the window was let go`, along, 3000);
        };
        await drag(FOLLOWED, { samples, was });
        await drag(DRAGGED, { there: () => until(`${ONE} goes along while the window is in the hand`, along, 3000) });
        const { moving, together } = dragMotion(samples, FOLLOWED.far);
        if (!moving) throw new NotTested('no fresh companion positions while Windows was moving the window');
        if (!together) throw new Error(`${ONE} did not go along in any of ${moving} samples while the window was moving`);
        return `${together} of ${moving} samples went along while the window was moving`;
      });
      await check('a window that is jerked to and fro by its title bar throws off whoever stands on it', async () => {
        if (!stood) throw new NotTested('nobody got onto the window');
        if (notOn(here(ONE), w.key)) await go(ONE, w.key);
        const from = await swing(w, JERKED);
        // (Whoever only loses the place under the feet falls, and nobody was thrown.)
        await until(`${ONE} was thrown off`, () => (linesOf(from).some(c => c.thrown) ? null : offIt(from, w.key) ? 'it went off it and was not thrown' : 'it stands on it all the same'), 3000);
        await until(`${ONE} lands`, () => notResting(here(ONE), where()), 15000);
        return `it landed on ${here(ONE).on}`;
      });
      await leavePointer();
    }
    // (Asked again when it chose another place there is: it picks among them by chance.)
    await check("from the floor, a companion finds the test's window by itself", async () => {
      const chosen = [];
      for (let times = 1; times <= 6; times++) {
        for (const id of PLAYERS) await home(id);
        await show(TWO, 'far');
        if (!notOn(here(TWO), w.key)) return times > 1 ? `the ${times}th time` : '';
        chosen.push(here(TWO)?.on ?? 'nothing');
      }
      throw new Error(`${TWO} was asked ${chosen.length} times to go somewhere, and went to ${chosen.join(', ')}`);
    });
    await check('when the window closes, whoever stood on it falls and lands on the screen', async () => {
      if (!stood) throw new NotTested('nobody got onto the window');
      if (notOn(here(ONE), w.key)) await go(ONE, w.key);
      const on = PLAYERS.filter(id => here(id)?.owner === w.key);
      mark = app.log.read();
      await windows.close(w);
      await until('the window closes', () => (inWorld(w.key) ? "it is still in the app's world" : null), 5000);
      await fall(on, w.key);
      return on.join(', ');
    });
    await windows.closeAll();

    let own = null;
    await check('the settings window opens', () => openSettings(window => { own = window; }));
    const onSettings = await check('a companion can stand on the settings window', async () => {
      if (!own) throw new NotTested('it did not open');
      await until('the settings window is open', () => (inWorld(own) ? null : `it (${own}) is not in the companions' world, so nobody can stand on it`), 5000);
      const { bounds, unit } = page(), room = inWorld(own).t - (work.y - bounds.top) / unit;
      if (room < ROOM) throw new NotTested(`this screen is too small: there are only ${u(room)} px above the window`);
      await go(ONE, own);
    });
    await check('Show me in the settings window makes a companion travel', async () => {
      if (!own) throw new NotTested('it did not open');
      const { id, key } = WAYS.findLast(way => way.id === TWO && !RISES.has(way.key)) ?? WAYS.at(-1);
      const from = app.log.read(), r = await show(id, key, { fromSettings: true }), problem = notShown(r);
      if (problem) throw new Error(`${key} (${id}): ${problem}`);
      // The window's own page asked for it, and got the answer its row shows.
      const told = () => app.log.find(e => e.kind === 'settings_shown' && e.id === id && e.key === key, from)?.entry;
      await until(`${key} (${id}) from the settings window`, () => (!told() ? "the window's page never got an answer" : told().played ? null : 'the page was told that it did not play'), 5000);
      return `${key} (${id}): ${r.far} px far`;
    });
    await check('when the settings window closes, whoever stood on it falls and lands on the screen', async () => {
      if (!own) throw new NotTested('it did not open');
      if (onSettings && notOn(here(ONE), own)) await go(ONE, own);
      const on = PLAYERS.filter(id => here(id)?.owner === own);
      await ask('the settings window closes', { do: 'closeSettings' }, at => app.log.find(e => e.kind === 'panel' && e.closed, at), 10000);
      await until('the settings window closed', () => (inWorld(own) ? "it is still in the app's world" : null), 5000);
      if (!onSettings || !on.length) throw new NotTested('it closes, but nobody stood on it');
      await fall(on, own);
      return on.join(', ');
    });
    // On macOS each window's page has a process of its own, which goes on for as long as anything in the app holds the page. On Windows
    // the system doesn't say whose page is in which, and the browser's own process is there for all of them: there it must not add up.
    if (system === 'Windows') await check('a settings window that is opened and closed again and again takes no more memory each time', async () => {
      if (isOpen()) throw new NotTested('the one before is still open');
      const used = () => app.processes({ closely: true }).reduce((sum, p) => sum + (p.memory ?? 0), 0) / 1e6, at = used(), left = [];
      let its = 0;
      async function openAndClose() {
        await openSettings();
        await sleep(3000);                   // (its page has drawn everything)
        its ||= used() - at;
        await closeSettings();
        await sleep(3000);
        left.push(u(used() - at));
      }
      // The least there is within so many ms, or until it is little enough.
      async function least(ms, enough = -Infinity) {
        let is = left.at(-1);
        for (const from = now(); is > enough && now() - from < ms;) { await sleep(5000); is = Math.min(is, u(used() - at)); }
        return is;
      }
      // The first closing establishes what stays. Compare the next five with that settled baseline.
      await openAndClose();
      if (its < 5) throw new NotTested(`the open window can't be told by the app's memory (${u(its)} MB more)`);
      const once = await least(SETTLES);
      for (let times = 0; times < AGAIN; times++) await openAndClose();
      const from = now(), most = once + AGAIN * LEAVES, more = await least(GIVEN_BACK, most);
      const said = `${u(its)} MB for the open window; ${once} MB more than before after the first time, then each time it closed ${left.slice(1).join(', ')}, and ${u((now() - from) / 1000)} s later ${more}`;
      if (more > most) throw new Error(said);
      return said;
    });
    if (system === 'macOS') await check('when the settings window is closed, the process of its page ends, and gives its memory back', async () => {
      if (isOpen()) throw new NotTested('the one before is still open');
      const pages = options => app.processes(options).filter(p => p.kind === 'page'), mb = list => `${u(list.reduce((sum, p) => sum + (p.memory ?? 0), 0) / 1e6)} MB`;
      const others = pages().map(p => p.key), its = list => list.filter(p => !others.includes(p.key));
      await openSettings();
      await sleep(3000);                     // (its page has drawn everything)
      const had = its(pages({ closely: true }));
      await closeSettings();
      if (!had.length) throw new NotTested('the system names no process of its own for its page');
      const from = now(), took = () => `${u((now() - from) / 1000)} s after it closed`;
      while (its(pages()).length) {
        if (now() - from > PAGE_ENDS) throw new Error(`the process of its page is still there ${took()}, with ${mb(its(pages({ closely: true })))}`);
        await sleep(1000);
      }
      return `${mb(had)}, gone ${took()}`;
    });
    // Pages that share a process share its one thread: while one of them works the others draw nothing. So somebody is sent off while the
    // settings window's page has work, and has to be on the way before that is done.
    await check("while the settings window's page is busy, the companions go on", async () => {
      if (isOpen()) throw new NotTested('the one before is still open');
      await openSettings();
      await byHand({ do: 'press', on: 'add' });
      const at = app.log.read(), was = app.log.last('where', e => e.overlay === label()), typed = await byHand({ do: 'type', into: 'find', text: 'b', busy: BUSY });
      app.command({ do: 'go', id: ONE, to: 'floor' });
      await sleep(BUSY + 2000);
      await closeSettings();
      const from = typed.t + 50, to = from + BUSY, lines = app.log.since(at).filter(e => e.kind === 'where' && e.overlay === label() && e.t > from && e.t < to);
      const times = [from, ...lines.map(e => e.t), to], longest = Math.max(...times.slice(1).map((t, i) => t - times[i]));
      if (longest > BUSY / 2) throw new Error(`for ${u(longest)} of the ${BUSY} ms in which its page was busy the overlay said nothing`);
      if (!app.log.find(e => e.kind === 'go' && e.id === ONE, at)?.entry.found) throw new NotTested(`${ONE} finds no other place on the floor`);
      if (new Set([was, ...lines].map(e => JSON.stringify(companionIn(e, ONE)))).size < 2) throw new Error(`${ONE} was sent off and did not move in the ${BUSY} ms in which its page was busy`);
      return `never more than ${u(longest)} ms without a line about them`;
    });
  });

  // ---------- text kept free ----------
  // With "Keep text free" nobody stays over a window. (What the test's own windows hold the app can't know, so all of each counts as text.
  // On the upper edge of one they may stand: their body is over the desktop there.)
  await run('free', PLAYERS, { ...both, settings: { ...STILL, 'desktop.places.keepFree': 'true' } }, async () => {
    const WITHIN = 20000, WATCHED = 5000, DEEP = 3;      // (px: so far a body may be over the window, for rounding and for feet on its edge)
    let w = null;
    const isOver = ({ body: a }, b = inWorld(w.key)) => Boolean(a && b) && Math.min(a.r, b.r) - Math.max(a.l, b.l) > DEEP && Math.min(a.b, b.b) - Math.max(a.t, b.t) > DEEP;
    const boxOf = ({ l, t, r, b }) => [l, t, r, b].map(u).join();
    const covers = id => { const c = here(id), problem = notResting(c, where()); return problem ?? (isOver(c) ? `on ${c.on} its body (${boxOf(c.body)}) is over the window (${boxOf(inWorld(w.key))})` : null); };
    const opens = async frame => {
      w = behind = await windows.open(frame);
      await until("the app's world has the test's window", () => (inWorld(w.key) ? null : `${w.key} is not in it`), 5000);
      mark = app.log.read();
    };
    // They find a place that covers nothing, and keep it.
    async function findPlaces(ids = PLAYERS) {
      for (const id of ids) await until(`${id} covers nothing of the window`, () => (here(id) ? covers(id) : 'the log says nothing new'), WITHIN);
      for (const end = now() + WATCHED; now() < end; await sleep(250)) for (const id of ids) { app.log.read(); const c = here(id); if (settled(c) && isOver(c)) throw new Error(`${id} had left, and is over the window again: ${covers(id)}`); }
      return ids.map(id => `${id} on ${here(id).on} at ${u(here(id).x)}`).join(', ');
    }

    try {
      const left = await check('when a window opens behind somebody at rest, everyone goes where they cover nothing of it', async () => {
        for (const id of PLAYERS) await home(id);
        const { bounds, unit } = page(), width = u(work.width / 3), top = u(work.y + work.height * 0.4), middle = bounds.left + here(ONE).x * unit;
        const frame = { x: u(Math.min(Math.max(middle - width / 2, work.x), work.x + work.width - width)), y: top, width, height: work.y + work.height - top };
        if (!isOver(here(ONE), toPage(frame, page()))) throw new NotTested(`${ONE} at ${boxOf(here(ONE).body)} would cover nothing of a window at ${say(frame)}`);
        await opens(frame);
        return findPlaces();
      });
      await check('sent somewhere else, nobody comes to rest over it', async () => {
        if (!left) throw new NotTested('they did not leave it in the first place');
        const at = [];
        for (let times = 0; times < 3; times++) { await show(TWO, 'far'); await until(`${TWO} covers nothing of the window`, () => covers(TWO), WITHIN); at.push(here(TWO).on); }
        return `it went to ${at.join(', ')}`;
      });
      await check('put down over it by hand, one goes to a place beside it by itself', async () => {
        if (!left) throw new NotTested('they did not leave it in the first place');
        before ??= await windows.pointer();
        await home(ONE);
        const { bounds, unit } = page(), { body } = here(ONE), from = onDesktop({ x: (body.l + body.r) / 2, y: (body.t + body.b) / 2 }), { frame } = w, to = { x: u(frame.x + frame.width / 2), y: u(frame.y + frame.height / 2) };
        const who = await press(from, { above: true });
        let problem = null;
        try {
          await point(to, from);
          await until('it goes with the pointer', () => { const c = here(ONE); return !c?.held ? 'nobody holds it' : Math.abs(bounds.left + c.x * unit - to.x) > 30 ? `it is at x ${c.x}` : null; }, 5000);
        } catch (e) { if (e instanceof NotTested) throw e; problem = e.message; } finally { await button(false); }
        const got = await who({ dragged: true });
        if (problem || got.ids[0] !== ONE) throw new Error(`${problem ? `${problem}. ` : ''}The press ${got.text}`);
        return findPlaces([ONE]);
      });
      await leavePointer();

      const away = await check('with a window over the whole screen there is no place: they go out of sight, stay there and are not gone', async () => {
        // (Nobody on the first window: that would lie behind this one, with whoever stands on it. The floor is in front of all of them.)
        await windows.closeAll();
        for (const id of PLAYERS) { await until(`${id} rests`, () => notResting(here(id), where()), 15000); await home(id); }
        await opens({ x: work.x, y: work.y, width: work.width, height: work.height });
        const seen = id => { const c = here(id); return !c ? 'the log says nothing of it' : c.shown ? covers(id) ?? `it stands on ${c.on}` : null; };
        for (const id of PLAYERS) await until(`${id} is out of sight`, () => seen(id), WITHIN);
        for (const end = now() + WATCHED; now() < end; await sleep(250)) for (const id of PLAYERS) { app.log.read(); if (seen(id)) throw new Error(`${id} was out of sight and came again: ${seen(id)}`); }
      });
      await check('when the window closes they are back by themselves', async () => {
        if (!away) throw new NotTested('they did not go out of sight');
        mark = app.log.read();
        await windows.closeAll();
        for (const id of PLAYERS) await until(`${id} is back`, () => (where() ? notResting(here(id), where()) : 'the log says nothing new'), WITHIN);
      });
    } finally { await leavePointer(); }
  });

  // ---------- what the app is to macOS ----------
  // A menu bar app, and while its settings window is open one like any other: in the Dock and in Cmd+Tab, with its menu in
  // the menu bar. Its companions are to notice nothing of that: every look at the screen has to find their window there.
  if (system === 'macOS') await run('dock', ['bit'], { ...alone, settings: { ...QUIET, 'companion.bit': JSON.stringify({ activity: 'still' }) } }, async () => {
    const OVERLAYS = 21;                     // (the level of the companions' windows: LEVEL in src-tauri/src/overlay/macos.rs)
    let own = null, over = null;             // the settings window (its key), and one of the test's, another app's
    const idOf = key => parseInt(key.slice(4), 16);
    // What is wrong with the companions' own window (the app says which it is: it can have others at that level). Set aside, it
    // would be there, but smaller or in another place.
    function away(order) {
      const { number, window: at } = overlay().native, w = order.find(o => o.id === number && o.layer === OVERLAYS);
      if (!w) return 'the companions are not on the screen any more';
      const { x, y, width, height } = w.frame, off = [x - at.left, y - at.top, x + width - at.right, y + height - at.bottom].some(d => Math.abs(d) > 2);
      return off ? `the companions' window is ${u(width)} x ${u(height)} at ${u(x)}, ${u(y)}, not where the app put it` : null;
    }
    async function look() {
      const it = await windows.app(app.pid), { front, name, order } = await windows.who();
      const place = key => order.findIndex(w => key && w.id === idOf(key));
      return { ...it, front, name, away: away(order), plain: order.filter(w => w.pid === app.pid && w.layer === 0).length, own: place(own), over: place(over?.key) };
    }
    // Looks until `problem` finds nothing any more, and for `on` ms after that, in which it may not come back. `never`: what no
    // look may see, before that or after.
    async function sees(what, problem, { ms = 10000, on = 0, never = () => null } = {}) {
      let from = null;
      for (const begun = now(); ; await sleep(50)) {
        const seen = await look(), wrong = seen.away ?? never(seen), p = wrong ?? problem(seen);
        if (wrong || (p && (from !== null || now() - begun > ms))) throw new Error(`${what}: ${p}`);
        if (!p) from ??= now();
        if (from !== null && now() - from >= on) return seen;
      }
    }
    const inTheDock = s => (s.kind === 'regular' ? null : `macOS has it as ${s.kind}, not as a regular app`);
    const inTheMenuBar = s => (s.kind === 'accessory' ? null : `macOS has it as ${s.kind}, not as a menu bar app`);
    const itsWindow = s => (s.own < 0 ? 'its settings window is not on the screen' : s.over >= 0 && s.over < s.own ? "the test's window is in front of its settings window" : null);
    const inFront = s => inTheDock(s) ?? itsWindow(s);
    // Whoever asked for the window can use it: what is typed goes there, and the menu bar is the app's. (macOS takes a moment for that.)
    const active = s => inFront(s) ?? (!s.active ? 'it is not the active app' : s.menuBar ? null : "it is the active app, but the menu bar is another one's");
    const opens = async () => { if (!isOpen()) own = await openSettings(); };
    async function icon(what) {
      const { icons, why } = await windows.dock(app.pid, what);
      if (why) throw new NotTested(why);
      return icons;
    }
    const oneIcon = async () => { const icons = await icon('look'); if (icons !== 1) throw new Error(`it has ${icons} icons in the Dock`); };

    await check('without its settings window it is a menu bar app', async () => { await sees('it runs', s => inTheMenuBar(s) ?? (s.active ? 'it is the active app' : null), { on: 1000 }); });
    if (!await check('its settings window opens, and it is an app like any other, in front, with the keyboard and its menu bar', async () => {
      over = await windows.open(MIDDLE);
      await opens();
      await sees('it is opened', active, { on: 500 });
    })) return ['bit'];
    await check('minimized it stays in the Dock, and a click on its icon there brings it to the front, with its menu bar', async () => {
      await opens();
      await oneIcon();
      app.command({ do: 'minimizeSettings' });
      await sees('it is minimized', s => (s.own < 0 ? null : 'its window is still on the screen'), { on: 1500, never: inTheDock });
      await icon('click');
      await sees('its icon is clicked', active, { never: inTheDock });
    });
    await check('hidden like any app, its settings window goes and the companions stay, until it is opened from the tray', async () => {
      await opens();
      await windows.hide(app.pid);
      await sees('it is hidden', s => (s.hidden && s.own < 0 ? null : 'its window is still on the screen'), { on: 1500, never: inTheDock });
      app.command({ do: 'openSettings' });
      await sees('it is opened from the tray', s => (s.hidden ? 'it is still hidden' : active(s)), { never: inTheDock });
    });
    await check('when it closes, the keyboard goes back first, and then it is a menu bar app again', async () => {
      await opens();
      // Hiding the app can have put Finder in front. Use our window last before asking for Settings.
      await windows.restore(over);
      for (const end = now() + 5000; (await windows.who()).front !== windows.pid || !await windows.hasKeyboard(over); await sleep(50)) {
        if (now() >= end) throw new Error("the test's window never got the keyboard before opening Settings");
      }
      app.command({ do: 'openSettings' });
      for (const end = now() + 5000; (await look()).hidden && now() < end;) await sleep(50);
      await sees('it is in use', active);
      app.command({ do: 'closeSettings' });
      await sees('its settings window closes', s => (s.own >= 0 ? 'its window is still on the screen' : inTheMenuBar(s) ?? (s.front === windows.pid ? null : `the test's window is not the one in use, but ${s.name || `the program ${s.front}`}`)),
        { on: 1000, never: s => (s.kind === 'accessory' && s.front === app.pid ? 'it left the Dock with the keyboard' : null) });
      if (!await windows.hasKeyboard(over)) throw new Error("the test's window did not get the keyboard back");
      await until('its settings window is gone altogether', () => (isOpen() ? 'the log does not say so' : null), 10000);
    });
    await check('opened again as from the Finder it comes with its menu bar', async () => {
      if (isOpen()) throw new NotTested('its settings window is still open');
      const from = app.log.read();
      await windows.reopen(app.pid);
      await until('its settings window opens', () => { own = app.log.find(e => e.kind === 'panel' && e.window, from)?.entry.window ?? null; return own ? null : 'it has not'; }, 20000);
      await sees('it is opened again', active, { on: 500 });
    });
    await check('closed and opened again at once there is one window, in front, and one icon', async () => {
      await opens();
      const from = app.log.read();
      app.command({ do: 'closeSettings' });
      await sees('it closes', s => (s.own < 0 ? null : 'its window is still on the screen'));
      app.command({ do: 'openSettings' });
      await until('it opens again', () => { own = app.log.find(e => e.kind === 'panel' && e.window, from)?.entry.window ?? null; return own ? null : 'it has not'; }, 20000);
      await sees('it is opened again', s => active(s) ?? (s.plain === 1 ? null : `${s.plain} windows of it are on the screen`), { on: 3000 });
      await oneIcon();
    });

    // Another app comes to the front: the settings window has to leave the stage, as every app's. The companions stay.
    // (Some computers don't let Stage Manager be switched on. Whether it is at work the test's own window tells, which is an
    // ordinary app's.)
    const staged = async () => {
      if (!lent) return 'it is a setting of the whole computer';
      const why = await windows.stageManager(true);
      if (why) return why;
      await opens();
      app.command({ do: 'openSettings' });
      await until("the test's window leaves the stage", () => (inWorld(over.key) ? 'it is still there' : null), 10000);
      // (It may have been in front already: then the app still has to do what it was told, or it would come forward in the middle of the check.)
      await sees('it is on the stage', inFront, { on: 1000 });
      return null;
    };
    const why = await staged().catch(e => e.message);
    if (why) note(`dock: nothing is known of Stage Manager: ${why}`);
    else await check('with Stage Manager another app takes its settings window off the stage, and the companions stay', async () => {
      await windows.closeAll();
      over = await windows.open(MIDDLE);
      await until('its settings window leaves the stage', () => (inWorld(own) ? 'it is still there' : null), 10000);
      await sees('another app is in front', inTheDock, { on: 2000 });
      app.command({ do: 'openSettings' });
      await until('it comes back from the tray', () => (inWorld(own) ? null : 'it is not on the stage'), 10000);
      await sees('it is opened from the tray', active, { on: 1000 });
    });
    if (lent) await windows.stageManager(false);

    await check("Quit in the Dock's menu ends the app as the tray's does, and a name that is still being typed is saved", async () => {
      await opens();
      const id = await dropSkin(skin), name = () => app.made().find(c => c.id === id)?.name;
      // (The field isn't left, so its page has sent nothing yet.)
      await itsCard();
      await byHand({ do: 'type', into: 'made:name', text: renamed.name });
      if (name() !== skin.name) throw new Error(`before Quit it was called ${name()} already, not ${skin.name}`);
      const from = app.log.read();
      await icon('quit');
      for (const end = now() + 15000; !app.exit && now() < end;) await sleep(50);
      app.log.read();
      if (!app.exit) throw new Error('it still ran 15 s after that');
      askedToQuit = true;
      if (app.exit.code !== 0) throw new Error(`it ended with ${app.exit.why}`);
      if (!app.log.find(e => e.kind === 'dock' && e.quit, from)) throw new Error('it ended without asking its settings window');
      if (name() !== renamed.name) throw new Error(`the typed name is lost: it is still called ${name()}, not ${renamed.name}`);
    });
    return ['bit'];
  });

  // ---------- Windows' taskbar, and a screen shown larger ----------
  // How close a companion stands to a window and to the taskbar, by a picture of the screen and for each scale it can have, and the taskbar that
  // hides itself. Both are settings of the whole computer, so other scales and hiding it are tried only on one that is lent out.
  if (system === 'Windows') await run('taskbar', [ONE], { ...both, env: { ...both.env, COMPANIONS_DEBUG_COMPANIONS: ONE } }, async () => {
    const percent = scale => `${u(scale * 100)} %`;
    // How many rows are between ONE's feet and the edge of `what` at y `edge`. (It may just be hopping, so up to three pictures.)
    async function under(what, edge, as) {
      for (let times = 1; ; times++) {
        app.log.read();
        const { bounds, unit } = page(), { l, t, r, b } = here(ONE).body;
        const { rows, why } = underFeet({ id: ONE, edge, as, body: { l: bounds.left + l * unit, t: bounds.top + t * unit, r: bounds.left + r * unit, b: bounds.top + b * unit } });
        const close = rows <= 1 && rows >= -2;
        if (times === 3 && why) throw new NotTested(`${what}: ${why}`);
        if (close || times === 3) return { close, text: `${rows} px above ${what}` };
        await sleep(1500);
      }
    }
    const bottom = async () => { const { work } = await windows.screen(); return work.y + work.height; };
    await check('at every scale of the screen it stands on a window and on the taskbar with no more than a pixel below its feet', async () => {
      const said = [], missing = [], measured = new Set();
      let first = null, off = false;
      for (const steps of lent ? SCALES : [0]) {
        const why = steps ? await windows.scale(steps) : null;
        if (why) { missing.push(`${percent(first + steps / 4)}: ${why}`); continue; }
        if (steps) await sleep(3000);
        const w = await windows.open(MIDDLE);
        try {
          const is = (await windows.frame(w)).dpi / 96, wanted = (first ??= is) + steps / 4;
          if (is !== wanted) missing.push(`${percent(wanted)}: asked for it, the screen is at ${percent(is)}`);
          if (measured.has(is)) continue;
          measured.add(is);
          await until(`the app draws for ${percent(is)}`, () => (overlay()?.scale === is ? null : `its overlay is for ${percent(overlay()?.scale ?? 0)}`), 15000);
          await until("the app's world has the test's window", () => seesNot(w), 10000);
          await go(ONE, w.key);
          const found = [await under('the window', w.frame.y, `${u(is * 100)}-window`)];
          await go(ONE, 'floor');
          found.push(await under('the taskbar', await bottom(), `${u(is * 100)}-taskbar`));
          said.push(`${percent(is)}: ${found.map(f => f.text).join(', ')}`);
          off ||= !found.every(f => f.close);
        } finally { await windows.close(w); }
      }
      if (off) throw new Error(said.join('; '));
      if (Math.max(...measured) < LARGER) missing.push(`nothing was measured at ${percent(LARGER)} or more`);
      if (missing.length) throw new NotTested([...said, ...missing].join('; '));
      return said.join('; ');
    });
    if (!lent) { note('taskbar: other scales, and one that hides itself, are only tried on a computer that is lent out'); return; }
    await windows.scale(0);
    await sleep(3000);
    await check('a taskbar that hides itself takes the floor down to the bottom of the screen, and carries whoever is there while it shows', async () => {
      const mid = u(screen.width / 2), its = () => world()?.surfaces.find(s => s.id.startsWith('taskbar:') && s.kind === 'bar');
      const rests = on => () => notResting(here(ONE), where()) ?? (on(here(ONE)) ? null : `it is on ${here(ONE).on}, at y ${here(ONE).y}`), low = c => c.on === 'floor' && c.y >= screen.height - 2;
      async function revealed(ms) {
        const tops = [], end = now() + ms;
        for (;;) {
          tops.push(await windows.taskbar());
          const top = stableTaskbarTop(tops, screen.height);
          if (top !== null) return top;
          if (now() >= end) {
            if (tops.some(y => y !== null && y < screen.height - 10)) throw new NotTested(`Windows did not keep the revealed taskbar still (last top: ${tops.at(-1)})`);
            throw new NotTested(`the taskbar does not come out for the pointer: its top is at ${tops.at(-1)}`);
          }
          await sleep(100);
        }
      }
      before ??= await windows.pointer();
      await point({ x: mid, y: u(screen.height / 2) });
      await home(ONE);
      const why = await windows.hideTaskbar(true);
      if (why) throw new NotTested(why);
      try {
        await until(`${ONE} is at the bottom of the screen`, rests(low), 15000);
        const down = await under('the bottom of the screen', screen.height, 'hidden');
        await point({ x: mid, y: screen.height - 40 });
        await sleep(200);
        const hidden = await windows.taskbar();
        await windows.point({ x: mid, y: screen.height - 2, moves: true });
        await revealed(5000);
        await until('the taskbar that comes out is a place', () => (its() ? null : 'the world has none'), 10000);
        await until(`${ONE} goes up with it`, rests(c => c.on?.startsWith('taskbar:')), 10000);
        const top = await revealed(4000);
        const up = await under('the taskbar', top, 'shown');   // (where Windows has it, whatever the app takes for its place)
        if (await windows.taskbar() !== top) throw new NotTested('Windows moved the taskbar while its edge was being pictured');
        await point({ x: mid, y: u(screen.height / 2) });
        await until(`${ONE} goes down with it`, rests(low), 15000);
        const said = `${down.text}, ${up.text}; the taskbar's top is at ${hidden} while it hides and at ${top} while it shows`;
        if (!down.close || !up.close) throw new Error(said);
        return said;
      } finally { await windows.hideTaskbar(false); await leavePointer(); }
    });
  });

  // ---------- the screen's edges ----------
  await run('screen', PLAYERS, both, async () => {
    // From the log's line `from` on, everyone rests with the whole body on the screen, and it stays
    // so. `hides`: the overlay may also be hidden and paused, when nobody shows (full screen on Windows).
    const wholly = async (what, from, { ms = 15000, hides = false } = {}) => {
      mark = from;
      const paused = () => hides && where()?.paused;
      const problems = w => PLAYERS.map(id => [id, notResting(companionIn(w, id), w)]).filter(([, p]) => p).map(([id, p]) => `${id}: ${p}`).join('; ');
      const problem = () => {
        if (!where()) return 'the log says nothing new about where anyone is';
        if (paused()) return null;
        return where().paused ? 'the overlay is paused, though it should show' : problems(where()) || null;
      };
      await until(what, problem, ms);
      const start = app.log.read();
      await sleep(4000);
      app.log.read();
      const lines = app.log.since(start).filter(e => e.kind === 'where' && e.overlay === label());
      if (!paused() && lines.length < 2) throw new Error(`${what}: the log stopped saying where anyone is`);
      for (const line of lines) for (const id of PLAYERS) {
        const c = companionIn(line, id), off = !(hides && line.paused) && (!c || settled(c)) && notOnScreen(c, line);
        if (off) throw new Error(`${what}: ${id}: ${off}`);
      }
      await until(`${what}, and stays so`, problem, 5000);
      return where().paused ? 'the overlay is hidden and paused' : PLAYERS.map(id => `${id} on ${here(id).on}`).join(', ');
    };
    // The world has the window (its top edge may rightly be left out: nobody fits on it).
    const there = w => until("the app's world has the window", () => (inWorld(w.key) ? null : `${w.key} is not in it`), 5000);
    // (These say themselves what is off the screen. The picture is of the screen with the window.)
    const checkEdges = (name, fn) => check(name, async () => {
      const from = app.log.last('where').t;
      try { return await fn(); } catch (e) { if (!(e instanceof NotTested)) picture(part, name); throw e; } finally {
        mark = app.log.read();
        await windows.closeAll();
        await sleep(3000);
        app.log.read();
        testsScreenEdges.push([from, app.log.last('where').t]);
      }
    });
    await checkEdges('nobody stands on a window with its top too close to the top of the screen', async () => {
      // Less room above it than a companion is tall (Bit is 39 at the size it starts with).
      const w = await windows.open({ ...MIDDLE, y: Math.max(30, work.y) });
      await there(w);
      const what = `${ONE} was sent to a window with its top at y ${w.frame.y}`;
      const { at } = await ask(what, { do: 'go', id: ONE, to: w.key }, from => app.log.find(e => e.kind === 'go' && e.to === w.key, from), 5000);
      await sleep(500);
      return `top at y ${w.frame.y}: ${await wholly(what, at + 1)}`;
    });
    await checkEdges('with a window over the whole screen, every body stays wholly on the screen', async () => {
      // Below a menu bar as tall as on a Mac with a camera notch (33 points).
      const w = await windows.open({ x: 0, y: 33, width: screen.width, height: screen.height - 33 });
      await there(w);
      const from = app.log.read();
      for (const id of PLAYERS) app.command({ do: 'showMe', id, key: 'far' });
      for (const id of PLAYERS) await until(`${id} was asked to go somewhere`, () => (showMeResult(app.log.since(from), id, 'far').answered ? null : 'the app did not answer'), 60000);
      return `top at y ${w.frame.y}: ${await wholly(`everyone went somewhere, with a window from y ${w.frame.y} down`, app.log.read(), { ms: 20000 })}`;
    });
    await checkEdges('when the window someone stands on goes full screen, every body stays wholly on the screen', async () => {
      const w = await openMiddle();
      await go(ONE, w.key);
      const from = app.log.read(), answer = await windows.fullScreen(w);
      if (!answer.full) throw new NotTested(`the test's window did not go full screen: ${answer.why ?? 'the system refused'}`);
      const seen = () => app.log.find(e => e.kind === 'fullscreen' && e.overlay === label() && e.on, from);
      await until('a window went full screen', () => (seen() ? null : 'the app has not noticed'), 10000);
      const how = await wholly('a window went full screen', seen().at + 1, { hides: system === 'Windows' });
      await windows.fullScreen(w).catch(e => note(`the test's window did not leave full screen: ${e.message}`));
      return `${JSON.stringify(answer.frame)}: ${how}`;
    });
  });

  // ---------- Show me for every way to travel they have ----------
  await run('travel', PLAYERS, both, async () => {
    // (Everyone on the floor first, so nobody is in the other's way up on the window.) `room`: there is
    // certainly room for every way, so the app has no reason to decline.
    const every = async (name, { room }) => {
      for (const { id, key } of WAYS) await check(`Show me ${key} (${id}), ${name}`, async () => {
        for (const who of PLAYERS) await home(who);
        const r = await show(id, key);
        if (!room && declined(r)) throw new NotTested('the app says there is no room for it on this screen');
        const problem = notShown(r, { rise: RISES.has(key) ? 15 : 0 });
        if (problem) throw new Error(problem);
        return `${r.far} px far, ${r.rise} px up`;
      });
    };
    // (Windows that are open already would be somewhere to go: the note says so.)
    const others = (world()?.surfaces ?? []).filter(s => s.kind === 'edge' && s.ownerId?.startsWith('win:')).map(s => s.id);
    if (others.length) note(`there are edges of other windows on this screen, so "nothing but the floor" isn't quite so: ${others.join(', ')}`);
    await every('nothing but the floor to stand on', { room: false });
    if (!await check('a window opens', async () => { await openMiddle(); })) return;
    await every('with a window', { room: true });
  });

  // ---------- where clicks go ----------
  // The overlay is a window over the whole screen, and takes clicks only where something of a companion can be seen
  // (Clicks in runtime/README.md). Here the real pointer clicks, with one window of the test's behind two companions
  // somebody made. (The one that is picked up comes last.)
  const { corners: CORNERS, ribbons: RIBBONS } = clicked, MADE = [CORNERS, RIBBONS].map(c => c.id);
  await run('clicks', MADE, { made: [CORNERS, RIBBONS], settings: { ...QUIET, ...Object.fromEntries(MADE.map(id => [`companion.${id}`, JSON.stringify({ activity: 'still' })])) },
    env: { COMPANIONS_DEBUG_COMPANIONS: MADE.join(), COMPANIONS_DEBUG_APPS: '0' } }, async () => {
    const RESTED = 13000;   // ms: a spot that took clicks goes on taking them for 12 seconds
    // Whether one alone got all of a click, down and up: that companion, or the window behind (null).
    const went = (got, id) => got.who.length === 1 && (id ? got.clicked[0] === id : got.window.down === 1 && got.window.up === 1);
    // Clicks at places on Corners, one after the other, and all of them have to go to `id`, as in went(). What can't be
    // tested at one of them is told only when nothing is wrong at the others.
    async function clicksAt(places, id) {
      const right = [], wrong = [], open = [];
      for (const place of places) {
        // (It hops when it was clicked.)
        await until('it rests', () => notResting(here(CORNERS.id), where()) || (here(CORNERS.id).idle ? null : 'it still hops'), 10000);
        try {
          const got = await click(placeOn(CORNERS, place));
          (went(got, id) ? right : wrong).push(got.text);
        } catch (e) { if (!(e instanceof NotTested)) throw e; open.push(e.message); }
      }
      if (wrong.length) throw new Error(wrong.join('; '));
      if (open.length) throw new NotTested([...new Set(open)].join('; '));
      return `${right[0]}, and so at ${right.length - 1} more places`;
    }

    try {
      if (!await check('two companions somebody made rest in front of an ordinary window', async () => {
        for (const id of MADE) await home(id);
        // (Next to each there is room for the pointer, with nothing of the other one there. Whoever has none goes elsewhere.)
        const beside = id => { const { x, size } = here(id); return x > 35 * size && x < where().width - 35 * size; };
        const needs = () => (!beside(CORNERS.id) ? CORNERS.id : !beside(RIBBONS.id) || Math.abs(here(RIBBONS.id).x - here(CORNERS.id).x) <= 60 * here(RIBBONS.id).size ? RIBBONS.id : null);
        for (let times = 1; needs(); times++) {
          if (times > 10) throw new NotTested('there is no room for both next to each other');
          await go(needs(), 'floor');
        }
        await openBehind(MADE);
        const lines = () => app.log.entries.filter(e => e.kind === 'where' && e.overlay === label());
        for (const id of MADE) await until(`${id} stays where it is`, () => {
          const ms = restedFor(lines(), id);
          return ms >= RESTED ? null : `it has rested for ${(ms / 1000).toFixed(1)} s only`;
        }, 40000);
        return MADE.map(id => `${id} at ${here(id).x},${here(id).y}`).join(', ');
      })) return;

      const edge = placeOn(RIBBONS, RIBBONS.edge);
      await check('under a still pointer at the edge of something that swings, the window does not go back and forth between taking clicks and letting them through', async () => {
        const beside = placeOn(RIBBONS, RIBBONS.beside);
        await point(beside);
        await sleep(500);
        const from = app.log.read(), start = now();
        await point(edge, beside);
        await sleep(20000);
        await isAt(edge);
        app.log.read();
        const switches = app.log.since(from).filter(e => e.kind === 'accept' && e.overlay === label()), there = `at ${say(edge)}, where ${thereNow(edge).text}`;
        if (switches.length > 1) throw new Error(`${there}, it changed ${switches.length} times in ${u((now() - start) / 1000)} s, after ${switches.slice(0, 6).map(e => ((e.t - switches[0].t) / 1000).toFixed(1)).join(', ')} s`);
        if (!switches.length) throw new NotTested(`${there}, it took no clicks all the time, so there was no edge`);
        if (!switches[0].accepting) throw new Error(`${there}, it stopped taking clicks when the pointer came: it took them beside that, where nothing is`);
        return `${there}, it takes clicks since the pointer came`;
      });
      await check('a click there goes to whoever is there by the log, down and up, and to nobody else', async () => {
        const got = await click(edge);
        if (!went(got, got.there.includes(RIBBONS.id) ? RIBBONS.id : null)) throw new Error(got.text);
        return got.text;
      });

      await check('a click in any gap of a drawing, or beside it, goes to the window behind it, and the companion hears nothing of it', () => clicksAt(CORNERS.bare, null));
      const takesIt = await check('a click on each part that can be seen of it goes to it, and the window behind hears nothing of it', () => clicksAt(CORNERS.seen, CORNERS.id));
      await check('a drag that starts there carries it along', async () => {
        if (!takesIt) throw new NotTested('it did not get the click there, or not alone');
        await until('it has heard the click', () => notResting(here(CORNERS.id), where()) || (here(CORNERS.id).idle ? null : 'it still hops'), 10000);
        // (Towards the middle of the screen, and up.)
        const { bounds, unit } = page(), from = placeOn(CORNERS, CORNERS.seen[0]), way = here(CORNERS.id).x < where().width / 2 ? 1 : -1;
        const to = { x: from.x + u(way * 160 * unit), y: from.y - u(60 * unit) }, x = (to.x - bounds.left) / unit;
        const who = await press(from);
        let problem = null;
        try {
          await point(to, from);
          await until('it goes with the pointer', () => { const c = here(CORNERS.id); return !c?.held ? 'nobody holds it' : Math.abs(c.x - x) > 10 ? `it is at x ${c.x}, the pointer at ${u(x)}` : null; }, 5000);
        } catch (e) { if (e instanceof NotTested) throw e; problem = e.message; } finally { await button(false); }
        const got = await who({ dragged: true });
        if (problem || got.who.length !== 1 || got.ids[0] !== CORNERS.id) throw new Error(`${problem ? `${problem}. ` : ''}The press ${got.text}`);
        await until('it was let go', () => notResting(here(CORNERS.id), where()), 15000);
        return `${way * 160} px, and it landed on ${here(CORNERS.id).on}`;
      });
    } finally { await leavePointer(); }
  });

  // ---------- snowballs ----------
  // While it snows somebody makes a snowball for a pointer that rests beside them, and a person can take it, let it fall and throw it. (One that nobody takes within 8 seconds is thrown at somebody else, or used up in
  // another way: only one of the person's own lies about, for as long as they like, and one that was thrown back at them for a moment.) It takes clicks only
  // where it can be seen, and is the pointer's while it is in the hand (Things that can be grabbed in runtime/README.md). Here the real pointer does all
  // that, in front of a window of the test's which has to get every other click. TWO makes the balls; ONE is at Still, so it is there to be hit.
  // (Snow may lie at the bottom of the screen here, so that a ball comes to lie in it as on a window. TWO is Relaxed: it stays about, and in Ambient nobody makes a ball.)
  await run('snow', PLAYERS, { settings: { ...STILL, [`companion.${TWO}`]: '{}', [`mode.${TWO}`]: 'relaxed', weather: 'snow', 'weather.often': 'rarely', 'weather.started': String(Date.now()), 'weather.bottom': 'true' },
    env: { COMPANIONS_DEBUG_COMPANIONS: PLAYERS.join(), COMPANIONS_DEBUG_APPS: '0' } }, async () => {
    // All places here are in page pixels. What the log says about the ball (app/ball-log.js).
    const balls = (from = 0) => app.log.since(from).filter(e => e.kind === 'ball' && e.overlay === label());
    const last = (from = 0) => { app.log.read(); return balls(from).at(-1) ?? null; };
    // It can be taken: it lies there or is held out, and the app has its place.
    const ready = () => { const b = last(); return ['lying', 'offered'].includes(b?.state) && app.log.last('regions', e => e.overlay === label())?.by_id[SNOWBALL] ? b : null; };
    const above = px => here(ONE).edge.y - px;                    // that far above the floor
    const inward = x => (x < where().width / 2 ? 1 : -1);         // to the side with more of the screen: 1 right, -1 left
    // Both on the floor, and room for the pointer and a ball between them. (Only that: a walk to another place can take most of a minute.)
    async function apart() {
      for (const id of PLAYERS) await home(id);
      for (let times = 1; Math.abs(here(ONE).x - here(TWO).x) < 150; times++) {
        if (times > 10) throw new NotTested('there is no room for both next to each other');
        await go(TWO, 'floor');
      }
    }
    // Where there is snow to make a ball of: on the upper edge of the test's window. (That catches nearly all of it, so the floor in front of it stays as bare as it was.)
    // (`enough`: what else will do. On its way there it may see the pointer and go straight to that with a ball.)
    // One that is on its way already is left to that. A ball is made only of snow that shows, and that lies on less than half of the edge: whoever stands where there is none goes over to it by itself for the first ball, but
    // only twice in a snowfall (engine/weather/goingup.js), and sent anywhere meanwhile it never gets there. (The first snow shows after about half a minute, and the ball comes within a minute of the window.)
    const inSnow = async (id, enough = () => false) => {
      await until(`${id} has got to where it was going`, () => (enough() || settled(here(id)) ? null : 'it is still on its way'), 60000);
      if (!enough() && notOn(here(id), behind.key)) await go(id, behind.key, { enough });
    };
    // One that can be taken, or null after `ms`. While there is none the pointer rests beside TWO, now and then coming anew.
    async function ballWithin(ms) {
      for (const end = now() + ms; !ready() && now() < end;) {
        await inSnow(TWO, ready);
        if (ready()) break;
        const { x, y, size, body } = here(TWO), to = inward(x), beside = { x: (to > 0 ? body.r : body.l) + to * 18 * size, y: y - 8 * size };
        await point(onDesktop({ x: beside.x + to * 60, y: y - 150 }));
        await sleep(100);                  // (or the app, which looks now and then, never knew it was away)
        await point(onDesktop(beside));
        for (const until = now() + 9000; !ready() && now() < until && here(TWO)?.x === x;) await sleep(100);
      }
      return ready();
    }
    // The boxes of the hills of snow that take a press, in the page: one list for each hill.
    const hills = ({ bounds, unit } = page()) => Object.entries(app.log.last('regions', e => e.overlay === label())?.by_id ?? {}).filter(([id, parts]) => id.startsWith('snow-') && parts.length)
      .map(([, parts]) => parts.map(p => ({ l: (p.left - bounds.left) / unit, r: (p.right - bounds.left) / unit, t: (p.top - bounds.top) / unit, b: (p.bottom - bounds.top) / unit })));
    // One's own: rubbed to and fro through the snow on the upper edge of the test's window with no button down, a ball rolls together there and lies beside the pointer (engine/weather/rub.js). Where a hill
    // takes a press rubbing changes nothing, and too little may lie at a place: then the next one. Null when it came at none.
    async function rubbed() {
      for (const part of [0.12, 0.88, 0.2, 0.8, 0.28, 0.72, 0.36, 0.64]) {
        const mine = inWorld(behind.key);
        if (!mine) return null;
        const S = here(TWO).size, x = mine.l + (mine.r - mine.l) * part, y = mine.t - 1.5 * S, half = 8 * S, l = x - 2 * half, r = x + 2 * half;
        if (hills().flat().some(p => p.l < r && p.r > l) || PLAYERS.some(id => Math.abs(here(id).x - x) < 110) || world().occluders.some(w => w.z > mine.z && w.l < r && w.r > l && w.t < y && w.b > y)) continue;
        const at = k => onDesktop({ x: x + half * k, y });
        await point(onDesktop({ x: x - half, y: y - 60 }));
        await sleep(1100);                 // (it doesn't count right after a press)
        for (const to of [1, -1, 1, -1]) for (let start = now(), k = 0; k < 1;) { k = Math.min(1, (now() - start) / 200); await windows.point(at(to * (2 * k - 1))); await sleep(8); }
        for (const end = now() + 1500; !ready() && now() < end;) await sleep(50);
        if (ready()) return ready();
      }
      return null;
    }
    // (After one that nobody took the next one comes 45 seconds later. Once there was none for so long, a check doesn't wait as long again.)
    let patience = 75000;
    async function aBall() {
      const ms = patience, b = ready() ?? await rubbed() ?? await ballWithin(ms);
      patience = b ? 75000 : 5000;
      if (!b) throw new NotTested(`nobody made another ball within ${ms / 1000} s${last() ? `; the last one is ${last().state}` : ''}`);
      return b;
    }
    // Whether it is over the upper edge of the test's window. (One that was thrown back may lie on the snow of any window.)
    const isOver = b => b.y < inWorld(behind.key).t;
    // Takes it, or says who got the press instead. What comes back is press()'s.
    async function take(b) {
      // (As a hand does: one that is under the pointer the moment it is there takes no press, runtime/things.js.)
      await sleep(300);
      b = ready() ?? b;                      // (whoever holds it out may have moved a little)
      await point(onDesktop(b), await windows.pointer());
      const from = app.log.read(), who = await press(onDesktop(b), { above: isOver(b) });
      for (const end = now() + 1000; last(from)?.state !== 'inHand' && now() < end;) await sleep(50);
      if (last(from)?.state === 'inHand') return who;
      await button(false);
      throw new Error(`nobody has the ball in the hand. The press ${(await who({ dragged: true })).text}`);
    }
    // The hand goes from place to place. (With a ball up first: along the floor it would roll it through the snow.)
    async function goes(from, ...places) { for (const to of places) { await point(onDesktop(to), onDesktop(from)); from = to; } }
    // The first the log says about the ball once it isn't in the hand any more.
    async function leaves(from) {
      const left = () => balls(from).find(b => b.state !== 'inHand');
      await until('the ball leaves the hand', () => (left() ? null : 'it is still in it'), 3000);
      return left();
    }
    // Lets go standing still at a place, and the pointer goes on without the ball.
    async function letGo(at) {
      await sleep(300);
      const from = app.log.read();
      await button(false);
      await sleep(50);
      await goes(at, { x: at.x + inward(at.x) * 150, y: at.y });
      return leaves(from);
    }
    // Swings from one place to another within `ms` and lets go there, still moving.
    async function fling(a, b, ms = 150) {
      const from = app.log.read(), start = now(), at = k => onDesktop({ x: a.x + (b.x - a.x) * k, y: a.y + (b.y - a.y) * k });
      for (let k = 0; k < 1; k = (now() - start) / ms) { await windows.point(at(k)); await sleep(8); }
      await windows.point(at(1));
      await button(false);
      const ball = await leaves(from);
      if (ball.let !== 'thrown') throw Object.assign(new Error(`swung ${u(Math.hypot(b.x - a.x, b.y - a.y))} px in ${now() - start} ms and let go, it was ${ball.let ?? ball.state}${ball.met?.length ? ` (it met ${ball.met.join(', ')})` : ''}, not thrown`), { met: ball.met });
      return ball;
    }
    // Where it comes to an end: it lies somewhere, is put down on the snow (a snowman of one ball, or a part of one: app/ball-log.js), or it is gone.
    async function ends(from) {
      await until('the ball comes to an end', () => { const b = last(from); return ['gone', 'lying', 'put'].includes(b?.state) ? null : `it is ${b?.state} at ${b?.x},${b?.y}`; }, 10000);
      return last(from);
    }
    // Over everybody's heads and the window's edge from where it is to that place, and let go there.
    async function sets(from, to) {
      const y = Math.min(...PLAYERS.map(id => here(id).body.t), inWorld(behind.key).t) - 40;
      await goes(from, { x: from.x, y }, { x: to.x, y }, to);
      const mark = app.log.read();
      await letGo(to);
      return ends(mark);
    }
    // One of the person's own that lies in front of the test's window. (Over its upper edge, where they are made, there is none of it behind them.) It's put down where the floor is bare: on snow it would
    // stand there as a snowman.
    async function inFront() {
      let b = await aBall();
      // (Three places on each side weren't enough: once snow lay on one side and somebody stood on the other. Those in the middle come last.)
      for (const part of [0.1, 0.9, 0.16, 0.84, 0.24, 0.76, 0.32, 0.68, 0.4, 0.6, 0.5]) {
        const x = u(where().width * part);
        if (!isOver(b)) return b;
        if ((part > 0.3 && part < 0.7 ? PLAYERS : [ONE]).some(id => Math.abs(here(id).x - x) < 110)) continue;
        await take(b);
        await sets(b, { x, y: above(60) });
        b = await aBall();
      }
      if (isOver(b)) throw new NotTested('it lay nowhere in front of the window');
      return b;
    }
    const onlyTheBall = got => { if (got.who.length !== 1 || got.ids[0] !== SNOWBALL) throw new Error(`the press ${got.text}`); };

    // The first place along the test's window where nothing of ours and no other window is.
    function free() {
      const { bounds, unit } = page(), all = world()?.occluders ?? [], mine = inWorld(behind.key), { frame } = behind;
      const clear = at => {
        const x = (at.x - bounds.left) / unit, y = (at.y - bounds.top) / unit, inside = w => x > w.l && x < w.r && y > w.t && y < w.b;
        return inside(mine) && !all.some(w => w.z > mine.z && inside(w)) && !thereNow(at).ids.length;
      };
      return mine ? Array.from({ length: 41 }, (_, i) => ({ x: u(frame.x + frame.width * (0.1 + 0.02 * i)), y: frame.y + 90 })).find(clear) : null;
    }
    // A check, and after it the next click on the test's window has to get there.
    const checkBall = (name, fn) => check(name, async () => {
      let detail;
      try { detail = await fn(); } finally { if (pressing) await button(false); }
      const at = free();
      if (!at) throw new NotTested("no place of the test's window is free for the next click");
      const got = await click(at);
      if (got.who.length !== 1 || got.window.down !== 1 || got.window.up !== 1) throw new Error(`${detail}. But of the next click: ${got.text}`);
      return detail;
    });

    try {
      if (!await check('it snows on two companions in front of an ordinary window, and one of them makes a snowball for a pointer beside it', async () => {
        // (For the last check. Minimized all the while: on a small screen it is as wide as the test's window and above its edge, so that no snow would get there and nobody could make a ball.)
        const own = await openSettings();
        await byHand({ do: 'press', on: 'everyone' });
        await until('the settings window is on the screen', () => (inWorld(own) ? null : "it is not in the app's world"), 5000);
        app.command({ do: 'minimizeSettings' });
        await until('the settings window is minimized', () => (inWorld(own) ? 'it is still on the screen' : null), 10000);
        await until('the log says where everybody is', () => (where() ? null : 'it does not'), 5000);
        await apart();
        await openBehind(PLAYERS);
        const from = now(), b = await ballWithin(90000);
        if (!b) throw new Error('there was none within 90 s');
        return `${b.state} at ${b.x},${b.y} after ${u((now() - from) / 1000)} s`;
      })) return;

      await checkBall('a press on it takes it, and the window behind hears nothing of it', async () => {
        const b = await inFront(), who = await take(b), from = app.log.read();
        await letGo(b);
        await ends(from);
        const got = await who({ dragged: true });
        onlyTheBall(got);
        return got.text;
      });
      await checkBall('let go standing still, it falls straight down and lies there', async () => {
        const b = await aBall(), who = await take(b), up = above(60);
        // (Where nobody stands under it, the nearest place to that on the whole screen: a ball that lies at one edge had none within 500 px.)
        const x = Array.from({ length: 2 * Math.ceil(where().width / 10) }, (_, i) => b.x + (i % 2 ? 1 : -1) * 10 * Math.ceil(i / 2))
          .find(x => x > 190 && x < where().width - 190 && PLAYERS.every(id => Math.abs(here(id).x - x) > 110));
        if (x === undefined) throw new NotTested('somebody stands under every place');
        await goes(b, { x: b.x, y: up }, { x, y: up });
        const from = app.log.read(), left = await letGo({ x, y: up });
        onlyTheBall(await who({ dragged: true }));
        if (left.let !== 'dropped') throw new Error(`it was ${left.let ?? left.state}, not dropped`);
        const end = await ends(from);
        if (!['lying', 'put'].includes(end.state) || end.y < up + 10 || Math.abs(end.x - x) > 5) throw new Error(`let go at ${u(x)},${u(up)}, it is ${end.state} at ${end.x},${end.y}`);
        return `${u(end.y - up)} px down`;
      });
      // One of the person's own that stands in the snow is a thing by itself from then on, a snowman of theirs (engine/weather/stacks.js), and its uppermost ball takes
      // the clicks. (On the bare floor a ball only lies.) Where that ball is, of the one near x or any: { x, y, r }, or null.
      const uppermost = (x = null) => {
        const { bounds, unit } = page(), all = Object.entries(app.log.last('regions', e => e.overlay === label())?.by_id ?? {}).filter(([id, parts]) => id.startsWith('snowman-') && parts.length);
        return all.map(([, parts]) => {
          const [l, t] = ['left', 'top'].map(side => Math.min(...parts.map(p => p[side]))), [r, b] = ['right', 'bottom'].map(side => Math.max(...parts.map(p => p[side])));
          return { x: ((l + r) / 2 - bounds.left) / unit, y: ((t + b) / 2 - bounds.top) / unit, r: (b - t) / 2 / unit };
        }).find(ball => x === null || Math.abs(ball.x - x) < ball.r) ?? null;
      };
      await checkBall('let go on one that stands in the snow, it stays on it, and can be taken off again', async () => {
        const placed = ball => (ball ? `at ${u(ball.x)},${u(ball.y)}` : 'gone');
        async function brings(to) { const b = await aBall(), who = await take(b), end = await sets(b, to(b)); onlyTheBall(await who({ dragged: true })); return end; }
        if (!uppermost()) {
          // (On the window's edge, away from whoever makes them up there.)
          const { l, r, t } = inWorld(behind.key), x = [0.35, 0.65].map(part => u(l + (r - l) * part)).sort((a, b) => Math.abs(here(TWO).x - b) - Math.abs(here(TWO).x - a))[0];
          // (Enough has to lie there for a ball to stand in it: a shower brings that within a minute or so.)
          let end = await brings(b => ({ x, y: t - b.r - 4 }));
          for (let k = 0; k < 4 && end.state === 'lying'; k++) { await sleep(20000); end = await brings(b => ({ x, y: t - b.r - 4 })); }
          if (end.state !== 'put') throw new NotTested(`no snow lies there yet: it is ${end.state}`);
          await until('the first one takes clicks', () => (uppermost() ? null : 'it does not'), 5000);
        }
        const low = uppermost(), end = await brings(b => ({ x: low.x, y: low.y - low.r - b.r }));
        if (end.state !== 'put') throw new Error(`let go right above the one ${placed(low)}, it is ${end.state} at ${end.x},${end.y}`);
        await until('it stands on the other one', () => { const now = uppermost(low.x); return now && now.y < low.y - low.r ? null : `the uppermost one there is ${placed(now)}, and the first was ${placed(low)}`; }, 5000);
        await sleep(1000);                   // (it gives a little, and is still again)
        const high = uppermost(low.x);
        if (!high) throw new Error('nobody can take it off again: it takes no clicks');
        await point(onDesktop(high), await windows.pointer());
        // (It comes along once the pointer moves: a click alone takes nothing apart.)
        const from = app.log.read(), who = await press(onDesktop(high), { above: isOver(high) }), lifted = { x: high.x, y: high.y - 30 };
        await goes(high, lifted);
        for (const until = now() + 1000; last(from)?.state !== 'inHand' && now() < until;) await sleep(50);
        if (last(from)?.state !== 'inHand') { await button(false); throw new Error(`taking it off again, the press ${(await who({ dragged: true })).text}`); }
        await sets(lifted, { x: high.x + inward(high.x) * 130, y: above(150) });
        onlyTheBall(await who({ dragged: true }));
        await until('the first one is the uppermost again', () => { const now = uppermost(low.x); return now && Math.abs(now.y - low.y) < low.r ? null : `the uppermost one there is ${placed(now)}, and the first was ${placed(low)}`; }, 5000);
        return `on it ${u(low.y - high.y)} px higher, and off again`;
      });
      await checkBall('a click right beside it goes to the window behind, and it stays where it is', async () => {
        const b = await inFront(), beside = [[1, -1], [-1, -1], [1, 1], [-1, 1]].map(([x, y]) => onDesktop({ x: b.x + x * 0.9 * b.r, y: b.y + y * 0.9 * b.r }));
        // (In a corner of the square around it, where nobody stands.)
        const at = beside.find(at => !thereNow(at).ids.some(id => id !== SNOWBALL)), from = app.log.read();
        if (!at) throw new NotTested('somebody stands right beside it');
        const got = await click(at);
        if (got.who.length !== 1 || got.window.down !== 1 || got.window.up !== 1) throw new Error(got.text);
        if (balls(from).some(e => e.state === 'inHand')) throw new Error('it was taken all the same');
        return got.text;
      });
      await checkBall("a press that begins in the window behind and goes across it and a companion stays that window's, and so does its release", async () => {
        const b = await inFront(), c = here(ONE), to = Math.sign(c.x - b.x) || 1, from = app.log.read();
        const start = { x: b.x - to * 70, y: above(90) }, who = await press(onDesktop(start));
        await goes(start, b, { x: c.x, y: (c.y + c.body.t) / 2 }, { x: Math.max(20, Math.min(where().width - 20, c.x + to * 70)), y: above(90) });
        await button(false);
        const got = await who({ dragged: true }), after = here(ONE);
        if (got.who.length !== 1 || got.window.down !== 1 || got.window.up !== 1) throw new Error(got.text);
        if (balls(from).some(e => e.state === 'inHand')) throw new Error('the ball came along');
        if (after.held || after.x !== c.x || after.y !== c.y) throw new Error(`${ONE} went from ${c.x},${c.y} to ${after.x},${after.y}`);
        return got.text;
      });
      // (Over the menu bar on macOS; at the edge of the screen on Windows.)
      const TOP = () => (screen.work.y / 2 + 1 - page().bounds.top) / page().unit;
      for (const [over, place] of [['a companion', () => ({ x: here(ONE).x, y: (here(ONE).y + here(ONE).body.t) / 2 })], ['the top of the screen', b => ({ x: b.x, y: TOP() })]]) {
        await checkBall(`let go over ${over}, it does not stay at the pointer`, async () => {
          const b = await aBall(), who = await take(b), high = { x: b.x, y: above(120) }, to = place(b), from = app.log.read();
          await goes(b, high, { x: to.x, y: high.y }, to);
          await letGo(to);
          onlyTheBall(await who({ dragged: true }));
          const end = await ends(from);
          return `it is ${end.state} at ${end.x},${end.y}`;
        });
      }
      await checkBall('moved quickly and let go, it flies the way it was flung', async () => {
        // (Over everybody's heads: one that is swung past somebody in its last moment hits them.)
        const b = await aBall(), who = await take(b), to = inward(b.x), a = { x: b.x, y: Math.min(above(150), ...PLAYERS.map(id => here(id).body.t - 40)) }, z = { x: a.x + to * 200, y: a.y - 100 };
        await goes(b, a);
        const from = app.log.read(), flies = await fling(a, z), end = await ends(from);
        onlyTheBall(await who({ dragged: true }));
        const off = Math.abs(Math.atan2(flies.vy, flies.vx * to) - Math.atan2(z.y - a.y, (z.x - a.x) * to)) * 180 / Math.PI, far = u(Math.max(...balls(from).map(e => (e.x - flies.x) * to)));
        const how = `flung ${to > 0 ? 'right' : 'left'} and up, it left with ${u(flies.vx)},${u(flies.vy)} px a second, ${u(off)}° off, and got ${far} px further`;
        if (off > 25 || far < 50) throw new Error(how);
        return `${how}; then it was ${end.state}`;
      });
      await checkBall('thrown at a companion, it shows on that one', async () => {
        for (let times = 1; ; times++) {
          // (It swings on the side of ONE with more of the screen. TWO is up on the window.)
          const b = await aBall();
          await inSnow(TWO);
          const c = here(ONE), y = c.body.t + 6, inside = x => x > 40 && x < where().width - 40;
          // (The second time from the other side, where there is room for it: a snowman may stand on this one.)
          const to = times === 2 && inside(c.x - inward(c.x) * 230) ? -inward(c.x) : inward(c.x), who = await take(b), a = { x: c.x + to * 230, y }, z = { x: c.x + to * 90, y };
          await goes(b, { x: b.x, y: above(150) }, { x: a.x, y: above(150) }, a);
          await sleep(150);                  // (a new swing, whatever the way there was)
          const from = app.log.read();
          // (A snowman on its way is hit while the ball is still in the hand, and that is where it ends. They come as they like.)
          const snowman = await fling(a, z).then(() => null, error => { if (error.met?.some(id => id.startsWith('snowman'))) return error; throw error; });
          const end = await ends(from);
          onlyTheBall(await who({ dragged: true }));
          if (snowman) {
            if (times < 3) continue;
            throw new NotTested(`${times} times a snowman was in the way: ${snowman.message}`);
          }
          if (!end.met?.includes(ONE)) {
            const way = balls(from), { l, t, r, b: low } = c.body, at = (p, q, k) => ({ x: p.x + (q.x - p.x) * k, y: p.y + (q.y - p.y) * k });
            const through = way.some((p, i) => i && Array.from({ length: 20 }, (_, k) => at(way[i - 1], p, k / 20)).some(({ x, y }) => x > l && x < r && y > t && y < low));
            if (through) throw new Error(`it went through ${ONE}, and is ${end.state} at ${end.x},${end.y}`);
            if (times < 3) continue;
            throw new NotTested(`it flew past ${ONE} ${times} times`);
          }
          const shows = () => app.log.since(from).find(e => e.kind === 'met' && e.id === ONE);
          await until(`${ONE} after it was hit`, () => (shows() ? null : 'the log does not say how it took that'), 3000);
          const { tilt, up } = shows();
          if (tilt < 0.1) throw new Error(`it hit ${ONE}, which only turned by ${tilt} and rose by ${up} px`);
          return `${ONE} turned by ${tilt}`;
        }
      });
      // Whoever presses into a hill of lying snow and drags has a ball in the hand (engine/weather/press.js). A hill on the test's window takes its first press after a good minute of snow, so
      // this comes late in this part. The title bar it lies on stays the window's: that is where a person takes hold of it. (Not near its ends: there are its buttons.)
      await checkBall("a ball is pulled out of a hill of snow, and the title bar right under that hill stays the window's", async () => {
        // A place in the widest part of one, away from everybody, as near to its middle as there is one: { x, y }, or null.
        const onHill = () => {
          const mine = inWorld(behind.key), wide = p => p.r - p.l, far = ({ x, y }, to) => Math.abs(x - to) > 110 || y > mine.t + 110;
          const free = x => x > mine.l + 120 && x < mine.r - 170 && PLAYERS.every(id => far(here(id), x));   // (whoever stands on the floor, well below the window's edge, is out of the way)
          if (!mine) return null;
          for (const { l, t, r, b } of hills().map(parts => parts.reduce((a, b) => (wide(b) > wide(a) ? b : a))).filter(p => p.t < mine.t && p.b > mine.t - 20))
            for (let off = 0; off <= (r - l) / 2 - 6; off += 4) for (const x of [(l + r) / 2 - off, (l + r) / 2 + off]) if (free(x)) return { x, y: (t + b) / 2, edge: mine.t };
          return null;
        };
        await home(TWO);
        await until('a hill on the window can be pressed into', () => (onHill() ? null : 'there is none'), 120000);
        const hill = onHill(), under = onDesktop({ x: hill.x, y: hill.edge + 12 }), title = async () => (await windows.got(behind)).down;
        // First what a person does there every day.
        await point(under);
        await sleep(300);
        await isClear(under);
        const there = thereNow(under), had = await title(), before = app.log.read();
        await button(true); await sleep(100); await button(false);
        await sleep(1000);
        app.log.read();
        const heard = pressedIn(app.log.since(before)), came = await title() - had;
        if (came !== 1 || heard.ids.length || heard.lost) throw new Error(`the title bar at ${say(under)}, 12 px under the hill, got ${came} of 1 press, where ${there.text}${heard.ids.length ? `; it went to ${heard.ids.join(' and ')}` : heard.lost ? "; the app's window got it, which had nobody there" : ''}`);
        const from = app.log.read(), at = { x: hill.x, y: hill.y }, who = await press(onDesktop(at), { above: true });
        await goes(at, { x: at.x + inward(at.x) * 40, y: at.y - 40 });
        for (const end = now() + 1000; last(from)?.state !== 'inHand' && now() < end;) await sleep(50);
        if (last(from)?.state !== 'inHand') { await button(false); throw new Error(`no ball came out of the hill. The press ${(await who({ dragged: true })).text}`); }
        const { r } = last(from), left = app.log.read();
        await letGo({ x: at.x + inward(at.x) * 40, y: at.y - 40 });
        const end = await ends(left);
        onlyTheBall(await who({ dragged: true }));
        return `one of ${u(2 * r)} px came out at ${u(at.x)},${u(at.y)}, and is ${end.state}; the title bar 12 px under the hill got its press`;
      });
      // Off is chosen on the page of the settings window (app/by-hand.js), since the pointer is busy. That window is minimized.
      await checkBall('when the snow is switched off while it is in the hand, it is gone at once, and nothing stays at the pointer', async () => {
        const b = await aBall(), who = await take(b), up = { x: b.x, y: above(120) }, on = { x: up.x + inward(up.x) * 100, y: up.y };
        await goes(b, up);
        const from = app.log.read();
        await choose('weather', 1);
        await until('the snow is switched off', () => (last(from)?.state === 'gone' ? null : `the ball is ${last()?.state}`), 3000);
        const gone = app.log.read();
        await goes(up, on);
        await button(false);
        const got = await who({ dragged: true });
        onlyTheBall(got);
        if (balls(gone).length) throw new Error(`it came back: ${last(gone).state} at ${last(gone).x},${last(gone).y}`);
        return got.text;
      });
    } finally { await leavePointer(); }
  });

  // ---------- the modes ----------
  // How much they do is the app's to know (src-tauri/src/modes.rs), and every page goes by it. Two starts: the first begins in Wild
  // that ends a minute later. Then the settings window chooses in its page, as the menu does (`pages`), and leaves Wild that is to
  // stay: that and the modes of their own are there at the second start. Where nobody can ask a page (on macOS), nobody chooses
  // either, and the second start finds in its settings what the window would have left there.
  if (only.includes('modes')) {
    const WILD_FOR = 60000, NOTICED = 10000, OWN = { [ONE]: 'lively', [TWO]: 'still' }, IN_WORDS = JSON.stringify;
    let inside = null, ends = 0, stays = !pages;   // the pages of the app that runs; when Wild ends; whether Wild is to stay, by the settings
    const startsWith = async ({ settings, start }) => {
      inside = await pages?.open() ?? null;
      return { settings, start, env: { ...both.env, ...inside?.env } };
    };
    const overlays = () => [...new Set(app.log.entries.filter(e => e.kind === 'attach').map(e => e.overlay))];
    // Every overlay's page says `wanted` when it is asked for `what`, soon.
    async function pagesSay(what, wanted, ...asked) {
      if (inside) for (const which of overlays()) for (const end = now() + 5000; ; await sleep(200)) {
        const has = await inside.ask(which, ...asked);
        if (has === wanted) break;
        if (now() > end) throw new Error(`${what}: the page of ${which} says ${has}, not ${wanted}`);
      }
    }
    const goBy = mode => pagesSay("the screen's mode", mode, ({ runtime }) => runtime.inspect.mode);
    async function haveTheirOwn() {
      for (const [id, mode] of Object.entries(OWN)) await pagesSay(`${id}'s own mode`, mode, ({ runtime }, its) => runtime.inspect.modeOf(its), id);
    }
    // What the log says a page was given at its start, and what it goes by then.
    async function beginIn(mode) {
      if (!overlays().length) throw new Error('the log does not say what any page was given');
      for (const which of overlays()) {
        const given = app.log.last('attach', e => e.overlay === which).mode;
        if (given !== mode) throw new Error(`the page of ${which} was given ${given} at the start, not ${mode}`);
      }
      await goBy(mode);
    }
    // The app says that `mode` counts now and that `by` wanted it, and every overlay's page is told and goes by it. Returns the app's
    // line, and when it was there.
    async function turnTo(mode, by, from, ms = 5000) {
      const line = () => app.log.find(e => e.kind === 'mode' && e.mode === mode && e.by === by, from)?.entry;
      await until(`the app says ${mode}, by ${by}`, () => {
        const other = app.log.last('mode', () => true, from);
        return line() ? null : other ? `it says ${other.mode}, by ${other.by}` : 'its log says nothing of another mode';
      }, ms);
      const at = now();
      for (const which of overlays()) {
        await until(`${mode} on every page`, () => (app.log.find(e => e.kind === 'host' && e.event === 'mode' && e.overlay === which, from) ? null : `the page of ${which} was not told`), 5000);
      }
      await goBy(mode);
      return { ...line(), at };
    }
    // (Written a moment later. Exactly that: an end that stays there would count.)
    const inOrder = fields => IN_WORDS(Object.entries(fields ?? {}).sort());
    const savedAs = wanted => until('the settings', () => {
      const has = app.settings().mode ?? null;
      return inOrder(JSON.parse(has)) === inOrder(wanted) ? null : `have ${has} as the mode, not ${IN_WORDS(wanted)}`;
    }, NOTICED);
    // On the floor, where no window carries it away, it stays for `ms`.
    async function keepsPlace(id, ms) {
      await home(id);
      const from = app.log.read();
      await sleep(ms);
      app.log.read();
      const lines = app.log.since(from).filter(e => e.kind === 'where' && e.overlay === label());
      if (lines.length < ms / 2000) throw new Error('the log stopped saying where anyone is');
      const problem = notInPlace(lines, id);
      if (problem) throw new Error(`${problem}, at Still`);
    }
    // A choice in the settings window: a call of the menu's `modes` (app/modes.js), which answers whether the app took it.
    async function chosen(call, ...given) {
      if (!isOpen()) await openSettings();
      const from = app.log.read(), took = await inside.ask('settings', ({ modes }, call, given) => modes[call](...given), call, given);
      if (took !== true) throw new Error(`the settings window answers ${took} to ${call}(${given.join(', ')})`);
      return from;
    }

    const first = await startsWith({ start: 1 });
    ends = now() + WILD_FOR;
    await run('modes', PLAYERS, { ...first, settings: { ...QUIET, mode: IN_WORDS({ mode: 'wild', until: ends, back: 'relaxed' }) } }, async () => {
      await check('started with Wild in the settings, every overlay is in Wild', async () => {
        try { await beginIn('wild'); } catch (e) { throw now() < ends ? e : new NotTested(`the app took longer to start than Wild was to last (${e.message})`); }
      });
      await check('when the time of Wild is over the app goes back to Relaxed by itself, with every overlay, and saves just that', async () => {
        const { at } = await turnTo('relaxed', 'time', 0, Math.max(0, ends - now()) + NOTICED);
        if (at < ends) throw new Error(`Wild was over ${((ends - at) / 1000).toFixed(1)} s too early`);
        await savedAs({ mode: 'relaxed' });
        return `${((at - ends) / 1000).toFixed(1)} s after its end`;
      });
      if (!inside) { note('modes: the pages of the app can not be asked on macOS, so nothing is chosen in the settings window there, and only the log says what a page was told'); return; }
      await check('Ambient chosen in the settings window counts there and on every overlay, and is saved', async () => {
        await turnTo('ambient', 'settings', await chosen('set', 'ambient'));
        const has = await inside.ask('settings', ({ modes }) => modes.now().mode);
        if (has !== 'ambient') throw new Error(`the settings window itself says ${has}`);
        await savedAs({ mode: 'ambient' });
      });
      await check(`a mode of its own for ${ONE} and Still for ${TWO} reach every overlay, and ${TWO} stays where it is`, async () => {
        for (const [id, mode] of Object.entries(OWN)) await chosen('setOf', id, mode);
        await haveTheirOwn();
        await keepsPlace(TWO, 8000);
      });
      stays = await check('Wild chosen there has an end, and none any more once it is to stay', async () => {
        const { until: end, back } = await turnTo('wild', 'settings', await chosen('set', 'wild'));
        if (!(end > now())) throw new Error(`its end is ${end}`);
        const { until: none } = await turnTo('wild', 'settings', await chosen('stay', true));
        if (none !== null) throw new Error(`it is to stay, and the app still says that it ends (${none})`);
        await savedAs({ mode: 'wild', back });
      });
    });

    const left = { ...QUIET, mode: IN_WORDS({ mode: 'wild', back: 'ambient' }), ...Object.fromEntries(Object.entries(OWN).map(([id, mode]) => [`mode.${id}`, mode])) };
    if (stays) await run('modes', PLAYERS, await startsWith({ start: 2, ...(!pages && { settings: left }) }), async () => {
      await check(`at the next start it is Wild still${inside ? ', and both have their own modes' : ''}`, async () => {
        await beginIn('wild');
        await haveTheirOwn();
      });
      await check(`Wild stays, and ${TWO} at Still keeps its place in it`, async () => {
        await keepsPlace(TWO, 20000);
        const other = app.log.last('mode');
        if (other) throw new Error(`it did not stay: ${IN_WORDS(other)}`);
      });
    });
  }

  // ---------- a life of their own ----------
  await run('life', FOUR, { settings: { ...QUIET, activity: 'lively' }, env: { COMPANIONS_DEBUG_COMPANIONS: FOUR.join() } }, async () => {
    await check("left alone, a companion gets onto the test's window by itself", async () => {
      const w = await openMiddle(), on = () => FOUR.filter(id => !notOn(here(id), w.key));
      mark = app.log.read();
      await until('companions with a life of their own', () => (on().length ? null
        : `nobody is on ${w.key}: ${FOUR.map(id => `${id} on ${here(id)?.on ?? 'its way'}`).join(', ')}`), 180000);
      return on().join(', ');
    });
  });

  // ---------- a picture of the screen ----------
  // (Late, because a question about recording the screen would cover what the checks look at. And with a start of its own: where the app
  // has to draw without the graphics card to be seen, nothing else is measured or tried so.)
  const card = only.includes('picture') ? await drawing() : null;
  await run('picture', PLAYERS, { ...both, env: { ...both.env, ...card?.env } }, async () => {
    if (card.note) note(`the picture of the screen: ${card.note}`);
    await check('a picture of the screen shows the companion where its log says it is', async () => {
      const w = await openMiddle();
      await go(ONE, w.key);
      const { bounds, unit } = page(), { l, t, r, b } = here(ONE).body;
      const { why, window, companion, text, painted } = await tryPicture({ window: w, id: ONE, body: { l: bounds.left + l * unit, t: bounds.top + t * unit, r: bounds.left + r * unit, b: bounds.top + b * unit } });
      if (why || !window) throw new NotTested(why ?? text);
      if (companion) return card.note ? `${text}, ${card.note}` : text;
      const drawn = app.log.last('no_card', e => e.problem);
      if (drawn) throw new NotTested(`${text}; and the app still draws with the graphics card: ${drawn.problem}`);
      if (painted?.shown === false) throw new NotJudged(`${painted.why}; ${text}`);
      if (painted?.shown === null) throw new NotTested(`${text}; and whether this machine shows anything painted can't be told: ${painted.why}`);
      throw new Error(painted?.why ? `${text}; ${painted.why}` : text);
    });
  });

  // ---------- resting ----------
  await run('rest', PLAYERS, both, async () => {
    // (The log costs some of it too: a line a second for everyone.)
    await check(`resting, it uses less than ${cpuLimit} % of a processor core`, async () => {
      await sleep(8000);
      const before = app.cpuSeconds(), from = now();
      await sleep(20000);
      const used = (app.cpuSeconds() - before) / ((now() - from) / 1000) * 100;
      if (used > cpuLimit) throw new Error(`${used.toFixed(1)} % over 20 s`);
      return `${used.toFixed(1)} % over 20 s`;
    });
    // The very last: the browser it opens stays open, over everything else. (On a computer in use none opens: app.mjs.)
    await check('"Source code" opens the page with the code in the browser', async () => {
      await openSettings();
      const from = app.log.read();
      for (const on of ['appentry', 'source']) await byHand({ do: 'press', on });
      await until('"Source code"', () => (app.log.find(e => e.kind === 'panel' && e.source, from) ? null : 'the app says nothing of it'), 20000);
      const { source, opened, error } = app.log.find(e => e.kind === 'panel' && e.source, from).entry;
      if (error) throw new Error(`${source}: ${error}`);
      return `${source}${opened ? '' : ' (no browser on a computer in use)'}`;
    });
  });
  return { results, notes };
}
