import { animate, clamp, easeInOut, env, wait } from '../core.js';
import { props } from '../stage.js';
import { blit, square } from '../pixels.js';
import { endsOf } from './endsof.js';
import { sizeTo } from './glyphlooks.js';
import { drawTurned, turnedSquares } from './weapons.js';

// Walk the same 24 squares from the loose end to the crown. First the
// bottom loop opens out, then the hook at the top.
const BENDS = [
  [3, 3, 3, 2],
  [1, 3, 3, 2],
  [0, 1, 3, 2],
  [0, 0, 3, 1],
  [0, 0, 2, 0],
  [0, 0, 0, 0],
];

function path(step) {
  const [down, bottom, top, tail] = BENDS[step];
  const points = [];
  let x = bottom ? bottom + 2 : 0, y = bottom ? -down - 1 : 0;
  const go = (n, dx, dy) => {
    while (n-- > 0) points.push([x += dx, y += dy]);
  };
  points.push([x, y]);
  if (bottom) {
    go(down, 0, 1); go(1, -1, 1); go(bottom, -1, 0); go(1, -1, -1);
  }
  go(24 - points.length - (top ? top + 2 + tail : 0), 0, -1);
  if (top) {
    go(1, 1, -1); go(top, 1, 0); go(1, 1, 1); go(tail, 0, 1);
  }
  return points;
}

export default {
  label: 'Straight wire',
  size: 'small',
  async idle(g) {
    const { me } = g, p = me.pose, { eyes, variant, blink } = p;
    const { view, target, shape, veil, lies } = me, dir = me.face || 1;
    const ends = endsOf(me);
    const room = Math.min(me.x - (ends?.x1 ?? 0), (ends?.x2 ?? env.W) - me.x) / me.s;
    const angle = dir * Math.asin(clamp((room - 4) / 12, 0, 1));
    let step = 0, turn = 0, sigh = 0;
    const wire = { kind: 'straightening', owner: me, drawFront(now) {
      const rig = me.rig;
      if (!rig) return;
      const s = me.s, points = path(step), line = [], face = [], clothes = [];
      const sin = Math.sin(turn), cos = Math.cos(turn);
      const left = -Math.round(11.5 * sin + (step < 3 ? 2 : step < 5 ? 1 : 0) + 0.5);
      const height = -Math.min(...points.map(q => q[1]));
      const up = Math.max(4, Math.round((height - (step < 3 ? 3 : step)) * cos) + 1);
      const offset = left + Math.round(17 * sin);
      for (const [c, r, tag, ink] of rig.px) {
        const row = r - rig.top;
        if (c === 0 && row >= 0 && row < 24 && tag.startsWith('@')) {
          const [x, y] = points[23 - row];
          line.push(square(x, y, tag, ink));
        } else if (row >= 9) {
          clothes.push(square(c, row - 9, tag, ink));
        } else {
          const y = row < 0 ? row - up - 1 : row - up - 5;
          face.push(square(c + offset, y - (row <= 4 ? sigh : 0), tag, ink));
        }
      }
      const shown = [...face], part = (px, x, y) => {
        drawTurned(px, x, y, s, turn, me.look, now);
        shown.push(...turnedSquares(me, px, x, y, turn));
      };
      // Round the pivot toward the floor so the turning end always touches it.
      const { ctx } = env;
      ctx.save();
      ctx.beginPath();
      ctx.rect(me.x - 40 * s, me.y - 40 * s, 80 * s, 40 * s);
      ctx.clip();
      if (clothes.length) {
        const low = Math.max(...clothes.map(([c, r]) => c * sin + r * cos));
        part(clothes, me.x + (offset + 0.5 - 4 * sin) * s, me.y - (Math.max(low, up - 4) + (cos + Math.abs(sin)) / 2) * s);
      }
      part(line, me.x + (left + 0.5) * s, me.y - Math.floor((cos + Math.abs(sin)) * s / 2));
      ctx.restore();
      blit(face, me.x, me.y, s, now, me.look);
      me.lies = shown;
    } };
    const restore = () => {
      props.delete(wire);
      Object.assign(me, { view, target, shape, veil, lies });
      Object.assign(p, { eyes, variant, blink });
    };
    try {
      await wait(300, g);
      me.view = 'front';
      sizeTo(me, 9, 24);
      Object.assign(p, { variant: 'wire', eyes: 'center', blink: false });
      me.veil = () => [];
      props.add(wire);
      await animate(1400, g, t => { step = Math.floor(5 * t); });
      await animate(1900, g, t => { turn = angle * easeInOut(t); if (t > 0.6) p.eyes = 'closed'; });
      await wait(2200, g);
      await animate(1500, g, t => { sigh = Math.round(Math.sin(Math.PI * t) ** 2); });
      await animate(2200, g, t => {
        if (t > 0.4) p.eyes = 'center';
        turn = angle * (1 - easeInOut(t));
      });
      await animate(1700, g, t => { step = Math.floor(5 * (1 - t)); });
      restore();
      p.eyes = 'up';
      await wait(450, g);
    } finally { restore(); }
  },
};
