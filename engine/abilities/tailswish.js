// How a cow has always dealt with bugs: with her tail, and without looking. She turns her back on the
// pest and lets it come. Her tail swishes once, lazily, and tickles it; then up it goes, and down it
// comes round like a whip and sends the pest flying. She chews on, as if nothing had happened.

import { wait, animate, lerp, easeInOut, easeOut } from '../core.js';
import { setShape } from '../companion.js';
import { killMite, miteTo, standHere } from '../acts.js';
import * as fx from '../particles.js';
import { knockFlying } from './knockback.js';

const REAR = 3;                  // where the pest is in reach of the tuft, her pixels behind her back end
const WHIP = ['#FFFFFF', '#E2D8D2'];

export default {
  label: 'Swishes it off with her tail',
  async attack(g, mite) {
    const me = g.me, p = me.pose, s = me.s, dir = Math.sign(mite.x - me.x) || 1;
    standHere(me);
    // Her back to it, her eyes shut.
    setShape(me, 'side', 'side', -dir);
    const coming = miteTo(g, mite, me.x + dir * (me.shapes.side.bw / 2 + REAR) * s, 620);
    coming.catch(() => {});
    let flying = null;
    try {
      await wait(300, g);
      p.eyes = 'closed';
      await coming;
      // One lazy swish, that way and back.
      await animate(520, g, t => { p.tail = 0.7 * Math.sin(Math.PI * t); });
      await wait(120, g);
      // Up it goes, high over her back...
      await animate(300, g, t => { p.tail = 2.3 * easeOut(t); me.rot = dir * 0.05 * t; });
      await wait(90, g);
      // ...and round like a whip.
      await animate(110, g, t => { p.tail = lerp(2.3, 0.75, t * t); me.rot = dir * 0.05 * (1 - t); });
      const tip = { x: me.x + dir * (me.shapes.side.bw / 2 + REAR) * s, y: me.y - 3 * s };
      fx.burst(tip.x, tip.y, s, WHIP, 7, 12, 0, 260);
      flying = knockFlying(g, mite, dir, { far: 22, high: 13, ms: 680 });
      flying.catch(() => {});                               // awaited below
      await animate(420, g, t => { p.tail = 0.75 * (1 - easeInOut(t)) + 0.25 * Math.sin(t * Math.PI * 4) * (1 - t); });
      p.tail = 0;
      // Has something happened? She looks round, and doesn't mind.
      p.eyes = 'center';
      await flying;
    } finally { p.tail = 0; me.rot = 0; p.eyes = 'center'; }
    if (mite.alive) killMite(mite);
    await wait(200, g);
    setShape(me, 'normal', 'front');
    await wait(180, g);
  },
};
