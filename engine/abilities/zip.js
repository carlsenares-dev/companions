// Zipping along, a data packet's walk (Packet): side-on, its face to the front, it gathers itself
// leaning back a touch, then shoots off in a quick dash, leaning into it, a few bits streaming off
// behind it, brakes with a little lean back and a squash, and waits a moment before the next dash,
// the way packets go out in bursts. Its pace ("pace" in its moves) sets how quick.

import { clockNow } from '../clock.js';
import { tick, wait, rand, easeOut } from '../core.js';
import { setShape } from '../companion.js';
import * as fx from '../particles.js';
import { squish, turn } from './bounce.js';

const DASH = 12;                 // its pixels per dash, at most
const DASH_MS = 270;             // ms for a whole dash
const LEAN = 0.12;               // how far it leans into a dash (radians)

// A bit streaming off behind it, in its header's or its body's color.
function bit(me, dir) {
  const s = me.s, color = me.look.color(Math.random() < 0.5 ? '@O' : '@B', 0, 0, clockNow());
  fx.emit({ kind: 'square', x: me.x - dir * rand(5, 7) * s, y: me.y - rand(1, 8) * s, vx: -dir * rand(4, 9) * s, vy: rand(-1, 1) * s,
    life: rand(220, 360), size: rand(0.4, 0.6), color, shrink: true, fade: 0.9 });
}

export default {
  label: 'Races along',
  async walk(ledge, toX, g, { stayTurned = false } = {}) {
    const me = g.me, p = me.pose;
    let geo = ledge.geom();
    if (!geo) return false;
    let dx = me.x - geo.x1;
    const goal = toX - geo.x1, dir = Math.sign(goal - dx);
    if (!dir) return true;
    const quick = (me.hurry ? 1.8 : 1) * (me.design.moves?.pace ?? 1);
    turn(me, dir);
    try {
      while (Math.abs(goal - dx) > 0.5) {
        // It gathers itself, leaning back a touch...
        squish(me, 1);
        me.rot = -dir * LEAN * 0.4;
        await wait(90 / quick, g);
        // ...and shoots off, leaning into it, bits streaming off behind.
        const from = dx, step = dir * Math.min(Math.abs(goal - dx), DASH * me.s);
        const ms = (DASH_MS / quick) * Math.sqrt(Math.abs(step) / (DASH * me.s));
        squish(me, 0);
        for (const t0 = clockNow(); ;) {
          await tick(g);
          const t = Math.min(1, (clockNow() - t0) / ms);
          geo = ledge.geom();
          if (!geo) return false;
          dx = from + step * easeOut(t);
          me.x = geo.x1 + dx; me.y = geo.y;
          me.rot = dir * LEAN * Math.sin(Math.PI * Math.min(1, t * 1.3));
          if (t < 0.7 && Math.random() < 0.5) bit(me, dir);
          if (t >= 1) break;
        }
        // Brakes: a little lean back, a squash, and a moment's pause.
        me.rot = -dir * LEAN * 0.3;
        squish(me, 1);
        await wait(70 / quick, g);
        me.rot = 0;
        squish(me, 0);
        if (Math.abs(goal - dx) > 0.5) await wait(rand(110, 240) / quick, g);
      }
    } finally {
      me.rot = 0;
      squish(me, 0);
    }
    if (!stayTurned) { setShape(me, 'normal', 'front'); await wait(120, g); }
    p.eyes = 'center';
    return true;
  },
};
