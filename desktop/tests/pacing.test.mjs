// The overlay's frame pacing (app/pacing.js) on a pretend clock and display, driving the
// runtime's own scheduler (runtime/clock.js) the way the overlay does.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createMotion, createPacer, FAST_SPEED, RATES, SETTLE_MS } from '../app/pacing.js';
import { createClock } from '../../runtime/clock.js';

// Timers at their time, display frames at every vsync while one is asked for.
function pretend(hz = 60) {
  const vsync = 1000 / hz;
  let t = 0, seq = 0;
  const timers = new Map(), frames = new Map();
  const env = {
    now: () => t,
    setTimer(cb, ms) { const id = ++seq; timers.set(id, { at: t + Math.max(0, ms), cb }); return id; },
    clearTimer(id) { timers.delete(id); },
    requestFrame(cb) { const id = ++seq; frames.set(id, cb); return id; },
    cancelFrame(id) { frames.delete(id); },
    run(until) {
      for (let guard = 0; guard < 1e6; guard++) {
        const timer = [...timers].sort((a, b) => a[1].at - b[1].at || a[0] - b[0])[0];
        const vs = frames.size ? Math.floor(t / vsync + 1e-9) * vsync + (frames.size ? vsync : Infinity) : Infinity;
        const at = Math.min(timer ? timer[1].at : Infinity, vs);
        if (at > until) { t = until; return; }
        t = at;
        if (timer && timer[1].at === at) { timers.delete(timer[0]); timer[1].cb(); continue; }
        const batch = [...frames.values()]; frames.clear();
        for (const cb of batch) cb(t);
      }
      throw new Error('runaway');
    },
  };
  return env;
}

// The runtime's scheduler on the pacer, with a draw loop that records when it drew.
function drawing(env, options) {
  const pacer = createPacer({ ...options, setTimer: env.setTimer, clearTimer: env.clearTimer,
    requestFrame: env.requestFrame, cancelFrame: env.cancelFrame, now: env.now });
  const scheduler = createClock({ now: env.now, requestFrame: cb => pacer.requestFrame(cb), cancelFrame: h => pacer.cancelFrame(h) });
  const drawn = [];
  const loop = () => { drawn.push(env.now()); scheduler.frame(loop); };
  scheduler.resume();
  scheduler.frame(loop);
  const rate = (from, to) => drawn.filter(x => x >= from && x < to).length * 1000 / (to - from);
  return { pacer, scheduler, drawn, rate };
}

test('each level draws at its rate, on 60 and 144 Hz displays', () => {
  for (const hz of [60, 144]) {
    for (const [name, fps] of Object.entries(RATES.mains)) {
      const env = pretend(hz);
      const d = drawing(env, { level: () => name });
      env.run(5000);
      const got = d.rate(1000, 5000);
      // On 144 Hz a frame lands on the display frame after it is due.
      assert.ok(Math.abs(got - fps) <= fps * 0.1 + 0.5, `${name} at ${hz} Hz: ${got} frames a second, wanted ${fps}`);
    }
  }
});

test('a calm overlay asks for display frames only for the frames it draws', () => {
  const env = pretend(144);
  let asked = 0;
  const requestFrame = env.requestFrame;
  env.requestFrame = cb => { asked++; return requestFrame(cb); };
  const d = drawing(env, { level: () => 'calm' });
  env.run(10000);
  // A few display frames around each drawn one, against 14 if it asked for every display frame.
  assert.ok(asked <= d.drawn.length * 3, `${asked} display frames asked for ${d.drawn.length} drawn`);
});

test('waking decides again at once; a grab gets the fast rate for a while', () => {
  const env = pretend(60);
  let want = 'calm';
  const d = drawing(env, { level: () => want });
  env.run(2000);
  env.run(2030);   // between two calm frames
  const before = d.drawn.length;
  want = 'fast';
  d.pacer.wake();
  env.run(2060);
  assert.ok(d.drawn.length > before, 'a frame came within two display frames of the change');
  want = 'calm';
  env.run(3000);
  d.pacer.boost(800);
  env.run(3800);
  assert.ok(d.rate(3000, 3800) >= 55, `boosted: ${d.rate(3000, 3800)}`);
  env.run(5000);
  assert.ok(d.rate(4000, 5000) <= RATES.mains.calm + 1, `calm again after the boost: ${d.rate(4000, 5000)}`);
});

test('battery, saver and the debug cap lower the rates', () => {
  for (const [mode, rates] of Object.entries(RATES)) {
    const env = pretend(60);
    const d = drawing(env, { level: () => 'fast', mode });
    env.run(4000);
    assert.ok(Math.abs(d.rate(1000, 4000) - rates.fast) <= 2, `${mode}: ${d.rate(1000, 4000)}`);
  }
  const env = pretend(60);
  const d = drawing(env, { level: () => 'fast', cap: 20 });
  env.run(4000);
  assert.ok(Math.abs(d.rate(1000, 4000) - 20) <= 1);
  d.pacer.setMode('saver');
  assert.equal(d.pacer.mode, 'saver');
  d.pacer.setMode('nonsense');
  assert.equal(d.pacer.mode, 'saver');
});

test('a failing level never stops the frames', () => {
  const env = pretend(60);
  const errors = [];
  const d = drawing(env, { level: () => { throw new Error('broken'); }, onError: e => errors.push(e) });
  env.run(2000);
  assert.ok(Math.abs(d.rate(1000, 2000) - RATES.mains.active) <= 2, `${d.rate(1000, 2000)}`);
  assert.ok(errors.length > 0);
});

test('pausing cancels the waiting frame', () => {
  const env = pretend(60);
  const d = drawing(env, { level: () => 'calm' });
  env.run(1000);
  d.scheduler.pause();
  const n = d.drawn.length;
  env.run(3000);
  assert.equal(d.drawn.length, n);
  d.scheduler.resume();
  env.run(3500);
  assert.ok(d.drawn.length > n);
});

// ---------- what is on screen ----------

const companion = (over = {}) => ({ x: 100, y: 500, s: 5, jump: 0, bob: 0, pose: { eyes: 'center', blink: false }, shape: { bw: 13, bh: 8, leg: 3 },
  view: 'front', face: 1, rot: 0, alpha: 1, chute: 0, sink: 0, babies: [], look: {}, design: { body: {} }, ...over });

// The runtime's clock runs `offset` behind the page's here (it excludes paused time).
function watching(cast, props = [], effects = () => 0, offset = 0, weather = undefined) {
  let t = 0;
  const level = createMotion({ inspect: { cast, props }, effects, weather, now: () => t, clock: () => t - offset });
  return { level, at: ms => { t = ms; return level(); } };
}

test('resting is still once nothing changed for a moment; a glance shows promptly', () => {
  const me = companion();
  const w = watching([me]);
  assert.equal(w.at(0), 'active', 'new on screen');
  assert.equal(w.at(100), 'active');
  assert.equal(w.at(SETTLE_MS + 100), 'still');
  me.pose.eyes = 'left';
  assert.equal(w.at(SETTLE_MS + 400), 'active', 'a glance');
  assert.equal(w.at(4 * SETTLE_MS + 400), 'still');
});

test('a blink is two frames: its eyes close, and open again when it ends', () => {
  const me = companion({ nextBlink: 2000 });
  const w = watching([me], [], () => 0, 500);
  w.at(0); w.at(1000);
  assert.equal(w.level.due(), Infinity);
  me.pose.blink = true;          // the runtime closed them at its time 2000 (the page's 2500)
  assert.equal(w.at(2510), 'still', 'no settling for a blink');
  assert.equal(w.level.due(), 2000 + 130 + 1 + 500, 'the next frame when they open');
  me.pose.blink = false;
  assert.equal(w.at(2631), 'still');
  assert.equal(w.level.due(), Infinity);
});

test('walking is active, falling and being held are fast', () => {
  const me = companion();
  const w = watching([me]);
  w.at(0); w.at(1000);
  me.moving = true;
  me.x += 12 * me.s * 0.033;   // walking: 12 art pixels a second
  assert.equal(w.at(1033), 'active');
  me.y += (FAST_SPEED + 10) * me.s * 0.033;
  assert.equal(w.at(1066), 'fast');
  me.moving = false;
  w.at(3000);
  me.held = true;
  assert.equal(w.at(3100), 'fast');
});

test('moving skins, parties and effects keep it active; the z over sleepers are calm', () => {
  const me = companion({ look: { fx: 'rainbow' } });
  const w = watching([me]);
  w.at(0);
  assert.equal(w.at(5000), 'active');
  me.look = {};
  assert.equal(w.at(10000), 'still');
  const props = [{ kind: 'bed', x: 90, y: 500, s: 5, reveal: 14, breathIn: false }];
  let alive = 0;
  const sleeper = companion({ sleeping: true });
  const w2 = watching([sleeper], props, () => alive);
  w2.at(0);
  assert.equal(w2.at(5000), 'still', 'a bed is a still prop');
  alive = 1;
  assert.equal(w2.at(6000), 'calm', 'the z over a sleeper drift slowly');
  sleeper.sleeping = false;
  assert.equal(w2.at(7000), 'active', 'an effect while awake');
  alive = 0;
  props.push({ kind: 'speaker', x: 0, y: 0, s: 5 });
  assert.equal(w2.at(12000), 'active', 'a party prop draws over time');
  assert.deepEqual(Object.keys(w2.level.reasons()).sort(), ['arrived', 'effects', 'props', 'z']);
});

test('weather asks for its own level, over whatever the companions need', () => {
  const me = companion();
  let falling = 'still';
  const w = watching([me], [], () => 0, 0, () => falling);
  w.at(0); w.level.reasons();
  assert.equal(w.at(1000), 'still', 'snow that only lies costs no frames');
  falling = 'active';
  assert.equal(w.at(2000), 'active');
  falling = 'fast';
  assert.equal(w.at(3000), 'fast');
  assert.deepEqual(w.level.reasons(), { weather: 2 });
  falling = 'active';
  me.held = true;
  assert.equal(w.at(4000), 'fast', 'a companion in the hand stays fast');
  me.held = false; falling = 'still';
  assert.equal(w.at(5000), 'still', 'and it ends with the weather');
});

test('a level this version does not know keeps the weather moving', () => {
  const w = watching([companion()], [], () => 0, 0, () => 'hurricane');
  assert.equal(w.at(0), 'active');
  assert.equal(w.at(5000), 'active');
});

test('the frames follow the weather, at the rates of the power there is', () => {
  for (const [mode, rates] of Object.entries(RATES)) {
    for (const falling of ['still', 'active', 'fast']) {
      const env = pretend(60);
      const motion = createMotion({ inspect: { cast: [companion()], props: [] }, weather: () => falling, now: env.now });
      const d = drawing(env, { level: motion, due: () => motion.due(), mode });
      env.run(5000);
      assert.ok(Math.abs(d.rate(1000, 5000) - rates[falling]) <= 2, `${mode}, ${falling}: ${d.rate(1000, 5000)}`);
    }
  }
});

test('a frame due earlier comes earlier; a boost to active lifts a resting overlay', () => {
  const env = pretend(60);
  let by = Infinity;
  const d = drawing(env, { level: () => 'still', due: () => by });
  env.run(2000);
  const n = d.drawn.length;
  by = 2050;
  d.pacer.wake();
  env.run(2070);
  assert.ok(d.drawn.length > n && d.drawn.at(-1) >= 2049 && d.drawn.at(-1) < 2070, `drawn at ${d.drawn.at(-1)}`);
  by = Infinity;
  env.run(3000);
  d.pacer.boost(500, 'active');
  env.run(3500);
  assert.ok(Math.abs(d.rate(3000, 3500) - RATES.mains.active) <= 3, `${d.rate(3000, 3500)}`);
  env.run(5000);
  assert.ok(d.rate(4000, 5000) <= RATES.mains.still + 1);
});
