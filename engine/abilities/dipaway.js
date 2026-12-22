// Dipping away (Nessie): under she goes, head first and the humps after her, and last her tail,
// with a slap. For a moment there's only the water, then that drains away too. Somewhere else
// bubbles come up in a patch of water that wasn't there before, two eyes look out of it, left,
// right, nobody about, and up she comes, hump after hump.
//
// On the surface she's on, her water slides along to the new place with her underneath it.

import { wait, animate, clamp, lerp, easeInOut } from '../core.js';
import { clockNow } from '../clock.js';
import { spotPoint, spotScale, setShape, snapShape } from '../companion.js';
import { baseOf } from '../travel.js';
import { apart, together, turnTo, under, upAgain, thingTo, fill, bubble, plop } from './lochparts.js';

// Her tail comes up behind her, stands there a moment and slaps down.
async function tailUp(g, loch) {
  const tail = { item: 'tail', at: -5, up: 0 };
  loch.things = [tail];
  await thingTo(g, loch, tail, 1, 240);
  await animate(260, g, t => { tail.lift = 0.5 * Math.sin(t * Math.PI * 2); });
  tail.lift = 0;
  const slap = animate(170, g, t => { tail.up = 1 - t * t; });
  await slap;
  plop(g.me, -5, 0.8, loch);
  loch.things = [];
}

export default {
  label: 'Dips under and comes up elsewhere',
  async travel(spot, g, from) {
    const me = g.me, s = me.s;
    let end = spotPoint(me, spot);
    if (!end) return;
    const dir = Math.abs(end.x - me.x) > 4 * s ? Math.sign(end.x - me.x) : me.face;
    await turnTo(g, dir);
    const loch = apart(me, { pace: 1.4 });
    const humps = loch.things;
    try {
      await under(g, loch);
      await tailUp(g, loch);
      const q = from?.geom();
      if (q && from.id === baseOf(spot).id) {
        // Along here: the water glides over there, bubbles all the way.
        const x0 = me.x, ms = clamp(Math.abs(end.x - x0) / (52 * s), 0.35, 2.2) * 1000;
        let next = 0;
        loch.pace = 3;
        await animate(ms, g, t => {
          end = spotPoint(me, spot) || end;
          me.x = lerp(x0, end.x, easeInOut(t)); me.y = end.y;
          loch.w = 1 - 0.4 * Math.sin(Math.PI * t);
          const now = clockNow();
          if (now > next) { next = now + 130; bubble(me, -3, 1, loch); }
        });
      } else {
        bubble(me, 0, 3, loch);
        await fill(g, loch, 0, 420);
        await wait(280, g);
        end = spotPoint(me, spot) || end;
        me.x = end.x; me.y = end.y; me.s = spotScale(me, spot);
        await fill(g, loch, 1, 420);
      }
      Object.assign(loch, { w: 1, pace: 1.4 });
      bubble(me, 3, 4, loch);
      await wait(260, g);
      setShape(me, 'normal', 'front'); snapShape(me);
      loch.things = humps;
      await upAgain(g, loch);
    } finally { together(me, loch); }
    await wait(120, g);
  },
};
