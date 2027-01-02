// The low bars are longer. Each tap lights the matching rib, and the bar he played gives way under him.
import { env, wait, clamp } from '../core.js';
import { props } from '../stage.js';
import { barColor, note } from './bonepieces.js';
import { lightBar, unlight } from './ribtune.js';
import { letDown, steps } from './letdown.js';

export default {
  label: 'Down the scale',
  size: 'medium',
  down: true,
  travel(spot, g, from) {
    const me = g.me, p = me.pose;
    let played = 0, beat, gap;
    const keys = { owner: me, kind: 'xylophone', draw() {
      const ctx = env.ctx, s = me.s, x = Math.round(me.x);
      for (let k = 1; k <= 4; k++) {
        const gone = Math.max(0, beat - k) / 0.3, row = Math.round(Math.max(0, k - beat) * gap);
        if (gone >= 1 || row > 16) continue;
        ctx.globalAlpha = 1 - gone;
        const y = Math.round(me.y + row * s), w = (7 + k) * s;
        ctx.fillStyle = '#664559'; ctx.fillRect(x - w, y + s, 2 * w, 2 * s);
        ctx.fillStyle = barColor(me, 4 - k); ctx.fillRect(x - w, y, 2 * w, 2 * s);
        ctx.fillStyle = '#FFF9E8';
        for (const d of [-1, 1]) ctx.fillRect(x + d * (w - 2 * s), y, s, s);
      }
      ctx.globalAlpha = 1;
    } };
    return letDown(spot, g, from, {
      flight({ height }) {
        props.add(keys);
        gap = clamp(height / 5, 5, 10);
        return steps(height, 5, 0.43, (i, t) => {
          const u = Math.max(0, (t - 0.36) / 0.64);
          beat = i + u * u;
          p.legs = u ? 'walk' : 'stand'; p.stride = (i + u) * Math.PI;
          return { drop: u * u, across: beat / 5 };
        });
      },
      frame() {
        const i = Math.floor(beat);
        if (i > played && i < 5) {
          unlight(me); lightBar(me, 4 - i, true);
          const d = i % 2 ? -1 : 1;
          note(me, 4 - i, me.x + d * 9 * me.s, me.y - 3 * me.s, { vx: d * 5, vy: -14, life: 680 });
          played = i;
        }
        p.armL = i % 2 ? 1.8 : 0.4; p.armR = 2.2 - p.armL;
        p.variant = beat === i ? 'sing' : null;
      },
      async lands(g) {
        props.delete(keys); unlight(me);
        p.armL = p.armR = 'up'; p.eyes = 'closed'; await wait(340, g);
      },
      clean() { unlight(me); props.delete(keys); },
    });
  },
};
