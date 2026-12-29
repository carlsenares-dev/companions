// Keeping the shrine (the Kitsune). White foxes are the messengers of Inari and guard the gates of
// her shrines in stone, sitting upright with a jewel or a key. Now and then this one remembers: a
// little vermilion torii rises beside it in a flicker of foxfire, it sits up straight and still
// with its eyes shut, like the stone fox at the gate, a golden jewel (the hōju, that grants wishes)
// floats down to glow at its chest, and two foxfires light up over the gate. After a while it opens
// its eyes, the jewel tings, and gate, jewel and lights fade away. Without room beside it for the
// gate, it keeps the jewel alone.

import { may, env, wait, animate } from '../core.js';
import { setShape, pulse, pointOf } from '../companion.js';
import { standHere } from '../acts.js';
import { props } from '../stage.js';
import { blit } from '../pixels.js';
import * as fx from '../particles.js';
import { roomBeside } from './roombeside.js';
import { headTop } from './ontop.js';
import { foxfireProp, light, douse, flare, glimmer } from './kitsunebi.js';

// The torii, its bottom middle at (0, 0): a black top beam with upturned ends, vermilion beams and
// pillars, a gold plaque, black feet.
const TORII = [
  'KK...........KK',
  '.KKKKKKKKKKKKK.',
  '..RRRRRRRRRRR..',
  '...RR..g..RR...',
  '...RR..g..RR...',
  '.rRRRRRRRRRRRr.',
  '...RR.....RR...',
  '...RR.....RR...',
  '...RR.....RR...',
  '...RR.....RR...',
  '...RR.....RR...',
  '...RR.....RR...',
  '...rR.....rR...',
  '...KK.....KK...',
];
const TORII_COLORS = { K: '#2B2329', R: '#E8452C', r: '#B82A1E', g: '#FFD54A' };
// The jewel: gold, onion-shaped, with a flame on top; its middle at (0, 0).
const JEWEL = ['..f..', '.yYy.', 'yYWYy', 'yYYYy', '.yYy.'];
const JEWEL_COLORS = { f: '#FFF3C4', y: '#E0A021', Y: '#FFD54A', W: '#FFFBE8' };

// A drawing of letters at (x, y) (its bottom middle, or its middle with `mid`) in `colors`, faded.
function paint(rows, colors, x, y, s, alpha, now, mid = false) {
  if (alpha <= 0) return;
  const W = rows[0].length, H = rows.length, px = [];
  rows.forEach((row, r) => [...row].forEach((ch, c) => { if (ch !== '.') px.push([c, r, colors[ch]]); }));
  const ctx = env.ctx, a = ctx.globalAlpha;
  ctx.globalAlpha = a * alpha;
  blit(px, Math.round(x - (W / 2) * s), Math.round(y - (mid ? H / 2 : H) * s), s, now, null);
  ctx.globalAlpha = a;
}

export default {
  label: 'Little shrine',
  size: 'small',
  async idle(g) {
    const me = g.me, p = me.pose, s = me.s;
    if (!me.anchor) return;
    standHere(me);
    setShape(me, 'normal', 'front');
    const room = roomBeside(me, TORII[0].length, { gap: 6 });
    const gate = room && may(g, 'medium') && { kind: 'torii', owner: me, x: room.x, alpha: 0, draw(now) { paint(TORII, TORII_COLORS, gate.x, me.y, me.s, gate.alpha, now); } };
    const jewel = { kind: 'hoju', owner: me, x: me.x, y: me.y, alpha: 0, drawFront(now) { paint(JEWEL, JEWEL_COLORS, jewel.x, jewel.y, me.s, jewel.alpha, now, true); } };
    const lights = foxfireProp(me);
    try {
      // The gate rises in a flicker of foxfire, and it looks at it.
      if (gate) {
        props.add(gate);
        flare(me, gate.x, me.y - 7 * s, 12, 8);
        await animate(500, g, t => { gate.alpha = t; });
        p.eyes = room.side > 0 ? 'right' : 'left';
        await wait(500, g);
      }
      // It sits up straight and still, like the stone fox at the gate.
      p.eyes = 'center';
      pulse(me, 'stretch');
      await wait(300, g);
      p.eyes = 'closed';
      // The jewel floats down to glow at its chest.
      props.add(jewel);
      const top = headTop(me);
      await animate(800, g, t => {
        const chest = pointOf(me, [5, 10]);
        jewel.x = chest.x; jewel.y = top.y - 8 * s + (chest.y - top.y + 8 * s) * t; jewel.alpha = Math.min(1, t * 2);
        glimmer(me, jewel.x, jewel.y, 2);
      });
      fx.star(jewel.x, jewel.y, 420);
      // Foxfire over the gate.
      if (gate) for (const side of [-1, 1]) await light(g, lights, gate.x + side * 6 * s, me.y - 16 * s, 180);
      // Still as stone a while, the jewel glowing.
      await animate(1800, g, () => { const c = pointOf(me, [5, 10]); jewel.x = c.x; jewel.y = c.y; glimmer(me, jewel.x, jewel.y, 3); });
      // Eyes open: the jewel tings, and it all fades away.
      p.eyes = 'center';
      fx.star(jewel.x, jewel.y, 520);
      fx.burst(jewel.x, jewel.y, s, ['#FFFFFF', '#FFF3C4', '#FFD54A'], 8, 7, 0, 380);
      await wait(600, g);
      for (const f of [...lights.flames]) await douse(g, lights, f, 160);
      await animate(500, g, t => { jewel.alpha = 1 - t; if (gate) gate.alpha = 1 - t; });
    } finally {
      props.delete(gate);
      props.delete(jewel);
      props.delete(lights);
      p.eyes = 'center';
    }
    await wait(150, g);
  },
};
