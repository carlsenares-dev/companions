// Flying a paper plane, Clippy's way of going far: a sheet of yellow writing paper pops out beside
// it and folds itself into a paper plane in two quick folds. It hops on, turns to the side and
// flies off standing upright on the wings, gliding up and over and down onto the spot, a little
// trail of paper dust behind it. There it hops off, and the plane unfolds back into a sheet and
// is gone. (The paper's colors are shared with Clippy's nap under a sheet of it, papernap.js.)

import { clockNow } from '../clock.js';
import { clamp, lerp, easeInOut, easeOut, tick, wait, animate, rand, isCurrent } from '../core.js';
import { spotPoint, spotScale, setShape, pulse } from '../companion.js';
import { hopTo, baseOf } from '../travel.js';
import { props } from '../stage.js';
import { blit, mirror } from '../pixels.js';
import * as fx from '../particles.js';

// Yellow writing paper: the sheet, its ruled lines and red margin, and a shade on folds and edges.
export const PAPER_COLORS = { Y: '#FFFFCC', y: '#F4EFB4', l: '#D6D08E', m: '#E8A49A', s: '#C9C27E' };
const px = (rows, ox, oy) => rows.flatMap((row, r) => [...row].flatMap((ch, c) => (ch === '.' ? [] : [[c + ox, r + oy, PAPER_COLORS[ch]]])));

// Each drawing has (0, 0) on the ground under its middle (the plane: under its middle, facing right).
const PAPER = {
  sheet: px(['YYYYYYY', 'YmYYYYY', 'lmlllll', 'YmYYYYY', 'lmlllll', 'YmYYYYY', 'lmlllll', 'YmYYYYY', 'ymyyyys'], -3, -9),
  half: px(['YYYs', 'YYYs', 'llls', 'YYYs', 'llls', 'YYYs', 'llls', 'YYYs', 'yyys'], -2, -9),
  plane: px(['YYYYYYYYYYYYYYYYYY', 'yyyyyyyyyyyyyy....', 'slllllllll........', 'sssssss...........'], -9, -4),
};
const PLANE_TOP = 4;         // how far above the ground the plane's wings are, where it stands

const DUST = ['#FFFFCC', '#F4EFB4', '#FFFFFF'];
const SPEED = 30;                   // its pixels per second in the air

// The plane (or the sheet it's folded from), drawn behind its rider so it stands on it.
function paperProp(me, x, y, face) {
  const p = { kind: 'paperplane', owner: me, x, y, s: me.s, face, look: 'sheet', alpha: 1 };
  p.draw = now => blit(p.face < 0 ? mirror(PAPER[p.look]) : PAPER[p.look], p.x, p.y, p.s, now, null);
  return p;
}

export default {
  label: 'Paper plane',
  size: 'medium',
  async travel(spot, g) {
    const me = g.me, s = me.s, p = me.pose;
    let end = spotPoint(me, spot);
    if (!end) return;
    const dir = Math.sign(end.x - me.x) || 1;
    // The sheet pops out beside it and folds into a plane.
    const plane = paperProp(me, me.x + dir * 12 * s, me.y, dir);
    p.eyes = dir > 0 ? 'right' : 'left';
    fx.puff(plane.x, me.y - 5 * s, s);
    props.add(plane);
    try {
      await wait(420, g);
      for (const look of ['half', 'plane']) {
        plane.look = look;
        fx.burst(plane.x, me.y - 3 * s, s, DUST, 5, 4, 0, 260);
        await wait(300, g);
      }
      // Hop on, onto the wings.
      await hopTo(() => ({ x: plane.x, y: plane.y - PLANE_TOP * s }), g);
      setShape(me, 'side', 'side', dir);
      await wait(200, g);
      // Up and over and down to just short of the spot, the plane under its feet.
      const x0 = me.x, y0 = me.y, start = clockNow();
      const short = () => { const q = baseOf(spot).geom(); return q ? clamp(end.x - dir * 10 * s, q.x1 + 6 * s, q.x2 - 6 * s) : end.x; };
      end = spotPoint(me, spot) || end;
      const dist = Math.hypot(end.x - x0, end.y - y0), dur = clamp(dist / (SPEED * s), 1.2, 4) * 1000;
      const down = end.y - PLANE_TOP * s > y0 + 10 * s;           // gliding down needs little lift
      const peak = Math.min(y0, end.y - PLANE_TOP * s) - (down ? 3 * s : clamp(dist * 0.2, 6 * s, 24 * s));
      for (;;) {
        await tick(g);
        const now = clockNow(), t = Math.min(1, (now - start) / dur);
        end = spotPoint(me, spot) || end;
        const goalY = end.y - PLANE_TOP * s;
        me.x = lerp(x0, short(), easeInOut(t));
        me.y = t < 0.5 ? lerp(y0, peak, easeOut(t * 2)) : lerp(peak, goalY, easeInOut((t - 0.5) * 2));
        me.bob = Math.round(Math.sin(now / 170) * 0.6 * s);
        plane.x = me.x; plane.y = me.y + me.bob + PLANE_TOP * s;
        if (Math.random() < 0.4) {
          fx.emit({ kind: 'square', x: plane.x - dir * 8 * s, y: plane.y - rand(1, 3) * s, vx: -dir * rand(2, 6) * s, vy: rand(-1, 2) * s,
            life: rand(300, 500), size: rand(0.4, 0.7), color: DUST[Math.floor(Math.random() * DUST.length)], shrink: true, fade: 0.9 });
        }
        if (t >= 1) break;
      }
      me.bob = 0; plane.y = me.y + PLANE_TOP * s;
      // Touchdown: it hops off onto the spot, and the plane unfolds and is gone.
      pulse(me, 'sideSquash');
      fx.burst(plane.x, plane.y, s, DUST, 6, 5, 0, 300);
      await wait(200, g);
      setShape(me, 'normal', 'front');
      await hopTo(() => spotPoint(me, spot), g, spotScale(me, spot));
      await wait(160, g);
      plane.look = 'half'; await wait(160, g);
      plane.look = 'sheet'; await wait(220, g);
      await animate(220, g, t => { plane.alpha = 1 - t; });
      fx.puff(plane.x, plane.y - 5 * s, s);
    } finally {
      props.delete(plane);
      if (isCurrent(g)) me.bob = 0;
    }
    p.eyes = 'center';
  },
};
