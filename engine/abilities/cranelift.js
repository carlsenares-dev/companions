// Moving house, the way houses move (Lodger): it waves, a crane's hook comes down from the top of the
// screen, takes hold of its roof, and up they go, its legs paddling in the air. Over it swings, slowly,
// down it's let, and the hook goes back up to wherever it came from.

import { clockNow } from '../clock.js';
import { env, wait, animate, tick, lerp, clamp, easeInOut, easeOut } from '../core.js';
import { spotPoint, setShape, pulse } from '../companion.js';
import { props } from '../stage.js';
import { sprite, blit } from '../pixels.js';
import * as fx from '../particles.js';
import { dust } from './homes.js';
import { painted } from './anybody.js';
import { topAt } from './ontop.js';

const LIFT = 22;                 // how high over the higher end it's carried, its pixels
const SPEED = 46;                // its pixels per second
const SWING = 0.16;              // how far it swings (radians)

// The hook block, hanging from its cable at (0, 0), its hook's bottom at row 7.
const BLOCK = sprite(`
.yyy.
YYYYY
YkYkY
YYYYY
..g..
.gg..
.g.g.
.ggg.
`, { Y: '#F2B632', y: '#FFD774', k: '#4A3B30', g: '#6B737C' }, -2, 0);
const HANG = 7;                  // from the cable's end to the roof it holds, its pixels

export default {
  label: 'Crane ride',
  size: 'big',
  async travel(spot, g) {
    const me = g.me, p = me.pose, s = me.s;
    let end = spotPoint(me, spot);
    if (!end) return;
    const tall = () => (me.shapes.normal.bh + me.shapes.normal.leg) * me.s;
    // How far under its highest point the hook takes hold: a painted one may be lower in its middle (a long dog's back).
    let dip = 0;
    const roofOf = () => me.y - tall() - (HANG - 1 - dip) * me.s;
    const crane = { kind: 'crane', owner: me, x: me.x, y: -10 * s, held: false, drawFront(now) {
      const q = crane.held ? { x: me.x, y: roofOf() } : crane, w = Math.max(1, Math.round(s * 0.4));
      env.ctx.fillStyle = '#5A6069';
      env.ctx.fillRect(Math.round(q.x + s / 2 - w / 2), -2, w, Math.max(0, Math.round(q.y) + 4));
      blit(BLOCK, q.x, q.y, s, now, null);
    } };
    setShape(me, 'normal', 'front');
    props.add(crane);
    try {
      // It waves it in, and down comes the hook.
      p.eyes = 'up'; p.armR = 'up';
      const roof = roofOf(), top = Math.min(-10 * s, roof - 30 * s);
      await animate(620, g, t => {
        const back = painted(me) && topAt(me, 0);
        if (back) dip = (back.y - me.y + tall()) / s;
        crane.x = me.x; crane.y = lerp(top, roof + dip * s, easeOut(t)); p.armR = Math.floor(t * 6) % 2 ? 'side' : 'up';
      });
      p.armR = 'side';
      crane.held = true;
      pulse(me, 'stretch');
      fx.burst(me.x, me.y - tall() + dip * s, s, ['#FFFFFF', '#FFE38A'], 5, 6, 0, 220);
      await wait(200, g);
      // Up, over and down, swinging, its legs paddling.
      Object.assign(p, { legs: 'kick', armL: 0.9, armR: 0.9, eyes: 'wide' });
      me.rotAround = 'top';
      const x0 = me.x, y0 = me.y;
      end = spotPoint(me, spot) || end;
      const peak = Math.max(Math.min(y0, end.y) - LIFT * s, Math.min(tall() + 10 * s, Math.min(y0, end.y)));
      const legs = [Math.abs(y0 - peak), Math.abs(end.x - x0), Math.abs(end.y - peak)].map(d => d / s), total = Math.max(1, legs[0] + legs[1] + legs[2]);
      const ms = clamp(total / SPEED * 1000, 1500, 5200), a = legs[0] / total, b = 1 - legs[2] / total;
      let lastX = x0, v = 0;
      for (const t0 = clockNow(); ;) {
        await tick(g);
        const t = Math.min(1, (clockNow() - t0) / ms);
        end = spotPoint(me, spot) || end;
        // Around the corners a little early, so it goes in a curve.
        const across = clamp((t - a * 0.75) / Math.max(0.01, Math.min(1, b + (1 - b) * 0.25) - a * 0.75), 0, 1);
        me.x = lerp(x0, end.x, easeInOut(across));
        me.y = t < a ? lerp(y0, peak, easeOut(t / a)) : t > b ? lerp(peak, end.y, easeInOut((t - b) / Math.max(0.01, 1 - b))) : peak;
        v = lerp(v, (me.x - lastX) / s, 0.12); lastX = me.x;
        me.rot = clamp(v * 0.14, -SWING, SWING) + 0.05 * Math.sin(clockNow() / 230) * Math.sin(Math.PI * t);
        if (across > 0.15) p.eyes = end.x < x0 ? 'left' : 'right';
        if (t > b) p.eyes = 'down';
        if (t >= 1) break;
      }
      me.rot = 0; me.rotAround = 'feet';
      Object.assign(p, { legs: 'stand', armL: 'side', armR: 'side', eyes: 'center' });
      // Down with a bump. The hook lets go, and up it goes.
      pulse(me, 'squash');
      dust(me);
      Object.assign(crane, { held: false, x: me.x, y: roofOf() });
      await wait(160, g);
      const y1 = crane.y, up = Math.min(-10 * s, y1 - 30 * s);
      p.eyes = 'up'; p.armR = 'up';
      await animate(480, g, t => { crane.y = lerp(y1, up, t * t); });
      p.eyes = 'center'; p.armR = 'side';
    } finally {
      props.delete(crane);
      me.rot = 0; me.rotAround = 'feet';
    }
  },
};
