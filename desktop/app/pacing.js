// How often an overlay draws. Every frame an overlay draws costs WebView2 about the same (some
// 2.5 ms of CPU over its processes, measured, whatever changed and however big the change), so
// frames follow what is on screen:
//
// - fast (60 a second): a companion held by the mouse, or moving fast (falling, flying, thrown);
// - active (30): anything else that moves or changes (walking, a dance, a party, an effect);
// - drift (15): what moves slowly all the time (falling snow);
// - calm (5): only the z's drift up over sleepers;
// - still (3): nothing changes at all (everyone resting). A glance or a breath shows at the next
//   frame and the frames after it come at the active rate for a moment.
//
// A drawing that changes in steps (runtime/steps.js: coffee's steam, a floater's bob) gets a frame when a
// step is due, and a blink one to close its eyes and one to open them exactly when it ends. All but
// that last one wait for the next beat (BEAT), so that the steps of several share their frames.
//
// With many on one screen there is nearly always one that moves fast. More than CROWD of them get
// 60 frames a second only for one in the person's hand, and as it falls out of it.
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
// With more companions than this on one screen only the hand gets the fast rate.
export const CROWD = 12;
// After a change the next frames come at the active rate for this long: a glance or a breath
// shows at once, and anything that changes every frame (an animation) stays active by itself.
export const SETTLE_MS = 120;
// A blink keeps the eyes closed this long (runtime/index.js), from the companion's nextBlink.
const BLINK_MS = 130;

const max = (a, b) => (LEVELS.indexOf(a) >= LEVELS.indexOf(b) ? a : b);

// ---------- what is on screen ----------

// Props that change only through their own fields (a bed's breathing blanket); every other prop
// draws over time (a party's lights, a wormhole, a speech bubble) and keeps the active rate, or
// that of drifting while everybody sleeps.
const STILL_PROPS = new Set(['chair', 'bed']);

// What a companion's drawing depends on, apart from where it is and its blinking.
function looks(me) {
  const sh = me.shape || {}, { blink, ...pose } = me.pose || {};
  return [JSON.stringify(pose), sh.bw, sh.bh, sh.leg, me.view, me.face, me.rot, me.alpha, me.chute, me.sink,
    me.think, me.typing, me.gaze, me.atHome, me.s].join('|');
}

// Drawing that changes all the time by itself: a moving skin (rainbow, gold...), an evil one's sparks, a dance.
const animated = me => Boolean(me.look?.fx || me.evil || me.dancing);

function propLooks(p) {
  return [p.kind, p.x, p.y, p.s, p.reveal, p.breathIn, p.dir].join('|');
}

// The level the next frame needs. `inspect` is the runtime's (cast, props), `effects()` how many
// short-lived effects are alive (engine/particles.js), `driftMs()` the time between drifting frames,
// `weather()` the level the weather needs (the runtime's inspect.weatherLevel),
// `clock()` the runtime's own time (blinks and steps are timed by it), `drawnAt()` that of the last
// frame, and `nextStep(me, time, quick)` when a companion's drawing next changes by itself after a time
// (runtime/steps.js). Keeps what it saw last time, so call it once a frame, after the frame's actions
// ran. `level.due()` is when the next frame must come at the latest (a blink ending, a step),
// `level.reasons()` counts why frames were faster than still since it was last asked (diagnostics).
export function createMotion({ inspect, effects = () => 0, weather = () => 'still', now = () => performance.now(), clock = now,
  driftMs = () => 1000 / RATES.mains.drift, drawnAt = clock, nextStep = () => Infinity }) {
  let seen = new Map(), changedAt = -Infinity, propsSeen = '', settling = 'change', dueAt = Infinity;
  const reasons = new Map();
  function level() {
    const t = now(), at = clock(), next = new Map(), crowded = inspect.cast.length > CROWD;
    let level = 'still', why = null, changed = null;
    dueAt = Infinity;
    const raise = (to, reason) => { if (to !== level && max(level, to) === to) { level = to; why = reason; } };
    const everyone = [];
    for (const me of inspect.cast) {
      everyone.push(me);
      for (const b of me.babies || []) if (b.c) everyone.push(b.c);
    }
    for (const me of everyone) {
      const y = me.y - (me.jump || 0) + (me.bob || 0), sig = looks(me), was = seen.get(me);
      const dropped = !!me.held || (!!was?.dropped && !!me.moving);   // in the hand, or on its way down from there
      next.set(me, { x: me.x, y, sig, t, dropped });
      if (me.held) raise('fast', 'held');
      if (me.moving) raise('active', 'moving');
      if (animated(me)) raise('active', 'animated');
      // Eyes closed: open them when the blink ends.
      if (me.pose?.blink && Number.isFinite(me.nextBlink)) dueAt = Math.min(dueAt, t + Math.max(0, me.nextBlink + BLINK_MS + 1 - at));
      if (!was) { changed ??= 'arrived'; continue; }
      const moved = Math.hypot(me.x - was.x, y - was.y);
      if (moved > 0) changed = 'moved';
      else if (sig !== was.sig) changed ??= 'pose';
      const dt = (t - was.t) / 1000;
      if (dt > 0 && moved / dt / (me.s || 1) > FAST_SPEED) raise(crowded && !dropped ? 'active' : 'fast', 'fast');
    }
    seen = next;
    // What sleepers have with them (a lamp, a throne, a jar) moves slowly, if at all. (An empty screen has no sleepers.)
    const asleep = everyone.length > 0 && everyone.every(me => me.sleeping);
    let propSig = '';
    for (const p of inspect.props || []) {
      if (!STILL_PROPS.has(p.kind) || p.draw || p.drawFront) raise(asleep ? 'drift' : 'active', 'props');
      propSig += propLooks(p) + ';';
    }
    if (propSig !== propsSeen) { changed ??= 'props'; propsSeen = propSig; }
    // Effects (puffs, sparks, hearts) fly quickly, except the z's over sleepers: those drift.
    if (effects() > 0) {
      if (asleep) raise('calm', 'z');
      else raise('active', 'effects');
    }
    const sky = weather();
    raise(LEVELS.includes(sky) ? sky : 'active', 'weather');   // (a level this version doesn't know still moves)
    if (changed) { changedAt = t; settling = changed; }
    if (t - changedAt < SETTLE_MS) raise('active', settling);
    // (From the active rate on, the next frame comes soon enough for any step.)
    if (max(level, 'drift') === 'drift') dueAt = Math.min(dueAt, t + nextBeat(everyone, level, at) + PAST - at);
    if (why) reasons.set(why, (reasons.get(why) || 0) + 1);
    return level;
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
  level.reasons = () => { const out = Object.fromEntries(reasons); reasons.clear(); return out; };
  return level;
}

// ---------- the frame clock ----------

// The runtime's clock (requestFrame, cancelFrame). `level()` says what the next frame needs and
// `due()` when it must come at the latest; `mode` is 'mains', 'battery' or 'saver'; `cap`
// (frames a second) limits every level (the COMPANIONS_DEBUG_FPS switch). `boost(ms, level)`
// keeps at least that level a while (the mouse grabbed a companion: fast; the cursor came close:
// active); `wake()` decides again now (something changed between frames). `onError` hears about
// a `level()` that failed (the frame then comes at the active rate).
export function createPacer({ level, due: dueBy = () => Infinity, mode = 'mains', cap = Infinity, rates = RATES,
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
    let wanted = 'active', by = Infinity;
    try {
      const asked = level();
      if (LEVELS.includes(asked)) wanted = asked;
      by = dueBy();
    } catch (e) { onError(e); }
    const t = now();
    for (const [name, until] of Object.entries(boosts)) if (t < until) wanted = max(wanted, name);
    current = wanted;
    const interval = 1000 / fps(wanted);
    // A steady beat: the next frame is one interval after the last one was due, unless that is
    // already past (then from now), so the average rate stays right on any display. Something
    // that must show at a time of its own (a blink ending, a step) brings it forward, as far as the cap allows.
    h.due = due + interval < t - interval ? t : due + interval;
    if (Number.isFinite(by)) h.due = Math.max(t, Math.min(h.due, Math.max(by, due + 1000 / cap)));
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
