// The Scarecrow against a pest. He makes himself as terrible as he can, which is his job. Nobody minds. The pest even comes nearer. So he
// lets go of all he is stuffed with, and buries it under a haystack. Then he hasn't a stalk left to stand up with, until it all
// comes back into him.
// (In a duel it comes down on the other one. When that one is no longer there, it's only a haystack.)

import { animate, clamp, clockNow, easeInOut, easeOut, isCurrent, lerp, wait } from '../core.js';
import { pulse, setShape } from '../companion.js';
import { killMite, miteTo } from '../acts.js';
import { props } from '../stage.js';
import { baseOf } from '../travel.js';
import { say } from '../speech.js';
import * as fx from '../particles.js';
import { placeOn } from './footing.js';
import { cheers, filled, inOrder, sheds, stack, strawStream } from './strawparts.js';

const WIDE = 17, TALL = 9;                       // the haystack (his pixels)
const AFTER = 10;                                // how far it goes after somebody who moves while it is in the air (his pixels)

export default {
  label: 'Under a haystack',
  range: 'far',
  async attack(g, mite) {
    const me = g.me, p = me.pose, s = me.s, quick = !!mite.foe, way = Math.sign(mite.x - me.x) || me.face || 1, look = way > 0 ? 'right' : 'left';
    const on = spot => (spot ? baseOf(spot) : null), under = () => on(mite.foe?.anchor) ?? on(me.anchor);
    let lies = null;                             // the surface it lies on
    const chest = () => ({ x: me.x + way * 2 * s, y: me.y - me.jump - 5 * s });
    let pile = null, stream = null, near = null;
    try {
      // Terrible.
      setShape(me, 'normal', 'front');
      p.eyes = look; p.variant = 'boo';
      if (quick) await animate(220, g, t => { p.armL = p.armR = lerp(1.57, 2.3, easeOut(t)); });
      else {
        p.eyes = 'wide';
        const shoo = say(g, 'Shoo!', 900);
        shoo.catch(() => {});
        await animate(950, g, t => { const k = Math.min(1, t * 6); p.armL = p.armR = lerp(1.57, 2.3, k); me.rot = 0.05 * Math.sin(t * 16 * Math.PI) * k; });
        await shoo;
        me.rot = 0;
        // It comes to have a closer look.
        p.variant = null; p.eyes = look;
        if (Math.abs(mite.x - me.x) > 20 * s) { near = miteTo(g, mite, mite.x - way * 5 * s, 700); near.catch(() => {}); }
        await animate(700, g, t => { p.armL = p.armR = lerp(2.3, 1.2, easeInOut(t)); });
        await near;
        p.eyes = 'down';
        await wait(360, g);
      }
      // Out with all of it.
      const goal = () => (mite.foe ? { x: mite.foe.x, y: mite.foe.y } : { x: mite.x, y: mite.y ?? me.y }), aim = goal(), there = placeOn(lies = under(), aim.x, lies?.geom()?.y ?? aim.y);
      let dx = 0;
      // (In a duel it goes after the other one, as far as a throw can.)
      let land = () => {
        const at = there(), to = goal();
        if (quick && Math.abs(to.x - at.x) <= AFTER * s) dx = to.x - at.x;
        return { x: at.x + dx, y: at.y };
      };
      p.variant = null; p.eyes = look;
      const ms = quick ? 620 : 1250, high = 10;
      stream = strawStream(me, chest, () => { const q = land(); return { x: q.x, y: q.y - 3 * s }; }, { n: quick ? 26 : 46, ms, flies: quick ? 300 : 420, high });
      pile = stack(me, () => land(), { wide: WIDE, tall: TALL, on: () => lies });
      if (!quick) mite.still = true;
      await animate(ms + 20, g, t => {
        filled(me, 1 - easeInOut(t));
        me.rot = -way * 0.13 * Math.sin(Math.PI * Math.min(1, t * 1.2));
        pile.high = stream.there;
      });
      me.rot = 0; pile.high = 1;
      if (quick) {
        // Does it lie on that one, as drawn?
        const q = land(), { foe } = mite, hits = mite.mode !== 'off' && Math.abs(q.x - foe.x) < (WIDE / 2 * s + foe.shape.bw / 2 * foe.s) * 0.7 && foe.y - foe.jump > q.y - TALL * s && foe.y - foe.jump < q.y + 2 * s;
        land = placeOn(lies, q.x, q.y);
        if (!hits) mite.freeze?.({ ...q });
        killMite(mite);
        if (hits) sheds(me, q.x, q.y - 6 * s, 10, 26);
        await animate(160, g, t => { pile.shakes = Math.sin(t * 4 * Math.PI); });
      } else {
        const { colors } = mite, q = land();
        mite.alive = false; props.delete(mite);
        land = placeOn(lies, q.x, q.y);
        p.eyes = look;
        // A wriggle in there, and one more. Then it's quiet.
        for (const n of [3, 2]) {
          await animate(110 * n, g, t => { pile.shakes = Math.sin(t * n * Math.PI); });
          pile.shakes = 0;
          await wait(260, g);
        }
        fx.burst(land().x, land().y - TALL * s, s, colors, 7, 9, 26, 520);
        await wait(420, g);
      }
      // And all of it back to where it belongs.
      props.delete(stream);
      const back = quick ? 420 : 900;
      stream = strawStream(me, () => { const q = land(); return { x: q.x, y: q.y - 4 * s }; }, chest, { n: quick ? 20 : 38, ms: back, flies: quick ? 240 : 360, high: 8 });
      const start = clockNow();
      await animate(back + 20, g, t => { pile.high = 1 - clamp((clockNow() - start) / (back * 0.65), 0, 1); filled(me, stream.there); });
      props.delete(pile);
      filled(me, 1);
      setShape(me, 'normal', 'front'); pulse(me, 'stretch');
      Object.assign(p, { armL: 'side', armR: 'side' });
      if (!quick) {
        p.eyes = 'closed';
        await animate(520, g, t => { cheers(me, t); me.jump = 3 * s * 4 * t * (1 - t); });
        me.jump = 0;
        pulse(me, 'squash');
        Object.assign(p, { armL: 'side', armR: 'side', eyes: 'center' });
        await wait(160, g);
      }
      p.eyes = 'center';
      await wait(60, g);
    } finally {
      props.delete(pile); props.delete(stream);
      inOrder(g);
      if (isCurrent(g)) me.jump = 0;
    }
  },
};
