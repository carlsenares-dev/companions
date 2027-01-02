// Things a person can grab besides companions (runtime/things.js, gesture.js; README.md: Things that can be grabbed): who takes
// a press, that there is one gesture at a time and it ends once, and which boxes the host gets when. The thing is a
// stand-in, brought by a stand-in weather.   node --test tools/things.test.mjs
import test, { afterEach, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { startLive, design } from './live-runtime.mjs';
import * as weather from './lib/stand-in-weather.mjs';
import { standInThing, square } from './lib/stand-in-thing.mjs';
import { pointerAt } from '../engine/pointer.js';
import { overIn } from '../engine/world.js';

const { calls, plan } = weather;
let live = null, host = null, sent = [];                       // sent: every list of boxes the host got
beforeEach(() => { host = null; sent = []; plan.createWeather = given => { host = given; }; });
afterEach(async () => {
  await live?.stop(); live = null;
  calls.length = 0;
  for (const name of Object.keys(plan)) delete plan[name];
});

// Bit, resting on the floor, and the weather, which has run a few frames.
async function screen({ ids = ['bit'], snow = true } = {}) {
  live = await startLive({ designs: Object.fromEntries(ids.map(id => [id, design(id)])), weather: async () => weather,
    options: { companions: ids, alive: false, gatherings: 'never' } });
  live.runtime.on('hitRegions', list => sent.push(list));
  if (snow) live.runtime.setOptions({ weather: { kind: 'snow' } });
  await live.step(60);
  return live.runtime;
}
const last = () => sent.at(-1);
const boxOf = id => last().find(r => r.id === id) ?? null;
// A point on Bit that takes a click, and one where nobody is.
const onBit = () => { const { x, y, width, height } = boxOf('bit').parts[0]; return { x: x + width / 2, y: y + height / 2 }; };
const NOWHERE = { x: 5, y: 5 };
const around = ({ x, y }, side = 20) => square(x - side / 2, y - side / 2, side);
let pointerId = 0;                                             // of the latest press
// The pointer comes to a point and presses there; who takes it.
function press(pt, button) { live.input({ type: 'move', ...pt, pointerId: ++pointerId }); return live.input({ type: 'down', ...pt, pointerId, button }); }
const release = (pt, id = pointerId) => live.input({ type: 'up', ...pt, pointerId: id });
// Things with a box, known to the host for a while.
async function put(...things) { for (const thing of things) host.things.add(thing); await live.step(5); }
// Somebody presses Bit, and it hears of it as if nothing had been.
async function bitTakesTheNext(why) {
  const clicks = [], off = live.runtime.on('click', ({ id }) => clicks.push(id)), at = onBit();
  assert.equal(press(at), 'bit', why);
  release(at);
  off();
  assert.deepEqual(clicks, ['bit'], why);
  await live.step(5);
}

// ---------- what the host gets ----------

test('with no thing there the host gets what it always got, and no more often', async () => {
  const runtime = await screen();
  const { length } = sent;
  await live.step(3);
  await bitTakesTheNext();
  assert.equal(sent.length, length + 8, 'once a frame');
  assert.deepEqual(Object.keys(boxOf('bit')).sort(), ['height', 'id', 'parts', 'width', 'x', 'y']);
  assert.deepEqual(last().map(r => r.id), ['bit']);
  runtime.pause();
  assert.equal(sent.length, length + 8, 'and nothing at a pause');
  assert.deepEqual(live.released, []);
});

test("a thing's boxes come after the companions', marked exact and not rounded", async () => {
  await screen();
  const [a, b] = [{ x: 100.25, y: 50.5, width: 10.5, height: 4 }, { x: 98, y: 54.5, width: 16, height: 8.75 }];
  await put(standInThing('ball', { at: [a, b] }), standInThing('hidden'), standInThing('odd', { at: [{ ...a, x: NaN }, { ...a, width: 0 }, { ...b, height: -1 }] }));
  assert.deepEqual(last().map(r => r.id), ['bit', 'ball']);
  assert.deepEqual(boxOf('ball'), { id: 'ball', exact: true, x: 98, y: 50.5, width: 16, height: 12.75, parts: [a, b] });
});

test('a thing the host has not heard of yet takes no press', async () => {
  await screen();
  const ball = standInThing('ball', { at: square(100, 100) });
  host.things.add(ball);
  assert.equal(host.things.open(ball), false);
  assert.equal(press({ x: 110, y: 110 }), false);
  live.input({ type: 'move', ...NOWHERE, pointerId });
  await live.step(5);
  assert.equal(host.things.open(ball), true);
  ball.at = square(300, 300);
  assert.equal(press({ x: 310, y: 310 }), false, 'nor where it says it is now');
  assert.deepEqual(ball.heard, []);
  assert.deepEqual(press({ x: 110, y: 110 }), { thing: 'ball' }, 'but where the host has it');
});

test('every point of its box takes a press, the edges too, and none outside', async () => {
  await screen();
  const box = { x: 100.25, y: 50.5, width: 10.5, height: 4.25 }, ball = standInThing('ball', { at: box, takes: false });
  await put(ball);
  for (const [x, y, hit] of [[100.25, 50.5, 1], [110.75, 54.75, 1], [105, 52, 1], [100.2, 52, 0], [110.8, 52, 0], [105, 50.4, 0], [105, 54.8, 0]]) {
    ball.heard.length = 0;
    press({ x, y });
    assert.equal(ball.heard.length, hit, `${x}, ${y}`);
  }
});

test('nobody on screen, so nothing is drawn: no box', async () => {
  const runtime = await screen();
  const ball = standInThing('ball', { at: square(100, 100) });
  await put(ball);
  runtime.setOnScreen('bit', false);
  await live.step();
  assert.deepEqual(last(), []);
  assert.equal(press({ x: 110, y: 110 }), false);
  assert.deepEqual(ball.heard, []);
});

// ---------- before it moves, and where the pointer rests ----------

test('its box goes a frame before it does: a press on its way in that frame is used up, and nobody hears of it', async () => {
  await screen();
  const ball = standInThing('ball', { at: square(100, 100) }), open = [];
  await put(ball);
  plan.step = () => { open.push(host.things.open(ball)); if (open.length === 2) ball.at = null; };
  await live.step();
  await live.step();
  assert.equal(boxOf('ball'), null);
  assert.deepEqual(press({ x: 110, y: 110 }), { thing: 'ball', over: true }, 'it is still drawn there');
  await live.step();
  assert.deepEqual(open, [true, true, false], 'in the next step it can go');
  assert.equal(press({ x: 110, y: 110 }), false);
  assert.deepEqual(ball.heard, []);
});

test('a press in that last frame goes to nobody behind it either, and the next one gets through', async () => {
  await screen();
  const at = onBit(), front = standInThing('front', { front: true, at: around(at) });
  await put(front);
  front.at = null;
  await live.step();
  assert.deepEqual(press(at), { thing: 'front', over: true });
  live.input({ type: 'move', x: at.x + 40, y: at.y - 100, pressed: true, pointerId });
  release(at);
  await live.step(3);
  assert.deepEqual([front.heard, live.all.bit.held, boxOf('front')], [[], false, null]);
  await bitTakesTheNext();
});

// What can happen inside its own `down`, before it has given its hand.
const INSIDE = {
  'takes itself away': ball => host.things.remove(ball),
  'is replaced': () => host.things.add(standInThing('ball', { at: square(600, 300) })),
  'switches the weather off': () => off(),
  'pauses the runtime': () => live.runtime.pause(),
  'has the host put a companion in the hand': () => live.runtime.commands.hold('bit', { x: 400, y: 300, pointerId: 'native' }),
};
for (const [how, act] of Object.entries(INSIDE)) {
  test(`one that ${how} in its down: its hand hears one cancel, the press is used up, and the next one gets through`, async () => {
    await screen();
    const at = onBit(), ball = standInThing('ball', { front: true, at: around(at) });
    ball.plan.down = () => act(ball);
    await put(ball);
    assert.deepEqual(press(at), { thing: 'ball', over: true });
    const mine = pointerId;
    assert.deepEqual(ball.heard, ['down', 'cancel']);
    live.input({ type: 'move', ...NOWHERE, pressed: true, pointerId: mine });
    live.input({ type: 'up', ...NOWHERE, pointerId: mine });
    assert.deepEqual(ball.heard, ['down', 'cancel']);
    live.runtime.resume();
    host.things.remove(ball);
    live.input({ type: 'up', x: 400, y: 300, pointerId: 'native' });
    await live.until(() => live.all.bit.idle && boxOf('bit'), 300);
    await bitTakesTheNext(how);
    assert.deepEqual([ball.ends(), live.errors], [[0, 1], []]);
  });
}

test('one that comes to rest under the pointer takes no press there before the pointer has left and come back', async () => {
  await screen();
  const HERE = { x: 110, y: 110 }, ball = standInThing('ball', { at: null });
  await put(ball);
  live.input({ type: 'move', ...HERE, pointerId: 'mouse' });
  ball.at = square(100, 100);
  await live.step(3);
  assert.equal(boxOf('ball'), null);
  assert.equal(press(HERE), false);
  live.input({ type: 'move', x: 112, y: 112, pointerId: 'mouse' });
  await live.step();
  assert.equal(boxOf('ball'), null, 'still on it');
  live.input({ type: 'move', ...NOWHERE, pointerId: 'mouse' });
  await live.step(5);
  assert.ok(boxOf('ball'));
  live.input({ type: 'move', ...HERE, pointerId: 'mouse' });
  await live.step();
  assert.ok(boxOf('ball'), 'the pointer came to it');
  assert.deepEqual(press(HERE), { thing: 'ball' });
});

test('the same with one whose box moves under the pointer, and with a pointer that leaves the screen', async () => {
  await screen();
  const ball = standInThing('ball', { at: square(100, 100) });
  await put(ball);
  live.input({ type: 'move', x: 210, y: 210, pointerId: 'mouse' });
  ball.at = square(200, 200);
  await live.step();
  assert.equal(boxOf('ball'), null);
  live.input({ type: 'out', pointerId: 'mouse' });
  await live.step();
  assert.ok(boxOf('ball'));
});

test('a pointer that left and is there again at the same place is there, though nobody moved it', async () => {
  await screen();
  const HERE = { type: 'move', x: 110, y: 110, pointerId: 'mouse' }, ball = standInThing('ball', { at: null });
  await put(ball);
  live.input(HERE);
  live.input({ type: 'idle', ms: 40000 });
  live.input({ type: 'out', pointerId: 'mouse' });
  live.input(HERE);
  assert.equal(host.idle(), 40000);
  assert.deepEqual(pointerAt(), { x: 110, y: 110, hover: true }, 'for the eyes that follow it');
  ball.at = square(100, 100);
  await live.step(3);
  assert.equal(boxOf('ball'), null, 'one that comes to rest under it knows');
});

test('the pointer was there a moment before it, and the host says so late: it waits too', async () => {
  await screen();
  const HERE = { x: 110, y: 110 }, ball = standInThing('ball', { at: square(100, 100) });
  host.things.add(ball);
  await live.step(2);
  assert.ok(boxOf('ball'));
  live.input({ type: 'move', ...HERE, pointerId: 'mouse' });
  assert.equal(boxOf('ball'), null, 'the host hears at once');
  assert.equal(press(HERE), false);
  await live.step();
  assert.equal(press(HERE), false);
  assert.deepEqual(ball.heard, []);
  live.input({ type: 'move', ...NOWHERE, pointerId });
  await live.step(5);
  assert.deepEqual(press(HERE), { thing: 'ball' });
});

test('after a pause the pointer is where it was: one it rests on waits', async () => {
  const runtime = await screen();
  const HERE = { x: 110, y: 110 }, ball = standInThing('ball');
  await put(ball);
  live.input({ type: 'move', ...HERE, pointerId: 'mouse' });
  ball.at = square(100, 100);
  await live.step();
  runtime.pause(); runtime.resume();
  await live.step();
  assert.equal(boxOf('ball'), null);
});

// ---------- who takes a press ----------

test('asked in the reverse of the order they are drawn: in front, the companions, the others; the last one first', async () => {
  await screen();
  const at = onBit(), box = around(at), order = [];
  const says = id => ({ plan: { down: () => order.push(id) }, at: box, takes: false });
  await put(standInThing('front 1', { front: true, ...says('front 1') }), standInThing('back 1', says('back 1')),
    standInThing('front 2', { front: true, ...says('front 2') }), standInThing('back 2', says('back 2')));
  assert.equal(press(at), 'bit');
  assert.deepEqual(order, ['front 2', 'front 1'], 'the companion takes it before those behind it');
  release(at);
  await live.step(3);
  order.length = 0;
  live.runtime.commands.remove('bit');
  live.runtime.setOnScreen('bit', true);
  await live.step();
  live.all.bit.alpha = 0;                                      // (it's there, and can't be clicked)
  assert.equal(press(at), false);
  assert.deepEqual(order, ['front 2', 'front 1', 'back 2', 'back 1']);
});

test('one in front of Bit takes the press, one behind it does not', async () => {
  await screen();
  const at = onBit(), front = standInThing('front', { front: true, at: around(at) }), back = standInThing('back', { at: around(at) });
  await put(back);
  assert.equal(press(at), 'bit');
  release(at);
  await live.step(5);
  await put(front);
  live.input({ type: 'move', ...NOWHERE, pointerId: 'mouse' });
  await live.step(5);
  assert.deepEqual(press(at), { thing: 'front' });
  assert.deepEqual([front.heard, back.heard], [['down'], []]);
  assert.equal(live.all.bit.held, false);
});

test('a second press is refused before anybody is asked, whatever is in the hand', async () => {
  const runtime = await screen();
  const ball = standInThing('ball', { at: square(100, 100) }), other = standInThing('other', { at: square(200, 100) });
  await put(ball, other);
  const bit = onBit(), onBall = { x: 110, y: 110 }, onOther = { x: 210, y: 110 };
  const refused = why => { for (const pt of [onOther, onBit()]) assert.equal(live.input({ type: 'down', ...pt, pointerId: 'second' }), false, why); assert.deepEqual(other.heard, [], why); };
  press(onBall); refused('a thing');
  release(onBall);
  press(bit); refused('a companion');
  release(bit);
  await live.step(5);
  runtime.commands.hold('bit', { x: 400, y: 300, pointerId: 'native' });
  refused('held by the host');
  live.input({ type: 'up', x: 400, y: 300, pointerId: 'second' });
  await live.step(3);
  assert.equal(live.all.bit.held, true, "another pointer's button ends nothing");
});

// ---------- in the hand ----------

test('in the hand it hears where the pointer goes, and one up at the end', async () => {
  await screen();
  const ball = standInThing('ball', { at: square(100, 100) });
  await put(ball);
  press({ x: 110, y: 110 });
  live.input({ type: 'move', x: 150, y: 120, pointerId });
  live.input({ type: 'move', x: 1, y: 1, pointerId: 'another' });
  await live.step();
  release({ x: 151, y: 121 });
  release({ x: 151, y: 121 });
  assert.deepEqual(ball.heard, ['down', 'move', 'up']);
  assert.deepEqual(ball.points, [{ x: 110, y: 110 }, { x: 150, y: 120 }, { x: 151, y: 121 }]);
  assert.deepEqual(live.released, [], 'the input let go by itself');
  await bitTakesTheNext();
});

test('in the hand its box stays as it was at the press, and is asked for again when it is let go', async () => {
  await screen();
  const ball = standInThing('ball', { at: square(100, 100) });
  await put(ball);
  press({ x: 110, y: 110 });
  const { boxes } = ball, before = boxOf('ball');
  ball.at = square(500, 500);
  live.input({ type: 'move', x: 300, y: 300, pointerId });
  await live.step(3);
  assert.deepEqual([boxOf('ball'), ball.boxes], [before, boxes]);
  ball.at = null;
  release({ x: 300, y: 300 });
  assert.equal(boxOf('ball'), null, 'the host hears at once');
  assert.equal(press({ x: 110, y: 110 }), false, 'nothing is left where it was');
});

test('clicked, and still where it was: it takes the next click too', async () => {
  await screen();
  const ball = standInThing('ball', { at: square(100, 100) });
  await put(ball);
  for (let i = 0; i < 2; i++) { assert.deepEqual(press({ x: 110, y: 110 }), { thing: 'ball' }); release({ x: 110, y: 110 }); await live.step(); }
  assert.deepEqual(ball.ends(), [2, 0]);
});

const off = () => live.runtime.setOptions({ weather: { kind: 'off' } });
const broken = () => { throw new Error('broken'); };
// Each way its gesture ends besides the person letting go. `released`: the pointers the input has to let go of. `ended`: the weather is over.
const balls = on => live.runtime.setOptions({ weather: { balls: on } });
const ENDS = {
  'the system took the pointer away': { released: 0, end: () => live.input({ type: 'cancel', ...NOWHERE, pointerId }) },
  'its pointer moves on without a button down': { released: 0, end: () => live.input({ type: 'move', ...NOWHERE, pressed: false, pointerId }) },
  'removed': { end: ball => host.things.remove(ball) },
  'another one takes its place': { end: () => host.things.add(standInThing('ball', { at: square(600, 300) })) },
  'the weather is switched off': { end: off },
  'the balls are switched off': { end: () => balls(false) },
  'the runtime is paused, and the balls switched off meanwhile': { end: () => { live.runtime.pause(); balls(false); }, after: () => live.runtime.resume() },
  'an error in the weather, in a frame': { ended: true, end: async () => { plan.step = broken; await live.step(); } },
  'an error in what it draws': { ended: true, end: async () => { plan.drawFront = broken; await live.step(); } },
  'an error when the host asks how fast it moves': { ended: true, end: () => { plan.level = broken; live.runtime.inspect.weatherLevel(); } },
  'an error in its own move': { ended: true, end: ball => { ball.plan.move = broken; live.input({ type: 'move', x: 9, y: 9, pointerId }); } },
  'the runtime is paused': { end: () => live.runtime.pause(), after: () => live.runtime.resume() },
  'the runtime is paused, and the weather switched off meanwhile': { end: () => { live.runtime.pause(); off(); }, after: () => live.runtime.resume() },
  'the host puts a companion in the hand': { end: () => live.runtime.commands.hold('bit', { x: 400, y: 300, pointerId: 'native' }),
    after: () => live.input({ type: 'up', x: 400, y: 300, pointerId: 'native' }) },
};
for (const [how, { end, after, released = 1, ended = false }] of Object.entries(ENDS)) {
  test(`${how}: one cancel, and the next press gets through`, async () => {
    await screen();
    const order = [], ball = standInThing('ball', { at: square(100, 100), plan: { cancel: () => order.push('cancel', live.released.length) } });
    await put(ball);
    press({ x: 110, y: 110 });
    const mine = pointerId;
    await end(ball);
    assert.deepEqual(ball.ends(), [0, 1]);
    assert.deepEqual(order, ['cancel', 0], 'the pointer is let go after it has heard');
    assert.deepEqual(live.released, Array(released).fill(mine));
    delete ball.plan.move;
    const { length } = ball.heard;
    live.input({ type: 'move', x: 120, y: 120, pointerId: mine });
    release({ x: 120, y: 120 }, mine);
    assert.equal(ball.heard.length, length, 'what comes late is dropped');
    await after?.();
    for (const name of ['step', 'drawFront', 'level']) delete plan[name];
    await live.until(() => live.all.bit.idle && boxOf('bit'), 300);
    await bitTakesTheNext(how);
    assert.deepEqual(ball.ends(), [0, 1]);
    assert.equal(live.changes.filter(c => c.type === 'weather-failed').length, ended ? 1 : 0);
    assert.deepEqual(live.failed(), []);
  });
}

test('the runtime goes: one cancel, and nothing after it', async () => {
  const runtime = await screen();
  const ball = standInThing('ball', { at: square(100, 100) });
  await put(ball);
  press({ x: 110, y: 110 });
  const { length } = sent;
  await live.stop(); live = null;
  assert.deepEqual(ball.ends(), [0, 1]);
  assert.deepEqual(sent.at(-1), []);
  assert.ok(sent.length > length);
  assert.equal(runtime.inspect.weatherLevel(), 'still');
});

test('when it hears of the end, nothing is in the hand any more', async () => {
  await screen();
  const at = onBit(), taken = [];
  for (const how of ['up', 'cancel']) {
    const ball = standInThing('ball', { at: square(100, 100), plan: { [how]: () => {
      taken.push(live.input({ type: 'down', ...at, pointerId: 'next' }));
      live.input({ type: 'cancel', ...at, pointerId: 'next' });
    } } });
    live.input({ type: 'move', ...NOWHERE, pointerId });
    await put(ball);
    press({ x: 110, y: 110 });
    if (how === 'up') release({ x: 110, y: 110 }); else host.things.remove(ball);
    assert.deepEqual(ball.ends(), how === 'up' ? [1, 0] : [0, 1]);
  }
  assert.deepEqual(taken, ['bit', 'bit']);
});

// ---------- one that gives way ----------

// One that gives way, when its press didn't move too.
function giving(id, options = {}) {
  const thing = standInThing(id, options);
  thing.lets = true;
  thing.plan.up = pt => { if (!thing.heard.slice(thing.heard.lastIndexOf('down')).includes('move')) host.things.lets(thing); return pt; };
  return thing;
}
const HERE = { x: 110, y: 110 };
const click = (at, button) => { const took = press(at, button); release(at); return took; };
const LONG = 303;                                              // frames: 10 s and no more

test('clicked, it gives way: its boxes are gone at once, only its own, and the next press goes to what lies behind', async () => {
  await screen();
  const at = onBit(), thing = giving('thing', { front: true, at: around(at) }), other = giving('other', { at: square(300, 100) });
  await put(thing, other);
  assert.deepEqual([boxOf('thing').lets, boxOf('bit').lets], [true, undefined], 'the host can tell which one does');
  const { length } = sent;
  assert.deepEqual(click(at), { thing: 'thing' });
  assert.ok(sent.length > length, 'the host hears before the next frame');
  assert.deepEqual(last().map(r => r.id), ['bit', 'other']);
  assert.equal(host.things.open(thing), false);
  await bitTakesTheNext('at once');
  live.input({ type: 'move', ...NOWHERE, pointerId });
  await live.step(100);
  assert.deepEqual(click({ x: 310, y: 110 }), { thing: 'other' }, 'the others stay as they were');
  assert.equal(click(at), 'bit');
});

test('a drag is no click: it stays', async () => {
  await screen();
  const thing = giving('thing', { at: square(100, 100) });
  await put(thing);
  press(HERE);
  live.input({ type: 'move', x: 118, y: 110, pointerId });
  release({ x: 118, y: 110 });
  await live.step();
  assert.ok(boxOf('thing'));
});

test('it takes presses again once 10 seconds have gone and the pointer is off it, and not before', async () => {
  await screen();
  const thing = giving('thing', { at: square(100, 100) });
  await put(thing);
  click(HERE);
  live.input({ type: 'move', ...NOWHERE, pointerId });
  await live.step(LONG);
  assert.equal(boxOf('thing'), null, 'the pointer left long ago, and it is still too early');
  assert.equal(press(HERE), false);
  live.input({ type: 'move', ...NOWHERE, pointerId });
  await live.step(5);
  assert.ok(boxOf('thing'));
  assert.deepEqual(press(HERE), { thing: 'thing' });
  release(HERE);

  // The pointer rests on it all the while.
  await live.step(LONG + 60);
  assert.equal(boxOf('thing'), null, 'the time is over, and the pointer never left');
  assert.equal(press(HERE), false);
  live.input({ type: 'move', ...NOWHERE, pointerId });
  await live.step();
  assert.ok(boxOf('thing'));

  // It left, and came back before the time was over.
  live.input({ type: 'move', ...HERE, pointerId });
  await live.step(5);
  live.input({ type: 'move', ...NOWHERE, pointerId });
  await live.step(5);
  click(HERE);
  live.input({ type: 'move', ...NOWHERE, pointerId });
  await live.step(5);
  live.input({ type: 'move', ...HERE, pointerId });
  await live.step(LONG);
  assert.equal(boxOf('thing'), null, 'like any other that comes to where the pointer rests');
  live.input({ type: 'move', ...NOWHERE, pointerId });
  await live.step();
  assert.ok(boxOf('thing'));
});

test('another button than the left: it gives way unasked, nothing is in the hand, and the next press is for what lies behind', async () => {
  await screen();
  const at = onBit(), thing = giving('thing', { front: true, at: around(at) });
  for (const button of [2, 1]) {
    await put(thing);
    const { length } = sent;
    assert.deepEqual(click(at, button), { thing: 'thing', over: true });
    assert.ok(sent.length > length && !boxOf('thing'), 'the host hears before the next frame');
    assert.deepEqual([thing.heard, live.all.bit.held], [[], false]);
    assert.equal(click(at, button), false);
    assert.equal(click(at, 0), 'bit');
    host.things.remove(thing);
    live.input({ type: 'move', ...NOWHERE, pointerId });
    assert.ok(await live.until(() => live.all.bit.idle), 'back from its hop before the next button');
  }
});

test('only the primary button picks up a companion, any picks up a thing that gives no way, and an omitted button counts as primary', async () => {
  await screen();
  const ball = standInThing('ball', { at: square(100, 100) }), thing = giving('thing', { at: square(200, 100) });
  await put(ball, thing);
  const clicked = [];
  live.runtime.on('click', ({ id }) => clicked.push(id));
  for (const button of [1, 2, 3, 4]) assert.equal(click(onBit(), button), false);
  assert.deepEqual(clicked, []);
  assert.equal(click(onBit()), 'bit');
  assert.deepEqual(clicked, ['bit']);
  assert.deepEqual(click(HERE, 2), { thing: 'ball' });
  assert.deepEqual([ball.heard, !!boxOf('ball')], [['down', 'up'], true]);
  for (const button of [undefined, 0]) {
    assert.deepEqual(press({ x: 210, y: 110 }, button), { thing: 'thing' }, String(button));
    live.input({ type: 'move', x: 212, y: 110, pointerId });
    release({ x: 212, y: 110 });
    await live.step();
    assert.ok(boxOf('thing'), String(button));
  }
});

const wheel = at => live.input({ type: 'activity', wheel: true, ...at });

test('a turn of the wheel: the one that would be asked first for a press there gives way, and only that one', async () => {
  await screen();
  const at = onBit(), ball = standInThing('ball', { front: true, at: around(at) });
  const [front, back, under, away] = [giving('front', { front: true, at: around(at) }), giving('back', { at: square(100, 100) }),
    giving('under', { at: [around(at), square(100, 100)] }), giving('away', { at: square(300, 300) })];
  await put(under, back, away, front);
  const there = () => last().map(r => r.id).filter(id => id !== 'bit').sort().join(' ');
  assert.equal(there(), 'away back front under');
  live.input({ type: 'activity' });
  wheel(NOWHERE);
  assert.equal(there(), 'away back front under', 'a press says that too, and the wheel turned beside them');
  const { length } = sent;
  wheel(at);
  assert.equal(sent.length, length + 1, 'the host hears before the next frame');
  assert.equal(there(), 'away back under');
  wheel(at);
  assert.equal(there(), 'away back under', 'a companion is before the one behind it');
  wheel(HERE);
  assert.equal(there(), 'away under', 'the last one first');
  wheel(HERE);
  assert.equal(there(), 'away');
  await put(ball);
  wheel(at);
  assert.equal(there(), 'away ball', 'one that gives no way stays');
  press({ x: 310, y: 310 });
  live.input({ type: 'move', x: 312, y: 310, pointerId });
  wheel({ x: 312, y: 310 });
  release({ x: 312, y: 310 });
  assert.equal(there(), 'away ball', 'nor does one in the hand, then or once it is let go');
});

test('told to while it is in the hand, it gives way once it is let go', async () => {
  await screen();
  const ball = standInThing('ball', { at: square(100, 100) });
  await put(ball);
  press(HERE);
  host.things.lets(ball);
  await live.step(2);
  assert.ok(boxOf('ball'));
  live.input({ type: 'move', x: 111, y: 111, pointerId });
  release({ x: 111, y: 111 });
  assert.deepEqual([ball.ends(), boxOf('ball')], [[1, 0], null]);
  // Held longer than it gives way for, it still does from then on.
  live.input({ type: 'move', ...NOWHERE, pointerId });
  await live.step(LONG + 60);
  live.input({ type: 'move', ...HERE, pointerId });
  await live.step(5);
  press(HERE);
  host.things.lets(ball);
  await live.step(LONG + 60);
  release(HERE);
  assert.deepEqual([ball.ends(), boxOf('ball')], [[2, 0], null]);
  host.things.lets(standInThing('nowhere'));
  assert.deepEqual(live.errors, []);
});

// ---------- one just set down where the pointer is ----------

// Dragged from HERE to THERE, where it lies from then on. `placed`: it says that a person has just set it down.
const THERE = { x: 310, y: 210 };
async function setDown(placed) {
  const thing = giving('thing', { at: square(100, 100), plan: {} });
  thing.placed = () => (typeof placed === 'function' ? placed() : placed);
  thing.plan.up = () => { thing.at = around(THERE); };
  await put(thing);
  press(HERE);
  live.input({ type: 'move', ...THERE, pointerId });
  release(THERE);
  return thing;
}

test('set down where the pointer is, it can be taken again at once, and a moment later too', async () => {
  await screen();
  const thing = await setDown(true);
  assert.deepEqual(boxOf('thing').parts, [around(THERE)], 'the host hears at once');
  assert.deepEqual(press(THERE), { thing: 'thing' }, 'though the pointer moved on it just now');
  release(THERE);
  await live.step();
  thing.placed = () => false;
  await live.step(3);
  assert.deepEqual(press(THERE), { thing: 'thing' }, 'it was there already when that was over');
});

test('one that is new where the pointer let go of another can be taken right away, and the host hears of it once', async () => {
  await screen();
  const ball = standInThing('ball', { at: square(100, 100) }), thing = giving('thing', { at: around(THERE) });
  thing.placed = () => true;
  ball.plan.up = () => { host.things.remove(ball); host.things.add(thing); };
  await put(ball);
  press(HERE);
  live.input({ type: 'move', ...THERE, pointerId });
  release(THERE);
  await live.step();
  assert.ok(boxOf('thing'));
  const { length } = sent;
  live.input({ type: 'move', ...THERE, pointerId });
  assert.equal(sent.length, length, 'the pointer moves on it a moment later, and nothing is new');
  assert.deepEqual(press(THERE), { thing: 'thing' });
});

test('one that says no such thing waits there until the pointer has left', async () => {
  await screen();
  await setDown(false);
  await live.step(5);
  assert.equal(boxOf('thing'), null);
  assert.equal(press(THERE), false);
});

test('one that gave way since stays away, whatever it says of where it was set down', async () => {
  await screen();
  const thing = await setDown(true);
  press(THERE);
  thing.plan.up = () => host.things.lets(thing);
  release(THERE);
  await live.step(LONG + 60);
  assert.equal(boxOf('thing'), null);
  live.input({ type: 'move', ...NOWHERE, pointerId });
  await live.step();
  assert.ok(boxOf('thing'));
});

test('an error in what it says of that ends the weather, like any other of its own', async () => {
  await screen();
  await setDown(broken);
  assert.equal(live.changes.filter(c => c.type === 'weather-failed').length, 1);
  assert.equal(boxOf('thing'), null);
  await live.step(3);
  assert.deepEqual(live.failed(), []);
  await bitTakesTheNext();
});

// ---------- what lies over the windows ----------

test('a box can ask whether something lies over the windows there; a world that says nothing has none', async () => {
  await screen();
  const box = { x: 100, y: 100, width: 40, height: 10 }, over = (l, t, r, b) => { live.screen.over = [{ l: 900, t: 700, r: 950, b: 750 }, { l, t, r, b }]; };
  assert.equal(overIn(box), false);
  for (const [there, ...at] of [[true, 110, 90, 130, 200], [true, 90, 90, 101, 101], [true, 139, 109, 300, 300], [true, 105, 102, 110, 104], [true, 0, 0, 1000, 600],
    [false, 80, 90, 100, 200], [false, 140, 90, 200, 200], [false, 90, 60, 200, 100], [false, 90, 110, 200, 200]]) {
    over(...at);
    await live.step();
    assert.equal(overIn(box), there, at.join(' '));
  }
  const thing = giving('thing', { at: null });
  thing.box = () => (overIn(box) ? null : box);
  await put(thing);
  assert.ok(boxOf('thing'));
  over(110, 90, 130, 200);
  await live.step(2);
  assert.equal(boxOf('thing'), null);
  live.screen.over = [];
  await live.step();
  assert.ok(boxOf('thing'));
});

// ---------- the companions' own gesture ends the same way ----------

test('a companion taken off, or replaced, while it is pressed: the next press gets through', async () => {
  const runtime = await screen({ ids: ['bit', 'duck'] });
  const at = onBit();
  press(at);
  runtime.setOnScreen('duck', false);
  runtime.setOnScreen('bit', false);
  runtime.setOnScreen('duck', true);
  await live.step(60);
  const { x, y, width, height } = boxOf('duck').parts[0];
  assert.equal(press({ x: x + width / 2, y: y + height / 2 }), 'duck');
  assert.deepEqual(live.released, [], 'the app may be moving it to another screen: it lets go itself');
});

test('the host puts one in the hand while another is dragged: that one is let go', async () => {
  const runtime = await screen({ ids: ['bit', 'duck'] });
  const at = onBit();
  press(at);
  live.input({ type: 'move', x: at.x + 40, y: at.y - 200, pointerId });
  await live.step(5);
  assert.equal(live.all.bit.held, true);
  runtime.commands.hold('duck', { x: 700, y: 200, pointerId: 'native' });
  await live.step(5);
  assert.deepEqual([live.all.bit.held, live.all.duck.held], [false, true]);
});

test("a host that doesn't say which pointer it is: its moves count with nothing in the hand, and end nothing that is", async () => {
  await screen();
  for (const e of [{ type: 'move', ...NOWHERE }, { type: 'move', ...NOWHERE, pressed: false }, { type: 'up', ...NOWHERE }, { type: 'cancel' }, { type: 'out' }]) {
    assert.doesNotThrow(() => live.input(e), JSON.stringify(e));
  }
  const at = onBit(), clicks = [];
  live.runtime.on('click', ({ id }) => clicks.push(id));
  assert.equal(press(at), 'bit');
  live.input({ type: 'move', ...at, pressed: false });
  release(at);
  assert.deepEqual(clicks, ['bit']);
});

test('a companion whose pointer moves on without a button down is let go, and the next press gets through', async () => {
  await screen();
  const at = onBit(), up = { x: at.x + 40, y: at.y - 200 };
  press(at);
  live.input({ type: 'move', ...up, pressed: true, pointerId });
  await live.step(5);
  assert.equal(live.all.bit.held, true);
  live.input({ type: 'move', ...up, pressed: false, pointerId });
  await live.step(3);
  assert.equal(live.all.bit.held, false);
  assert.ok(await live.until(() => live.all.bit.idle && live.all.bit.anchor && boxOf('bit'), 300));
  await bitTakesTheNext();
});

test('while paused nothing comes into the hand: the host puts one there, and it drops from there afterwards', async () => {
  const runtime = await screen(), { bit } = live.all;
  runtime.pause();
  assert.equal(runtime.commands.hold('bit', { x: 400, y: 200, pointerId: 'native' }), false);
  runtime.resume();
  live.input({ type: 'move', x: 700, y: 100, pressed: true, pointerId: 'native' });
  await live.step(2);
  assert.deepEqual([bit.held, bit.x], [false, 400]);
  assert.ok(bit.y < 500, `${bit.y}: from where the cursor was`);
  assert.ok(await live.until(() => bit.idle && bit.anchor, 300));
  await bitTakesTheNext();
});

test('the host lets one go at a place: it drops from there as from the hand, also one that was not here', async () => {
  const runtime = await screen({ ids: ['bit', 'duck'] }), { duck } = live.all;
  runtime.commands.remove('duck');
  assert.equal(runtime.commands.drop('duck', { x: 500, y: 150 }), true);
  await live.step(2);
  assert.deepEqual([duck.held, live.cast.includes(duck)], [false, true]);
  assert.ok(duck.y < 400 && Math.abs(duck.x - 500) < 40);
  assert.ok(await live.until(() => duck.idle && duck.anchor, 300));
  assert.equal(runtime.commands.drop('duck', { x: NaN, y: 0 }), false);
});

// ---------- the owner's end ----------

test('a replacement cannot outlive weather ended by cancelling the old hand', async () => {
  await screen();
  const ball = standInThing('ball', { at: square(100, 100), plan: { cancel: broken } });
  await put(ball);
  assert.deepEqual(press({ x: 110, y: 110 }), { thing: 'ball' });
  host.things.add(standInThing('ball', { at: square(300, 100) }));
  off();
  await live.step(5);
  assert.deepEqual(live.errors.map(e => e.message), ['broken']);
  assert.equal(boxOf('ball'), null);
  assert.equal(press({ x: 310, y: 110 }), false);
});

for (const also of ['box', 'down', 'move', 'up', 'cancel']) {
  test(`an error in its ${also}: the weather is over, once, and the companions go on`, async () => {
    await screen();
    const ball = standInThing('ball', { at: square(100, 100) }), other = standInThing('other', { at: square(200, 100) });
    await put(ball, other);
    ball.plan[also] = broken;
    if (also !== 'box') assert.deepEqual(press({ x: 110, y: 110 }), also === 'down' ? false : { thing: 'ball' });
    if (also === 'move') live.input({ type: 'move', x: 9, y: 9, pointerId });
    if (also === 'up') release({ x: 110, y: 110 });
    if (also === 'cancel') live.input({ type: 'cancel', x: 110, y: 110, pointerId });
    await live.step();
    assert.deepEqual(last().map(r => r.id), ['bit'], 'all of its things are gone');
    assert.deepEqual(ball.ends(), { box: [0, 0], down: [0, 0], move: [0, 1], up: [1, 0], cancel: [0, 1] }[also]);
    assert.deepEqual(live.errors.map(e => e.message), ['broken']);
    assert.equal(live.changes.filter(c => c.type === 'weather-failed').length, 1);
    assert.deepEqual(live.cast.map(me => me.design.id), ['bit']);
    ball.plan[also] = undefined;
    host.things.add(ball);
    await live.step();
    assert.equal(boxOf('ball'), null, 'it can bring none any more');
    await bitTakesTheNext();
  });
}

test('switched off its things are gone at once, also while paused; off and on again it hears of the off first', async () => {
  const runtime = await screen();
  const ball = standInThing('ball', { at: square(100, 100) });
  await put(ball);
  off();
  assert.deepEqual(last().map(r => r.id), ['bit'], 'before the next frame');
  host.things.add(ball);
  runtime.setOptions({ weather: { kind: 'snow' } });
  calls.length = 0;
  await live.step();
  assert.equal(boxOf('ball'), null);
  assert.deepEqual(calls.filter(([name]) => name === 'set').map(([, { kind }]) => kind), ['off', 'snow']);
  await put(ball);
  assert.ok(boxOf('ball'));
  runtime.pause();
  assert.deepEqual(last().map(r => r.id), ['bit'], 'paused it has no box');
  off();
  runtime.setOptions({ weather: { kind: 'snow' } });
  runtime.resume();
  calls.length = 0;
  await live.step();
  assert.equal(boxOf('ball'), null);
  assert.deepEqual(calls.filter(([name]) => name === 'set').map(([, { kind }]) => kind), ['off', 'snow']);
});

// What it was told since `calls` was emptied: [kind, balls].
const toldOf = () => calls.filter(([name]) => name === 'set').map(([, chosen]) => [chosen.kind, chosen.balls]);
test('without balls its things are gone at once, also while paused, none can be added, and the weather goes on', async () => {
  const runtime = await screen();
  const ball = standInThing('ball', { at: square(100, 100) });
  await put(ball);
  calls.length = 0;
  balls(false);
  assert.deepEqual(last().map(r => r.id), ['bit'], 'before the next frame');
  assert.equal(host.things.open(ball), false);
  host.things.add(ball);
  await live.step(3);
  assert.equal(boxOf('ball'), null);
  assert.deepEqual(toldOf(), [['snow', false]], 'told once');
  assert.ok(calls.filter(([name]) => name === 'step').length === 3 && !calls.some(([name]) => name === 'destroy'), 'it goes on');
  balls(true);
  await put(ball);
  assert.ok(boxOf('ball'));
  runtime.pause();
  balls(false);
  runtime.resume();
  await live.step(3);
  assert.equal(boxOf('ball'), null, 'nor afterwards');
});

test('balls off and on again before the next frame: it hears of both, and of a weather switched off with them once', async () => {
  const runtime = await screen();
  const ball = standInThing('ball', { at: square(100, 100) });
  const next = async () => { calls.length = 0; await live.step(2); return toldOf(); };
  await put(ball);
  balls(false); balls(true);
  assert.deepEqual(await next(), [['snow', false], ['snow', true]]);
  assert.equal(boxOf('ball'), null);
  await put(ball);
  off(); balls(false); balls(true); runtime.setOptions({ weather: { kind: 'snow' } });
  assert.deepEqual(await next(), [['off', false], ['snow', true]]);
  balls(false);
  assert.deepEqual(await next(), [['snow', false]]);
  runtime.setOptions({ weather: { often: 'often' } });
  assert.deepEqual(await next(), [['snow', false]], 'another choice meanwhile is only told');
  off(); runtime.setOptions({ weather: { kind: 'snow' } });
  assert.deepEqual(await next(), [['off', false], ['snow', false]]);
});
