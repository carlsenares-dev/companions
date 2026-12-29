// Jiggling, as an app's icons do while they're being arranged: a gray cross pops up on its corner and all of it starts to
// tremble. What's going on? It looks about, and then at the cross. Oh no, not that one. It shakes its head at it, leans away
// from it, and at last gives it a poke: pop, gone. The jiggling dies down, and it's glad it can stay.

import { clockNow } from '../clock.js';
import { wait, animate, easeOut, easeInOut } from '../core.js';
import { setShape } from '../companion.js';
import { standHere, happyHop } from '../acts.js';
import { props } from '../stage.js';
import * as fx from '../particles.js';
import { popIn } from './badge.js';
import { cornerBadge, GRAY } from './cornerbadge.js';

const TURN = 0.055, ONCE = 150;                              // how far it tilts to a side, and how long there and back takes (ms)

export default {
  label: 'Shakes',
  size: 'medium',
  async idle(g) {
    const me = g.me, p = me.pose, s = me.s;
    if (!me.anchor || me.anchor.rest === 'lean') return;
    standHere(me);
    setShape(me, 'normal', 'front');
    const cross = cornerBadge(me, { side: -1, look: GRAY }), t0 = clockNow(), much = { is: 0, lean: 0 };
    const shake = () => { me.rot = much.lean + much.is * TURN * Math.sin((clockNow() - t0) / ONCE * 2 * Math.PI); };
    const on = (ms, step = () => {}) => animate(ms, g, t => { step(t); shake(); });   // (it jiggles through all of it)
    try {
      me.rotAround = 'center';
      await on(260, t => { cross.k = popIn(t); much.is = t; });
      cross.k = 1; much.is = 1;
      p.eyes = 'wide';
      await on(500);
      for (const [eyes, ms] of [['right', 420], ['left', 420], ['right', 320]]) { p.eyes = eyes; await on(ms); }
      // The cross. It leans away from it, and shakes its head.
      p.eyes = 'left';
      await on(650);
      p.eyes = 'wide';
      await on(320, t => { much.lean = 0.14 * easeOut(t); });
      for (const eyes of ['left', 'right', 'left', 'right', 'left']) { p.eyes = eyes; await on(170); }
      await on(450);
      // A poke with its arm.
      p.eyes = 'closed'; p.armL = 'up';
      await on(130, t => { much.lean = 0.14 - 0.24 * easeInOut(t); });
      const q = cross.at();
      props.delete(cross);
      fx.burst(q.x, q.y, s, [GRAY.fill, '#FFFFFF', '#9AA2AD'], 9, 7, 0, 360);
      await on(420, t => { much.lean = -0.1 * (1 - easeOut(t)); });
      p.armL = 'side'; p.eyes = 'left';
      await on(800, t => { much.is = 1 - t; });
      me.rot = 0; p.eyes = 'center';
      await wait(200, g);
      await happyHop(g, 1);
    } finally {
      props.delete(cross);
      Object.assign(me, { rot: 0, jump: 0, rotAround: 'feet' });
      Object.assign(p, { armL: 'side', armR: 'side', eyes: 'center' });
    }
    await wait(200, g);
  },
};
