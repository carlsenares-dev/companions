// Somewhere else, the grin last (the Cheshire Cat): for a far trip it goes here, from the end of its tail on, and
// comes there, piece by piece. Then it sits there with nothing but fur where its grin should be, and looks back for
// it. The grin is still where it was. Over it comes in one big jump, its teeth clacking, and into its place.

import { wait, animate, clamp, lerp, isCurrent, easeInOut } from '../core.js';
import { setShape, spotPoint, spotScale, pulse } from '../companion.js';
import * as fx from '../particles.js';
import { placeOn } from './footing.js';
import { inPieces, goneBy, chatter, PIECES } from './vanishing.js';

export default {
  label: 'Goes piece by piece, the grin last',
  async travel(spot, g, from) {
    const me = g.me, p = me.pose, s0 = me.s, s1 = spotScale(me, spot), here = placeOn(from, me.x, me.y);
    let end = spotPoint(me, spot);
    if (!end) return;
    const there = () => (end = spotPoint(me, spot) || end), dir = Math.sign(end.x - me.x) || 1;
    setShape(me, 'normal', 'front');
    await wait(160, g);
    const cat = inPieces(me, 2), [was, is] = cat.list, grin = was.off.grin;
    was.at = here; was.s = s0;
    Object.assign(is, { at: there, s: s1, bare: true });
    for (const piece of PIECES) is.show[piece] = 0;
    try {
      p.eyes = dir > 0 ? 'right' : 'left';
      // What goes here comes there.
      await animate(1250, g, t => {
        goneBy(was, t);
        for (const piece of PIECES) if (piece !== 'grin') is.show[piece] = 1 - was.show[piece];
        const at = t < 0.5 ? here() : there();
        Object.assign(me, { x: at.x, y: at.y, s: t < 0.5 ? s0 : s1 });
      });
      // Something's missing.
      const keep = () => { const at = there(); me.x = at.x; me.y = at.y; };
      const hold = ms => animate(ms, g, keep);
      p.eyes = 'center'; await hold(260);
      p.eyes = 'down'; await hold(320);
      p.eyes = dir > 0 ? 'left' : 'right'; await hold(200);
      await animate(420, g, t => { keep(); was.jaw = t < 1 ? chatter(t * 420, 105) : 0; });
      const a = here(), dist = Math.hypot(end.x - a.x, end.y - a.y), high = clamp(dist * 0.25, 10 * s0, 60 * s0), ms = clamp(dist / (0.16 * s0), 480, 950);
      await animate(ms, g, t => {
        keep();
        const k = easeInOut(t), b = there(), o = here();
        was.at = () => ({ x: lerp(o.x, b.x, k), y: lerp(o.y, b.y, k) - high * 4 * t * (1 - t) });
        was.s = t < 0.5 ? s0 : s1;
        was.jaw = t < 0.9 ? chatter(t * ms, 95) : 0;
        grin.rot = dir * Math.PI * 2 * k;
      });
      was.show.grin = 0;
      is.bare = false; is.show.grin = 1;
      p.eyes = 'center';
      fx.star(end.x + dir * 4 * s1, end.y - 11 * s1, 340);
      await animate(150, g, t => { keep(); is.off.grin.y = Math.sin(Math.PI * t); });
    } finally {
      cat.done();
      if (isCurrent(g)) p.eyes = 'center';
    }
    Object.assign(me, { x: end.x, y: end.y, s: s1 });
    pulse(me, 'squash');
    await wait(200, g);
  },
};
