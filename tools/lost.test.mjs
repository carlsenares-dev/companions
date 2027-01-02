// Pictures the browser has lost are drawn again (engine/lost.js): WebKit, where one square is read back, and Chrome, which
// says so itself. With a real browser it was tried by ending the process that draws (tools/webkit, and Chrome's
// Browser.crashGpuProcess: a paused page is empty then, and companions have no arms).
// node --test tools/lost.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { PaintedCanvas, startLive, design } from './live-runtime.mjs';

// Canvases as a browser has them: what is painted is there until `lose()`. `tells`: Chrome's, which say so. `answers`: whether
// the process that draws answers at all. `plain`: whether a canvas can be read that isn't told it will be (not with macOS 27 on
// GitHub's machines: engine/readback.js).
function browser({ tells = false, plain = true } = {}) {
  const all = [], its = { answers: true, throws: false, reads: 0 };
  document.createElement = () => {
    const listeners = [], canvas = { width: 0, height: 0, painted: false, addEventListener: (type, fn) => listeners.push([type, fn]) };
    canvas.tell = type => { for (const [its, fn] of listeners) if (its === type) fn(); };
    let memory = false;
    const ctx = { canvas, fillRect() { canvas.painted = its.answers; }, clearRect() { canvas.painted = false; }, drawImage(from) { canvas.painted ||= from.painted; }, ...(tells && { isContextLost: () => false }),
      getImageData() { its.reads++; if (its.throws || !(plain || memory)) throw new Error('invalid state'); return { data: [0, 0, 0, canvas.painted && its.answers ? 255 : 0] }; } };
    canvas.getContext = (_, how) => { memory ||= !!how?.willReadFrequently; return ctx; };
    all.push(canvas);
    return canvas;
  };
  its.lose = () => { for (const canvas of all) { canvas.painted = false; if (tells) { canvas.tell('contextlost'); canvas.tell('contextrestored'); } } };
  return its;
}
let copies = 0;
const fresh = () => import(`../engine/lost.js?copy=${++copies}`);
const before = document.createElement;
test.afterEach(() => { document.createElement = before; });

test('WebKit: everybody is told once, first those who keep pictures, and one who fails keeps nobody else from it', async t => {
  const its = browser(), { keeps, shows, look } = await fresh(), told = [], errors = t.mock.method(console, 'error', () => {});
  shows(() => told.push('menu'));
  keeps(() => { throw new Error('its own'); });
  const ends = shows(() => told.push('left'));
  keeps(() => told.push('limbs'));
  ends();
  assert.equal(look(), false);
  assert.equal(look(), false);
  its.lose();
  assert.equal(look(), true);
  assert.deepEqual(told, ['limbs', 'menu']);
  assert.equal(errors.mock.callCount(), 1);
  assert.equal(look(), false, 'once for each time');
  its.lose();
  assert.equal(look(), true);
  assert.equal(told.length, 4);
  assert.equal(look(true), true, 'or when somebody wants it');
  assert.equal(told.length, 6);
});

test('WebKit that reads no canvas but those in memory: nothing is taken for lost that is there, and what is lost is told once', async () => {
  const its = browser({ plain: false }), { keeps, look } = await fresh();
  let told = 0;
  keeps(() => told++);
  for (let time = 1; time <= 2; time++) {
    for (let i = 0; i < 3; i++) assert.equal(look(), false);
    assert.equal(told, time - 1);
    its.lose();
    assert.equal(look(), true);
    assert.equal(told, time);
  }
});

test('while nothing answers nobody draws, and as soon as it does everybody is told', async () => {
  const its = browser(), { keeps, look } = await fresh();
  let told = 0;
  keeps(() => { told++; assert.equal(look(), false, 'a look while they are told has nothing new'); });
  look();
  for (const how of [{ answers: false }, { throws: true }]) {
    told = 0;
    its.lose();
    Object.assign(its, how);
    for (let i = 0; i < 5; i++) assert.equal(look(), false);
    assert.equal(told, 0);
    Object.assign(its, { answers: true, throws: false });
    assert.equal(look(), true);
    assert.equal(look(), false);
    assert.equal(told, 1);
  }
});

test('Chrome: its own word is enough, and nothing is read back', async t => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const its = browser({ tells: true }), { keeps, look } = await fresh();
  let told = 0;
  keeps(() => told++);
  assert.equal(look(), false);
  for (let time = 1; time <= 2; time++) {
    its.lose();
    assert.equal(look(), false);
    assert.equal(told, time - 1, 'not before the others have theirs back');
    t.mock.timers.tick(1000);
    assert.equal(told, time);
  }
  assert.equal(its.reads, 0);
});

test('the runtime looks by itself, now and then: and a companion that is paused is drawn again', async () => {
  let there = true, looks = 0;
  const read = PaintedCanvas.prototype.getContext;
  PaintedCanvas.prototype.getContext = function () {
    const ctx = read.call(this);
    ctx.getImageData = (x, y, w, h) => { const data = new Uint8ClampedArray(w * h * 4).fill(there ? 255 : 0); if (w === 1 && h === 1) { looks++; there = true; } return { data }; };
    return ctx;
  };
  const live = await startLive({ designs: { ares: design('ares') }, options: { companions: ['ares'], alive: false } });
  try {
    await live.step(30);
    const early = looks;
    await live.step(150);
    assert.equal(looks, early, 'not in every frame');
    // How often something is painted while `work` runs.
    const painted = work => {
      const { ctx } = live.canvas, { fillRect } = ctx;
      let n = 0;
      ctx.fillRect = (...area) => { n++; fillRect.apply(ctx, area); };
      try { work(); } finally { delete ctx.fillRect; }
      return n;
    };
    live.runtime.pause();
    await live.step(5);
    const { look } = await import('../engine/lost.js');
    assert.equal(painted(() => look()), 0, 'nothing was lost');
    there = false;
    const create = document.createElement;
    let made = 0;
    const sizes = [], { w } = live.canvas;
    Object.defineProperty(live.canvas, 'w', { configurable: true, get: () => sizes.at(-1) ?? w, set: v => { sizes.push(v); } });
    document.createElement = (...what) => { made++; return create(...what); };
    assert.ok(painted(() => assert.equal(look(), true)) > 50, 'it stands there again while everything is paused');
    document.createElement = create;
    assert.deepEqual(sizes, [0, live.canvas.width], 'on a fresh canvas');
    assert.ok(made > 2, 'the kept pictures of its limbs are made anew (two are the square and its copy)');
    live.runtime.resume();
    await live.step(320);
    assert.ok(looks > early + 1, 'and it goes on looking');
  } finally { await live.stop(); PaintedCanvas.prototype.getContext = read; }
});
