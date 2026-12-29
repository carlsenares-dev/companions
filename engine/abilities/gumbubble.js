// Blowing a bubble (a slime): a bubble of its own goo (of pink gum, for a painted companion) swells out of the top
// of its head, bigger with every breath, until it's so big that it lifts off with the slime hanging under it. It
// looks down. It looks at you. Pop! Down it comes, splat.

import { wait, animate, rand, easeOut, easeInOut } from '../core.js';
import { setShape, pulse } from '../companion.js';
import { standHere } from '../acts.js';
import { props } from '../stage.js';
import { blit } from '../pixels.js';
import * as fx from '../particles.js';
import { bubblePx, drops, melt, wellUp } from './goo.js';
import { fitted, painted } from './anybody.js';
import { headTop } from './ontop.js';

const PUFFS = [2.4, 4, 5.8, 7.6];      // the bubble's radius after each breath, for a body 13 to 18 across (its shorter side)
const GUM = ['#F27FB2', '#FBC3DB', '#FFFFFF'];   // bubble gum: its rim, its film, its shine

export default {
  label: 'Blows bubble',
  size: 'medium',
  async idle(g) {
    const me = g.me, p = me.pose, s = me.s;
    standHere(me);
    if (!me.anchor) return;
    setShape(me, 'normal', 'front');
    // Out of the top of its head: that's as good a mouth as any.
    const gum = painted(me) ? GUM : undefined, bits = gum && { colors: gum }, { bw, bh, leg } = me.shapes.normal, size = Math.min(bw, bh + leg);
    const b = { kind: 'goobubble', owner: me, r: 0, drawFront(now) {
      if (b.r <= 0.6) return;
      const q = gum ? headTop(me) : { x: me.x - s, y: me.y - me.jump - me.shape.bh * s };
      blit(bubblePx(b.r, gum), q.x - s / 2, q.y - (b.r - 0.5) * s, s, now, me.look);
    } };
    props.add(b);
    me.rotAround = 'feet';
    try {
      p.variant = 'oh'; p.eyes = 'up';
      await wait(250, g);
      let r0 = 0;
      for (const puff of PUFFS) {
        const r = fitted(puff, size, 13, 18);
        // A breath in, and puff.
        pulse(me, 'stretch');
        await wait(170, g);
        pulse(me, 'squash');
        await animate(300, g, t => { b.r = r0 + (r - r0) * easeOut(t) + 0.5 * Math.sin(t * Math.PI); });
        r0 = r;
        await wait(90, g);
      }
      // Up it goes, swaying.
      p.variant = null; p.eyes = 'wide';
      await animate(1100, g, t => { me.jump = 8 * s * easeInOut(t); me.rot = 0.06 * Math.sin(t * Math.PI * 3); });
      p.eyes = 'down';
      await animate(620, g, t => { me.jump = (8 + 0.7 * Math.sin(t * Math.PI * 2)) * s; me.rot = 0.05 * Math.sin(t * Math.PI * 2); });
      p.eyes = 'center'; p.variant = 'oh';
      await wait(420, g);
      // Pop!
      me.rot = 0;
      const y = me.y - me.jump - (me.shape.bh + me.shape.leg + b.r) * s;
      for (let k = 0; k < 3; k++) drops(me, me.x + rand(-4, 4) * s, y + rand(-3, 3) * s, 5, { spread: 14, up: 10, ...bits });
      fx.star(me.x, y, 260);
      b.r = 0;
      p.eyes = 'wide';
      await wait(130, g);
      const h = me.jump;
      await animate(210, g, t => { me.jump = h * (1 - t * t); });
      me.jump = 0;
      if (!gum) { drops(me, me.x - 5 * s, me.y - s, 4, { spread: 10 }); drops(me, me.x + 5 * s, me.y - s, 4, { spread: 10 }); }
      // Splat. (Somebody painted keeps its eyes shut meanwhile: open ones may be higher than it is now.)
      if (gum) p.eyes = 'closed';
      await melt(g, 110);
      await wait(520, g);
      if (!gum) { p.eyes = 'closed'; await wait(150, g); p.eyes = 'center'; }
      await wait(200, g);
      await wellUp(g);
      p.eyes = 'center';
      p.variant = 'happy';
      await wait(600, g);
    } finally {
      props.delete(b);
      Object.assign(me, { rot: 0, jump: 0 });
      Object.assign(p, { variant: null, legs: 'stand', eyes: 'center' });
      setShape(me, 'normal', 'front');
    }
  },
};
