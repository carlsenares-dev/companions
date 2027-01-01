// The silk pays out from his belly. He finishes the turn before his head touches down.
import { animate, easeInOut, easeOut } from '../core.js';
import { props } from '../stage.js';
import { bodyPoint } from './snooze.js';
import { threadProp } from './webthread.js';
import { letDown } from './letdown.js';

export default {
  label: 'Head first',
  size: 'medium',
  down: true,
  travel(spot, g, from) {
    const me = g.me, p = me.pose;
    let thread;
    function cast(out) {
      thread ??= threadProp(me, () => bodyPoint(me, [6, 10]), () => ({ x: me.x, y: 0 }));
      thread.out = out;
    }
    return letDown(spot, g, from, {
      sink: 26, opens: 440,
      async leave(g) {
        p.eyes = 'up';
        await animate(240, g, t => cast(easeOut(t)));
      },
      frame({ t, left, open }) {
        if (!open) return;
        cast(Math.min(1, open * 3));
        const turn = Math.min(1, open, t / 430, left / 13);
        me.rotAround = 'center';
        me.rot = Math.PI * easeInOut(turn) * me.face;
        p.eyes = turn === 1 ? 'up' : 'down';
        p.legs = 'walk'; p.stride = t / 90;
        p.armL = 1 + 0.6 * Math.sin(p.stride);
        p.armR = 2 - p.armL;
      },
      async lands(g) {
        if (thread) await animate(260, g, t => { thread.out = 1 - t * t; });
      },
      clean: () => props.delete(thread),
    });
  },
};
