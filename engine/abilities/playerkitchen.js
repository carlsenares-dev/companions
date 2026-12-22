// A player skin on an expedition to the fridge. There's cake in there! It arms itself with what the
// kitchen has: oven gloves, a cushion tied round its belly, a pot lid for a shield, and a cooking pot
// for a helmet, which sinks down over its eyes. Off it marches all the same, into the fridge. Clang.
// The door swings open: cake. Then it shakes everything off again.
//
// Where there's no room for a fridge it salutes with the lid instead, against its own pot. Clang.
// The pieces are a set like its armor's (playerworn.js), and go on the same way (playerdressing.js).

import { clockNow } from '../clock.js';
import { env, wait, animate, lerp, rand, easeOut } from '../core.js';
import { setShape, pulse } from '../companion.js';
import { standHere } from '../acts.js';
import { activityOf } from '../activity.js';
import { duelOn } from '../fights.js';
import { bringClothes } from '../outfits.js';
import { blit } from '../pixels.js';
import { props } from '../stage.js';
import { baseOf } from '../travel.js';
import * as fx from '../particles.js';
import { undress } from './playerarmor.js';
import { ring } from './playerarmorlives.js';
import { putOn, shakeOff, dropAll, tidy, dust, clack } from './playerdressing.js';
import { drawPiece, drawWorn, pieceOf, swinging } from './playerworn.js';
import { roomBeside } from './roombeside.js';
import { startle } from './warcry.js';

const AGAIN = 6 * 60000;                          // how long until it's hungry again (ms)
const TALL = 16;

// ---------- what it wears ----------
const POTS = { C: '#C9733C', L: '#F3B27C', D: '#96491F', R: '#FFD9B0', K: '#4A3A33', B: '#2F5DA8', b: '#23467F', e: '#D5DEE8' };
const POT = { high: -6, half: -4, blind: -1 };     // the pot's highest row: on its head, lifted off its eyes, over them
const pot = art => Object.entries(POT).map(([when, r]) => ({ on: 'body', at: [-3, r], when, art }));
const LID = ['..BBBB..', '.BWWWWB.', 'BWWWWWWB', 'BWWBbWeB', 'BWWbbWeB', 'BWWWWeeB', '.BWeeeB.', '..BBBB..'];
export const SET = { id: 'kitchenarmor', high: 6, colors: { ...POTS, G: 'bright', g: '~bright', W: '#FFFFFF', P: '#F6E9D2', p: 'vivid', d: '#D9C6A4', S: '~vivid' }, pieces: [
  { id: 'gloves', way: 'punch',
    front: [{ on: 'arm', at: [-2, 2], art: ['.WWWW', '.GGGG', 'GGWGG', 'gGGGG', '..gg.'] }],
    side: [{ on: 'arm', at: [-1, 2], art: ['WWWW', 'GGGG', 'GWGG', 'GGGG', '.gg.'] }] },
  { id: 'cushion', way: 'drop', loose: true,
    front: [{ on: 'body', at: [-3, 7], art: ['P............P', '.PPPPPPPPPPPP.', '.PpPPpPPpPPpP.', '.SSSSSWWSSSSS.', '.PPpPWPPWpPPp.', '.PpPPpPPpPPpP.', '.dPPPPPPPPPPd.', 'd............d'] }],
    side: [{ on: 'body', at: [1, 7], art: ['........P', '..PPPPPP.', '.PpPPpPPP', 'SSSSSSSSS', '.PPpPPpPP', '..dPPPPd.', '........d'] }] },
  { id: 'lid', way: 'rolls',
    front: [{ on: 'body', at: [-6, 7], art: LID, hang: { at: [-1, 8], arm: 'L', with: 1 } }],
    side: [{ on: 'body', at: [2, 8], art: LID, hang: { at: [4, 8], arm: 'L', with: 0.6 } }] },
  { id: 'pot', way: 'kick', head: true,
    front: pot(['...CCCCCCCC...', '..CLLCCCCCCD..', '..CLCCCCCCCD..', 'KKCLCCCCCCCDKK', 'KKCLCCCCCCCDKK', '..CCCCCCCCCD..', '.RRRRRRRRRRRR.']),
    side: pot(['...CCCCCCCC...', '..CLLCCCCCCD..', '..CLCKKKKCCD..', '..CLCKCCKCCD..', '..CLCCCCCCCD..', '..CCCCCCCCCD..', '.RRRRRRRRRRRR.']) },
] };

const pots = new WeakMap();                       // how each wears its pot just now
const potOn = me => pots.get(me) || 'high';
bringClothes(SET.id, {
  high: SET.high, hatted: SET.high,
  state: (me, now) => ({ on: id => (me.over?.on ? me.over.on.get(id) || false : true), hung: swinging(me, now), show: [potOn(me)], bare: false }),
  draw(b, outfit, state) {
    const { on = () => true, hung = null, show = ['high'] } = state || {};
    if (on('pot')) b.hatOn = b.top + POT[show[0]];         // (a hat it wears ends up on top of the pot)
    return drawWorn(SET, b, { on, hung, show });
  },
});

// ---------- the fridge ----------
const flipped = rows => rows.map(row => [...row].reverse().join(''));
const TOP = ['..LLLLLLLL..', '.LFFFFFFFFE.', 'LFFFFFFFFFFE', 'LFHFFFFFFFFE', 'LFHFFFFFFFFE', 'LFFFFFFFFFFE', 'EEEEEEEEEEEE'], FEET = ['LEEEEEEEEEEE', '.K........K.'];
const SHUT = [...TOP, 'LFFFFFFFFFFE', 'LFHFFFFFFFFE', 'LFHFFFrFrFFE', 'LFHFFFrrrFFE', 'LFFFFFFrFFFE', ...Array(5).fill('LFFFFFFFFFFE'), ...FEET];
const OPEN = [...TOP, ...Array(5).fill('LIIIIIIIIIIE'), 'LSSSSSSSSSSE', 'LIwIIyyIIgIE', 'LIbIyyyyIgIE', 'LIwIyyyyggIE', 'LSSSSSSSSSSE', ...FEET];
const CAKE = ['..r...', 'wwwwww', 'yyyyyy', 'pppppp', 'yyyyyy'], WIDE = 12, HIGH = SHUT.length, DOOR = 4;
const eaten = n => CAKE.map(row => [...row].map((ch, c) => (c >= 6 - 2 * n ? '.' : ch)).join(''));
const thing = (id, art) => ({ id, front: [{ on: 'body', at: [0, 0], art }] });
const THINGS = { id: 'kitchenthings', colors: { L: '#E6F7F2', F: '#BCE3DA', E: '#8FC3B7', H: '#5E7F86', K: '#4C5B66', I: '#FFF7DC', S: '#D8C9A0', r: '#E5484D', w: '#FFFFFF', b: '#5AA7E8', y: '#F7CF6B', g: '#6CBF6A', p: '#F59BB5' }, pieces: [
  thing('shut1', SHUT), thing('shut-1', flipped(SHUT)), thing('open1', OPEN), thing('open-1', flipped(OPEN)),
  thing('door', Array(10).fill('LFFE')), thing('cake0', CAKE), thing('cake1', eaten(1)), thing('cake2', eaten(2)),
] };
const draws = (me, id, x, y, how) => drawPiece(me, THINGS, pieceOf(THINGS, id), x, y, how);

// It stands at x with its handles to its owner; d: which side of its owner it's on.
function fridgeProp(me, room, x) {
  const s = me.s, d = room.side, q = { kind: 'fridge', owner: me, ledge: room.ledge, dx: x - room.ledge.geom().x1, x, y: me.y, up: 0, rot: 0, alpha: 0, open: false, cake: true, draw() {
    // It rocks on its far corner, and comes down there the same way it goes: from above, and into a puff.
    const px = q.x + d * WIDE / 2 * s, vx = -d * WIDE / 2 * s, vy = -HIGH / 2 * s, cos = Math.cos(q.rot), sin = Math.sin(q.rot), y = q.y - q.up;
    if (q.open) {
      const ctx = env.ctx, a = ctx.globalAlpha;
      ctx.globalAlpha = a * 0.28 * q.alpha; ctx.fillStyle = '#FFE48A';
      ctx.fillRect(Math.round(q.x - (WIDE / 2 + 2) * s), Math.round(y - 14 * s), (WIDE + 4) * s, 13 * s);
      ctx.globalAlpha = a;
      draws(me, 'door', q.x + d * (WIDE + DOOR) / 2 * s, y - 7 * s, { alpha: q.alpha });
    }
    draws(me, (q.open ? 'open' : 'shut') + d, px + vx * cos - vy * sin, y + vx * sin + vy * cos, { rot: q.rot, alpha: q.alpha });
    if (q.open && q.cake) draws(me, 'cake0', q.x, y - 9.5 * s, { alpha: q.alpha });
  } };
  props.add(q);
  return q;
}

// CLANG: rings of sound from there, sparks, and everyone near jumps.
function clang(me, x, y) {
  const s = me.s, t0 = clockNow(), q = { kind: 'clang', owner: null, drawFront(now) {
    const age = now - t0, ctx = env.ctx, a = ctx.globalAlpha;
    if (age > 700) { props.delete(q); return; }
    for (let k = 0; k < 3; k++) {
      const t = (age - k * 110) / 420;
      if (t < 0 || t >= 1) continue;
      ctx.globalAlpha = a * (1 - t);
      blit(ring(Math.round(lerp(3, 14, easeOut(t))), ['#FFFFFF', '#FFD54A', '#E59A5F'][k]), x - s / 2, y, s, now, null);
    }
    ctx.globalAlpha = a;
  } };
  props.add(q);
  clack(x, y, s, 14);
  startle(me, 90);
}

// ---------- the story ----------
// The lid comes rolling along; a kick, and it's on its arm. (Without room for that it drops onto it.)
async function rolls(way) {
  const { g, me, p, s, life, loose, homeOf, put } = way, q = loose(way), home = homeOf(way), room = life.room(me, 18), low = me.y - 4 * s;
  if (room) {
    const d = room.side, x0 = me.x + d * 20 * s, x1 = me.x + d * 9 * s;
    p.eyes = d > 0 ? 'right' : 'left';
    await animate(560, g, t => { q.x = lerp(x0, x1, easeOut(t)); q.y = low; q.rot = (q.x - x0) / (4 * s); q.alpha = Math.min(1, t * 5); });
    p.legs = 'kick'; clack(x1, me.y, s, 4); setShape(me, 'stretch');
    const rot = q.rot % (Math.PI * 2);
    await animate(270, g, t => { const at = home(); q.x = lerp(x1, at.x, t); q.y = lerp(low, at.y, t) - 4 * 9 * t * (1 - t) * s; q.rot = lerp(rot, 0, t); });
    p.legs = 'stand'; setShape(me, 'normal');
  } else {
    p.eyes = 'left';
    await animate(330, g, t => { const at = home(); q.x = at.x; q.y = at.y - 28 * (1 - t * t) * s; q.rot = 3 * (1 - t); q.alpha = Math.min(1, t * 4); });
  }
  props.delete(q); put(way);
  clack(me.x - 6 * s, me.y - 5 * s, s, 6); pulse(me, 'squash');
  // It holds its shield up and knocks on it. That'll do.
  p.eyes = 'left'; p.armL = 1.15;
  await wait(240, g);
  p.armL = 'side'; p.eyes = 'center';
}

// The pot sits. It stands there like a knight, for a moment. Then the pot sinks over its eyes: dark! It feels round.
async function sinks(way, q) {
  const { g, me, p, s, put } = way;
  props.delete(q); pots.set(me, 'high'); put(way);
  clack(me.x, me.y - 15 * s, s, 9); pulse(me, 'squash');
  p.legs = 'spread'; p.eyes = 'center'; p.armL = p.armR = 0.45; setShape(me, 'tall');
  await wait(480, g);
  await over(g);
  await wait(360, g);                             // (nothing moves: it's thinking about it)
  p.legs = 'stand'; setShape(me, 'normal');
  await animate(680, g, t => { const a = t * Math.PI * 2 * 2.5; p.armL = 1.5 + 0.55 * Math.sin(a); p.armR = 1.5 - 0.55 * Math.sin(a); me.rot = 0.06 * Math.sin(a * 0.5); });
  me.rot = 0; p.armL = p.armR = 'side';
}
// Down over its eyes. Tonk.
async function over(g) {
  const me = g.me, s = me.s;
  pots.set(me, 'half'); await wait(70, g);
  pots.set(me, 'blind'); pulse(me, 'squash'); clack(me.x, me.y - 11 * s, s, 5);
}

// Marching off, sure of itself, far pixels to side d.
async function marches(g, d, far) {
  const me = g.me, p = me.pose, s = me.s, ledge = baseOf(me.anchor), from = me.x - ledge.geom().x1;
  setShape(me, 'side', 'side', d); p.legs = 'walk';
  let step = 0;
  try {
    await animate(Math.max(650, far * 72), g, t => {
      const geo = ledge.geom();
      if (!geo || !me.anchor) return;
      const dx = from + d * far * t * s;
      me.anchor = { ...me.anchor, dx }; me.x = geo.x1 + dx;
      p.stride = t * far * 0.62; me.bob = -Math.round(Math.abs(Math.sin(p.stride)) * 0.9 * s);
      if (Math.floor(p.stride / Math.PI) > step) { step++; dust(me.x, me.y, s, 2); }
    });
  } finally { me.bob = 0; p.stride = 0; p.legs = 'stand'; }
}

// Head first into it: it rings, the fridge rocks, and its door swings open. So that's where it was.
async function runsInto(g, fridge, d) {
  const me = g.me, p = me.pose, s = me.s, from = me.anchor.dx;
  clang(me, me.x + d * 6 * s, me.y - 12 * s);
  setShape(me, 'squash', 'front'); p.legs = 'spread';
  await animate(560, g, t => {
    const k = Math.sin(t * Math.PI * 2.5) * (1 - t);
    fridge.rot = d * 0.13 * Math.max(0, k);
    me.rot = -d * 0.2 * k + 0.05 * Math.sin(clockNow() / 14) * (1 - t); p.armL = 1.4 - 0.6 * k; p.armR = 1.4 + 0.6 * k;
    if (me.anchor) { const geo = baseOf(me.anchor).geom(), dx = from - d * 3 * easeOut(Math.min(1, t * 3)) * s; if (geo) { me.anchor = { ...me.anchor, dx }; me.x = geo.x1 + dx; } }
    if (t > 0.3) setShape(me, 'normal');
  });
  me.rot = 0; fridge.rot = 0; p.legs = 'stand'; p.armL = p.armR = 'side';
  await wait(200, g);
  fridge.open = true; clack(fridge.x - d * 5 * s, me.y - 8 * s, s, 4);
  for (let k = 0; k < 3; k++) fx.star(fridge.x + rand(-5, 5) * s, me.y - rand(6, 13) * s, 420);
  await wait(240, g);
}

// It lifts the pot a little. Cake! Three bites, and the pot sinks down again.
async function eats(g, fridge, d) {
  const me = g.me, p = me.pose, s = me.s, near = () => ({ x: me.x + s, y: me.y - 8.5 * s });
  const cake = { kind: 'cake', owner: me, x: 0, y: 0, rot: 0, bites: -1, drawFront() { if (cake.bites >= 0) draws(me, 'cake' + cake.bites, cake.x, cake.y, { rot: cake.rot }); } };
  props.add(cake);
  const arm = d > 0 ? 'armR' : 'armL';
  await animate(200, g, t => { p[arm] = lerp(0.3, 2.5, easeOut(t)); });
  pots.set(me, 'half'); p.eyes = d > 0 ? 'right' : 'left';
  await wait(330, g);
  p.eyes = 'wide'; setShape(me, 'stretch');
  await wait(280, g);
  // Over it hops, into its gloves.
  setShape(me, 'normal'); p[arm] = 0.4;
  fridge.cake = false; cake.bites = 0;
  const x0 = fridge.x, y0 = fridge.y - 9.5 * s;
  await animate(330, g, t => { const at = near(); cake.x = lerp(x0, at.x, t); cake.y = lerp(y0, at.y, t) - 4 * 9 * t * (1 - t) * s; cake.rot = -d * Math.sin(t * Math.PI) * 0.4; });
  p.armsFront = true; p.armL = 'side'; p.armR = -1.15; p.eyes = 'down'; pulse(me, 'squash');
  await wait(200, g);
  for (let bite = 1; bite <= 3; bite++) {
    await animate(90, g, t => { cake.y = near().y - 2 * t * s; });
    cake.bites = bite < 3 ? bite : -1; p.eyes = 'closed'; pulse(me, 'squash');
    fx.burst(me.x, me.y - 9.5 * s, s, ['#F7CF6B', '#F59BB5', '#FFFFFF'], 5, 7, 6, 380);
    await animate(200, g, t => { cake.y = near().y - 2 * (1 - t) * s; me.bob = Math.sin(t * Math.PI * 4) > 0 ? -Math.round(s / 2) : 0; });
    me.bob = 0;
  }
  props.delete(cake);
  Object.assign(p, { armsFront: false, armL: 'side', armR: 'side' });
  fx.heart(me.x + 8 * s, me.y - 19 * s, s);
  await wait(420, g);
  await over(g);
  await wait(380, g);
}

// No room for a fridge: it salutes, with the arm the lid is on.
async function salutes(g) {
  const me = g.me, p = me.pose, s = me.s;
  await animate(130, g, t => { p.armL = lerp(0.2, 2.55, t * t); });
  clang(me, me.x - 5 * s, me.y - 13 * s);
  p.legs = 'spread';
  await animate(700, g, t => { me.rot = 0.2 * Math.sin(t * Math.PI * 3) * (1 - t) + 0.05 * Math.sin(clockNow() / 14) * (1 - t); p.armL = lerp(2.55, 0.4, Math.min(1, t * 2)); p.armR = 1.2 + 0.5 * Math.sin(t * Math.PI * 3); });
  me.rot = 0; Object.assign(p, { armL: 'side', armR: 0.3, legs: 'stand' });
  await animate(200, g, t => { p.armR = lerp(0.3, 2.5, easeOut(t)); });
  pots.set(me, 'half'); p.eyes = 'wide';
  await wait(620, g);
  p.armR = 'side'; p.eyes = 'center';
  await wait(200, g);
}

// The fridge plops down beside it, its door swings open for a moment: cake! And shut again.
async function calls(g, fridge, d) {
  const me = g.me, p = me.pose, s = me.s;
  await animate(260, g, t => { fridge.alpha = Math.min(1, t * 4); fridge.up = 30 * (1 - t * t) * s; });
  dust(fridge.x, me.y, s, 8); pulse(me, 'stretch'); p.eyes = d > 0 ? 'right' : 'left';
  await animate(200, g, t => { me.jump = 4 * 2 * t * (1 - t) * s; fridge.rot = d * 0.05 * Math.sin(t * Math.PI); });
  me.jump = 0; fridge.rot = 0;
  await wait(120, g);
  fridge.open = true; fx.star(fridge.x, me.y - 13 * s, 420); p.eyes = 'wide';
  await wait(500, g);
  fridge.open = false; clack(fridge.x - d * 5 * s, me.y - 8 * s, s, 3);
  p.eyes = 'center'; await wait(140, g);
}

export async function expedition(g) {
  const me = g.me, s = me.s;
  // The fridge, with its door open, and a few steps to it: as many as there's room for.
  const need = WIDE + DOOR, room = roomBeside(me, need + 20, { gap: 2 }) || roomBeside(me, need + 13, { gap: 2 }), d = room ? room.side : 0;
  const wide = room ? Math.abs(room.x - me.x) / s - me.shapes.normal.bw / 2 - 2 : 0;        // (half of the room it got)
  const fridge = room && fridgeProp(me, room, room.x + d * (wide - DOOR - WIDE / 2) * s);
  const life = { as: () => ({ show: [potOn(me)] }), ways: { rolls }, room(who, w) { const q = roomBeside(who, w, { gap: 1, prefer: -d || undefined }); return q && q.side !== d ? q : null; } };
  pots.set(me, 'high');
  try {
    if (fridge) await calls(g, fridge, d);
    await putOn(g, SET, { life, lands: sinks });
    if (fridge) {
      await marches(g, d, Math.abs(fridge.x - me.x) / s - WIDE / 2 - 6);
      await runsInto(g, fridge, d);
      await eats(g, fridge, d);
      fridge.open = false;
      animate(260, g, t => { fridge.alpha = 1 - t; }).then(() => { fx.puff(fridge.x, me.y - 9 * s, s); props.delete(fridge); }).catch(() => {});
    } else await salutes(g);
    await shakeOff(g, SET, life);
  } finally {
    for (const q of props) if ((q.kind === 'fridge' || q.kind === 'cake') && q.owner === me) props.delete(q);
    if (me.over?.key === SET.id) dropAll(me, SET, life);
    tidy(me);
  }
}

// Room above for the pot, and for it to come flying. Never on a line of text.
function roomFor(me) {
  const base = me.anchor && baseOf(me.anchor), q = base?.geom(), tall = (TALL + 4 + SET.high) * me.s;
  return !!q && base.kind !== 'text' && !q.at && (q.room == null || q.room >= tall) && me.y >= tall;
}

const rested = new WeakMap();                     // until when it isn't hungry
export default {
  label: 'Goes for the cake in armor from the kitchen',
  async idle(g) {
    const me = g.me, asked = !me.idle, now = clockNow();
    if (duelOn()?.f.has(me)) return;
    if (!asked && (me.over || me.outfit.body !== 'none' || now < (rested.get(me) || 0))) return;
    standHere(me);
    if (!roomFor(me)) return;
    if (me.over) await undress(g);                // its good armor goes first
    await expedition(g);
    rested.set(me, clockNow() + AGAIN * activityOf(me).rest);
  },
};
