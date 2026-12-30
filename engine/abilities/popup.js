// Popping up here and there, like a gopher in a lawn: it dives into the ground, the mound races a
// little way off and its head pops up out of a hole there. It looks this way and that, ducks back
// down, pops up somewhere else, and then comes all the way out and shakes off the dirt (see
// burrow.js). Only on something with room around it; if it sits there, it gets up first.

import { may, wait, animate, clamp, rand, chance, easeOut, easeInOut } from '../core.js';
import { insideMargin, setShape } from '../companion.js';
import { standHere } from '../acts.js';
import { baseOf } from '../travel.js';
import { props } from '../stage.js';
import { moundOf, diveIn, tunnel, popOut } from './burrow.js';

const PEEK = 0.5;                // how far it stays in the ground while it peeks out (up to its nose)

// Its head up out of a hole, a look around, and back down.
async function peek(g, mound) {
  const me = g.me, p = me.pose;
  Object.assign(mound, { x: me.x, y: me.y, rows: 2, crater: true });
  await animate(200, g, t => { me.sink = 1 - (1 - PEEK) * easeOut(t); mound.w = (me.shape.bw + 2) * Math.min(1, t * 2); });
  for (const e of chance(0.5) ? ['left', 'right'] : ['right', 'left', 'center']) { p.eyes = e; await wait(rand(380, 650), g); }
  p.eyes = 'closed';
  await wait(120, g);
  await animate(160, g, t => { me.sink = PEEK + (1 - PEEK) * t; mound.w = (me.shape.bw + 2) * (1 - t); });
  Object.assign(mound, { rows: 3, crater: false });
  p.eyes = 'center';
}

// It sinks into one hole, peers both ways over the rim, then comes back up.
async function quiet(g) {
  const me = g.me, p = me.pose;
  standHere(me);
  if (!me.anchor) return;
  setShape(me, 'normal', 'front');
  const { bw, bh, leg } = me.shapes.normal, mound = moundOf(me, { follows: true });
  const deep = (bh + leg - 9) / (bh + leg);
  Object.assign(mound, { rows: 2, crater: true, w: 0 });
  try {
    p.eyes = 'down';
    await animate(2200, g, t => {
      const k = easeInOut(t);
      me.sink = deep * k;
      mound.w = (bw + 3) * k;
    });
    p.eyes = 'left';
    await wait(1250, g);
    p.eyes = 'right';
    await wait(1250, g);
    p.eyes = 'center';
    await animate(2100, g, t => {
      const k = 1 - easeInOut(t);
      me.sink = deep * k;
      mound.w = (bw + 3) * k;
    });
  } finally {
    props.delete(mound);
    me.sink = 0;
    p.eyes = 'center';
  }
}

export default {
  label: 'Pops up',
  size: 'small',
  async idle(g) {
    if (!may(g, 'medium')) return quiet(g);
    const me = g.me, s = me.s, base = me.anchor && baseOf(me.anchor), q = base?.geom(), margin = Math.max(10 * s, insideMargin(me, s));
    if (!q || q.x2 - q.x1 < 2 * margin + 40 * s) return;                // no room here
    standHere(me);
    if (me.anchor.rest !== 'stand') return;                             // (up in the air)
    const lo = q.x1 + margin, hi = q.x2 - margin, home = me.x, mound = moundOf(me);
    me.moving = true;
    try {
      await diveIn(g, mound);
      // A peek on one side of where it was, then on the other, then back up near where it started.
      let dir = chance(0.5) ? 1 : -1;
      for (let k = 0; k < 2; k++) {
        let x = home + dir * rand(10, 17) * s;
        if (x < lo || x > hi) x = home - dir * rand(10, 17) * s;
        await tunnel(g, base, clamp(x, lo, hi), mound);
        await peek(g, mound);
        dir = -dir;
      }
      await tunnel(g, base, clamp(home + dir * rand(0, 5) * s, lo, hi), mound);
      await popOut(g, mound);
    } finally {
      props.delete(mound);
      Object.assign(me, { sink: 0, rot: 0, jump: 0, rotAround: 'feet', moving: false });
      const at = base.geom();
      if (at && me.anchor) me.anchor = { ...me.anchor, dx: me.x - at.x1 };   // it stays where it came up
    }
  },
};
