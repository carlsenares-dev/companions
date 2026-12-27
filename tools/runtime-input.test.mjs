// The runtime's browser input (runtime/input.js): it takes all its listeners away again, also when it can't have one of them;
// and a runtime whose host fails to stop still ends for good. (A page that hides removeEventListener: web/check.mjs.)
import test from 'node:test';
import assert from 'node:assert/strict';
import { createBrowserInput } from '../runtime/input.js';
import { live } from './lib/live.mjs';
import { env } from '../engine/core.js';
import { shows } from '../engine/lost.js';

// A page and the companions' canvas on it. `fails`: the listener that can't be had, counted from 1.
function stage({ fails = 0 } = {}) {
  let asked = 0;
  class Place extends EventTarget {
    addEventListener(...args) { if (++asked === fails) throw new Error('Not here'); super.addEventListener(...args); }
  }
  const page = new Place(), canvas = Object.assign(new Place(), { captured: new Set(), getBoundingClientRect: () => ({ left: 10, top: 20 }),
    setPointerCapture(id) { this.captured.add(id); }, releasePointerCapture(id) { this.captured.delete(id); }, hasPointerCapture(id) { return this.captured.has(id); } });
  const heard = [], clock = { now: 0 }, input = createBrowserInput({ target: canvas, activityTarget: page, now: () => clock.now });
  const tell = (place, type, more = {}) => { const e = Object.assign(new Event(type, { cancelable: true }), { clientX: 30, clientY: 50, pointerId: 1, pointerType: 'mouse', buttons: 0, ...more }); place.dispatchEvent(e); return e; };
  const all = () => {
    heard.length = 0;
    for (const type of ['pointermove', 'pointerout', 'keydown', 'wheel', 'pointerdown']) tell(page, type);
    for (const type of ['pointerdown', 'pointerup', 'pointercancel', 'lostpointercapture']) tell(canvas, type);
    return heard.map(e => e.type).join(' ');
  };
  return { page, canvas, clock, input, tell, all, count: () => asked, start: (answer = () => true) => input.subscribe(e => { heard.push(e); return answer(e); }), heard };
}
const EVERYTHING = 'move out key activity activity down up cancel cancel';

test('it hears the pointer, the keys and the wheel, and nothing after it has ended', () => {
  const s = stage(), end = s.start();
  assert.equal(s.all(), EVERYTHING);
  assert.deepEqual(s.heard[0], { type: 'move', x: 20, y: 30, pointerId: 1, pointerType: 'mouse', pressed: false });
  const down = s.tell(s.canvas, 'pointerdown');
  assert.ok(down.defaultPrevented && s.canvas.captured.has(1), "a press on a companion is the companion's");
  end();
  assert.equal(s.canvas.captured.size, 0, 'the pointer is let go of');
  assert.equal(s.all(), '');
  const again = s.start();
  assert.equal(s.all(), EVERYTHING, 'it can start again');
  again();
});

test('a press says which button it was, and a turn of the wheel where', () => {
  const s = stage(), end = s.start();
  for (const button of [0, 2]) s.tell(s.canvas, 'pointerdown', { button });
  assert.deepEqual(s.heard.splice(0), [0, 2].map(button => ({ type: 'down', x: 20, y: 30, pointerId: 1, button })));
  s.tell(s.page, 'wheel', { clientX: 50, clientY: 70 });
  s.tell(s.page, 'pointerdown', { button: 2 });
  assert.deepEqual(s.heard, [{ type: 'activity', wheel: true, x: 40, y: 50 }, { type: 'activity' }]);
  end();
});

test('a press that is on nobody stays the page\'s', () => {
  const s = stage(), end = s.start(() => false), down = s.tell(s.canvas, 'pointerdown');
  assert.ok(!down.defaultPrevented && !s.canvas.captured.size);
  end();
});

test('the runtime can let go of a pointer before its button does; one it never had stays as it is', () => {
  const s = stage(), end = s.start();
  s.tell(s.canvas, 'pointerdown', { pointerId: 7 });
  s.canvas.captured.add(8);                                    // (the page's own)
  s.input.release(8); s.input.release(7); s.input.release(7);
  assert.deepEqual([...s.canvas.captured], [8]);
  assert.deepEqual(s.heard.splice(0).map(e => e.type), ['down']);
  s.tell(s.canvas, 'pointerup', { pointerId: 7 });
  assert.deepEqual(s.heard.map(e => e.type), ['up'], 'it still hears of the button');
  s.canvas.captured.clear();
  end();
});

test('a move without a button waits for its release, and ends the grab only when none comes', () => {
  const s = stage(), end = s.start(), said = () => s.heard.splice(0).map(e => (e.type === 'move' ? `move ${e.pressed}` : e.type)).join(', ');
  const moves = (buttons, after = 0) => { s.clock.now += after; s.tell(s.page, 'pointermove', { buttons }); };
  // As Safari has it: the button is up already when the last moves are told, and its release comes after them.
  s.tell(s.canvas, 'pointerdown', { buttons: 1 });
  moves(1, 500); moves(0, 16); moves(0, 1); s.tell(s.canvas, 'pointerup');
  assert.equal(said(), 'down, move true, up');
  moves(0);
  assert.equal(said(), 'move false', 'without a press nothing waits');
  // The release was somewhere else.
  s.tell(s.canvas, 'pointerdown', { buttons: 1 });
  moves(0, 3000); moves(0, 60);
  assert.equal(said(), 'down');
  moves(0, 60);
  assert.deepEqual([said(), s.canvas.captured.size], ['move false', 0]);
  // A button is down again before anything was made of it: the next one waits anew.
  s.tell(s.canvas, 'pointerdown', { buttons: 1 });
  moves(0, 16); moves(1, 60); moves(0, 60); s.tell(s.canvas, 'pointerup');
  assert.equal(said(), 'down, move true, up');
  end();
});

test('one move without buttons suffices even if the pointer then rests', t => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const s = stage(), end = s.start();
  const waiting = () => { s.tell(s.canvas, 'pointerdown'); s.tell(s.page, 'pointermove'); };
  waiting();
  t.mock.timers.tick(99);
  assert.ok(s.canvas.captured.has(1));
  t.mock.timers.tick(1);
  assert.deepEqual(s.heard.splice(0).map(e => e.type), ['down', 'cancel']);
  assert.equal(s.canvas.captured.size, 0);
  waiting(); s.tell(s.canvas, 'pointerup');
  waiting(); s.tell(s.page, 'pointermove', { buttons: 1 });
  t.mock.timers.tick(100);
  assert.ok(s.canvas.captured.has(1));
  s.tell(s.page, 'pointermove'); end();
  t.mock.timers.tick(100);
  assert.deepEqual(s.heard.map(e => e.type), ['down', 'up', 'down', 'move']);
});

test('when one of its listeners can\'t be had, none of them stays', () => {
  const whole = stage();
  whole.start()();
  for (let fails = 1; fails <= whole.count(); fails++) {
    const s = stage({ fails });
    assert.throws(() => s.start(), /Not here/);
    assert.equal(s.all(), '', `the ${fails}. listener`);
  }
});

test('a runtime ends although its host fails to stop the input or the world, and another one can start', async () => {
  const said = [];
  for (const broken of ['input', 'world']) {
    const world = await live(['clawd'], { host: { [broken]: { subscribe: () => () => { said.push(broken); throw new Error('No end'); } } } });
    await world.close();
    assert.deepEqual(world.errors.map(e => e.message), ['No end'], broken);
  }
  await (await live(['clawd'])).close();
  assert.deepEqual(said, ['input', 'world']);
});

test('a canvas that refuses its initial size leaves no redraw callback', async () => {
  const marker = () => {}, add = Set.prototype.add;
  let callbacks;
  try {
    Set.prototype.add = function (value) { if (value === marker) callbacks = this; return add.call(this, value); };
    shows(marker)();
  } finally { Set.prototype.add = add; }
  const before = [...callbacks];
  for (let i = 0; i < 2; i++) {
    const canvas = document.createElement('canvas');
    canvas.getContext('2d').setTransform = () => { throw new Error('No size'); };
    await assert.rejects(live(['clawd'], { canvas }), /No size/);
    assert.deepEqual([...callbacks], before);
  }
});

test('a lost canvas cannot prevent destruction or the next runtime', async () => {
  const world = await live(['clawd']), heard = [];
  world.runtime.on('hitRegions', boxes => heard.push(boxes));
  world.runtime.on('destroy', () => heard.push('destroy'));
  env.ctx.clearRect = () => { throw new Error('Lost canvas'); };
  await world.close();
  assert.deepEqual(world.errors.map(e => e.message), ['Lost canvas']);
  assert.deepEqual(heard, [[], 'destroy']);
  assert.equal(env.ctx, null);
  await (await live(['clawd'])).close();
});
