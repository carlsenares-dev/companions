// A good scratch: it sits down, swings a hind leg up and scratches away behind the near head's ear,
// tufts of fur flying, while that head shuts its eyes in bliss with its tongue hanging out (the
// other two watch). Then it shakes itself and gets up.
//
// For a companion with three heads (heads.js: Cerberus) and a "sit" side look (sitdown.js).

import { clockNow } from '../clock.js';
import { wait, animate, chance, rand, pick } from '../core.js';
import { props } from '../stage.js';
import * as fx from '../particles.js';
import { sitDown, standUp } from './sitdown.js';
import { headsOf, mouthOf, cellPoint } from './heads.js';
import { drawTurned } from './weapons.js';

// The hind leg, drawn turned at its hip: fur (lit on its near edge, so it shows over the body),
// and its paw at the end.
const LEG = [0, 1, 2, 3, 4, 5, 6, 7].flatMap(k => [[0, -k, k > 5 ? '@M' : '@k'], [1, -k, k > 5 ? '@m' : '@K']]);
const HIP = [3, 12];             // where it turns, in the sitting drawing
const FUR = ['@K', '@k'];

export default {
  label: 'Scratches ear',
  size: 'small',
  async idle(g) {
    const me = g.me, s = me.s, face = chance(0.5) ? 1 : -1;
    if (me.anchor?.rest !== 'stand') return;
    if (!await sitDown(g, face)) return;
    const heads = headsOf(me), st = heads.st;
    const leg = { kind: 'scratch', owner: me, alpha: 1, angle: 0.4, drawFront(now) {
      const hip = cellPoint(me, HIP);
      drawTurned(LEG, hip.x, hip.y, me.s, face * leg.angle, me.look, now);
    } };
    try {
      await wait(400, g);
      props.add(leg);
      // Up comes the leg, and away it scratches; the near head in bliss.
      await animate(220, g, t => { leg.angle = 0.4 + 0.5 * t; });
      st[2].shut = true; st[2].tongue = true;
      st[0].open = 0;
      await animate(1800, g, t => {
        leg.angle = 0.95 + Math.sin(t * 70) * 0.18;
        if (Math.random() < 0.25) {
          const m = mouthOf(me, 2);
          fx.emit({ kind: 'square', x: m.x - face * 5 * s, y: m.y - 3 * s, vx: rand(-8, 8) * s, vy: -rand(4, 10) * s, g: 30 * s, life: rand(300, 500), size: rand(0.4, 0.7),
            color: me.look.color(pick(FUR), 0, 0, clockNow()), shrink: true, fade: 1 });
        }
      });
      await animate(220, g, t => { leg.angle = 0.95 - 0.55 * t; });
      props.delete(leg);
      st[2].tongue = false;
      await wait(300, g);
      st[2].shut = false;
      // A shake, and up.
      await animate(400, g, t => { me.rot = Math.sin(t * Math.PI * 8) * 0.06 * (1 - t); });
      me.rot = 0;
    } finally {
      props.delete(leg);
      heads.done();
      me.rot = 0;
    }
    await standUp(g);
  },
};
