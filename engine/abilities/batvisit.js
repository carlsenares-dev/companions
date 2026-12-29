// A little bat comes to visit (the Jack-o'-lantern): it flutters in out of nowhere, circles its head
// once and settles on its stem, wings folded. The pumpkin beams up at it and holds very still while
// the bat dozes off up there; it rocks ever so gently, its candle low so as not to wake it. Then
// the bat blinks awake, stretches, and flutters off, and the pumpkin waves a vine after it.

import { clockNow } from '../clock.js';
import { wait, animate, lerp, rand, easeInOut } from '../core.js';
import { setShape } from '../companion.js';
import { standHere } from '../acts.js';
import { props } from '../stage.js';
import * as fx from '../particles.js';
import { bodyPoint } from './snooze.js';
import { batsProp } from './batlift.js';
import { light } from './candlelight.js';
import { ownLookOf, painted } from './anybody.js';
import { headTop } from './ontop.js';

// The top of its stem, where the bat sits (on top of its hat, when it wears one): of its head, without a stem.
function stemTop(me) {
  const { stem } = me.design.body, q = stem || !painted(me) ? bodyPoint(me, stem || [7, 0]) : headTop(me);
  return { x: q.x, y: me.bbox ? Math.min(q.y, me.bbox.t + me.s / 2) : q.y };
}

export default {
  label: 'Bat visit',
  size: 'big',
  async idle(g) {
    const me = g.me, p = me.pose, s = me.s;
    standHere(me);
    setShape(me, 'normal', 'front');
    await wait(200, g);
    const bats = batsProp(me), side = Math.random() < 0.5 ? -1 : 1;
    let candle = null;
    try {
      // In it flutters, round its head once, and down onto the stem.
      const from = { x: me.x + side * rand(50, 70) * s, y: me.y - rand(40, 55) * s }, t0 = clockNow(), IN = 1500;
      bats.list = [{ at: now => {
        const t = Math.min(1, (now - t0) / IN), top = stemTop(me), k = easeInOut(t);
        const loop = Math.sin(k * Math.PI) * 9 * s;            // a loop round its head on the way
        return { x: lerp(from.x, top.x, k) + Math.cos(k * Math.PI * 2) * loop * -side * 0.6, y: lerp(from.y, top.y, k) - loop * 0.8 + Math.sin(k * Math.PI * 2) * 3 * s, alpha: Math.min(1, t * 5) };
      } }];
      await wait(IN, g);
      let look = 'sit';
      bats.list = [{ at: () => { const top = stemTop(me); return { x: top.x, y: top.y, alpha: 1, sitting: look }; } }];
      fx.burst(stemTop(me).x, stemTop(me).y, s, ['#E9E2D8'], 3, 3, 0, 200);
      // It beams up at it.
      p.variant = 'happy';
      if (!ownLookOf(me, 'happy')) p.eyes = 'up';
      await animate(500, g, t => { me.rot = 0.05 * Math.sin(t * Math.PI * 2); });
      me.rot = 0;
      await wait(500, g);
      // The bat dozes off; it holds still, its candle low, rocking ever so gently.
      Object.assign(p, { variant: null, eyes: 'center' });
      look = 'doze';
      candle = light(me, 'low');
      fx.zed(stemTop(me).x + 4 * s, stemTop(me).y - 6 * s, s);
      await animate(2800, g, t => { me.rot = 0.02 * Math.sin(t * Math.PI * 4); });
      me.rot = 0;
      // Awake: a blink, a stretch, and off it flutters; it waves a vine after it.
      look = 'sit';
      candle.done(); candle = null;
      await wait(450, g);
      const top0 = stemTop(me), off = clockNow(), away = -side;
      bats.list = [{ at: now => {
        const t = (now - off) / 1400;
        return { x: top0.x + away * t * 60 * s + Math.sin(t * 10) * 3 * s, y: top0.y - t * 40 * s - Math.sin(t * Math.PI) * 6 * s, alpha: 1 - Math.max(0, t - 0.7) / 0.3 };
      } }];
      p.armR = 'up';
      for (let k = 0; k < 3; k++) { p.armR = k % 2 ? 'hold' : 'up'; await wait(220, g); }
      p.armR = 'side';
      await wait(500, g);
    } finally {
      props.delete(bats);
      candle?.done();
      Object.assign(p, { armR: 'side', variant: null, eyes: 'center' });
      me.rot = 0;
    }
  },
};
