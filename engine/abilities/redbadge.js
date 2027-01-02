// A red badge, as an app's icon gets when something is waiting: pop, there's a 1 on its corner. It has a look at that. A 2. A 3.
// They come faster and faster, each with a small start, and at "9+" it has had enough: eyes shut, it shakes itself like a wet
// dog until the badge flies off, bounces once and is gone. It looks after it, and gives a happy hop.

import { wait, animate, lerp, easeOut } from '../core.js';
import { setShape, pulse } from '../companion.js';
import { standHere, happyHop } from '../acts.js';
import { props } from '../stage.js';
import * as fx from '../particles.js';
import { popIn } from './badge.js';
import { cornerBadge, RED } from './cornerbadge.js';

const MOST = 9, FIRST = 620, LAST = 130;                     // one more every so many ms, at first and at the end

export default {
  label: 'Red badge',
  size: 'medium',
  async idle(g) {
    const me = g.me, p = me.pose, s = me.s;
    if (!me.anchor || me.anchor.rest === 'lean') return;
    standHere(me);
    setShape(me, 'normal', 'front');
    await wait(250, g);
    const badge = cornerBadge(me, { side: 1, text: '1', look: RED });
    try {
      p.eyes = 'wide';
      pulse(me, 'squash');
      await animate(240, g, t => { badge.k = popIn(t); });
      p.eyes = 'right';
      await wait(FIRST, g);
      for (let n = 2; n <= MOST + 1; n++) {
        const k = (n - 2) / (MOST - 1), ms = lerp(FIRST, LAST, easeOut(k));
        badge.text = n > MOST ? `${MOST}+` : String(n);
        if (n > 4) p.eyes = n % 2 ? 'wide' : 'right';
        await animate(ms, g, t => { badge.k = 1 + 0.3 * Math.max(0, 1 - t * ms / 130); me.jump = Math.round(Math.sin(Math.PI * Math.min(1, t * ms / 130)) * (0.4 + k)) * s; });
      }
      badge.k = 1; me.jump = 0;
      // Far too many. A look at you, eyes shut, and it shakes itself.
      p.eyes = 'center';
      await wait(650, g);
      p.eyes = 'closed'; p.armL = p.armR = 'up';
      me.rotAround = 'feet';
      await animate(620, g, t => { me.rot = 0.16 * Math.sin(t * Math.PI * 9) * Math.min(1, t * 3); });
      // Off it flies.
      const from = badge.at(), ground = me.y - 2.5 * s, far = 13 * s;
      badge.loose = { ...from };
      p.eyes = 'right';
      await animate(560, g, t => {
        me.rot *= 0.8;
        badge.loose = { x: from.x + far * 0.75 * t, y: from.y + (ground - from.y) * t * t - 12 * s * t * (1 - t) };
        badge.turn = t * Math.PI * 2;
      });
      me.rot = 0; p.armL = p.armR = 'side';
      fx.burst(badge.loose.x, ground + 2 * s, s, [RED.fill, '#FFB3B3'], 6, 5, 0, 300);
      const x = badge.loose.x;
      await animate(380, g, t => { badge.loose = { x: x + far * 0.25 * t, y: ground - 5 * s * 4 * t * (1 - t) }; badge.turn = t * Math.PI; badge.alpha = 1 - t * t; });
      props.delete(badge);
      await wait(350, g);
      p.eyes = 'center';
      await happyHop(g, 1);
    } finally {
      props.delete(badge);
      Object.assign(me, { rot: 0, jump: 0 });
      Object.assign(p, { armL: 'side', armR: 'side', eyes: 'center' });
    }
    await wait(200, g);
  },
};
