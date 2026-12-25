// How the Lisp Alien sleeps: tucked in between two brackets, like everything it knows. It sinks down
// onto its belly, rolls in its arm, flag and all, and its five eyes shut one after the other, while a
// bracket slides in on either side. They breathe with it, out and in. The last eye isn't so sure: it
// opens now and then and has a look round. (The brackets: brackets.js; the looks "shut1" to "shut4":
// that many of its eyes shut.)

import { wait, animate, easeOut } from '../core.js';
import { setShape } from '../companion.js';
import { standHere } from '../acts.js';
import { props } from '../stage.js';
import * as fx from '../particles.js';
import { around, bracketsProp } from './brackets.js';

const TALL = 14, GAP = 10.5;           // the brackets, and how far out they stand (its pixels)
const OFF = 1.5;                       // the pair's middle, from its own toward its face (its arm sticks out there)
const BREATH = 3600;                   // ms, out and in
const PEEK = 7400, LOOK = 1300;        // ms from one look round to the next, and how long it takes
const naps = new WeakMap();
const middle = me => me.x + me.face * OFF * me.s;

export default {
  label: 'Sleeps between two brackets',
  sleep: {
    async fallAsleep(g) {
      const me = g.me, p = me.pose;
      standHere(me);
      setShape(me, 'lie', 'front');
      p.armR = 1.2;
      await wait(260, g);
      p.armR = 'none';
      const pair = bracketsProp(me);
      naps.set(me, pair);
      const sliding = animate(900, g, t => around(me, pair, middle(me), me.y, GAP + 5 * (1 - easeOut(t)), TALL * easeOut(Math.min(1, t * 2.5))));
      sliding.catch(() => {});
      for (let k = 1; k <= 4; k++) { p.variant = `shut${k}`; await wait(300, g); }
      p.eyes = 'left'; await wait(350, g);
      p.eyes = 'right'; await wait(350, g);
      p.variant = null; p.eyes = 'closed';
      await sliding;
      await wait(200, g);
    },
    sleeping(me, now) {
      const pair = naps.get(me), p = me.pose, at = now % PEEK;
      if (props.has(pair)) around(me, pair, middle(me), me.y, GAP + Math.round(0.5 + 0.5 * Math.sin(now * 2 * Math.PI / BREATH)), TALL);
      const peeks = at > PEEK - LOOK;
      p.variant = peeks ? 'shut4' : null;
      p.eyes = !peeks ? 'sleep' : at < PEEK - LOOK / 2 ? 'left' : 'right';
    },
    zeds: me => ({ x: me.x + me.face * 4 * me.s, y: (me.bbox ? me.bbox.t : me.y - 12 * me.s) - me.s }),
    async wakeUp(g) {
      const me = g.me, p = me.pose, pair = naps.get(me);
      naps.delete(me);
      p.eyes = 'center';
      for (let k = 4; k >= 1; k--) { p.variant = `shut${k}`; await wait(140, g); }
      p.variant = null;
      setShape(me, 'normal', 'front');
      if (props.has(pair)) {
        await animate(300, g, t => { around(me, pair, middle(me), me.y, GAP + 5 * t, TALL * (1 - t)); });
        props.delete(pair);
      }
      p.armR = 'side';
      fx.star(me.x + me.face * 13 * me.s, me.y - 19 * me.s, 420);
      await wait(200, g);
    },
  },
};
