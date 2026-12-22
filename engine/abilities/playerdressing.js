// How the player skins put on a set made of pieces (playerworn.js), one piece after the other, and how
// it comes off again: for their armor (playerarmor.js) and what they find in the kitchen
// (playerkitchen.js). Each piece says its way in the set's data ("way"). Not an ability itself.
//
// What it has on so far is me.over: { key, on: Map of the pieces → true, or 'L' or 'R' }; without `on`
// it wears all of it. Cut short at any moment, what it has on by then falls off it (dropAll). `life` is
// what the set does while it's worn (playerarmorlives.js); here only its as(), ways and off() count, and
// room(me, w), when it has a say in where there's room beside it.

import { clockNow } from '../clock.js';
import { Cancelled, wait, animate, lerp, clamp, rand, pick, easeOut, easeInOut } from '../core.js';
import { setShape, pulse } from '../companion.js';
import { props } from '../stage.js';
import * as fx from '../particles.js';
import { roomBeside } from './roombeside.js';
import { pieceOf, placeOf, drawPiece, comesOff, shaken } from './playerworn.js';

const FROM = 30;                 // a piece shows up this far above where it goes (its pixels)
const DUST = ['#E9E2D8', '#D8CFC2'], SPARKS = ['#FFF6CF', '#FFE07A', '#FFFFFF'];
const REST = { armL: 'side', armR: 'side', legs: 'stand', eyes: 'center', stride: 0, armsFront: false };

export const dust = (x, y, s, n = 4) => { for (let k = 0; k < n; k++) fx.emit({ kind: 'square', x: x + rand(-4, 4) * s, y, vx: (k % 2 ? 1 : -1) * rand(5, 13) * s, vy: -rand(1, 4) * s, life: 260, size: 0.7, color: pick(DUST), shrink: true, fade: 0.8 }); };
export const clack = (x, y, s, n = 5) => fx.burst(x, y, s, SPARKS, n, 13, 0, 260);

// ---------- a piece in the air ----------
const seen = (life, me) => life?.as?.(me, clockNow()) || {};
function loose({ me, set, piece, life }, side = 0) {
  const q = { kind: 'armorpiece', owner: me, x: me.x, y: me.y, rot: 0, alpha: 0, size: 1,
    drawFront() { if (q.alpha > 0) drawPiece(me, set, piece, q.x, q.y, { rot: q.rot, alpha: q.alpha, size: q.size, side, ...seen(life, me) }); } };
  props.add(q);
  return q;
}
// Where it goes, wherever its wearer is just now.
const homeOf = ({ me, piece, life }, side = 0) => { const at = placeOf(piece, side, seen(life, me).show); return () => ({ x: me.x + at.x * me.s, y: me.y - me.jump + me.bob + at.y * me.s }); };
// Down from above onto a point, faster and faster.
const falls = (g, q, to, ms = 340, { from = FROM, spin = 0 } = {}) => animate(ms, g, t => {
  const p = to();
  q.x = p.x; q.y = p.y - from * g.me.s * (1 - t * t); q.alpha = Math.min(1, t * 3.5); q.rot = spin * (1 - t);
});

// What it has on. Someone chose other clothes for it in the meantime (settings.js): then the move ends here.
export function worn(me) { if (!me.over) throw new Cancelled(); return me.over; }
const put = ({ me, piece }, how = true) => { worn(me).on.set(piece.id, how); };

// ---------- the ways ----------
// Each gets { g, me, p, s, set, piece, life, lands, and these: loose, homeOf, falls, put }. A set can bring ways of its
// own (life.ways).
const WAYS = {
  // It clatters down round its feet; a look at it, and in it jumps.
  async jumpIn(way) {
    const { g, me, p, s, piece } = way, q = loose(way), home = homeOf(way), y = me.y;
    p.eyes = 'up';
    await wait(200, g);
    await falls(g, q, home, 310);
    dust(me.x, y, s, 5);
    pulse(me, 'stretch'); p.eyes = 'down';
    await animate(150, g, t => { me.jump = Math.sin(t * Math.PI) * 2 * s; });
    await wait(180, g);
    setShape(me, 'squash'); p.armL = p.armR = 0.5;
    await wait(120, g);
    setShape(me, 'tall'); p.armL = p.armR = 2.2; p.eyes = 'center';
    const at = home();
    await animate(410, g, t => { me.jump = 4 * 11 * t * (1 - t) * s; p.legs = t > 0.25 && t < 0.8 ? 'kick' : 'stand'; q.x = at.x; q.y = at.y; });
    me.jump = 0; p.legs = 'stand'; props.delete(q); put(way);
    pulse(me, 'squash'); setShape(me, 'normal'); p.armL = p.armR = 0.6;
    clack(me.x, y - 2 * s, s); dust(me.x, y, s, 6);
    await wait(140, g);
    p.armL = p.armR = 'side';
  },

  // Arms up, and down it comes over its head: where it sticks (unless it's "loose"). Its arms wave. A knee
  // bend, a hop, and it's through.
  async drop(way) {
    const { g, me, p, s, piece } = way, q = loose(way), home = homeOf(way), stuck = () => { const at = home(); return { x: at.x, y: at.y - 6.5 * s }; };
    p.eyes = 'up'; p.armL = p.armR = 2.75;
    await wait(130, g);
    if (piece.loose) {
      await falls(g, q, home, 330);
      props.delete(q); put(way);
      clack(me.x, me.y - 6 * s, s, 4); pulse(me, 'squash'); p.armL = p.armR = 0.9; p.eyes = 'center';
      await wait(200, g);
      p.armL = p.armR = 'side';
      return;
    }
    await falls(g, q, stuck, 300);
    pulse(me, 'squash');
    const sits = at => { q.x = at.x + Math.sin(me.rot) * 10 * s; q.y = at.y; q.rot = me.rot; };
    await animate(230, g, () => sits(stuck()));                      // (nothing moves: it hasn't noticed yet)
    await animate(880, g, t => {
      const a = t * Math.PI * 2 * 3.5;
      p.armL = 2.2 + 0.65 * Math.sin(a); p.armR = 2.2 - 0.65 * Math.sin(a);
      me.rot = 0.09 * Math.sin(a * 0.5) * Math.min(1, t * 4);
      me.bob = -Math.round(Math.abs(Math.sin(a * 0.5)) * 1.1 * s);
      sits(stuck());
    });
    me.rot = 0; me.bob = 0; setShape(me, 'squash'); p.armL = p.armR = 2.75;
    await animate(170, g, () => sits(stuck()));
    setShape(me, 'normal'); p.eyes = 'wide';
    await animate(150, g, t => { me.jump = Math.sin(t * Math.PI) * 4 * s; const a = stuck(), b = home(); sits({ x: b.x, y: lerp(a.y, b.y, easeOut(t)) }); });
    me.jump = 0; props.delete(q); put(way);
    clack(me.x, me.y - 6 * s, s, 6);
    pulse(me, 'squash'); p.armL = p.armR = 0.9;
    await wait(140, g);
    p.armL = p.armR = 'side';
    await wait(240, g);
    p.eyes = 'center';
  },

  // One for each fist: it punches up into them as they come down, right, left, and knocks them together.
  async punch(way) {
    const { g, me, p, s, piece } = way;
    for (const side of [1, -1]) {
      const arm = side > 0 ? 'armR' : 'armL', q = loose(way, side), up = () => ({ x: me.x + side * 6.4 * s, y: me.y - me.jump + me.bob - 13 * s });
      p.eyes = side > 0 ? 'right' : 'left'; p[arm] = 0.5;
      await Promise.all([falls(g, q, up, 230, { from: 20, spin: side * 3 }), (async () => { await wait(150, g); await animate(80, g, t => { p[arm] = lerp(-0.3, 2.9, t); me.rot = -side * 0.07 * t; }); })()]);
      props.delete(q); put(way, side > 0 ? 'R' : true);
      const c = up(); clack(c.x, c.y, s, 5);
      await animate(120, g, t => { me.bob = -Math.round(Math.sin(t * Math.PI) * 1.4 * s); });
      me.rot = 0; me.bob = 0;
    }
    p.eyes = 'center'; p.armsFront = true;
    await animate(210, g, t => { const k = t < 0.55 ? lerp(1.5, 0.9, t / 0.55) : lerp(0.9, -0.95, (t - 0.55) / 0.45); p.armL = p.armR = k; });
    clack(me.x, me.y - 5.5 * s, s, 9); pulse(me, 'squash');
    await wait(230, g);
    Object.assign(p, { armsFront: false, armL: 'side', armR: 'side' });
  },

  // The first one is so heavy that it tips over to that side; the second one sets it straight. Up go its shoulders.
  async shrug(way) {
    const { g, me, p, s, piece } = way, one = loose(way, -1), two = loose(way, 1);
    p.eyes = 'left';
    await falls(g, one, homeOf(way, -1), 300);
    props.delete(one); put(way, 'L');
    clack(me.x - 7 * s, me.y - 9 * s, s, 4); p.eyes = 'wide';
    await animate(420, g, t => { me.rot = -0.27 * easeOut(Math.min(1, t * 1.5)); const w = Math.sin(t * Math.PI * 5); p.armR = 1.75 + 0.6 * w; p.armL = 0.3; p.legs = 'spread'; });
    const home = homeOf(way, 1), tipped = () => { const h = home(); return { x: h.x - 2 * s, y: h.y - 3 * s }; };
    await animate(250, g, t => { const at = tipped(); two.x = at.x; two.y = at.y - 24 * s * (1 - t * t); two.alpha = Math.min(1, t * 4); two.rot = me.rot; p.armR = 1.75 + 0.6 * Math.sin(t * Math.PI * 3); });
    props.delete(two); put(way);
    clack(me.x + 6 * s, me.y - 11 * s, s, 4);
    await animate(260, g, t => { me.rot = -0.27 * (1 - t) * Math.cos(t * Math.PI * 1.5); p.armR = lerp(1.7, 0.3, t); });
    me.rot = 0; Object.assign(p, { armL: 'side', armR: 'side', legs: 'stand', eyes: 'center' });
    dust(me.x, me.y, s, 4);
    setShape(me, 'squash');
    await wait(120, g);
    setShape(me, 'stretch'); shaken(me, { flare: 26 });
    await animate(240, g, t => { me.jump = Math.sin(t * Math.PI) * 1.5 * s; });
    me.jump = 0; setShape(me, 'normal');
  },

  // It lands in front of its feet. One kick, and it doesn't even look: arms wide, eyes shut, and it comes down
  // just right. (Without room beside it, it falls straight onto its head.)
  async kick(way) {
    const { g, me, p, s, piece, lands } = way;
    const q = loose(way), home = homeOf(way), at = placeOf(piece, 0, seen(way.life, me).show), room = way.life?.room ? way.life.room(me, 9) : roomBeside(me, 9, { gap: 1 });
    if (room) {
      const d = room.side, low = me.y - at.h / 2 * s, x = me.x + d * (5 + at.w / 2 * 0.7) * s;
      p.eyes = d > 0 ? 'right' : 'left';
      await falls(g, q, () => ({ x, y: low }), 330, { spin: d * 2.5 });
      dust(x, me.y, s, 5);
      setShape(me, 'side', 'side', d);
      await animate(160, g, t => { q.y = low - Math.sin(t * Math.PI) * 3 * s; q.rot = Math.sin(t * Math.PI) * 0.16 * d; });
      await wait(60, g);
      p.legs = 'walk'; p.eyes = 'center';
      await animate(170, g, t => { p.stride = lerp(0, -1.5, easeOut(t)); me.rot = -d * 0.13 * t; p.armR = -0.6 * t; });
      const high = home().y - 21 * s;
      let spun = false;
      await animate(780, g, t => {
        if (t < 0.12) { p.stride = lerp(-1.5, 1.6, t / 0.12); me.rot = -d * lerp(0.13, 0.2, t / 0.12); }
        else if (!spun) { spun = true; setShape(me, 'normal', 'front'); Object.assign(p, { legs: 'stand', stride: 0, eyes: 'closed' }); clack(x, low, s, 6); }
        if (spun) { const k = Math.min(1, (t - 0.12) / 0.25); me.rot = -d * 0.2 * (1 - k); p.armL = p.armR = 1.55 * easeOut(k); }
        const h = home(), k = clamp((t - 0.06) / 0.94, 0, 1);
        q.x = lerp(x, h.x, easeInOut(k));
        q.y = k < 0.45 ? lerp(low, high, easeOut(k / 0.45)) : lerp(high, h.y, ((k - 0.45) / 0.55) ** 2);
        q.rot = -d * (1 - k) * Math.PI * 4;
      });
    } else {
      p.eyes = 'closed'; p.armL = p.armR = 1.55;
      await falls(g, q, home, 480, { spin: Math.PI * 2 });
    }
    me.rot = 0;
    if (lands) return lands(way, q);
    props.delete(q); put(way);
    clack(me.x, me.y - 15 * s, s, 9);
    pulse(me, 'squash'); shaken(me, { flare: 7 });
    await wait(260, g);
    p.eyes = 'center';
    await wait(110, g);
    p.armL = p.armR = 'side';
  },

  // The last one comes down slowly, shining. It holds very still for it, wobbles, and it stays.
  async balance(way) {
    const { g, me, p, s, piece } = way, q = loose(way), home = homeOf(way);
    let next = 0;
    p.eyes = 'up'; p.armL = p.armR = 0.9;
    await animate(860, g, t => {
      const h = home(), k = easeInOut(t);
      q.x = h.x + Math.sin(t * Math.PI * 2.5) * 4 * (1 - t) * s; q.y = h.y - 26 * s * (1 - k); q.rot = Math.sin(t * Math.PI * 2.5 + 0.8) * 0.2 * (1 - t); q.alpha = Math.min(1, t * 3);
      if (clockNow() > next) { next = clockNow() + 95; fx.star(q.x + rand(-7, 7) * s, q.y + rand(-4, 4) * s, 380); }
    });
    props.delete(q); put(way);
    await animate(480, g, t => { me.rot = 0.11 * Math.sin(t * Math.PI * 4) * (1 - t); p.armL = 1.2 + 0.7 * Math.sin(t * Math.PI * 4) * (1 - t); p.armR = 1.2 - 0.7 * Math.sin(t * Math.PI * 4) * (1 - t); });
    me.rot = 0; p.eyes = 'center'; p.armL = p.armR = 'side';
  },
};

// Puts a set on, piece by piece; `key`: under which name it's drawn (outfits.js: bringClothes).
export async function putOn(g, set, { key = set.id, life = null, lands = null } = {}) {
  const me = g.me, p = me.pose, s = me.s;
  me.over = { key, on: new Map() };
  let done = false;
  try {
    for (const piece of set.pieces) {
      await (life?.ways?.[piece.way] || WAYS[piece.way])({ g, me, p, s, set, piece, life, lands, loose, homeOf, falls, put });
      await wait(50, g);
    }
    worn(me);
    done = true;
  } finally {
    tidy(me);
    if (!done) dropAll(me, set, life);
  }
  me.over = { key };
}

const has = (me, id) => (me.over ? !me.over.on || me.over.on.get(id) : false);
// All it has on falls off it at once.
export function dropAll(me, set, life = null) {
  if (me.over) for (const { id } of set.pieces) if (has(me, id)) comesOff(me, set, id, seen(life, me));
  me.over = null;
}
// Off with it: it shakes itself like a wet dog, and the pieces fly.
export async function shakeOff(g, set, life = null) {
  const me = g.me, p = me.pose, s = me.s;
  me.over = { key: worn(me).key, on: new Map(me.over.on || set.pieces.map(q => [q.id, true])) };
  try {
    const way = id => ({ me, set, piece: pieceOf(set, id), life });     // (loose(id): off it, and in the air)
    await life?.off?.({ g, me, p, s, loose: id => { worn(me).on.delete(id); return loose(way(id)); }, home: id => homeOf(way(id)) });
    setShape(me, 'squash'); p.eyes = 'closed'; p.armL = p.armR = 0.2;
    await wait(260, g);
    setShape(me, 'normal');
    const order = set.pieces.map(q => q.id).filter(id => worn(me).on.has(id)).reverse(), n = order.length;
    let off = 0;
    await animate(900, g, t => {
      const k = Math.min(1, t * 3) * (t > 0.85 ? (1 - t) / 0.15 : 1), a = t * Math.PI * 2 * 8;
      me.rot = 0.15 * Math.sin(a) * k; p.armL = 0.7 + 0.5 * Math.sin(a) * k; p.armR = 0.7 - 0.5 * Math.sin(a) * k;
      while (off < n && t > 0.2 + 0.55 * off / n) { const id = order[off++]; worn(me).on.delete(id); comesOff(me, set, id, { vx: (off % 2 ? 1 : -1) * rand(16, 34), vy: -rand(26, 52), spin: (off % 2 ? 1 : -1) * rand(5, 10), ...seen(life, me) }); }
    });
    me.over = null; me.rot = 0;
    p.eyes = 'center'; p.armL = p.armR = 'side'; setShape(me, 'tall');
    await wait(230, g);
    setShape(me, 'normal');
    await wait(260, g);
  } finally {
    tidy(me);
    if (me.over) dropAll(me, set, life);
  }
}

// Everything of its own it had in the air is gone, and it stands as ever.
export function tidy(me) {
  for (const q of props) if (q.kind === 'armorpiece' && q.owner === me) props.delete(q);
  Object.assign(me, { rot: 0, jump: 0, bob: 0 });
  Object.assign(me.pose, REST);
  setShape(me, 'normal');
}
