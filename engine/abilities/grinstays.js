// A grin without a cat (the Cheshire Cat): it vanishes quite slowly, from the end of its tail on, and its grin stays
// for some time after the rest of it has gone. The grin looks about, goes for a little walk, clacks its teeth. Then
// the cat comes back to it, and not always in the right order: the grin is upside down (it looks quite sad like
// that, until it notices), or its eyes turn up under it.

import { wait, animate, chance, clamp, lerp, isCurrent, easeInOut, easeOut } from '../core.js';
import { setShape, pulse } from '../companion.js';
import { standHere } from '../acts.js';
import { baseOf } from '../travel.js';
import * as fx from '../particles.js';
import { inPieces, vanish, chatter } from './vanishing.js';

// Back it comes, piece by piece, each with a little pop: which, and how long that takes.
async function comeBack(g, it, order, ms = 230) {
  for (const piece of order) await animate(ms, g, t => { it.show[piece] = t; });
}

export default {
  label: 'Grin stays',
  size: 'small',
  async idle(g) {
    const me = g.me, p = me.pose;
    standHere(me);
    if (!me.anchor) return;
    setShape(me, 'normal', 'front');
    await wait(260, g);
    const cat = inPieces(me), [it] = cat.list, grin = it.off.grin, eyes = it.off.eyes;
    try {
      p.eyes = 'right'; await wait(300, g);
      await vanish(g, it, 2700);
      p.eyes = 'center';
      await wait(900, g);
      // The grin goes for a walk, as far as there's room.
      const q = baseOf(me.anchor)?.geom(), s = me.s, room = q ? [q.x1 + 7 * s - me.x, q.x2 - 5 * s - me.x].map(v => v / s) : [0, 0];
      const right = clamp(9, 0, Math.max(0, room[1])), left = clamp(-9, Math.min(0, room[0]), 0);
      for (const to of [left, right]) {
        const from = grin.x, ms = 90 * Math.abs(to - from) + 120;
        await animate(ms, g, t => { grin.x = lerp(from, to, easeInOut(t)); grin.y = -1.6 * Math.abs(Math.sin(Math.PI * t * Math.max(1, Math.round(Math.abs(to - from) / 6)))); });
        await wait(280, g);
      }
      await animate(780, g, t => { it.jaw = t < 1 ? chatter(t * 780) : 0; });
      await wait(260, g);
      const back = grin.x;
      if (chance(0.5)) {
        // Upside down: it looks quite sad like that.
        await animate(420, g, t => { grin.x = lerp(back, 0, easeInOut(t)); grin.y = -4 * Math.sin(Math.PI * t); grin.rot = Math.PI * easeInOut(t); });
        await comeBack(g, it, ['eyes', 'ears', 'head']);
        await wait(500, g);
        for (const look of ['left', 'right', 'down']) { p.eyes = look; await wait(330, g); }
        p.eyes = 'wide'; await wait(420, g);
        await animate(300, g, t => { grin.rot = Math.PI * (1 + easeInOut(t)); grin.y = -2 * Math.sin(Math.PI * t); });
        grin.rot = 0; grin.y = 0;
        p.eyes = 'center';
      } else {
        // Its eyes turn up under it.
        await animate(420, g, t => { grin.x = lerp(back, 0, easeInOut(t)); grin.y = -3 * easeOut(t); });
        eyes.y = 6;
        await comeBack(g, it, ['eyes']);
        for (const look of ['left', 'right', 'up']) { p.eyes = look; await wait(380, g); }
        p.eyes = 'wide'; await wait(420, g);
        await animate(420, g, t => { const k = easeInOut(t); eyes.y = 6 * (1 - k); eyes.x = -5 * Math.sin(Math.PI * k); grin.y = -3 * (1 - k); grin.x = 5 * Math.sin(Math.PI * k); });
        eyes.x = eyes.y = grin.x = grin.y = 0;
        p.eyes = 'center';
        await comeBack(g, it, ['ears', 'head']);
      }
      fx.star(me.x + 4 * s, me.y - 12 * s, 360);
      await comeBack(g, it, ['body', 'tail'], 300);
    } finally {
      cat.done();
      if (isCurrent(g)) p.eyes = 'center';
    }
    pulse(me, 'stretch');
    await wait(420, g);
  },
};
