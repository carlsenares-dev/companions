// "Brains?" (a zombie, forever offering): out from behind his back comes something pale and lumpy,
// held out to you in both hands. It's a cauliflower. Nobody wants any, so he nibbles it himself, floret
// by floret, very neatly, and pats his tummy.

import { wait, animate, rand, pick, easeOut } from '../core.js';
import { setShape, pulse } from '../companion.js';
import { standHere } from '../acts.js';
import { props } from '../stage.js';
import { blit, sprite } from '../pixels.js';
import { say } from '../speech.js';
import * as fx from '../particles.js';

const COLORS = { w: '#FFFDF2', c: '#EFE6CB', d: '#D6C9A4', l: '#7DB865', L: '#5E9A4C' };
// Whole, and after each bite. (0, 0) is the middle of its bottom.
const HEAD = [
  ['..wwcw..', '.wwcwwcw', 'wcwwcwwd', 'lwcwwcdL', '.lldddL.', '..lLL...'],
  ['.....w..', '.w..wwcw', 'wcwwcwwd', 'lwcwwcdL', '.lldddL.', '..lLL...'],
  ['........', '......c.', '.c.wcwwd', 'lwcwwcdL', '.lldddL.', '..lLL...'],
  ['........', '........', '........', 'l.....cL', '.ll.ddL.', '..lLL...'],
].map(rows => sprite(rows.join('\n'), COLORS, -4, -6));

export default {
  label: 'Offers you a cauliflower',
  async idle(g) {
    const me = g.me, p = me.pose, s = me.s;
    standHere(me);
    setShape(me, 'normal', 'front');
    const veg = { kind: 'cauliflower', owner: me, bites: 0, up: 0, drawFront(now) { blit(HEAD[veg.bites], me.x - s / 2, me.y - me.jump + me.bob - (1 + 4 * veg.up) * s, s, now, null); } };
    try {
      // Hands behind his back, a look left and right...
      Object.assign(p, { armL: 'none', armR: 'none', eyes: 'left' });
      await wait(300, g);
      p.eyes = 'right';
      await wait(300, g);
      // ...and there it is.
      props.add(veg);
      Object.assign(p, { eyes: 'center', armsFront: true });
      pulse(me, 'squash');
      await animate(260, g, t => { veg.up = 0.7 * easeOut(t); p.armL = p.armR = -0.75 * easeOut(t); });
      p.variant = 'smile';
      await say(g, 'Brains?', 1000);
      p.variant = null;
      await wait(420, g);
      await say(g, 'It\'s cauliflower.', 1200);
      p.eyes = 'left'; await wait(260, g);
      p.eyes = 'right'; await wait(260, g);
      // Nobody? Well then.
      for (let k = 1; k < HEAD.length; k++) {
        p.eyes = 'down';
        await animate(200, g, t => { veg.up = 0.7 + 0.5 * easeOut(t); p.armL = p.armR = -0.75 - 0.35 * easeOut(t); });
        veg.bites = k;
        for (let i = 0; i < 4; i++) {
          fx.emit({ kind: 'square', x: me.x + rand(-2, 2) * s, y: me.y - 8 * s, vx: rand(-5, 5) * s, vy: -rand(1, 5) * s, g: 40 * s,
            life: rand(300, 460), size: rand(0.5, 0.8), color: pick([COLORS.w, COLORS.c, COLORS.l]), fade: 1 });
        }
        await animate(160, g, t => { veg.up = 1.2 - 0.5 * t; p.armL = p.armR = -1.1 + 0.35 * t; });
        p.eyes = 'closed';
        for (let c = 0; c < 3; c++) { p.variant = 'chew'; await wait(110, g); p.variant = 'smile'; await wait(110, g); }
      }
      // The stalk goes over his shoulder.
      props.delete(veg);
      Object.assign(p, { armsFront: false, armL: 'side', armR: 'up', eyes: 'center', variant: 'smile' });
      fx.emit({ kind: 'sprite', art: HEAD[3], x: me.x, y: me.y - 12 * s, vx: 9 * s, vy: -14 * s, g: 40 * s, life: 700, scale: Math.max(1, Math.round(s * 0.7)) });
      await wait(240, g);
      Object.assign(p, { armR: -0.7, armsFront: true });
      for (let k = 0; k < 3; k++) { p.armR = -0.95; await wait(110, g); p.armR = -0.65; await wait(110, g); }
      fx.heart(me.x + 3 * s, me.y - 20 * s, s);
      await wait(400, g);
    } finally {
      props.delete(veg);
      Object.assign(p, { armsFront: false, armL: 'side', armR: 'side', eyes: 'center', variant: null });
    }
  },
};
