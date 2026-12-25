// Pulling pests under (Nessie): her head goes down until only her eyes look out of the water, and
// on she comes, very slowly at first. Her water reaches the pest and lifts it off its feet; there it
// bobs, and the eyes go under, too. Nothing happens for a moment. Then it's tugged, once, and pulled
// under with a glug, bubbles come up where it was, and she comes up looking innocent.
//
// In a duel the other one is too big to keep: she throws it back out of the water.

import { env, wait, animate, clamp, lerp, easeInOut, easeOut } from '../core.js';
import { clockNow } from '../clock.js';
import { setShape } from '../companion.js';
import { baseOf } from '../travel.js';
import { killMite } from '../acts.js';
import { props } from '../stage.js';
import { waterOf, splash } from './water.js';
import { apart, together, turnTo, headTo, thingsTo, upAgain, bubble, HALF, PEEK } from './lochparts.js';

const REACH = 10;                // how far in front of her middle her water reaches for it

// Too big to keep: out of the water it flies again.
async function thrown(g, mite, foe, x, y, dir) {
  const s = g.me.s;
  mite.ledge = null;                                          // (tumbling)
  splash(g.me, mite.x, g.me.y - 2 * s, waterOf(g.me), 1.2);
  foe.sink = 0;
  await animate(460, g, t => { mite.x = x + dir * 9 * s * t; mite.y = y - 12 * s * Math.sin(Math.PI * t); });
}

export default {
  label: 'Pulls pests under water',
  async attack(g, mite) {
    const me = g.me, p = me.pose, s = me.s, dir = Math.sign(mite.x - me.x) || me.face, foe = mite.foe || null;
    const base = me.anchor?.rest === 'stand' ? baseOf(me.anchor) : null;
    let loch = null, sunk = null;
    // What's pulled down is cut off at the edge, like all that's under her water.
    const draw = mite.draw, surface = mite.y;
    const cut = () => { if (!foe && draw) mite.draw = now => {
      const ctx = env.ctx;
      ctx.save(); ctx.beginPath(); ctx.rect(-1e5, -1e5, 2e5, surface + 1e5); ctx.clip();
      try { draw.call(mite, now); } finally { ctx.restore(); }
    }; };
    const down = k => {                                       // k: how far under it is, in her pixels
      if (foe) { if (mite.mode === 'held') { sunk = foe; foe.sink = clamp(k / (foe.shape.bh + foe.shape.leg), 0, 1); } } else mite.y = surface + k * s;
    };
    me.moving = true;
    try {
      await turnTo(g, dir);
      loch = apart(me, { pace: 1.6 });
      p.eyes = 'center';
      const humps = thingsTo(g, loch, 0, { ms: 300, gap: 90 });
      humps.catch(() => {});
      await headTo(g, PEEK, 460);
      await humps;
      // On she comes, slowly, then not so slowly.
      const x0 = me.x, near = (foe ? foe.shape.bw / 2 : 3) + 5;
      const goal = () => mite.x - dir * near * s, ms = clamp(Math.abs(goal() - x0) / (15 * s), 0.35, 1.6) * 1000;
      if (Math.abs(goal() - x0) > 3 * s) await animate(ms, g, t => { me.x = lerp(x0, goal(), t * t); });
      // Her water runs out under it, and it floats.
      const reach = REACH + (foe ? foe.shape.bw : 4), x = mite.x, face = mite.face;
      if (!foe) mite.ledge = null;
      const afloat = clockNow(), bob = () => { mite.x = x + 0.6 * s * Math.sin((clockNow() - afloat) / 330); down(1 + 0.6 * Math.sin((clockNow() - afloat) / 210)); };
      cut();
      await animate(420, g, t => { loch.fore = lerp(HALF, reach, easeOut(t)); if (t > 0.4) bob(); });
      p.eyes = 'down';
      const x1 = me.x;
      await animate(320, g, t => { me.sink = lerp(me.sink, 1, t); bob(); });
      await animate(520, g, t => { me.x = lerp(x1, x, easeInOut(t)); loch.x = x1; bob(); if (!foe) mite.face = t < 0.4 ? -face : face; });
      bubble(me, 0, 2);
      // One tug...
      await animate(260, g, t => { down(1 + 2.5 * Math.sin(Math.PI * t)); });
      await animate(240, g, () => bob());
      // ...and under it goes.
      const deep = foe ? foe.shape.bh + foe.shape.leg : 9;
      await animate(foe ? 300 : 220, g, t => { down(1 + deep * t * t); });
      splash(me, x, me.y - 2 * s, waterOf(me), 0.8);
      const back = me.x, home = t => { me.x = lerp(back, x1, easeInOut(t)); loch.fore = lerp(reach, HALF, t); };
      if (foe) {
        const caught = mite.mode === 'held';
        mite.hit = 1;
        bubble(me, 0, 5);
        await animate(300, g, home);
        loch.x = null;
        mite.hit = 0;
        const flight = caught ? thrown(g, mite, foe, x, surface, dir) : wait(100, g);
        flight.catch(() => {});                               // awaited below; cut short, it just stops
        await upAgain(g, loch, { peek: 0 });
        await flight;
      } else {
        mite.alpha = 0;
        killMite(mite);
        props.delete(mite);
        for (let i = 0; i < 3; i++) { bubble(me, 0, 3 - i); await wait(230, g); }
        // Up she comes. Who, her?
        await animate(420, g, home);
        loch.x = null;
        await upAgain(g, loch, { peek: 500 });
      }
      if (!foe) { p.eyes = 'up'; await wait(420, g); }
      p.eyes = 'center';
    } finally {
      if (sunk) sunk.sink = 0;
      if (!foe && draw) mite.draw = draw;
      together(me, loch);
      me.moving = false;
      const q = base?.geom();
      if (q && me.anchor) me.anchor = { ...me.anchor, dx: me.x - q.x1 };   // she stays where she came up
    }
    setShape(me, 'normal', 'front');
    await wait(160, g);
  },
};
