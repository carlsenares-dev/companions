// He has no time to sleep, so he does it in between: his umbrella stands on its tip, open, he gets in, and it rocks him. His watch hangs over him
// and says how late it is getting. Now and then he runs in his sleep, and then the whole umbrella runs a little.

import { wait, animate, easeInOut, easeOut, rand } from '../core.js';
import { setShape, snapShape, pulse } from '../companion.js';
import { standHere } from '../acts.js';
import { props } from '../stage.js';
import { sprite, shift } from '../pixels.js';
import * as fx from '../particles.js';
import { EMPTY, itemPx, drawTurned } from './weapons.js';
import { brollyProp, BOWL, INSIDE, STICK, gasps, DUST } from './lateparts.js';

const DEEP = 1;                  // how high over the ground his feet are in there (his pixels)
const CHAIN = sprite(`
g
g`, { g: '@g' }, 3, -21);

// The umbrella with him in it: `rot` how it rocks, `up` how much of it is there (0 to 1), `watch`: it hangs from the handle.
function cradle(me) {
  const o = { kind: 'cradle', owner: me, rot: 0, up: 1, watch: false, swing: 0, alpha: 1 };
  const watch = () => shift(itemPx(me, 'watch'), -2, 0);
  o.draw = now => {
    const { s } = me;
    const low = Math.round(24 * (1 - o.up));
    drawTurned(low ? shift(STICK, 0, low).filter(([, r]) => r < -6) : STICK, me.x, me.y - s / 2, s, o.rot, me.look, now);
    drawTurned(INSIDE, me.x, me.y - s / 2, s, o.rot, me.look, now);
    if (!o.watch) return;
    drawTurned(CHAIN, me.x, me.y - s / 2, s, o.rot, me.look, now);
    const a = o.rot, x = me.x + (3 * Math.cos(a) + 19 * Math.sin(a)) * s, y = me.y + (3 * Math.sin(a) - 19 * Math.cos(a)) * s;
    drawTurned(shift(watch(), 0, 4), x, y, s, o.swing, me.look, now);
  };
  o.drawFront = now => { drawTurned(BOWL, me.x, me.y - me.s / 2, me.s, o.rot, me.look, now); };
  props.add(o);
  return o;
}

export default {
  label: 'Naps in umbrella',
  sleep: {
    zeds: me => ({ x: me.x - 5 * me.s, y: me.y - 14 * me.s }),
    async fallAsleep(g) {
      const me = g.me, p = me.pose, { s } = me;
      standHere(me);
      setShape(me, 'normal', 'front'); snapShape(me);
      Object.assign(p, { eyes: 'up', armL: 'hold' });
      let k = 0;                                                 // (how far it is turned over: then its handle is up there, over the middle)
      const over = brollyProp(me, () => ({ x: me.x - 7 * (1 - k) * s, y: me.y - (4 + 12 * k) * s }), { turn: 0.1 });
      try {
        over.k = 0;
        await animate(240, g, t => { over.k = easeOut(t); });
        fx.burst(me.x - 5 * s, me.y - 18 * s, s, ['#FFFFFF', '#D5DEE8'], 8, 12, 0, 260);
        await wait(420, g);
        // Over it goes, and he goes up and in.
        await animate(420, g, t => { k = easeInOut(t); over.turn = 0.1 + (Math.PI - 0.1) * k; me.jump = 13 * s * Math.sin(Math.PI * t * 0.5); });
        p.grip = EMPTY;
      } finally { props.delete(over); }
      const bed = cradle(me);
      me.napGear = { bed, run: 0, next: 0 };
      p.armL = 'side'; bed.up = 0.67;
      await animate(200, g, t => { me.jump = (DEEP + (13 - DEEP) * (1 - t * t)) * s; bed.up = 0.67 + 0.33 * t; });
      bed.up = 1;
      me.jump = DEEP * s;
      pulse(me, 'squash');
      fx.burst(me.x, me.y, s, DUST, 6, 8, 0, 300);
      await animate(900, g, t => { bed.rot = me.rot = 0.16 * Math.sin(t * 9) * (1 - t); });
      // Up goes the watch, where he can see it.
      p.eyes = 'up'; bed.watch = true;
      fx.star(me.x + 5 * s, me.y - 17 * s, 380);
      await animate(620, g, t => { bed.swing = 0.4 * Math.cos(t * 10) * (1 - t); });
      p.eyes = 'closed'; await wait(300, g);
      p.variant = 'nap';
    },
    sleeping(me, now) {
      const gear = me.napGear, p = me.pose;
      if (!gear) return;
      gear.next ||= now + rand(4500, 7000);
      if (now > gear.next) { gear.run = now; gear.next = now + rand(9000, 16000); }
      const t = (now - gear.run) / 1500, runs = t < 1, k = runs ? Math.sin(Math.PI * t) : 0;
      p.breath = false;
      gear.bed.rot = me.rot = 0.055 * Math.sin(now / 900) + 0.05 * k * Math.sin(now / 38);
      gear.bed.swing = 0.12 * Math.sin(now / 900 - 1) + 0.25 * k * Math.sin(now / 60);
      me.jump = (DEEP + (runs ? 0.5 * k * (Math.sin(now / 45) > 0 ? 1 : 0) : 0)) * me.s;
      if (runs && Math.random() < 0.12) fx.burst(me.x, me.y, me.s, DUST, 1, 9, 0, 260);
    },
    async wakeUp(g) {
      const me = g.me, p = me.pose, { s } = me, gear = me.napGear;
      Object.assign(p, { variant: null, eyes: 'closed' });
      const a = me.rot;
      await animate(200, g, t => { me.rot = a * (1 - t); if (gear) gear.bed.rot = me.rot; });
      p.eyes = 'up'; await wait(420, g);
      // That late!
      const j = me.jump;
      await gasps(g, 260);
      p.variant = null;
      await animate(260, g, t => { me.jump = j + 13 * s * Math.sin(Math.PI * t * 0.5); });
      if (gear) props.delete(gear.bed);
      p.grip = null;
      fx.puff(me.x, me.y - 5 * s, s);
      const top = me.jump;
      await animate(190, g, t => { me.jump = top * (1 - t * t); });
      me.jump = 0; pulse(me, 'squash');
      me.napGear = null;
    },
    cutShort(me) {
      if (me.napGear) props.delete(me.napGear.bed);
      Object.assign(me, { rot: 0, jump: 0 });
      Object.assign(me.pose, { variant: null, grip: null, armL: 'side' });
    },
  },
};
