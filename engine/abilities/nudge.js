// Giving you a meaningful look, as Duo does when you haven't done your lesson: it turns to you and
// a grey streak flame comes up over its head (today's lesson isn't done). It glances up at the
// flame, then back at you, with half-shut eyes, and waits. If your pointer comes over to it, the
// flame lights up orange and Duo hops for joy. If not, it gets sad: its eyes droop, a tear runs
// down, it sighs, and the flame goes out in a wisp of smoke. Then it blinks and gets over it.

import { clockNow } from '../clock.js';
import { may, wait, animate, tick, rand } from '../core.js';
import { setShape, pulse, pointOf } from '../companion.js';
import { props } from '../stage.js';
import * as fx from '../particles.js';
import { standHere, happyHop } from '../acts.js';
import { pointerAt, distanceTo } from '../pointer.js';
import { flameProp, flareUp, streakDays, pop } from './streak.js';

const LOOK = 2600;               // ms it waits, looking at you
const NEAR = 26;                 // the pointer this close to it (its pixels) is noticing it
const TEAR = ['#BDE8FF', '#7FD0FF'], SMOKE = ['#C8C8C8', '#E5E5E5'];

// Whether the pointer is here and close to it.
const noticed = me => { const at = pointerAt(); return !!at && distanceTo(me, at) < NEAR * me.s; };

export default {
  label: 'Serious look',
  size: 'small',
  async idle(g) {
    const me = g.me, p = me.pose, s = me.s;
    standHere(me);
    setShape(me, 'normal', 'front');
    p.eyes = 'center';
    await wait(200, g);
    const f = flameProp(me, { n: streakDays(), lit: false });
    try {
      await animate(260, g, t => { f.k = pop(t); });
      // A glance at the flame, and back at you: the look.
      p.eyes = 'up';
      await wait(600, g);
      Object.assign(p, { eyes: 'center', variant: 'stare' });
      const t0 = clockNow();
      let seen = false;
      while (!seen && clockNow() - t0 < LOOK) { await tick(g); seen = noticed(me); }
      if (seen && may(g, 'medium')) {
        // There you are: the flame lights up, and it's all smiles.
        flareUp(me, f);
        Object.assign(p, { variant: 'joy', armL: 'up', armR: 'up' });
        await happyHop(g, 2);
        await wait(500, g);
        Object.assign(p, { variant: null, armL: 'side', armR: 'side' });
        await animate(220, g, t => { f.k = 1 - t; });
      } else {
        // Nobody: its eyes droop, a tear, a sigh, and the flame goes out.
        Object.assign(p, { variant: 'sad', eyes: 'down' });
        await wait(400, g);
        for (const [col, delay] of [[2, 0], [9, 500]]) {
          await wait(delay, g);
          const at = pointOf(me, [col, 6]);
          fx.emit({ kind: 'square', x: at.x, y: at.y, vy: 3 * s, g: 30 * s, life: 650, size: 0.55, color: TEAR[1], fade: 1 });
          fx.emit({ kind: 'square', x: at.x, y: at.y - 0.6 * s, vy: 3 * s, g: 30 * s, life: 650, size: 0.4, color: TEAR[0], fade: 1 });
        }
        pulse(me, 'squash');
        await wait(500, g);
        await animate(300, g, t => { f.k = 1 - t; });
        const top = pointOf(me, [6, 0]);
        for (let k = 0; k < 6; k++) {
          fx.emit({ kind: 'square', x: top.x + rand(-1, 1) * s, y: top.y - rand(3, 6) * s, vx: rand(-1, 1) * s, vy: -rand(4, 7) * s, life: rand(600, 900),
            size: rand(0.4, 0.7), color: SMOKE[k % 2], wobble: true, fade: 0.8 });
        }
        await wait(900, g);
        Object.assign(p, { variant: null, eyes: 'closed' });
        await wait(250, g);
      }
    } finally {
      props.delete(f);
      Object.assign(p, { variant: null, eyes: 'center', armL: 'side', armR: 'side' });
    }
  },
};
