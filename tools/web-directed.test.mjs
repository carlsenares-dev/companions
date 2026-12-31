// What a page's own script has them do at a point or a moment it says (web/directed.js): stand exactly there, go there, and
// dance together. With the real runtime; the page around it is here only what directed.js asks of it.
// (In a browser, with the files of the release build: "a place and a party" in web/check.mjs.)
import test, { afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { startLive, design } from './live-runtime.mjs';
import { loadWanted } from '../engine/abilities.js';
import { duelOn } from '../engine/duel.js';
import * as theGames from '../engine/together.js';
import { createMade } from '../web/made.js';
import { goTo, party, putAt } from '../web/directed.js';
import { createOrders } from '../web/orders.js';
import { request } from '../web/snow-wish.js';
import { sender } from './lib/comes-later.mjs';
import { PLAYED, withRound } from './lib/hostile-designs.mjs';

class Element { constructor(name, left) { Object.assign(this, { name, left, isConnected: true }); } get nodeType() { return 1; } getBoundingClientRect() { return { left: this.left }; } }
globalThis.Element = Element;
const box = new Element('box', 300), other = new Element('other', 700);
document.querySelector = q => { if (q === '#(') throw new Error('bad'); return { '#box': box, '#other': other }[q] ?? null; };
const BOX = { id: 'box:top', kind: 'edge', x1: 310, x2: 690, y: 400, weight: 1 }, OTHER = { id: 'other:top', kind: 'edge', x1: 700, x2: 1000, y: 250, weight: 1 };
const cover = (l, t, r, b) => ({ id: 'cover', z: 9, l, t, r, b });

let live = null;
afterEach(async () => { await live?.stop(); live = null; });
async function start(ids, { surfaces = [BOX, OTHER], options = {}, ...rest } = {}) {
  live = await startLive({ designs: Object.fromEntries([...new Set(['bit', 'clawd', ...ids])].map(id => [id, design(id)])), surfaces, ...rest,
    options: { companions: ids, checkInitialSpots: true, gatherings: 'never', ...options } });
  const { runtime } = live, events = [];
  const page = { runtime, events, emit: (name, e) => events.push([name, e]), world: { startIds: el => [el.name + ':top', el.name + ':h'] },
    dom: { getBoundingClientRect: el => Element.prototype.getBoundingClientRect.call(el) },
    showMe: (id, key, { step, ended }) => runtime.showMe.run(id, key, { step, ended, puff: page.puff }) };
  const orders = createOrders(runtime);
  const put = (id, place) => putAt(page, id, place, orders.next(id));
  return { page, me: id => runtime.inspect.all[id], put, orders };
}
// An order that nothing newer comes after.
const OPEN = new AbortController().signal;
// What a promise came to by now: undefined while it is open.
const watch = promise => { const seen = {}; promise.then(v => { seen.value = v; }, e => { seen.error = e.message; }); return seen; };
const settled = async (promise, most = 900) => { const seen = watch(promise); await live.until(() => 'value' in seen || 'error' in seen, most); return seen; };
// Somebody is on its way now, some steps along it, and nothing has been said yet of whether it got there. (Has it never set off, as when it doesn't have that way, what happens to it then says nothing.)
async function onItsWay(me, seen) {
  assert.ok(await live.until(() => me.moving), 'it has set off');
  await live.step(12);
  assert.deepEqual([me.moving, seen], [true, {}], 'it is on its way');
}
const dancers = () => live.cast.filter(me => me.dancing).map(me => me.design.id);

test('one is put at the very point, standing there from its first frame on, and the promise is about that frame', async () => {
  for (const alive of [true, false]) {
    const { put, me } = await start(['clawd'], { options: { alive } }), frames = [];
    await live.step(60);
    const seen = watch(put('bit', { on: '#box', x: 150 }));
    live.runtime.on('drawn', () => frames.push(live.cast.includes(me('bit')) && [me('bit').x, me('bit').y, me('bit').alpha, me('bit').jump, me('bit').moving]));
    await live.step(40);
    assert.equal(seen.value, true);
    const there = frames.filter(Boolean);
    assert.ok(there.length > 35);
    assert.deepEqual([...new Set(there.map(String))], ['450,400,1,0,false'], 'no trip, no hop, no fade');
    assert.deepEqual(live.changes.filter(c => c.id === 'bit' && c.type === 'onScreen'), [{ type: 'onScreen', id: 'bit', on: true }]);
    assert.deepEqual(live.errors, []);
    await live.stop(); live = null;
  }
});

test('the promise waits for the frame it is drawn in, and says no when it was taken off before that', async () => {
  const { put } = await start(['clawd']);
  live.runtime.pause();
  const seen = watch(put(('bit'), { on: box, x: 150 }));
  await live.step(5);
  assert.deepEqual([seen, live.cast.length], [{}, 2], 'on the page, but nothing is drawn');
  live.runtime.setOnScreen('bit', false);
  live.runtime.resume();
  await live.step(5);
  assert.equal(seen.value, false);
  const again = watch(put('bit', { on: box, x: 150 }));
  live.runtime.resume();
  await live.step(5);
  assert.equal(again.value, true);
  assert.ok(live.runtime.inspect.free(live.all.bit), 'it can go on the page\'s hold right away');
});

test('one that is sent off before its first frame and brought back stays, wherever it is then: that is no longer the page’s order', async () => {
  const { put, me } = await start(['clawd']), { runtime } = live;
  runtime.pause();
  const seen = watch(put('bit', { on: box, x: 150 }));
  await live.step(5);
  runtime.setOnScreen('bit', false);
  await live.step(5);
  assert.equal(seen.value, false);
  runtime.setOnScreen('bit', true);
  runtime.resume();
  await live.step(60);
  assert.deepEqual([live.cast.includes(me('bit')), runtime.getOptions().companions], [true, ['clawd', 'bit']]);
  assert.deepEqual(live.changes.filter(c => c.id === 'bit' && c.type === 'onScreen').map(c => c.on), [true, false, true]);
});

test('a newer place asked for the moment it comes is the one that counts', async () => {
  const { put, me } = await start(['clawd']);
  let second = null;
  const off = live.runtime.on('change', c => { if (c.id === 'bit' && c.type === 'onScreen' && c.on) { off(); second = watch(put('bit', { on: box, x: 250 })); } });
  const first = watch(put('bit', { on: box, x: 150 }));
  await live.step(40);
  assert.deepEqual([first, second], [{ value: false }, { value: true }]);
  assert.equal(me('bit').x, 550);
  assert.deepEqual(live.errors, []);
});

test('what the page asks for while it hears of the end of an order is the newest, and nothing is lost', async () => {
  const { put, me } = await start(['clawd']), { runtime } = live;
  runtime.pause();
  const first = watch(put('bit', { on: box, x: 150 }));
  await live.step(5);
  assert.ok(live.cast.includes(me('bit')));
  let third = null;
  const off = runtime.on('change', c => { if (c.id === 'bit' && c.type === 'onScreen' && !c.on) { off(); third = watch(put('bit', { on: box, x: 250 })); } });
  const second = watch(put('bit', { on: other, x: 100 }));      // it ends the first, whose companion leaves: the page hears that and asks for the third
  await live.step(5);
  assert.deepEqual([first, second, third], [{ value: false }, { value: false }, {}]);
  runtime.setOnScreen('bit', false);                             // ... which is still an order that can end
  await live.step(5);
  assert.deepEqual([third, live.cast.includes(me('bit'))], [{ value: false }, false]);
  assert.deepEqual(live.errors, []);
});

test('one that is brought back while its order ends stays', async () => {
  const { page, put, me, orders } = await start(['clawd']), { runtime } = live;
  runtime.pause();
  const placed = watch(put('bit', { on: box, x: 150 }));
  await live.step(5);
  // The page hears that the place is gone in the middle of the look at it.
  const { getBoundingClientRect } = page.dom;
  let looked = 0;
  page.dom.getBoundingClientRect = el => { if (!looked++) { orders.next('bit'); runtime.setOnScreen('bit', true); } return getBoundingClientRect(el); };
  runtime.resume();
  await live.step(30);
  assert.ok(looked);
  assert.deepEqual([placed, live.cast.includes(me('bit'))], [{ value: false }, true]);
});

test('an entry that fails half way is told to the page and leaves nothing', async t => {
  const { page, me } = await start(['clawd']), { commands } = live.runtime, enter = commands.enter;
  page.runtime = { ...live.runtime, commands: { ...commands, enter(...asked) { enter(...asked); throw new Error('half way'); } } };
  const seen = await settled(putAt(page, 'bit', { on: box, x: 150 }, OPEN));
  assert.deepEqual([seen, live.cast.includes(me('bit'))], [{ error: 'half way' }, false]);
  await live.step(20);
  assert.deepEqual(live.errors, []);
});

test('an order is over at once when a newer one comes while the companion’s file loads', async () => {
  const bring = [];
  const { put, me } = await start(['clawd'], { designs: { clawd: design('clawd') }, catalog: ['bit', 'clawd'].map(id => ({ id, name: id })), load: () => new Promise(resolve => { bring.push(resolve); }) });
  const first = watch(put('bit', { on: box, x: 150 }));
  await live.step(3);
  const second = watch(put('bit', { on: box, x: 250 }));
  await live.step(3);
  assert.deepEqual([first, second], [{ value: false }, {}], 'the first is over, the second waits for the file');
  for (const come of bring) come({ bit: design('bit') });
  assert.ok(await live.until(() => 'value' in second));
  assert.deepEqual([second, me('bit').x], [{ value: true }, 550]);
});

test('an order that is over before the directions’ own file is here says no, also when its element is gone by then', async () => {
  const { page, orders } = await start(['clawd']);
  page.builds = {};
  let come;
  const file = new Promise(resolve => { come = resolve; }), ask = place => watch(request(page, () => file, 'putAt', 'bit', place, orders.next('bit')));
  const first = ask({ on: '#gone', x: 150 }), second = ask({ on: '#gone', x: 150 });
  await live.step(3);
  assert.deepEqual([first, second], [{ value: false }, {}]);
  come({ putAt });
  await live.step(3);
  assert.match(second.error, /matches nothing/, 'the page is still told of a mistake in the order that counts');
});

test('a point that vanishes or is covered before the first frame leaves no entry or drawing elsewhere', async () => {
  const { put, me } = await start(['clawd']);
  const frames = [];
  live.runtime.on('drawn', () => frames.push(live.cast.includes(me('bit'))));
  for (const lost of ['gone', 'covered']) {
    live.runtime.pause();
    const seen = watch(put('bit', { on: box, x: 150 }));
    await live.step(5);
    assert.ok(live.cast.includes(me('bit')));
    if (lost === 'gone') live.screen.surfaces = [OTHER];
    else live.screen.occluders = [cover(400, 300, 500, 500)];
    live.runtime.resume();
    await live.step(5);
    assert.deepEqual(seen, { value: false }, lost);
    assert.deepEqual(live.runtime.getOptions().companions, ['clawd']);
    assert.ok(frames.length && !frames.some(Boolean));
    Object.assign(live.screen, { surfaces: [BOX, OTHER], occluders: [] });
  }
});

test('it stays when a list of who is to be on the page, asked for before, has loaded', async () => {
  let bring;
  const { put, me } = await start(['clawd'], { catalog: ['bit', 'clawd', 'ferris'].map(id => ({ id, name: id })), load: () => new Promise(resolve => { bring = resolve; }) });
  live.runtime.setOptions({ companions: ['clawd', 'ferris'] });
  await live.step(5);
  assert.equal((await settled(put('bit', { on: box, x: 150 }))).value, true);
  bring({ ferris: design('ferris') });
  assert.ok(await live.until(() => live.cast.includes(me('ferris'))), 'the other one comes');
  await live.step(30);
  assert.ok(live.cast.includes(me('bit')) && me('bit').x === 450, 'and it is still where it was put');
});

test('stopped by the time the code for it is here: no, and no error', async () => {
  const { page } = await start(['clawd']);
  await live.runtime.destroy();
  const seen = watch(putAt(page, 'bit', { on: box, x: 150 }, AbortSignal.abort()));
  await new Promise(resolve => setTimeout(resolve, 20));
  assert.deepEqual(seen, { value: false });
});

test('destroy answers no to a placement before the companion file arrives', async () => {
  let arrived;
  const waiting = new Promise(resolve => { arrived = resolve; });
  const { page, put, orders } = await start(['clawd'], {
    designs: { clawd: design('clawd') },
    catalog: ['clawd', 'bit'].map(id => ({ id, name: id })),
    load: () => waiting,
  });
  const placed = watch(put('bit', { on: box, x: 150 }));
  assert.deepEqual(placed, {});
  const gone = page.runtime.destroy();
  orders.stop();                                           // (as web/embed.js does when the page's companions go)
  await gone;
  try {
    await new Promise(resolve => setImmediate(resolve));
    assert.deepEqual({ ...placed }, { value: false });
  } finally { arrived({ bit: design('bit') }); }
});

test('a point can be given on a page with its own Element', async t => {
  const { page, put, me } = await start(['clawd']);
  t.mock.property(globalThis, 'Element', class {});
  assert.deepEqual(await settled(put('bit', { on: '#box', x: 150 })), { value: true });
  assert.equal(me('bit').x, 450);
  assert.ok(await live.until(() => me('bit').idle));
  assert.deepEqual(await settled(goTo(page, 'bit', 'far', { place: { on: other, x: 150 } })), { value: true });
  assert.equal(Math.round(me('bit').x), 850);
});

test('a point can be given on a form with a field named "nodeType"; a window, a bare object or nothing is no element', async t => {
  const { put, me } = await start(['clawd']);
  Object.defineProperty(box, 'nodeType', { value: other, configurable: true });
  t.after(() => { delete box.nodeType; });
  assert.deepEqual(await settled(put('bit', { on: box, x: 150 })), { value: true });
  assert.equal(me('bit').x, 450);
  for (const on of [{ nodeType: 1 }, globalThis, 7]) assert.ok((await settled(put('bit', { on, x: 150 }))).error, String(on));
});

test('where it can\'t stand it isn\'t put anywhere, and what the page got wrong is said', async () => {
  const { put, me, page } = await start(['clawd']);
  const no = async (place, what) => { assert.deepEqual([await settled(put('bit', place)), live.cast.length], [{ value: false }, 1], what); };
  await no({ on: box, x: 12 }, 'too close to the end');
  await no({ on: box, x: 500 }, 'past the other end');
  live.screen.occluders = [cover(400, 300, 500, 500)];
  await no({ on: box, x: 150 }, 'under something');
  live.screen.occluders = [];
  live.screen.surfaces = [{ ...BOX, room: 10 }];
  await no({ on: box, x: 150 }, 'no room above it');
  live.screen.surfaces = [OTHER];
  await no({ on: box, x: 150 }, 'nothing to stand on');
  live.screen.surfaces = [BOX, OTHER];
  await no({ on: box, x: 150, get rest() { live.screen.busy = [{ x: 450, y: 390 }]; return 'stand'; } }, 'over a button');
  live.screen.busy = [];
  assert.deepEqual(await settled(putAt(page, 'bit', { on: box, x: 150 }, AbortSignal.abort())), { value: false }, 'something newer was asked');
  assert.equal(live.cast.length, 1);

  for (const [place, why] of [[{ on: '#nothing', x: 5 }, /matches nothing/], [{ on: '#(', x: 5 }, /not a valid selector/], [{ x: 5 }, /an element or a selector/], [{ on: box }, /place\.x is a number/], [{ on: box, x: '5' }, /place\.x is a number/]]) {
    assert.match((await settled(put('bit', place))).error, why);
  }
  assert.match((await settled(put('nobody', { on: box, x: 150 }))).error, /Unknown companion: nobody/);
  assert.equal(live.cast.length, 1);

  assert.equal((await settled(put('bit', { on: box, x: 150 }))).value, true);
  const { x } = me('bit');
  assert.equal((await settled(put('bit', { on: box, x: 250 }))).value, false, 'it is there already');
  assert.equal(me('bit').x, x);
  await settled(goTo(page, 'clawd', 'todosteps', { place: { on: box, x: 250 } }));
  assert.equal((await settled(putAt(page, 'bit', { on: box, x: 250 }, OPEN))).value, false);
});

test('what the world has just now counts, also when it changed since the last frame', async () => {
  const { put } = await start(['clawd'], { surfaces: [OTHER], occluders: [cover(310, 300, 690, 500)] });
  await live.step(10);
  Object.assign(live.screen, { surfaces: [OTHER, BOX], occluders: [] });
  assert.equal((await settled(put('bit', { on: box, x: 150 }))).value, true);
});

test('a way to travel ends at the place, for one of the page\'s own too, which has all the general ways', async () => {
  const { page, me } = await start(['clawd']), id = 'my-robin0000001';
  const made = createMade({ runtime: () => live?.runtime, starting: () => null, paint: async () => {} });
  await made.add({ ...PLAYED, id });
  await loadWanted();
  assert.equal((await settled(putAt(page, id, { on: box, x: 150 }, OPEN))).value, true);
  const shows = live.runtime.showMe.list(id).map(s => s.key);
  const ways = ['jetpack', 'hook', 'wormhole', 'skywindows', 'parachute'];
  for (const way of ways) assert.ok(shows.includes(way), way);
  for (const way of [...ways.slice(0, 4), 'parachute']) {
    const up = me(id).y > 300 || way !== 'parachute', place = up && me(id).y > 300 ? { on: other, x: 150 } : { on: box, x: 150 };
    assert.equal((await settled(goTo(page, id, way, { place }), 1200)).value, true, way);
    assert.deepEqual([Math.round(me(id).x), me(id).y], place.on === other ? [850, 250] : [450, 400], way);
    if (way === 'skywindows' && me(id).y > 300) assert.equal((await settled(goTo(page, id, 'jetpack', { place: { on: other, x: 150 } }), 1200)).value, true);
  }
  // And each of them plays by itself, as for everybody.
  for (const way of ways) assert.equal((await settled(live.runtime.showMe.run(id, way), 1500)).value, true, way);
  assert.deepEqual(live.errors, []);
});

test('asked of companions that were stopped while the file for it loaded, nobody goes anywhere or builds', async () => {
  const { page, me } = await start(['bit', 'clawd']);
  await live.until(() => me('bit').idle && me('clawd').idle);
  const place = { on: other, x: 150 }, asked = [];
  page.signal = AbortSignal.abort();
  page.showMe = (...how) => { asked.push(how); return Promise.resolve(true); };
  for (const way of ['jetpack', 'snowman']) {
    assert.deepEqual(await settled(goTo(page, 'bit', way, { place, with: 'clawd' })), { value: false }, way);
  }
  assert.deepEqual(asked, []);
});

test('without a way named it goes there by one it would take itself, up, down and along', async () => {
  const mine = 'my-robin0000001', ids = ['clawd', 'bit', 'ferris', 'coffee', 'docker'], { page, me } = await start(['clawd'], { designs: Object.fromEntries(ids.map(id => [id, design(id)])) });
  const made = createMade({ runtime: () => live?.runtime, starting: () => null, paint: async () => {} });
  await made.add({ ...PLAYED, id: mine });
  await loadWanted();
  for (const id of [...ids, mine]) {
    if (id !== 'clawd') assert.equal((await settled(putAt(page, id, { on: box, x: 150 }, OPEN))).value, true, id);
    await live.until(() => me(id).idle);
    for (const [on, x] of [[box, 60], [box, 240], [other, 150], [box, 150], [other, 60], [other, 240]]) {
      const { value } = await settled(goTo(page, id, 'far', { place: { on, x } }), 1500);
      assert.deepEqual([value, Math.round(me(id).x), me(id).y], [true, (on === other ? 700 : 300) + x, on === other ? 250 : 400], `${id} to ${x}`);
    }
    await live.runtime.setOnScreen(id, false);
    await live.until(() => !live.cast.some(one => one.design.id === id));
  }
  assert.deepEqual(live.errors, []);
});

test('the hop somebody drew for it is the one it does on the way, whether the page asks for a hop or leaves the way to it', async () => {
  const { page, me } = await start(['clawd'], { surfaces: [BOX, { ...OTHER, x1: 660, y: 380 }] }), id = 'my-000000000002', drawing = withRound('hop', 120);
  const made = createMade({ runtime: () => live?.runtime, starting: () => null, paint: async () => {} });
  await made.add({ ...drawing, id });
  await loadWanted();
  assert.equal((await settled(putAt(page, id, { on: box, x: 330 }, OPEN))).value, true);
  for (const [way, place, at] of [['hop', { on: other, x: 60 }, [760, 380]], ['far', { on: box, x: 330 }, [630, 400]]]) {
    let inAir = 0, drawn = 0;
    const off = live.runtime.on('frame', () => { if (me(id).jump > 0) { inAir++; if (me(id).pose.variant?.startsWith(`${drawing.plays[0].id}-`)) drawn++; } });
    assert.equal((await settled(goTo(page, id, way, { place }), 1200)).value, true, way);
    off();
    assert.deepEqual([Math.round(me(id).x), me(id).y], at, way);
    assert.ok(inAir > 5, `${way}: it hopped, ${inAir} frames`);
    assert.ok(drawn > 5, `${way}: with the pictures drawn for it in ${drawn} of ${inAir} frames`);
  }
  assert.deepEqual(live.errors, []);
});

test('on the way there its place goes away, or it is sent off: it hasn\'t arrived', async () => {
  const { page, me } = await start(['clawd']);
  const ends = { 'its place goes': () => { live.screen.surfaces = [BOX]; }, 'it is sent off': () => live.runtime.setOnScreen('clawd', false) };
  for (const [what, end] of Object.entries(ends)) {
    live.screen.surfaces = [OTHER, BOX];
    assert.equal((await settled(goTo(page, 'clawd', 'far', { place: { on: box, x: 150 } }), 1500)).value, true);
    const seen = watch(goTo(page, 'clawd', 'far', { place: { on: other, x: 150 } }));
    await onItsWay(me('clawd'), seen);
    end();
    await live.until(() => 'value' in seen);
    assert.equal(seen.value, false, what);
  }
  assert.deepEqual(live.errors, []);
});

test('picked up on the way, or sent off while nothing is drawn: it says so at once, and the next trip arrives', async () => {
  const { page, me } = await start(['clawd']), there = { place: { on: other, x: 150 } }, mine = 'my-robin0000001';
  const made = createMade({ runtime: () => live?.runtime, starting: () => null, paint: async () => {} });
  await made.add({ ...PLAYED, id: mine });
  await loadWanted();
  assert.equal((await settled(putAt(page, mine, { on: box, x: 60 }, OPEN))).value, true);
  await live.step(60);
  // (By one of those that everybody can have it's the visitor's own: a script may have none of them for the others.)
  for (const [id, way] of [['clawd', 'far'], ['clawd', 'todosteps'], [mine, 'jetpack']]) {
    const seen = watch(goTo(page, id, way, there));
    await onItsWay(me(id), seen);
    live.runtime.commands.hold(id, { x: 600, y: 300, pointerId: 1 });
    await live.step(3);
    assert.deepEqual([me(id).held, seen], [true, { value: false }], way);
    live.input({ type: 'up', pointerId: 1, x: 600, y: 300 });
    assert.ok(await live.until(() => me(id).idle), way);
  }
  await live.runtime.setOnScreen(mine, false);
  const seen = watch(goTo(page, 'clawd', 'far', there));
  await live.until(() => me('clawd').moving);
  live.runtime.pause();
  live.runtime.setOnScreen('clawd', false);
  await new Promise(done => setTimeout(done));
  assert.deepEqual(seen, { value: false });
  live.runtime.resume();
  await live.runtime.setOnScreen('clawd', true);
  assert.equal((await settled(goTo(page, 'clawd', 'far', there), 1500)).value, true);
  assert.deepEqual(live.errors, []);
});

test('its place becomes shorter on the way: it is only there when it stands at the point that was said', async () => {
  const { page, me } = await start(['clawd']), there = { place: { on: other, x: 200 } };
  await live.step(60);
  const seen = watch(goTo(page, 'clawd', 'far', there));
  await onItsWay(me('clawd'), seen);
  live.screen.surfaces = [BOX, { ...OTHER, x1: 780 }];             // (something lies over its beginning now: the element is where it was)
  await live.until(() => 'value' in seen);
  assert.equal(seen.value, false, `it is at ${me('clawd').x}`);
  await live.until(() => me('clawd').idle);
  assert.deepEqual([(await settled(goTo(page, 'clawd', 'far', there), 1500)).value, Math.round(me('clawd').x)], [true, 900]);
  // A little is too much as well, for a large one, too.
  live.runtime.setOptions({ size: 6 }); await live.step(60);
  assert.equal((await settled(goTo(page, 'clawd', 'far', { place: { on: box, x: 150 } }), 1500)).value, true);
  const large = watch(goTo(page, 'clawd', 'far', there));
  await onItsWay(me('clawd'), large);
  live.screen.surfaces = [BOX, { ...OTHER, x1: 788 }];
  await live.until(() => 'value' in large);
  assert.deepEqual([large.value, Math.round(me('clawd').x)], [false, 908]);
  assert.deepEqual(live.errors, []);
});

test('there, and its place leaves the screen at once, with it on: the answer doesn\'t wait until it is back', async () => {
  const { page, me } = await start(['clawd'], { options: { ride: true } });
  await live.step(60);
  const seen = watch(goTo(page, 'clawd', 'far', { place: { on: other, x: 150 } }));
  await live.until(() => me('clawd').moving);
  await live.until(() => me('clawd').anchor?.ledge.id === OTHER.id);
  live.screen.surfaces = [BOX, { ...OTHER, y: -300, riding: true }];
  await live.until(() => me('clawd').riding, 60);
  await live.step(3);
  assert.deepEqual([me('clawd').riding, seen], [true, { value: true }]);
  assert.deepEqual(live.errors, []);
});

test('one that was on the page when it was asked for, and was sent off while the code for it loaded, stays away', async () => {
  const { page, me } = await start(['clawd', 'bit']), there = { place: { on: other, x: 150 } };
  live.runtime.setCompanion('bit', { activity: 'still' });         // (never at that point by itself)
  await live.runtime.setOnScreen('clawd', false);
  const seen = watch(goTo(page, 'clawd', 'far', there, true));
  await live.step(30);
  assert.deepEqual([seen, live.cast.includes(me('clawd'))], [{ value: false }, false]);
  // (One that wasn't there comes for it, as for every Show me, and goes again.)
  assert.equal((await settled(goTo(page, 'clawd', 'far', there), 1500)).value, true);
  // (Outside Moving it goes in a puff, at once: it has been there all the same.)
  assert.ok(await live.until(() => !live.cast.includes(me('clawd')), 2000));
  page.puff = true;
  assert.deepEqual([(await settled(goTo(page, 'clawd', 'far', there), 1500)).value, live.cast.includes(me('clawd'))], [true, false]);
  // Sent off after it was asked for, before it begins.
  const early = watch(goTo(page, 'bit', 'far', there, true));
  live.runtime.setOnScreen('bit', false);
  await live.step(30);
  assert.deepEqual([early, live.cast.includes(me('bit'))], [{ value: false }, false]);
});

test('what it can show says which of them are ways to travel', async () => {
  await start(['bit']);
  const list = live.runtime.showMe.list('bit'), ways = list.filter(s => s.way).map(s => s.key), { travel } = live.all.bit.design.moves;
  assert.deepEqual(ways.slice(0, travel.length), travel);
  for (const key of ['near', 'far', 'nap', 'pests:bug', 'dance.step']) assert.equal(list.find(s => s.key === key).way, undefined, key);
});

test('a way it doesn\'t have, a place it can\'t stand at and one a parachute would have to go up to', async () => {
  const { page, me } = await start(['bit']), mine = 'my-robin0000001', arrives = async (...how) => (await settled(goTo(page, ...how), 1500)).value;
  const made = createMade({ runtime: () => live?.runtime, starting: () => null, paint: async () => {} });
  await made.add({ ...PLAYED, id: mine });
  await loadWanted();
  await live.until(() => me('bit').idle);
  assert.match((await settled(goTo(page, 'bit', 'nap', { place: { on: other, x: 150 } }))).error, /"nap" isn't one of its ways to travel/);
  // (By the same way it does get to a place where it can stand, and by parachute down to one: so it's the place that was wrong.)
  assert.deepEqual([await arrives('bit', 'scatter', { place: { on: other, x: 5 } }), await arrives('bit', 'scatter', { place: { on: other, x: 60 } })], [false, true]);
  assert.deepEqual(await settled(putAt(page, mine, { on: box, x: 60 }, OPEN)), { value: true });
  assert.deepEqual([await arrives(mine, 'parachute', { place: { on: other, x: 240 } }), me(mine).y], [false, 400]);
  assert.deepEqual([await arrives(mine, 'jetpack', { place: { on: other, x: 240 } }), await arrives(mine, 'parachute', { place: { on: box, x: 60 } }), me(mine).y], [true, true, 400]);
  for (const id of ['bit', mine]) live.runtime.setOnScreen(id, false);
  assert.ok(await live.until(() => !live.cast.length));
  assert.deepEqual(await settled(putAt(page, 'clawd', { on: box, x: 150 }, OPEN)), { value: true });
  // One whose place goes away on the way hasn't arrived.
  const seen = watch(goTo(page, 'clawd', 'todosteps', { place: { on: other, x: 150 } }));
  assert.ok(await live.until(() => me('clawd').moving && me('clawd').y < 380));
  assert.deepEqual(seen, {});
  live.screen.surfaces = [BOX];
  await live.until(() => 'value' in seen);
  assert.equal(seen.value, false);
});

test('with only its parachute on, whatever it stands on goes away, it comes down with it every time; another just falls', async () => {
  const { page, me } = await start(['clawd'], { options: { activity: 'background' } }), id = 'my-robin0000001';
  const made = createMade({ runtime: () => live?.runtime, starting: () => null, paint: async () => {} }), drawing = { ...PLAYED, id };
  await made.add(drawing);
  const only = chute => ({ does: { ...Object.fromEntries(drawing.moves.travel.map(way => [way, false])), parachute: chute } });
  for (const [who, chute] of [[id, true], ['clawd', false]]) live.runtime.setCompanion(who, who === id ? only(chute) : { does: { parachute: chute } });
  live.runtime.setOnScreen('clawd', false);
  const opened = { [id]: 0, clawd: 0 };
  for (let i = 0; i < 25; i++) {
    live.screen.surfaces = [BOX];
    await live.step(2);
    assert.equal((await settled(putAt(page, id, { on: box, x: 100 }, OPEN))).value, true);
    assert.equal((await settled(putAt(page, 'clawd', { on: box, x: 280 }, OPEN))).value, true);
    await live.step(Math.floor(i * 3));
    const seen = new Set();
    live.screen.surfaces = [];
    await live.until(() => { for (const me of live.cast) if (me.chute > 0.9) seen.add(me.design.id); return live.cast.every(me => me.anchor && !me.moving && me.y > 700); });
    for (const one of seen) opened[one]++;
    live.runtime.setOnScreen(id, false); live.runtime.setOnScreen('clawd', false);
    await live.step(10);
  }
  assert.deepEqual(opened, { [id]: 25, clawd: 0 });
  assert.deepEqual(live.errors, []);
});

// ---------- a party ----------
const FOUR = ['bit', 'clawd', 'chrome', 'ferris'], calm = { activity: 'background' };

test('everybody dances within a few frames, and the promise and the event come when the last has stopped', async () => {
  const { page } = await start(FOUR, { options: calm });
  await live.until(() => live.cast.every(me => me.idle));
  const seen = watch(party(page, { ms: 5000, beat: 400 }));
  await live.step(6);
  assert.deepEqual([dancers().sort(), page.events], [[...FOUR].sort(), [['party', { on: true }]]]);
  await live.step(120);
  assert.deepEqual([dancers().length, 'value' in seen], [4, false], 'still on after four seconds');
  await live.until(() => 'value' in seen, 60);
  assert.deepEqual([seen.value.sort(), dancers()], [[...FOUR].sort(), []]);
  assert.deepEqual(page.events.map(([, e]) => e.on), [true, false]);
  await live.until(() => live.cast.every(me => me.idle), 200);
  assert.deepEqual(live.errors, []);
});

test('the page ends it, a second call waits for the same one, and the next can begin at once', async () => {
  const { page } = await start(['bit', 'clawd'], { options: calm });
  await live.until(() => live.cast.every(me => me.idle));
  assert.deepEqual(await settled(party(page, false)), { value: [] }, 'none is on');
  const one = party(page, { ms: Infinity });
  assert.equal(party(page), one);
  const seen = watch(one);
  await live.step(1500);
  assert.deepEqual([dancers().length, 'value' in seen], [2, false]);
  const ending = watch(party(page, false)), next = watch(party(page, { ms: 2000 }));
  await live.step(3);
  assert.deepEqual([seen.value.sort(), ending.value.sort(), 'value' in next], [['bit', 'clawd'], ['bit', 'clawd'], false]);
  await live.until(() => dancers().length === 2, 100);
  await live.until(() => 'value' in next, 120);
  assert.deepEqual(next.value.sort(), ['bit', 'clawd']);
  assert.deepEqual(page.events.map(([, e]) => e.on), [true, false, true, false]);
});

test('who comes later joins, sleepers wake, and what one does by itself on the spot ends for it', async () => {
  const { page, me } = await start(['bit', 'clawd'], { options: calm });
  await live.until(() => live.cast.every(o => o.idle));
  live.input({ type: 'idle', ms: 60 * 60000 });
  await live.until(() => me('bit').sleeping && me('clawd').sleeping, 3000);
  live.runtime.addDesign(design('ferris'));
  const seen = watch(party(page, { ms: 20000 }));
  await live.until(() => dancers().length === 2, 200);
  assert.deepEqual(dancers().sort(), ['bit', 'clawd']);
  await live.until(() => live.all.ferris);
  await live.runtime.setOnScreen('ferris', true);
  await live.until(() => dancers().length === 3, 200);
  assert.equal('value' in seen, false);
  await live.until(() => 'value' in seen, 700);
  assert.deepEqual(seen.value.sort(), ['bit', 'clawd', 'ferris']);
  assert.deepEqual(live.errors, []);
});

test('nobody is taken from a Show me, a hand, its own Still or a switched-off "Joins in"', async () => {
  const { page, me } = await start(FOUR, { options: calm });
  await live.until(() => live.cast.every(o => o.idle));
  live.runtime.setCompanion('bit', { activity: 'still' });
  live.runtime.setCompanion('clawd', { does: { 'party.join': false } });
  live.runtime.commands.hold('chrome', { x: 600, y: 300, pointerId: 1 });
  const show = watch(live.runtime.showMe.run('ferris', 'think'));
  await live.step(3);
  const seen = watch(party(page, { ms: 60000 }));
  await live.until(() => 'value' in show || me('ferris').dancing);
  assert.equal(show.value, true, 'the Show me played to its end');
  await live.until(() => me('ferris').dancing, 100);
  assert.deepEqual(dancers(), ['ferris']);
  assert.equal(me('chrome').held, true);
  live.input({ type: 'up', pointerId: 1, x: 600, y: 300 });
  await live.until(() => me('chrome').dancing, 400);
  assert.deepEqual([dancers().sort(), 'value' in seen], [['chrome', 'ferris'], false]);
  party(page, false);
  await live.step(3);
  assert.deepEqual(seen.value.sort(), ['chrome', 'ferris']);
});

test('two in a duel go on with it, and those who watch it come', async () => {
  const { page, me } = await start(FOUR, { options: calm });
  await live.until(() => live.cast.every(o => o.idle));
  live.runtime.commands.startDuel(me('bit'), me('clawd'));
  await live.until(() => duelOn()?.watchers.size === 2);
  const seen = watch(party(page, { ms: Infinity }));
  await live.until(() => dancers().length === 2, 400);             // (whoever stands too close to the two makes room first)
  assert.deepEqual([dancers().sort(), duelOn().fighters.map(o => o.design.id).sort()], [['chrome', 'ferris'], ['bit', 'clawd']]);
  await live.until(() => dancers().length === 4, 4000);
  assert.deepEqual([dancers().length, duelOn(), 'value' in seen], [4, null, false], 'once it is decided, both dance too');
  assert.deepEqual(live.errors, []);
});

test('until the dancing is here everybody goes on with what they do, then all dance; the time counts from the first beat', async () => {
  const host = sender(theGames), { page } = await start(FOUR, { options: calm, together: host.from });
  await live.until(() => live.cast.every(me => me.idle));
  const runs = live.cast.map(me => me.living), seen = watch(party(page, { ms: 3000 }));
  await live.step(600);                                          // (much longer than the five seconds with nobody dancing)
  assert.deepEqual([host.asked.length, seen, page.events, dancers()], [1, {}, [], []]);
  assert.ok(live.cast.every((me, i) => me.living === me.gen && runs[i] === me.living), 'nobody was taken from its life');
  assert.deepEqual(await Promise.race([party(page), null]), null, 'a second call waits for the same one');
  host.arrive();
  await live.step(6);
  assert.deepEqual([dancers().sort(), page.events], [[...FOUR].sort(), [['party', { on: true }]]]);
  await live.step(70);
  assert.equal('value' in seen, false, 'still on after two seconds');
  await live.until(() => 'value' in seen, 60);
  assert.deepEqual([seen.value.sort(), live.errors], [[...FOUR].sort(), []]);
});

test('a party ended while the dancing loads has nobody dance, and the next one has', async () => {
  const host = sender(theGames), { page } = await start(['bit', 'clawd'], { options: calm, together: host.from });
  await live.until(() => live.cast.every(me => me.idle));
  const seen = watch(party(page));
  await live.step(5);
  assert.deepEqual(await settled(party(page, false)), { value: [] });
  host.arrive();
  await live.step(30);
  assert.deepEqual([seen, page.events, dancers()], [{ value: [] }, [], []]);
  const next = watch(party(page, { ms: 2000 }));
  await live.until(() => dancers().length === 2, 100);
  await live.until(() => 'value' in next, 120);
  assert.deepEqual([next.value.sort(), host.asked.length], [['bit', 'clawd'], 1]);
});

test('where the dancing can\'t be had a party is over with nobody having danced, and the next one asks for it again', async t => {
  const warn = console.warn, said = [];
  console.warn = (...words) => { said.push(words.join(' ')); };
  t.after(() => { console.warn = warn; });
  const host = sender(theGames), { page } = await start(['bit', 'clawd'], { options: calm, together: host.from });
  await live.until(() => live.cast.every(me => me.idle));
  for (const asked of [1, 2]) {
    const seen = watch(party(page));
    await live.step(5);
    assert.equal(host.asked.length, asked);
    host.fail();
    await live.step(2);
    assert.deepEqual([seen, page.events, live.errors], [{ value: [] }, [], []]);
  }
  assert.equal(said.length, 1);
  const seen = watch(party(page));
  await live.step(2);
  host.arrive();
  await live.until(() => dancers().length === 2, 100);
  assert.deepEqual([dancers().sort(), 'value' in seen], [['bit', 'clawd'], false]);
});

test('party(false) with none on has the dancing brought for the next one; a visitor who wants less motion never loads it', async () => {
  const host = sender(theGames), { page } = await start(['bit'], { options: calm, together: host.from });
  assert.deepEqual([await settled(party(page, false)), host.asked.length], [{ value: [] }, 1]);
  await live.stop();
  const none = sender(theGames), still = await start(['bit'], { options: { alive: false }, together: none.from });
  for (const options of [undefined, false]) assert.deepEqual([await settled(party(still.page, options)), none.asked.length], [{ value: [] }, 0]);
});

test('one that never begins, or is cut short by Still, a pause of less motion or the end of the page, says so', async () => {
  // Nobody may move: nobody dances.
  const still = await start(['bit'], { options: { alive: false } });
  assert.deepEqual([await settled(party(still.page)), still.page.events], [{ value: [] }, []]);
  await live.stop();
  // Nobody is there, or nobody comes free.
  const empty = await start([]);
  assert.deepEqual([await settled(party(empty.page)), empty.page.events], [{ value: [] }, []]);
  await live.stop();
  const held = await start(['bit']);
  await live.step(60);
  live.runtime.commands.hold('bit', { x: 600, y: 300, pointerId: 1 });
  assert.deepEqual(await settled(party(held.page)), { value: [] });
  // The last dancer leaves: over, without waiting for its time.
  live.input({ type: 'up', pointerId: 1, x: 600, y: 300 });
  const left = watch(party(held.page, { ms: Infinity }));
  await live.until(() => dancers().length);
  live.runtime.setOnScreen('bit', false);
  await live.until(() => 'value' in left, 10);
  assert.deepEqual([left.value, held.page.events.at(-1)], [['bit'], ['party', { on: false, ids: ['bit'] }]]);
  // Everybody is told to hold still, also when nothing is drawn any more (Hidden).
  for (const pause of [false, true]) {
    await live.runtime.setOnScreen('bit', true);
    const seen = watch(party(held.page, { ms: Infinity }));
    await live.until(() => dancers().length);
    if (pause) live.runtime.pause();
    live.runtime.setOptions({ alive: false });
    await live.step(2);
    assert.deepEqual(seen.value, ['bit']);
    live.runtime.resume();
    await live.step(20);
    assert.deepEqual(dancers(), []);
    live.runtime.setOptions({ alive: true });
  }
  await live.until(() => live.all.bit.idle);
  const seen = watch(party(held.page, { ms: Infinity }));
  await live.until(() => dancers().length);
  await live.stop(); live = null;
  await new Promise(done => setTimeout(done));
  assert.deepEqual(seen.value, ['bit']);
});
