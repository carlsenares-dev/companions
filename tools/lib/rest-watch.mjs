// Companions at rest on a pretend screen, the way the desktop app draws them: the real runtime, the app's own pacing
// (desktop/app/pacing.js) on a pretend clock and a display of 60 Hz, and a canvas that says what each picture shows
// (seen-canvas.mjs). Import it before the engine.
//
//   const seen = await watch({ designs: { bit }, asleep: ['bit'], awake: [], seconds: 60 });
//   seen.frames: [{ t, level, why, props, says, parts }]   says: the `redraw` of each prop then. parts: a Map of who looks another than in
//                                                    the picture before to how (differ in seen-canvas.mjs): a prop, 'body', 'z' (over
//                                                    sleepers) or 'effects'
//
// steady: draws 30 a second whatever is on screen, to see when a picture really changes. (level and why are still the app's.)
// night: from lying down to having got up again, with `seconds` of sleep.
import { readFileSync } from 'node:fs';
import { setImmediate } from 'node:timers/promises';
import { randomFrom, seedOf } from '../../preview/gallery/random.js';
import { SeenCanvas, differ, rgba, whose } from './seen-canvas.mjs';

globalThis.document = { createElement: () => new SeenCanvas(), addEventListener() {} };
globalThis.window = globalThis;
globalThis.devicePixelRatio = 1;
globalThis.fetch = async url => ({ ok: true, json: async () => JSON.parse(readFileSync(url, 'utf8')) });   // (another companion's design that an ability draws)
const { createRuntime } = await import('../../runtime/index.js');
const { nextStep } = await import('../../runtime/steps.js');
const { clockNow } = await import('../../engine/clock.js');
const stage = await import('../../engine/stage.js');
const effects = await import('../../engine/particles.js');
const { ZED } = await import('../../engine/props.js');
const acts = await import('../../engine/acts.js');
const { createMotion, createPacer, RATES } = await import('../../desktop/app/pacing.js');

const read = path => JSON.parse(readFileSync(new URL(`../../companions/${path}`, import.meta.url), 'utf8'));
export const everyone = read('index.json');
export const design = id => read(`${id}/design.json`);

const SIZE = 5, VSYNC = 1000 / 60;
export const ARRIVES = 4000, SETTLES = 6000;                  // ms: until everybody is there, and until who fell asleep lies still
const GETS_UP = 9000;
const LONGEST = 240000;                                       // until everybody is asleep

// Timers at their time and display frames 60 times a second, each followed by all that it set off.
function pretendDisplay() {
  let t = 1000, serial = 0;
  const timers = new Map(), frames = new Map();
  return {
    now: () => t,
    setTimer(cb, ms) { timers.set(++serial, { at: t + Math.max(0, ms), cb }); return serial; },
    clearTimer(id) { timers.delete(id); },
    requestFrame(cb) { frames.set(++serial, cb); return serial; },
    cancelFrame(id) { frames.delete(id); },
    async run(ms, over = () => false) {
      for (const until = t + ms; !over();) {
        let next = null;
        for (const [id, { at }] of timers) if (!next || at < next.at) next = { id, at };
        const display = frames.size ? (Math.floor(t / VSYNC + 1e-6) + 1) * VSYNC : Infinity, at = Math.min(next?.at ?? Infinity, display);
        if (at > until) { t = until; return; }
        t = Math.max(t, at);
        if (next?.at <= display) { const { cb } = timers.get(next.id); timers.delete(next.id); cb(); }
        else { const batch = [...frames.values()]; frames.clear(); for (const cb of batch) cb(t); }
        await setImmediate();
      }
    },
  };
}

// A floor and two windows, one with room under it to hang there.
const WORLD = { viewport: { width: 1600, height: 1000, dpr: 1 }, floor: { x1: 0, x2: 1600, y: 960 }, home: null,
  surfaces: [{ id: 'top', ownerId: 'window', kind: 'edge', x1: 200, x2: 1000, y: 560, weight: 2 }, { id: 'other', ownerId: 'other', kind: 'edge', x1: 1050, x2: 1500, y: 420, weight: 1 }],
  undersides: [{ id: 'under', ownerId: 'window', x1: 200, x2: 1000, y: 780, room: 180 }],
  occluders: [{ id: 'window', l: 200, r: 1000, t: 560, b: 780, z: 1 }, { id: 'other', l: 1050, r: 1500, t: 420, b: 960, z: 2 }] };

// What was painted, apart by whose it is.
const Z = rgba(ZED[0][2]);
function apart(list) {
  const parts = new Map();
  for (const one of list) {
    const part = one.whose === 'effects' && one.color === Z ? 'z' : one.whose;
    if (!parts.has(part)) parts.set(part, []);
    parts.get(part).push(one);
  }
  return parts;
}
const APPEARED = { moved: 0, faded: 0, shape: true };
function changes(before, after) {
  const out = new Map();
  for (const part of new Set([...before.keys(), ...after.keys()])) {
    const p = before.get(part), q = after.get(part), change = p && q ? differ(p, q) : APPEARED;
    if (change) out.set(part, change);
  }
  return out;
}

// asleep and awake: ids, on one screen. Those awake stay where they are and do nothing of their own (the activity
// "Still"): they blink and look about, and do what `script(runtime)` has them do, until its promise is there. `life`: everybody lives on instead, and somebody types now and then.
export async function watch({ designs, asleep = [], awake = [], life = false, seconds = 60, steady = false, night = false, seed = 1, look = null, clothes = {}, script = null }) {
  const ids = [...asleep, ...awake], display = pretendDisplay(), { random } = Math, { now: date } = Date, canvas = new SeenCanvas(), errors = [], { error } = console;
  Math.random = randomFrom(seedOf(`rest:${seed}:${ids}`));
  Date.now = () => Date.UTC(2026, 0, 14, 10) + display.now();
  console.error = e => { errors.push(e); };
  let runtime = null, input = null, plan = {}, drawnAt = 0, painting = 'body', up = false;
  // What everything painted belongs to. (After everybody's things come the effects: a thing that is always the last says so.)
  const last = { kind: 'last', drawFront() { painting = 'effects'; } };
  whose.now = () => (stage.drawing && stage.drawing !== last ? stage.drawing : painting);
  const motion = createMotion({
    inspect: { get cast() { return runtime.inspect.cast; }, get props() { return [...runtime.inspect.props].filter(p => p !== last); } },
    effects: effects.redraws, now: display.now, clock: clockNow, driftMs: () => 1000 / RATES.mains.drift, drawnAt: () => drawnAt, nextStep });
  const level = () => {
    const level = motion();
    plan = { level, why: Object.keys(motion.reasons())[0] ?? null };
    return steady ? 'active' : level;
  };
  const pacer = createPacer({ level: () => (runtime ? level() : 'active'), due: () => (steady ? Infinity : motion.due()), onError: e => errors.push(e),
    setTimer: display.setTimer, clearTimer: display.clearTimer, requestFrame: display.requestFrame, cancelFrame: display.cancelFrame, now: display.now });
  try {
    runtime = await createRuntime({ canvas, designs: Object.fromEntries(ids.map(id => [id, designs[id]])), world: { snapshot: () => WORLD },
      clock: { now: display.now, requestFrame: cb => pacer.requestFrame(cb), cancelFrame: h => pacer.cancelFrame(h) },
      input: { subscribe(fn) { input = fn; return () => { input = null; }; } }, options: { companions: ids, size: SIZE, activity: 'normal' } });
    if (!life) for (const id of awake) runtime.setCompanion(id, { activity: 'still' });
    for (const [id, worn] of Object.entries(clothes)) runtime.setCompanion(id, worn);
    let before = null, frames = null, plannedAs = {};
    runtime.on('draw', () => { painting = 'body'; stage.props.delete(last); stage.props.add(last); });
    runtime.on('frame', now => {
      drawnAt = now;
      const after = apart(canvas.ctx.list);
      if (frames) frames.push({ t: now, ...plan, props: [...stage.props].filter(p => p !== last), says: new Map([...stage.props].map(p => [p, p.redraw])), parts: changes(before, after), asleep: runtime.inspect.cast.filter(me => me.sleeping).length });
      before = after;
      look?.(now, canvas.ctx.list, runtime.inspect.cast);
    });
    runtime.start();
    await display.run(ARRIVES);
    const { all } = runtime.inspect, sleepers = asleep.map(id => all[id]);
    if (night) frames = [];
    if (sleepers.length) {
      input({ type: 'idle', ms: 60000 });
      await display.run(LONGEST, () => sleepers.every(me => me.sleeping));
      // (One that takes no naps by itself is told to.)
      for (const me of sleepers) if (!me.sleeping) runtime.commands.run(me, g => acts.sleep(g, () => up));
      await display.run(LONGEST, () => sleepers.every(me => me.sleeping));
      if (!sleepers.every(me => me.sleeping)) throw new Error(`Never asleep: ${sleepers.filter(me => !me.sleeping).map(me => me.design.id)}`);
      await display.run(SETTLES);
    }
    if (!night) frames = [];
    let done = !script;
    script?.(runtime).catch(e => errors.push(e)).finally(() => { done = true; });
    for (let s = 0; s < seconds && !(script && done); s++) { if (life && s % 5 === 0) input({ type: 'activity' }); await display.run(1000); }
    if (night) { up = true; for (const me of sleepers) me.wakeRequest = true; input({ type: 'activity' }); await display.run(GETS_UP); }
    const seen = { frames, seconds, errors, rest: Object.fromEntries(ids.map(id => [id, all[id].anchor?.rest ?? null])) };
    frames = null;
    const gone = runtime.destroy();
    await display.run(1000);
    await gone;
    return seen;
  } finally {
    Math.random = random; Date.now = date; console.error = error;
    stage.props.delete(last);
  }
}

// Where things with a `redraw` change more than they say, while the app goes by a resting level: one that is still, at all
// (nobody's body does either: it isn't that they move with it), any other as often in a second as the calm level draws;
// one that says when it looks another next (changesBy in engine/changes.js) so often in a row, however slowly.
const OFTEN = RATES.mains.calm, SETTLED = 150;
export function late(frames) {
  const out = [], times = new Map();
  for (const [i, f] of frames.entries()) for (const part of f.parts.keys()) {
    const says = f.says.get(part), tells = Boolean(part.picture), key = tells ? part.kind : part;
    if (!says || !frames[i - 1]?.props.includes(part)) continue;
    if (f.level !== 'still' && f.level !== 'calm') { if (tells) times.delete(key); continue; }
    if (says === 'still') { if (!f.parts.has('body')) out.push({ t: f.t, part, level: f.level }); continue; }
    const lately = [...(times.get(key) ?? []).filter(t => tells || f.t - t < 1000), f.t];
    times.set(key, lately);
    if (lately.length >= OFTEN) out.push({ t: f.t, part, level: f.level });
  }
  return out;
}

// The frames that came sooner than a calm one would and showed nothing new but the z's, though nothing had just changed either
// (then it is drawn on for a moment: SETTLE_MS in desktop/app/pacing.js).
export function forNothing(frames) {
  let changed = -Infinity;
  return frames.filter((f, i) => {
    if ([...f.parts.keys()].some(part => part !== 'z')) { changed = f.t; return false; }
    return i > 0 && f.t - frames[i - 1].t < 750 / OFTEN && f.t - changed > SETTLED;
  });
}

// What one companion has with it that says less than it shows, in a night from lying down to getting up and a while of doing
// as it likes: a kind of thing -> when (late).
export async function overlooked(design) {
  const { id } = design, missed = new Map(), errors = [];
  for (const how of [{ asleep: [id], night: true, seconds: 20 }, { awake: [id], life: true, seconds: 40 }]) {
    const seen = await watch({ designs: { [id]: design }, steady: true, ...how });
    errors.push(...seen.errors);
    for (const one of late(seen.frames)) missed.set(one.part.kind, [...(missed.get(one.part.kind) ?? []), one]);
  }
  return { missed, errors };
}
