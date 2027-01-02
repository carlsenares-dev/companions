// Grain by grain (Trickle, when it has all the time there is): only a few are left up there, and it watches them go, one after the
// other, the way one watches the rain on a window. Each is another color, and where it lands that color runs down the whole heap, over
// the last one, until there is a small rainbow. It counts on the last grain, and that one takes its time. So it shuts its eyes for a
// moment, and of course that is when it falls. Then it turns over, slowly, and all of it is sand again.

import { animate, easeInOut, isCurrent, lerp, wait } from '../core.js';
import { ALL, atAngle, grains, inBows, keepsHat, setGrains, showing, tipped, turnedOver, upright } from './runningsand.js';

const LEFT = 6, TURN = 1700;               // how many it watches; ms to turn over
const DROP = 520, RUNS = 480;              // ms one falls, and its color runs down the heap
const MID = 6, H = 15;

// Slowly over its edge and up again, on the spot.
async function turns(g, dir) {
  const me = g.me, up = grains(me);
  await keepsHat(g, async () => {
    await animate(TURN, g, t => { const a = Math.PI * easeInOut(t); atAngle(g, a, dir, up); me.jump = (tipped(a).high - H / 2) * me.s; });
    turnedOver(g, up);
  });
}
// The topmost square of the heap when so many are down there.
const heapTop = down => (down < 3 ? 12 : down < 9 ? 11 : down < 16 ? 10 : down < 24 ? 9 : 8);

export default {
  label: 'Last grains',
  size: 'small',
  async idle(g) {
    const me = g.me, p = me.pose, dir = Math.random() < 0.5 ? 1 : -1, { veil } = me;
    try {
      me.veil = () => null;                  // (Nothing else would say that it moves: its usual drawing, drawn as it moves.)
      let n = LEFT;
      // (Enough has to be up there. If it isn't, that's what it does first.)
      if (grains(me) < LEFT) { await turns(g, dir); n = LEFT - 2; }
      const had = grains(me);
      p.eyes = 'down';
      await animate(Math.max(900, (had - n) * 80), g, t => showing(g, { up: Math.round(lerp(had, n, easeInOut(t))), runs: 1.6 }));
      showing(g, { up: n, runs: 0 });
      await wait(360, g);
      const colors = [];
      for (let k = 0; k < n; k++) {
        const up = n - k - 1, down = ALL - up - 1, color = String(k + 1 + (LEFT - n)), last = !up, top = heapTop(down), before = inBows(down, colors);
        const at = r => showing(g, { up, down, runs: 0, tints: before, more: [[r, MID, color]] });
        // It comes to the edge, and there it is for a moment.
        at(6); await wait(last ? 480 : 130, g);
        at(7); await wait(last ? 560 : 130, g);
        if (last) { p.eyes = 'center'; await wait(430, g); p.eyes = 'closed'; await wait(190, g); }
        await animate(last ? DROP * 0.7 : DROP, g, t => at(Math.min(top, Math.floor(lerp(7, top + 0.99, last ? t * t : t)))));
        colors.push(color);
        await animate(RUNS, g, t => showing(g, { up, runs: 0, tints: inBows(down + 1, colors, Math.floor(t * 5)) }));
      }
      p.eyes = 'center'; await wait(260, g);
      p.eyes = 'down'; await wait(900, g);
      p.eyes = 'closed'; await wait(420, g);
      setGrains(me, 0, inBows(ALL, colors));
      p.eyes = 'center';
      await turns(g, dir);
      await wait(150, g);
    } finally {
      me.veil = veil;
      if (isCurrent(g)) { upright(g); p.eyes = 'center'; }
    }
  },
};
