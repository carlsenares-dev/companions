// Two that fight never stand inside each other: how far apart they are as they are drawn at this moment (wings, tails, a
// raised arm, turned or not), and what keeps them apart in every frame, after everything that moves them and before they
// are drawn (duel.js: the runtime asks for it). In ordinary life apart.js looks after that, much more slowly: it asks one
// of two that rest over each other to go.
//
// Whatever moves one of them (a walk, an attack that runs up to the other, a way of its own) goes on as it wants to. Only
// where that would put it into the other it is held back at the other's side, or lifted over its head when it's up in the
// air. One that comes out on the far side goes over the other's head, in an arc, and so does one on its way to somewhere behind
// the other that gets no further. An attack that has hold of the other is the one exception.
import { env, clamp, lerp } from './core.js';
import { rigOf, hoverBob, spotPoint, spanOf } from './companion.js';
import { canSee } from './clickable.js';

const AIR = 1;                 // so much stays between them (pixels at screen size)
const PAST = 9;                // suddenly this far from where it was held back, on the other's far side: it went through
const OVER = 220;              // ... and goes over the other's head instead, in so many ms
const HELD = 300, STEP = 2;    // held back so long (ms) on its way past the other, and wanting no further than a step into it: over it, too
const SLIDE = 1.6;             // coming down on the other's head it slides off it, so far a frame
const RESTS = 3;               // ... unless it means to be up there: no lower than this

// How far it reaches to the left and right in every row of the screen, and up and down in every column (rows and columns
// as wide as a pixel at screen size), as it is drawn now.
export function outline(me, now) {
  const rows = new Map(), cols = new Map(), S = env.S, s = me.s, seen = canSee(me.look, now);
  let rig;
  try { rig = rigOf(me, now); } catch { return { rows, cols }; }       // (it can't be drawn: said where it's drawn, not by whoever measures how far off it is)
  const sunk = me.sink > 0 ? me.sink * (me.shape.bh + me.shape.leg) * s : 0, turned = Math.abs(me.rot) >= 0.001;
  const X = Math.round(me.x), Y = Math.round(me.y - me.jump + me.bob + hoverBob(me, now) + sunk);
  const pivot = me.rotAround === 'top' ? Y + rig.top * s : me.rotAround === 'center' ? Y + (rig.level?.[1] ?? (rig.top + rig.bottom + 1) / 2) * s : Y;
  const cos = Math.cos(me.rot), sin = Math.sin(me.rot);
  const wider = (map, k, a, b) => { const q = map.get(k); if (!q) map.set(k, [a, b]); else { if (a < q[0]) q[0] = a; if (b > q[1]) q[1] = b; } };
  for (const px of rig.px) {
    if (!seen(px)) continue;
    let l = X + px[0] * s, t = Y + px[1] * s;
    if (turned) {
      const dx = l + s / 2 - X, dy = t + s / 2 - pivot;
      l = X + dx * cos - dy * sin - s / 2; t = pivot + dx * sin + dy * cos - s / 2;
    }
    if (sunk && t >= me.y) continue;                                 // (dug in: that much of it is under the ground)
    const r = l + s, b = t + s;
    for (let k = Math.floor(t / S); k * S < b - 0.01; k++) wider(rows, k, l, r);
    for (let k = Math.floor(l / S); k * S < r - 0.01; k++) wider(cols, k, t, b);
  }
  return { rows, cols };
}
// How much air there is between P and Q to its right (below 0: so far one would have to go), Infinity when one is above the
// other. airBelow: the same between P and Q under it.
const least = (a, b, d) => { let min = Infinity; for (const [k, p] of a) { const q = b.get(k); if (q) min = Math.min(min, d(p, q)); } return min; };
export const airBeside = (P, Q) => least(P.rows, Q.rows, (p, q) => q[0] - p[1]);
export const airBelow = (P, Q) => least(P.cols, Q.cols, (p, q) => q[0] - p[1]);

// Keeps A and B apart. weigh(me): the heavier of two that both stand there gives way less. room(me, way): how far it can go
// in that direction (-1 left, 1 right) on what it stands on. free(): whether they're left alone now (one in the other's hold).
export function keeper(A, B, { weigh = () => 1, room = () => Infinity, free = () => false } = {}) {
  // Of each: where it was left (x, jump), where whatever moves it had put it (wx, wjump), how far it has slid off (off).
  const at = new Map([A, B].map(me => [me, { x: null, jump: null, off: 0, held: false, since: null, over: null }]));
  let side = 0;                                                      // where B is: right (1) or left (-1) of A
  const inAir = me => me.jump > env.S || (me.moving && !me.anchor && !me.along);
  // Where whatever moves it wants it: what was done to it in the frame before counts only when something has moved it since.
  function wish(me) {
    const q = at.get(me);
    if (me.x === q.x) me.x = q.wx;
    if (me.jump === q.jump) me.jump = q.wjump;
    Object.assign(q, { wx: me.x, wjump: me.jump });
  }
  // To the side, for good: what it stands on carries it from there.
  function shift(me, dx) {
    me.x += dx;
    if (me.anchor?.dx === undefined || me.moving) return;
    // (With what it has slid off so far, as far as there is something to stand on. The rest it goes back again.)
    const q = at.get(me), x = me.x, way = Math.sign(q.off);
    me.x = x - q.off;
    const stays = way && way * Math.min(Math.abs(q.off), room(me, way));
    me.x = x; q.off -= stays;
    me.anchor = { ...me.anchor, dx: me.anchor.dx + dx + stays }; q.wx = x - q.off;
  }
  function forget() { side = 0; for (const q of at.values()) Object.assign(q, { x: null, jump: null, off: 0, held: false, since: null, over: null }); }
  // Where a way past the other goes on, beyond its far side, or null: it isn't on one.
  function beyond(me, o) {
    const to = me.moving && !me.anchor && me.dest && spotPoint(me, me.dest), way = Math.sign(o.x - me.x), wide = q => Math.max(...spanOf(q).map(Math.abs)) * q.s;
    return to && (to.x - o.x) * way > 0 ? o.x + way * (wide(me) + wide(o) + 2 * AIR * env.S) : null;
  }
  function keep(now) {
    if (free() || A.alpha < 0.4 || B.alpha < 0.4) { forget(); return; }
    const S = env.S, from = [A, B].map(me => at.get(me).x);
    wish(A); wish(B);
    for (const [me, o] of [[A, B], [B, A]]) {
      const q = at.get(me);
      // Out on the far side of the other all at once: over its head, then.
      if (q.held && !q.over && Math.abs(me.x - q.x) > PAST * S && (me.x - o.x) * (q.x - o.x) < 0) q.over = { from: q.x, t: now };
      // (A run that goes on from wherever it is, step by step, never comes out there by itself: it would push for ever.)
      q.since = q.held ? q.since ?? now : null;
      if (q.held && !q.over && now - q.since > HELD && Math.abs(me.x - q.x) < STEP * S) { const to = beyond(me, o); if (to !== null) q.over = { from: q.x, to, t: now }; }
      if (q.over) {
        const k = clamp((now - q.over.t) / OVER, 0, 1);
        if (k === 1) { if (q.over.to !== undefined) me.x = q.over.to; q.over = null; } else {
          me.x = lerp(q.over.from, q.over.to ?? me.x, k * k * (3 - 2 * k));
          me.jump = Math.max(me.jump, (o.shape.bh + o.shape.leg + 3) * o.s * Math.min(1, 1.6 * Math.sin(Math.PI * k)));
        }
      }
      // What it slid off the other's head, it goes back again once it's clear of it.
      if (q.off) { q.off = Math.sign(q.off) * Math.max(0, Math.abs(q.off) - 0.3 * S); me.x += q.off; }
    }
    const P = outline(A, now), Q = outline(B, now), right = airBeside(P, Q), left = airBeside(Q, P), need = AIR * S;
    for (const q of at.values()) q.held = false;
    if (Math.max(right, left) >= need) side = right === Infinity ? Math.sign(B.x - A.x) || 1 : right >= need ? 1 : -1;
    else {
      side ||= right >= left ? 1 : -1;
      const push = need - (side > 0 ? right : left), high = A.y - A.jump < B.y - B.jump ? A : B, h = at.get(high);
      const up = inAir(high) ? need - airBelow(...(high === A ? [P, Q] : [Q, P])) : Infinity;
      if (up < push || (h.over && up < Infinity)) {
        high.jump += Math.max(0, up);
        if (up > RESTS * S && !h.over) { const way = high === A ? -side : side; h.off += way * Math.min(push, SLIDE * S); }
      } else {
        // The one that came here goes back. Two that did, or neither, share it by their weight.
        const came = [A, B].map((me, i) => Math.max(0, from[i] === null ? 0 : (me.x - from[i]) * (i ? -side : side)));
        const sum = came[0] + came[1], a = sum > 0.5 ? came[0] / sum : weigh(B) / (weigh(A) + weigh(B));
        let dA = push * a, dB = push - dA;
        const roomA = room(A, -side), roomB = room(B, side);
        if (dA > roomA) { dB += dA - roomA; dA = roomA; } else if (dB > roomB) { dA += dB - roomB; dB = roomB; }
        // (No room for either: rather a bit over each other than one of them off the edge.)
        dA = Math.min(dA, Math.max(0, roomA)); dB = Math.min(dB, Math.max(0, roomB));
        shift(A, -side * dA); shift(B, side * dB);
        at.get(A).held = dA > 0; at.get(B).held = dB > 0;
      }
    }
    for (const me of [A, B]) Object.assign(at.get(me), { x: me.x, jump: me.jump });
  }
  return keep;
}
