// Duke's Snooze artwork: down on his back, his red nose pointing up, hands on his belly.
import { wait, animate } from '../core.js';
import { lieDown, getUp, bodyPoint } from './snooze.js';

export default {
  label: 'Snoozes with his nose in the air',
  sleep: {
    zeds: me => { const q = bodyPoint(me, [9, 9]); return { x: q.x + 2 * me.s, y: q.y - 3 * me.s }; },
    async fallAsleep(g) {
      const me = g.me;
      await lieDown(g, 600);
      me.pose.armL = me.pose.armR = -0.45;
      await wait(300, g);
    },
    sleeping(me, now) { me.bob = -Math.round((0.5 + 0.5 * Math.sin(now / 1100)) * 0.5 * me.s); },
    async wakeUp(g) {
      const me = g.me;
      me.bob = 0;
      me.pose.armL = me.pose.armR = 'up';
      await wait(300, g);
      await getUp(g, 450);
      await animate(260, g, t => { me.pose.armL = me.pose.armR = 2.3 * (1 - t); });
      me.pose.armL = me.pose.armR = 'side';
    }
  }
};
