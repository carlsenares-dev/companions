// How often an overlay draws. Every frame an overlay draws costs WebView2 about the same (some
// 2.5 ms of CPU over its processes, measured, whatever changed and however big the change), so
// frames follow what is on screen:
//
// - fast (60 a second): a companion held by the mouse, or moving fast (falling, flying, thrown);
// - active (30): anything else that moves or changes (walking, a dance, a party, an effect);
// - drift (15): what moves slowly all the time (falling snow, embers that rise, a sleeper that sways);
// - calm (5): what hardly moves (the z's over sleepers, a sleeper's breath);
// - still (3): nothing changes at all (everyone resting). A glance or a breath shows at the next
//   frame, and after a glance the frames come quicker for a moment.
//
// One that is covered by windows, all of it, asks for no frame while it rests, whatever it does there, nor does anything it
// has with it. On its way it does (active): it may come out at any moment. And so does one while things are around it (engine/scenes.js):
// they reach further than itself, and may still show.
//
// What a companion has with it (engine/stage.js: props) is drawn at the active rate, at that of drifting while its owner
// sleeps, unless it says how often it has to be (`redraw`):
// - a level: so often its picture changes by itself. The rest of it follows its own numbers and words: when one of those
//   changes, frames come quicker for a moment;
// - a function of the time: how often it changes just now, for whatever reason (anything but a level: as one that says nothing).
//
// A drawing that changes in steps (runtime/steps.js: coffee's steam, a floater's bob) gets a frame when a
// step is due, and a blink one to close its eyes and one to open them exactly when it ends. All but
// that last one wait for the next beat (BEAT), so that the steps of several share their frames.
//
// With many on one screen there is nearly always one that moves fast. More than CROWD of them get
// 60 frames a second only while one is in the person's hand.
//
// On battery and with battery saver the rates are lower (RATES). Frames wait on a timer until
// shortly before they are due and then take the next display frame (requestAnimationFrame), so
// a resting overlay wakes only for the frames it draws. The runtime's actions run on the same
// frames (they keep their speed: animation follows time), so the level is decided after a
// frame's actions have run, from what the next frame will show.

// Frames per second for each level, by power mode. Motion follows time at any rate; 20 is the
// lowest rate at which every animation still keeps its speed (some steps are capped at 50 ms).
export const RATES = {
  mains: { fast: 60, active: 30, drift: 15, calm: 5, still: 3 },
  battery: { fast: 30, active: 30, drift: 10, calm: 4, still: 2 },
  saver: { fast: 20, active: 20, drift: 5, calm: 3, still: 2 },
};
// Compare just the support in use. Typing can change many other lines.
export function supportChanged(me, before, now) {
  if (me.win) {
    const w = now.occluders.find(o => o.id === me.win.id);
    if (!w || w.l !== me.win.l || w.t !== me.win.t) return true;
  }
  const on = me.along || me.anchor?.base || me.anchor?.ledge?.base || me.anchor?.ledge;
  if (!on) return false;
  const surface = world => on.id === 'floor' ? world.floor : world.surfaces?.find(s => s.id === on.id);
  const a = surface(before), b = surface(now);
  return a !== b && (!a || !b || a.x1 !== b.x1 || a.x2 !== b.x2 || a.from !== b.from ||
    a.y !== b.y || a.scale !== b.scale || a.room !== b.room || a.clearance !== b.clearance ||
    a.at !== b.at || a.wallSide !== b.wallSide || a.pill?.t !== b.pill?.t);
}

export const LEVELS = ['still', 'calm', 'drift', 'active', 'fast'];
// How many there are at a level in a power mode, never more than `cap`.
export const rateOf = (mode, level, cap = Infinity, rates = RATES) => Math.max(1, Math.min(cap, (rates[mode] || rates.mains)[level]));

// The beat that steps wait for, on the runtime's clock: 1/30 s, so that nobody sees a step come late. Drifting has its
// frames on it too, on every second beat (on battery every third, with battery saver every sixth).
export const BEAT = 1000 / RATES.mains.drift / 2;
// A frame may come this much before it's due (SLACK in createPacer): what needs the time to have come is due a bit later.
const PAST = 1.5;
// Steps this close together (the bee's wings when it's angry) get every beat: a frame comes up to a display frame
// after its beat.
const QUICK = BEAT + 20;

// Moving faster than this (art pixels a second, at its own scale) asks for the fast rate: more
// than one art pixel a frame at 30 a second. Walking is 11 to 18.
export const FAST_SPEED = 30;
// What a sleeper does all the time (it sways, its chest rises) may take fewer frames, when no frame shows it further on than
// the quickest walk does: SLOW_SPEED (art pixels a second) is that at the rate of drifting. The calm rate is enough for a
// screen pixel a frame, or half a one for a drawing that is turned: that one doesn't lie on whole pixels.
export const SLOW_SPEED = 9;
const LIMB = 6;          // and what turns at a joint (an arm, a tail, a nodding head) is about this long
// With more companions than this on one screen only the hand gets the fast rate.
export const CROWD = 12;
// After a change the next frames come quicker for this long: anything that changes every frame (an animation) stays
// quick by itself. One change after a while without any (a glance) shows at once and may be all there is: then they come
// at the rate of drifting, and at the active one from the next change within ALONE_MS on.
export const SETTLE_MS = 120;
export const ALONE_MS = 250;
// A blink keeps the eyes closed this long (runtime/index.js), from the companion's nextBlink.
const BLINK_MS = 130;

const max = (a, b) => (LEVELS.indexOf(a) >= LEVELS.indexOf(b) ? a : b);

// ---------- what is on screen ----------

// What a companion's drawing depends on, apart from where it is, its blinking and its breath, which the next frame shows.
// (Letters that a function draws as others or lays over it, as `pose.swap` and `pose.patch` in engine/rig.js can: what it
// says now.)
// How far a sleeper is turned and sunk in counts as moving. (`braced`: how it holds on to a window that is dragged quickly, which is only
// there while it is drawn: runtime/shake.js.)
function looks(me) {
  const sh = me.shape || {}, { blink, breath, ...pose } = me.pose || {};
  for (const key of ['swap', 'patch']) if (typeof pose[key] === 'function') pose[key] = pose[key]();
  return [JSON.stringify(pose), sh.bw, sh.bh, sh.leg, me.view, me.face, me.sleeping ? '' : `${me.rot} ${me.sink}`, me.alpha, me.chute,
    me.think, me.typing, me.gaze, me.atHome, me.s, me.braced].join('|');
}

// The angle its limbs turned by from one pose to the next, that of the one that turned most.
function limbsTurned(was, pose = {}) {
  let most = 0;
  for (const key in pose) if (typeof pose[key] === 'number' && typeof was[key] === 'number') most = Math.max(most, Math.abs(pose[key] - was[key]));
  return most;
}

// Drawing that changes all the time by itself: a moving skin (rainbow, gold...), a look laid over it that says so
// (engine/look-over.js), an evil one's sparks, a dance, and a drawing of its own that an action puts in place of its usual one
// (`veil`, engine/companion.js): only while that action runs, and it moves by numbers that nobody else sees. (A sleeper's
// that is `paced` rests too: something it has with it says when it moves, engine/changes.js.)
const animated = me => Boolean(me.look?.fx || me.look?.moves || me.evil || me.dancing || (me.veil && !(me.sleeping && me.veil.paced)));

// A prop's own numbers and words, apart from where it is.
function ownOf(p) {
  let own = '';
  for (const key in p) if (key !== 'x' && key !== 'y' && (typeof p[key] === 'number' || typeof p[key] === 'string' || typeof p[key] === 'boolean')) own += `${p[key]}|`;
  return own;
}

// The level for something that goes `far` screen pixels in `dt` seconds, all the time, at the scale `s`. (`turned`: the
// drawing is, a little.)
const slowly = (far, dt, s, turned = false) => (!(dt > 0) || far / dt / s > SLOW_SPEED ? 'active' : far / dt > RATES.mains.calm * (turned ? 0.5 : 1) ? 'drift' : 'calm');

// The level the next frame needs. `inspect` is the runtime's (cast, props), `effects()` the level the short-lived
// effects need (engine/particles.js: redraws; null without any), `driftMs()` the time between drifting frames,
// `weather()` the level the weather needs (the runtime's inspect.weatherLevel),
// `hidden(me)` whether windows cover all of it (engine/cover.js: unseen),
// `clock()` the runtime's own time (blinks and steps are timed by it), `drawnAt()` that of the last
// frame, and `nextStep(me, time, quick)` when a companion's drawing next changes by itself after a time
// (runtime/steps.js). Keeps what it saw last time, so call it once a frame, after the frame's actions
// ran. `level.due()` is when the next frame must come at the latest (a blink ending, a step),
// `level.ceiling()` limits even a boost from outside, and `level.reasons()` counts why frames
// were faster than still since it was last asked (diagnostics).
export function createMotion({ inspect, effects = () => null, weather = () => 'still', hidden = () => false, now = () => performance.now(), clock = now,
  driftMs = () => 1000 / RATES.mains.drift, drawnAt = clock, nextStep = () => Infinity }) {
  let last = { frame: null, seen: new Map(), things: new Map() }, before = last, dueAt = Infinity;   // what the last frame's actions left, and those of the one before
  const settles = { drift: { at: -Infinity }, active: { at: -Infinity } };   // when something last changed that asks for this level for a moment, and what
  const reasons = new Map();
  let ceiling = 'fast';
  function level() {
    const t = now(), at = clock(), frame = drawnAt(), next = new Map(), there = new Map();
    ceiling = inspect.cast.length > CROWD ? 'active' : 'fast';
    // (Asked again before the next frame, it still goes by the one before.)
    if (frame !== last.frame) before = last;
    const { seen, things } = before, dt = (frame - before.frame) / 1000;
    let level = 'still', why = null;
    dueAt = Infinity;
    const raise = (to, reason) => { if (to !== level && max(level, to) === to) { level = to; why = reason; } };
    const changed = (to, reason) => { settles[to] = { at: t, reason }; };
    // What a sleeper, or a thing of one, does all the time. (Quick, it goes on for a moment, like any other.)
    const sways = (to, reason) => { if (to === 'active') changed(to, reason); else raise(to, reason); };
    const everyone = [], covered = new Set();
    for (const me of inspect.cast) {
      if (hidden(me) && !me.around) { covered.add(me); if (me.moving) raise('active', 'moving'); continue; }
      everyone.push(me);
      for (const b of me.babies || []) if (b.c) everyone.push(b.c);
    }
    for (const me of everyone) {
      const y = me.y - (me.jump || 0) + (me.bob || 0), sig = looks(me), was = seen.get(me), s = me.s || 1;
      const is = { x: me.x, y, rot: me.rot || 0, sink: me.sink || 0, sig, pose: me.sleeping ? { ...me.pose } : {}, changedAt: was?.changedAt ?? -Infinity };
      next.set(me, is);
      if (me.held) { ceiling = 'fast'; raise('fast', 'held'); }
      if (me.moving) raise('active', 'moving');
      if (animated(me)) raise('active', 'animated');
      // A play advances after the drawing callbacks. Show the new picture at
      // the next allowed frame, and wake for its end without rounding to a beat.
      if (Number.isFinite(me.nextPicture)) {
        is.nextPicture = me.nextPicture;
        // Computing the same deadline from elapsed time can round either way.
        const same = was && Math.abs(was.nextPicture - me.nextPicture) < 0.001;
        dueAt = Math.min(dueAt, t + (same ? Math.max(0, me.nextPicture + PAST - at) : 0));
      } else if (was?.nextPicture !== undefined) dueAt = Math.min(dueAt, t);
      // Eyes closed: open them when the blink ends.
      if (me.pose?.blink && Number.isFinite(me.nextBlink)) dueAt = Math.min(dueAt, t + Math.max(0, me.nextBlink + BLINK_MS + 1 - at));
      if (!was) { changed('active', 'arrived'); continue; }
      const moved = Math.hypot(me.x - was.x, y - was.y);
      if (me.sleeping) {
        const tall = ((me.shape?.bh || 0) + (me.shape?.leg || 0)) * s, turned = Math.abs(is.rot - was.rot) * tall / (me.rotAround === 'center' ? 2 : 1);
        const far = moved + turned + Math.abs(is.sink - was.sink) * tall;
        if (far > 0) sways(slowly(far, dt, s, is.rot !== 0), 'moved');
        if (sig !== was.sig) changed(max('drift', slowly(limbsTurned(was.pose, me.pose) * LIMB * s, dt, s)), 'pose');
      } else if (moved > 0) changed('active', 'moved');
      else if (sig !== was.sig) { changed(t - was.changedAt < ALONE_MS ? 'active' : 'drift', 'pose'); is.changedAt = t; }
      if (dt > 0 && moved / dt / s > FAST_SPEED) raise('fast', 'fast');
    }
    const night = everyone.length > 0 && everyone.every(me => me.sleeping);
    for (const p of inspect.props || []) {
      if (covered.has(p.owner ?? p.me)) continue;
      const asleep = p.owner ? !!p.owner.sleeping : night, usual = asleep ? 'drift' : 'active', asks = typeof p.redraw === 'function' ? p.redraw(at) : p.redraw;
      raise(LEVELS.includes(asks) ? asks : usual, 'props');
      const was = things.get(p), is = { x: p.x, y: p.y, own: typeof p.redraw === 'string' ? ownOf(p) : '' };
      there.set(p, is);
      const far = was ? Math.hypot(p.x - was.x, p.y - was.y) : 0;
      if (far > 0) sways(asleep ? slowly(far, dt, p.s || p.owner?.s || 1) : 'active', 'props');
      if (!was || was.own !== is.own) changed(usual, 'props');
    }
    for (const p of things.keys()) if (!there.has(p)) changed((p.owner ? p.owner.sleeping : night) ? 'drift' : 'active', 'props');
    last = { frame, seen: next, things: there };
    // Effects (puffs, sparks, hearts) fly quickly, unless they say otherwise. While everybody sleeps none has to be seen better than drifting.
    const flying = effects();
    if (flying) raise(!LEVELS.includes(flying) || flying === 'active' ? (night ? 'drift' : 'active') : flying, flying === 'calm' ? 'z' : 'effects');
    const sky = weather();
    raise(LEVELS.includes(sky) ? sky : 'active', 'weather');   // (a level this version doesn't know still moves)
    for (const [to, { at: since, reason }] of Object.entries(settles)) if (t - since < SETTLE_MS) raise(to, reason);
    // (From the active rate on, the next frame comes soon enough for any step.)
    if (max(level, 'drift') === 'drift') dueAt = Math.min(dueAt, t + nextBeat(everyone, level, at) + PAST - at);
    if (why) reasons.set(why, (reasons.get(why) || 0) + 1);
    return level === 'fast' ? ceiling : level;
  }
  // The beat for which the next step waits, of a drawing or of what drifts, on the runtime's clock.
  function nextBeat(everyone, level, at) {
    const drawn = drawnAt();
    let step = Infinity;
    for (const me of everyone) {
      step = Math.min(step, nextStep(me, drawn, QUICK));
      if (!me.pose?.blink && me.nextBlink + BLINK_MS > at) step = Math.min(step, me.nextBlink);
    }
    const beat = Math.ceil(Math.max(step, at) / BEAT - 1e-6) * BEAT;         // (one that falls on a beat waits for no other)
    return level === 'drift' ? Math.min(beat, (Math.floor(at / driftMs()) + 1) * driftMs()) : beat;
  }
  level.due = () => dueAt;
  level.ceiling = () => ceiling;
  level.reasons = () => { const out = Object.fromEntries(reasons); reasons.clear(); return out; };
  return level;
}

// ---------- the frame clock ----------

// The runtime's clock (requestFrame, cancelFrame). `level()` says what the next frame needs and
// `due()` when it is due. Both boosts and deadlines respect `ceiling()`, the fastest level
// allowed by the cast. `mode` is 'mains', 'battery' or 'saver'. `cap`
// (frames a second) limits every level (the COMPANIONS_DEBUG_FPS switch). `boost(ms, level)`
// keeps at least that level a while (the mouse grabbed a companion: fast; the cursor came close:
// active); `wake()` decides again now (something changed between frames). `onError` hears about
// a `level()` that failed (the frame then comes at the active rate).
export function createPacer({ level, due: dueBy = () => Infinity, ceiling = level.ceiling ?? (() => 'fast'), mode = 'mains', cap = Infinity, rates = RATES,
  onError = e => console.error(e),
  setTimer = (cb, ms) => setTimeout(cb, ms), clearTimer = id => clearTimeout(id),
  requestFrame = cb => requestAnimationFrame(cb), cancelFrame = id => cancelAnimationFrame(id),
  now = () => performance.now() }) {
  // The timer wakes this long before a frame is due, to ask for the display frame in time.
  // (Deciding again every 100 ms while waiting, in case something starts unannounced between
  // frames, was measured: half a percent of a core more while asleep. The host wakes the pacer
  // on everything it hears instead: host events, pointer input.)
  const LEAD = 12;
  // A display frame this close before the due time counts as on time (timestamps jitter).
  const SLACK = 1;
  let due = -Infinity, pending = null, current = 'active';
  const boosts = { fast: -Infinity, active: -Infinity };
  const stats = { frames: 0, levels: Object.fromEntries(LEVELS.map(l => [l, 0])) };

  const fps = name => rateOf(mode, name, cap, rates);

  function decide(h) {
    if (pending !== h) return;
    h.plan = null;
    // Whatever goes wrong deciding the level, frames go on (at the active rate).
    let wanted = 'active', by = Infinity, fastest = 'active';
    try {
      const asked = level();
      if (LEVELS.includes(asked)) wanted = asked;
      fastest = ceiling();
      by = dueBy();
    } catch (e) { onError(e); }
    const t = now();
    for (const [name, until] of Object.entries(boosts)) if (t < until) wanted = max(wanted, name);
    current = LEVELS.indexOf(wanted) > LEVELS.indexOf(fastest) ? fastest : wanted;
    const interval = 1000 / fps(current);
    // A steady beat: the next frame is one interval after the last one was due, unless that is
    // already past (then from now), so the average rate stays right on any display. Something
    // that must show at a time of its own (a blink ending, a step) brings it forward, as far as the cap allows.
    h.due = due + interval < t - interval ? t : due + interval;
    if (Number.isFinite(by)) h.due = Math.max(t, Math.min(h.due, Math.max(by, due + 1000 / fps(fastest))));
    clearTimer(h.timer); h.timer = null;
    const wait = h.due - t - LEAD;
    if (wait > 0) h.timer = setTimer(() => ask(h), wait);
    else ask(h);
  }

  function ask(h) {
    if (pending !== h || h.raf !== null) return;
    h.timer = null;
    h.raf = requestFrame(time => {
      h.raf = null;
      if (pending !== h) return;
      const at = Number.isFinite(time) ? time : now();
      if (at < h.due - SLACK) { ask(h); return; }
      pending = null;
      due = h.due;
      stats.frames++; stats.levels[current]++;
      h.callback(at);
    });
  }

  return {
    requestFrame(callback) {
      const h = { callback, plan: null, timer: null, raf: null, due: Infinity };
      pending = h;
      // After this frame's actions have run (they continue in promise jobs once the frame's
      // callbacks return): then the state shows what the next frame will draw.
      h.plan = setTimer(() => decide(h), 0);
      return h;
    },
    cancelFrame(h) {
      if (!h) return;
      clearTimer(h.plan); clearTimer(h.timer);
      if (h.raf !== null) cancelFrame(h.raf);
      h.plan = h.timer = h.raf = null;
      if (pending === h) pending = null;
    },
    // Decide again now, if a frame waits on a long timer (a change between frames).
    wake() {
      const h = pending;
      if (!h || h.plan !== null || h.raf !== null) return;
      decide(h);
    },
    boost(ms, to = 'fast') {
      if (!(to in boosts)) return;
      boosts[to] = Math.max(boosts[to], now() + ms);
      this.wake();
    },
    setMode(next) {
      if (!rates[next] || next === mode) return;
      mode = next;
      this.wake();
    },
    get mode() { return mode; },
    get level() { return current; },
    stats,
  };
}
