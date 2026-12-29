// Asleep by day (Heinzel): while somebody is about there's nothing for him to do, so he sits down, pulls his
// cap over his eyes and sleeps, his beard going up and down. When it gets quiet, and the pointer hasn't
// moved for a while, he pushes the cap up. Time to go to work.

import { clockNow } from '../clock.js';
import { wait, rand, isCurrent } from '../core.js';
import { setShape } from '../companion.js';
import { standHere } from '../acts.js';
import * as fx from '../particles.js';
import { unseen } from './capgone.js';

const LEAST = 6000, MOST = 26000;                // ms he sleeps
const QUIET = 6000;                              // ms without the pointer that wake him

export default {
  label: 'Day nap',
  size: 'small',
  async idle(g) {
    const me = g.me, p = me.pose, shown = !me.idle;
    if (!shown && unseen(QUIET)) return;           // (nobody there: no time to sleep)
    standHere(me);
    if (!me.anchor) return;
    try {
      setShape(me, 'normal', 'front');
      p.armL = p.armR = 'up'; p.eyes = 'closed'; p.variant = 'oh';
      await wait(700, g);
      p.armL = p.armR = 'side'; p.variant = null; p.legs = 'none';
      me.shape = { ...me.shapes.normal, leg: 0 };
      me.target = { ...me.shape, view: 'front', face: me.face };
      await wait(300, g);
      p.armR = 'head';
      await wait(260, g);
      p.variant = 'capdown';
      await wait(160, g);
      p.armR = 'side';
      const t0 = clockNow(), end = t0 + (shown ? LEAST : rand(LEAST, MOST));
      for (let k = 0; clockNow() < end; k++) {
        if (!shown && clockNow() - t0 > LEAST && unseen(QUIET)) break;
        p.breath = k % 2 === 0;
        if (k % 2) fx.zed(me.x + 4 * me.s, me.y - 11 * me.s, me.s);
        await wait(850, g);
      }
      p.breath = false;
      p.armR = 'head';
      await wait(220, g);
      p.variant = null; p.eyes = 'left';
      await wait(380, g);
      p.armR = 'side'; p.eyes = 'right';
      await wait(380, g);
    } finally {
      if (isCurrent(g)) Object.assign(p, { variant: null, eyes: 'center', armL: 'side', armR: 'side', legs: 'stand', breath: false });
    }
    setShape(me, 'normal', 'front');
    await wait(200, g);
  },
};
