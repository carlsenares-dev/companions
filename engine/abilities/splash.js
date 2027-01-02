// Splashing paint at it, a painter's way of dealing with a pest: brush in hand, it lets the
// pest come, then flicks big blobs of paint at it, red, yellow and green from its palette,
// each landing with a splat. The third one finishes it, and a puddle of paint is left on the ground
// for a moment. In a duel nobody comes closer by itself: there the blobs fly over one right behind the other.
import { wait, animate, isCurrent } from '../core.js';
import { props } from '../stage.js';
import { blit } from '../pixels.js';
import * as fx from '../particles.js';
import { killMite, miteTo } from '../acts.js';
import { takeBrush, tipOf } from './paintover.js';
import { groundOf } from './weapons.js';

// The paint it throws: a color and a lighter one for the blob's shine.
const PAINTS = [['#E2453C', '#F7857A'], ['#FFC62E', '#FFE27A'], ['#4CB45A', '#86D98F']];
const blob = ([c, hi]) => [[0, -2, c], [1, -2, c], [-1, -1, c], [0, -1, hi], [1, -1, c], [2, -1, c], [-1, 0, c], [0, 0, c], [1, 0, c], [2, 0, c], [0, 1, c], [1, 1, c]]
  .map(([x, y, color]) => [x - 0.5, y + 0.5, color]);   // a round blob, its middle at (0, 0)
const FLIGHT = 0.42;               // seconds a blob is in the air
const GRAVITY = 200;               // its pixels per second²

// A splat of all three paints on the ground, where the pest was.
function puddle(me, x, y) {
  const px = [];
  for (let c = -4; c <= 4; c++) px.push([c, -1, PAINTS[(c + 6) % 3][0]]);
  for (const [c, k] of [[-3, 1], [-1, 0], [1, 2], [3, 1], [-5, 2], [5, 0]]) px.push([c, -1, PAINTS[k][0]], [c, -2, PAINTS[k][1]]);
  const p = { kind: 'puddle', owner: me, alpha: 1 };
  p.draw = now => blit(px, x, y, me.s, now, null);
  return p;
}

// The k-th blob flies off the brush in an arc to where it goes.
function flick(me, brush, k, to) {
  const s = me.s, from = tipOf(me, brush), dx = to.x - from.x, dy = to.y - from.y, G = GRAVITY * s;
  fx.emit({ kind: 'sprite', art: blob(PAINTS[k]), x: from.x, y: from.y, vx: dx / FLIGHT, vy: (dy - 0.5 * G * FLIGHT * FLIGHT) / FLIGHT, g: G,
    life: FLIGHT * 1000, scale: s });
}

export default {
  label: 'Paint splash',
  range: 'far',
  async attack(g, mite) {
    const me = g.me, s = me.s, p = me.pose, dir = Math.sign(mite.x - me.x) || 1;
    p.eyes = dir > 0 ? 'right' : 'left';
    const brush = await takeBrush(g, dir > 0 ? 'R' : 'L'), key = 'arm' + brush.arm;
    let pool = null;
    try {
      if (mite.foe) {
        const flying = [];
        for (let k = 0; k < PAINTS.length; k++) {
          p[key] = 'up'; brush.angle = -dir * 0.6;
          await wait(k ? 100 : 160, g);
          p[key] = 'reach'; brush.angle = dir * 1.2;
          const to = { x: mite.x, y: mite.y - 2 * s };
          flick(me, brush, k, to);
          flying.push(wait(FLIGHT * 1000 / (g.tempo ?? 1), g).then(() => {        // (however quick the attack is, a blob takes its time)
            if (!mite.missed) { mite.hit = 1; mite.hit = 0; }                       // (out of the way of the first: the others splash there, too)
            fx.burst(to.x, to.y, s, PAINTS[k], 12, 10, 60, 420);
            if (k < PAINTS.length - 1) return;
            pool = puddle(me, to.x, groundOf(mite));
            props.add(pool);
            if (!mite.missed) killMite(mite);
          }));
          flying[k].catch(() => {});
          await wait(120, g);
        }
        p[key] = 'up'; brush.angle = 0;
        await Promise.all(flying);
        await wait(80, g);
        await Promise.all([brush.put(), animate(400, g, t => { pool.alpha = 1 - t * t; })]);
        return;
      }
      await miteTo(g, mite, me.x + dir * 24 * s, 700);
      for (let k = 0; k < PAINTS.length && mite.alive; k++) {
        // Back...
        p[key] = 'up'; brush.angle = -dir * 0.6;
        await wait(220, g);
        // ...and flick: the blob flies off the brush in an arc onto the pest.
        p[key] = 'reach'; brush.angle = dir * 1.2;
        flick(me, brush, k, { x: mite.x, y: mite.y - 2 * s });
        await wait(FLIGHT * 1000, g);
        // Splat.
        mite.hit = 1;
        fx.burst(mite.x, mite.y - 2 * s, s, PAINTS[k], 12, 10, 60, 420);
        if (k < PAINTS.length - 1) {
          await miteTo(g, mite, mite.x + dir * 4 * s, 160);
          mite.hit = 0;
          await wait(180, g);
        } else {
          pool = puddle(me, mite.x, mite.y);
          props.add(pool);
          killMite(mite);
        }
      }
      p[key] = 'up'; brush.angle = 0;
      await wait(700, g);
      await brush.put();
      if (pool) { await animate(500, g, t => { pool.alpha = 1 - t; }); props.delete(pool); }
    } finally {
      props.delete(brush);
      if (pool) props.delete(pool);
      if (isCurrent(g) && p.variant === 'nobrush') p.variant = null;   // (a new action has its own look)
      if (mite.foe && isCurrent(g)) p.eyes = 'center';
    }
    p.eyes = 'center';
  },
};
