// Clawd's part in two gods' big attacks (godsclash.js). His answer to the other one's: behind him his little ones climb onto each other and are one large
// Clawd (the giant of his ultracode, a small one of it). It opens its eyes, strikes right through what comes at him, and leaps after its fist, on to whoever
// sent it. And what becomes of his own when another one's goes through it: they are thrown everywhere, land on their bottoms, and see stars.
// Not an ability itself.

import { clockNow } from '../clock.js';
import { env, clamp, lerp, rand, animate, easeOut, easeInOut, hash } from '../core.js';
import { setShape, landsOn } from '../companion.js';
import { surfaceBelow } from '../world.js';
import { props } from '../stage.js';
import * as fx from '../particles.js';
import { crewSheet, giantOf, GIANT, DRESSED, PLAIN } from './ultraparts.js';
import { flies, before } from './godsclash.js';
import { slam } from './warleap.js';

// ---------- thrown everywhere ----------
const LIE = 2300;                                  // ms until the last of them is gone again
const SEAT = 14;                                   // so much room one has where it sits down (its squares)
// Little ones (each { x, y, u, row }: its feet, a square of it, what it has on), thrown apart: over and over, down, a bounce, and there they sit, each in a
// place of its own from x1 to x2. Those there is no room for fly out of the screen. put: their pictures (crewSheet). A few see stars.
export function tumbles(me, ones, put, x1, x2) {
  const t0 = clockNow(), { H, W } = env, g = 2.6 * H, u0 = ones[0]?.u ?? 1, left = clamp(x1, 6 * u0, W - 6 * u0), wide = clamp(x2, left, W - 6 * u0) - left;
  const seats = Math.min(ones.length, Math.max(1, Math.floor(wide / (SEAT * u0)))), order = ones.map((_, i) => i).sort((a, b) => hash(a, 4, 33) - hash(b, 4, 33));
  const all = ones.map(({ x, y, u, row }, i) => {
    const seat = order[i], sits = seat < seats, to = sits ? left + (seat + 0.5 + rand(-0.3, 0.3)) * wide / seats : seat % 2 ? W + 20 * u : -20 * u, vy = rand(0.3, 0.8) * H;
    const ground = sits ? surfaceBelow(to, y, undefined, undefined, l => landsOn(me, l)).g.y : H + 20 * u, lands = (vy + Math.sqrt(vy * vy + 2 * g * Math.max(0, ground - y))) / g;
    return { x, y, u, row, vx: (to - x) / lands, vy, ground, lands, goes: sits ? rand(0.72, 0.98) * LIE / 1000 : lands, turns: rand(7, 12), stars: i % 4 === 2 };
  });
  const prop = { kind: 'tumbled', owner: me, alpha: 1, draw(now) {
    const t = (now - t0) / 1000, { ctx } = env, smooth = ctx.imageSmoothingEnabled;
    if (t * 1000 >= LIE) { props.delete(prop); return; }
    ctx.imageSmoothingEnabled = false;
    for (const k of all) {
      const on = t - k.lands, x = k.x + k.vx * Math.min(t, k.lands);
      if (t >= k.goes) continue;
      if (on < 0) { put(Math.floor(t * k.turns) % 2 ? 'laugh' : 'fly', k.row, x, k.y - k.vy * t + g * t * t / 2, k.u); continue; }
      put('sat', k.row, x, k.ground + k.u - Math.max(0, 0.03 * H * Math.sin(Math.PI * Math.min(1, on / 0.24))), k.u);
      if (k.stars && on > 0.24) for (const a of [0, 2.1, 4.2]) {
        ctx.fillStyle = '#FFD84A';
        ctx.fillRect(Math.round(x + Math.cos(on * 6 + a) * 5 * k.u - k.u / 2), Math.round(k.ground - 7 * k.u + Math.sin(on * 6 + a) * 1.5 * k.u), k.u, k.u);
      }
    }
    ctx.imageSmoothingEnabled = smooth;
  } };
  return prop;
}

// ---------- the large one ----------
const LEAN = 0.35, LEAP = 0.65;                    // how far it leans into its blow, and in its leap (radians)
const OUT = GIANT.w / 2 - 0.35, UP = GIANT.h + GIANT.leg - GIANT.shoulder;      // where its shoulders are, from the middle of its feet (in its squares)
// It is a prop: x, y the middle of its feet, `lean` how far it leans toward `dir`, `fist` the point on the screen its arm on that side reaches for.
function largeOne(me, sheet, G, dir) {
  const giant = giantOf(me, sheet, G, clockNow()), reach = giant.long - giant.thick / 2;
  const it = { kind: 'giant', owner: me, alpha: 1, giant, reach, x: me.x, y: me.y, lean: 0, fist: null, head: null, arms: 0, leaps: false,
    // Its shoulder on the side it goes to (1), or on the other one (-1), from its feet.
    shoulder(side = 1, lean = it.lean) { const c = Math.cos(lean), n = Math.sin(lean), x = side * OUT * G, y = -UP * G; return { x: dir * (x * c - y * n), y: x * n + y * c }; },
    // Its fist at (x, y), its arm turned `turn` (radians, 0: level, down from there): it is where it has to be for that, but never lower than `low`.
    strikesAt(x, y, turn, low) {
      const at = it.shoulder(), long = 0.97 * reach;
      const under = Math.max(0, GIANT.w / 2 * Math.sin(it.lean) - GIANT.leg * Math.cos(it.lean)) * G;       // (how far the edge of its body is below its feet)
      it.y = Math.min(low - under, y - long * Math.sin(turn) - at.y);
      const down = clamp(y - it.y - at.y, -long, long);
      it.x = x - dir * Math.sqrt(long * long - down * down) - at.x;
      it.fist = { x, y };
    },
    arm(side, vx, vy, k) {
      const at = it.shoulder(side), own = side * dir;
      giant.arm(it.x + at.x, it.y + at.y, own, -Math.PI / 2 - Math.atan2(vy, own * vx), k, 0);
    },
    reaches() {
      if (!it.arms || !it.fist) return;
      const at = it.shoulder(), x = it.fist.x - it.x - at.x, y = it.fist.y - it.y - at.y;
      it.arm(1, x, y, it.arms * Math.min(1, (Math.hypot(x, y) + giant.thick / 2) / giant.long));
    },
    draw() {
      const { ctx } = env, smooth = ctx.imageSmoothingEnabled;
      ctx.imageSmoothingEnabled = it.lean !== 0;
      if (it.arms > 0) it.arm(-1, -dir, 0.35 - it.lean, it.arms);
      ctx.save(); ctx.translate(Math.round(it.x), Math.round(it.y)); ctx.rotate(dir * it.lean); giant.draw(0, 0, !it.leaps); ctx.restore();
      if (!it.leaps) it.reaches();
      ctx.imageSmoothingEnabled = smooth;
    },
    // (Its fist goes through the other one's attack: before everything.)
    drawFront() { if (it.leaps) it.reaches(); } };
  props.add(it);
  return it;
}

export async function strikesThrough(g, from, foe, hit) {
  const me = g.me, s = me.s, p = me.pose, { S } = env, dir = Math.sign(foe.x - me.x) || 1, claw = dir > 0 ? 'armL' : 'armR', other = dir > 0 ? 'armR' : 'armL', sheet = crewSheet(me, clockNow());
  // As large as there is room for it: behind him, and between the two.
  const room = dir > 0 ? me.x : env.W - me.x, G = clamp(Math.min(Math.abs(foe.x - me.x) / 14, room / 8), 3.4 * S, 6 * S);
  let large = null;
  setShape(me, 'normal', 'front');
  try {
    large = largeOne(me, sheet, G, dir);
    // It stands behind him, so far away that its blow is there where the other one's attack will be held.
    const { giant, reach } = large, aim = before(me, foe), stands = () => { const { x } = large; large.lean = LEAN; large.strikesAt(aim.x, aim.y, 0.8, me.y); const to = large.x; large.x = x; return to; };
    const ready = (k, shake = 0) => {
      large.x = stands() + shake; large.y = me.y; large.lean = -0.1 * k;
      giant.grow(Math.min(1, k * 1.25)); giant.look(clamp((k - 0.75) / 0.25, 0, 1));
      large.arms = clamp((k - 0.6) / 0.3, 0, 1);
      const at = large.shoulder();
      large.fist = { x: large.x + at.x - dir * 0.35 * reach, y: large.y + at.y - 0.93 * reach };
      p.eyes = 'wide'; p[claw] = 'up'; p[other] = 'side';
    };
    await animate(420, g, t => ready(easeOut(t)));
    await from.comes(g, () => ready(1, Math.sin(clockNow() / 21) * 0.3 * S));
    p[claw] = 'reach'; large.leaps = true;
    const feet = { x: large.x, y: large.y }, low = Math.max(me.y, foe.y), first = { ...large.fist };
    let turn = null;
    await flies(g, first, from, foe, ({ x, y, way, t }) => {
      large.head = large.fist = { x, y };
      if (t <= 1) { Object.assign(large, feet, { lean: lerp(-0.1, LEAN, t) }); return; }
      // It goes after its fist.
      large.lean = lerp(LEAN, LEAP, easeInOut(Math.min(1, (t - 1) * 2)));
      const at = large.shoulder(), goes = Math.atan2(way[1], dir * way[0]);
      turn ??= Math.atan2(y - large.y - at.y, dir * (x - large.x - at.x));
      large.strikesAt(x, y, lerp(turn, clamp(goes, -0.5, 0.9), easeInOut(Math.min(1, (t - 1) * 2.4))), low);
      if (Math.random() < 0.6) fx.emit({ kind: 'square', x: large.x - dir * rand(0, 3) * G, y: large.y - rand(0.5, 4) * G, vx: -way[0] * rand(4, 14) * s, vy: -rand(0, 8) * s, life: rand(220, 380), size: rand(0.6, 1), color: '#E9DED0', shrink: true, fade: 1 });
    }, (at, way) => {
      hit(at, way);
      slam(me, foe.x, foe.y, 1);
      // It falls apart into little ones, who fly on over whoever is struck.
      const u = Math.max(1, Math.round(0.75 * s)), of = giant.pieces.filter(q => !q.empty), ones = of.filter((_, i) => hash(i, 1, 31) < 26 / of.length)
        .map((q, i) => ({ x: large.x + q.x, y: Math.min(low, large.y + q.y), u, row: hash(i, 3, 31) < 0.5 ? PLAIN : i % DRESSED }));
      from.leaves(tumbles(me, ones, sheet, large.x - 0.35 * env.H, large.x + 0.35 * env.H + dir * 6 * G));
      props.delete(large);
    });
    await animate(420, g, () => { p.armL = p.armR = 'up'; });
  } finally {
    props.delete(large);
    Object.assign(p, { armL: 'side', armR: 'side', eyes: 'center' });
  }
}
