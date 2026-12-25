// Its way of going far: it goes down behind the edge it stands on, very slowly and very straight, until only a feeler is left, and that
// goes too. Somewhere else a feeler comes over the edge and has a feel round, left and right. Then another one. Then its eyes. And then it
// heaves itself up, which takes it two tries.

import { env, wait, animate, lerp, easeOut, easeInOut, isCurrent } from '../core.js';
import { setShape, spotPoint, spotScale, pulse } from '../companion.js';
import { props } from '../stage.js';
import { placeOn, settingOff, onSpot } from './footing.js';
import { hurried } from './souls.js';
import { feeler, tipTo, slipAway, ripples, drops, bubbles, sinkTo, upright, EYES } from './oldoneparts.js';

export default {
  label: 'Goes down into the deep and rises elsewhere',
  async travel(spot, g0, start) {
    const g = hurried(g0), me = g.me, p = me.pose, out = [];
    if (!spotPoint(me, spot)) return;
    const from = placeOn(start, me.x, me.y), side = me.x < env.W / 2 ? 1 : -1;
    const more = (...o) => { out.push(...o); return o[0]; };
    try {
      setShape(me, 'normal', 'front');
      await settingOff(g, start, from, async g => {
        p.eyes = 'closed'; await wait(240, g); p.eyes = 'center';
        const rings = more(ripples(me, from, { far: 16 }));
        await sinkTo(g, EYES, 720);
        p.eyes = side > 0 ? 'left' : 'right'; await wait(240, g);
        p.eyes = 'center'; await wait(120, g);
        const f = more(feeler(me, () => ({ x: from().x + side * 3 * me.s, y: from().y })));
        await Promise.all([sinkTo(g, 1, 460), tipTo(g, f, side * 2, 8, 420)]);
        bubbles(me, me.x, me.y, 4);
        for (const dx of [5, -1, 5]) await tipTo(g, f, side * dx, 8, 130);          // bye
        rings.on = false;
        await slipAway(g, f, 220);
      });
      let end = spotPoint(me, spot);
      if (!end) return;                                         // (the ground there is gone: it falls)
      Object.assign(me, { x: end.x, y: end.y, s: spotScale(me, spot), sink: 1 });
      const there = onSpot(g, spot), at = d => () => { end = spotPoint(me, spot) || end; return { x: end.x + d * me.s, y: end.y }; };
      await wait(180, there);
      // One feeler, and it has a feel round.
      const a = more(feeler(me, at(side * 6))), rings = more(ripples(me, at(0), { far: 16 }));
      bubbles(me, me.x, me.y, 3);
      await tipTo(there, a, side, 7, 340, easeOut);
      await wait(100, there);
      for (const [dx, up, ms] of [[7, 2, 260], [7, 0.6, 80], [8, 3, 120], [9, 0.6, 90], [1, 8, 260]]) await tipTo(there, a, side * dx, up, ms);
      const b = more(feeler(me, at(-side * 6), { bend: -0.25 }));
      await tipTo(there, b, -side, 7, 240, easeOut);
      await Promise.all([tipTo(there, a, side * 4, 0.8, 180), tipTo(there, b, -side * 4, 0.8, 180)]);
      // And its eyes.
      p.eyes = 'center';
      await sinkTo(there, EYES, 340, easeOut);
      p.eyes = side > 0 ? 'left' : 'right'; await wait(260, there);
      p.eyes = side > 0 ? 'right' : 'left'; await wait(300, there);
      p.eyes = 'closed';
      await sinkTo(there, 0.28, 300, easeOut);
      p.eyes = 'wide';
      await sinkTo(there, EYES + 0.08, 260);                     // (not quite)
      await wait(140, there);
      p.eyes = 'closed';
      await animate(420, there, t => { me.sink = lerp(EYES + 0.08, 0, easeInOut(t)); me.jump = 3 * me.s * Math.sin(Math.PI * Math.max(0, t * 1.6 - 0.6)); });
      Object.assign(me, { sink: 0, jump: 0 });
      drops(me, me.x, me.y, 9); pulse(me, 'squash');
      rings.on = false;
      slipAway(there, a); slipAway(there, b);
      // As if nothing had happened.
      await wait(200, there);
      p.variant = 'spread'; p.eyes = 'center';
      await wait(420, there);
    } finally {
      for (const o of out) props.delete(o);
      if (isCurrent(g)) upright(me); else me.sink = 0;
    }
  },
};
