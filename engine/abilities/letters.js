// Delivering letters, Mail's job. Now and then it has a letter for another companion on screen
// that's free: it goes over, flips its flap open and pulls the letter out, and hands it over. The
// other one opens it and reads it: a love letter (hearts, and a happy hop) or now and then big
// news ("!", and a jump). With nobody to write to, it gets mail itself: a letter comes fluttering
// down, it catches it, reads it (hearts), folds it into a tiny paper plane and sends a reply.
//
// Delivering takes the friend's time too, so it needs the host's hooks.playWith (see runtime/index.js);
// without it, it gets mail itself.

import { laterIn, standingBy } from './recipient.js';
import { may, tick, wait, animate, lerp, clamp, chance, easeInOut } from '../core.js';
import { cast, setShape, pulse, pointOf } from '../companion.js';
import { travelTo, baseOf } from '../travel.js';
import { standHere, happyHop } from '../acts.js';
import { hooks } from '../hooks.js';
import { props } from '../stage.js';
import { BANG } from '../props.js';
import { blit, sprite, mirror } from '../pixels.js';
import * as fx from '../particles.js';

const legend = { W: '#FFFFFF', w: '#C9D6E3', R: '#E5484D' };
// The letter: sealed (a white envelope with a red heart seal), opened (a sheet with a heart on it),
// and folded into a tiny paper plane, all around (0, 0).
export const LETTER = {
  sealed: sprite(`
WWWWWWW
wWWWWWw
WwWWWwW
WWwRwWW
WWWWWWW
`, legend, -3, -2),
  open: sprite(`
WWWWWWW
WWRWRWW
WRRRRRW
WWRRRWW
WWWRWWW
WwwwwwW
WWWWWWW
`, legend, -3, -3),
  plane: sprite(`
WWWWWWW
.wWWWW.
...ww..
`, legend, -3, -1),
};

// The letter, drawn in front of everyone at (x, y) in the look it has, `k` its pixel size.
export function letterProp(me, x, y, scale = null, drawing = letter => LETTER[letter.look]) {
  const letter = { kind: 'letter', owner: me, x, y, look: 'sealed', face: 1, alpha: 1, drawFront(now) {
    const k = scale === null ? Math.max(1, Math.round(me.s * 0.6)) : scale * me.s, art = drawing(letter);
    const q = letter.at ? letter.at() : letter;
    blit(letter.face < 0 ? mirror(art) : art, q.x - k / 2, q.y - k / 2, k, now, null);
  } };
  props.add(letter);
  return letter;
}

// Where a companion's hand is on screen (as last drawn), or beside it.
function handOf(o, arm) {
  const h = o.rig?.hand[arm] || [arm === 'R' ? 8 : -9, -5];
  return { x: o.x + (h[0] + 0.5) * o.s, y: o.y - o.jump + o.bob + (h[1] + 0.5) * o.s };
}
const topOf = o => (o.bbox ? o.bbox.t : o.y - 12 * o.s);

// Keeps the letter where place() puts it, every frame of run g, until the returned stop() is called.
function keepAt(g, place) {
  let on = true;
  (async () => { while (on) { place(); await tick(g); } })().catch(() => {});
  return () => { on = false; };
}

// Free to get a letter: on screen, standing somewhere, not busy, asleep or away.
const free = (me, o) => standingBy(me, o) && o.idle !== false && baseOf(o.anchor).geom();

// The friend reads it: hearts and a happy hop, or big news.
async function read(gB, letter) {
  const B = gB.me, s = B.s, p = B.pose;
  letter.look = 'open';
  fx.star(letter.x, letter.y - 3 * s, 400);
  p.eyes = 'down';
  await wait(1000, gB);
  if (chance(0.75)) {
    for (let k = 0; k < 3; k++) laterIn(gB, () => fx.heart(B.x + (k - 1) * 4 * s, topOf(B) - 2 * s, s), k * 180);
    p.eyes = 'closed';
    await happyHop(gB, 2);
  } else {
    fx.emit({ kind: 'sprite', art: BANG, x: B.x, y: topOf(B) - 4 * s, vy: -3 * s, life: 800, scale: Math.max(1, Math.round(s * 0.8)) });
    p.eyes = 'wide';
    pulse(B, 'stretch');
    await animate(300, gB, t => { B.jump = Math.sin(t * Math.PI) * 4 * s; });
    B.jump = 0;
    await wait(400, gB);
  }
  p.eyes = 'center';
}

// Over to the friend, the letter out of its flap and into the friend's hand.
async function deliver([gA, gB]) {
  const A = gA.me, B = gB.me, s = A.s;
  standHere(A); standHere(B);
  let letter = null;
  try {
    const base = baseOf(B.anchor), geo = base.geom();
    if (!geo) return;
    B.pose.eyes = A.x < B.x ? 'left' : 'right';
    // It goes to stand beside the friend, on the side it comes from if there's room.
    let side = A.x < B.x ? -1 : 1;
    if (B.x + side * 18 * s < geo.x1 + 8 * s || B.x + side * 18 * s > geo.x2 - 8 * s) side = -side;
    const x = clamp(B.x + side * 18 * s, geo.x1 + 8 * s, geo.x2 - 8 * s);
    await travelTo({ ledge: base, dx: x - geo.x1, rest: 'stand' }, gA);
    const dir = Math.sign(B.x - A.x) || 1, armA = dir > 0 ? 'R' : 'L', armB = dir > 0 ? 'L' : 'R';
    A.pose.eyes = dir > 0 ? 'right' : 'left'; B.pose.eyes = dir > 0 ? 'left' : 'right';
    // Flap open, and out comes the letter.
    A.pose.variant = 'open';
    pulse(A, 'stretch');
    await wait(250, gA);
    const y0 = topOf(A) + 3 * s;
    letter = letterProp(A, A.x, y0);
    letter.face = dir;
    await animate(300, gA, t => { letter.x = A.x; letter.y = y0 - t * 5 * s; });
    A.pose.variant = null;
    // Handed over.
    A.pose['arm' + armA] = 'hold';
    const from = { x: letter.x, y: letter.y };
    await animate(450, gA, t => {
      const to = handOf(B, armB);
      letter.x = lerp(from.x, to.x, t); letter.y = lerp(from.y, to.y - 2 * s, t) - Math.sin(t * Math.PI) * 4 * s;
      if (t > 0.5) B.pose['arm' + armB] = 'hold';
    });
    A.pose['arm' + armA] = 'side';
    const stop = keepAt(gB, () => { const h = handOf(B, armB); letter.x = h.x; letter.y = h.y - 2 * s; });   // in the friend's hand
    await read(gB, letter);
    stop();
    // Read: it's gone in a sparkle, and the mail goes on its way with a wave.
    fx.burst(letter.x, letter.y, s, ['#FFFFFF', '#E5484D', '#FFD0D2'], 8, 6, 0, 350);
    props.delete(letter); letter = null;
    B.pose['arm' + armB] = 'side';
    A.pose['arm' + armA] = 'up'; await wait(200, gA);
    A.pose['arm' + armA] = 'side'; await wait(160, gA);
    A.pose['arm' + armA] = 'up'; await wait(200, gA);
  } finally {
    if (letter) props.delete(letter);
    for (const o of [A, B]) { Object.assign(o.pose, { armL: 'side', armR: 'side', eyes: 'center', variant: null }); o.jump = 0; }
  }
}

// Nobody to write to: it gets mail itself, reads it, and sends a reply as a tiny paper plane.
async function getMail(g) {
  const me = g.me, s = me.s, p = me.pose;
  setShape(me, 'normal', 'front');
  const dir = chance(0.5) ? 1 : -1, top = topOf(me);
  const letter = letterProp(me, me.x + dir * 10 * s, top - 31 * s);
  try {
    // A letter comes fluttering down; it looks up and catches it.
    p.eyes = 'up';
    await animate(1500, g, t => {
      letter.x = me.x + dir * (10 * (1 - t) + 3 * Math.sin(t * Math.PI * 3)) * s;
      letter.y = top - (28 * (1 - t) + 3) * s;
      letter.face = Math.cos(t * Math.PI * 3) > 0 ? 1 : -1;
      if (t > 0.75) p.armL = p.armR = 'up';
    });
    pulse(me, 'squash');
    fx.star(letter.x, letter.y, 400);
    // It opens it and reads: a love letter.
    Object.assign(p, { armL: 'side', armR: 'hold', eyes: 'right' });
    await animate(250, g, () => { const h = handOf(me, 'R'); letter.x = h.x + 2 * s; letter.y = h.y - 3 * s; });
    letter.look = 'open';
    const stop = keepAt(g, () => { const h = handOf(me, 'R'); letter.x = h.x + 2 * s; letter.y = h.y - 3 * s; });
    await wait(1100, g);
    for (let k = 0; k < 3; k++) laterIn(g, () => fx.heart(me.x + (k - 1) * 4 * s, topOf(me) - 2 * s, s), k * 180);
    p.eyes = 'closed';
    await happyHop(g, 1);
    // A reply: folded into a tiny paper plane and thrown, off it flies.
    letter.look = 'plane'; letter.face = 1;
    p.eyes = 'right';
    fx.burst(letter.x, letter.y, s, ['#FFFFFF', '#C9D6E3'], 5, 5, 0, 250);
    await wait(300, g);
    stop();
    p.armR = 'reach';
    const x0 = letter.x, y0 = letter.y;
    await animate(1200, g, t => {
      letter.x = x0 + t * 40 * s; letter.y = y0 - Math.sin(t * Math.PI * 0.8) * 16 * s + t * 4 * s;
      letter.alpha = t < 0.7 ? 1 : (1 - t) / 0.3;
    });
    p.armR = 'side';
    await wait(250, g);
  } finally {
    props.delete(letter);
    Object.assign(p, { armL: 'side', armR: 'side', eyes: 'center' });
  }
}

// It draws a letter out of its flap, reads it, and slips it back inside.
async function quiet(g) {
  const me = g.me, p = me.pose, { variant, eyes } = p, { target } = me;
  if (!me.anchor) return;
  setShape(me, 'normal', 'front');
  let out = 0, letter = null;
  try {
    await wait(650, g);
    p.variant = 'open';
    p.eyes = 'up';
    await wait(700, g);
    letter = letterProp(me, me.x, me.y, 0.7);
    letter.look = 'open';
    letter.alpha = 0;
    letter.at = () => {
      const q = pointOf(me, [6.5, 3]);
      return { x: q.x, y: lerp(q.y, topOf(me) - 4.5 * me.s, out) };
    };
    await animate(1700, g, t => { letter.alpha = out = easeInOut(t); });
    for (const look of ['left', 'right', 'up', 'left', 'right']) {
      p.eyes = look;
      await wait(680, g);
    }
    await animate(1700, g, t => { letter.alpha = out = 1 - easeInOut(t); });
    p.variant = variant;
    p.eyes = 'closed';
    await wait(650, g);
  } finally {
    if (letter) props.delete(letter);
    Object.assign(p, { variant, eyes });
    me.target = target;
  }
}

export default {
  label: 'Brings letters',
  size: ['small', 'medium'],
  async idle(g) {
    const me = g.me;
    if (!me.anchor || me.anchor.rest === 'lean') return;
    const friends = cast.filter(o => free(me, o)).sort((a, b) => Math.hypot(a.x - me.x, a.y - me.y) - Math.hypot(b.x - me.x, b.y - me.y));
    if (friends.length && may(g, 'medium', [friends[0]]) && hooks.playWith?.(me, [friends[0]], deliver)) return;   // the delivery takes over from here
    if (!may(g, 'big')) return quiet(g);
    standHere(me);
    await getMail(g);
  },
};
