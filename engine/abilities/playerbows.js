// Quick bows (the player skins): it says hello by bending its knees and straightening up again,
// fast, a few times. To you: a well-known knock-knock whose last two knocks it waits for in vain
// (and then does itself), or faster and faster until it's dizzy, or one grand slow bow with
// something quick tacked on.
//
// Now and then to a friend on the same surface. They meet, it bows, the friend bows back, once more and
// faster, and so it goes until both are a blur. Then one of them has gone too far: it stands there,
// little cushions going round its head, sways, sways further, arms going like mills, and tips over,
// right against the other, who holds it up.
//
// bob(), bobs() and meet() are for the other moves of the player skins too (the likeness, the swap).
// The friend can be anyone: whoever has no knees to bend gets squashed a little instead.

import { clockNow } from '../clock.js';
import { may, animate, wait, isCurrent, clamp, lerp, rand, chance, pick, easeInOut, easeOut } from '../core.js';
import { cast, setShape, pulse, fits } from '../companion.js';
import { travelTo, baseOf } from '../travel.js';
import { FLOOR, castleLeft, visibleOn } from '../world.js';
import { hooks, standHere } from '../acts.js';
import { gatherings } from '../activity.js';
import { props } from '../stage.js';
import * as fx from '../particles.js';
import { free, sameSurface } from './company.js';
import { stoppable } from '../pointer.js';
import { armOf, differ } from '../arms.js';
import { drawBlock, kindOf } from './playerblocks.js';

const AGAIN = 3 * 60000;         // on its own, one of them with a friend at most once in this long (ms), at normal activity
const NEAR = 64;                 // how far away the friend can be (its pixels)
const DUST = ['#E9E2D8', '#D8CFC2'];
let metAt = -Infinity;

// ---------- one bow ----------
// How low it is: 0 upright, 1 knees bent and pressed a little flat. Its drawing stays whole.
export function dip(me, k) {
  const side = me.view === 'side', up = side ? me.shapes.side : me.shapes.normal, knees = clamp(up.leg - 1, 0, 2);
  const low = side ? me.shapes.sideSquash : me.shapes.squash;
  me.shape = k > 0.6 ? { ...low, bh: low.bh - (knees ? 0 : 1), leg: up.leg - knees } : { ...up, leg: up.leg - Math.round(k * knees) };
  me.target = { ...me.shape, view: me.view, face: me.face };
}
// Down and up again in ms. deep: how far its arms go out, and how far it leans, side-on or towards
// someone (to: 1 right, -1 left).
export async function bob(g, ms = 190, { deep = 1, dust = false, to = 0 } = {}) {
  const me = g.me, p = me.pose, side = me.view === 'side';
  let puffed = !dust;
  await animate(ms, g, t => {
    const k = t < 0.3 ? easeOut(t / 0.3) : t < 0.62 ? 1 : 1 - easeInOut((t - 0.62) / 0.38);
    dip(me, k);
    if (side) { me.rot = me.face * 0.17 * deep * k; p.armR = -0.6 * deep * k; } else { me.rot = to * 0.12 * deep * k; p.armL = p.armR = 0.1 + 0.5 * deep * k; }
    if (!puffed && k === 1) { puffed = true; for (const d of [-1, 1]) fx.emit({ kind: 'square', x: me.x + d * 5 * me.s, y: me.y, vx: d * rand(5, 10) * me.s, vy: -rand(1, 3) * me.s, life: 220, size: 0.6, color: pick(DUST), shrink: true, fade: 0.8 }); }
  });
  upright(me);
}
function upright(me) {
  dip(me, 0);
  me.rot = 0;
  Object.assign(me.pose, { armL: 'side', armR: 'side' });
}
// A few of them: how long each takes, a wait written as a number below 0.
export async function bobs(g, list, opts) {
  for (const ms of list) if (ms < 0) await wait(-ms, g); else await bob(g, ms, opts);
}

// ---------- dizzy ----------
// Little cushions of its own colors going round its head, behind it and in front of it.
function roundItsHead(me) {
  const t0 = clockNow(), kind = kindOf(me), ring = { kind: 'dizzycushions', owner: me, much: 0 };
  const some = front => {
    if (me.alpha <= 0 || ring.much <= 0) return;
    const s = me.s, high = (me.shape.bh + me.shape.leg + 1.5) * s, x = me.x + Math.sin(me.rot) * high, y = me.y - me.jump - Math.cos(me.rot) * high;
    for (let k = 0; k < 3; k++) {
      const a = (clockNow() - t0) / 230 + k * Math.PI * 2 / 3, near = Math.sin(a);
      if ((near >= 0) === front) drawBlock(me, x + Math.cos(a) * 7.5 * s, y + near * 2 * s, { size: 0.34 * ring.much * (1 + 0.14 * near), rot: a, n: k, kind });
    }
  };
  ring.draw = () => some(false);
  ring.drawFront = () => some(true);
  props.add(ring);
  return ring;
}
// It sways on its feet, further and further to either side, for ms. turns: how often it goes over.
async function sway(g, ms, turns, { most = 0.2, ring = null } = {}) {
  const me = g.me, p = me.pose;
  await animate(ms, g, t => {
    const a = Math.sin(t * Math.PI * turns), much = most * Math.min(1, 0.35 + t);
    me.rot = a * much;
    p.armL = 0.5 + 0.7 * Math.max(0, a) * (much / 0.2); p.armR = 0.5 + 0.7 * Math.max(0, -a) * (much / 0.2);
    p.legs = Math.abs(a) > 0.6 ? 'spread' : 'stand';
    if (ring) ring.much = Math.min(1, t * 5);
  });
}
// It shakes it off.
async function shakeOff(g, ring) {
  const me = g.me, r0 = me.rot, much = ring?.much ?? 0;
  await animate(330, g, t => { me.rot = r0 * (1 - t) + 0.09 * Math.sin(t * Math.PI * 5) * (1 - t); if (ring) ring.much = much * Math.max(0, 1 - t * 1.6); });
  if (ring) props.delete(ring);
  Object.assign(me, { rot: 0 });
  Object.assign(me.pose, { eyes: 'center', armL: 'side', armR: 'side', legs: 'stand' });
}

// ---------- to you ----------
const SHAPES = {
  // Knock, knock-knock, knock, knock ... and it waits for the last two.
  async knock(g) {
    const me = g.me, p = me.pose, q = rand(0.92, 1.1);
    await bobs(g, [210, -40, 115, 115, 210, -40, 210].map(ms => ms * q));
    await wait(330, g);
    pulse(me, 'stretch');                                    // Well?
    p.eyes = pick(['left', 'right']); await wait(230, g);
    p.eyes = 'center'; await wait(rand(330, 520), g);
    if (chance(0.35)) { Object.assign(p, { armL: 1.1, armR: 1.1 }); await wait(360, g); Object.assign(p, { armL: 'side', armR: 'side' }); await wait(120, g); }   // Nothing?
    await bobs(g, [150, -40, 170].map(ms => ms * q));
  },
  // Faster and faster, and then too fast.
  async faster(g) {
    const me = g.me, p = me.pose, n = 8 + Math.floor(Math.random() * 4);
    for (let k = 0; k < n; k++) await bob(g, lerp(260, 84, (k / (n - 1)) ** 0.7), { deep: lerp(1, 0.6, k / n), dust: k > 2 });
    const ring = roundItsHead(me);
    try {
      p.eyes = 'closed';
      await wait(160, g);
      await sway(g, rand(1000, 1300), pick([3, -3, 4]), { ring });
      await shakeOff(g, ring);
      await wait(170, g);
      if (chance(0.6)) await bob(g, 330, { deep: 0.6 });      // One more, to be on the safe side.
    } finally { props.delete(ring); }
  },
  // Grand and slow, an arm across, the other out; then a quick one, as if it couldn't help it.
  async grand(g) {
    const me = g.me, p = me.pose, right = chance(0.5), across = right ? 'armR' : 'armL', out = right ? 'armL' : 'armR';
    await animate(330, g, t => { p[out] = 1.9 * easeOut(t); });
    await animate(520, g, t => { const k = easeInOut(t); dip(me, k); me.rot = (right ? -1 : 1) * 0.13 * k; p[out] = lerp(1.9, 1.15, k); p[across] = 'crossed'; p.eyes = k > 0.5 ? 'closed' : 'center'; });
    await wait(rand(360, 620), g);
    await animate(380, g, t => { const k = 1 - easeInOut(t); dip(me, k); me.rot = (right ? -1 : 1) * 0.13 * k; p[out] = 1.15 * k; p.eyes = k > 0.5 ? 'closed' : 'center'; });
    upright(me);
    await wait(rand(180, 300), g);
    await bobs(g, pick([[110, 110], [120], [110, -90, 110, 110]]));
  },
};
export async function bowToYou(g, how = pick(['knock', 'faster', 'grand'])) {
  const me = g.me, p = me.pose;
  if (me.anchor?.rest !== 'stand') standHere(me);
  setShape(me, 'normal', 'front');
  p.eyes = 'center';
  await wait(200, g);
  try {
    if (may(g, 'medium')) await SHAPES[how](g);
    else await bobs(g, [620, -320, 480], { deep: 0.8 });
    await wait(250, g);
  } finally { tidy(g); }
}
// As it was, if nobody else has taken it up meanwhile.
function tidy(g) {
  const me = g.me;
  if (!isCurrent(g)) return;
  Object.assign(me, { rot: 0, jump: 0 });
  Object.assign(me.pose, { eyes: 'center', armL: 'side', armR: 'side', legs: 'stand', stride: 0 });
  setShape(me, 'normal', 'front');
}

// ---------- to a friend ----------
// Half of what it takes up, its pixels, with the arm on the side the other one stands on (to: 1 right, -1 left).
const half = (o, to) => {
  const { arms } = o.design.body, arm = differ(arms) ? armOf(arms, to > 0 ? 'R' : 'L') : arms;
  return o.shapes.normal.bw / 2 + ((!arm?.missing && arm?.width) || 1.5);
};
// The two walk towards each other until they stand `gap` of their pixels apart. Returns the side the second one is
// on (1 right, -1 left), or 0 if there's no room for that or one of them didn't get there.
export async function meet(gA, gB, gap, calm = false) {
  const A = gA.me, B = gB.me;
  standHere(A); standHere(B);
  if (!sameSurface(A, B)) return 0;
  const base = baseOf(A.anchor), q = base.geom(), s = Math.max(A.s, B.s), side = Math.sign(B.x - A.x) || 1, apart = Math.abs(B.x - A.x);
  if (!q || q.at || base.kind === 'text' || !fits(A, base) || !fits(B, base)) return 0;
  if (apart < (gap - 2) * s || apart > (gap + 5) * s) {
    const lo = q.x1 + 7 * s, hi = (base === FLOOR ? Math.min(q.x2, castleLeft()) : q.x2) - 7 * s, d = gap * s;
    if (hi - lo < d) return 0;
    const mid = clamp((A.x + B.x) / 2, lo + d / 2, hi - d / 2), goals = [mid - side * d / 2, mid + side * d / 2];
    if (!goals.every(x => visibleOn(base, x, q.y, s))) return 0;
    A.pose.eyes = side > 0 ? 'right' : 'left'; B.pose.eyes = side > 0 ? 'left' : 'right';
    await wait(140, gA);
    A.hurry = B.hurry = !calm;
    try { await Promise.all([gA, gB].map((g, i) => travelTo({ ledge: base, dx: goals[i] - q.x1, rest: 'stand' }, g, 'walk'))); }
    finally { A.hurry = B.hurry = false; }
  }
  return sameSurface(A, B) && Math.abs(Math.abs(B.x - A.x) - gap * s) < 8 * s ? side : 0;
}
// A run token for g's part of something two do together: it ends as soon as either is called away.
export const withFriend = (g, other) => stoppable(g, () => !isCurrent(other));

export async function contest([ga, gb]) {
  const gA = withFriend(ga, gb), gB = withFriend(gb, ga), A = ga.me, B = gb.me;
  const calm = !may(ga, 'medium');
  const to = Math.sign(B.x - A.x) || 1, side = await meet(gA, gB, half(A, to) + half(B, -to) + 4.5, calm);
  if (!side) return;
  let ring = null;
  try {
    const toB = { to: side }, toA = { to: -side };
    for (const [o, to] of [[A, side], [B, -side]]) { setShape(o, 'normal', 'front'); o.pose.eyes = to > 0 ? 'right' : 'left'; }
    await wait(260, gA);
    if (calm) {
      for (const ms of [600, 500]) {
        await bob(gA, ms, toB);
        await wait(210, gA);
        await bob(gB, ms, toA);
        await wait(340, gB);
      }
      await wait(480, gA);
      return;
    }
    // Hello. Hello! And again, one more each time, and quicker.
    await bobs(gA, [230, 210], toB);
    pulse(B, 'stretch'); fx.star(B.x, (B.bbox?.t ?? B.y - 17 * B.s) - 3 * B.s, 320);
    await wait(210, gB);
    await bobs(gB, [190, 180, 170], toA);
    await wait(130, gA);
    await bobs(gA, [150, 140, 140, 130], { ...toB, dust: true });
    await wait(60, gB);
    await bobs(gB, [125, 120, 115, 110, 110], { ...toA, dust: true });
    // Both at once, until it's a blur, and a moment longer.
    const both = async (g, late, to) => { await wait(late, g); for (let k = 0; k < 14; k++) await bob(g, lerp(125, 72, k / 13), { ...to, deep: 0.8, dust: k % 2 === 0 }); };
    await Promise.all([both(gA, 0, toB), both(gB, 45, toA)]);
    // Out of breath, they look at each other. Then one of them isn't well.
    const won = chance(0.5), g1 = won ? gA : gB, g2 = won ? gB : gA, W = g1.me, L = g2.me, to = Math.sign(W.x - L.x) || 1;
    await wait(380, gA);
    ring = roundItsHead(L);
    L.pose.eyes = 'closed'; W.pose.eyes = to > 0 ? 'left' : 'right';
    await Promise.all([
      sway(g2, 1500, 5, { most: 0.24, ring }),
      (async () => { await wait(260, g1); Object.assign(W.pose, { armL: 'up', armR: 'up' }); await animate(280, g1, t => { W.jump = 14 * W.s * t * (1 - t); }); W.jump = 0; Object.assign(W.pose, { armL: 'side', armR: 'side' }); await wait(300, g1); W.pose.eyes = to > 0 ? 'left' : 'right'; pulse(W, 'stretch'); })(),
    ]);
    // Over it goes: arms like mills, hanging there for a moment, and then it tips, against the other's shoulder.
    const rest = leaning(L, W), p = L.pose, r0 = L.rot;
    await animate(900, g2, t => {
      L.rot = lerp(r0, -to * 0.3, easeOut(Math.min(1, t * 1.6))) + 0.035 * Math.sin(t * 38);
      p.armL = 1.7 + Math.sin(t * 34); p.armR = 1.7 + Math.cos(t * 34); p.legs = Math.floor(t * 12) % 2 ? 'walkA' : 'walkB';
    });
    const r1 = L.rot;
    Object.assign(p, { armL: 'side', armR: 'side', legs: 'stand' });
    await animate(230, g2, t => { L.rot = lerp(r1, to * rest, t * t); if (t > 0.4) W.pose[to > 0 ? 'armL' : 'armR'] = 1.1; });
    pulse(W, 'squash');
    await animate(260, g2, t => { L.rot = to * (rest - 0.08 * Math.sin(t * Math.PI)); W.rot = to * 0.05 * Math.sin(t * Math.PI); ring.much = 1 - 0.4 * t; });
    // There it stays for a while.
    fx.heart(W.x, (W.bbox?.t ?? W.y - 17 * W.s) - 2 * W.s, W.s);
    await animate(1150, g2, t => { ring.much = 0.6 * (1 - t); W.pose.eyes = t < 0.55 ? (to > 0 ? 'left' : 'right') : 'center'; });
    props.delete(ring);
    await animate(300, g2, t => { L.rot = to * rest * (1 - easeInOut(t)); W.pose.armL = W.pose.armR = 'side'; });
    L.rot = 0; p.eyes = 'center';
    await wait(260, gA);
    // And one, quite slowly, both together.
    await Promise.all([bob(gA, 420, { deep: 0.6 }), bob(gB, 420, { deep: 0.6 })]);
    await wait(200, gA);
  } finally {
    if (ring) props.delete(ring);
    for (const g of [ga, gb]) tidy(g);
  }
}
// How far L has to lean until it rests on W's side: with its upper corner, or, against someone small, with
// its own side on their upper corner.
function leaning(L, W) {
  const tall = o => (o.shapes.normal.bh + o.shapes.normal.leg) * o.s / L.s, wide = L.shapes.normal.bw / 2;
  const room = (Math.abs(W.x - L.x) - W.shapes.normal.bw * W.s / 2) / L.s;
  for (let a = 0.02; a < 0.7; a += 0.01) {
    const up = (room - wide * Math.cos(a)) / Math.sin(a);     // (how far up its side the two meet)
    if (up <= tall(L) && up * Math.cos(a) - wide * Math.sin(a) <= tall(W)) return a;
  }
  return 0.7;
}

export default {
  label: 'Says hello',
  size: 'small',
  smallReach: { local: true, up: 19, left: 11, right: 11 },
  async idle(g) {
    const me = g.me, due = !me.idle || clockNow() - metAt > AGAIN * gatherings().wait;
    if (!me.anchor) return;
    const friend = due && !g.together && chance(me.idle ? 0.5 : 1)
      && cast.filter(o => free(me, o) && sameSurface(me, o) && Math.abs(o.x - me.x) < NEAR * me.s).sort((a, b) => Math.abs(a.x - me.x) - Math.abs(b.x - me.x))[0];
    if (friend && hooks.playWith?.(me, [friend], contest)) { metAt = clockNow(); return; }   // together from here
    await bowToYou(g);
  },
};
