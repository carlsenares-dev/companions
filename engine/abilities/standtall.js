// Standing up tall to look dangerous, what a red panda does when something startles it: up on its hind
// legs, both arms in the air, as big as it can be. Nobody has ever been afraid of it.
//
// It takes little to startle Maple: a maple leaf coming down beside her, her own tail, or a friend who is
// simply there. "Fear me!" The leaf lies there, the tail is hers, and the friend waves back or finds it
// adorable (Tun the water bear only blinks). Only Domino the panda falls over, as it does several times a day anyway, and she is quite sure
// that was her.
//
// Its design's looks "tall" (up on its hind legs) and "rawr" (the same, its mouth open). upTall(), hold()
// and downAgain() are for its other moves too (bellyflop.js). The friend's part needs the host's
// hooks.playWith (runtime/index.js); meetFriend() is the meeting, with both run tokens (its own first),
// for the gallery.

import { another } from './another.js';
import { laterIn } from './recipient.js';
import { clockNow } from '../clock.js';
import { may, during, env, wait, animate, chance, rand, pick, lerp, clamp, easeOut, easeInOut } from '../core.js';
import { cast, setShape, pulse } from '../companion.js';
import { travelTo } from '../travel.js';
import { hooks, standHere, happyHop } from '../acts.js';
import { gatherings } from '../activity.js';
import { ability } from '../abilities.js';
import { props } from '../stage.js';
import { sprite, blit } from '../pixels.js';
import { BANG } from '../props.js';
import { say, saying } from '../speech.js';
import * as fx from '../particles.js';
import { drawTurned } from './weapons.js';
import { free, sameSurface, beside } from './company.js';
import { roomierSide } from './endsof.js';

const AGAIN = 3 * 60000;         // a friend is threatened at most once in this long (ms), at normal activity
const NEAR = 160;                // how far off a friend can startle it (its pixels)
const UP = 2.62;                 // how far its arms go up (radians out from hanging down)
const FAN = [saying('Rrr!'), saying('Fear me!'), saying('Grrr!')];
const LOVED = [saying('Aww!'), saying('Hi!')];

// ---------- up on its hind legs ----------
// Its arms as they reach up, claws and all, longer than they look when it's down on all fours: drawn from
// the shoulder up, in its own colors.
const ARM = ['c.c', 'kPk', 'KKK', 'KKK', 'KKK', 'KKK', 'KKK']
  .flatMap((row, r, all) => [...row].flatMap((ch, c) => (ch === '.' ? [] : [[c - 1, r - all.length + 1, '@' + ch]])));

function armsProp(me) {
  const arms = { kind: 'armsUp', owner: me, l: 1.2, r: 1.2, drawFront(now) {
    if (me.alpha <= 0) return;
    const s = me.s, half = me.shape.bw / 2, up = me.shape.leg + me.shape.bh - Math.round(11 * me.shape.bh / me.design.body.variants.tall.art.length);
    const cos = Math.cos(me.rot), sin = Math.sin(me.rot);
    for (const [side, a] of [[-1, arms.l], [1, arms.r]]) {
      const x = side * (half - 2) * s, y = -up * s;                       // the shoulder, turned with it around its feet
      drawTurned(ARM, me.x + x * cos - y * sin, me.y - me.jump + me.bob + x * sin + y * cos, s, side * (Math.PI - a) + me.rot, me.look, now);
    }
  } };
  props.add(arms);
  return arms;
}

// Up it goes: a jump of fright, then tall, arms thrown up, mouth open. Returns its arms (a prop) for
// hold() and downAgain().
export async function upTall(g, { fright = true } = {}) {
  const me = g.me, p = me.pose, s = me.s;
  p.eyes = 'wide';
  setShape(me, 'normal', 'front');
  if (fright) {
    fx.emit({ kind: 'sprite', art: BANG, x: me.x, y: (me.bbox ? me.bbox.t : me.y - 15 * s) - 3 * s, vy: -3 * s, life: 650, scale: Math.max(1, Math.round(s * 0.8)) });
    pulse(me, 'stretch');
    await animate(240, g, t => { me.jump = 4 * 3 * s * t * (1 - t); });
    me.jump = 0;
  }
  const look = me.design.body.variants.tall.art;
  me.rotAround = 'feet';
  Object.assign(p, { variant: 'tall', armL: 'none', armR: 'none' });
  me.target = { bw: look[0].length, bh: look.length, leg: me.shapes.normal.leg, view: 'front', face: me.face };
  const arms = armsProp(me);
  await animate(300, g, t => { arms.l = arms.r = lerp(1.2, UP, easeOut(t)); });
  p.variant = 'rawr';
  return arms;
}

// Holding it, swaying on two legs that were made for four, its arms waving.
export async function hold(g, arms, ms, wobble = 0.05) {
  const me = g.me, p = me.pose, t0 = clockNow();
  await animate(ms, g, t => {
    const k = (clockNow() - t0) / 1000;
    me.rot = wobble * Math.sin(k * 5.2) * Math.min(1, t * 5) * Math.min(1, (1 - t) * 5);
    arms.l = UP + 0.16 * Math.sin(k * 11); arms.r = UP + 0.16 * Math.sin(k * 11 + 1.3);
    p.legs = Math.abs(me.rot) > wobble * 0.6 ? (me.rot > 0 ? 'walkA' : 'walkB') : 'stand';
  });
  me.rot = 0; p.legs = 'stand';
}

// Down again, arm by arm: slowly when it dawns on it that nobody was afraid.
export async function downAgain(g, arms, ms = 700) {
  const me = g.me, p = me.pose;
  p.variant = 'tall';
  p.eyes = 'center';
  await animate(ms, g, t => { arms.l = lerp(UP, 0.35, easeInOut(clamp(t * 1.5, 0, 1))); arms.r = lerp(UP, 0.35, easeInOut(clamp(t * 1.5 - 0.5, 0, 1))); });
  onAllFours(me, arms);
  await wait(200, g);
}

// Back on all fours at once (also when it was interrupted).
export function onAllFours(me, arms) {
  if (arms) props.delete(arms);
  Object.assign(me.pose, { variant: null, armL: 'side', armR: 'side', legs: 'stand', eyes: 'center', tail: 0 });
  Object.assign(me, { rot: 0, rotAround: 'feet', jump: 0 });
  setShape(me, 'normal', 'front');
}

// ---------- what startles it ----------
const LEAF = sprite(`
...R...
.R.R.R.
RRRRRRR
.ROROR.
..RRR..
...s...
...s...
`, { R: '#E0532F', O: '#F59A3C', s: '#9A3A22' }, -3, -6);

// A maple leaf fluttering down to `to()` (a point read as it's drawn) over ms, and lying there until it's told to go.
function leafProp(me, to, ms, near = false) {
  if (near) {
    const leaf = { kind: 'mapleLeaf', owner: me, alpha: 0, drawFront(now) {
      const at = to();
      blit(LEAF, at.x, at.y, me.s, now, null);
    } };
    props.add(leaf);
    return leaf;
  }
  const t0 = clockNow(), from = rand(-10, 10), s = Math.max(1, Math.round(me.s * 0.6));
  const leaf = { kind: 'mapleLeaf', owner: me, alpha: 1, turn: 0.4, drawFront(now) {
    const t = Math.min(1, (now - t0) / ms), at = to(), swing = Math.sin(t * Math.PI * 5) * (1 - t * 0.6);
    env.ctx.save();
    env.ctx.translate(Math.round(at.x + (from * (1 - t) + swing * 6) * me.s), Math.round(at.y - (1 - t) * 34 * me.s));
    env.ctx.rotate(swing * 0.8 * (1 - t) + leaf.turn * t);
    blit(LEAF, -s / 2, 0, s, now, null);
    env.ctx.restore();
  } };
  props.add(leaf);
  return leaf;
}

async function aLeaf(g) {
  const me = g.me, p = me.pose, s = me.s, dir = chance(0.5) ? 1 : -1, x = me.x + dir * 13 * s, y = me.y;
  const leaf = leafProp(me, () => ({ x, y }), 1500);
  p.eyes = 'up';
  await wait(700, g);
  p.eyes = dir > 0 ? 'right' : 'left';
  await wait(850, g);
  let arms = null;
  try {
    arms = await upTall(g);
    p.eyes = dir > 0 ? 'right' : 'left';
    say(g, pick(FAN), 1300).catch(() => {});
    await hold(g, arms, 1700);
    // The leaf lies there. And another one comes down, right onto its head.
    const head = () => { const b = me.bbox || { t: me.y - 16 * s }; return { x: me.x + s, y: b.t + 3 * s }; };
    const second = leafProp(me, head, 1300);
    second.turn = 0.12;
    await hold(g, arms, 1300, 0.03);
    p.eyes = 'up';
    await wait(700, g);
    await downAgain(g, arms);
    arms = null;
    // It gives up, and keeps the leaf on a while.
    p.eyes = dir > 0 ? 'right' : 'left';
    await wait(500, g);
    p.eyes = 'closed';
    if (me.bbox) fx.heart(me.x, me.bbox.t - 2 * s, s);
    await animate(500, g, t => { leaf.alpha = second.alpha = 1 - t; });
  } finally { onAllFours(me, arms); }
}

async function itsTail(g) {
  const me = g.me, p = me.pose, dir = chance(0.5) ? 1 : -1;
  let arms = null;
  try {
    // Turned to the side, its tail comes up behind it, further and further, until it shows.
    setShape(me, 'side', 'side', dir);
    await wait(700, g);
    p.eyes = 'up';
    await animate(900, g, t => { p.tail = 1.55 * easeInOut(t); });
    await animate(500, g, t => { p.tail = 1.55 + 0.14 * Math.sin(t * Math.PI * 4); });
    p.tail = 0;
    arms = await upTall(g);
    say(g, pick(FAN), 1200).catch(() => {});
    await hold(g, arms, 1700);
    // A look over its shoulder: striped. Fluffy. Hers.
    p.eyes = 'right';
    p.variant = 'tall';
    await wait(800, g);
    await downAgain(g, arms, 900);
    arms = null;
    p.eyes = 'closed';
    await wait(700, g);
  } finally { onAllFours(me, arms); }
}

// ---------- a friend ----------
export async function meetFriend(g, gF) {
  const me = g.me, F = gF.me, p = me.pose, q = F.pose;
  if (!sameSurface(me, F)) return;
  const side = Math.sign(F.x - me.x) || 1, away = Math.abs(F.x - me.x) / me.s;
  // It comes a bit closer first, if it's far off, to say hello.
  if (away > 48) await travelTo(beside(me, side), gF);
  let arms = null;
  try {
    p.eyes = side > 0 ? 'right' : 'left';
    q.eyes = side > 0 ? 'left' : 'right';
    await wait(350, g);
    arms = await upTall(g);
    p.eyes = side > 0 ? 'right' : 'left';
    say(g, 'Fear me!', 1200).catch(() => {});
    const topples = F.design.id === 'panda' && ability('topple')?.idle;
    if (topples) {
      // Domino sways, tips over and lies there. It does that. But she doesn't know that.
      const falls = during(gF, 'topple', () => topples(gF));
      falls?.catch(() => {});                                    // awaited below; cut short, it just stops
      await hold(g, arms, 2600);
      Object.assign(p, { variant: 'tall', eyes: 'wide' });
      await wait(900, g);
      await downAgain(g, arms, 500);
      arms = null;
      say(g, 'It worked!', 1500).catch(() => {});
      for (let k = 0; k < 3; k++) laterIn(g, () => fx.star(me.x + rand(-7, 7) * me.s, me.y - rand(12, 19) * me.s, 480), k * 200);
      await happyHop(g, 3);
      await falls;
    } else {
      const holding = hold(g, arms, 2500);
      holding.catch(() => {});                                   // awaited below
      await wait(900, gF);
      if (F.design.id === 'tardigrade') {
        // Tun has been out in space. It blinks, once, slowly.
        q.eyes = 'closed'; await wait(420, gF); q.eyes = side > 0 ? 'left' : 'right';
        await wait(700, gF);
        say(gF, 'Hi!', 1300).catch(() => {});
      } else {
        // Nobody is afraid: it waves back, arms up just the same.
        say(gF, pick(LOVED), 1300).catch(() => {});
        if (F.bbox) fx.heart(F.x, F.bbox.t - 2 * F.s, F.s);
        for (let k = 0; k < 3; k++) { Object.assign(q, { armL: 'up', armR: 'up' }); await wait(210, gF); Object.assign(q, { armL: 'side', armR: 'side' }); await wait(170, gF); }
      }
      await holding;
      p.eyes = side > 0 ? 'right' : 'left';
      await wait(500, g);
      await downAgain(g, arms);
      arms = null;
      p.eyes = side > 0 ? 'right' : 'left';
      await wait(400, g);
      if (me.bbox) fx.heart(me.x, me.bbox.t - 2 * me.s, me.s);
      await Promise.all([happyHop(g, 1), happyHop(gF, 1)]);
    }
  } finally { onAllFours(me, arms); q.eyes = 'center'; }
}

// One leaf settles by her toes. She stretches up, paws high, and slowly comes down again.
async function quiet(g) {
  const me = g.me, p = me.pose, dir = roomierSide(me);
  let high = 13, across = 0, arms = null;
  const leaf = leafProp(me, () => ({ x: me.x + dir * (8 + across) * me.s, y: me.y - (1 + high) * me.s }), 0, true);
  const reach = k => {
    me.target.bh = me.shapes.normal.bh + Math.round(3 * k);
    arms.l = arms.r = lerp(1.2, UP, k);
  };
  try {
    p.eyes = 'up';
    await animate(2900, g, t => {
      leaf.alpha = Math.min(1, t * 3);
      high = Math.round(13 * (1 - easeInOut(t)));
      across = Math.round(2 * Math.sin(Math.PI * t));
      if (t > 0.3) p.eyes = dir > 0 ? 'right' : 'left';
    });
    Object.assign(p, { variant: 'tall', armL: 'none', armR: 'none', eyes: 'center' });
    arms = armsProp(me);
    arms.alpha = 0;
    await animate(850, g, t => { arms.alpha = t; arms.l = arms.r = 1 + 0.2 * t; });
    await animate(2000, g, t => reach(easeInOut(t)));
    await wait(1500, g);
    p.eyes = 'down';
    await wait(1500, g);
    await animate(2000, g, t => reach(1 - easeInOut(t)));
    await animate(850, g, t => { arms.alpha = 1 - t; arms.l = arms.r = 1.2 - 0.2 * t; });
    onAllFours(me, arms);
    arms = null;
    await animate(900, g, t => { leaf.alpha = 1 - t; });
  } finally {
    props.delete(leaf);
    onAllFours(me, arms);
    me.shape = { ...me.shapes.normal };
  }
}

export default {
  label: 'Stands tall',
  size: ['small', 'medium'],
  partners: ['panda'],
  async idle(g) {
    const me = g.me, due = !me.idle || clockNow() - (me.scaredAt ?? -Infinity) > AGAIN * gatherings().wait;
    standHere(me);
    if (!me.anchor) return;
    const dist = o => Math.abs(o.x - me.x) - (o.design.id === 'panda' ? 1e4 : 0);          // Domino before anyone
    const friend = due && cast.filter(o => free(me, o) && sameSurface(me, o) && Math.abs(o.x - me.x) < NEAR * me.s).sort((a, b) => dist(a) - dist(b))[0];
    if (friend && may(g, 'medium', [friend]) && hooks.playWith?.(me, [friend], ([gG, gF]) => meetFriend(gG, gF))) { me.scaredAt = clockNow(); return; }   // together from here
    setShape(me, 'normal', 'front');
    await wait(200, g);
    if (another(me, 'standtall', { leaf: 0.55, tail: 0.45 }, what => what === 'tail' || may(g, 'big')) === 'leaf') await aLeaf(g);
    else if (may(g, 'medium')) await itsTail(g);
    else return quiet(g);
    await wait(200, g);
  },
};
