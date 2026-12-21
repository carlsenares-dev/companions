// Waddling, like a penguin (Tux): it turns side-on and walks in short, slow steps, its whole body
// rocking from side to side with each one (a smooth tilt at its feet) and its flippers held out a
// little behind it for balance. A long way along one surface it doesn't waddle: it flops onto its
// belly and slides there (slide.js), if it slides at all. A design walks this way with
// "walk": "waddle" in its moves.

import { clockNow } from '../clock.js';
import { tick, wait, animate } from '../core.js';
import { setShape } from '../companion.js';
import { can, possible } from '../catalog.js';
import { ability } from '../abilities.js';
import { slideAlong } from './slide.js';

const SPEED = 8;                 // its pixels per second (a shuffle is 12)
const STEP = 2.2;                // its pixels per step
const ROCK = 0.13;               // how far it tilts each way (radians)
const FLIPPERS = -0.35;          // flippers held out behind it (an arm angle)
const SLIDE_FROM = 40;           // a walk at least this long (its pixels) is a slide instead

export default {
  label: 'Waddles',
  async walk(ledge, toX, g, { stayTurned = false } = {}) {
    const me = g.me, p = me.pose;
    let geo = ledge.geom();
    if (!geo) return false;
    let dx = me.x - geo.x1;
    const goal = toX - geo.x1, dir = Math.sign(goal - dx);
    if (!dir) return true;
    if (Math.abs(goal - dx) >= SLIDE_FROM * me.s && ability('slide') && possible(me.design, 'slide') && can(me, 'slide')) return slideAlong(g, ledge, toX, { stayTurned });
    const speed = SPEED * me.s * (me.hurry ? 2 : 1) * (me.design.moves?.pace ?? 1);
    setShape(me, 'side', 'side', dir);
    await wait(180, g);
    Object.assign(p, { armL: FLIPPERS, armR: FLIPPERS });
    me.rotAround = 'feet';
    let last = clockNow(), phase = 0;
    try {
      while (Math.abs(goal - dx) > 0.5) {
        await tick(g);
        const now = clockNow(), dt = Math.min(0.1, (now - last) / 1000);
        last = now;
        const stepX = dir * Math.min(Math.abs(goal - dx), speed * dt);
        dx += stepX;
        geo = ledge.geom();
        if (!geo) return false;
        me.x = geo.x1 + dx; me.y = geo.y;
        phase += Math.abs(stepX) / (STEP * me.s) * Math.PI;           // one rock to a side per step
        me.rot = ROCK * Math.sin(phase);
        me.bob = -Math.round(Math.abs(Math.sin(phase)) * 0.5 * me.s); // up a little on each step
      }
      // Settles upright.
      const r0 = me.rot;
      await animate(120, g, t => { me.rot = r0 * (1 - t); });
    } finally {
      me.rot = 0; me.bob = 0;
      Object.assign(p, { armL: 'side', armR: 'side' });
    }
    if (!stayTurned) { setShape(me, 'normal', 'front'); await wait(160, g); }
    return true;
  },
};
