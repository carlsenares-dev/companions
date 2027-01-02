// The check of the overlays' own Space (live/own-space.mjs): what is made of the looks at the window list (live/spaces.mjs), and all of it
// played on a made-up desktop, where everything is as it should be but for one thing.   node --test desktop/tests/live-own-space.test.mjs
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Log } from './live/log.mjs';
import { awayAndBack, closely, inWords, isStill, ownSpace, pathOf, seenIn, signsIn, slid, stirred, wayOf } from './live/spaces.mjs';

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

// ---------- a made-up desktop ----------
// `wrong`: what is different from how it should be. Everything on the screen is noted whenever it changes, and the looks come from that.
function desktop(wrong = []) {
  const is = what => wrong.includes(what), due = [];
  let time = 0, order = 0;
  const at = (ms, fn) => { due.push({ t: time + ms, n: ++order, fn }); due.sort((a, b) => a.t - b.t || a.n - b.n); };
  async function sleep(ms) {
    const end = time + ms;
    while (due.length && due[0].t <= end) { const next = due.shift(); time = next.t; next.fn(); note(); }
    time = end;
  }
  const ticks = () => Math.round((time + 5000) * 1e6);

  const app = { pid: 9, exit: null, log: Object.assign(new Log('none'), { read() { return this.entries.length; } }) };
  const say = entry => app.log.entries.push({ t: time, qpc: ticks(), ...entry });
  let own = !is('the app has no Space of its own'), over = true, overlays = [1], full = false, aside = false, stage = false, sliding = false, next = 40, changes = 0;
  const away = new Set(), shift = { windows: 0, overlay: 0 }, tests = new Map(), signs = new Set();
  const history = [];
  function note() {
    const gone = (full && !sliding) || aside;
    history.push({ t: time,
      app: app.exit && !is('a window stays behind') ? [] : overlays.filter(n => !away.has(n)).map(n => [n, 21, n === 1 ? shift.overlay : -1280, 0, 1000, 700]),
      test: [...tests].filter(([id, frame]) => (frame.isFull ? full || sliding : !gone)).map(([id, { x, y, width, height }]) => [id, 0, x + shift.windows, y, width, height]),
      system: [['Dock', 20, 0, 0, 1000, 700], ...(stage && is('Stage Manager has a window like that') ? [['WindowManager', 19, 0, 0, 1000, 700]] : []), ...[...signs].map(layer => ['WindowManager', layer, 0, 0, 1000, 700])], any: true });
  }
  const inOwn = () => own && over;
  const where = () => say({ kind: 'where', overlay: 'overlay-1', paused: away.has(1) || is('the page stays paused'), companions: ['one', 'two', 'three'].map((id, i) => ({ id, shown: true, on: places[i], owner: places[i].split(':').slice(0, 2).join(':'), moving: false, x: 100 * i, y: 300, outside: 0 })) });
  const places = ['floor', 'floor', 'floor'];

  // A Space slides away with what is in it, twenty steps in half a second, and another one is there.
  function slides(into) {
    for (let i = 1; i <= 20; i++) at(100 + i * 25, () => {
      const far = into ? -55 * i : -55 * (20 - i), goes = !inOwn() || is('the overlay slides along');
      sliding = true;
      if (!is('nothing slides')) shift.windows = far;
      if (goes) shift.overlay = far;
      if (i === 10 && is('the overlay blinks')) away.add(1);
      if (i === 11 && is('the overlay blinks')) away.delete(1);
      if (i < 20) return;
      full = into;
      sliding = false;
      Object.assign(shift, { windows: 0, overlay: 0 });
      if (!over) { if (into) away.add(1); else away.delete(1); }
      if (into && is('the first change ends it') && own) { own = false; say({ kind: 'own_space', on: false, why: 'made up' }); }
      where();
    });
  }
  const windows = {
    pid: 3,
    async open(frame) { const id = ++next; tests.set(id, frame); note(); return { id, key: `win:${id.toString(16)}`, frame }; },
    async fullScreen(w) {
      if (is('full screen is refused')) return { full: false, why: 'made up' };
      const into = !full;
      tests.get(w.id).isFull = true;
      slides(into);
      await sleep(700);
      if (!into) tests.get(w.id).isFull = false;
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
      if (opens && is('it is never hidden') && inOwn()) return said;
      at(ends, () => { for (const n of overlays) if (opens) away.add(n); else if (!(is('one never comes back') && changes > 2)) away.delete(n); if (inOwn() || is('the app hides it there, too')) say({ kind: 'overview', overlay: 'overlay-1', on: opens }); });
      return said;
    },
    async display(on) {
      if (is('there can be no second display')) throw new Error('made up');
      at(300, () => { overlays = on && !is('the second display has no overlay') ? [1, 2] : [1]; });
    },
  };
  const filmed = [];
  const films = { async start() {}, async end(name) { filmed.push(name); return 'a film'; } };

  app.command = (...what) => at(50, () => {
    for (const { do: does, on, id, to } of what) {
      say({ kind: 'command', line: JSON.stringify({ do: does }) });
      if (does === 'openSettings') { say({ kind: 'panel', window: 'win:5' }); say({ kind: 'panel', cast: [] }); }
      if (does === 'closeSettings') say({ kind: 'panel', closed: true });
      if (does === 'press') { say({ kind: 'settings_did', does, done: true }); if (on === 'fullscreen') { over = !over; say({ kind: 'over_full_screen', on: over }); } }
      if (does === 'go') { places[['one', 'two', 'three'].indexOf(id)] = to === 'floor' ? to : `${to}:top`; say({ kind: 'go', id, to, found: !is('there is no room') }); where(); }
      if (does === 'quit') { say({ kind: 'quit' }); app.exit = { code: 0, why: 'exit code 0' }; }
    }
  });
  at(200, () => { say({ kind: 'own_space', on: own, ...(!own && { why: 'made up' }) }); say({ kind: 'overlay', overlay: 'overlay-1', primary: true }); say({ kind: 'started' }); where(); });
  if (is('another step fails later')) at(60000, () => { own = false; say({ kind: 'own_space', on: false, why: 'made up' }); });
  return { filmed, play: async () => {
    const told = { results: [], ways: [] };
    await ownSpace({ app, ids: ['one', 'two', 'three'], windows, helper, films, work: { x: 0, y: 25, width: 1000, height: 600 }, clock: { now: () => time, sleep }, told });
    return told;
  } };
}
const failed = ({ results }) => results.filter(one => one.status !== 'pass').map(({ name, status, detail }) => `${status}: ${name}: ${detail}`);

test('everything as it should be: each check passes and says what was seen', async () => {
  const its = desktop(), told = await its.play();
  assert.deepEqual(failed(told), []);
  assert.equal(told.results.length, 12);
  assert.deepEqual(its.filmed, ['full-screen-into', 'full-screen-back', 'mission-control']);
  const seen = told.results.map(one => one.detail).join('\n');
  assert.match(seen, /the other window went from x -\d+ to 540/);
  assert.match(seen, /gone after 300 ms \(the windows moved after 40 ms\), back 200 ms after its end; windows of the system: WindowManager at layer 19, 0,0 1000 x 700: 60 to \d+ ms/);
  assert.match(seen, /gone after 300 and 300 ms/, 'both of two displays');
  assert.deepEqual([...new Set(told.ways.map(one => one.id))], ['one', 'two', 'three']);
  assert.ok(told.ways.every(one => one.way.length));
});

// What is wrong, how many checks have to notice it, and what one of them says.
for (const [wrong, count, says] of [
  ['the app has no Space of its own', 4, /does not: made up/],
  ['the overlay slides along', 4, /FAIL: a window goes to full screen.*the overlay went from x -1045 to 0/],
  ['the overlay blinks', 4, /was missing in 5 of \d+ looks/],
  ['the page stays paused', 4, /the overlay is paused/],
  ['nothing slides', 4, /not tested: .*did not slide, so this says nothing/],
  ['full screen is refused', 5, /not tested: .*did not go to full screen: made up/],
  ['the first change ends it', 1, /FAIL: a window goes to full screen.*left their own Space \(made up\)/],
  ['another step fails later', 1, /left their own Space \(made up\)/],
  ['Mission Control does not open', 7, /not tested: .*Mission Control did not open/],
  ['it is never hidden', 6, /FAIL: show desktop: the same: it stayed/],
  ['it takes long to go', 6, /it was still there for 700 ms/],
  ['one never comes back', 1, /it did not come back/],
  ['the app hides it there, too', 1, /which macOS does by itself there/],
  ['Stage Manager has a window like that', 1, /FAIL: with Stage Manager.*the overlay was not there all the time/],
  ['there can be no second display', 1, /not tested: a second display.*made up/],
  ['the second display has no overlay', 1, /FAIL: a second display.*there are 1 overlays on the screen, not 2/],
  ['a window stays behind', 1, /1 windows of the app are still on the screen/],
  ['there is no room', 0, null],
]) test(`a run in which ${wrong}: ${count ? 'it is noticed' : 'that alone is no fault'}`, async () => {
  const problems = failed(await desktop([wrong]).play());
  assert.ok(count ? problems.length >= count : !problems.length, problems.join('\n') || 'nothing was noticed');
  if (says) assert.match(problems.join('\n'), says);
});
