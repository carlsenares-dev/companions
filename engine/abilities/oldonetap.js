// Somebody taps a friend on the shoulder. Nobody there. And again, on the other side. The little one over there is looking at the sky.
// Then the friend is quicker, and what it's looking at is a feeler that has come up over the edge. The feeler waves.
//
// With nobody about it gets tapped on the shoulder itself. By itself.
//
// Friends need the host's hooks.playWith (runtime/index.js), and only what every companion has. tapped() is the scene with every run
// token, its own first, for the gallery.

import { clockNow } from '../clock.js';
import { wait, animate, easeOut, isCurrent, may } from '../core.js';
import { cast, setShape, pulse } from '../companion.js';
import { hooks, standHere } from '../acts.js';
import { gatherings } from '../activity.js';
import { props } from '../stage.js';
import { say } from '../speech.js';
import * as fx from '../particles.js';
import { free, sameSurface } from './company.js';
import { feeler, tipTo, slipAway, bubbles, upright } from './oldoneparts.js';
import { roomierSide } from './endsof.js';

const AGAIN = 7 * 60000;         // with a friend at most once in this long (ms), at normal activity, whichever of its moves it was
const NEAR = 70, CLOSE = 6;      // how far off a friend may stand, and how much room there has to be between them (its pixels)

const halfOf = o => o.shapes.normal.bw / 2 * o.s;
// A feeler comes up beside F on side `d` and taps it on the shoulder, `n` times: where its tip has to go for that (its pixels).
function beside(me, F, d) {
  const s = me.s, off = halfOf(F) / s + 4;
  return { f: feeler(me, () => ({ x: F.x + d * off * s, y: F.y }), { bend: d * 0.2, front: true }), up: Math.min(11, Math.max(4, (F.shapes.normal.bh + F.shapes.normal.leg) * F.s / s * 0.6)), away: d, touch: -d * 3.4 };
}
async function tap(g, F, { f, up, away, touch }, n = 2) {
  await tipTo(g, f, away, up, 380, easeOut);
  await wait(120, g);
  for (let k = 0; k < n; k++) { await tipTo(g, f, touch, up, 90); pulse(F, 'squash'); await tipTo(g, f, away, up, 110); }
}

export async function tapped([g, fF]) {
  const me = g.me, F = fF.me, p = me.pose, s = me.s, look = F.pose;
  standHere(me); standHere(F);
  if (!me.anchor || !F.anchor) return;
  const side = Math.sign(F.x - me.x) || 1, toF = side > 0 ? 'right' : 'left', toMe = side > 0 ? 'left' : 'right', out = [];
  const come = d => { const one = beside(me, F, d); out.push(one.f); return one; };
  try {
    setShape(me, 'normal', 'front');
    p.eyes = toF; await wait(500, g); p.eyes = 'center'; await wait(250, g);
    // One hand goes down behind the edge.
    me.rotAround = 'feet';
    await animate(520, g, t => { me.rot = -side * 0.12 * Math.sin(Math.PI * t); });
    me.rot = 0;
    bubbles(me, me.x - side * 5 * s, me.y, 3);
    const far = come(side);
    await tap(g, F, far);
    const gone = slipAway(g, far.f, 170);
    await wait(120, fF); look.eyes = toF; await gone;
    p.eyes = 'up';
    await wait(420, fF);
    await say(fF, '?', 450);
    const near = come(-side);
    await tap(g, F, near);
    slipAway(g, near.f, 170);
    await wait(120, fF); look.eyes = toMe;
    await wait(700, fF);
    p.eyes = toMe; await wait(300, g); p.eyes = 'up'; await wait(500, g);       // (such weather)
    // Once more. The friend only looks as if it looked away.
    look.eyes = 'center'; await wait(500, fF); look.eyes = 'closed'; await wait(200, fF);
    const third = come(side), { f } = third;
    await tipTo(g, f, third.away, third.up, 700);
    look.eyes = toF; pulse(F, 'stretch');
    await wait(160, fF); look.eyes = 'wide';
    f.curl = 0; await wait(900, g);                             // it keeps quite still
    p.eyes = toF; await wait(500, g);
    f.curl = 0.8;
    for (const dx of [2.5, -1, 2.5, -1, third.away]) await tipTo(g, f, dx, third.up + 1, 150);
    look.eyes = toF; await wait(300, fF);
    // Very well: up here.
    for (let k = 0; k < 2; k++) {
      const hop = animate(300, fF, t => { F.jump = 2.4 * F.s * 4 * t * (1 - t); });
      hop.catch(() => {});
      await tipTo(g, f, third.touch * 0.7, third.up + 3, 150);
      fx.star(F.x + side * (halfOf(F) + s), F.y - (third.up + 3) * s, 380);
      await tipTo(g, f, third.away, third.up, 150);
      await hop;
    }
    look.eyes = 'closed'; fx.heart(F.x, F.y - (F.shapes.normal.bh + F.shapes.normal.leg + 3) * F.s, F.s);
    await wait(400, g);
    slipAway(g, f, 260);
    look.eyes = toMe; await wait(300, fF);
    p.eyes = 'center'; await wait(200, g);
    await say(g, 'That was not me.', 1400);
  } finally {
    for (const f of out) props.delete(f);
    if (isCurrent(g)) upright(me);
    if (isCurrent(fF)) { F.jump = 0; look.eyes = 'center'; }
  }
}

async function alone(g) {
  const me = g.me, p = me.pose, out = [], come = d => { const one = beside(me, me, d); out.push(one.f); return one; };
  try {
    p.eyes = 'center'; await wait(500, g);
    const a = come(1);
    await tap(g, me, a);
    const gone = slipAway(g, a.f, 160);
    await wait(100, g); p.eyes = 'right'; await gone;
    await wait(700, g); p.eyes = 'center'; await wait(400, g);
    const b = come(-1);
    await tap(g, me, b);
    slipAway(g, b.f, 160);
    await wait(100, g); p.eyes = 'left'; await wait(700, g);
    p.eyes = 'center'; await wait(500, g);
    // Both at once.
    const l = come(-1), r = come(1);
    await Promise.all([tipTo(g, l.f, -1, 13, 600), tipTo(g, r.f, 1, 13, 600)]);
    p.eyes = 'right'; await wait(260, g); p.eyes = 'left'; await wait(200, g);
    p.eyes = 'wide'; p.variant = 'spread'; p.armL = p.armR = 2.6; pulse(me, 'stretch');
    await animate(360, g, t => { me.jump = 6 * me.s * 4 * t * (1 - t); });
    me.jump = 0; pulse(me, 'squash'); p.variant = null; p.armL = p.armR = 'side';
    await wait(500, g);
    for (const dx of [2, 0, 2, 0]) await Promise.all([tipTo(g, l.f, -dx, 13, 140), tipTo(g, r.f, dx, 13, 140)]);
    p.eyes = 'center'; await wait(300, g);
    await say(g, 'Oh. It is only me.', 1400);
    await Promise.all([slipAway(g, l.f, 260), slipAway(g, r.f, 260)]);
  } finally {
    for (const f of out) props.delete(f);
    if (isCurrent(g)) upright(me);
  }
}

// A single feeler sways beside him, strokes his shoulder and slips away.
async function quiet(g) {
  standHere(g.me);
  const { me } = g, { pose: p, target } = me, { eyes } = p;
  const d = roomierSide(me);
  const f = feeler(me, () => ({ x: me.x + d * 8 * me.s, y: me.y }), { front: true, bend: d * 0.15, curl: 0 });
  try {
    setShape(me, 'normal', 'front');
    await tipTo(g, f, d, 10, 1900);
    p.eyes = d > 0 ? 'right' : 'left';
    await tipTo(g, f, -d, 11, 1200);
    await tipTo(g, f, d, 10, 1200);
    await tipTo(g, f, -4 * d, 7, 1600);
    p.eyes = 'closed';
    await wait(750, g);
    await tipTo(g, f, -3 * d, 4, 1900);
    await tipTo(g, f, 0, -2, 1700);
  } finally {
    props.delete(f);
    p.eyes = eyes; me.target = target;
  }
}

export default {
  label: 'Shoulder tap',
  size: ['small', 'medium'],
  async idle(g) {
    if (!may(g, 'medium')) return quiet(g);
    const me = g.me;
    standHere(me);
    if (!me.anchor) return;
    setShape(me, 'normal', 'front');
    // A friend only now and then (as the screen's pace for getting together says); asked to (a Show me), whenever there is one.
    const due = !me.idle || clockNow() - (me.metAt ?? -Infinity) > AGAIN * gatherings().wait, off = o => Math.abs(o.x - me.x);
    const F = due && cast.filter(o => free(me, o) && sameSurface(me, o) && off(o) < NEAR * me.s && off(o) > halfOf(o) + (9 + CLOSE) * me.s).sort((a, b) => off(a) - off(b))[0];
    if (F && hooks.playWith?.(me, [F], tapped)) { me.metAt = clockNow(); return; }     // together from here
    await alone(g);
  },
};
