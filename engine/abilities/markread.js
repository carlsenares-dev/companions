// Marked as read (Unread): a pest is one more thing, and up goes its number as it comes closer, all
// the way to "9+". Enough! A check mark comes up on its belly, it takes a run and lands on the pest
// with it like a stamp. Read. Next. And it's back to nothing.

import { env, wait, animate, lerp, easeOut } from '../core.js';
import { setShape, pulse } from '../companion.js';
import { props } from '../stage.js';
import { miteTo, killMite } from '../acts.js';
import * as fx from '../particles.js';
import { drawPill, popIn, unitOf } from './badge.js';
import { fret } from './deepbreath.js';
import { worriesOf, setCount, showSign, relieved } from './worries.js';

const READ = '#2FAE6B';

// The check it leaves on what it has read, over (x, y), floating off as it fades.
function readMark(me, x, y) {
  const mark = { kind: 'readMark', owner: me, k: 0, up: 0, alpha: 1, drawFront() {
    env.ctx.globalAlpha *= mark.alpha;
    drawPill(env.ctx, { x, y: y - mark.up * me.s, u: unitOf(me.s), color: READ, icon: 'check', k: mark.k });
    env.ctx.globalAlpha /= mark.alpha || 1;
  } };
  props.add(mark);
  return mark;
}

export default {
  label: 'Marks it as read',
  async attack(g, mite) {
    const me = g.me, p = me.pose, s = me.s, dir = Math.sign(mite.x - me.x) || 1;
    setShape(me, 'normal', 'front');
    worriesOf(me);
    p.eyes = dir > 0 ? 'right' : 'left';
    let mark = null;
    const x0 = me.x;
    try {
      const coming = miteTo(g, mite, me.x + dir * 17 * s, 800);
      coming.catch(() => {});
      await fret(g, undefined, mite.foe ? { first: 60, last: 30 } : { first: 130, last: 60 });
      await coming;
      p.variant = null; p.eyes = 'closed';
      showSign(me, 'none');
      await wait(mite.foe ? 80 : 260, g);
      showSign(me, 'check');
      p.eyes = dir > 0 ? 'right' : 'left';
      pulse(me, 'squash');
      await wait(mite.foe ? 120 : 380, g);
      // Up, and down on it: stamped.
      const x1 = mite.foe ? mite.x - dir * 4 * s : mite.x;
      me.moving = true;
      p.armL = p.armR = 'up';
      await animate(380, g, t => { me.x = lerp(x0, x1, t); me.jump = 15 * s * 4 * t * (1 - t); });
      me.jump = 0;
      p.armL = p.armR = 'side';
      pulse(me, 'squash');
      mite.hit = 1;
      fx.burst(me.x, me.y - s, s, ['#FFFFFF', READ, mite.colors?.[0] || '#FFFFFF'], 14, 13, 0, 380);
      mark = readMark(me, x1 + (mite.foe ? dir * 6 * s : 0), me.y - 17 * s);
      await wait(120, g);
      // Off it again with a hop back, and there it lies, read.
      killMite(mite);
      const m = mark;
      const floating = animate(1100, g, t => { m.k = t < 0.2 ? popIn(t / 0.2) : 1; m.up = 5 * easeOut(t); m.alpha = t < 0.65 ? 1 : (1 - t) / 0.35; });
      floating.catch(() => {});
      await animate(320, g, t => { me.x = lerp(x1, x0, t); me.jump = 7 * s * 4 * t * (1 - t); });
      me.jump = 0; me.x = x0;
      setCount(me, 0);
      if (!mite.foe) relieved(me);
      await floating;
      if (!mite.foe) { await wait(400, g); relieved(me, false); }
    } finally {
      if (mark) props.delete(mark);
      me.jump = 0; me.moving = false;
      showSign(me, null);
      setCount(me, 0, { quiet: true });
      Object.assign(p, { variant: null, eyes: 'center', armL: 'side', armR: 'side' });
    }
  },
};
