// A window that somebody drags too quickly shakes off whoever is on it. Up to a point they hold on, which is only a look (engine/holdon.js); then
// they lose their footing and fly off the way the window goes (engine/thrown.js), and what they did ends, as when they are picked up. When
// it is too much says engine/shake.js.
//
// Only where the host says where a window in the person's hand really is (`look`: README.md, World provider). No website does (web/build.mjs leaves
// this file out). All others go along with their window however it moves, as before.
import { clockNow } from '../engine/clock.js';
import { chance, clamp, env, rand } from '../engine/core.js';
import { baseOf, cast } from '../engine/companion.js';
import { airborne } from '../engine/catalog.js';
import { hooks } from '../engine/hooks.js';
import { brace, createGrip, holdsOn, shakesHead } from '../engine/holdon.js';
import { RULE, shaken } from '../engine/shake.js';
import { aroundMiddle, carriedOff, middleAt } from '../engine/thrown.js';
import { fallDown } from '../engine/travel.js';
import { windowList } from '../engine/world.js';
import { dizzy } from '../engine/abilities/ballroll.js';

const LIFT = 4;                                                // up to so high (its pixels) a step or a little hop lifts it: it is still on what it is on
const LATER = [30, 150];                                       // ms: nobody lets go in the same moment as the others
const WAITS = 400;                                             // ms: for one that is just in the air, in the middle of a hop
const AGAIN = 6000;                                            // ms: thrown off once more within that, they are dazed
const TAIL = 160;                                              // points: so far the last bit of a drag may go. Further is a jump, as in desktop/app/ahead.js
const FAR = [80, 45], HIGH = [85, 115];                        // its pixels a second: to the side (at least, and more with force), and up (hard: the second)

// `run` and `settle`: index.js. here(me): it's on this screen, and not in the person's hand. mates(me): who does something together with it, itself too.
// stood(me): what it was on in the last frame, and where that was ({ base, on, x1, y }), for one that moves along it.
export function createShake({ run, settle, here, mates, stood }) {
  // window id -> { is: what shake.js knows of its drag (null: that is over), heard: when a new look at it came, told: when there was one at all }
  const windows = new Map();
  const grips = new WeakMap(), braced = new Set();             // companion -> its grip (holdon.js), and who has one
  // Who loses its footing in a moment, unless something comes between: companion -> { gen, owner, how, at, stops, seen, spot, off }. `stops`: it only has to stop
  // what it did. `seen`: where the middle of its body was drawn last, and how it was turned. `off`: it went. `how`: how the window went, the same for all of them.
  const letGoes = new Map();
  const thrownAt = new WeakMap();
  let drawnAt = null;

  // The window that carries it: under its feet, over them where it hangs, or under those of the one whose head it is on. Null for one that is in the
  // air, in the hand or on its way to a window. (Whoever moves along it is taken after it only later in a frame: goAlong in index.js. So it is asked where both were.)
  function windowOf(me) {
    if (!here(me) || me.held || me.atHome || me.riding || me.fall || me.jump > LIFT * me.s) return null;
    const { anchor } = me;
    if (anchor && !me.moving) {
      const { host } = anchor.ledge;
      return host ? (host === me ? null : windowOf(host)) : baseOf(anchor).ownerId ?? null;
    }
    const was = stood(me), g = was?.on.geom(), dx = g && me.x - was.x1;
    return g && Math.abs(was.y - me.y) <= 2 && dx >= -2 && dx <= g.x2 - g.x1 + 2 ? was.base.ownerId ?? null : null;
  }

  // How it goes, while they have to hold on to it (else null). A window that stopped may not be told about any more.
  const goes = (owner, now = clockNow()) => { const w = windows.get(owner); return w?.is?.holds && now - w.heard <= RULE.linger ? w.is : null; };

  const isDragged = owner => windowList().some(w => w.id === owner && !!w.look);

  // Every look at a window once, as soon as it is there: the runtime may hear of several between two frames. When its drag is over, or began anew
  // (it was put somewhere, has another size or was closed), nothing of it is left: neither how it went, nor who was about to let go.
  function see() {
    const now = clockNow(), points = px => (px == null ? null : px / env.unit);
    for (const { id, look } of windowList()) {
      if (!look) continue;
      const w = windows.get(id);
      if (w) w.told = now;
      if (w?.is?.trail.at(-1).at === look.at) continue;
      const is = shaken(w?.is ?? null, { at: look.at, x: points(look.x), y: points(look.y), w: points(look.w), h: points(look.h) });
      if (is === w?.is) continue;
      windows.set(id, { is, heard: now, told: now });
      if (is.thrown) shakesOff(id, is, now); else if (is.trail.length === 1) staysOn(id);
    }
    for (const [id, w] of windows) if (!isDragged(id)) {
      if (w.is) { w.is = null; staysOn(id); }
      if (now - w.told > RULE.gap) windows.delete(id);
    }
  }

  // It is too much: a moment later they let go, each at its own time.
  function shakesOff(owner, { vx, vy, pace, most, hard }, now) {
    const how = { vx, vy, pace, most, hard, first: true };
    for (const me of cast) if (!letGoes.has(me) && windowOf(me) === owner) letGoes.set(me, { gen: me.gen, owner, how, at: now + (me.anchor?.ledge.host ? 0 : rand(...LATER)) });
  }
  function staysOn(owner) { for (const [me, its] of letGoes) if (its.owner === owner) letGoes.delete(me); }

  // Every frame, before anybody follows what they are on: whoever has held on until now lets go, if nothing came between: they are still on that window,
  // and do what they did. (What some do together ends with the first of them, so all of them who are to go do it now: later they would be in the middle of something else.)
  function step() {
    see();
    const now = clockNow();
    for (const [me, its] of letGoes) {
      if (its.gen !== me.gen || (!its.stops && (!here(me) || me.held || now > its.at + WAITS))) { letGoes.delete(me); continue; }
      if (its.stops || now < its.at || windowOf(me) !== its.owner) continue;
      for (const one of new Set([me, ...mates(me)])) {
        const mine = letGoes.get(one);
        if (mine && !mine.stops && mine.owner === its.owner && mine.gen === one.gen && windowOf(one) === mine.owner) letsGo(one, mine);
      }
    }
  }
  function letsGo(me, its) {
    Object.assign(its, { stops: true, spot: me.anchor && { ...me.anchor } });
    run(me, async g => { if (its.off) await flies(g, its); }, { settling: () => losesFooting(me, its) });
    its.gen = me.gen;
  }

  // What it did has ended, which takes a frame or more, and this is the last moment to stay: it was pressed meanwhile, or its window put somewhere or closed. Then
  // it doesn't go (false: run in index.js settles it as ever). Else there is nothing under it any more, and it stays where and as it was seen. The snow
  // that still lies there comes off with the first of them.
  function losesFooting(me, its) {
    if (letGoes.get(me) !== its) return false;
    const now = clockNow(), seen = its.seen ?? seenAt(me, now);
    its.off = windowOf(me) === its.owner;
    letGoes.delete(me);
    if (!its.off) return false;
    if (its.how.first) { its.how.first = false; hooks.weather?.shaken?.(its.owner); }
    forget(me);
    me.anchor = null;
    settle(me, false);
    me.rot = seen.rot;
    aroundMiddle(me, seen);
    return true;
  }
  const seenAt = (me, now) => ({ ...middleAt(me, now), rot: me.rot });

  // Off it goes, the way the window went, and what it does once it is down again.
  async function flies(g, { owner, how: { vx, vy, pace, most, hard }, spot }) {
    const { me } = g, now = clockNow(), again = now - (thrownAt.get(me) ?? -Infinity) < AGAIN;
    thrownAt.set(me, now);
    const force = clamp(most / RULE.hard, 0.5, 1.4), x = vx / pace, y = vy / pace;
    // (Straight up or down: to one side or the other. Thrown off by a window that goes up, it goes up higher.)
    const side = Math.abs(x) > 0.25 ? Math.sign(x) : chance(0.5) ? 1 : -1, wide = side * (0.4 + 0.6 * Math.abs(x)) * (FAR[0] + FAR[1] * force) * rand(0.85, 1.15);
    if (airborne(me.design)) { await carriedOff(g, { away: wide * 0.25, up: 10 - 8 * y, spot, calm: () => !goes(owner) }); return; }
    const turns = hard ? 2 : 1, up = (HIGH[turns - 1] - 25 * y) * rand(0.92, 1.08);
    await fallDown(g, { thrown: { away: wide, up, turns } });
    if (hard || again) await dizzy(g, rand(900, 1300)); else if (chance(0.7)) await shakesHead(g);
  }

  function forget(me) { grips.delete(me); braced.delete(me); me.braced = 0; }

  // Whoever holds on looks like it from now on, until the function that this gives is called: right around drawing them.
  function braces() {
    const now = clockNow(), dt = drawnAt === null ? 0 : Math.max(0, now - drawnAt), back = [];
    drawnAt = now;
    if (windows.size || braced.size) for (const me of cast) {
      const owner = windowOf(me), how = owner !== null && goes(owner, now);
      if (!how && !braced.has(me)) continue;
      if (!braced.has(me)) { grips.set(me, createGrip()); braced.add(me); }
      const grip = grips.get(me);
      if (!here(me) || me.held || me.fall || !holdsOn(grip, dt, how || null)) { forget(me); continue; }
      back.push(brace(me, grip, now));
      me.braced = Math.round(1000 * (grip.x + 2 * grip.y + 4 * grip.hold));
    }
    return () => {
      for (const [me, its] of letGoes) its.seen = seenAt(me, now);
      for (const undo of back.reverse()) undo();
    };
  }

  return { see, step, braces,
    // Whether who hangs under that window goes along with it, `far` (pixels) in this frame: it is in the person's hand, or was a moment ago.
    carries: (owner, far) => isDragged(owner) || (windows.has(owner) && far <= TAIL * env.unit),
    // Nothing of it is left to come (the runtime stops). For one that leaves the screen: only for that one.
    clear(me = null) {
      if (me) { letGoes.delete(me); forget(me); return; }
      letGoes.clear(); windows.clear(); drawnAt = null;
      for (const one of [...braced]) forget(one);
    } };
}
