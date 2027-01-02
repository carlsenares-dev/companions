// Making itself useful (Clippy). It looks like you're standing! So it bends into a stool, a friend climbs up, and that's
// very comfortable, only the wire gives: slowly, slowly, all the way down to the ground. They look at each other. And
// then it springs back, and up goes the friend, once round in the air, and comes down where it stood before.
//
// With nobody about it's a stool all the same, and looks to the left and to the right for somebody who'd like to sit
// down. A small bird would. It keeps very still.
//
// The friend needs the host's hooks.playWith (runtime/index.js), and only what every companion has (its eyes, a turn
// of its whole drawing). seated() is the meeting with both run tokens (Clippy's first). The stool is its design's
// "stool", "sagging" and "flat" looks.

import { clockNow } from '../clock.js';
import { wait, animate, chance, easeInOut, easeOut, isCurrent } from '../core.js';
import { cast, setShape, snapShape, pulse } from '../companion.js';
import { travelTo } from '../travel.js';
import { hooks, standHere } from '../acts.js';
import { gatherings } from '../activity.js';
import { props } from '../stage.js';
import { say } from '../speech.js';
import * as fx from '../particles.js';
import { birdVisit } from './birds.js';
import { raiseBrows } from './brows.js';
import { free, beside, sameSurface } from './company.js';
import { sizeTo } from './glyphlooks.js';
import { rearrange } from './lookalikes.js';
import { footing } from './footing.js';

const AGAIN = 4 * 60000;         // a friend at most once in this long (ms), at normal activity
const NEAR = 120;                // how far it goes for one (its pixels)
const WIDE = 20;                 // whoever is wider than this doesn't fit on it
const SPARKS = ['#FFFFFF', '#CCCCFF', '#9999CC'];
// How it gives: which look, and how high it is then (rows).
const GIVES = [['stool', 11], ['stool', 10], ['sagging', 9], ['sagging', 8], ['flat', 7]];

// A stool that high, at once.
function stoolAt(me, look, rows) {
  me.pose.variant = look;
  sizeTo(me, me.design.body.variants[look].art[0].length, rows);
}
async function toStool(g) {
  const me = g.me, art = me.design.body.variants.stool.art;
  me.pose.eyes = 'center';
  await rearrange(g, () => stoolAt(me, 'stool', art.length), 440);
  fx.star(me.x + 5 * me.s, me.y - (art.length + 1) * me.s, 420);
}
// Back into a paperclip with a jerk.
function springBack(me) {
  me.pose.variant = null;
  setShape(me, 'normal', 'front'); snapShape(me);
  pulse(me, 'stretch');
  me.pose.eyes = 'wide';
  fx.burst(me.x, me.y - 8 * me.s, me.s, SPARKS, 14, 13, 0, 440);
}
const putBack = me => {
  Object.assign(me.pose, { variant: null, eyes: 'center' });
  me.jump = 0;
  setShape(me, 'normal', 'front'); snapShape(me);
};

export async function seated([g, gF]) {
  const me = g.me, F = gF.me, p = me.pose, f = F.pose, s = me.s;
  standHere(me); standHere(F);
  if (!me.anchor || !F.anchor) return;
  await travelTo(beside(F, Math.sign(me.x - F.x) || 1, me, me.design.body.variants.stool.art[0].length), g);
  if (!sameSurface(me, F)) return;
  const stood = footing(F), dir = Math.sign(F.x - me.x) || 1, toward = dir > 0 ? 'right' : 'left', back = dir > 0 ? 'left' : 'right';
  // Up on it, k of the way there from where it stood.
  const seat = () => me.shape.bh * s, over = k => stood.by((me.x - stood.at().x) * k);
  try {
    setShape(me, 'normal', 'front'); setShape(F, 'normal', 'front');
    p.eyes = toward; f.eyes = back;
    await raiseBrows(g, 260);
    await say(g, "It looks like you're standing.", 1300);
    await toStool(g);
    p.eyes = toward;
    f.eyes = 'wide';
    await wait(420, g);
    f.eyes = back;
    await wait(300, g);
    // Up it gets.
    pulse(F, 'squash');
    await wait(110, g);
    F.steady = true;
    await animate(430, g, t => { over(t); F.jump = seat() * t + 4 * 6 * s * t * (1 - t); });
    pulse(F, 'squash');
    f.eyes = 'closed'; p.eyes = 'up';
    const sits = () => { over(1); F.jump = seat(); };
    sits();
    await wait(850, g);
    // The wire gives.
    p.eyes = 'wide';
    for (const [k, [look, rows]] of GIVES.entries()) {
      stoolAt(me, look, rows); sits();
      fx.burst(me.x + (k % 2 ? 6 : -6) * s, me.y - rows * s, s, ['#CCCCFF'], 2, 5, 0, 200);
      if (k === 1) f.eyes = 'center';
      if (k === 2) f.eyes = 'down';
      await wait([420, 300, 360, 220, 260][k], g);
    }
    // They look at each other.
    p.eyes = 'up'; f.eyes = 'down';
    await wait(780, g);
    f.eyes = 'center'; p.eyes = 'center';
    await wait(620, g);
    f.eyes = 'down'; p.eyes = 'up';
    await wait(420, g);
    p.eyes = 'closed';
    await wait(260, g);
    // Boing.
    const low = F.jump;
    springBack(me);
    f.eyes = 'wide';
    F.rotAround = 'center';
    await animate(900, g, t => {
      over(1 - easeInOut(t)); F.jump = low * (1 - t) + 4 * 26 * s * t * (1 - t); F.rot = dir * 2 * Math.PI * easeInOut(t);
      p.eyes = t < 0.65 ? 'up' : toward;
    });
    Object.assign(F, { jump: 0, rot: 0, rotAround: 'feet', steady: false });
    pulse(F, 'squash');
    fx.burst(F.x, F.y, F.s, ['#EDE7DF', '#D8CFC2'], 7, 6, 0, 300);
    await wait(420, g);
    f.eyes = back;
    await raiseBrows(g, 420);
    f.eyes = 'closed';
    fx.heart(F.x, F.y - (F.shape.bh + F.shape.leg + 2) * F.s, s);
    await animate(440, g, t => { F.jump = Math.abs(Math.sin(t * Math.PI * 2)) * 2 * s; });
    F.jump = 0;
    await wait(400, g);
  } finally {
    if (isCurrent(g)) putBack(me);
    if (isCurrent(gF)) { stood.by(0); Object.assign(F, { jump: 0, rot: 0, rotAround: 'feet', steady: false }); f.eyes = 'center'; }
  }
}

// By itself: a stool, and who might like it.
async function vacant(g) {
  const me = g.me, p = me.pose, s = me.s;
  let bird = null;
  try {
    await toStool(g);
    for (const [eyes, ms] of [['left', 620], ['right', 620], ['left', 380], ['down', 760]]) { p.eyes = eyes; await wait(ms, g); }
    const side = chance(0.5) ? 1 : -1, came = clockNow();
    bird = birdVisit(me, () => ({ x: me.x + 2 * s, y: me.y - (me.shape.bh + 0.5) * s }), { stay: 2900, from: side });
    await wait(500, g);
    p.eyes = side > 0 ? 'right' : 'left';
    await wait(700, g);
    p.eyes = 'up';
    await wait(300, g);
    // Even that is almost too much for it.
    stoolAt(me, 'stool', 11);
    p.eyes = 'wide';
    await wait(520, g);
    p.eyes = 'up';
    await wait(520, g);
    p.eyes = 'closed';
    fx.heart(me.x - 6 * s, me.y - 12 * s, s);
    while (!bird.gone && clockNow() - came < 5200) {
      if (clockNow() - came > 4000) p.eyes = side > 0 ? 'right' : 'left';
      await wait(120, g);
    }
    p.eyes = 'closed';
    await wait(240, g);
    springBack(me);
    await animate(300, g, t => { me.jump = 4 * 4 * s * t * (1 - t); });
    me.jump = 0;
    await wait(200, g);
    p.eyes = 'center';
    await raiseBrows(g, 520);
  } finally {
    if (bird) props.delete(bird);
    if (isCurrent(g)) putBack(me);
  }
}

export default {
  label: 'Becomes chair',
  size: ['medium', 'big'],
  async idle(g) {
    const me = g.me;
    standHere(me);
    if (!me.anchor || !me.design.body.variants?.stool) return;
    // A friend only now and then (less often, or never, as the screen's pace for getting together says); asked to
    // (a Show me), whenever one is about.
    const due = !me.idle || clockNow() - (me.satOnAt ?? -Infinity) > AGAIN * gatherings().wait;
    const friend = due && chance(me.idle ? 0.6 : 1) ? cast.filter(o => free(me, o) && o.s <= me.s && o.shapes.normal.bw <= WIDE && Math.hypot(o.x - me.x, o.y - me.y) < NEAR * me.s && beside(o, 1, me))
      .sort((a, b) => Math.abs(a.x - me.x) - Math.abs(b.x - me.x))[0] : null;
    if (friend && hooks.playWith?.(me, [friend], seated)) { me.satOnAt = clockNow(); return; }      // together from here
    await vacant(g);
  },
};
