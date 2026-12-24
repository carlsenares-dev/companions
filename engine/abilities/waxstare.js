// Look into the light (Lull), against a pest: it shines on it, and slow spots of its wax drift over the pest,
// up and down, up and down. The pest looks. The pest gets very sleepy. And over it falls. It nearly works on
// Lull, too: its own eyes close, and it wakes up with a start.

import { clockNow } from '../clock.js';
import { env, wait, animate, lerp } from '../core.js';
import { setShape } from '../companion.js';
import { props } from '../stage.js';
import * as fx from '../particles.js';
import { killMite } from '../acts.js';
import { takeWax, giveBack, drifting, waxColor, glassPoint } from './waxwork.js';
import { MID } from './waxblobs.js';

// The spots of light: soft round blots on their way to the pest and then round and round it.
const SPOTS = [[0, 3, 'W'], [0.21, 2, 'L'], [0.43, 3, 'D'], [0.62, 2, 'W'], [0.81, 2, 'L']];
function blot(x, y, r, u, color, alpha) {
  const ctx = env.ctx;
  ctx.globalAlpha = alpha; ctx.fillStyle = color;
  for (let k = -r; k <= r; k++) { const w = Math.round(Math.sqrt((r + 0.35) ** 2 - k * k)); ctx.fillRect(Math.round(x - w * u - u / 2), Math.round(y + k * u - u / 2), (2 * w + 1) * u, u); }
  ctx.globalAlpha = 1;
}
export function spotsOn(me, at) {
  const t0 = clockNow(), light = { kind: 'waxlight', owner: me, k: 0, out: 0, drawFront(now) {
    const from = glassPoint(me, MID, 10), to = at(), s = me.s;
    for (const [phase, r, ch] of SPOTS) {
      const a = ((now - t0) / 2600 + phase) * Math.PI * 2, x = to.x + Math.sin(a) * 7 * s, y = to.y + Math.cos(a * 0.5 + phase * 9) * 5 * s;
      blot(lerp(from.x, x, light.k), lerp(from.y, y, light.k), r, s, waxColor(me, ch), 0.42 * Math.min(1, light.k * 3) * (1 - light.out));
    }
  } };
  props.add(light);
  return light;
}

export default {
  label: 'Shines on it until it falls asleep',
  range: 'far',
  async attack(g, mite) {
    const me = g.me, p = me.pose, s = me.s, duel = !!mite.foe, side = () => (mite.x < me.x ? 'left' : 'right');
    setShape(me, 'normal', 'front');
    const q = takeWax(g, { ms: 200 });
    // Its face goes up and down, up and down.
    const t0 = clockNow();
    q.aim = (b, i, now) => (i === 0 ? { ...b, x: MID, y: 10 + 2 * Math.sin((now - t0) / (duel ? 130 : 330)) } : b);
    let light = null;
    try {
      p.eyes = side(); q.mouth = 'flat';
      await wait(duel ? 120 : 350, g);
      light = spotsOn(me, () => ({ x: mite.x, y: mite.foe ? mite.foe.y - 8 * s : mite.y - 5 * s }));
      await animate(duel ? 260 : 700, g, t => { light.k = t; p.eyes = side(); });
      if (!duel) {
        mite.still = true;
        const x = mite.x;
        await animate(2100, g, t => { mite.x = x + Math.round(Math.sin(t * 12) * 1.5) * s * (1 - t); });
        for (let k = 0; k < 2; k++) { fx.zed(mite.x + 3 * s, mite.y - (mite.tall || 4) * s, s); await wait(420, g); }
      }
      mite.hit = 1;
      killMite(mite);
      fx.zed(mite.x + 2 * s, mite.y - 6 * s, s);
      if (duel) { await animate(160, g, t => { light.out = t; }); return; }
      // It has been looking, too.
      p.eyes = 'closed'; q.mouth = 'oh';
      q.aim = (b, i) => (i === 0 ? { ...b, x: MID, y: 12.2 } : b); q.ms = 420;
      await animate(1300, g, t => { light.out = t; });
      props.delete(light);
      fx.zed(me.x + 5 * s, me.y - 19 * s, s);
      await wait(700, g);
      p.eyes = 'wide'; q.ms = 90; q.push = { x: 0, y: -1.4 };
      await wait(330, g);
      p.eyes = 'center';
      await drifting(g, q, 500);
    } finally {
      if (light) props.delete(light);
      giveBack(q);
      p.eyes = 'center';
    }
  },
};
