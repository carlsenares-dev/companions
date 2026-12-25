// Woken by a spark (Frankenstein's Monster). He sleeps sitting up, under a quilt made of what was left over. And he wakes
// the way he did the first time: a little cloud comes, a spark goes into him, and he opens his eyes.

import { wait, animate, isCurrent, easeOut } from '../core.js';
import { setShape, snapShape, pulse } from '../companion.js';
import { standHere } from '../acts.js';
import * as fx from '../particles.js';
import { bolt, cloud, flash, zap, STORM_CLOUD } from './lightning.js';
import { props } from '../stage.js';

const SPARK = ['#FFFFFF', '#FFF6B0', '#FFD83A', '#6FCBFF', '#3E7BFF'];
const BREATH = 1700;                      // ms in, and as long out

function under(me, look) {
  const { art } = me.design.body.variants.nap;
  me.pose.variant = look;
  me.target = { bw: art[0].length, bh: art.length, leg: 0, view: 'front', face: 1 };
  snapShape(me);
}
function out(me) { me.pose.variant = null; setShape(me, 'normal', 'front'); snapShape(me); }

export default {
  label: 'Wakes up by lightning',
  sleep: {
    zeds: me => ({ x: me.x + 4 * me.s, y: me.y - 14 * me.s }),
    async fallAsleep(g) {
      const me = g.me, p = me.pose;
      standHere(me);
      setShape(me, 'normal', 'front');
      for (const eyes of ['down', 'closed', 'down']) { p.eyes = eyes; await wait(320, g); }
      // Down he sits, and up comes the quilt.
      await animate(260, g, t => { me.sink = 0.16 * t; });
      me.sink = 0;
      fx.puff(me.x, me.y - me.s, me.s);
      under(me, 'nap');
      p.eyes = 'closed'; await wait(300, g);
    },
    sleeping(me, now) {
      me.pose.breath = false;
      me.pose.variant = Math.floor(now / BREATH) % 2 ? 'nap2' : 'nap';
    },
    async wakeUp(g) {
      const me = g.me, p = me.pose, s = me.s, top = () => me.y - 13 * s;
      p.eyes = 'closed';
      const c = cloud(me, { x: me.x, y: top() - 8 * s, w: 14, h: 5, colors: STORM_CLOUD, grow: 0, flicker: 0.04 });
      try {
        const follow = () => { c.x = me.x; c.y = top() - 8 * s; };
        await animate(700, g, t => { follow(); c.grow = easeOut(t); });
        await animate(500, g, follow);
        bolt(me, () => ({ x: c.x, y: c.y }), () => ({ x: me.x, y: top() + s }), { hold: 200, fade: 160, forks: 1, colors: SPARK });
        await wait(90, g);
        flash(me, me.x, top() + 5 * s, 10, 320, SPARK);
        zap(me, me.x, top() + 3 * s, 10, 13, SPARK);
        me.tint = () => '#FFFDF0';
        await wait(70, g);
        me.tint = null; await wait(60, g);
        me.tint = () => '#FFF6B0'; await wait(60, g);
        me.tint = null;
        p.eyes = 'wide'; await wait(420, g);
        out(me);
        p.eyes = 'wide'; p.armL = p.armR = 'up';
        pulse(me, 'stretch');
        for (const side of [-1, 1]) zap(me, me.x + side * 6.5 * s, me.y - 7 * s, 5, 9, SPARK);
        await animate(420, g, t => { follow(); c.grow = 1 - t; });
        p.armL = p.armR = 'side'; await wait(200, g);
      } finally {
        props.delete(c);
        me.tint = null;
        if (isCurrent(g)) p.eyes = 'center';
      }
    },
    cutShort(me) { out(me); me.sink = 0; me.tint = null; },
  },
};
