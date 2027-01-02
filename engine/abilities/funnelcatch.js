// The Tin Woodman against a pest. He raises the axe, as one does. He can't. It has six legs and a face. So he puts his funnel over it
// instead, which would be a fine prison if a funnel didn't have a hole at the top: out it shoots, and the funnel flies back onto his head.
// He is so sorry that he weeps, and now his jaw has rusted shut again.
// (In a duel the funnel comes down on the other one's head, clonk, and back to him. When nobody is there any more, it falls on the ground.)

import { animate, clamp, easeInOut, easeOut, isCurrent, lerp, wait } from '../core.js';
import { setShape } from '../companion.js';
import { killMite } from '../acts.js';
import { topOf } from '../pests.js';
import { props } from '../stage.js';
import * as fx from '../particles.js';
import { baseOf } from '../travel.js';
import { surfaceBelow } from '../world.js';
import { placeOn } from './footing.js';
import { BARE, HEAD, funnelProp, hasFunnel, rust, shoulder, squeaks, tear } from './tinparts.js';

const TIN = ['#DCE6F2', '#A9BCD4', '#7C93AD'];
const AFTER = 10;                                // how far it goes after somebody who moves while it is in the air (his pixels)
// From a to b ({ x, y }) in a high arc, k of the way.
const arc = (a, b, high, k) => ({ x: lerp(a.x, b.x, k), y: lerp(a.y, b.y, k) - high * 4 * k * (1 - k) });
// Whether it is over that one (the other one of a duel) with the middle of its rim at q: on its head, or further down over it.
function over(q, foe, s) {
  const feet = foe.y - foe.jump, head = feet - (foe.shape.bh + foe.shape.leg) * foe.s;
  return Math.abs(q.x - foe.x) < Math.max(6 * s, foe.shape.bw / 2 * foe.s) && q.y > head - 2 * s && q.y - 5 * s < feet;
}

export default {
  label: 'Under the funnel',
  range: 'far',
  async attack(g, mite) {
    const me = g.me, p = me.pose, s = me.s, quick = !!mite.foe, way = Math.sign(mite.x - me.x) || me.face || 1, look = way > 0 ? 'right' : 'left';
    let funnel = null;
    const head = () => ({ x: me.x, y: me.y - me.jump + HEAD * s });
    try {
      setShape(me, 'normal', 'front');
      // The axe. No.
      p.eyes = look;
      await animate(quick ? 150 : 320, g, t => { p.armR = 2.5 * easeOut(t); });
      if (!quick) {
        await animate(520, g, t => { p.armR = 2.5 + 0.1 * Math.sin(t * 10 * Math.PI); });
        p.eyes = 'closed';
        await wait(300, g);
      } else await wait(90, g);
      await animate(quick ? 130 : 360, g, t => { p.armR = 2.5 * (1 - easeInOut(t)); });
      p.armR = 'side';
      // The funnel, then. (With another hat on he has one behind his back.)
      p.armL = 'up'; p.eyes = look;
      await wait(quick ? 70 : 200, g);
      // Over it goes, and down on it.
      let q = head(), land, far;
      const on = spot => (spot ? baseOf(spot) : null), under = () => on(mite.foe?.anchor) ?? on(me.anchor);
      const rim = () => { const top = topOf(mite), { foe } = mite; return { x: top.x, y: foe ? foe.y - (mite.mode === 'off' ? 0 : foe.jump) - top.h + s : (mite.y ?? me.y) - s }; };
      for (;;) {
        funnel = funnelProp(me);
        if (hasFunnel(me)) p.variant = BARE;
        // (Where it comes down goes along with what they stand on, and after the other one of a duel, as far as a throw can.)
        const aim = rim(), there = placeOn(under(), aim.x, aim.y);
        let dx = 0, dy = 0;
        land = () => {
          const at = there(), to = rim();
          if (quick && Math.hypot(to.x - at.x, to.y - at.y) <= AFTER * s) { dx = to.x - at.x; dy = to.y - at.y; }
          return { x: at.x + dx, y: at.y + dy };
        };
        far = Math.abs(aim.x - me.x) / s;
        funnel.at = () => q;
        await animate(clamp(260 + far * 9, 300, 620), g, t => { q = arc(head(), land(), 9 * s, t * (0.65 + 0.35 * t)); funnel.angle = way * 2 * Math.PI * easeInOut(t); });
        if (quick || funnel.shows) break;
        // (He was given another hat meanwhile, and his is gone. So he takes the one he has behind his back.)
        props.delete(funnel);
        p.variant = null;
        await wait(200, g);
      }
      funnel.angle = 0; q = land();
      p.armL = 'side';
      const hits = quick && funnel.shows && mite.mode !== 'off' && over(q, mite.foe, s);
      if (quick && !hits) {
        // Nobody there: down it goes, clonk, on the ground.
        mite.freeze?.({ ...q });
        const below = surfaceBelow(q.x, q.y), ground = placeOn(below.ledge, q.x, below.g.y), high = Math.max(0, below.g.y - q.y);
        await animate(clamp(Math.sqrt(high / s) * 45, 60, 240), g, t => { const on = ground(); q = { x: on.x, y: on.y - high * (1 - t * t) }; funnel.angle = way * 0.5 * t; });
        killMite(mite);
        land = ground;
        if (funnel.shows) {
          fx.burst(q.x, q.y, s, TIN, 5, 6, 18, 300);
          await animate(160, g, t => { funnel.angle = way * 0.5 * (1 - t); q = { ...land(), y: land().y - 2.5 * s * Math.sin(Math.PI * t) }; });
        }
      } else if (quick) {
        land = placeOn(under(), q.x, q.y);               // (here it has come down, whatever becomes of who it is on)
        killMite(mite);
        fx.star(q.x, q.y - 3 * s, 460);
        fx.burst(q.x, q.y, s, TIN, 8, 9, 24, 380);
        await animate(200, g, t => { funnel.angle = 0.3 * Math.sin(t * 4 * Math.PI) * (1 - t); });
      } else {
        // Got it! It rattles about in there...
        fx.burst(q.x, q.y, s, TIN, 5, 5, 16, 300);
        mite.still = true; mite.alpha = 0;
        p.eyes = 'center';
        await animate(760, g, t => { funnel.angle = 0.16 * Math.sin(t * 12 * Math.PI); const on = land(); q = { x: on.x, y: on.y - Math.round(Math.abs(Math.sin(t * 6 * Math.PI))) * s }; });
        funnel.at = land; funnel.angle = 0;
        p.eyes = look;
        await wait(200, g);
        // ...and out of the top.
        const { colors } = mite, { x, y } = land(), up = y - 6 * s;
        mite.alive = false; props.delete(mite);
        fx.burst(x, up, s, colors, 9, 10, 34, 620);
        fx.emit({ kind: 'square', x, y: up, vx: way * 30 * s, vy: -95 * s, g: 40 * s, life: 900, size: 2.2, color: colors[0], fade: 0.9 });
        fx.puff(x, up, s);
        p.eyes = 'wide';
      }
      // It flies back to where it belongs.
      funnel.at = () => q;
      if (funnel.shows) await animate(clamp(260 + far * 9, 320, 620), g, t => { q = arc(land(), head(), 12 * s, t); funnel.angle = -way * 2 * Math.PI * easeInOut(t); });
      props.delete(funnel);
      p.variant = null;
      me.rot = 0;
      await animate(120, g, t => { me.rot = -way * 0.05 * Math.sin(Math.PI * t); });
      // The poor thing.
      p.eyes = 'down';
      tear(me, 0);
      await wait(quick ? 120 : 340, g);
      tear(me, 1);
      if (!quick) {
        await wait(460, g);
        rust(me, 1);
        p.eyes = 'wide';
        for (const turn of [-1, 1]) {
          squeaks(me, me.x + turn * 5 * s, me.y - 8 * s);
          await animate(150, g, t => { me.rot = turn * 0.05 * Math.sin(Math.PI * t); });
          await wait(160, g);
        }
        // He wipes it off.
        p.armL = 'reach'; p.eyes = 'closed';
        await wait(320, g);
        rust(me, 0);
        p.armL = 'side';
      }
      p.eyes = 'center';
      await wait(quick ? 60 : 200, g);
    } finally {
      props.delete(funnel);
      rust(me, 0);
      shoulder(me);
      p.variant = null; p.armL = 'side';
      if (isCurrent(g)) { me.rot = 0; p.eyes = 'center'; setShape(me, 'normal', 'front'); }
    }
  },
};
