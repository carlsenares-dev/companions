// An hour on somebody's screen, played by the real runtime on a pretend clock, and what goes on in it. For tools/hour.mjs.
//
// The screen is the preview's desktop (preview/index.html on a page 1512 wide: two windows, their bars, a search box, five lines of
// text, the floor), without a home, as in the desktop app. The frames come as that app draws them (desktop/app/pacing.js): 3 a second
// while everybody rests, 30 to 60 while somebody moves. What a person can set is as it comes: nothing is switched on or off, no weather.
//
// It only listens (listen()): the engine is asked nothing new, no random number is taken, and what is wrapped calls what was there
// before in the same moment. So the same hour goes the same way with and without it (tools/hour.test.mjs).
import { live, designs } from './live.mjs';
import { BROWSER, FLOOR, HIGH, SURFACES, WIDE, WRITER } from './preview-desk.mjs';
import { ability } from '../../engine/abilities.js';
import { ACTIVITY } from '../../engine/activity.js';
import { can, ownIdle, readyTravel } from '../../engine/catalog.js';
import { baseOf, heightOf } from '../../engine/companion.js';
import { unseen } from '../../engine/cover.js';
import { duelOn } from '../../engine/duel.js';
import { hooks } from '../../engine/hooks.js';
import { redraws } from '../../engine/particles.js';
import { partyOn } from '../../engine/party.js';
import { nextStep } from '../../runtime/steps.js';
import { createMotion, rateOf, RATES } from '../../desktop/app/pacing.js';
import { randomFrom, seedOf } from '../../preview/gallery/random.js';

export const PERSONS = ['active', 'idle', 'away'];
export const LEVELS = Object.keys(ACTIVITY);
const SECOND = 1000, MINUTE = 60 * SECOND, DISPLAY = 1000 / 60;
const NOON = new Date(2026, 9, 12, 10).getTime();              // (a Monday morning in no season of theirs)

// ---------- the person ----------
// active: types, moves the mouse, clicks and scrolls, and reads in between, hardly ever for longer than the 45 seconds after which naps
// begin (it is about one short nap in three hours). The pointer goes to places in the windows, never onto anybody on purpose, and nobody is clicked or picked up.
// idle: is there and touches nothing from the beginning on. away: has touched nothing for an hour already.
// As the desktop app tells it (overlay.js there): where the pointer is, and once a second for how long nothing was touched.
function createPerson(kind, seed, world, moved) {
  const random = randomFrom(seedOf(`person ${seed}`)), between = (lo, hi) => lo + random() * (hi - lo), start = world.now;
  let touched = kind === 'away' ? start - 60 * MINUTE : start, worked = touched, pressed = false, second = start + SECOND, x = 300, y = 300;
  const touch = () => { touched = world.now; };
  const works = () => { touch(); worked = world.now; pressed = true; };
  function* day() {                                            // what it does, and how many ms go by until the next
    for (;;) {
      const what = random();
      if (what < 0.45) for (const end = world.now + between(4, 30) * SECOND; world.now < end; yield between(120, 500)) works();
      else if (what < 0.85) for (let n = 1 + Math.floor(random() * 4); n > 0; n--) {
        const win = random() < 0.5 ? BROWSER : WRITER, to = { x: between(win.l + 10, win.r - 10), y: between(win.t + 8, win.b - 10) }, from = { x, y };
        const steps = Math.max(4, Math.round(Math.hypot(to.x - x, to.y - y) / between(20, 45)));
        for (let k = 1; k <= steps; k++) {
          x = from.x + (to.x - from.x) * k / steps; y = from.y + (to.y - from.y) * k / steps;
          touch(); world.send({ type: 'move', x, y, pointerId: 'native', pressed: false }); moved(x, y);
          yield 33;
        }
        if (random() < 0.6) { yield between(150, 600); works(); }
        yield between(500, 6000);
      } else if (what < 0.93) for (const end = world.now + between(2, 8) * SECOND; world.now < end; yield between(100, 400)) works();
      yield between(1, 8) * SECOND;
      if (random() < 0.25) yield between(6, 26) * SECOND;      // (reads)
    }
  }
  const doing = kind === 'active' ? day() : null;
  let next = doing ? start + 500 : Infinity;
  return {
    get at() { return Math.min(next, second); },
    acts() {
      if (world.now >= second) {
        second += SECOND;
        world.send({ type: 'idle', ms: world.now - touched, worked: world.now - worked });
        if (pressed) { pressed = false; world.send({ type: 'key', guess: true }); }
      }
      if (world.now >= next) next = world.now + doing.next().value;
    },
  };
}

// ---------- when the next frame comes ----------
// (decide() in desktop/app/pacing.js, on the pretend clock and on a display with 60 pictures a second.)
function createPace(world) {
  let drawnAt = world.now, due = world.now, boost = -Infinity;
  world.runtime.on('frame', time => { drawnAt = time; });
  const level = createMotion({ inspect: world.runtime.inspect, effects: redraws, hidden: unseen, weather: () => 'still', now: () => world.now, clock: () => world.now, drawnAt: () => drawnAt, nextStep,
    driftMs: () => 1000 / RATES.mains.drift });
  const start = world.now;
  return {
    // Close to somebody the pointer brings the next ones sooner: their eyes follow it.
    pointer(x, y) {
      if (world.runtime.inspect.cast.some(({ bbox: b }) => b && x > b.l - 240 && x < b.r + 240 && y > b.t - 240 && y < b.b + 240)) boost = world.now + 300;
    },
    next() {
      const t = world.now, asked = level(), by = level.due(), quick = t < boost && ['still', 'calm', 'drift'].includes(asked) ? 'active' : asked;
      const interval = 1000 / rateOf('mains', quick === 'fast' ? level.ceiling() : quick), before = due;
      due = before + interval < t - interval ? t : before + interval;
      if (Number.isFinite(by)) due = Math.max(t, Math.min(due, Math.max(by, before + 1000 / rateOf('mains', level.ceiling()))));
      return start + Math.max(Math.floor((t - start) / DISPLAY + 1.001), Math.ceil((due - 1 - start) / DISPLAY)) * DISPLAY;
    },
  };
}

// ---------- listening ----------
// What it hears of: { kind, id, who, from, to, with, far }. `from` and `to` in ms since the beginning, `with` who else was in it, `far` how
// far away from where it began it got, in its own heights. The kinds:
//   own       one of its own things (an ability's idle), also when others join in: it is the one's who began it, and once
//   together  something with others that began in another way (`id`: the way to travel it was on, if any)
//   far       a trip by one of its own ways or a general one (`id`: which); `own` false: it had to go (somebody needed room, its place went)
//   bug, babies, pointer, nap, party, ball, duel, evil
// And counted alone: the short ways (along what it is on, or a hop or a few to something near), and the shared small habits.
const HABITS = {
  look: me => me.idle && !me.moving && !me.sleeping && !me.gaze && !['center', undefined].includes(me.pose.eyes),
  sunglasses: me => !!me.pose.glasses, think: me => !!me.think, chair: me => !!me.chair,
};
const PLACES = { relax: a => a.rest === 'lounge', lean: a => a.rest === 'lean', text: a => a.ledge.kind === 'text' };   // (where or how it rests, until it goes on)
const STIRS = ['sunglasses', 'think', 'chair'];                // those of them that show more than rest does
const wrapped = new WeakSet();
let ear = null;                                                // who listens now: what is wrapped stays wrapped
function wrap(from, name, heard) {
  const was = from[name];
  if (typeof was !== 'function' || wrapped.has(was)) return;
  from[name] = function (...given) { return heard(() => was.apply(this, given), given); };
  wrapped.add(from[name]);
}

export function listen(world) {
  const { cast, props, clocks } = world.runtime.inspect, start = world.now, at = () => world.now - start;
  const things = [], short = {}, habits = {}, able = { fight: 0, evil: 0, play: 0, awake: 0 }, mine = new Map(), trips = new Map(), was = new Map(), seen = { fight: clocks.fight, evil: clocks.evil, play: clocks.play };
  let still = 0, last = world.now, duel = null, party = null, ball = null;
  const begin = (kind, id, me, more = {}) => { const one = { kind, id, who: me.design.id, from: at(), to: null, with: new Set(), far: 0, x: me.x, y: me.y, ...more }; things.push(one); return one; };
  const end = one => { if (one) one.to ??= at(); };
  const count = (list, me, name, ms = 0) => { const all = list[me.design.id] ??= {}, one = all[name] ??= [0, 0]; one[0]++; one[1] += Math.round(ms); };
  // Its thing goes on while its run does; in a group (`group`) until that lets go of it, else until its ability is over.
  const goesOn = (me, entry) => me.gen === entry.gen && cast.includes(me) && (entry.group || me.atIt === entry.gen);
  const thingOf = me => { const entry = mine.get(me); return entry && goesOn(me, entry) ? entry : null; };
  // (The one before can have ended in this same frame: nobody has looked since.)
  const now = (me, entry) => { const old = mine.get(me); if (old && old.one !== entry.one && !old.guest) end(old.one); mine.set(me, entry); };

  // A trip is over: one by a way to somewhere far stays, any other was a short way.
  const arrived = (me, trip) => {
    if (!trip?.one) return;
    if (trip.way) { trip.one.id = trip.way; end(trip.one); return; }
    things.splice(things.indexOf(trip.one), 1);
    count(short, me, trip.own ? (trip.to === trip.surface ? 'along' : 'near') : 'had to', at() - trip.from);
  };

  const hear = {
    idle(id, g) { if (g.me.atIt === g.n && !thingOf(g.me)) now(g.me, { one: begin('own', id, g.me), gen: g.n, group: false }); },
    travel(id, g) { const trip = trips.get(g.me); if (trip && trip.gen === g.n) trip.way = id; else { arrived(g.me, trip); trips.set(g.me, { gen: g.n, way: id, early: true }); } },
    group(me, others, before) {
      const entry = mine.get(me), its = entry?.gen === before && !entry.one.to ? entry.one : begin('together', trips.get(me)?.gen === before ? trips.get(me).way : null, me);
      for (const o of others) its.with.add(o.design.id);
      now(me, { one: its, gen: me.gen, group: true });
      for (const o of others) now(o, { one: its, gen: o.gen, group: true, guest: true });
    },
  };
  ear = hear;
  for (const { design } of cast) {
    for (const id of ownIdle(design)) if (ability(id)) wrap(ability(id), 'idle', (go, [g]) => { ear?.idle(id, g); return go(); });
    for (const id of readyTravel(design)) if (ability(id)) wrap(ability(id), 'travel', (go, [, g]) => { ear?.travel(id, g); return go(); });
  }
  for (const name of ['playWith', 'takeAlong']) wrap(hooks, name, (go, [me, others]) => {
    const { gen } = me, did = go();
    if (did) ear?.group(me, others, gen);
    return did;
  });

  // A trip: from where it sets off until it is there, or something else began.
  const surface = spot => { const l = spot && baseOf(spot); return l?.id ?? l ?? null; };
  const byProp = { hook: 'hook', wormhole: 'wormhole', skywindows: 'skywindows' };
  function look(me, t) {
    const { idle, gen } = me, before = was.get(me) ?? {}, is = { surface: me.moving ? before.surface : surface(me.anchor) ?? before.surface, on: {} };
    const entry = mine.get(me);
    if (entry && !goesOn(me, entry)) { if (!entry.guest) end(entry.one); mine.delete(me); }
    const thing = thingOf(me), busy = thing || me.hosting || me.dancing || (duel && (duel.with.has(me.design.id) || duel.who === me.design.id)) || (ball && (ball.pair.includes(me)));
    if (thing && !thing.guest) thing.one.far = Math.max(thing.one.far, Math.hypot(me.x - thing.one.x, me.y - thing.one.y) / heightOf(me));
    // On its way.
    let trip = trips.get(me);
    if (trip && (trip.gen !== gen || !me.moving)) {
      arrived(me, trip);
      trips.delete(me); trip = null;
    }
    if (me.moving && me.gen === gen) {
      if (!trip || trip.early) {
        const own = me.living === gen;
        trips.set(me, trip = { gen, way: trip?.way ?? null, from: at(), own, part: !!busy, surface: is.surface, to: surface(me.dest), one: busy ? null : begin('far', null, me, { own }) });
      }
      trip.to = surface(me.dest) ?? trip.to;
      if (me.pose.pack) trip.way ??= 'jetpack';
      if (me.chute > 0) trip.way ??= 'parachute';
      if (trip.one) trip.one.far = Math.max(trip.one.far, Math.hypot(me.x - trip.one.x, me.y - trip.one.y) / heightOf(me));
    }
    // What comes and goes with a word or a thing of its own.
    const comes = (name, there, kind, more) => { is[name] = there ? before[name] ?? begin(kind, null, me, more) : null; if (!there) end(before[name]); };
    comes('babies', me.babies.length > 0, 'babies');
    comes('pointer', me.playingPointer, 'pointer');
    comes('nap', me.napping && me.sleeping, 'nap');
    comes('evil', !!me.evil, 'evil');
    const pest = [...props].find(p => p.kind === 'pest' && p.owner === me);
    comes('bug', before.bug ? me.gen === before.bug.gen && !idle : !!pest && !busy && !me.evil, 'bug', { id: pest?.type, gen });
    const starts = (name, there) => { is.on[name] = there; if (there && !before.on?.[name]) count(habits, me, name); };
    for (const [name, there] of Object.entries(HABITS)) starts(name, !busy && there(me));
    for (const [name, there] of Object.entries(PLACES)) starts(name, busy || me.sleeping ? !!before.on?.[name] : !me.moving && !!me.anchor && there(me.anchor));
    was.set(me, is);
    able.awake += me.sleeping ? 0 : t - last;
    return me.moving || !!busy || is.babies || is.pointer || is.evil || is.bug || STIRS.some(name => is.on[name]);
  }

  return {
    things, short, habits, able,
    get still() { return still; },
    get for() { return at(); },
    // After each frame, once everybody has done their part of it.
    look() {
      const now = world.now, D = duelOn(), P = partyOn(), host = cast.find(me => me.hosting && me.hosting.n === me.gen);
      for (const p of props) if (byProp[p.kind] && p.owner && trips.get(p.owner)) trips.get(p.owner).way ??= byProp[p.kind];
      if (duel && duel.D !== D) { end(duel); duel = null; }
      if (D && !duel) { duel = begin('duel', null, D.fighters[0], { D, big: 0 }); duel.with.add(D.fighters[1].design.id); }
      if (D?.ultra && duel.ultra !== D.ultra) { duel.ultra = D.ultra; duel.big++; }
      if (party && party.host !== host) { end(party); party = null; }
      if (host && !party) party = begin('party', null, host, { host, music: false });
      if (P && party) { party.music = true; for (const me of cast) if (me.dancing && me !== host) party.with.add(me.design.id); }
      if (ball && ball.pair.some((me, i) => me.gen !== ball.gens[i])) { end(ball); ball = null; }
      if (clocks.play < seen.play && !ball && !D) {
        // (The two the runtime has just put together share one run.)
        const pair = cast.filter(me => !mine.get(me)?.group && cast.some(o => o !== me && o.running === me.running));
        if (pair.length === 2) { ball = begin('ball', null, pair[0], { pair, gens: pair.map(me => me.gen) }); ball.with.add(pair[1].design.id); }
      }
      let stirs = false;
      for (const me of cast) stirs = look(me, now) || stirs;
      if (!stirs && !D && !P) still += now - last;
      for (const name of ['fight', 'evil', 'play']) { able[name] += clocks[name] < seen[name] ? clocks[name] : clocks[name] - seen[name]; seen[name] = clocks[name]; }
      last = now;
    },
    // Everything that is still going on ends here.
    stop() {
      ear = null;
      for (const { one, way } of trips.values()) if (one) { if (way) one.id = way; else things.splice(things.indexOf(one), 1); }
      for (const one of things) end(one);
    },
  };
}

// ---------- the hour ----------
// Who may be asked for: anybody of companions/, and skin-<name>, a companion made from a player skin of tools/skin/test-skins.mjs.
async function bring(who) {
  const skins = who.filter(id => id.startsWith('skin-') && !designs[id]);
  if (skins.length) { const { testDesign } = await import('../skin/test-design.mjs'); for (const id of skins) designs[id] = testDesign(id.slice(5)); }
  const unknown = who.filter(id => !designs[id]);
  if (unknown.length) throw new Error(`No companion called ${unknown.join(', ')}`);
}
// Plays it. each(world, heard) after every frame. What comes back is what was heard (null with `deaf`) and a number for all that was seen and every
// random number: two hours with the same one were the same.
export async function hour({ who, level = 'normal', seed = 1, minutes = 60, person = 'active', deaf = false, each = null }) {
  await bring(who);
  const wall = Date.now, saved = new Map();
  let trace = 0, draws = 0, frames = 0;
  const world = await live(who, { surfaces: SURFACES, occluders: [BROWSER, WRITER], floor: { y: FLOOR }, width: WIDE, height: HIGH, size: 3, alive: true, layered: true, seed: `hour ${seed} ${level} ${who}`,
    storage: { get: key => saved.get(key) ?? null, set: (key, value) => { saved.set(key, value); } }, options: { activity: level } });
  const start = world.now, random = Math.random, mix = v => { trace = (Math.imul(trace, 31) + v) | 0; };
  Date.now = () => NOON + world.now - start;
  Math.random = () => { const v = random(); draws++; mix(v * 0x7fffffff); return v; };
  try {
    const pace = createPace(world), lives = createPerson(person, seed, world, pace.pointer), heard = deaf ? null : listen(world);
    for (const end = start + minutes * MINUTE; world.now < end;) {
      const next = pace.next();
      while (lives.at <= next) { world.pass(Math.max(0, lives.at - world.now)); lives.acts(); }
      await world.frame(next - world.now);
      frames++;
      for (const me of world.runtime.inspect.cast) for (const v of [me.x, me.y, me.jump, me.rot * 100, me.gen, world.runtime.inspect.props.size]) mix(Math.round(v * 8));
      heard?.look();
      each?.(world, heard);
    }
    heard?.stop();
    return { heard, trace, draws, frames, errors: world.errors.map(e => String(e?.stack ?? e)), on: world.runtime.inspect.cast.length, does: Object.fromEntries(world.runtime.inspect.cast.map(me => [me.design.id, ['party.host', 'fight.duel', 'fight.evil', 'pointer', 'pests', 'babies'].filter(id => can(me, id))])) };
  } finally { ear = null; Math.random = random; Date.now = wall; await world.close(); }
}
