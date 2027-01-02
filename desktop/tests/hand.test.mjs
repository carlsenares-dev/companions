// What is in the person's hand on an overlay's page (app/hand.js) and what the page and the app say of it: every grab has one
// number, begins once and ends once, whoever hears of its end first and in whatever order that comes, and the next press works.
// The real runtime on a pretend clock, with a stand-in for the browser's events and one for the app.   node --test desktop/tests/hand.test.mjs
import { test, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { startLive, design } from '../../tools/live-runtime.mjs';
import * as weather from '../../tools/lib/stand-in-weather.mjs';
import { standInThing, square } from '../../tools/lib/stand-in-thing.mjs';
import { createHand } from '../app/hand.js';

const PAGE = 5, MOUSE = 1, HERE = { x: 110, y: 110 }, THERE = { x: 300, y: 150 }, OUTSIDE = { x: 1500, y: 150 };
let live = null;
afterEach(async () => { await live?.stop(); live = null; weather.calls.length = 0; for (const name of Object.keys(weather.plan)) delete weather.plan[name]; });

async function page() {
  const told = [], hand = createHand({ page: PAGE, tell: grab => told.push(grab) });
  let host = null;
  weather.plan.createWeather = given => { host = given; };
  live = await startLive({ designs: { bit: design('bit'), duck: design('duck') }, weather: async () => weather,
    options: { companions: ['bit', 'duck'], alive: false, gatherings: 'never' }, through: from => hand.input(from) });
  const { runtime } = live;
  runtime.setOptions({ weather: { kind: 'snow' } });
  await live.step(60);
  const ball = standInThing('ball', { at: square(100, 100) });
  host.things.add(ball);
  await live.step(6);
  runtime.on('change', change => { if (change.type === 'failed' || change.type === 'designs') hand.lost(change.id); });
  const mouse = (type, at, more = {}) => live.input({ type, ...at, pointerId: MOUSE, ...more });
  const p = { told, hand, ball, runtime, mouse,
    things: host.things,
    // The browser's own way to end it: the release, then the capture ends.
    up(at) { mouse('up', at); mouse('cancel', at); },
    app: event => hand.expect(event),
    grab: () => told.findLast(t => t.active)?.grab,
    async press(at = HERE) { mouse('move', { x: 5, y: 5 }, { pressed: false }); await live.step(5); mouse('move', at, { pressed: false }); return mouse('down', at); },
    // A press on the ball begins a new grab, and its release is an `up`.
    async nextWorks(why) {
      live.runtime.resume(); live.runtime.setOptions({ weather: { balls: true } });
      host.things.add(ball);
      await live.step(6);
      const [ups, cancels] = ball.ends(), { length } = told, before = p.grab() ?? 0;
      assert.deepEqual(await p.press(), { thing: 'ball' }, why);
      assert.ok(p.grab() > before, `${why}: a number of its own`);
      // What is late from the grab before does nothing to this one.
      p.app({ type: 'release', grab: before, ...THERE }); p.app({ type: 'cancel', grab: before });
      assert.deepEqual(ball.ends(), [ups, cancels], why);
      p.up(HERE);
      assert.deepEqual(ball.ends(), [ups + 1, cancels], why);
      assert.deepEqual(told.slice(length).map(t => t.active), [true, false], why);
    } };
  return p;
}

test('a grab is told with its number, a thing without a name, and its end once', async () => {
  const p = await page();
  await p.press();
  p.up(HERE);
  await live.step(3);
  const { x, y, width, height } = await new Promise(done => { const off = p.runtime.on('hitRegions', list => { off(); done(list.find(r => r.id === 'bit').parts[0]); }); live.step(); });
  const onBit = { x: x + width / 2, y: y + height / 2 };
  assert.equal(await p.press(onBit), 'bit');
  p.up(onBit);
  const [a, b] = [p.told[0].grab, p.told[2].grab];
  assert.deepEqual(p.told, [{ grab: a, turn: 0, active: true, companion: null }, { grab: a, turn: 0, active: false, companion: null },
    { grab: b, turn: 0, active: true, companion: 'bit' }, { grab: b, turn: 0, active: false, companion: 'bit' }]);
  assert.ok(b > a && Math.floor(a / 2 ** 20) === PAGE && Math.floor(b / 2 ** 20) === PAGE);
});

test('only the primary button grabs a companion and clicks it on release', async () => {
  const p = await page(), clicks = [];
  p.runtime.on('click', ({ id }) => clicks.push(id));
  let part;
  const off = p.runtime.on('hitRegions', list => { part = list.find(r => r.id === 'bit').parts[0]; });
  await live.step();
  off();
  const at = { x: part.x + part.width / 2, y: part.y + part.height / 2 };
  for (const button of [2, 1, 3, 4]) {
    const took = p.mouse('down', at, { button });
    p.up(at);
    assert.deepEqual([took, p.told, clicks], [false, [], []], `button ${button}`);
  }
  assert.equal(p.mouse('down', at, { button: 0 }), 'bit');
  p.up(at);
  assert.deepEqual(p.told.map(t => t.active), [true, false]);
  assert.deepEqual(clicks, ['bit']);
});

test('a press that is used up without a grab is told to nobody', async () => {
  const p = await page();
  p.ball.plan.down = () => p.things.remove(p.ball);
  assert.deepEqual(await p.press(), { thing: 'ball', over: true });
  p.up(HERE);
  assert.deepEqual([p.told, p.ball.ends()], [[], [0, 1]]);
  p.ball.plan.down = null;
  await p.nextWorks('after it');
});

// How far a grab has come, and every way it can end: [up, cancel] it hears, and whether the page is the one that tells.
const STEPS = {
  'just pressed': () => {},
  'moved': p => p.mouse('move', THERE, { pressed: true }),
  'over another monitor': p => { p.mouse('move', THERE, { pressed: true }); p.mouse('move', OUTSIDE, { pressed: true }); },
};
const release = p => p.app({ type: 'release', grab: p.grab(), ...THERE }), cancel = p => p.app({ type: 'cancel', grab: p.grab() });
const ENDS = {
  'the page hears the release': { ends: [1, 0], end: p => p.up(THERE) },
  'the page hears it, then the app says it': { ends: [1, 0], end: p => { p.up(THERE); release(p); } },
  'the app says it, then the page hears it': { ends: [1, 0], end: p => { release(p); p.mouse('move', OUTSIDE, { pressed: true }); p.up(THERE); }, quiet: true },
  'only the app sees it': { ends: [1, 0], end: release, quiet: true },
  'only the app sees it, and says it twice': { ends: [1, 0], end: p => { release(p); release(p); cancel(p); }, quiet: true },
  'nobody hears it, and the pointer comes back without a button': { ends: [0, 1], end: p => p.mouse('move', THERE, { pressed: false }) },
  'the app ends it': { ends: [0, 1], end: cancel, quiet: true },
  'the page is paused': { ends: [0, 1], end: p => p.runtime.pause() },
  'the page is paused, and the app ends it too': { ends: [0, 1], end: p => { p.runtime.pause(); cancel(p); release(p); } },
  'it is paused and goes on before the button is up': { ends: [0, 1], end: p => { p.runtime.pause(); p.runtime.resume(); p.mouse('move', THERE, { pressed: true }); p.up(THERE); } },
  'the balls are switched off': { ends: [0, 1], end: p => p.runtime.setOptions({ weather: { balls: false } }) },
  'it is taken away': { ends: [0, 1], end: p => { p.things.remove(p.ball); release(p); p.up(THERE); } },
};
for (const [step, go] of Object.entries(STEPS)) for (const [how, { ends, end, quiet = false }] of Object.entries(ENDS)) {
  test(`${step}, ${how}: one end, and the next press works`, async () => {
    const p = await page();
    await p.press();
    go(p);
    end(p);
    assert.deepEqual(p.ball.ends(), ends);
    assert.deepEqual(p.told.map(t => t.active), quiet ? [true] : [true, false], 'the app ended it itself, or hears of it once');
    if (quiet) assert.deepEqual(live.released, [MOUSE], 'the browser lets go of the pointer');
    await p.nextWorks(how);
    assert.deepEqual(live.errors, []);
  });
}

test('the release the app saw is where it is let go', async () => {
  const p = await page();
  await p.press();
  p.app({ type: 'release', grab: p.grab(), ...OUTSIDE });
  assert.deepEqual(p.ball.points.at(-1), OUTSIDE);
});

test('a companion flung away before the page heard of the move: no click, and it is let go where the app saw it', async () => {
  const p = await page(), clicks = [];
  p.runtime.on('click', c => clicks.push(c.id));
  const { x, y, width, height } = await new Promise(done => { const off = p.runtime.on('hitRegions', list => { off(); done(list.find(r => r.id === 'bit').parts[0]); }); live.step(); });
  const onBit = { x: x + width / 2, y: y + height / 2 }, there = { x: onBit.x > 700 ? onBit.x - 400 : onBit.x + 400, y: 150 };
  assert.equal(await p.press(onBit), 'bit');
  p.app({ type: 'release', grab: p.grab(), ...there });
  await live.step(3);
  assert.deepEqual([clicks, Math.round(live.all.bit.x)], [[], Math.round(there.x)]);
  // Let go where it was pressed it is a click, as ever.
  await live.until(() => live.all.bit.anchor && live.all.bit.idle, 300);
  const again = await new Promise(done => { const off = p.runtime.on('hitRegions', list => { off(); done(list.find(r => r.id === 'bit').parts[0]); }); live.step(); });
  const now = { x: again.x + again.width / 2, y: again.y + again.height / 2 };
  assert.equal(await p.press(now), 'bit');
  p.app({ type: 'release', grab: p.grab(), ...now });
  assert.deepEqual(clicks, ['bit']);
});

test('a thing let go of is no work, whoever hears of it first', async () => {
  for (const { end } of [ENDS['the page hears the release'], ENDS['the app says it, then the page hears it'], ENDS['only the app sees it']]) {
    const p = await page(), { resting } = weather.calls.find(([name]) => name === 'createWeather')[1];
    const rested = resting();
    await p.press();
    p.mouse('move', THERE, { pressed: true });
    end(p);
    p.mouse('cancel', THERE);
    assert.equal(resting(), rested + 5 * 33);
    await live.stop(); live = null; weather.calls.length = 0;
  }
});

// ---------- one that comes in the hand from another monitor ----------

// What overlay.js does with a `hold` once the design is there.
function arrive(p, event) {
  const at = p.hand.arrives(event);
  if (at?.held) p.hand.holds(event, p.runtime.commands.hold(event.id, { ...at, pointerId: 'native' }));
  else if (at) p.runtime.commands.drop(event.id, at);
  return at;
}
const hold = (turn = 1, grab = 99) => ({ type: 'hold', id: 'bit', ...HERE, grab, turn });

test('it follows the cursor under the number it came with, and the app lets it go', async () => {
  const p = await page(), { bit } = live.all, event = hold();
  p.app(event); arrive(p, event);
  await live.step(3);
  p.hand.feed({ type: 'move', ...THERE, pressed: true, pointerId: 'native' });
  await live.step(3);
  assert.deepEqual([bit.held, bit.x], [true, THERE.x]);
  p.mouse('move', THERE, { pressed: false });
  p.app({ type: 'release', grab: 98, ...THERE });
  await live.step(2);
  assert.equal(bit.held, true, 'neither another pointer nor another number ends it');
  p.app({ type: 'release', grab: 99, ...THERE });
  await live.step(3);
  assert.deepEqual([bit.held, p.told], [false, []]);
  assert.ok(await live.until(() => bit.idle && bit.anchor, 300));
  await p.nextWorks('after it');
});

// What comes while its design is still loading.
const MEANWHILE = {
  'let go': { events: [{ type: 'pointer', ...OUTSIDE }, { type: 'release', grab: 99, ...THERE }], at: { ...THERE, held: false } },
  'the grab was ended': { events: [{ type: 'pointer', ...THERE }, { type: 'cancel', grab: 99 }], at: { ...THERE, held: false } },
  'paused, and on again': { events: [{ type: 'pause' }, { type: 'resume', stretch: 1 }], at: { ...HERE, held: false } },
  'gone on to the next monitor': { events: [{ type: 'remove', id: 'bit' }], at: null },
  'gone on, and back': { events: [{ type: 'remove', id: 'bit' }, hold(3)], at: null },
  'taken off the screen': { events: [{ type: 'vanish', id: 'bit' }], at: null },
  'moved on': { events: [{ type: 'pointer', ...THERE }], at: { ...THERE, held: true } },
  'an older grab ends': { events: [{ type: 'release', grab: 98, ...THERE }], at: { ...HERE, held: true } },
};
for (const [how, { events, at }] of Object.entries(MEANWHILE)) {
  test(`${how} while it is still loading: ${at ? `it is ${at.held ? 'in the hand' : 'put down, never picked up late'}` : 'it does not come here'}`, async () => {
    const p = await page(), event = hold(), { bit } = live.all;
    p.app(event);
    for (const e of events) p.app(e);
    assert.deepEqual(arrive(p, event), at);
    await live.step(3);
    assert.equal(bit.held, !!at?.held);
    if (at && !at.held) assert.ok(Math.abs(bit.x - at.x) < 40, `${bit.x}`);
    const later = events.find(e => e.type === 'hold');
    if (later) { arrive(p, later); await live.step(3); assert.equal(bit.held, true, 'the later one brings it'); }
    p.app({ type: 'release', grab: 99, ...THERE });
    assert.ok(await live.until(() => bit.idle && bit.anchor, 300));
    await p.nextWorks(how);
  });
}

test('grabbed here, over there and back again: one number, nothing told on the way, and the turn it is on with the end', async () => {
  const p = await page(), { duck } = live.all;
  const box = await new Promise(done => { const off = p.runtime.on('hitRegions', list => { off(); done(list.find(r => r.id === 'duck').parts[0]); }); live.step(); });
  assert.equal(await p.press({ x: box.x + box.width / 2, y: box.y + box.height / 2 }), 'duck');
  p.mouse('move', THERE, { pressed: true });
  await live.step(3);
  assert.equal(duck.held, true);
  const grab = p.grab(), away = { type: 'remove', id: 'duck', grab }, back = { type: 'hold', id: 'duck', ...THERE, grab, turn: 2 };
  p.app(away); p.hand.left('duck'); p.runtime.commands.remove('duck');
  assert.equal(p.told.length, 1, 'it only went on');
  p.app(back); arrive(p, back);
  await live.step(3);
  assert.equal(duck.held, true);
  p.up(THERE);                                                 // (the browser's pointer isn't the one that holds it any more)
  await live.step(3);
  assert.equal(duck.held, true);
  p.hand.lost('duck');
  assert.deepEqual(p.told.slice(1), [{ grab, turn: 2, active: false, companion: 'duck' }]);
  p.hand.lost('duck');
  assert.equal(p.told.length, 2);
});
