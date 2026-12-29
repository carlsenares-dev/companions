// A claw pinch, like a crab's (Ferris): it scuttles sideways up to the pest, still facing
// you, crouches a little and brings the claw on that side down onto it in a big arc, twice, with a
// little lunge: the first pinch knocks it back, the second finishes it. The claw is a block arm
// turning at the shoulder from where it rests (a crab's are raised: "rest" in its arms), so it
// keeps its shape all the way.

import { tick, wait, animate, clamp } from '../core.js';
import { setShape } from '../companion.js';
import * as fx from '../particles.js';
import { killMite, miteTo } from '../acts.js';
import { walkOn, baseOf } from '../travel.js';

const SNIP = ['#FFFFFF', '#FFE38A'];   // and a bit of the pest's own color
const CROUCH = 1;                 // how much lower it gets for the pinch (its pixels)
const LUNGE = 1.5;                // how far it leans in with each pinch (its pixels)

// Where its claw comes down: the angle (out from hanging down) that puts the middle of the claw's
// tip on the pest's back (`back` of its pixels above the ground) while it crouches, and how far out
// from its middle that is.
function strike(me, back) {
  const sh = me.shapes.normal, arms = me.design.body.arms, w = arms.width || 2, n = arms.length || 4;
  const leg = Math.max(0, sh.leg - CROUCH);
  const up = leg + sh.bh - arms.row - w / 2, r = n - w / 2 - 0.5;    // the shoulder's height, the claw's reach
  const angle = Math.acos(clamp((up - back) / r, -0.7, 1));          // (above its shoulder for a big one)
  return { angle, leg, out: sh.bw / 2 + w / 2 + r * Math.sin(angle) + 1 };
}

// The claw's tip on screen (the middle of its arm's last row), from its last drawing.
function tipOf(me, arm) {
  const h = me.rig?.hand[arm];
  return h ? { x: me.x + (h[0] + 0.5) * me.s, y: me.y + (h[1] + 0.5) * me.s } : { x: me.x, y: me.y - 2 * me.s };
}

export default {
  label: 'Claw pinch',
  async attack(g, mite) {
    const me = g.me, s = me.s, p = me.pose, dir = Math.sign(mite.x - me.x) || 1;
    const arm = dir > 0 ? 'R' : 'L', key = 'arm' + arm, arms = me.design.body.arms || {};
    const rest = typeof arms.rest === 'number' ? arms.rest : 0, aim = strike(me, mite.back * mite.s / s), reach = aim.out * s;
    const base = me.anchor?.rest === 'stand' ? baseOf(me.anchor) : null, geo = base?.geom();
    me.moving = true;
    try {
      // Sideways up to it as it comes too: they meet where its claw comes down.
      if (geo) {
        const x = clamp((me.x + mite.x) / 2 - dir * reach / 2, geo.x1 + 6 * s, geo.x2 - 6 * s);
        miteTo(g, mite, x + dir * reach, 520).catch(() => {});
        me.hurry = true;
        try { await walkOn(base, x, g); } finally { me.hurry = false; }
      }
      p.eyes = dir > 0 ? 'right' : 'left';
      me.target = { ...me.shapes.normal, leg: aim.leg, view: 'front', face: me.face };   // a little crouch
      await wait(160, g);
      let x0 = me.x;
      for (let k = 0; k < 2 && mite.alive; k++) {
        // The claw comes down on it in an arc, fast, as it leans in.
        await animate(130, g, t => { p[key] = rest + (aim.angle - rest) * t * t; me.x = x0 + dir * LUNGE * s * t; });
        await tick(g);                                       // drawn once, so the tip is where it hit
        const tip = tipOf(me, arm);
        for (const side of [-1, 1]) fx.emit({ kind: 'square', x: tip.x + side * 2 * s, y: tip.y, vx: -side * 14 * s, life: 140, size: 0.6, color: '#FFFFFF', fade: 1 });
        mite.hit = 1;
        fx.burst(mite.x, mite.y - 2 * s, s, [...SNIP, mite.colors[0]], 6, 7, 30, 280);
        await wait(110, g);
        if (k === 0) await miteTo(g, mite, mite.x + dir * 5 * s, 150);   // knocked back
        else killMite(mite);
        mite.hit = 0;
        // And back up.
        await animate(190, g, t => { p[key] = aim.angle + (rest - aim.angle) * t; me.x = x0 + dir * LUNGE * s * (1 - t); });
        p[key] = 'side';
        if (k === 0 && mite.alive) {
          if (mite.foe) {
            // A pest comes back. Ferris has to scuttle after a fighter, on the same ledge and only a short way.
            const q = base?.geom(), distance = dir * (mite.x - me.x) - reach;
            if (!q || !mite.connected || !mite.foe.anchor || baseOf(mite.foe.anchor).id !== base.id || distance > 32 * s) break;
            if (distance > 0) {
              me.hurry = true;
              try { await walkOn(base, clamp(me.x + dir * distance, q.x1 + reach, q.x2 - reach), g); }
              finally { me.hurry = false; }
            }
            if (!mite.nearby || dir * (mite.x - me.x) <= 0) break;
            x0 = me.x;
            p.eyes = dir > 0 ? 'right' : 'left';
            mite.follow = true;                              // keep checking until the claw comes down
          } else { await wait(150, g); await miteTo(g, mite, x0 + dir * reach, 260); }
        }
      }
    } finally {
      me.moving = false;
      p[key] = 'side';
      if (mite.foe) { p.legs = 'stand'; me.bob = 0; }
      const q = base?.geom();
      if (q && me.anchor) me.anchor = { ...me.anchor, dx: me.x - q.x1 };   // it stays where it fought
    }
    setShape(me, 'normal', 'front');
    p.eyes = 'center';
    await wait(150, g);
  },
};
