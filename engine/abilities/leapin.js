// Moving house (Matryoshka), its way to somewhere far: its lid goes up and the small ones get out. It jumps over
// there alone, opens, and looks back: come on! They jump after it, one after the other, right into it. Pip
// needs a moment longer. Clop.

import { clockNow } from '../clock.js';
import { wait, animate, clamp, lerp } from '../core.js';
import { setShape, spotPoint, spotScale } from '../companion.js';
import * as fx from '../particles.js';
import { dollsOf, score, wideOf } from './dolls.js';

const DUST = ['#E9E2D8', '#D8CFC2'];

// Where the small ones stand when they're out, its pixels from its middle: two on one side (`away` from where it's going,
// if they fit there) and Pip on the other. None of them past an end of the surface.
export function standsOf(me, geo, away) {
  const lo = geo ? (geo.x1 - me.x) / me.s : -Infinity, hi = geo ? (geo.x2 - me.x) / me.s : Infinity;
  const far = 25 + wideOf(2) / 2, fits = side => (side < 0 ? lo <= -far : hi >= far), two = fits(away) || !fits(-away) ? away : -away;
  return [two * 14, two * 25, -two * 11].map((x, k) => {
    const left = Math.floor(wideOf(k + 1) / 2), from = Math.ceil(lo + left), to = Math.floor(hi - wideOf(k + 1) + left);
    return from > to ? Math.round((lo + hi) / 2) : clamp(x, from, to);
  });
}

export default {
  label: 'Goes first, and the small ones jump after it',
  async travel(spot, g, start) {
    const me = g.me;
    let end = spotPoint(me, spot);
    if (!end) return;
    const x0 = me.x, y0 = me.y, s0 = me.s, s1 = spotScale(me, spot), dir = Math.sign(end.x - x0) || 1;
    setShape(me, 'normal', 'front');
    const set = dollsOf(me), [big, a, b, pip] = set.list, small = [a, b, pip], [xa, xb, xp] = standsOf(me, start?.geom(), -dir);
    // From here to there, in an arc; it's quicker down than up.
    const far = () => Math.hypot(end.x - x0, end.y - y0), over = () => clamp(far() * 0.22, 9 * s0, 26 * s0);
    const arc = (from, to, t, high) => { const top = Math.min(from.y, to.y) - high, up = Math.sqrt(from.y - top), down = Math.sqrt(to.y - top), v = t * (up + down) - up; return { x: lerp(from.x, to.x, t), y: top + v * v }; };
    try {
      big.eyes = 'down';
      await score(g, [set.rattle(0, 0, 260)]);
      big.eyes = dir > 0 ? 'right' : 'left';
      // Out they get, two on one side and Pip on the other.
      await score(g, [set.lidUp(0, 0, 28, 200), set.leap(1, 110, xa, 0, { high: 12, ms: 380 }), set.eyes(0, 700, dir > 0 ? 'right' : 'left'),
        ...[[2, 300, xb], [3, 440, xp]].flatMap(([i, t, x]) => [[t - 1, 1, () => { Object.assign(set.list[i], { home: false, behind: 0, x: 0, y: -1 }); }], set.leap(i, t, x, 0, { high: 13, ms: 380 })]),
        set.lidDown(0, 760, 160)]);
      const dirEyes = dir > 0 ? 'right' : 'left';
      for (const q of small) q.eyes = dirEyes;
      // The small ones stay behind while it goes: they stand where it set off (`left`), drawn from it.
      const left = small.map(q => q.x);
      const stay = () => small.forEach((q, i) => { if (!q.gone) { q.x = left[i] + (x0 - me.x) / me.s; q.y = (y0 - (me.y - me.jump)) / me.s; } });
      end = spotPoint(me, spot) || end;
      const ms = clamp(far() / s0 * 6.5, 480, 1100);
      await animate(ms, g, t => {
        end = spotPoint(me, spot) || end;
        const p = arc({ x: x0, y: y0 }, end, t, over());
        me.x = p.x; me.y = p.y; me.s = Math.round(lerp(s0, s1, clamp((t - 0.3) / 0.4, 0, 1)));
        stay();
      });
      Object.assign(me, { x: end.x, y: end.y, s: s1 });
      fx.burst(me.x, me.y, me.s, DUST, 6, 5, 0, 320);
      // Open again, and it looks back at them.
      big.eyes = dir > 0 ? 'left' : 'right';
      await score(g, [set.lidUp(0, 90, 19, 180), [0, 270, () => { me.x = end.x; stay(); }]]);
      const t0 = clockNow(), jumps = [[0, 0], [1, 260], [2, 900]];
      const one = clamp(far() / s1 * 6, 460, 950);
      await animate(jumps[2][1] + one, g, () => {
        const now = clockNow() - t0;
        end = spotPoint(me, spot) || end;
        me.x = end.x; me.y = end.y;
        big.lid = 19 + Math.sin(now / 130);
        jumps.forEach(([i, at]) => {
          const q = small[i], u = clamp((now - at) / one, 0, 1);
          // Pip waits, looks round, and takes a run-up on the spot.
          if (i === 2 && now < at) { q.eyes = now > 330 && now < 620 ? (dir > 0 ? 'left' : 'right') : dirEyes; q.gone = false; stay(); if (now > 640) q.y -= 1.5 * Math.abs(Math.sin((now - 640) / 45)); return; }
          if (u <= 0) return;
          q.gone = true;
          if (u >= 1) { Object.assign(q, { x: 0, y: 0, home: true, behind: null, rot: 0 }); return; }
          // The ones that are in already open up for the next one.
          for (const o of small.slice(0, i)) o.lid = o.home ? 12 * Math.sin(Math.PI * clamp((u - 0.6) / 0.4, 0, 1)) : 0;
          const from = { x: x0 + left[i] * s0, y: y0 }, p = arc(from, { x: end.x, y: end.y - me.s }, u, over() * 0.9 + 12 * me.s);
          q.x = (p.x - me.x) / me.s; q.y = (p.y - me.y) / me.s;
          q.behind = u > 0.6 && q.y > -10 && Math.abs(q.x) < 5 ? 0 : null;
          q.rot = i === 2 ? dir * u * Math.PI * 2 : 0;
        });
        stay();
      });
      small.forEach((q, i) => Object.assign(q, { home: true, behind: null, x: 0, y: 0, rot: 0, lid: 0, eyes: 'center' }));
      big.eyes = 'closed';
      await score(g, [set.lidDown(0, 0, 160), set.hops(0, 170, 1, 2)]);
      big.eyes = 'center';
      await wait(200, g);
    } finally { set.done(); }
  },
};
