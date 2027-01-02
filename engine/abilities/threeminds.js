// Three heads, three minds: each head does as it likes for a moment. The near one barks at nothing
// in particular, the middle one gives an enormous yawn, the far one sniffs the air, nose twitching.
// Then all three notice the others, look at each other, and shake it off together.
//
// For a companion with three heads (heads.js: Cerberus).

import { clockNow } from '../clock.js';
import { wait, animate, chance } from '../core.js';
import { setShape, pulse } from '../companion.js';
import * as fx from '../particles.js';
import { headsOf, barkLines, mouthOf } from './heads.js';

export default {
  label: 'Three minds',
  size: 'small',
  async idle(g) {
    const me = g.me, s = me.s, p = me.pose, face = me.view === 'side' ? me.face : chance(0.5) ? 1 : -1;
    if (me.anchor?.rest !== 'stand') return;
    setShape(me, 'side', 'side', face);
    await wait(300, g);
    const heads = headsOf(me), [far, mid, near] = heads.st;
    try {
      // All at once: a bark, a yawn, a sniff.
      far.sniff = true;
      const t0 = clockNow();
      await animate(1800, g, t => {
        const k = clockNow() - t0;
        // The near one barks, three times.
        const bark = Math.floor(k / 260);
        near.open = bark < 6 && bark % 2 === 0 ? 1 : 0;
        if (near.open && !near.barked) { near.barked = true; barkLines(me, 2, face); pulse(me, 'sideSquash'); }
        if (!near.open) near.barked = false;
        // The middle one yawns, slowly, eyes shut.
        mid.open = t > 0.25 && t < 0.75 ? 2 : 0; mid.shut = t > 0.2 && t < 0.8;
        // The far one sniffs, now and then a whiff of something.
        if (Math.random() < 0.06) { const m = mouthOf(me, 0); fx.emit({ kind: 'square', x: m.x + face * 3 * s, y: m.y - s, vx: -face * 6 * s, vy: -2 * s, life: 400, size: 0.4, color: '#E9E2D8', fade: 0.6 }); }
      });
      Object.assign(near, { open: 0 }); Object.assign(mid, { open: 0, shut: false }); far.sniff = false;
      // They notice one another, and shake it off together.
      p.eyes = 'wide';
      await wait(400, g);
      p.eyes = 'center';
      await animate(420, g, t => { me.rot = Math.sin(t * Math.PI * 8) * 0.05 * (1 - t); });
      me.rot = 0;
      await wait(200, g);
    } finally {
      heads.done();
      me.rot = 0;
    }
    setShape(me, 'normal', 'front');
    await wait(150, g);
  },
};
