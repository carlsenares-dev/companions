// Two of it, the quantum bit's trick (Qubit): now and then its shimmer quickens, it goes faint, and
// there's a second one of it beside it, just as faint, in the other colors: it's in two places at
// once. Both look about, each blinking in its own time, until someone looks: the mouse pointer
// coming to rest near one of them, or a friend standing about who turns and stares at one ("!").
// Then it snaps into one, right there, with a flash: the other is gone in a twinkle, and for a
// moment it's just one color, its state over it (|0> or |1>), before it melts back into shimmering.
// Nobody looking, it makes up its own mind after a while, either one. So now and then it ends up
// beside where it was.
//
// The friend needs the host's hooks.playWith (runtime/index.js), and only what every companion has
// (where it is, its eyes, a stretch). The rest of this file is Qubit's quantum looks, which its
// other moves share: its colors made one state or swapped (pose.swap over the shimmer of its
// "cycle"), a faint copy of it drawn anywhere, the flash of being measured and its state's little
// sign.

import { clockNow } from '../clock.js';
import { may, env, tick, wait, animate, rand, chance, lerp, hash, easeInOut } from '../core.js';
import { blendHex } from '../color.js';
import { cast, pulse } from '../companion.js';
import { buildCompanion } from '../rig.js';
import { evilLook } from '../skins.js';
import { blit } from '../pixels.js';
import { baseOf, arrive } from '../travel.js';
import { FLOOR, castleLeft, visibleOn } from '../world.js';
import { hooks, standHere } from '../acts.js';
import { gatherings } from '../activity.js';
import { calm, pointerAt, clearOf } from '../pointer.js';
import { say } from '../speech.js';
import { props } from '../stage.js';
import * as fx from '../particles.js';
import { squish, turn, wobble } from './bounce.js';
import { free } from './company.js';
import { popIn } from './badge.js';

// ---------- its quantum looks ----------
// Its shimmer is drawn with five fills from its |0> color to its |1> color (u to y) and their shades
// (U to Y): a state draws them all as one end, and its other colors swap the ends around.
const FILL = 'uvwxy', SHADE = 'UVWXY';
const all = k => Object.fromEntries([...[...FILL].map(c => [c, FILL[k]]), ...[...SHADE].map(c => [c, SHADE[k]])]);
const STATE = [all(0), all(4)];
export const OTHER = { u: 'y', v: 'x', x: 'v', y: 'u', U: 'Y', V: 'X', X: 'V', Y: 'U' };

// It's one state from now on (0 or 1), or shimmering again (null).
const settleAs = (me, state) => { me.pose.swap = state == null ? null : STATE[state]; };

// The color of a state in the look it wears now.
export const stateColor = (me, state, now = clockNow()) => me.look.color('@' + FILL[state ? 4 : 0], 0, 0, now);

// A copy of it drawn at (x, y) (where its feet would be), as it looks now with `pose` changed (its
// other colors: { swap: OTHER }, its own eyes) and in `shape` (its own by default), `alpha`
// see-through. Only a drawing, never a companion.
export function drawCopy(me, now, { x = me.x, y = me.y, s = me.s, alpha = 1, pose = {}, shape = me.shape } = {}) {
  if (alpha <= 0) return;
  const look = me.evil ? evilLook(me.design, me.look) : me.look;
  const rig = buildCompanion(look.design || me.design, { ...me.pose, ...pose, outfit: me.outfit, eyeColors: look.eyes, extra: look.extra,
    view: me.view, face: me.face, ...shape }, now);
  const ctx = env.ctx, a = ctx.globalAlpha;
  ctx.globalAlpha = a * alpha;
  blit(rig.px, x, y, s, now, look);
  ctx.globalAlpha = a;
}

// Copies of it drawn behind everyone while the prop is on stage: copies() gives a list of drawCopy's
// options, read as it's drawn.
export function copiesProp(me, copies) {
  const prop = { kind: 'qubitCopies', owner: me, draw(now) { for (const c of copies(now)) drawCopy(me, now, c); } };
  props.add(prop);
  return prop;
}

// Measured at (x, y): a flash, and a ring of its colors going out.
export function measured(me, x, y) {
  const s = me.s, colors = ['#FFFFFF', stateColor(me, 0), stateColor(me, 1)];
  for (let i = 0; i < 14; i++) {
    const a = (i / 14) * 2 * Math.PI;
    fx.emit({ kind: 'square', x: x + Math.cos(a) * 4 * s, y: y + Math.sin(a) * 4 * s, vx: Math.cos(a) * 16 * s, vy: Math.sin(a) * 16 * s,
      life: 340, size: 0.55, color: colors[i % 3], shrink: true, fade: 0.9 });
  }
  fx.star(x, y, 420);
}

// A state's sign, |0> or |1>: rows of a little pixel ket, drawn in white on a pill of the state's color.
const KETS = [['#.###...', '#.#.#.#.', '#.#.#..#', '#.#.#.#.', '#.###...'], ['#..#....', '#.##..#.', '#..#...#', '#..#..#.', '#.###...']];
function drawKet(ctx, state, x, y, u, k, color) {
  if (k <= 0) return;
  const rows = KETS[state], w = rows[0].length + 4, h = rows.length + 4;
  ctx.save();
  ctx.translate(Math.round(x), Math.round(y));
  ctx.scale(k, k);
  const L = -Math.round(w / 2) * u, T = -h * u;
  ctx.fillStyle = color;
  ctx.fillRect(L + u, T, (w - 2) * u, h * u);
  ctx.fillRect(L, T + u, w * u, (h - 2) * u);
  ctx.fillStyle = '#FFFFFF';
  rows.forEach((row, r) => [...row].forEach((ch, c) => { if (ch === '#') ctx.fillRect(L + (c + 2) * u, T + (r + 2) * u, u, u); }));
  ctx.restore();
}
// Its state's sign over its head, popping in (k: its size, 0..1), drawn in front of everyone.
function ketProp(me, state) {
  const prop = { kind: 'ket', owner: me, k: 0, drawFront(now) {
    const top = me.bbox ? me.bbox.t : me.y - 14 * me.s;
    drawKet(env.ctx, state, me.x, top - 2 * me.s, Math.max(1, Math.round(me.s * 0.5)), prop.k, stateColor(me, state, now));
  } };
  props.add(prop);
  return prop;
}

// Snapping into one: it's measured where it is, one color with its sign over it while hold() lasts
// (a moment, by default), and melts back into shimmering. `state`: which (0 or 1; at random by
// default). A hold() that comes back false cuts it short at once (false then).
export async function snapInto(g, { state = chance(0.5) ? 0 : 1, hold = () => wait(700, g) } = {}) {
  const me = g.me, s = me.s, ket = ketProp(me, state);
  try {
    settleAs(me, state);
    measured(me, me.x, me.y - 6 * s);
    me.pose.eyes = 'wide';
    squish(me, 2);
    await animate(220, g, t => { ket.k = popIn(t); });
    await wobble(g, 2);
    if (await hold() === false) return false;
    me.pose.eyes = 'center';
    await animate(200, g, t => { ket.k = 1 - t; });
    return true;
  } finally {
    props.delete(ket);
    settleAs(me, null);
  }
}

// ---------- two of it ----------
const AGAIN = 2.5 * 60000;       // a friend looks at most once in this long (ms), at normal activity
const FAINT = 0.5;               // how see-through both are while there are two
const NEAR = 20;                 // a pointer resting this close to one of them (its pixels) observes it
const OFFSETS = [30, 24, 19, 16];   // how far apart the two are, as far as there's room (its pixels)

// Where its second one can be: on what it stands on, beside it, where that shows and nobody stands.
function twinSpot(me) {
  const base = baseOf(me.anchor), q = base.geom(), s = me.s;
  if (!q || q.at) return null;
  const lo = q.x1 + 9 * s, hi = (base === FLOOR ? castleLeft() : q.x2) - 9 * s, first = chance(0.5) ? 1 : -1;
  for (const off of OFFSETS) for (const dir of [first, -first]) {
    const x = me.x + dir * off * s;
    if (x < lo || x > hi || !visibleOn(base, x, q.y, s)) continue;
    if (cast.some(o => o !== me && o.alpha > 0.5 && Math.abs(o.y - q.y) < 3 * s && Math.abs(o.x - x) < 14 * s)) continue;
    return { ledge: base, dx: x - q.x1, rest: 'stand' };
  }
  return null;
}

// The pointer resting near one of them: which (0: it, 1: the other at x), or -1.
function pointerOn(me, x) {
  const p = pointerAt(), b = me.bbox;
  if (!p || !b || !calm()) return -1;
  const dist = cx => Math.hypot(Math.max(b.l + cx - me.x - p.x, 0, p.x - (b.r + cx - me.x)), Math.max(b.t - p.y, 0, p.y - b.b));
  const d0 = dist(me.x), d1 = dist(x), close = NEAR * me.s;
  if (Math.min(d0, d1) > close || Math.min(d0, d1) < clearOf(me)) return -1;
  return d0 <= d1 ? 0 : 1;
}

// It's in two places a while, until it's observed (by the pointer, or by the friend, whose run token
// comes second) or makes up its own mind; then it's where it was observed, as one.
export async function twoOfIt(gQ, gF = null) {
  const me = gQ.me, p = me.pose, F = gF?.me;
  standHere(me);
  if (!me.anchor) return;
  const spot = twinSpot(me);
  if (!spot || !may(gQ, 'big')) {
    if (may(gQ, 'medium', F ? [F] : [])) await snapInto(gQ);
    else if (!F) await quiet(gQ);
    return;
  }
  const base = baseOf(spot), at = () => (base.geom()?.x1 ?? 0) + spot.dx, s = me.s;
  const twin = { alpha: 0, eyes: 'center', blink: false };
  let copies = null;
  try {
    turn(me, 0);
    p.pace = 2.5;                                            // its shimmer quickens
    squish(me, 1);
    await wait(160, gQ);
    // Faint here, and there's another one there, in its other colors.
    copies = copiesProp(me, () => [{ x: at(), y: me.y, alpha: twin.alpha, pose: { swap: OTHER, eyes: twin.eyes, blink: twin.blink } }]);
    await animate(650, gQ, t => {
      me.alpha = lerp(1, FAINT, t); twin.alpha = FAINT * t;
      squish(me, t < 0.5 ? 0 : -1);
      if (chance(0.3)) fx.emit({ kind: 'square', x: at() + rand(-6, 6) * s, y: me.y - rand(2, 12) * s, vx: 0, vy: -3 * s, life: 300, size: 0.45, color: '#FFFFFF', shrink: true, fade: 0.9 });
    });
    squish(me, 0);
    // Both there, looking about each in its own time, until someone looks (or it makes up its mind).
    const t0 = clockNow(), end = t0 + rand(3000, 4800), looks = ['left', 'right', 'up', 'center'];
    const toward = Math.sign(at() - me.x);
    let seen = -1, stare = null;
    if (F) {                                                  // the friend: which one it will stare at, and when
      stare = { which: chance(0.5) ? 0 : 1, at: t0 + rand(900, 1500) };
    }
    while (seen < 0) {
      await tick(gQ);
      const now = clockNow(), k = now - t0;
      p.eyes = k < 900 ? (toward > 0 ? 'right' : 'left') : looks[Math.floor(hash(Math.floor(k / 700), 3, 9) * 4)];
      twin.eyes = k < 900 ? (toward > 0 ? 'left' : 'right') : looks[Math.floor(hash(Math.floor(k / 640), 7, 2) * 4)];
      twin.blink = (k + 400) % 2600 < 140;
      p.blink = k % 3100 < 140;
      seen = pointerOn(me, at());
      if (seen < 0 && stare && now >= stare.at) {
        // The friend turns to it and stares, and that's it: it's there.
        const x = stare.which ? at() : me.x;
        F.pose.eyes = x < F.x ? 'left' : 'right';
        pulse(F, 'stretch');
        say(gF, '!', 700).catch(() => {});
        await wait(380, gQ);
        seen = stare.which;
      }
      if (seen < 0 && now >= end) seen = chance(0.5) ? 0 : 1;
    }
    // Snap: one of it, where it was seen; the other is gone in a twinkle.
    const gone = seen ? me.x : at();
    p.blink = false;
    if (seen) arrive(me, spot);                              // it's the other one that stays
    me.alpha = 1; twin.alpha = 0;
    props.delete(copies); copies = null;
    for (let i = 0; i < 8; i++) {
      fx.emit({ kind: 'square', x: gone + rand(-6, 6) * s, y: me.y - rand(1, 13) * s, vx: rand(-4, 4) * s, vy: -rand(2, 7) * s,
        life: rand(260, 420), size: rand(0.4, 0.7), color: i % 2 ? '#FFFFFF' : stateColor(me, i % 4 > 1 ? 1 : 0), shrink: true, fade: 0.9 });
    }
    p.pace = 1;
    await snapInto(gQ);
    if (F) F.pose.eyes = 'center';
  } finally {
    if (copies) props.delete(copies);
    me.alpha = 1; p.pace = 1; p.blink = false;
    p.eyes = 'center';
    squish(me, 0);
  }
}

// Its shimmer washes from one color to another and rests there with its eyes shut.
async function quiet(g) {
  const me = g.me, tint = me.tint, eyes = me.pose.eyes;
  if (!me.anchor) return;
  const wash = (k, strength = 1) => {
    const look = me.evil ? evilLook(me.design, me.look) : me.look, now = clockNow(), colors = new Map();
    for (const ramp of [FILL, SHADE]) {
      const row = [...ramp].map(c => look.color('@' + c, 0, 0, now));
      const color = blendHex(row[0], row[4], k);
      for (const c of row) colors.set(c, blendHex(c, color, strength));
    }
    me.tint = c => {
      const color = colors.get(c) ?? c;
      return tint ? tint(color) : color;
    };
  };
  try {
    await animate(1250, g, t => wash(0, easeInOut(t)));
    await wait(650, g);
    await animate(1450, g, t => wash(0.55 * easeInOut(t)));
    await animate(1600, g, t => wash(lerp(0.55, 1, easeInOut(t))));
    me.pose.eyes = 'closed';
    await wait(1550, g);
    await animate(1250, g, t => wash(1, 1 - easeInOut(t)));
  } finally {
    me.tint = tint;
    me.pose.eyes = eyes;
  }
}

export default {
  label: 'In two places',
  size: ['small', 'medium'],
  async idle(g) {
    if (!may(g, 'medium')) return quiet(g);
    const me = g.me;
    standHere(me);
    if (!me.anchor) return;
    // A friend comes into it only now and then (less often, or never, as the screen's pace for
    // getting together says); asked to (a Show me), whenever one is about.
    const due = !me.idle || clockNow() - (me.observedAt ?? -Infinity) > AGAIN * gatherings().wait;
    const friend = due && chance(me.idle ? 0.5 : 1) ? cast.filter(o => free(me, o) && Math.abs(o.y - me.y) < 60 * me.s)
      .sort((a, b) => Math.abs(a.x - me.x) - Math.abs(b.x - me.x))[0] : null;
    if (friend && hooks.playWith?.(me, [friend], ([gQ, gF]) => twoOfIt(gQ, gF))) { me.observedAt = clockNow(); return; }   // together from here
    await twoOfIt(g);
  },
};
