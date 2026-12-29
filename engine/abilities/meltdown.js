// Cats are liquid, and this one proves it: sitting there it goes soft, sinks into itself, wider and
// lower, until it's a puddle of fur with two ears and two eyes. The puddle laps about for a while,
// blinks, and then a cat rises out of it as if nothing had happened.
//
// melt() and rise() are for its other moves too (pourdown.js, bowlnap.js), as is furOf(), the colors
// of its fur in the skin it wears. The puddle is the design's "melt" look; without one it's itself, very wide and
// flat, its eyes shut (open ones may be higher than it is by then).

import { clockNow } from '../clock.js';
import { wait, animate, lerp, easeInOut, rand } from '../core.js';
import { setShape, snapShape, pulse } from '../companion.js';
import { standHere } from '../acts.js';
import { ownPart } from './anybody.js';

const LOW = 0.45;                // how far it sinks before it's a puddle, of its height

// Its fur: the coat, its shade, its markings.
export const furOf = me => ['@F', '@f', '@s'].map(k => me.look.color(k, 0, 0, clockNow()));

// This shape right now, and staying that way.
export function hold(me, bw, bh, leg = 0) {
  me.shape = { bw: Math.round(bw), bh: Math.round(bh), leg };
  me.target = { ...me.shape, view: 'front', face: me.face };
}

// Its puddle: how wide and high it is, how low it sinks before it turns into it, and the look it wears.
function puddleOf(me) {
  const art = ownPart(me.design.body.variants, 'melt')?.art, { bw, bh } = me.shapes.normal;
  if (art) return { w: art[0].length, h: art.length, low: bh * LOW, look: 'melt' };
  const h = Math.max(2, Math.round(bh * 0.35));
  return { w: Math.round(bw * 1.4), h, low: h, look: null };
}

// Into the puddle look at once.
export function puddle(me) {
  const q = puddleOf(me);
  me.view = 'front';
  Object.assign(me.pose, { variant: q.look, legs: 'none' });
  hold(me, q.w, q.h);
}

// It sinks into itself until it's a puddle.
export async function melt(g, ms = 900) {
  const me = g.me, p = me.pose, n = me.shapes.normal, q = puddleOf(me);
  setShape(me, 'normal', 'front');
  snapShape(me);
  p.eyes = 'closed';
  await animate(ms, g, t => {
    const u = easeInOut(t);
    if (u > 0.3) p.legs = 'none';
    hold(me, lerp(n.bw, q.w, u), lerp(n.bh, q.low, u), u > 0.3 ? 0 : n.leg);
  });
  puddle(me);
}

// Up out of the puddle: a cat again, a bit too tall for a moment.
export async function rise(g, ms = 650) {
  const me = g.me, p = me.pose, n = me.shapes.normal, q = puddleOf(me);
  Object.assign(p, { variant: null, eyes: 'closed' });
  await animate(ms, g, t => {
    const u = easeInOut(t);
    if (u > 0.7) p.legs = 'stand';
    hold(me, lerp(q.w, n.bw - 1, u), lerp(q.low, n.bh + 2, u), u > 0.7 ? n.leg : 0);
  });
  p.legs = 'stand';
  setShape(me, 'normal', 'front');
  await wait(180, g);
  pulse(me, 'squash');
  p.eyes = 'center';
}

export default {
  label: 'Melts',
  size: 'small',
  async idle(g) {
    const me = g.me, p = me.pose;
    standHere(me);
    if (!me.anchor) return;
    const q = puddleOf(me), x0 = me.x;
    try {
      await melt(g);
      // It laps about: a little wider and flatter, and back.
      await animate(rand(3200, 4800), g, (t, now = clockNow()) => {
        const k = Math.sin(now / 420);
        hold(me, q.w + (k > 0.3 ? 1 : 0), q.h - (k > 0.3 ? 1 : 0));
      });
      await rise(g);
      // As if nothing had happened.
      p.eyes = 'left'; await wait(500, g);
      p.eyes = 'right'; await wait(500, g);
      p.eyes = 'center';
    } finally {
      me.x = x0;
      Object.assign(p, { variant: null, legs: 'stand', eyes: 'center' });
      me.shape = { ...me.shapes.normal };
      setShape(me, 'normal', 'front');
    }
  },
};
