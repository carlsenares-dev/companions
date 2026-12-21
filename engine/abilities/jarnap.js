// Napping curled up in its jar (jarhide.js): it pours itself in, curls up on the bottom with its
// tentacles tucked round it (its "ball" look), and screws the gold lid on from the inside, twist,
// twist. Bubbles rise now and then as it sleeps, and the z's come out over the lid. Waking, it
// unscrews the lid from inside, pops it off, and pours itself back out.

import { wait, animate, rand } from '../core.js';
import { snapShape, pulse } from '../companion.js';
import * as fx from '../particles.js';
import { bubbles, waterOf } from './water.js';
import { getIn, getOut, RIM } from './jarhide.js';

const BOTTOM = 1;                // rows of glass under it
const jars = new WeakMap();      // the jar it's asleep in

// Curled up on the jar's bottom (its "ball" look, at that look's size), or back as it was.
function curl(me, on) {
  const ball = me.design.body.variants?.ball?.art;
  me.pose.variant = on && ball ? 'ball' : null;
  me.target = on && ball ? { bw: ball[0].length, bh: ball.length, leg: 0, view: 'front', face: me.face } : { ...me.shapes.normal, view: 'front', face: me.face };
  snapShape(me);
}

// The lid turned a few times, a little each.
async function twist(g, jar, n) {
  for (let k = 0; k < n; k++) { jar.lid.turn++; await wait(170, g); }
}

export default {
  label: 'Sleeps curled up in a jar',
  sleep: {
    zeds(me) {
      const jar = jars.get(me);
      return jar ? { x: jar.x + 5 * me.s, y: jar.y - (RIM + 4) * me.s } : null;
    },
    async fallAsleep(g) {
      const me = g.me, s = me.s, p = me.pose;
      jars.delete(me);
      const jar = await getIn(g);
      jars.set(me, jar);
      // It curls up and screws the lid on from inside.
      curl(me, true);
      me.jump = BOTTOM * s;
      p.eyes = 'up';
      await animate(360, g, t => { jar.lid.down = t; });
      await twist(g, jar, 4);
      fx.star(jar.x - 6 * s, jar.y - (RIM + 3) * s, 380);
      bubbles(me, me.x, me.y - 8 * s, waterOf(me), 2);
    },
    // It stays on the jar's bottom; a bubble or two rises now and then.
    sleeping(me, now) {
      const jar = jars.get(me);
      if (!jar) return;
      me.jump = BOTTOM * me.s;
      if (now > (jar.bubbleAt || 0)) {
        jar.bubbleAt = now + rand(1800, 3600);
        bubbles(me, me.x + rand(-3, 3) * me.s, me.y - 7 * me.s, waterOf(me), 1, 9);
      }
    },
    async wakeUp(g) {
      const me = g.me, s = me.s, p = me.pose, jar = jars.get(me);
      jars.delete(me);
      if (!jar) { curl(me, false); return; }
      // It uncurls, unscrews the lid from inside, and pops it off.
      curl(me, false);
      me.jump = BOTTOM * s;
      p.eyes = 'up';
      await twist(g, jar, 4);
      jar.lid.side = Math.random() < 0.5 ? 1 : -1;
      pulse(me, 'stretch');
      fx.star(jar.x, jar.y - (RIM + 6) * s, 380);
      await animate(420, g, t => { jar.lid.off = t; });
      jar.lid.down = 0;
      await getOut(g, jar);
    },
  },
};
