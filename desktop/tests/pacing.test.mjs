// The overlay's frame pacing (app/pacing.js) on a pretend clock and display, driving the
// runtime's own scheduler (runtime/clock.js) the way the overlay does.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { ALONE_MS, BEAT, createMotion, createPacer, CROWD, FAST_SPEED, LEVELS, RATES, SETTLE_MS, SLOW_SPEED, supportChanged } from '../app/pacing.js';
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

test('each level is at least as quick as the one below it, whatever the power', () => {
  for (const [mode, rates] of Object.entries(RATES)) {
    assert.deepEqual(Object.keys(rates).sort(), [...LEVELS].sort(), mode);
    LEVELS.slice(1).forEach((name, i) => assert.ok(rates[name] >= rates[LEVELS[i]], `${mode}: ${name} is slower than ${LEVELS[i]}`));
    assert.ok(rates.calm < rates.drift && rates.drift < rates.active, mode);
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

test('a close or reflow wakes a still overlay immediately, another line does not', () => {
  const win = { id: 'win', l: 100, t: 100 }, seat = { id: 'seat', x1: 200, x2: 400, y: 300 };
  const me = { win, anchor: { ledge: seat } }, before = { occluders: [win], surfaces: [seat] };
  assert.ok(!supportChanged(me, before, { ...before, surfaces: [{ ...seat }, { ...seat, id: 'other' }] }));
  for (const world of [{ occluders: [], surfaces: [] }, { ...before, surfaces: [{ ...seat, y: 320 }] }]) {
    const env = pretend(), d = drawing(env, { level: () => 'still' });
    env.run(1010);
    const n = d.drawn.length;
    assert.ok(supportChanged(me, before, world));
    d.pacer.boost(150, 'fast');
    env.run(1050);
    assert.ok(d.drawn.length > n);
  }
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

test('the debug cap holds for frames that are due earlier too', () => {
  const env = pretend(60), d = drawing(env, { level: () => 'still', due: () => env.now() + 50, cap: 5 });
  env.run(4000);
  assert.ok(Math.abs(d.rate(1000, 4000) - 5) <= 0.5, `${d.rate(1000, 4000)}`);
});

test('a deadline at every display frame respects the power limit on a fast display', () => {
  for (const [mode, rates] of Object.entries(RATES)) {
    const env = pretend(120), d = drawing(env, { mode, level: () => 'still', due: env.now });
    env.run(4000);
    const got = d.rate(1000, 4000);
    assert.ok(Math.abs(got - rates.fast) <= 0.5, `${mode}: ${got} frames a second`);
  }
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
function watching(cast, props = [], effects = () => null, offset = 0, weather = undefined) {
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
  assert.equal(w.at(SETTLE_MS + 400), 'drift', 'a glance');
  assert.equal(w.at(4 * SETTLE_MS + 400), 'still');
});

test('one change is a glance, one after another is an animation: active from the second on', () => {
  const me = companion(), w = watching([me]);
  w.at(0); w.at(1000);
  me.pose.armR = 0.1;
  assert.equal(w.at(1033), 'drift');
  me.pose.armR = 0.2;
  assert.equal(w.at(1100), 'active');
  assert.equal(w.at(1133), 'active', 'for a moment after it too');
  assert.equal(w.at(1100 + SETTLE_MS), 'still');
  me.pose.armR = 0.3;
  assert.equal(w.at(1100 + ALONE_MS), 'drift', 'and the next one is alone again');
});

test('a picture set after drawing is due immediately and its end keeps its own time between beats', () => {
  const me = companion(), w = watching([me], [], () => null, 500);
  w.at(0); w.at(1000);
  me.nextPicture = 1250;
  w.at(1500);
  assert.equal(w.level.due(), 1500);
  me.nextPicture += 1e-10;
  w.at(1520);
  assert.ok(w.level.due() > 1750 && w.level.due() < 1752);
  me.nextPicture = 1500;
  w.at(1760);
  assert.equal(w.level.due(), 1760);
  me.nextPicture = Infinity;
  w.at(2010);
  assert.equal(w.level.due(), 2010);
  w.at(2030);
  assert.equal(w.level.due(), Infinity);
});

test('a blink is two frames: its eyes close with a beat, and open again when it ends', () => {
  const me = companion({ nextBlink: 1990 });
  const w = watching([me], [], () => null, 500);
  w.at(0); w.at(1000);
  assert.ok(w.level.due() > 2500 && w.level.due() < 2502, `${w.level.due()}: the first beat after its time (2000 on the runtime's clock)`);
  me.nextBlink = 2000;
  me.pose.blink = true;          // the runtime closed them at its time 2000 (the page's 2500)
  assert.equal(w.at(2510), 'still', 'no settling for a blink');
  assert.equal(w.level.due(), 2000 + 130 + 1 + 500, 'the next frame when they open');
  me.pose.blink = false; me.nextBlink = 1000;
  assert.equal(w.at(2631), 'still');
  assert.equal(w.level.due(), Infinity, 'one that is over asks for nothing');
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

test('with many on screen only the hand gets the fast rate', () => {
  const fall = (me, ms) => { me.y += (FAST_SPEED + 10) * me.s * ms / 1000; };
  for (const [count, expected] of [[CROWD, 'fast'], [CROWD + 1, 'active']]) {
    const cast = Array.from({ length: count }, () => companion()), [me] = cast, w = watching(cast);
    w.at(0); w.at(1000);
    me.moving = true; fall(me, 33);
    assert.equal(w.at(1033), expected, `${count} on screen, one falls`);
    me.moving = false; me.held = true;
    assert.equal(w.at(1066), 'fast', `${count}, one is held`);
    me.held = false; me.moving = true; fall(me, 16);
    assert.equal(w.at(1082), expected, `${count}, it was let go`);
    fall(me, 16);
    assert.equal(w.at(1098), expected, `${count}, and is still on its way down`);
    me.moving = false;
    w.at(3000);
    me.moving = true; fall(me, 33);
    assert.equal(w.at(3033), expected, `${count}, it falls by itself again`);
  }
});

test('continuous window movement gets the fast rate in a crowd only during a grab', () => {
  for (const count of [CROWD, 20, 150]) {
    const env = pretend(120), cast = Array.from({ length: count }, () => companion());
    const motion = createMotion({ inspect: { cast }, now: env.now });
    const d = drawing(env, { level: () => motion(), due: motion.due, ceiling: motion.ceiling });
    const moving = (from, held, fps) => {
      cast[0].held = held;
      for (let t = from; t < from + 2000; t += 20) {
        d.pacer.boost(150, 'fast');
        env.run(t + 20);
      }
      const got = d.rate(from + 500, from + 2000);
      assert.ok(Math.abs(got - fps) <= 1, `${count}, held ${held} at ${from}: ${got} frames a second`);
    };
    const usual = count > CROWD ? RATES.mains.active : RATES.mains.fast;
    moving(0, false, usual);
    moving(2000, true, RATES.mains.fast);
    moving(4000, false, usual);
    d.pacer.setMode('saver');
    moving(6000, true, RATES.saver.fast);
  }
});

test('a crowd limits props, effects, weather and early deadlines too', () => {
  const cast = Array.from({ length: 20 }, () => companion());
  for (const w of [watching(cast, [{ redraw: 'fast' }]), watching(cast, [], () => 'fast'), watching(cast, [], undefined, 0, () => 'fast')]) {
    w.at(0);
    assert.equal(w.at(1000), 'active');
  }
  const env = pretend(120), motion = createMotion({ inspect: { cast }, now: env.now });
  const d = drawing(env, { level: motion, due: () => env.now() + 1 });
  env.run(4000);
  assert.ok(Math.abs(d.rate(1000, 4000) - RATES.mains.active) <= 1, `${d.rate(1000, 4000)} frames a second`);
});

test('one that windows cover asks for nothing while it rests, nor does what it has with it, and on its way it does', () => {
  let t = 0, hides = true;
  const me = companion({ look: { fx: 'gold' }, babies: [{ c: companion({ dancing: true }) }], nextBlink: 5000 }), other = companion({ x: 600 });
  const props = [{ owner: me, x: 1, y: 1 }, { me, x: 1, y: 1 }], level = createMotion({ inspect: { cast: [me, other], props }, hidden: one => one === me && hides, now: () => t, clock: () => t });
  const at = ms => { t = ms; return level(); };
  at(0);
  for (let i = 1; i < 6; i++) { me.pose.eyes = i % 2 ? 'left' : 'right'; me.pose.blink = i === 4; props[0].x = i; assert.equal(at(SETTLE_MS + 40 * i), 'still'); assert.ok(level.due() > t + 1000, 'no blink, no step'); }
  me.moving = true;
  assert.equal(at(600), 'active');
  me.moving = false;
  assert.equal(at(700), 'still');
  hides = false;
  assert.equal(at(720), 'active');
});

test('moving skins, parties and effects keep it active', () => {
  const me = companion({ look: { fx: 'rainbow' } }), props = [];
  let flying = null;
  const w = watching([me], props, () => flying);
  w.at(0);
  assert.equal(w.at(5000), 'active');
  me.look = {};
  assert.equal(w.at(10000), 'still');
  me.veil = rig => rig.layers;
  assert.equal(w.at(10500), 'active', 'an action draws it in a way of its own');
  me.sleeping = true;
  assert.equal(w.at(10600), 'active', 'asleep too');
  me.veil.paced = true;
  assert.equal(w.at(10900), 'still', 'unless a sleeper has something that says when it moves');
  me.sleeping = false;
  assert.equal(w.at(10950), 'active');
  me.veil = null;
  flying = 'active';
  assert.equal(w.at(11000), 'active', 'sparks');
  flying = null;
  props.push({ kind: 'speaker', x: 0, y: 0, s: 5 });
  assert.equal(w.at(12000), 'active', 'a party prop draws over time');
  assert.deepEqual(Object.keys(w.level.reasons()).sort(), ['animated', 'effects', 'props']);
});

test('effects are drawn as often as they ask for: over sleepers calm, whoever else is awake; embers drift', () => {
  const one = companion({ sleeping: true }), two = companion({ sleeping: true });
  let flying = 'calm';
  const w = watching([one, two], [], () => flying);
  w.at(0);
  assert.equal(w.at(5000), 'calm', 'z over sleepers');
  two.sleeping = false;
  w.at(6000);
  assert.equal(w.at(7000), 'calm', 'and beside one who is awake');
  flying = 'drift';
  assert.equal(w.at(8000), 'drift');
  flying = 'active';
  assert.equal(w.at(9000), 'active', 'sparks while one is awake');
  two.sleeping = true;
  w.at(10000);
  assert.equal(w.at(11000), 'drift', 'and while everybody sleeps');
});

test('letters that a function draws as others count as its drawing, and a look that says it moves as one that does', () => {
  const me = companion(), w = watching([me], []);
  let letters = null;
  me.pose.swap = () => letters;
  w.at(0);
  assert.equal(w.at(5000), 'still');
  letters = { a: 'b' };
  assert.equal(w.at(6000), 'drift', 'once');
  letters = { a: 'c' };
  assert.equal(w.at(6067), 'active', 'and again');
  assert.equal(w.at(8000), 'still');
  me.look = { ...me.look, moves: true };
  assert.equal(w.at(9000), 'active');
});

test('effects that say something else than a level are drawn as ones that fly', () => {
  for (const [sleeping, level] of [[false, 'active'], [true, 'drift']]) {
    const w = watching([companion({ sleeping })], [], () => 3);
    w.at(0);
    assert.equal(w.at(5000), level);
  }
});

test('the engine says how often its effects have to be drawn: as the quickest of them asks', () => {
  assert.equal(effects.redraws(), null);
  try {
    effects.zed(0, 0, 5);
    assert.equal(effects.redraws(), 'calm');
    effects.emit({ kind: 'square', x: 0, y: 0, life: 500, color: '#FFFFFF', redraw: 'drift' });
    assert.equal(effects.redraws(), 'drift');
    effects.puff(0, 0, 5);
    assert.equal(effects.redraws(), 'active');
  } finally { effects.clear(); }
});

test('what a sleeper has with it drifts, and what one who is awake has is active', () => {
  const one = companion({ sleeping: true }), two = companion({ sleeping: true }), lamp = { kind: 'lamp', owner: one, x: 0, y: 0, s: 5, draw() {} }, props = [lamp];
  const w = watching([one, two], props);
  w.at(0);
  assert.equal(w.at(5000), 'drift', 'everybody sleeps');
  two.sleeping = false;
  w.at(6000);
  assert.equal(w.at(7000), 'drift', 'somebody else is up');
  one.sleeping = false;
  assert.equal(w.at(8000), 'active', 'its owner is');
  one.sleeping = two.sleeping = true; delete lamp.owner;
  w.at(9000);
  assert.equal(w.at(10000), 'drift', "nobody's, while everybody sleeps");
  const empty = watching([], [lamp]);
  empty.at(0);
  assert.equal(empty.at(5000), 'active', 'nobody sleeps on an empty screen');
});

test('a thing says how often it has to be drawn: by a level, while its own numbers and words stay as they are', () => {
  for (const [sleeping, settling] of [[false, 'active'], [true, 'drift']]) {
    const me = companion({ sleeping }), bed = { kind: 'bed', redraw: 'still', owner: me, x: 90, y: 500, s: 5, reveal: 0, breathIn: false }, w = watching([me], [bed]);
    w.at(0);
    assert.equal(w.at(1000), 'still');
    bed.reveal = 3;
    assert.equal(w.at(1033), settling, 'it unfolds');
    assert.equal(w.at(1033 + SETTLE_MS), 'still');
    bed.breathIn = true;
    assert.equal(w.at(2000), settling, 'the blanket rises');
    assert.equal(w.at(3000), 'still');
  }
  for (const redraw of LEVELS) {
    const w = watching([companion()], [{ kind: 'lamp', redraw, x: 0, y: 0, s: 5 }]);
    w.at(0);
    assert.equal(w.at(1000), redraw);
  }
});

test('a thing that comes or goes shows without waiting for a resting frame', () => {
  const me = companion(), props = [], w = watching([me], props), chair = { kind: 'chair', redraw: 'still', owner: me, x: 90, y: 500, s: 5 };
  w.at(0); w.at(1000);
  props.push(chair);
  assert.equal(w.at(1033), 'active');
  assert.equal(w.at(2000), 'still');
  props.pop();
  assert.equal(w.at(2033), 'active');
});

test('or by a function of the time; anything but a level counts as a thing that says nothing', () => {
  const me = companion({ sleeping: true }), heap = { kind: 'nest', owner: me, x: 90, y: 500, s: 5, breath: 0 };
  heap.redraw = now => me.sleeping && (now < 3000 ? 'calm' : 'still');
  const w = watching([me], [heap]);
  w.at(0);
  heap.breath = 0.1;
  assert.equal(w.at(1000), 'calm', 'whatever its numbers do');
  assert.equal(w.at(3000), 'still');
  me.sleeping = false;
  assert.equal(w.at(4000), 'active');
  heap.redraw = () => 'hurried';
  assert.equal(w.at(5000), 'active');
  me.sleeping = true;
  w.at(6000);
  assert.equal(w.at(7000), 'drift');
});

test('a thing that is moved quickly is active, asleep and awake; slowly beside a sleeper it is not', () => {
  const step = (o, speed, ms = 33) => { o.x += speed * o.s * ms / 1000; };   // (speed: art pixels a second)
  for (const [sleeping, speed, expected] of [[false, 1, 'active'], [true, SLOW_SPEED + 3, 'active'], [true, SLOW_SPEED - 3, 'drift']]) {
    const me = companion({ sleeping }), bird = { kind: 'bird', redraw: 'still', owner: me, x: 90, y: 500, s: 5 }, w = watching([me], [bird]);
    w.at(0); w.at(1000);
    step(bird, speed);
    assert.equal(w.at(1033), expected, `asleep: ${sleeping}, ${speed} pixels a second`);
  }
});

test('a sleeper that sways drifts, quicker it is active, and what goes a pixel a frame at most is calm', () => {
  const swaying = (key, by) => {
    const me = companion({ sleeping: true }), w = watching([me]), seen = [];
    w.at(0); w.at(1000);
    for (let k = 1; k <= 3; k++) { me[key] += by; seen.push(w.at(1000 + k * 100)); }
    assert.equal(new Set(seen).size, 1, `${seen}`);
    assert.equal(w.at(2000), 'still', 'and then it lies still');
    return seen[0];
  };
  assert.equal(swaying('jump', SLOW_SPEED * 5 * 0.1 * 0.8), 'drift');
  assert.equal(swaying('jump', SLOW_SPEED * 5 * 0.1 * 1.2), 'active');
  assert.equal(swaying('jump', RATES.mains.calm * 0.1 * 0.8), 'calm');
  // (55 screen pixels tall: how far it's sunk in and how far its top goes round.)
  assert.equal(swaying('sink', 0.02), 'drift');
  assert.equal(swaying('sink', 0.005), 'calm');
  assert.equal(swaying('rot', 0.02), 'drift');
  assert.equal(swaying('sink', 0.007), 'calm');
  assert.equal(swaying('rot', 0.007), 'drift', 'turned, it does not lie on whole pixels');
  assert.equal(swaying('rot', 0.003), 'calm', 'half a pixel a frame');
  assert.equal(swaying('rot', 0.2), 'active');
});

test('the breath of a sleeper comes with the next frame, another pose with a few more', () => {
  const me = companion({ sleeping: true }), w = watching([me]);
  w.at(0); w.at(1000);
  me.pose.breath = true;
  assert.equal(w.at(2000), 'still');
  me.pose.variant = 'curl';
  assert.equal(w.at(3000), 'drift');
  me.pose.variant = null;
  assert.equal(w.at(3067), 'drift', 'one after another too');
  me.pose.armR = 0.1; w.at(3100);
  me.pose.armR += 0.01;
  assert.equal(w.at(3133), 'drift', 'an arm that sinks');
  me.pose.armR += 0.4;
  assert.equal(w.at(3166), 'active', 'one that jerks');
  me.sleeping = false;
  assert.equal(w.at(4000), 'drift', 'it wakes up');
});

test('asked again between two frames, it says the same of what moves', () => {
  const me = companion({ sleeping: true });
  let t = 0, frame = 0;
  const level = createMotion({ inspect: { cast: [me], props: [] }, now: () => t, clock: () => t, drawnAt: () => frame });
  const drawn = ms => { t = frame = ms; return level(); }, between = ms => { t = ms; return level(); };
  drawn(0); drawn(1000);
  me.jump += 2;
  assert.equal(drawn(1100), 'drift');
  assert.equal(between(1110), 'drift');
  assert.equal(between(1160), 'drift');
  me.jump += 2;
  assert.equal(drawn(1200), 'drift', 'no quicker than it is');
  assert.equal(drawn(1300), 'still');
});

test('weather asks for its own level, over whatever the companions need', () => {
  const me = companion();
  let falling = 'still';
  const w = watching([me], [], () => null, 0, () => falling);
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
  const w = watching([companion()], [], () => null, 0, () => 'hurricane');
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

// ---------- drawings that change in steps ----------

// The engine's own drawing on canvases that note what is painted: the same words are the same picture. One placed on
// another counts with what is on it, whenever that was painted (a limb's picture is kept: engine/companion.js).
function noting() {
  let painted = [];
  const note = (known, name) => (...a) => { painted.push(name, name === 'fillRect' ? known.fillStyle : '', known.globalAlpha, a.map(v => (typeof v === 'number' ? v : v?.words?.() ?? ''))); };
  const paint = new Proxy({ globalAlpha: 1 }, { get: (known, name) => known[name] ?? note(known, name), set: (known, name, value) => { known[name] = value; return true; } });
  return { style: {}, height: 0, get width() { return 0; }, set width(w) { painted = []; }, getContext: () => paint, words: () => painted.join(' ') };   // (a new width empties it)
}
globalThis.document = { createElement: noting, addEventListener() {} };
globalThis.window = globalThis;
const { drawCompanion, makeCompanion } = await import('../../engine/companion.js');
const { env: stage } = await import('../../engine/core.js');
const { nextStep } = await import('../../runtime/steps.js');
const effects = await import('../../engine/particles.js');
const read = file => JSON.parse(readFileSync(new URL(`../../companions/${file}`, import.meta.url), 'utf8'));
const byItself = read('index.json').map(id => read(`${id}/design.json`)).filter(({ body }) => body.cycle || body.flicker || body.blink || body.bob);

const AT = { x: 400, y: 500, nextBlink: -1e9 };       // (none of them blinks)
function picture(me, now) { const canvas = noting(); stage.ctx = canvas.getContext(); drawCompanion(me, now); return canvas.words(); }
// Everyone of `cast` resting for `ms`, with the frames the pacer asks for; the runtime's clock runs `BEHIND` the page's.
const BEHIND = 417;
function resting(cast, ms, mode = 'mains') {
  const env = pretend(60), clock = () => env.now() - BEHIND;
  const motion = createMotion({ inspect: { cast, props: [] }, now: env.now, clock, nextStep });
  const d = drawing(env, { level: motion, due: motion.due, mode });
  env.run(ms);
  return { drawn: d.drawn.map(t => t - BEHIND).filter(t => t > 1000), rate: d.rate(1000 + BEHIND, ms) };
}
const VSYNC = 1000 / 60;
// `me` alone, asked at any time.
function stepping(me, more) {
  let t = 0;
  const level = createMotion({ inspect: { cast: [me], props: [] }, now: () => t, nextStep, ...more });
  return { level, at: ms => { t = ms; return level(); } };
}

// A step may show this many ms late, and then waits for the next display frame.
const LATE = 40;
test('every step of every drawing shows within 40 ms and a display frame, though frames come only for steps', () => {
  assert.ok(byItself.length > 20);
  for (const design of byItself) {
    const under = design.body.cycle?.under?.[0];
    for (const [how, over] of Object.entries({ standing: {}, 'turned to the side': { view: 'side' }, ...(design.id === 'octopus' && { thinking: { think: true } }), ...(under && { [`as ${under}`]: { variant: under } }) })) {
      const me = Object.assign(makeCompanion(design, 5), AT, { view: over.view ?? 'front', think: !!over.think });
      me.pose.variant = over.variant ?? null;
      const { drawn, rate } = resting([me], 6000);
      assert.ok(rate <= RATES.mains.drift + 2, `${design.id}, ${how}: ${rate} frames a second`);
      drawn.slice(1).forEach((next, i) => {
        const shown = picture(me, drawn[i]);
        for (let t = drawn[i] + 15; t < next; t += 15) if (picture(me, t) !== shown) {
          while (t - 1 > drawn[i] && picture(me, t - 1) !== shown) t--;
          assert.ok(next - t <= LATE + VSYNC, `${design.id}, ${how}: what changed at ${t} shows at ${next}`);
          return;
        }
      });
    }
  }
});

test('steps of several drawings share the frames of one beat', () => {
  const some = ['coffee', 'bee', 'qubit', 'ghost', 'cupid', 'jack-o-lantern', 'terminal'].map(id => Object.assign(makeCompanion(byItself.find(d => d.id === id), 5), AT));
  const { drawn, rate } = resting(some, 10000), alone = some.reduce((sum, me) => sum + resting([me], 10000).rate, 0);
  assert.ok(rate < alone / 2, `${rate} frames a second, one by one ${alone}`);
  for (const t of drawn) assert.ok(t % BEAT < VSYNC + 2, `a frame at ${t}, ${t % BEAT} ms after a beat`);
});

test('an even step stays even', () => {
  // How many beats each picture stays.
  const beats = id => {
    const me = Object.assign(makeCompanion(byItself.find(d => d.id === id), 5), AT), { drawn } = resting([me], 12000), stays = [];
    let since = null, last = null;
    for (const t of drawn) { const now = picture(me, t); if (now === last) continue; if (since !== null) stays.push(Math.round((t - since) / BEAT)); since = t; last = now; }
    return stays.slice(1);
  };
  const share = (list, n) => list.filter(v => v === n).length / list.length;
  const coffee = beats('coffee');
  assert.ok(share(coffee, 8) >= 0.75 && coffee.every(n => n === 7 || n === 8), `coffee's steam: ${coffee}`);
  const bee = beats('bee');
  assert.ok(share(bee, 2) >= 0.75 && bee.every(n => n <= 3), `the bee's wings: ${bee}`);
  const terminal = beats('terminal');
  assert.ok(share(terminal, 16) >= 0.85, `the terminal's cursor: ${terminal}`);
});

test('steps too close together to wait for each get every beat', () => {
  const bee = Object.assign(makeCompanion(byItself.find(d => d.id === 'bee'), 5), AT);
  bee.pose.pace = 1.5;             // (angry: engine/abilities/sting.js)
  const { rate } = resting([bee], 6000);
  assert.ok(Math.abs(rate - 1000 / BEAT) <= 1, `${rate} frames a second`);
});

test('the angry bee’s step deadlines respect battery saver', () => {
  const bee = Object.assign(makeCompanion(byItself.find(d => d.id === 'bee'), 5), AT);
  bee.pose.pace = 1.5;
  const { rate } = resting([bee], 6000, 'saver');
  assert.ok(Math.abs(rate - RATES.saver.fast) <= 0.5, `${rate} frames a second`);
});

test('asleep, or in a look of its own, a drawing asks for no step', () => {
  const design = byItself.find(d => d.id === 'coffee'), me = Object.assign(makeCompanion(design, 5), AT), w = stepping(me);
  w.at(0); w.at(5000);
  assert.ok(w.level.due() < 5000 + 260 + BEAT + 2, 'its steam rises');
  me.pose.variant = 'another';
  w.at(6000); w.at(7000);
  assert.equal(w.level.due(), Infinity, 'a look without the steam');
  me.pose.variant = null; me.pose.pace = 0;
  w.at(8000); w.at(9000);
  assert.equal(w.level.due(), Infinity, 'held still');
  const floater = Object.assign(makeCompanion(byItself.find(d => d.id === 'docker'), 5), AT), f = stepping(floater);
  f.at(0); f.at(5000);
  assert.ok(f.level.due() < 5000 + 2600, 'it bobs');
  floater.sleeping = true;
  f.at(6000); f.at(7000);
  assert.equal(f.level.due(), Infinity, 'asleep it does not');
});

test('a step that came while the frame was still being worked on is due at the next beat, not one step later', () => {
  const me = Object.assign(makeCompanion(byItself.find(d => d.id === 'coffee'), 5), AT);
  let drawn = 0;
  const w = stepping(me, { drawnAt: () => drawn });
  w.at(0);
  drawn = 5198;                    // the steam steps at 5200, the frame's work is over at 5210
  assert.equal(w.at(5210), 'still');
  assert.ok(w.level.due() > 5210 && w.level.due() < 5210 + BEAT + 2, `${w.level.due()}`);
});

test('while something moves, steps bring no frame forward', () => {
  const me = Object.assign(makeCompanion(byItself.find(d => d.id === 'bee'), 5), AT, { moving: true }), w = stepping(me);
  w.at(0);
  assert.equal(w.at(5000), 'active');
  assert.equal(w.level.due(), Infinity);
});

test('what drifts has its frames on the beat that steps wait for, at the rate of the power there is', () => {
  for (const [mode, { drift }] of Object.entries(RATES)) {
    const beats = 1000 / drift / BEAT;
    assert.ok(Math.abs(beats - Math.round(beats)) < 1e-6, `${mode}: a frame every ${beats} beats`);
    const env = pretend(60), clock = () => env.now() - BEHIND, steam = Object.assign(makeCompanion(byItself.find(d => d.id === 'coffee'), 5), AT);
    const run = cast => {
      const from = env.now(), motion = createMotion({ inspect: { cast, props: [] }, weather: () => 'drift', now: env.now, clock, driftMs: () => 1000 / drift, nextStep });
      const d = drawing(env, { level: motion, due: () => motion.due(), mode });
      env.run(from + 9000); d.scheduler.pause();
      return { rate: d.rate(from + 1000, from + 9000), off: d.drawn.filter(t => t > from + 1000).map(t => (t - BEHIND) % (1000 / drift)) };
    };
    const alone = run([]), withSteam = run([steam]);
    assert.ok(Math.abs(alone.rate - drift) <= 0.5 && alone.off.every(v => v < VSYNC + 2), `${mode}: ${alone.rate} frames a second, ${Math.max(...alone.off)} ms off`);
    assert.ok(withSteam.rate <= drift + { mains: 2, battery: 3, saver: 4 }[mode], `${mode}, with coffee's steam: ${withSteam.rate}`);
  }
});
