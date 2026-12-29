// Off with the wind (the Kasa-obake): a gust comes along, streaks of air with a few leaves in them.
// It opens up wide, the wind gets under it and carries it off, tilted into it and tumbling a little,
// up in a long curve and over to where it wants to be. There it folds up and drops onto its foot.
//
// Any way: up, down or across. A design needs an "open" look.

import { clockNow } from '../clock.js';
import { animate, clamp, lerp, rand, pick, wait, easeInOut } from '../core.js';
import { spotPoint, spotScale, setShape, pulse } from '../companion.js';
import { hopTo } from '../travel.js';
import * as fx from '../particles.js';
import { openUp, foldUp } from './umbrelladrift.js';

const SPEED = 46;                // its pixels per second
const HIGH = 8;                  // how far over the higher end it's carried, its pixels
const AIR = ['#FFFFFF', '#E3EEF7', '#CFE0EE'];
const LEAVES = ['#D9632B', '#E8A13A', '#B8432A'];
const DUST = ['#E9E2D8', '#D8CFC2'];

// A streak of the wind going by toward dir, now and then with a leaf in it.
function streak(me, dir) {
  const s = me.s, y = me.y - rand(1, 16) * s, x = me.x - dir * rand(10, 17) * s;
  for (let i = 0; i < 5; i++) fx.emit({ kind: 'square', x: x - dir * i * 1.6 * s, y, vx: dir * 74 * s, vy: -4 * s, life: 430, size: 0.5, color: AIR[i % 3], fade: 0.9 });
  if (Math.random() < 0.4) fx.emit({ kind: 'square', x, y: y + 2 * s, vx: dir * rand(44, 60) * s, vy: -rand(2, 9) * s, life: 720, size: 1, color: pick(LEAVES), fade: 1, wobble: true });
}

export default {
  label: 'Wind ride',
  size: 'medium',
  async travel(spot, g) {
    const me = g.me, p = me.pose, s = me.s;
    let end = spotPoint(me, spot);
    if (!end) return;
    if (Math.hypot(end.x - me.x, end.y - me.y) < 12 * s) { await hopTo(() => spotPoint(me, spot), g, spotScale(me, spot)); return; }
    const dir = Math.sign(end.x - me.x) || 1, x0 = me.x, y0 = me.y;
    let next = 0;
    const blow = every => { if (clockNow() > next) { next = clockNow() + every; streak(me, dir); } };
    try {
      // Here it comes: it looks round at the wind, which leans it over, and opens up.
      setShape(me, 'normal', 'front');
      p.eyes = dir > 0 ? 'left' : 'right';
      await animate(420, g, t => { blow(110); me.rot = dir * 0.1 * t; });
      openUp(me);
      p.eyes = 'wide';
      me.rotAround = 'center';
      // Up and away on a long curve: x0 to the end over a point high above.
      const top = Math.min(y0, end.y) - HIGH * s, ms = clamp(Math.hypot(end.x - x0, end.y - y0) / (SPEED * s), 0.9, 2.4) * 1000, t0 = clockNow();
      await animate(ms, g, t => {
        end = spotPoint(me, spot) || end;
        const k = easeInOut(t), now = clockNow() - t0;
        me.x = lerp(x0, end.x, k);
        me.y = t < 0.65 ? lerp(y0, top, easeInOut(t / 0.65)) : lerp(top, end.y - 5 * s, easeInOut((t - 0.65) / 0.35));
        me.rot = dir * (0.3 * Math.sin(Math.PI * Math.min(1, t * 1.15)) + 0.12 * Math.sin(now / 130)) * (1 - t * t);
        if (t > 0.3) p.eyes = 'center';
        if (t < 0.8) blow(120);
      });
      // Folded up, and down onto its foot.
      foldUp(me);
      me.rot = 0; me.rotAround = 'feet';
      const y1 = me.y;
      await animate(150, g, t => { end = spotPoint(me, spot) || end; me.x = end.x; me.y = lerp(y1, end.y, t * t); });
      pulse(me, 'squash');
      fx.burst(me.x, me.y, s, DUST, 5, 5, 0, 280);
      await wait(240, g);
    } finally {
      Object.assign(me, { rot: 0, rotAround: 'feet' });
      Object.assign(p, { variant: null, eyes: 'center' });
    }
  },
};
