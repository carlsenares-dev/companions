// Counting his gold: his pot pops up beside him and coins hop out of it one by one onto a little
// stack on the ground, a number popping up for each while he nods along. Then a grin, the coins hop
// back in and the pot goes in a twinkle. He never takes it out with anyone close by.
//
// And nobody may see it: when another companion comes near (now and then a friend standing about
// wanders over, curious), he slams the lid on, hops up onto the pot and sits on it, whistling
// innocently and peeking at the visitor out of the corner of his eye until it's gone. Then he hops
// down, lifts the lid a crack to peek at his gold (still there, glowing), and grins.
//
// The visit needs the host's hooks.playWith (runtime/index.js), and only what every companion has
// (walking, looking about, a hop). counting() is the whole of it with every run token (his first,
// then the friend's, if one comes), for the gallery.

import { clockNow } from '../clock.js';
import { env, wait, animate, lerp, clamp, rand, pick, chance, readable } from '../core.js';
import { cast, setShape, pulse, pointOf } from '../companion.js';
import { travelTo, baseOf } from '../travel.js';
import { hooks, standHere, lookAround } from '../acts.js';
import { gatherings } from '../activity.js';
import { props } from '../stage.js';
import { blit } from '../pixels.js';
import { drawText } from '../pixelfont.js';
import { NOTES } from '../props.js';
import * as fx from '../particles.js';
import { potProp, popIn, popOut, glitter, GOLD, HEAP, LIDDED } from './potofgold.js';
import { coinPx } from './goldcoin.js';
import { free } from './company.js';
import { turnTo } from './jump.js';

const AGAIN = 4 * 60000;         // a friend comes nosing about at most once in this long (ms), at normal activity
const POT = 19, STACK = 9;       // how far from him the pot and the stack of coins stand (its pixels)
const NOTE = ['#2E9E4A', '#D9A21E'];

// Another companion close enough to see his gold (by him or by the pot), or null.
function nosy(me, pot) {
  const s = me.s;
  return cast.find(o => o !== me && o.alpha > 0.5 && !o.sleeping && !o.atHome && !o.held && Math.abs(o.y - me.y) < 16 * s
    && Math.min(Math.abs(o.x - me.x), pot ? Math.abs(o.x - pot.x) : Infinity) < (o.shape.bw / 2 + 16) * s) || null;
}

// The stack of coins on `ledge` at x, n high, and the numbers popping up over it as they're counted.
// (King Midas counts his coins onto one too: coinbite.js.)
export function stackProp(owner, ledge, x, s) {
  const q = ledge.geom();
  const st = { kind: 'coinStack', owner, ledge, dx: x - q.x1, x, y: q.y, s, n: 0, counted: [], alpha: 1 };
  st.draw = now => {
    const px = [];
    for (let i = 0; i < st.n; i++) px.push([-1, -1 - i, GOLD.j], [0, -1 - i, i % 2 ? GOLD.J : GOLD.Y], [1, -1 - i, GOLD.J]);
    blit(px, st.x - s / 2, st.y, s, now, null);
  };
  st.drawFront = now => {
    const ctx = env.ctx, r = readable(s), k = Math.max(1, Math.round(r * 0.5)), a = ctx.globalAlpha;
    for (const c of st.counted) {
      const age = (now - c.at) / 1000;
      if (age > 0.9) continue;
      ctx.globalAlpha = a * (age > 0.6 ? (0.9 - age) / 0.3 : 1);
      drawText(ctx, String(c.n), st.x - k * 1.5, st.y - st.n * s - 4 * r - age * 6 * s, k, age < 0.12 ? '#FFFFFF' : GOLD.j);
    }
    ctx.globalAlpha = a;
  };
  props.add(st);
  return st;
}

// A coin hopping from a to b (screen points, b read live), spinning.
export async function hopCoin(g, a, b, ms, h = 6) {
  const s = g.me.s, coin = { kind: 'coin', owner: g.me, x: a.x, y: a.y, spin: 0, alpha: 1, drawFront(now) { blit(coinPx(coin.spin), coin.x - s / 2, coin.y - s / 2, s, now, null); } };
  props.add(coin);
  try {
    await animate(ms, g, t => { const e = b(); coin.x = lerp(a.x, e.x, t); coin.y = lerp(a.y, e.y, t) - 4 * h * s * t * (1 - t); coin.spin = t * 8; });
  } finally { props.delete(coin); }
}

// The pot and the stack beside him, where there's room for them on his surface; null if there's none.
function setUp(me) {
  const s = me.s, base = me.anchor && baseOf(me.anchor), q = base?.geom();
  if (!q) return null;
  const room = d => (d > 0 ? q.x2 - me.x : me.x - q.x1) > (POT + 9) * s;
  const first = chance(0.5) ? 1 : -1, dir = room(first) ? first : room(-first) ? -first : 0;
  if (!dir) return null;
  const pot = potProp(me, { ledge: base, x: me.x + dir * POT * s, s });
  return { pot, stack: stackProp(me, base, me.x + dir * STACK * s, s), dir, base };
}

// Coins hop out onto the stack, one by one, counted.
async function count(g, { pot, stack, dir }, n, watch) {
  const me = g.me, s = me.s, p = me.pose;
  p.eyes = 'down';
  for (let i = 0; i < n; i++) {
    if (watch()) return false;
    await hopCoin(g, { x: pot.x - dir * 3 * s, y: pot.y - HEAP * s }, () => ({ x: stack.x, y: stack.y - (stack.n + 1) * s }), 300);
    stack.n++;
    stack.counted.push({ n: stack.n, at: clockNow() });
    if (chance(0.3)) fx.star(stack.x + rand(-2, 2) * s, stack.y - (stack.n + 1) * s, 320);
    me.rotAround = 'feet';
    await animate(160, g, t => { me.rot = dir * 0.05 * Math.sin(Math.PI * t); });   // a nod for each
    me.rot = 0;
    await wait(rand(120, 220), g);
  }
  return true;
}

// Back in they hop, quick, and the pot goes in a twinkle.
async function putAway(g, { pot, stack, dir }) {
  const s = g.me.s;
  while (stack.n > 0) {
    const from = { x: stack.x, y: stack.y - stack.n * s };
    stack.n--;
    await hopCoin(g, from, () => ({ x: pot.x - dir * 2 * s, y: pot.y - HEAP * s }), 150, 3);
  }
  glitter(pot, 5);
  await wait(250, g);
  popOut(pot);
  props.delete(stack);
}

// Someone's coming: the lid goes on, he sits on the pot whistling, and peeks at whoever it is
// (watch(): the visitor, or null once it's gone) until it's gone; then he checks on his gold.
async function hide(g, { pot, stack, dir, base }, watch) {
  const me = g.me, s = me.s, p = me.pose, home = { ...me.anchor };
  // Startled, he sweeps the coins back in and slams the lid on.
  turnTo(me, 0);
  p.eyes = 'wide';
  pulse(me, 'stretch');
  await wait(220, g);
  stack.n = 0;
  stack.counted.length = 0;
  fx.burst(stack.x, stack.y - 2 * s, s, [GOLD.Y, GOLD.J], 5, 6, 30, 260);
  await animate(200, g, t => { pot.lid = t * t; });
  fx.star(pot.x, pot.y - (LIDDED + 1) * s, 380);
  pulse(me, 'squash');
  // Up he hops onto it, and sits there whistling, as if nothing were the matter.
  pot.front = false;
  const lid = { id: `potlid:${me.design.id}`, kind: 'pot', ownerId: base.ownerId ?? null, weight: 0,
    geom: () => (props.has(pot) ? { x1: pot.x, x2: pot.x, y: pot.y - LIDDED * pot.s } : null) };
  await travelTo({ ledge: lid, dx: 0, rest: 'sit' }, g, 'hop');
  p.variant = 'whistle';
  const t0 = clockNow();
  let note = 0, glance = clockNow() + 900;
  for (let who = watch(); who && clockNow() - t0 < 12000; who = watch()) {
    await wait(100, g);
    const now = clockNow();
    if (now > note) {
      note = now + rand(420, 640);
      const m = pointOf(me, [7, 8]);
      fx.emit({ kind: 'sprite', art: pick(NOTES).map(([c, r]) => [c, r, pick(NOTE)]), x: m.x + 2 * s, y: m.y - 3 * s, vx: rand(2, 5) * s, vy: -rand(4, 7) * s,
        life: 900, scale: Math.max(1, Math.round(s * 0.55)) });
    }
    if (now > glance) { glance = now + rand(700, 1300); p.eyes = p.eyes === 'up' ? (who.x < me.x ? 'left' : 'right') : 'up'; }
  }
  // Gone. A last look after it, and down he hops.
  p.variant = null;
  p.eyes = dir > 0 ? 'right' : 'left';
  await wait(400, g);
  await travelTo(home, g, 'hop');
  pot.front = true;
  // A peek under the lid: it's all still there.
  turnTo(me, dir);
  p.eyes = 'down';
  await animate(260, g, t => { pot.lid = 1 - 0.4 * t; });
  for (let k = 0; k < 3; k++) { glitter(pot, 3); await wait(160, g); }
  fx.star(pot.x - dir * 4 * s, pot.y - (LIDDED - 1) * s, 420);
  await animate(160, g, t => { pot.lid = 0.6 + 0.4 * t; });
  turnTo(me, 0);
  p.variant = 'cheer';
  p.eyes = 'closed';
  await wait(600, g);
  p.variant = null;
  p.eyes = 'center';
  await wait(200, g);
  popOut(pot);
  props.delete(stack);
}

// Where friend `o` stands to see what he's up to: beside him or beside the pot, on its side of him
// (null when his surface is gone).
export function spotToSee(o, me, { pot, dir, base }) {
  const s = me.s, q = base.geom();
  if (!q) return null;
  const side = Math.sign(o.x - me.x) || -dir, gap = (o.shape.bw / 2 + 4) * s;
  const x = clamp(side === dir ? pot.x + dir * (8 * s + gap) : me.x + side * (7 * s + gap), q.x1 + gap, q.x2 - gap);
  return { ledge: base, dx: x - q.x1, rest: 'stand' };
}

// A friend wanders over to see what he's up to, has a look about, and wanders back.
async function visit(gF, me, set) {
  const o = gF.me, home = { ...o.anchor }, spot = spotToSee(o, me, set);
  if (!spot) return;
  await travelTo(spot, gF);
  o.pose.eyes = o.x < me.x ? 'right' : 'left';
  await wait(900, gF);
  await lookAround(gF);
  await animate(260, gF, t => { o.jump = 4 * 2 * o.s * t * (1 - t); });      // huh?
  o.jump = 0;
  await wait(400, gF);
  await travelTo(home, gF);
}

// The whole of it, with every run token: his first, then the friend's if one comes. A friend with
// a visit of its own (King Midas's: goldvisit.js) brings it as `visitor`, (gF, me, set) like visit.
export async function counting([g, gF], visitor = visit) {
  const me = g.me, p = me.pose;
  standHere(me);
  if (nosy(me)) return;                                   // not with anyone close by
  const set = setUp(me);
  if (!set) return;
  const { pot, stack, dir } = set;
  try {
    turnTo(me, dir);
    popIn(pot);
    await wait(500, g);
    // He counts them all, unless someone wanders by. A friend coming over sets off after the first
    // two, and he goes on counting until it's close.
    let coming = null;
    const watch = () => (coming && !coming.back ? gF.me : null) || nosy(me, pot);
    if (await count(g, set, gF ? 2 : 5 + Math.floor(rand(0, 3)), watch) && gF) {
      coming = { back: false };
      visitor(gF, me, set).catch(() => {}).finally(() => { coming.back = true; });
      await count(g, set, 6, () => coming.back || nosy(me, pot));
    }
    if (watch()) await hide(g, set, watch);
    else {
      p.variant = 'cheer';
      await wait(500, g);
      p.variant = null;
      await putAway(g, set);
    }
  } finally {
    props.delete(pot); props.delete(stack);
    p.variant = null;
  }
  setShape(me, 'normal', 'front');
}

export default {
  label: 'Counts gold',
  size: 'medium',
  async idle(g) {
    const me = g.me;
    if (!me.anchor || me.anchor.rest === 'lean') return;
    // Now and then (less often, or never, as the screen's pace for getting together says) a friend
    // standing about on his surface comes nosing about; asked to (the preview's test button), whenever one can.
    const base = baseOf(me.anchor), due = !me.idle || clockNow() - (me.nosedAt ?? -Infinity) > AGAIN * gatherings().wait;
    const friend = due && chance(me.idle ? 0.4 : 1) ? cast.filter(o => free(me, o) && o.anchor && baseOf(o.anchor) === base && Math.abs(o.x - me.x) < 140 * me.s)
      .sort((a, b) => Math.abs(a.x - me.x) - Math.abs(b.x - me.x))[0] : null;
    if (friend && !nosy(me) && hooks.playWith?.(me, [friend], counting)) { me.nosedAt = clockNow(); return; }   // together from here
    await counting([g]);
  },
};
