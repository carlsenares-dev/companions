// Its tears heal, as the old stories say: now and then it flies over to a friend on screen and
// hovers over it, looking down fondly, and a tear of light rolls from its eye and falls on it. A
// sparkle of healing rises round the friend, who shuts its eyes happily and gives a little hop, and
// the phoenix flies back to where it was.
//
// It needs a friend who is free (hooks.playWith); with nobody about, it doesn't.

import { clockNow } from '../clock.js';
import { env, clamp, lerp, rand, pick, animate } from '../core.js';
import { cast, setShape, pulse, spotPoint, pointOf } from '../companion.js';
import { props } from '../stage.js';
import { blit } from '../pixels.js';
import * as fx from '../particles.js';
import { hooks, happyHop } from '../acts.js';
import { fireOf } from './fire.js';
import { takeOff, flyTo, beat, touchDown } from './firewings.js';
import { haloProp } from './beacon.js';

const AROUND = 200;              // how far away a friend can be, its pixels
const HEAL = ['#FFFFFF', '#FFF3B0', '#FFE27A', '#B8F5C8'];
const TEAR = ['#FFFFFF', '#CFF4FF', '#8FDFFF'];

// The top of a companion's head, as last drawn (or about where it would be).
const headTop = o => (o.bbox ? { x: (o.bbox.l + o.bbox.r) / 2, y: o.bbox.t } : { x: o.x, y: o.y - (o.shape.bh + o.shape.leg) * o.s });

// A tear as a prop, drawn in front of everyone: a little glowing drop at (x, y).
function tearProp(me) {
  const t = { kind: 'tear', owner: me, x: 0, y: 0, alpha: 1 };
  t.drawFront = now => blit([[0, -1, TEAR[0]], [0, 0, TEAR[1]], [0, 1, TEAR[2]], [-1, 1, TEAR[1]], [1, 1, TEAR[1]], [0, 2, TEAR[2]]],
    t.x - me.s / 2, t.y, Math.max(1, Math.round(me.s * 0.8)), now, null);
  props.add(t);
  return t;
}

// Its friend's sparkle of healing: little lights rising round it, stars and a heart.
function healing(me, o) {
  const s = me.s, top = headTop(o), h = (o.shape.bh + o.shape.leg) * o.s;
  for (let k = 0; k < 22; k++) fx.emit({ kind: 'square', x: o.x + rand(-8, 8) * s, y: o.y - rand(0, h), vx: rand(-1.5, 1.5) * s, vy: -rand(6, 12) * s,
    life: rand(600, 1000), size: rand(0.4, 0.7), color: pick(HEAL), shrink: true, fade: 0.95 });
  for (let k = 0; k < 3; k++) fx.star(top.x + rand(-7, 7) * s, top.y - rand(0, 6) * s, 500 + k * 160);
  fx.heart(top.x, top.y - 3 * s, s);
}

// The phoenix (gP) and its friend (gF), together.
export async function weepOver(gP, gF) {
  const me = gP.me, o = gF.me, s = me.s, p = me.pose, fire = fireOf(me), home = { x: me.x, y: me.y };
  const back = () => (me.anchor && spotPoint(me, me.anchor)) || home;
  o.pose.eyes = o.x < me.x ? 'right' : 'left';
  const side = Math.sign(me.x - o.x) || 1;
  const over = () => { const q = headTop(o); return { x: q.x + side * 4 * s, y: Math.max(16 * s, q.y - 6 * s) }; };
  let tear = null, glow = null;
  me.moving = true;
  try {
    // Over to it, and it hovers there, looking down fondly.
    await takeOff(gP, -side, fire);
    await flyTo(gP, over, clamp(Math.hypot(over().x - me.x, over().y - me.y) / (50 * s), 0.6, 2) * 1000, fire);
    setShape(me, 'side', 'side', -side);
    o.pose.eyes = 'up';
    await animate(700, gP, () => { Object.assign(me, over()); beat(me, clockNow()); });
    // A tear of light rolls from its eye and falls on the friend.
    const eye = me.design.body.side.eyes[0];
    tear = tearProp(me);
    let from = pointOf(me, [eye[0], eye[1] + 1]);
    await animate(450, gP, t => { Object.assign(me, over()); beat(me, clockNow()); from = pointOf(me, [eye[0], eye[1] + 1]); Object.assign(tear, { x: from.x, y: from.y + t * s }); });
    const y0 = tear.y;
    await animate(520, gP, t => {
      Object.assign(me, over()); beat(me, clockNow());
      const q = headTop(o);
      tear.x = lerp(from.x, q.x, t); tear.y = lerp(y0, q.y, t * t);
    });
    props.delete(tear); tear = null;
    healing(me, o);
    glow = haloProp(me, HEAL.slice(0, 3), o.x, o.y - (o.shape.bh + o.shape.leg) * o.s / 2, 12);
    o.pose.eyes = 'closed';
    if (o.view === 'front') pulse(o, 'stretch');
    const hop = happyHop(gF, 1);
    hop.catch(() => {});
    await animate(1100, gP, t => {
      Object.assign(me, over()); beat(me, clockNow());
      glow.glow = Math.sin(Math.PI * t); glow.x = o.x; glow.y = o.y - o.jump - (o.shape.bh + o.shape.leg) * o.s / 2;
    });
    await hop;
    props.delete(glow); glow = null;
    o.pose.eyes = 'center';
    // Back to where it was.
    await flyTo(gP, back, clamp(Math.hypot(back().x - me.x, back().y - me.y) / (50 * s), 0.6, 2) * 1000, fire);
    Object.assign(me, back());
    await touchDown(gP, fire);
  } finally {
    if (tear) props.delete(tear);
    if (glow) props.delete(glow);
    Object.assign(p, { variant: null, legs: 'stand' });
    Object.assign(me, { bob: 0, moving: false });
    o.pose.eyes = 'center';
  }
}

export default {
  label: 'Healing tears',
  size: [null, 'medium'],
  async idle(g) {
    const me = g.me, s = me.s;
    const near = cast.filter(o => o !== me && o.alpha > 0 && o.anchor && !o.sleeping && !o.held && !o.atHome && !o.evil
      && Math.hypot(o.x - me.x, o.y - me.y) < AROUND * s && o.y > 20 * env.S);
    if (!near.length) return;
    const friend = near.reduce((a, b) => (Math.hypot(a.x - me.x, a.y - me.y) < Math.hypot(b.x - me.x, b.y - me.y) ? a : b));
    hooks.playWith?.(me, [friend], ([gP, gF]) => weepOver(gP, gF));
  },
};
