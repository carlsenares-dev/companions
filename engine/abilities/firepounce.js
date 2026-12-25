// A fox's pounce, the way a fox hunts mice in the snow, with Firefox's fire: it crouches low with
// its eyes on the pest and wiggles, sparks flying off the top of its tail, then leaps, curls
// into a ball in the air (one somersault) and comes down right on top of it. WHOOMP: flames shoot
// up all around it and out along the ground, and the pest goes up in smoke. It hops back off
// the scorched spot.
//
// The sparks come from the top of its drawing (Firefox's tail tip).

import { wait, animate, lerp, clamp, rand, pick, easeInOut } from '../core.js';
import { setShape, pulse, pointOf } from '../companion.js';
import { baseOf } from '../travel.js';
import { props } from '../stage.js';
import * as fx from '../particles.js';
import { killMite, standHere } from '../acts.js';
import { FIRE, fireRing } from './fireroll.js';

const HIGH = 11;                 // how high it leaps, in its pixels
const SMOKE = ['#8E8A86', '#B3AEA8', '#6F6A66'];

// A spark from the top of its drawing.
function spark(me) {
  const at = pointOf(me, [me.design.body.art[0].search(/[^.]/), 0]), s = me.s;
  fx.emit({ kind: 'square', x: at.x + rand(-1, 1) * s, y: at.y, vx: rand(-4, 4) * s, vy: -rand(6, 12) * s,
    life: rand(250, 450), size: rand(0.5, 0.8), color: pick(FIRE), shrink: true, fade: 1 });
}

export default {
  label: 'Jump attack',
  async attack(g, mite) {
    const me = g.me, s = me.s, p = me.pose, dir = Math.sign(mite.x - me.x) || 1;
    standHere(me);                                               // up off an edge it sits on, to spring
    setShape(me, 'normal', 'front');
    p.eyes = dir > 0 ? 'right' : 'left';
    // Down low, eyes on it, wiggling, sparks flying.
    setShape(me, 'squash');
    me.rotAround = 'feet';
    let ring = null;
    try {
      await animate(900, g, t => {
        me.rot = 0.07 * Math.sin(t * Math.PI * 9) * Math.min(1, t * 3);
        if (Math.random() < 0.35) spark(me);
      });
      me.rot = 0;
      // The leap: up and down right on top of it, curled into a ball for one somersault.
      const base = me.anchor ? baseOf(me.anchor) : null, geo = base?.geom(), half = me.shapes.normal.bw / 2 * s;
      const x0 = me.x, x1 = geo ? clamp(mite.x, geo.x1 + half, geo.x2 - half) : mite.x;
      setShape(me, 'stretch');
      Object.assign(p, { legs: 'spread', armL: 'up', armR: 'up' });
      me.rotAround = 'center'; me.moving = true;
      await animate(clamp(Math.abs(x1 - x0) / (50 * s), 0.55, 0.85) * 1000, g, t => {
        me.x = lerp(x0, x1, t);
        me.jump = 4 * HIGH * s * t * (1 - t);
        me.rot = dir * 2 * Math.PI * easeInOut(clamp((t - 0.1) / 0.75, 0, 1));
        const curled = t > 0.2 && t < 0.8;
        Object.assign(p, curled ? { legs: 'none', armL: 'none', armR: 'none' } : { legs: 'spread', armL: 'up', armR: 'up' });
        if (Math.random() < 0.4) spark(me);
      });
      me.rot = 0; me.jump = 0; me.rotAround = 'feet';
      if (base?.geom() && me.anchor) me.anchor = { ...me.anchor, dx: me.x - base.geom().x1 };
      // WHOOMP: flames shoot up all around it and out along the ground, and the pest is gone.
      setShape(me, 'normal');
      pulse(me, 'squash');
      Object.assign(p, { legs: 'stand', armL: 'up', armR: 'up', eyes: 'wide' });
      ring = fireRing(me);
      ring.dx = 0; ring.dy = 1;                                  // trailing upward: a column of fire
      for (let i = 0; i < 24; i++) {
        const side = i % 2 ? 1 : -1, v = rand(10, 24) * s;
        fx.emit({ kind: 'square', x: me.x + side * rand(2, 6) * s, y: me.y - rand(0, 2) * s, vx: side * v, vy: -rand(2, 14) * s,
          g: 12 * s, life: rand(300, 560), size: rand(0.7, 1.2), color: pick(FIRE), shrink: true, fade: 1 });
      }
      if (mite.alive) { mite.hit = 1; killMite(mite); }
      await animate(800, g, t => {
        ring.heat = t < 0.15 ? t / 0.15 : 1 - (t - 0.15) / 0.85;
        if (Math.random() < 0.3) fx.emit({ kind: 'square', x: me.x + rand(-6, 6) * s, y: me.y - rand(0, 2) * s,
          vx: rand(-1, 1) * s, vy: -rand(5, 9) * s, life: rand(500, 800), size: rand(0.6, 1), color: pick(SMOKE), shrink: true, fade: 0.6 });
      });
      props.delete(ring);
      // A little hop back off the scorched spot.
      Object.assign(p, { armL: 'side', armR: 'side', eyes: dir > 0 ? 'right' : 'left' });
      const xb = me.x, back = geo ? clamp(xb - dir * 8 * s, geo.x1 + half, geo.x2 - half) : xb;
      await animate(320, g, t => { me.x = lerp(xb, back, t); me.jump = 4 * 3 * s * t * (1 - t); });
      me.jump = 0;
      if (base?.geom() && me.anchor) me.anchor = { ...me.anchor, dx: me.x - base.geom().x1 };
      pulse(me, 'squash');
      await wait(200, g);
    } finally {
      if (ring) props.delete(ring);
      me.moving = false; me.rot = 0; me.rotAround = 'feet'; me.jump = 0;
      Object.assign(p, { legs: 'stand', armL: 'side', armR: 'side' });
      setShape(me, 'normal', 'front');
    }
    if (mite.alive) killMite(mite);
  },
};
