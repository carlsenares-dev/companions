// Tape everywhere (Mixtape): in the middle of a song its reels jam and stutter, and out spills the
// tape, curl after curl, to both sides over the ground. It looks left, it looks right: oh no. One
// careful pull, nothing. So it slurps it all back in like spaghetti, reels whirling, the last end
// whips up past its nose, and out comes one small crooked note.

import { env, wait, animate, lerp, easeOut, clamp } from '../core.js';
import { setShape, pulse } from '../companion.js';
import { standHere } from '../acts.js';
import { props } from '../stage.js';
import { runReels, note, drawTape } from './tapereels.js';

const FAR = 20;                  // how far the tangle spreads to either side, its pixels
const CURLS = 4.2;               // curls to a side

// The tangle, `out` 0..1 of it: from its bottom edge along the ground to both sides in curls, the
// loose end last (whip lifts it).
function tangleProp(me) {
  const tangle = { kind: 'tapetangle', owner: me, out: 0, shake: 0, whip: 0, drawFront(now) {
    if (tangle.out <= 0) return;
    const s = me.s;
    for (const side of [-1, 1]) {
      const pts = [[me.x + side * 3 * s, me.y - 2 * s]], long = side < 0 ? tangle.out * 0.85 : tangle.out;
      for (let i = 1; i <= 64; i++) {
        const u = i / 64;
        if (u > long) break;
        const a = u * CURLS * 2 * Math.PI + (side < 0 ? 0.9 : 0), r = 0.8 + 2.6 * u + 0.6 * Math.sin(u * 9 + side);   // bigger curls further out
        const x = lerp(4, FAR, u) + r * Math.sin(a) + tangle.shake * Math.sin(now / 28 + i * 0.5);
        const end = tangle.whip * clamp((u - long + 0.25) / 0.25, 0, 1);
        pts.push([clamp(me.x + side * x * s, 0, env.W - s), me.y - (1 + r * (1 - Math.cos(a)) * 0.95 + end * 9) * s]);
      }
      drawTape(me, pts, now);
    }
  } };
  props.add(tangle);
  return tangle;
}

export default {
  label: 'Tape mess',
  size: 'medium',
  async idle(g) {
    const me = g.me, p = me.pose, s = me.s;
    standHere(me);
    setShape(me, 'normal', 'front');
    const reels = runReels(g, 9), tangle = tangleProp(me);
    try {
      note(me);
      await wait(480, g);
      note(me);
      await wait(420, g);
      // It jams: the reels stutter, and curl after curl spills out.
      p.eyes = 'wide';
      for (let k = 0; k < 4; k++) {
        reels.rate = k % 2 ? 16 : -10;
        const from = tangle.out;
        me.rot = (k % 2 ? 1 : -1) * 0.05;
        await animate(230, g, t => { tangle.out = from + 0.25 * easeOut(t); });
      }
      me.rot = 0;
      reels.rate = 0;
      await wait(350, g);
      for (const look of ['left', 'right', 'down']) { p.eyes = look; await wait(430, g); }
      // One careful pull. It doesn't budge.
      p.eyes = 'closed';
      Object.assign(p, { armL: 'down', armR: 'down' });
      await animate(620, g, t => { reels.rate = -3 * Math.sin(Math.PI * t); tangle.shake = 0.5 * Math.sin(Math.PI * t); tangle.out = 1 - 0.07 * Math.sin(Math.PI * t); me.rot = 0.03 * Math.sin(t * 40); });
      me.rot = 0; tangle.shake = 0;
      p.eyes = 'center';
      await wait(420, g);
      // Then all of it at once.
      p.eyes = 'up';
      reels.rate = -30;
      await animate(1150, g, t => {
        tangle.out = 1 - t * t * 0.86; tangle.shake = 0.7;
        me.jump = Math.abs(Math.sin(t * 26)) * 0.9 * s;
      });
      await animate(230, g, t => { tangle.whip = Math.sin(Math.PI * t); tangle.out = 0.14 * (1 - t * t); });
      tangle.out = 0;
      reels.rate = 0;
      me.jump = 0;
      Object.assign(p, { armL: 'side', armR: 'side', eyes: 'closed' });
      pulse(me, 'squash');
      await wait(420, g);
      // Hic.
      p.eyes = 'wide';
      note(me);
      await animate(220, g, t => { me.jump = 3 * s * Math.sin(Math.PI * t); });
      p.eyes = 'center';
      await wait(600, g);
    } finally {
      reels.stop();
      props.delete(tangle);
      Object.assign(me, { rot: 0, jump: 0 });
      Object.assign(p, { armL: 'side', armR: 'side', eyes: 'center' });
    }
  },
};
