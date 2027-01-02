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
const rests = id => page.runtime.inspect.cast.some(me => me.design.id === id && me.idle && !me.moving);
const held = () => page.runtime.inspect.cast.filter(me => me.held).map(me => me.design.id);
// From now on the app's answers to signs of life are kept back, each as it was true when the page asked. In their order:
function keepsBack(app) {
  const kept = [];
  app.hears.page_alive = () => { const truth = structuredClone(app.truth); return new Promise(ok => { kept.push(() => ok(truth)); }); };
  return kept;
}
async function letsCome(kept) { for (const answer of kept.splice(0)) { answer(); await page.goes(50); } }
// Whether that one is ever to be seen from now on.
function watched(id) {
  let seen = false;
  page.runtime.on('frame', () => { seen ||= page.runtime.inspect.cast.some(me => me.design.id === id); });
  return () => seen;
}

test('only what is another way twice in a row is set right, and only once', () => {
  const own = { cast: ['a', 'b'], unsure: [], trips: [4], grab: 9, stretch: 2 }, did = [];
  const truth = { cast: ['b', 'c'], trip: null, grab: null, paused: false, stretch: 3 };
  const mend = Object.fromEntries(['runs', 'stays', 'letsGo', 'appear', 'vanish'].map(what => [what, about => did.push([what, about])]));
  const asks = createAgreement({ here: () => structuredClone(own), mend }), hears = answer => asks()(answer);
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
  // Of whom something waits for its turn, that one is neither missing nor too much. Paused is paused, in whatever stretch.
  did.length = 0;
  Object.assign(own, { unsure: ['a'], trips: [], grab: null, stretch: null });
  for (let i = 0; i < 2; i++) hears({ ...truth, paused: true });
  assert.deepEqual(did, [['appear', 'c']]);
  did.length = 0;
  Object.assign(own, { unsure: ['a', 'c'] });
  for (let i = 0; i < 3; i++) hears({ ...truth, paused: true });
  assert.deepEqual(did, []);
  // Two that it asked for at once are one: both can be from before something happened here.
  Object.assign(own, { cast: ['b'], unsure: [] });
  const [first, second, third] = [asks(), asks(), asks()], now = { ...truth, paused: true };
  second(now); third(now); first(now);
  assert.deepEqual(did, []);
  hears(now);
  assert.deepEqual(did, [['appear', 'c']]);
});

for (const id of ['bit', 'duck']) test(`nobody sets off after a pause that came while a design loaded: ${id}`, async () => {
  const app = await opened(['bit']);
  const loaded = page.slow('duck');
  app.truth.cast = ['bit', 'duck'];
  page.tell({ type: 'appear', id: 'duck' });
  page.tell({ type: 'wander', id, side: 'right', question: 1, room: false });
  await page.goes(200);
  page.tell({ type: 'pause' });
  page.tell({ type: 'resume', stretch: 1 });
  app.truth.stretch = 1;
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

test('no answer from before, and nothing else, wakes a page that has been replaced', async () => {
  const app = await opened(['bit']);
  const kept = keepsBack(app);
  await page.goes(2100);
  assert.ok(kept.length >= 2);
  app.hears.page_alive = () => Promise.reject('overlay-0 is not an overlay');
  await page.goes(1100);
  assert.ok(page.hidden());
  await letsCome(kept);
  await page.goes(SECOND);
  assert.ok(page.hidden());
  page.tell({ type: 'resume', stretch: 1 });
  let drawn = 0;
  page.runtime.on('drawn', () => { drawn++; });
  page.asked.length = 0;
  await page.goes(MINUTE);
  assert.deepEqual([page.hidden(), drawn, page.asked], [true, 0, []]);
});

test('answers from before somebody set off do not stop them', async () => {
  const app = await opened(['bit']);
  const kept = keepsBack(app);
  await page.goes(2100);
  app.truth.trip = 1;
  page.tell({ type: 'wander', id: 'bit', side: 'right', question: 1, room: false });
  await page.goes(500);
  assert.ok(walks('bit') && kept.length >= 2);
  await letsCome(kept);
  await page.goes(500);
  assert.ok(walks('bit'));
  assert.deepEqual([page.said('wandered'), page.setRight()], [[], []]);
});

test('answers from before somebody came here in the hand do not take them out of it', async () => {
  const app = await opened(['bit']);
  const kept = keepsBack(app);
  await page.goes(2100);
  Object.assign(app.truth, { cast: ['bit', 'duck'], grab: 77 });
  page.tell({ type: 'hold', id: 'duck', x: 400, y: 300, grab: 77, turn: 1 });
  await page.until(() => held().length, 'the duck');
  await letsCome(kept);
  await page.goes(500);
  assert.deepEqual([held(), page.setRight()], [['duck'], []]);
});

test('who went away does not come back while the app may not have heard of it yet', async () => {
  const app = await opened(['bit']);
  let heard = null;
  app.truth.trip = 1;
  app.hears.wandered = () => new Promise(ok => { heard = ok; });
  page.tell({ type: 'wander', id: 'bit', side: 'right', question: 1, room: false });
  for (let i = 0; i < 120 && !heard; i++) await page.goes(500);
  await page.goes(5 * SECOND);
  assert.deepEqual(page.cast(), []);
  Object.assign(app.truth, { cast: [], trip: null });
  heard(null);
  await page.goes(5 * SECOND);
  assert.deepEqual([page.cast(), page.setRight()], [[], []]);
  // The same again, and no answer ever comes to that.
  app.truth.cast = ['bit'];
  page.tell({ type: 'arrive', id: 'bit', side: 'right', at: 0.5 });
  await page.goes(8 * SECOND);
  for (let i = 0; i < 120 && !rests('bit'); i++) await page.goes(500);   // (whoever is under way already says no)
  app.truth.trip = 2;
  heard = null;
  page.tell({ type: 'wander', id: 'bit', side: 'right', question: 2, room: false });
  for (let i = 0; i < 120 && !heard; i++) await page.goes(500);
  assert.deepEqual(page.cast(), []);
  await page.goes(13 * SECOND);
  assert.deepEqual([page.cast(), page.setRight()], [['bit'], [['appear', 'bit']]]);
});

const COMING = { appear: {}, arrive: { side: 'right', at: 0.5 }, hold: { x: 400, y: 300, grab: 77, turn: 1 }, 'nothing was said': null };
for (const [type, more] of Object.entries(COMING)) test(`who was taken off while the design loaded is never seen, though the page did not hear of it: ${type}`, async () => {
  const app = await opened(['bit']);
  const loaded = page.slow('duck'), seen = watched('duck');
  app.truth.cast = ['bit', 'duck'];
  if (more) page.tell({ type, id: 'duck', ...more });
  const kept = keepsBack(app);                                 // (one answer from then comes last of all)
  await page.goes(1100);
  delete app.hears.page_alive;
  await page.goes(3 * SECOND);
  app.truth.cast = ['bit'];
  await page.goes(2 * SECOND);
  await letsCome(kept);
  loaded();
  await page.until(() => page.runtime.isReady('duck'), 'the duck');
  await page.goes(5 * SECOND);
  assert.ok(!seen());
  assert.deepEqual(page.setRight(), more ? [] : [['appear', 'duck']]);
  // And the next time it is.
  app.truth.cast = ['bit', 'duck'];
  page.tell({ type: 'appear', id: 'duck' });
  await page.goes(SECOND);
  assert.ok(seen());
});

test('a design that never loads holds up nobody else', async () => {
  const app = await opened(['bit']);
  page.slow('duck');
  app.truth.cast = ['bit', 'duck', 'snail'];
  page.tell({ type: 'appear', id: 'duck' });
  page.tell({ type: 'arrive', id: 'snail', side: 'right', at: 0.5 });
  await page.until(() => page.cast().includes('snail'), 'the snail');
  // And what got lost is made up for.
  app.truth.cast = ['bee', 'duck', 'snail'];
  await page.goes(2100);
  await page.until(() => page.cast().includes('bee'), 'the bee');
  assert.deepEqual(page.cast(), ['bee', 'snail']);
  assert.deepEqual(page.setRight(), [['appear', 'bee'], ['vanish', 'bit']]);
});

test('however much goes on, what got lost is made up for in the same time', async () => {
  const app = await opened(['bit', 'bee']);
  // With each answer on its way somebody else comes or goes.
  app.hears.page_alive = () => new Promise(ok => {
    const truth = structuredClone(app.truth);
    setTimeout(() => {
      const there = app.truth.cast.includes('duck');
      app.truth.cast = there ? app.truth.cast.filter(id => id !== 'duck') : [...app.truth.cast, 'duck'];
      page.tell({ type: there ? 'vanish' : 'appear', id: 'duck' });
    }, 150);
    setTimeout(() => ok(truth), 300);
  });
  await page.goes(10 * SECOND);
  assert.deepEqual(page.setRight(), []);
  app.truth.cast = app.truth.cast.filter(id => id !== 'bee');
  await page.goes(2600);
  assert.ok(!page.cast().includes('bee'));
  assert.deepEqual(page.setRight(), [['vanish', 'bee']]);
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
// under way is over and the page has had two answers, it has whom the app says. Without `loses` nothing gets lost and the page hears everything
// at once: only what it says itself and the answers to that take their time, and overtake each other.
const EVERYBODY = ['bit', 'duck', 'bee', 'snail'];
async function aWhile(seed, { loses = true } = {}) {
  const random = randomFrom(seedOf(`agree ${seed}`)), chance = share => random() < share, one = list => list[Math.floor(random() * list.length)];
  const where = new Map([['bit', 'here'], ['duck', 'there']]), app = { trip: null, grab: null, paused: false, stretch: 0 }, calledOff = new Set();
  let questions = 0, grabs = 0, lossy = loses, slow = true, answered = 0, due = 0;
  const at = place => [...where].filter(([, on]) => on === place).map(([id]) => id).sort();
  const late = () => (slow ? 4 * SECOND * random() * random() : 0), sleep = ms => new Promise(ok => { setTimeout(ok, ms); });
  // To the page, in order. From it, each on its own.
  const tell = event => {
    if (!loses) { page.tell(event); return; }
    if (lossy && chance(0.2)) return;
    due = Math.max(due, page.now() + late());
    setTimeout(() => page.tell(event), due - page.now());
  };
  const gets = {
    page_alive: () => ({ cast: at('here'), trip: app.trip?.question ?? null, grab: app.grab?.number ?? null, paused: app.paused, stretch: app.stretch }),
    wandered({ id, question, gone }) {
      if (app.trip?.question !== question || where.get(id) !== 'here') { if (gone) calledOff.add(id); return; }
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
    if (chance(0.4)) await sleep(late());
    const answer = gets[command](args) ?? null;
    if (lossy && chance(0.1)) return nowhere();
    if (chance(0.4)) await sleep(late());
    if (command === 'page_alive') answered++;
    return answer;
  } });
  const loads = new Map(EVERYBODY.slice(1).filter(() => chance(0.5)).map(id => [id, page.slow(id)]));
  const load = id => { loads.get(id)?.(); loads.delete(id); };
  const ends = () => { const { grab } = app; app.grab = null; if (grab) tell({ type: 'release', grab: grab.number, x: 300, y: 300 }); };
  const callsOff = () => { if (app.trip) calledOff.add(app.trip.question); app.trip = null; };
  const leaves = id => { if (app.trip?.id === id) callsOff(); if (app.grab?.id === id) app.grab = null; };
  const pauses = on => {
    if (app.paused === on) return;
    app.paused = on;
    if (on) { app.stretch++; callsOff(); ends(); tell({ type: 'pause' }); } else tell({ type: 'resume', stretch: app.stretch });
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
    () => { if (!loses) return; app.trip = null; ends(); for (const id of at('here')) where.set(id, 'there'); },
  ];
  for (let s = 0; s < 90; s++) {
    if (chance(0.5)) one(something)();
    if (loses && app.trip && chance(0.03)) app.trip = null;     // (it took too long)
    await page.goes(SECOND, 50);
  }
  const whileAway = page.setRight();
  lossy = slow = false; app.trip = null; ends(); pauses(chance(0.2));
  for (const id of [...loads.keys()]) load(id);
  await page.goes(12 * SECOND, 50);                             // (what was late gets there, those who come have loaded, and what was never answered counts as lost)
  const before = answered;
  while (answered < before + 2) await page.goes(100, 50);
  await page.until(() => page.cast().join() === at('here').join(), `${at('here')} instead of ${page.cast()}`);
  assert.equal(page.hidden(), app.paused);
  assert.equal(page.runtime.inspect.cast.length, where.size - at('there').length, 'each of them once, and nobody else');
  assert.ok(!page.runtime.inspect.cast.some(me => me.held));
  const unexpected = page.errors.filter(e => e.source !== 'overlay');
  assert.deepEqual(unexpected, []);
  // (Somebody can be on the way still when that is called off, or gone already. They are to stay, or to come back.)
  const right = loses ? page.setRight() : whileAway.filter(([what, about]) => !(['appear', 'stays'].includes(what) && calledOff.has(about)));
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

test('as long as nothing gets lost nothing is set right, however late and in whatever order the answers come', async () => {
  for (let seed = 1; seed <= 30; seed++) {
    let right;
    try { right = await aWhile(seed, { loses: false }); } catch (e) { throw new Error(`run ${seed}: ${e.message}`, { cause: e }); }
    assert.deepEqual(right, [], `run ${seed}`);
  }
});
