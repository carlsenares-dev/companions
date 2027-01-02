// How an overlay's page comes to agree with the app (app/agree.js): whatever got lost between them or came too late, who is on the page,
// whether somebody goes, what is in the hand and whether it is paused are soon what the app says. The real page on a pretend clock, with a
// stand-in for the app.   node --test desktop/tests/agree.test.mjs
import test, { afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { openPage } from './page-in-node.mjs';
import { randomFrom, seedOf } from '../../preview/gallery/random.js';
import { createAgreement } from '../app/agree.js';

const SECOND = 1000, MINUTE = 60 * SECOND;
let page = null;
afterEach(async () => { await page?.close(); page = null; });

// A page with them on it, and an app that answers each sign of life with `app.truth`. `app.hears` has what it does with anything else.
async function opened(companions, { truth = {}, ...config } = {}) {
  const app = { truth: { cast: companions, trip: null, grab: null, paused: false, stretch: 0, ...truth }, hears: {} };
  page = await openPage({ companions, ...config, answers: (command, args) => app.hears[command]?.(args) ?? (command === 'page_alive' ? structuredClone(app.truth) : null) });
  await page.until(() => page.cast().length === companions.length, 'those it begins with');
  await page.goes(5 * SECOND);
  assert.deepEqual([page.errors, page.setRight()], [[], []]);
  return app;
}
const walks = id => page.runtime.inspect.cast.some(me => me.design.id === id && me.moving);

test('only what is another way twice in a row is set right, and only once', () => {
  const own = { cast: ['a', 'b'], trips: [4], grab: 9, stretch: 2 }, did = [];
  const truth = { cast: ['b', 'c'], trip: null, grab: null, paused: false, stretch: 3 };
  const mend = Object.fromEntries(['runs', 'stays', 'letsGo', 'appear', 'vanish'].map(what => [what, about => did.push([what, about])]));
  const hears = createAgreement({ here: () => own, mend });
  const all = [['runs', 3], ['stays', 4], ['letsGo', 9], ['appear', 'c'], ['vanish', 'a']];
  hears(truth);
  assert.deepEqual(did, []);
  hears({ ...truth, trip: 4 });                                // (that one still goes by this answer)
  assert.deepEqual(did, all.filter(([what]) => what !== 'stays'));
  did.length = 0;
  hears(truth);
  assert.deepEqual(did, []);
  hears(truth);
  assert.deepEqual(did, all);
  // While something waits for its turn nobody is missing and nobody is too much. Paused is paused, in whatever stretch.
  did.length = 0;
  Object.assign(own, { cast: null, trips: [], grab: null, stretch: null });
  for (let i = 0; i < 3; i++) hears({ ...truth, paused: true });
  assert.deepEqual(did, []);
});

test('nobody sets off after a pause that came while the question waited behind a design', async () => {
  const app = await opened(['bit']);
  const loaded = page.slow('duck');
  page.tell({ type: 'appear', id: 'duck' });
  page.tell({ type: 'wander', id: 'bit', side: 'right', question: 1, room: false });
  await page.goes(200);
  page.tell({ type: 'pause' });
  page.tell({ type: 'resume', stretch: 1 });
  Object.assign(app.truth, { cast: ['bit', 'duck'], stretch: 1 });
  await page.goes(200);
  loaded();
  await page.until(() => page.cast().includes('duck'), 'the duck');
  await page.goes(MINUTE);
  assert.deepEqual(page.said('wandered').map(({ question, gone }) => [question, gone]), [[1, false]]);
  assert.deepEqual(page.cast(), ['bit', 'duck']);
  assert.deepEqual(page.setRight(), []);
});

test('who is on the way out stays when the app waits for it no more', async () => {
  const app = await opened(['bit']);
  app.truth.trip = 1;
  page.tell({ type: 'wander', id: 'bit', side: 'right', question: 1, room: false });
  await page.goes(1500);
  assert.ok(walks('bit'));
  app.truth.trip = null;                                       // (it took too long)
  await page.goes(2100);
  assert.deepEqual(page.said('wandered').map(({ question, gone }) => [question, gone]), [[1, false]]);
  await page.goes(MINUTE);
  assert.deepEqual(page.cast(), ['bit']);
  assert.deepEqual(page.setRight(), [['stays', 1]]);
});

test('who went away comes back when the app never heard of it', async () => {
  const app = await opened(['bit']);
  app.truth.trip = 1;
  app.hears.wandered = () => { throw new Error('the message got lost'); };
  page.tell({ type: 'wander', id: 'bit', side: 'right', question: 1, room: false });
  for (let i = 0; i < 120 && page.cast().length; i++) await page.goes(500);
  assert.deepEqual([page.cast(), page.said('wandered').map(a => a.gone)], [[], [true]]);
  await page.goes(2500);
  assert.deepEqual(page.cast(), ['bit']);
  await page.goes(5 * SECOND);
  assert.ok(page.runtime.inspect.cast[0].alpha > 0 && !page.hidden());
  assert.deepEqual(page.setRight(), [['appear', 'bit']]);
  assert.equal(page.errors.splice(0).length, 1, 'and the page says that it was not heard');
});

test('a page that was silent and goes on shows who is there by now, and alone everybody', async () => {
  const app = await opened(['bit', 'duck']);
  await page.goes(5 * SECOND);
  assert.deepEqual(page.cast(), ['bit', 'duck']);
  // Meanwhile one went to another monitor, and somebody was brought here.
  app.truth.cast = ['duck', 'bee'];
  await page.goes(2100);
  await page.until(() => page.cast().length === 2, 'the other one');
  assert.deepEqual(page.cast(), ['bee', 'duck']);
  app.truth.cast = [];
  await page.goes(2100);
  assert.deepEqual(page.cast(), []);
});

test('a page that has been replaced shows nobody, takes no clicks and asks for nothing more', async () => {
  const app = await opened(['bit']);
  app.hears.page_alive = () => Promise.reject('overlay-0 is not an overlay');
  let drawn = 0;
  page.runtime.on('drawn', () => { drawn++; });
  await page.goes(2 * SECOND);
  assert.ok(page.hidden());
  drawn = page.asked.length = 0;
  await page.goes(MINUTE);
  assert.deepEqual([drawn, page.asked, page.errors], [0, [], []]);
});

test('a pause or its end that got lost is made up for, whatever was on its way', async () => {
  const app = await opened(['bit']);
  Object.assign(app.truth, { paused: true, stretch: 1 });
  await page.goes(2100);
  assert.ok(page.hidden());
  app.truth.paused = false;
  await page.goes(2100);
  assert.ok(!page.hidden());
  // One that is over already, with somebody on the way.
  app.truth.trip = 1;
  page.tell({ type: 'wander', id: 'bit', side: 'right', question: 1, room: false });
  await page.goes(1100);
  assert.ok(walks('bit'));
  Object.assign(app.truth, { trip: null, stretch: 2 });
  await page.goes(2100);
  assert.deepEqual(page.said('wandered').map(a => a.gone), [false]);
  assert.ok(page.said('set_hit_regions').some(a => a.stretch === 2), 'and its clicks count again');
  assert.deepEqual(page.setRight(), [['runs', null], ['runs', 1], ['runs', 2], ['stays', 1]]);
});

test('an answer that never comes, or after a newer one, keeps nothing back', async () => {
  const app = await opened(['bit']);
  let lost = true, late = null;
  app.hears.page_alive = () => (lost ? new Promise(ok => { late ??= ok; }) : structuredClone(app.truth));
  await page.goes(3 * SECOND);
  lost = false;
  app.truth.cast = ['bit', 'duck'];
  await page.goes(2100);
  await page.until(() => page.cast().length === 2, 'the other one');
  late({ ...app.truth, cast: [] });
  await page.goes(3 * SECOND);
  assert.deepEqual(page.cast(), ['bit', 'duck']);
});

test('one that is still in the hand here, though it is over, is let go', async () => {
  const app = await opened(['bit']);
  Object.assign(app.truth, { cast: ['bit', 'duck'], grab: 77 });
  page.tell({ type: 'hold', id: 'duck', x: 400, y: 300, grab: 77, turn: 1 });
  await page.until(() => page.cast().includes('duck'), 'the duck');
  await page.goes(5 * SECOND);
  const held = () => page.runtime.inspect.cast.filter(me => me.held).map(me => me.design.id);
  assert.deepEqual([held(), page.setRight()], [['duck'], []]);
  app.truth.grab = null;
  await page.goes(2100);
  assert.deepEqual(held(), []);
  assert.deepEqual(page.setRight(), [['letsGo', 77]]);
  await page.goes(5 * SECOND);
  assert.deepEqual(page.cast(), ['bit', 'duck']);
});

test('what is chosen in the menu meanwhile counts, and a visitor is not taken off', async () => {
  const app = await opened(['bit']);
  // Somebody is missing here, and takes long to load. By then it isn't wanted any more.
  const loaded = page.slow('duck');
  app.truth.cast = ['bit', 'duck'];
  await page.goes(4 * SECOND);
  assert.deepEqual(page.setRight(), [['appear', 'duck']]);
  page.tell({ type: 'vanish', id: 'duck' });
  app.truth.cast = ['bit'];
  await page.goes(4 * SECOND);
  loaded();
  await page.until(() => page.runtime.isReady('duck'), 'the duck');
  await page.goes(3 * SECOND);
  assert.deepEqual(page.cast(), ['bit']);
  // One comes for a Show me: the app doesn't name it.
  page.tell({ type: 'showMe', ticket: 1, id: 'duck', key: 'dance.wave', with: null, elsewhere: [] });
  await page.goes(4 * SECOND);
  assert.ok(page.runtime.inspect.cast.some(me => me.design.id === 'duck'));
  for (let i = 0; i < 60 && !page.said('shown').length; i++) await page.goes(SECOND);
  assert.deepEqual(page.said('shown').map(a => a.played), [true]);
  assert.deepEqual(page.setRight(), [['appear', 'duck']]);
});

test('one whose design can not be had is named to the app once, and not tried again and again', async () => {
  const app = await opened(['bit']);
  app.hears.failed = ({ id }) => { app.truth.cast = app.truth.cast.filter(one => one !== id); return null; };
  page.slow('duck')(new Error('no such file'));
  const gone = page.slow('duck');
  app.truth.cast = ['bit', 'duck'];
  page.tell({ type: 'appear', id: 'duck' });
  await page.goes(200);
  gone(new Error('no such file'));
  await page.until(() => page.said('failed').length, 'that it failed');
  await page.goes(10 * SECOND);
  assert.deepEqual(page.said('failed').map(({ id, page: number, last }) => [id, number === page.number, last]), [['duck', true, false]]);
  assert.deepEqual(page.errors.splice(0).map(e => e.message), ['load-failed']);
  assert.deepEqual(page.cast(), ['bit']);
});

test('a companion of the person whose file is still to come is waited for', async () => {
  const app = await opened(['bit']);
  app.truth.cast = ['bit', 'my-late00000001'];
  page.tell({ type: 'appear', id: 'my-late00000001' });
  await page.goes(10 * SECOND);
  assert.deepEqual([page.cast(), page.setRight(), page.said('failed')], [['bit'], [], []]);
  page.errors.length = 0;
});

// ---------- snow on a page with nobody ----------
const SNOW = { weather: 'snow', 'weather.often': 'always', 'weather.bottom': 'false' };
const idle = (ms, active = false) => page.tell({ type: 'idle', ms, active, worked: ms });

// An empty page while it snows all the time, somebody is at the computer and then goes. There is no edge here for snow to lie on.
async function deserted() {
  await opened([], { store: SNOW });
  const flakes = () => page.runtime.inspect.weatherCounts()?.flakes ?? 0;
  idle(0);
  await page.goes(10 * SECOND);
  assert.ok(flakes() > 0 && page.said('page_alive').at(-1).draws);
  for (let s = 0; s < 120; s++) { idle(10 * MINUTE + s * SECOND); await page.goes(SECOND, 50); }
  assert.equal(flakes(), 0);
  return flakes;
}

test('snow that waits for somebody to be there falls on an empty page again as soon as they are', async () => {
  const flakes = await deserted();
  for (let s = 0; s < 5; s++) { idle(s * 100, true); await page.goes(SECOND); }
  assert.ok(flakes() > 0);
  assert.ok(page.said('page_alive').at(-1).draws);
  assert.deepEqual(page.errors, []);
});

test('an empty page with no snow to be seen on it says that it draws nothing, also while it snows', async () => {
  await deserted();
  assert.equal(page.said('page_alive').at(-1).draws, false);
  assert.deepEqual(page.errors, []);
});

// ---------- whatever happens ----------
// The app and one page for a while: companions come and go, from the menu, on foot and in the hand, and it is paused and runs again. What is
// said gets lost or comes late, some designs take long, and the page is silent for a while. Then nothing gets lost any more. Once what was
// under way is over and the page has had two answers, it has whom the app says.
const EVERYBODY = ['bit', 'duck', 'bee', 'snail'];
async function aWhile(seed) {
  const random = randomFrom(seedOf(`agree ${seed}`)), chance = share => random() < share, one = list => list[Math.floor(random() * list.length)];
  const where = new Map([['bit', 'here'], ['duck', 'there']]), app = { trip: null, grab: null, paused: false, stretch: 0 };
  let questions = 0, grabs = 0, lossy = true, answered = 0, due = 0;
  const at = place => [...where].filter(([, on]) => on === place).map(([id]) => id).sort();
  const late = () => (lossy ? 3 * SECOND * random() * random() : 0), sleep = ms => new Promise(ok => { setTimeout(ok, ms); });
  // To the page, in order. From it, each on its own.
  const tell = event => {
    if (lossy && chance(0.2)) return;
    due = Math.max(due, page.now() + late());
    setTimeout(() => page.tell(event), due - page.now());
  };
  const gets = {
    page_alive: () => ({ cast: at('here'), trip: app.trip?.question ?? null, grab: app.grab?.number ?? null, paused: app.paused, stretch: app.stretch }),
    wandered({ id, question, gone }) {
      if (app.trip?.question !== question || where.get(id) !== 'here') return;
      app.trip = null;
      if (gone) where.set(id, 'there');
    },
    set_capture({ grab, active }) { if (!active && app.grab?.number === grab) app.grab = null; },
    failed({ id }) { assert.fail(`${id} failed`); },
  };
  page = await openPage({ companions: ['bit'], known: EVERYBODY, seed: `page ${seed}`, async answers(command, args) {
    const nowhere = () => (chance(0.5) ? Promise.reject(new Error('lost')) : new Promise(() => {}));
    if (!gets[command]) return null;
    if (lossy && chance(0.15)) return nowhere();
    if (chance(0.3)) await sleep(late());
    const answer = gets[command](args) ?? null;
    if (lossy && chance(0.1)) return nowhere();
    if (chance(0.3)) await sleep(late());
    if (command === 'page_alive') answered++;
    return answer;
  } });
  const loads = new Map(EVERYBODY.slice(1).filter(() => chance(0.5)).map(id => [id, page.slow(id)]));
  const load = id => { loads.get(id)?.(); loads.delete(id); };
  const ends = () => { const { grab } = app; app.grab = null; if (grab) tell({ type: 'release', grab: grab.number, x: 300, y: 300 }); };
  const leaves = id => { if (app.trip?.id === id) app.trip = null; if (app.grab?.id === id) app.grab = null; };
  const pauses = on => {
    if (app.paused === on) return;
    app.paused = on;
    if (on) { app.stretch++; app.trip = null; ends(); tell({ type: 'pause' }); } else tell({ type: 'resume', stretch: app.stretch });
  };
  const something = [
    () => { const id = one(EVERYBODY); if (!where.has(id)) { where.set(id, 'here'); tell({ type: 'appear', id }); } },
    () => { const id = one([...where.keys()]); if (!id) return; if (where.get(id) === 'here') { leaves(id); tell({ type: 'vanish', id }); } where.delete(id); },
    () => { const id = one(at('there')); if (id) { where.set(id, 'here'); tell({ type: 'arrive', id, side: one(['left', 'right', 'top']), at: 0.5 }); } },
    () => { const id = one(at('here')); if (id && !app.trip && !app.paused) { app.trip = { id, question: ++questions, at: page.now() }; tell({ type: 'wander', id, side: one(['left', 'right', 'top']), question: questions, room: chance(0.5) }); } },
    () => pauses(true), () => pauses(false), () => pauses(false), () => { pauses(!app.paused); pauses(!app.paused); },
    // In the hand from another monitor, and on to one.
    () => { const id = one(at('there')); if (!id || app.paused || app.grab) return; where.set(id, 'here'); app.grab = { id, number: 1e6 + ++grabs }; tell({ type: 'hold', id, x: 200 + 800 * random(), y: 300, grab: app.grab.number, turn: 1 }); },
    () => { const { grab } = app; if (!grab) return; leaves(grab.id); where.set(grab.id, 'there'); tell({ type: 'remove', id: grab.id, grab: grab.number }); },
    ends, () => load(one([...loads.keys()])),
    // Nobody waits for the page any more, and it goes on.
    () => { app.trip = null; ends(); for (const id of at('here')) where.set(id, 'there'); },
  ];
  for (let s = 0; s < 90; s++) {
    if (chance(0.5)) one(something)();
    if (app.trip && chance(0.03)) app.trip = null;              // (it took too long)
    await page.goes(SECOND, 50);
  }
  lossy = false; app.trip = null; ends(); pauses(chance(0.2));
  for (const id of [...loads.keys()]) load(id);
  await page.goes(7 * SECOND, 50);                              // (what was late gets there, and those who come have loaded)
  const before = answered;
  while (answered < before + 2) await page.goes(100, 50);
  await page.until(() => page.cast().join() === at('here').join(), `${at('here')} instead of ${page.cast()}`);
  assert.equal(page.hidden(), app.paused);
  assert.equal(page.runtime.inspect.cast.length, where.size - at('there').length, 'each of them once, and nobody else');
  assert.ok(!page.runtime.inspect.cast.some(me => me.held));
  const unexpected = page.errors.filter(e => e.source !== 'overlay');
  assert.deepEqual(unexpected, []);
  const right = page.setRight();
  await page.close(); page = null;
  return right;
}

test('whatever gets lost or comes late, in the end the page has whom the app says', async () => {
  const right = new Set();
  for (let seed = 1; seed <= 30; seed++) {
    try { for (const [what] of await aWhile(seed)) right.add(what); } catch (e) { throw new Error(`run ${seed}: ${e.message}`, { cause: e }); }
  }
  assert.deepEqual([...right].sort(), ['appear', 'letsGo', 'runs', 'stays', 'vanish'], 'and each kind of thing was set right at least once');
});
