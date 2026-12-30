// Hiding among the words (Glyph): now and then it goes to the end of a line of text nearby and ducks
// into it, a puff and it's just one more little letter at the end of the line, the size of the text,
// pretending. It can't keep quite still (now and then it gives a tiny hop), and after a while it pops
// back out, "!", pleased with itself. With no text about (or sitting on text switched off), it makes
// itself small like that right where it is.

import { may, env, wait, animate, rand, chance } from '../core.js';
import { pulse } from '../companion.js';
import { can } from '../catalog.js';
import { chooseSpot, standHere } from '../acts.js';
import { travelTo, baseOf } from '../travel.js';
import { props } from '../stage.js';
import { drawText } from '../pixelfont.js';
import * as fx from '../particles.js';
import { turn } from './bounce.js';
import { flipTo, setLetter, colorOf } from './glyphlooks.js';

// The little letter it hides as: its A in the pixel font, `k` screen pixels to a font pixel, standing
// on (x, y) with its left side at x, in its color; `up` lifts it (a tiny hop).
function smallProp(me, x, y, k) {
  const small = { kind: 'smallLetter', owner: me, x, y, k, up: 0, alpha: 0, drawFront(now) {
    const ctx = env.ctx, a = ctx.globalAlpha;
    ctx.globalAlpha = a * small.alpha;
    drawText(ctx, 'A', small.x, small.y - (5 + small.up) * small.k, small.k, colorOf(me, 'B', now));
    ctx.globalAlpha = a;
  } };
  props.add(small);
  return small;
}

const NEAR = 7;                   // its pixels

export default {
  label: 'Hides in text',
  size: 'small',
  async idle(g) {
    const me = g.me, p = me.pose;
    standHere(me);
    // The nearest line of text it can get to by walking and hopping (asked to, a Show me: any).
    const spot = can(me, 'text') ? chooseSpot(me, { only: 'text', reachable: !!me.idle, near: { x: me.x, y: me.y } }) : null;
    const goes = !!spot && may(g, 'medium');
    if (goes) await travelTo({ ...spot, rest: 'stand' }, g);
    if (!me.anchor) return;
    const base = baseOf(me.anchor), q = base.geom();
    if (!q) return;
    turn(me, 0);
    const s = me.s, k = Math.max(1, Math.round(s * 0.65));
    // Right at the end of the line on text; where it is anywhere else, and where it hasn't gone there and stands further off.
    const end = q.x1 + k, x = base.kind === 'text' && (goes || Math.abs(end - me.x) < NEAR * s) ? end : me.x - 1.5 * k;
    const small = smallProp(me, x, q.y, k);
    try {
      p.eyes = 'left';
      await wait(400, g);
      // In it ducks: a puff, and it's a little letter.
      fx.puff(me.x, me.y - 5 * s, s);
      await animate(160, g, t => { me.alpha = 1 - t; small.alpha = t; });
      me.alpha = 0;
      // Keeping (nearly) still a while.
      const hops = chance(0.5) ? 2 : 1;
      for (let i = 0; i < hops; i++) {
        await wait(rand(1600, 2600), g);
        small.up = 1; await wait(90, g);
        small.up = 0; await wait(60, g);
      }
      await wait(rand(1200, 2000), g);
      // Out it pops: "!", pleased with itself.
      fx.puff(x + 1.5 * k, q.y - 3 * k, s);
      p.eyes = 'center';
      setLetter(me, '!');
      await animate(120, g, t => { small.alpha = 1 - t; me.alpha = t; });
      me.alpha = 1;
      pulse(me, 'stretch');
      await animate(280, g, t => { me.jump = 4 * 3 * s * t * (1 - t); });
      me.jump = 0;
      fx.star(me.x + 4 * s, me.y - 13 * s, 420);
      await wait(500, g);
      await flipTo(g, 'A');
    } finally {
      props.delete(small);
      me.alpha = 1; me.jump = 0;
      setLetter(me, 'A');
      p.eyes = 'center';
    }
  },
};
