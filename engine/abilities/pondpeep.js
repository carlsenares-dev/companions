// Sleeping like a frog: a little pond wells up where it is, in it hops with a splash, and down it
// sinks until only its shut eyes look out of the water, a water lily on its head. Bubbles come up as
// it breathes. Waking, it climbs out, shakes itself dry, and the pond drains away. With no room for a
// pond it dozes where it sits.

import { clockNow } from '../clock.js';
import { wait, animate, lerp, rand } from '../core.js';
import { aboveHead } from '../companion.js';
import { props } from '../stage.js';
import { blit, sprite } from '../pixels.js';
import { pond, pondRoom, walkOver, rise, sink, waterLine, waterOf, shakeDry } from './pond.js';
import { bubbles, splash } from './water.js';
import { plainLook } from './ownlook.js';

const R = 13;                       // its pond's size (its pixels either side of the middle)
const DEEP = 2;                     // how many more of its rows go under than the pond is deep, its pixels
const naps = new WeakMap();
const LILY = sprite(['...P.P...', '.P.PPP.P.', 'PpPPPPPpP', '.PpPYPpP.', 'ggggggggg'].join('\n'), { P: '#FFB3D1', p: '#F06A9E', Y: '#FFE07A', g: '#2F7A34' }, -5, -5);

export default {
  label: 'Sleeps in a pond, only its eyes out of the water',
  sleep: {
    zeds: aboveHead,
    async fallAsleep(g) {
      const me = g.me, p = me.pose, s = me.s, room = me.anchor?.rest === 'stand' ? pondRoom(me, R) : null;
      naps.delete(me);                                       // (one that was interrupted is over)
      p.sit = false;
      if (!room || !await walkOver(g, room.ledge, room.x)) { Object.assign(p, { variant: 'hum', eyes: 'closed' }); return; }
      plainLook(me);
      const prop = pond(me, room.ledge, me.x, { r: R, look: 'pond' });
      await rise(g, prop);
      // In with a splash, and down until only its eyes show.
      await animate(420, g, t => { me.jump = 11 * s * 4 * t * (1 - t); });
      me.jump = 0;
      splash(me, me.x, waterLine(prop), waterOf(prop), 1);
      const nap = { prop, lily: null, next: clockNow() + 1500, wet: false };
      naps.set(me, nap);
      await wait(500, g);
      p.eyes = 'left'; await wait(260, g);
      p.eyes = 'right'; await wait(260, g);
      p.eyes = 'closed';
      p.variant = 'hum';
      await animate(700, g, t => { me.sink = DEEP * t / me.shape.bh; });
      nap.lily = { kind: 'lilypad', owner: me, alpha: 0, drawFront(now) { if (me.bbox) blit(LILY, Math.round(me.x), me.bbox.t + s, s, now, null); } };
      props.add(nap.lily);
      await animate(300, g, t => { nap.lily.alpha = t; });
    },
    sleeping(me, now) {
      const nap = naps.get(me);
      if (!nap) return;
      me.sink = (DEEP + (Math.sin(now / 1100) > 0 ? 1 : 0)) / me.shape.bh;      // breathing slowly, up and down
      if (now > nap.next && me.alpha > 0) {
        nap.next = now + rand(900, 2200);
        bubbles(me, me.x + rand(-4, 4) * me.s, waterLine(nap.prop) + 2 * me.s, waterOf(nap.prop), 2, 9);
      }
    },
    async wakeUp(g) {
      const me = g.me, p = me.pose, s = me.s, nap = naps.get(me);
      naps.delete(me);
      p.eyes = 'center';
      const from = me.sink || 0;
      if (nap) {
        await wait(250, g);
        await animate(300, g, t => { me.sink = from * (1 - t); if (nap.lily) nap.lily.alpha = 1 - t; });
        props.delete(nap.lily);
      }
      me.sink = 0;
      p.variant = null;
      if (nap && props.has(nap.prop)) {
        await animate(320, g, t => { me.jump = lerp(0, 7 * s, 4 * t * (1 - t)); });
        me.jump = 0;
        await shakeDry(g, waterOf(nap.prop));
        await sink(g, nap.prop);
      }
      plainLook(me);
      await wait(120, g);
    },
  },
};
