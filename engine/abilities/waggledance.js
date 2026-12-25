// The waggle dance: how a bee tells the others where the flowers are. She flies a figure of eight in
// the air, waggling her tail along the straight bit in the middle, which points the way; the
// dotted line behind her shows it. A row of dots goes on from there to a place further along, and
// up comes a flower: she knew it. Over she flies and lands on it, and it bows under her.

import { wait, animate, lerp, rand, pick, clamp, easeInOut, easeOut } from '../core.js';
import { setShape } from '../companion.js';
import { standHere, lookAround } from '../acts.js';
import { baseOf, travelTo } from '../travel.js';
import { FLOOR, castleLeft, visibleOn } from '../world.js';
import { props } from '../stage.js';
import * as fx from '../particles.js';
import { turnTo } from './jump.js';
import { trailProp } from './buzztrail.js';
import { bloomProp, blossomOf, PETALS } from './beebloom.js';

const RUN = 7, ROUND = 6;            // half the straight bit, and how far the loops go above and below it (her pixels)

// A place for a flower along her surface, a way off (her pixels), on the side with room for it; or null.
export function flowerPlace(me, far, prefer = Math.random() < 0.5 ? 1 : -1) {
  const base = me.anchor && baseOf(me.anchor), q = base?.geom(), s = me.s;
  if (!q || q.at || base.kind === 'text') return null;
  const lo = q.x1 + 9 * s, hi = (base === FLOOR ? Math.min(q.x2, castleLeft()) : q.x2) - 9 * s;
  for (const dir of [prefer, -prefer]) {
    const x = me.x + dir * far * s;
    if (x >= lo && x <= hi && visibleOn(base, x, q.y, s)) return { ledge: base, x, dir };
  }
  return null;
}

export default {
  label: 'Dances the way to a flower',
  async idle(g) {
    const me = g.me, p = me.pose, s = me.s;
    standHere(me);
    const place = flowerPlace(me, rand(34, 44)) || flowerPlace(me, 26);
    if (!place) return lookAround(g);
    const { dir, ledge } = place, x0 = me.x, high = (ROUND + 4) * s;
    let trail = null, flower = null;
    try {
      turnTo(me, dir);
      p.pace = 1.4;
      me.moving = true;
      await animate(350, g, t => { me.x = lerp(x0, x0 - dir * RUN * s, easeInOut(t)); me.jump = high * easeInOut(t); });
      trail = trailProp(me, { life: 2600 });
      me.rotAround = 'center';
      // The straight bit, waggling; then back round to its start: over the top, and the next time below.
      const run = () => animate(620, g, t => { me.x = x0 + dir * lerp(-RUN, RUN, t) * s; me.jump = high; me.rot = 0.24 * Math.sin(t * Math.PI * 10); });
      const back = async over => {
        me.rot = 0;
        turnTo(me, -dir);
        await animate(560, g, t => { me.x = x0 + dir * RUN * Math.cos(t * Math.PI) * s; me.jump = high + over * ROUND * s * Math.sin(t * Math.PI); me.rot = dir * over * 0.3 * Math.cos(t * Math.PI); });
        me.rot = 0;
        turnTo(me, dir);
      };
      for (const over of [1, -1, 1]) { await run(); await back(over); }
      await run();
      me.rot = 0;
      trail.stop();
      // That way! The dots go on from there.
      const from = { x: me.x + dir * 11 * s, y: me.y - me.jump - 9 * s }, to = { x: place.x, y: me.y - 11 * s };
      const way = trailProp(me, { life: 2400, at: () => way.head });
      way.head = { ...from };
      await animate(600, g, t => { way.head = { x: lerp(from.x, to.x, t), y: lerp(from.y, to.y, t * t) - 5 * s * Math.sin(t * Math.PI) }; });
      way.stop();
      flower = bloomProp(me, { ledge, x: place.x, colors: pick(PETALS) });
      fx.star(to.x + 4 * s, to.y - 4 * s, 450);
      await animate(650, g, t => { flower.grown = easeOut(t); });
      p.eyes = 'wide';
      await wait(350, g);
      p.eyes = 'center';
      await animate(260, g, t => { me.jump = high * (1 - t); });
      me.moving = false;
      me.jump = 0;
      // Over there, and down onto it: it bows a little under her.
      const q = ledge.geom();
      if (!q) return;
      await travelTo({ ledge, dx: place.x - q.x1, rest: 'stand' }, g);
      if (!props.has(flower)) return;
      setShape(me, 'normal', 'front');
      await animate(380, g, t => { me.jump = 12 * s * easeOut(t); });
      p.eyes = 'closed';
      flower.tall = 7;
      await animate(420, g, t => { me.jump = (12 - 3 * Math.sin(t * Math.PI * 0.5)) * s; });
      for (let k = 0; k < 3; k++) {
        const b = blossomOf(flower);
        fx.burst(b.x, b.y, s, ['#FFD23F', '#FFE98A'], 5, 8, 25, 480);
        if (k === 1) fx.heart(me.x, me.y - me.jump - 19 * s, s);
        await animate(360, g, t => { me.rotAround = 'feet'; me.rot = 0.07 * Math.sin(t * Math.PI * 4); });
      }
      me.rot = 0;
      flower.tall = 8;
      p.eyes = 'center';
      await animate(420, g, t => { me.jump = 9 * s * (1 - easeInOut(t)); flower.grown = 1 - clamp(t * 1.3 - 0.3, 0, 1); });
    } finally {
      trail?.stop();
      props.delete(flower);
      Object.assign(p, { eyes: 'center', pace: 1 });
      Object.assign(me, { jump: 0, rot: 0, rotAround: 'feet', moving: false });
      setShape(me, 'normal', 'front');
    }
  },
};
