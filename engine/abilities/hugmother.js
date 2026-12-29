// Cupid and his mother (Aphrodite, Venus to the Romans). With her on screen and free, now and then he
// flies over to her: she sees him coming and opens her arms, and he flies into a hug at her cheek,
// both eyes shut, a big heart beating over them. She kisses his curls (a little heart, and he goes
// pink), he turns a happy loop in the air and shoots an arrow high up that bursts into a shower of
// her rose petals and little hearts over the two of them, and she hops for joy. Then he settles
// beside her. Without her he blows a kiss: he kisses his hand and blows, and a little heart floats
// off it, up and away.
//
// Playing with her needs the host's hooks.playWith (runtime/index.js), and only what every companion
// has (where it is, a pose, hopping, its tint), so it works whatever she wears.

import { clockNow } from '../clock.js';
import { may, easeInOut, wait, animate, lerp, rand, easeOut } from '../core.js';
import { cast, setShape, pulse, pointOf, fits } from '../companion.js';
import { travelTo } from '../travel.js';
import { hooks, standHere, happyHop } from '../acts.js';
import { gatherings } from '../activity.js';
import { props } from '../stage.js';
import { blendHex } from '../color.js';
import * as fx from '../particles.js';
import { free, beside } from './company.js';
import { heartProp, heartBurst, floatHeart, petals, petalsOf, heartColors } from './hearts.js';
import { lower, putAway } from './archery.js';
import { shootLove } from './lovearrow.js';
import { takeWing, flyAt, wingbeat } from './wingflight.js';

const AGAIN = 3 * 60000;         // on his own, at most one hug in this long (ms), at normal activity
const PINK = '#FF7FA0';

// Where his feet are when his face is beside hers, on her `side`, `gap` of his pixels between them
// (less than none: cheek to cheek).
function byHerFace(C, A, side, gap) {
  const top = A.bbox ? A.bbox.t : A.y - (A.shape.bh + A.shape.leg) * A.s, face = top + 6 * A.s;
  return { x: A.x + side * ((A.shape.bw / 2) * A.s + (C.shape.bw / 2 + gap) * C.s), y: face + (C.shapes.normal.leg + C.shapes.normal.bh - 5) * C.s };
}

// The hug, with his run token and hers.
export async function hug(gC, gA) {
  const C = gC.me, A = gA.me, s = C.s, pc = C.pose, pa = A.pose;
  standHere(A);
  const side = Math.sign(C.x - A.x) || 1, toHer = -side;
  let home = C.anchor, beat = null;
  try {
    // Up he goes and over to her; she sees him coming and opens her arms.
    home = takeWing(C);
    setShape(C, 'side', 'side', toHer);
    pc.eyes = toHer > 0 ? 'right' : 'left';
    const far = () => byHerFace(C, A, side, 10);
    await flyAt(gC, far, Math.max(500, Math.min(2200, Math.hypot(far().x - C.x, far().y - C.y) / s * 28)), { lift: 6 });
    setShape(A, 'normal', 'front');
    Object.assign(pa, { eyes: side > 0 ? 'right' : 'left', armL: 'reach', armR: 'reach' });
    await wait(400, gA);
    // Into a hug at her cheek, both eyes shut, a big heart over them.
    await flyAt(gC, () => byHerFace(C, A, side, -3), 320, { lift: 0 });
    Object.assign(pa, { eyes: 'closed', armL: side < 0 ? 'hold' : 'side', armR: side > 0 ? 'hold' : 'side' });
    pc.eyes = 'closed';
    pulse(A, 'squash');
    const over = () => ({ x: (A.x + C.x) / 2, y: (A.bbox ? A.bbox.t : A.y - 20 * s) - 5 * s });
    beat = heartProp(C, { ...over(), size: 2, beat: 340 });
    heartBurst(C, over().x, over().y + 4 * s, 5, 9);
    await animate(1100, gC, t => { Object.assign(beat, over()); if (Math.random() < 0.05) floatHeart(C, over().x + rand(-6, 6) * s, over().y + 4 * s, { size: 0 }); });
    props.delete(beat); beat = null;
    // She kisses his curls: a little heart there, and he goes pink.
    const curls = pointOf(C, [5, 1]);
    floatHeart(C, curls.x, curls.y, { size: 1 });
    const blush = c => (c[0] === '#' ? blendHex(c.slice(0, 7), PINK, 0.3) : c);
    C.tint = blush;
    await wait(500, gC);
    // A happy loop in the air...
    pa.eyes = side > 0 ? 'right' : 'left';
    Object.assign(pa, { armL: 'side', armR: 'side' });
    const c0 = { x: C.x, y: C.y - 5 * s };                   // (round a point over him, from the bottom)
    pc.eyes = 'center';
    await animate(800, gC, t => {
      const a = Math.PI / 2 + t * Math.PI * 2;
      C.x = c0.x + side * Math.cos(a) * 6 * s; C.y = c0.y + Math.sin(a) * 5 * s;
      if (Math.random() < 0.3) floatHeart(C, C.x, C.y - 8 * s, { size: 0, vy: -2, life: 600 });
    });
    if (C.tint === blush) C.tint = null;
    // ...and an arrow high up, that bursts into her rose petals and hearts over them both.
    const up = { x: (A.x + C.x) / 2 + side * 4 * s, y: Math.min(C.y, A.y) - 50 * s };
    const arrow = await shootLove(gC, () => up, { lift: 2, speed: 280, aim: 260 });
    props.delete(arrow);
    heartBurst(C, up.x, up.y, 8, 12);
    fx.star(up.x, up.y, 480);
    petals(C, up.x, up.y + 4 * s, 16, 14, petalsOf(A));
    pa.eyes = 'up';
    await lower(gC);
    await happyHop(gA, 2);
    pa.eyes = 'center';
  } finally {
    if (beat) props.delete(beat);
    putAway(C);
    wingbeat(C, false);
    C.tint = null;
    Object.assign(pa, { armL: 'side', armR: 'side', eyes: 'center' });
  }
  // He settles beside her (or back where he was).
  const by = A.anchor && beside(A, side), there = by && fits(C, by.ledge) ? by : home;
  if (there) await travelTo(there, gC, 'wingflight');
  setShape(C, 'normal', 'front');
}

// Alone, he blows a kiss: his hand to his lips, and a little heart floats off it, up and away.
async function blowKiss(g) {
  const me = g.me, p = me.pose, s = me.s;
  standHere(me);
  setShape(me, 'normal', 'front');
  let kiss = null;
  try {
    p.eyes = 'closed';
    await animate(260, g, t => { p.armR = lerp(0, -2.5, easeOut(t)); });
    const lips = () => pointOf(me, [5, 7]);
    kiss = heartProp(me, { ...lips(), size: 0 });
    await wait(400, g);
    // He blows: his hand opens out, and the heart floats off, growing, up and away.
    pulse(me, 'squash');
    p.eyes = 'up';
    const from = lips(), dir = me.face || 1;
    await animate(1300, g, t => {
      p.armR = lerp(-2.5, 1.6, easeOut(Math.min(1, t * 4)));
      kiss.x = from.x + dir * t * 14 * s + Math.sin(t * Math.PI * 3) * 2 * s;
      kiss.y = from.y - t * 26 * s;
      kiss.size = t < 0.35 ? 0 : 1;
      kiss.alpha = t > 0.7 ? (1 - t) / 0.3 : 1;
    });
  } finally {
    if (kiss) props.delete(kiss);
    Object.assign(p, { armR: 'side', eyes: 'center' });
  }
  await wait(200, g);
}

// He blows one kiss into his palm and smiles after the heart as it floats off.
async function quiet(g) {
  const me = g.me, p = me.pose;
  standHere(me);
  if (!me.anchor) return;
  setShape(me, 'normal', 'front');
  const kiss = heartProp(me, { size: 1, colors: heartColors(me, true), pixel: 1 });
  kiss.alpha = 0;
  const place = (up, out, alpha) => {
    const s = me.s, lips = pointOf(me, [5, 7]), dir = me.face;
    kiss.x = me.x + dir * (3 + out) * s;
    kiss.y = me.y + (Math.round((lips.y - me.y) / s) - 2 - up) * s;
    kiss.alpha = alpha;
  };
  try {
    p.eyes = 'closed';
    await animate(1000, g, t => { p.armR = lerp(0.3, -2.5, easeInOut(t)); });
    await animate(900, g, t => { place(0, 0, t); });
    p.eyes = 'up';
    await animate(2650, g, t => {
      p.armR = lerp(-2.5, 1.6, easeInOut(Math.min(1, t * 2)));
      place(Math.round(5 * t), Math.round(3 * t), 1);
    });
    await animate(1350, g, t => { place(5, 3, 1 - t); p.armR = lerp(1.6, 0.3, easeInOut(t)); });
    p.eyes = 'closed';
    await wait(950, g);
  } finally {
    props.delete(kiss);
    Object.assign(p, { armR: 'side', eyes: 'center' });
  }
}

export default {
  label: 'Hugs mother',
  size: ['small', 'big'],
  // Who it does this with (Show me brings her on screen when she isn't: runtime/showme.js).
  partners: ['aphrodite'],
  async idle(g) {
    const me = g.me;
    if (!me.anchor) return;
    // Not too often (or never, as the screen's pace for getting together says); asked to, always.
    const due = !me.idle || clockNow() - (me.huggedAt ?? -Infinity) > AGAIN * gatherings().wait;
    const mom = due && cast.find(o => o.design.id === 'aphrodite' && free(me, o));
    if (mom && hooks.playWith && may(g, 'big', [mom]) && hooks.playWith?.(me, [mom], ([gC, gA]) => hug(gC, gA))) { me.huggedAt = clockNow(); return; }   // together from here
    if (!may(g, 'medium')) return quiet(g);
    await blowKiss(g);
  },
};
