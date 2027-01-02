// Only his cap (Heinzel), his own way with the mouse pointer: it comes close, and he's gone. His cap falls
// down and stands there. Now and then it lifts a little and two eyes look whether you're still there. You
// are: down it goes. Leave him alone, or keep the pointer still for a while, and he comes up again.

import { clockNow } from '../clock.js';
import { wait, rand } from '../core.js';
import { target, eyesOn } from '../pointer-moves.js';
import { distanceTo, restingFor } from '../pointer.js';
import { standHere } from '../acts.js';
import { vanish, peek, duck, comeUp } from './capgone.js';

const NEAR = 32;                 // this close (its pixels), the pointer is looking at him
const PATIENCE = 18000;          // ms he stays under it at most

export default {
  label: 'Hides in cap',
  pointer: {
    size: 'small',
    again: [20, 60],
    async play(g, { shown }) {
      const me = g.me, t0 = clockNow();
      standHere(me);
      if (!me.anchor) return;
      await vanish(g);
      for (let k = 0; clockNow() - t0 < (shown ? 9000 : PATIENCE); k++) {
        await wait(rand(1100, 1900), g);
        await peek(g, [], 0);
        const q = target(me, shown);
        if (q) eyesOn(me, q);
        await wait(520, g);
        // (A Show me's pointer may well stand still: twice he's shy of it all the same.)
        const watched = q && distanceTo(me, q) < NEAR * me.s && (shown ? k < 2 : restingFor() < 2500);
        if (!watched) break;
        await duck(g);
      }
      me.pose.eyes = 'center';
      await wait(200, g);
      await comeUp(g);
      await wait(200, g);
    },
  },
};
