// The check of the overlays' own Space (live/own-space.mjs): what is made of the looks at the window list (live/spaces.mjs), and all of it
// played on a made-up desktop, where everything is as it should be but for one thing.   node --test desktop/tests/live-own-space.test.mjs
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { setImmediate as turn } from 'node:timers/promises';
import { NotTested } from './live/driving.mjs';
import { Log } from './live/log.mjs';
import { awayAndBack, closely, edgeIn, inWords, isStill, ownSpace, pathOf, seenIn, signsIn, slid, stirred, stoodStill, wayOf } from './live/spaces.mjs';

// ---------- what is made of the looks ----------
const OVERLAY = [7, 21, 0, 0, 1000, 700];
// One every 10 ms: `app(ms)` and the like say what is there.
const looksOf = (ms, { app = () => [OVERLAY], test: tests = () => [], system = () => [] }) =>
  Array.from({ length: ms / 10 }, (_, i) => ({ at: i * 10, app: app(i * 10), test: tests(i * 10), system: system(i * 10) }));

test('looks are told from a moment on, and one without any window says nothing', () => {
  const states = [{ app: [OVERLAY], test: [], system: [], any: true }, { app: [], test: [], system: [], any: false }];
  const looks = seenIn({ states, looks: [[4e6, 0], [9e6, 1], [16e6, 0]] }, 4e6);
  assert.deepEqual(looks.map(({ at, app }) => [at, app.length]), [[0, 1], [12, 1]]);
  assert.equal(closely(looks), '2 looks, at most 12 ms apart');
});

test('a window that slid is told from one that stood still, and one that was missing for a moment from both', () => {
  const at = app => pathOf(looksOf(100, { app }), 'app', 7), still = at(() => [OVERLAY]), along = at(ms => [[7, 21, -ms, 0, 1000, 700]]);
  assert.deepEqual([isStill(still), slid(still), inWords(still)], [true, false, 'stayed at 0,0 1000 x 700']);
  assert.deepEqual([isStill(along), slid(along), inWords(along)], [false, true, 'went from x -90 to 0']);
  const blinked = at(ms => (ms === 50 ? [] : [OVERLAY]));
  assert.deepEqual([isStill(blinked), inWords(blinked)], [false, 'stayed at 0,0 1000 x 700, and was missing in 1 of 10 looks, from 50 ms on']);
  const never = at(() => []);
  assert.deepEqual([isStill(never), slid(never), inWords(never)], [false, false, 'was never on the screen']);
  assert.equal(isStill(at(ms => [[7, 21, 0, ms > 50 ? 30 : 0, 1000, 700]])), false, 'also down');
});

test('an overlay has to go soon, stay away, and come back to stay', () => {
  const when = (...spells) => awayAndBack(looksOf(2000, { app: ms => (spells.some(([from, to]) => ms >= from && ms < to) ? [OVERLAY] : []) }), 7, { opened: 200, closed: 1000 });
  assert.deepEqual(when([0, 400], [1300, 2000]), { gone: 200, back: 300, problems: [] });
  assert.deepEqual(when([0, 800], [1300, 2000]).problems, ['it was still there for 600 ms']);
  assert.deepEqual(when([0, 2000]).problems, ['it stayed']);
  assert.deepEqual(when([0, 400]).problems, ['it did not come back']);
  assert.deepEqual(when([0, 400], [600, 620], [1300, 2000]).problems, ['it was there again 400 ms after the start, while the windows were still put aside']);
  assert.deepEqual(when([0, 400], [1100, 1200], [1300, 2000]).problems, ['it went once more, 200 ms after the end']);
  assert.deepEqual(when([1300, 2000]).problems, ['it was not there before']);
  const late = looksOf(4000, { app: ms => (ms < 300 || ms > 3000 ? [OVERLAY] : []) });
  assert.deepEqual(awayAndBack(late, 7, { opened: 200, closed: 1000 }).problems, ['it took 2010 ms to come back']);
});

test("the system's windows that come with it are told, and when an ordinary one first moved", () => {
  const dock = ['Dock', 20, 0, 0, 1000, 700], over = ['WindowManager', 19, 0, 0, 1000, 700];
  const looks = looksOf(1000, { system: ms => [dock, ...(ms >= 300 && ms < 600 ? [over] : [])], test: ms => [[3, 0, ms < 250 ? 100 : 90, 100, 300, 200]] });
  assert.deepEqual(signsIn(looks, 200), [{ what: 'WindowManager at layer 19, 0,0 1000 x 700', from: 100, to: 390 }]);
  assert.equal(stirred(looks, 3, 200), 50);
  assert.equal(stirred(looks, 3, 400), null);
});

test('what became of a companion is told where it changes', () => {
  const line = (ms, c, more) => ({ qpc: (ms + 1000) * 1e6, companions: c ? [{ id: 'bit', shown: true, on: 'win:1:top', x: 100, y: 300, ...c }] : [], ...more });
  assert.deepEqual(wayOf([line(0, {}), line(50, { x: 101 }), line(100, { x: 40 }), line(200, { x: 40, on: null, moving: true }), line(300, null), line(400, { x: 5, y: 600 }, { paused: true })], 'bit', 1000e6),
    ['0 ms: on win:1:top at 100,300', '100 ms: on win:1:top at 40,300', '200 ms: in the air, on its way at 40,300', '300 ms: not there', '400 ms: on win:1:top at 5,600 (paused)']);
});

test('the companions stood still while everything slid, or what is wrong with that is told', () => {
  const at = ms => ({ qpc: (ms + 1000) * 1e6, overlay: 'overlay-1' });
  const slide = (ms, on, more) => ({ ...at(ms), kind: 'slide', on, ...more }), world = (ms, x1) => ({ ...at(ms), kind: 'world', world: { surfaces: x1 === null ? [] : [{ ownerId: 'win:2', x1 }, { ownerId: 'win:2', x1: x1 + 200 }, { ownerId: 'win:1', x1: 5 }] } });
  const where = (ms, x, y = 300) => ({ ...at(ms), kind: 'where', companions: [{ id: 'bit', shown: true, on: 'win:2:top', x, y }] });
  const told = (...entries) => stoodStill(entries, { overlay: 'overlay-1', asked: 1000e6, window: { key: 'win:2', at: 600 }, standing: [{ id: 'bit', x: 700, y: 300 }] });
  assert.equal(edgeIn(world(0, 600).world, 'win:2'), 600);
  assert.equal(edgeIn(world(0, null).world, 'win:2'), null);
  // In the Space that came the window isn't there, and who stood on it falls.
  assert.deepEqual(told(world(50, 600), slide(100, true), where(300, 700), slide(800, false), world(801, null), where(900, 700, 650)), { problems: [], said: 'the companions stood still from 100 to 800 ms', heard: true });
  assert.deepEqual(told(world(150, 400), world(200, 100), world(500, null)).problems, ['the app did not notice that the Spaces slid', 'the companions were told 2 times that the other window slid, from 150 ms on, as far as 500 px']);
  assert.deepEqual(told(slide(100, true)).problems, ["the companions' world did not go on again"]);
  // (Afterwards they can stand where they stood again, whatever they did meanwhile.)
  const heard = (...during) => told(where(90, 700), slide(100, true), ...during, slide(700, false), where(710, 700), where(1500, 700)).heard;
  assert.deepEqual([heard(), heard({ ...where(300, 700), overlay: 'overlay-2' }), heard(where(300, 700))], [false, false, true], 'only a place from within it says that they stood still');
  assert.deepEqual(told(slide(100, true), slide(2100, false)).problems, ["the companions' world stood still for 2000 ms"]);
  assert.deepEqual(told(slide(100, true), where(300, 560), slide(800, false)).problems, ['bit did not stay at 700,300: after 300 ms it was at 560,300']);
  const second = { overlay: 'overlay-2' };
  assert.deepEqual(told(slide(100, true), slide(800, false), { ...world(900, 100), ...second }).problems, [], 'another display has another world');
  assert.deepEqual(told(slide(100, true), slide(200, true, second), slide(700, false, second), slide(800, false)).problems, ['the companions on another display stood still as well']);
  assert.deepEqual(told(slide(200, true, second), slide(700, false, second)).problems, ['the app did not notice that the Spaces slid', 'the companions on another display stood still as well']);
});

test('while everything slides on one display, those on the other one are told of what moves there', () => {
  const at = (ms, kind, of, more) => ({ qpc: (ms + 1000) * 1e6, kind, overlay: `overlay-${of}`, ...more }), moves = (ms, x1) => at(ms, 'world', 1, { world: { surfaces: [{ ownerId: 'win:3', x1 }, { ownerId: 'win:1', x1: ms }] } });
  const told = (...worlds) => stoodStill([at(100, 'slide', 2, { on: true }), ...worlds, at(800, 'slide', 2, { on: false }), moves(900, 90)], { overlay: 'overlay-2', asked: 1000e6, window: { key: 'win:2', at: 600 }, standing: [], meanwhile: { overlay: 'overlay-1', key: 'win:3' } });
  assert.deepEqual(told(moves(200, 50), moves(300, 60), moves(400, 70)), { problems: [], said: 'the companions stood still from 100 to 800 ms, and those on the other display were told 3 places of a window that moved there', heard: false });
  assert.deepEqual(told(moves(200, 50), moves(300, 50)).problems, ['meanwhile those on the other display were not told of the window that moved there']);
});

// ---------- a made-up desktop ----------
// `wrong`: what is different from how it should be. Everything on the screen is noted whenever it changes, and the looks come from that.
function desktop(wrong = []) {
  const is = what => wrong.includes(what), due = [];
  let time = 0, order = 0;
  const at = (ms, fn) => { due.push({ t: time + ms, n: ++order, fn }); due.sort((a, b) => a.t - b.t || a.n - b.n); };
  const sleep = ms => new Promise(done => at(ms, done));
  // Time goes on to what is due next, whenever all that is under way waits for something.
  async function passes(doing) {
    let over = false;
    const done = doing.finally(() => { over = true; });
    done.catch(() => {});
    for (await turn(); !over; await turn()) {
      const next = due.shift();
      if (!next) throw new Error('nothing is due any more');
      time = next.t;
      next.fn();
      note();
    }
    return done;
  }
  const ticks = () => Math.round((time + 5000) * 1e6);

  let app = null, own = false, over = true, overlays = [1], aside = false, stage = false, saver = false, next = 40, changes = 0, silent = 0;
  const say = entry => app.log.entries.push({ t: time, qpc: ticks(), ...entry });
  const away = new Set(), tests = new Map(), signs = new Set();
  // Each display has Spaces of its own: whether an app fills it, whether they slide and how far they and the overlay got, whether the
  // companions' world stands still there, and what they were told of the windows last. The second one is on the left of the first.
  const display = left => ({ left, full: false, sliding: false, windows: 0, overlay: 0, held: false, world: [] }), first = display(0), second = display(-1280);
  const displayOf = frame => (frame.x < 0 ? second : first), nameOf = d => (d === first ? 'overlay-1' : 'overlay-2');
  const history = [];
  function note() {
    const there = frame => { const { full, sliding } = displayOf(frame); return frame.isFull ? full || sliding : !(full && !sliding) && !aside; };
    history.push({ t: time,
      app: !app || (app.exit && !is('a window stays behind')) ? [] : overlays.filter(n => !away.has(n)).map(n => { const { left, overlay } = n === 1 ? first : second; return [n, 21, left + overlay, 0, 1000, 700]; }),
      test: [...tests].filter(([, frame]) => there(frame)).map(([id, frame]) => [id, 0, frame.x + displayOf(frame).windows, frame.y, frame.width, frame.height]),
      system: [['Dock', 20, 0, 0, 1000, 700], ...(stage && is('Stage Manager has a window like that') ? [['WindowManager', 19, 0, 0, 1000, 700]] : []), ...[...signs].map(layer => ['WindowManager', layer, 0, 0, 1000, 700]),
        ...(saver ? [['loginwindow', 2004, 0, 0, 1000, 700]] : [])], any: !(app?.exit && is('the windows cannot be counted after Quit')) });
  }
  const inOwn = () => own && over;
  const keyOf = id => `win:${id.toString(16)}`, atHome = { one: 'floor', two: 'floor', three: 'floor' }, places = { ...atHome };
  // What the companions are told of the windows, and where they are by that: all on the first display.
  function where() {
    for (const d of overlays.length > 1 ? [first, second] : [first]) if (!d.held) {
      d.world = [...tests].filter(([, frame]) => displayOf(frame) === d && !frame.isFull && (d.sliding || !d.full)).map(([id, { x, y }]) => ({ owner: keyOf(id), x: x + d.windows - d.left, y }));
      say({ kind: 'world', overlay: nameOf(d), world: { surfaces: d.world.map(({ owner, x }) => ({ ownerId: owner, x1: x })) } });
    }
    const { world } = first;
    // (A page says it also when nothing changes, once a second. Here it is told only when something does.)
    if (is('nothing is heard of the companions while it slides') && first.sliding) silent = time + 1500;
    if (is('the companions are heard of only after it slid') && first.sliding) silent = time + 1;
    if (time < silent) return;
    say({ kind: 'where', overlay: 'overlay-1', width: 1000, height: 700, paused: away.has(1) || is('the page stays paused'), companions: Object.entries(places).map(([id, on], i) => {
      const window = world.find(({ owner }) => on === `${owner}:top`), x = window ? window.x + 20 : 100 * i, y = window ? window.y : 600;
      return { id, shown: true, on: window ? on : 'floor', owner: window ? window.owner : 'floor', edge: { x1: x - 20, x2: x + 50, y }, moving: false, x, y, outside: 0 };
    }) });
  }

  // A Space slides away with what is in it, twenty steps in half a second, and another one is there. The app sees it at the first step.
  const holds = (d, on) => { d.held = on && !is('the companions are swept along'); say({ kind: 'slide', overlay: nameOf(d), on }); };
  function slides(into, d = first) {
    const all = is('every display stands still') && overlays.length > 1 ? [first, second] : [d];
    for (let i = 1; i <= 20; i++) at(100 + i * 25, () => {
      const far = into ? -55 * i : -55 * (20 - i), goes = !inOwn() || is('the overlay slides along');
      d.sliding = true;
      if (!is('nothing slides')) d.windows = far;
      if (goes) d.overlay = far;
      if (i === 1 && inOwn() && !is('the app does not notice that it slides')) for (const one of all) holds(one, true);
      if (i === 10 && is('the overlay blinks')) away.add(1);
      if (i === 11 && is('the overlay blinks')) away.delete(1);
      if (i < 20) return where();
      Object.assign(d, { full: into, sliding: false, windows: 0, overlay: 0 });
      if (!over && !is('it stays in full screen with the switch off, too')) { if (into) away.add(1); else away.delete(1); }
      if (into && is('the first change ends it') && own) { own = false; say({ kind: 'own_space', on: false, why: 'made up' }); }
      if (inOwn() && !is('the app does not notice that it slides') && !is('the companions stand still for good')) for (const one of all) holds(one, false);
      where();
    });
  }
  const windows = {
    pid: 3,
    async open(frame) { const id = ++next; tests.set(id, { ...frame }); note(); where(); return { id, key: keyOf(id), frame }; },
    async drag(w, { x }) { if (!is('no window can be moved')) tests.get(w.id).x = x; if (is('a moved window counts as one') && !first.held) holds(first, true); where(); note(); },
    async place(w, frame) { w.frame = frame; Object.assign(tests.get(w.id), frame); where(); note(); },
    async close(w) { tests.delete(w.id); where(); note(); },
    async fullScreen(w) {
      if (is('full screen is refused')) return { full: false, why: 'made up' };
      const frame = tests.get(w.id), d = displayOf(frame), into = !d.full;
      frame.isFull = true;
      slides(into, d);
      await sleep(700);
      if (!into) frame.isFull = false;
      return { full: into };
    },
    // (With a window of the system's like that the app takes it for Mission Control.)
    async stageManager(on) {
      stage = on; note();
      if (is('Stage Manager has a window like that')) at(250, () => { if (on) away.add(1); else away.delete(1); say({ kind: 'overview', overlay: 'overlay-1', on }); });
      return null;
    },
  };
  let begun = 0;
  const helper = {
    async clock() { return ticks(); },
    async watch() { note(); begun = time; },
    async watched() {
      const states = history.map(({ t, ...state }) => state), looks = [];
      for (let t = begun, n = 0; t <= time; t += 5) { while (history[n + 1]?.t <= t) n++; looks.push([Math.round((t + 5000) * 1e6), n]); }
      return { states, looks };
    },
    async dock() {
      if (is('Mission Control does not open')) return ticks();
      const opens = !aside, said = ticks(), ends = opens ? (is('it takes long to go') ? 700 : 300) : 200;
      changes++;
      at(40, () => { aside = opens; });
      at(opens ? 60 : 100, () => { if (opens) signs.add(19); else signs.delete(19); });
      if (opens && is('Mission Control counts as one')) say({ kind: 'slide', overlay: 'overlay-1', on: true });
      if (is('the Dock is deaf after its restart') && restarts) throw new Error('made up');
      if (opens && is('it is never hidden') && inOwn()) return said;
      // (As macOS 26 does it.)
      if (!inOwn() && is('Mission Control leaves an ordinary one there')) return said;
      if (!inOwn() && is('Mission Control leaves it there only without that Space') && app.which === 'ordinary') return said;
      at(ends, () => { for (const n of overlays) if (opens) away.add(n); else if (!(is('one never comes back') && changes > 2)) away.delete(n); if (inOwn() || is('the app hides it there, too')) say({ kind: 'overview', overlay: 'overlay-1', on: opens }); });
      return said;
    },
    // The system has a Space for the desktop and one for the Dock; the app's is there from its start until just after its end.
    async spaces() {
      if (is('nobody can say which Spaces there are')) throw new Error('made up');
      const its = own && (!app.exit || is('its Space stays behind')) && !is('its Space cannot be told') ? [39] : [];
      return [1, 2, ...its];
    },
    async saver(on) {
      const said = ticks();
      if (is('the screen saver does not come')) return said;
      at(on ? 2300 : 1000, () => { saver = on || is('the screen saver does not go'); });
      if (!is('the overlay stays under the screen saver') && !(!on && is('it does not come back after the screen saver'))) {
        at(on ? 2500 : 1300, () => { say({ kind: 'session', event: on ? 'locked' : 'unlocked' }); for (const n of overlays) if (on) away.add(n); else away.delete(n); });
      }
      return said;
    },
    async turn(to) {
      if (is('no key can be pressed')) throw new Error('made up');
      if (!is('the keys go nowhere')) slides(to === 'right');
      return ticks();
    },
  };
  let restarts = 0;
  const others = {
    async display() {
      if (is('there can be no second display')) throw new NotTested('made up');
      // (Beside it the first one is larger, and the windows on it are elsewhere.)
      const has = (list, further) => at(300, () => { overlays = list; if (list.length > 1) say({ kind: 'overlay', overlay: 'overlay-2', primary: false }); for (const frame of tests.values()) frame.x += further; where(); });
      has(is('the second display has no overlay') ? [1] : [1, 2], 800);
      return { frame: { x: second.left, y: 0, width: 1000, height: 700 }, takeAway: async () => has([1], -800) };
    },
    restartDock() { restarts++; if (is('the overlay goes with the Dock')) overlays = []; },
  };
  const filmed = [];
  const films = { async start() {}, async end(name) { filmed.push(name); return 'a film'; } };

  const command = (...what) => at(50, () => {
    for (const { do: does, on, id, to } of what) {
      say({ kind: 'command', line: JSON.stringify({ do: does }) });
      if (does === 'openSettings') { say({ kind: 'panel', window: 'win:5' }); say({ kind: 'panel', cast: [] }); }
      if (does === 'closeSettings') say({ kind: 'panel', closed: true });
      if (does === 'press') { say({ kind: 'settings_did', does, done: true }); if (on === 'fullscreen') { over = !over; say({ kind: 'over_full_screen', on: over }); } }
      if (does === 'go') { places[id] = to === 'floor' ? to : `${to}:top`; say({ kind: 'go', id, to, found: !is('there is no room') }); where(); }
      if (does === 'quit') { say({ kind: 'quit' }); app.exit = { code: 0, why: 'exit code 0' }; }
    }
  });
  const ran = [];
  function start(which) {
    ran.push(which);
    app = { which, pid: 9, exit: null, command, log: Object.assign(new Log('none'), { read() { return this.entries.length; } }) };
    own = which === 'own' ? !is('the app has no Space of its own') : is('the ordinary run has one, too');
    over = true;
    Object.assign(places, atHome);
    at(200, () => { say({ kind: 'own_space', on: own, ...(!own && { why: 'made up' }) }); say({ kind: 'overlay', overlay: 'overlay-1', primary: true }); say({ kind: 'started' }); where(); });
    if (which === 'own' && is('another step fails later')) at(60000, () => { own = false; say({ kind: 'own_space', on: false, why: 'made up' }); });
    return app;
  }
  return { filmed, ran, play: async () => {
    const told = { results: [], ways: [] };
    await passes(ownSpace({ start, ids: ['one', 'two', 'three'], windows, more: windows, helper, films, ...others, work: { x: 0, y: 25, width: 1000, height: 600 }, clock: { now: () => time, sleep }, told }));
    return told;
  } };
}
const failed = ({ results }) => results.filter(one => one.status !== 'pass').map(({ name, status, detail }) => `${status}: ${name}: ${detail}`);

test('everything as it should be: each check passes and says what was seen', async () => {
  const its = desktop(), told = await its.play();
  assert.deepEqual(failed(told), []);
  assert.equal(told.results.length, 18);
  assert.deepEqual(its.ran, ['ordinary', 'own']);
  assert.deepEqual(its.filmed, ['full-screen-into', 'full-screen-back', 'mission-control']);
  const seen = told.results.map(one => one.detail).join('\n');
  assert.match(seen, /on the second one: to full screen: the other window went from x -\d+ to -740, .*?the companions stood still from 125 to 600 ms, and those on the other display were told \d\d places of a window that moved there/);
  assert.match(seen, /the other window went from x -\d+ to 540/);
  assert.match(seen, /gone after 300 ms \(the windows moved after 40 ms\), back 200 ms after its end; windows of the system: WindowManager at layer 19, 0,0 1000 x 700: 60 to \d+ ms/);
  assert.match(seen, /gone after 300 and 300 ms/, 'both of two displays');
  assert.match(seen, /the companions stood still from 125 to 600 ms/);
  assert.match(seen, /to full screen it went from x -\d+ to 0/, 'without a Space of its own it goes along');
  assert.match(seen, /it does: its Space is number 39/);
  assert.match(seen, /the saver was there after 2300 ms, the overlay gone after 2500 ms, and back 300 ms after that; the app heard: locked, unlocked/);
  assert.deepEqual([...new Set(told.ways.map(one => one.id))], ['one', 'two', 'three']);
  assert.ok(told.ways.every(one => one.way.length));
});

// What is wrong, how many checks have to notice it, and what one of them says.
for (const [wrong, count, says] of [
  ['the app has no Space of its own', 4, /does not: made up/],
  ['the ordinary run has one, too', 1, /FAIL: without a Space of its own.*the app uses one/],
  ['the overlay slides along', 4, /FAIL: a window goes to full screen.*the overlay went from x -1045 to 0/],
  ['the overlay blinks', 4, /was missing in 5 of \d+ looks/],
  ['the page stays paused', 4, /the overlay is paused/],
  ['the companions are swept along', 6, /FAIL: a window goes to full screen.*to full screen: the companions were told 19 times that the other window slid, from 125 ms on, as far as 1045 px; to full screen: three did not stay at 560,295: after 125 ms it was at 505,295/],
  ['the app does not notice that it slides', 6, /FAIL: a window goes to full screen.*the app did not notice that the Spaces slid/],
  ['the companions stand still for good', 6, /the companions' world did not go on again/],
  ['nothing slides', 4, /not tested: .*did not slide, so this says nothing/],
  ['full screen is refused', 5, /not tested: .*did not go to full screen: made up/],
  ['the first change ends it', 1, /FAIL: a window goes to full screen.*left their own Space \(made up\)/],
  ['another step fails later', 1, /left their own Space \(made up\)/],
  ['Mission Control does not open', 7, /not tested: .*Mission Control did not open/],
  ['Mission Control counts as one', 7, /FAIL: Mission Control: .*the app took it for Spaces that slide/],
  ['it is never hidden', 6, /FAIL: show desktop: the same: it stayed/],
  ['it takes long to go', 6, /it was still there for 700 ms/],
  ['one never comes back', 1, /it did not come back/],
  ['the app hides it there, too', 1, /the app said "overview", which is only for its own Space/],
  ['Mission Control leaves an ordinary one there', 0, null],
  ['Mission Control leaves it there only without that Space', 1, /FAIL: without "Also in full screen".*in Mission Control it is gone, and without that Space it is there/],
  ['every display stands still', 1, /FAIL: a second display.*the companions on another display stood still as well/],
  ['a moved window counts as one', 1, /FAIL: a window that somebody moves.*the app took it for one/],
  ['no window can be moved', 1, /not tested: a window that somebody moves.*the window did not move/],
  ['no key can be pressed', 1, /not tested: .*by the keyboard.*made up/],
  ['the keys go nowhere', 1, /not tested: .*by the keyboard.*did not slide, so this says nothing/],
  ['Stage Manager has a window like that', 1, /FAIL: with Stage Manager.*the overlay was not there all the time/],
  ['there can be no second display', 1, /not tested: a second display.*made up/],
  ['the second display has no overlay', 1, /FAIL: a second display.*there are 1 overlays on the screen, not 2/],
  ['the overlay goes with the Dock', 1, /FAIL: the Dock ends.*there are 0 overlays on the screen, not 1/],
  ['the Dock is deaf after its restart', 1, /not tested: the Dock ends.*made up/],
  ['a window stays behind', 1, /1 windows of the app are still on the screen/],
  ['there is no room', 6, /not tested: a window goes to full screen.*one finds no place on floor; two finds no place on win:2a/],
  ['nothing is heard of the companions while it slides', 4, /not tested: a window goes to full screen.*to full screen: nothing was heard of the companions meanwhile/],
  ['the companions are heard of only after it slid', 4, /not tested: a window goes to full screen.*to full screen: nothing was heard of the companions meanwhile/],
  ['it stays in full screen with the switch off, too', 2, /FAIL: the same with "Also in full screen" off: it stayed in full screen.*\nFAIL: without "Also in full screen".*it stayed in full screen/s],
  ['the windows cannot be counted after Quit', 1, /not tested: after Quit.*the system listed no windows/],
  ['its Space stays behind', 1, /FAIL: after Quit.*its Space \(number 39\) is still there/],
  ['its Space cannot be told', 1, /not tested: after Quit.*which Space was its own could not be told/],
  ['nobody can say which Spaces there are', 1, /not tested: after Quit.*which Space was its own could not be told/],
  ['the screen saver does not come', 1, /not tested: the screen saver.*the saver did not come/],
  ['the screen saver does not go', 1, /not tested: the screen saver.*the saver did not go/],
  ['the overlay stays under the screen saver', 1, /FAIL: the screen saver.*it stayed/],
  ['it does not come back after the screen saver', 1, /FAIL: the screen saver.*it did not come back/],
]) test(`a run in which ${wrong}: ${count ? 'it is noticed' : 'that alone is no fault'}`, async () => {
  const problems = failed(await desktop([wrong]).play());
  assert.ok(count ? problems.length >= count : !problems.length, problems.join('\n') || 'nothing was noticed');
  if (says) assert.match(problems.join('\n'), says);
});
