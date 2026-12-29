// Getting about without bending anything: stiff as a board, both arms straight out in front, it hops,
// feet together, and comes down with a "tok". The arms dip a little as it lands and spring back up, and
// when it stops it quivers like a ruler flicked on the edge of a table.
//
// Far up it can't climb, so it bounces on the spot, higher every time, till one bounce gets it there.
// Going down it simply hops off the edge and falls as straight as it stood.
//
// "walk", "hop" and "travel" in its moves. For a design whose arms rest "forward". stiffJump(), tok()
// and quiver() are for its other moves (paperslip.js, doorsill.js, holdbreath.js, sealslap.js).

import { clockNow } from '../clock.js';
import { tick, wait, animate, lerp, clamp } from '../core.js';
import { setShape, spotPoint, spotScale } from '../companion.js';
import * as fx from '../particles.js';
import { arcHeight } from './bounce.js';
import { turnTo } from './jump.js';

const STEP = 6;                      // its pixels per hop
const AIR = 230, GROUND = 130;       // ms in the air and on the ground, per hop
const HEIGHT = 3;                    // how high a hop goes, its pixels
const STRAIGHT = Math.PI / 2;        // its arms, straight out
const DUST = ['#E9E2D8', '#D8CFC2'];

// Its arms, side-on, `k` radians below straight out (above: less than 0).
export function dip(me, k) {
  me.pose.armR = me.pose.armL = k && me.view === 'side' ? STRAIGHT - k : 'side';
}

// Down it comes: a little dust to both sides.
export function tok(me, n = 3) {
  for (const side of [-1, 1]) fx.burst(me.x + side * 3 * me.s, me.y - me.s, me.s, DUST, n, 3 + n * 0.5, 0, 240);
}

// Quivering upright on its feet till it stands still.
export async function quiver(g, amount = 0.05, ms = 380) {
  const me = g.me;
  me.rotAround = 'feet';
  try {
    await animate(ms, g, t => {
      const k = Math.sin(t * Math.PI * 7) * (1 - t);
      me.rot = amount * k;
      dip(me, 0.18 * k);
    });
  } finally { me.rot = 0; dip(me, 0); }
}

// One stiff hop to target() (read live; a fixed point is fine too), `over` of its pixels above the
// higher end; look() is called with 0..1 on the way.
export async function stiffJump(g, target, { over = HEIGHT, ms = null, toScale = g.me.s, look = null } = {}) {
  const me = g.me, read = typeof target === 'function' ? target : () => target;
  let end = read();
  if (!end) return false;
  const x0 = me.x, y0 = me.y, s0 = me.s, drop = end.y - y0, height = arcHeight(drop, over * s0);
  const time = ms ?? clamp(150 + Math.sqrt(height / s0) * 75 + Math.abs(drop) / s0 * 3, 200, 1100);
  try {
    await animate(time, g, t => {
      end = read() || end;
      me.x = lerp(x0, end.x, t); me.y = lerp(y0, end.y, t);
      me.jump = 4 * height * t * (1 - t);
      me.s = Math.round(lerp(s0, toScale, clamp((t - 0.35) / 0.3, 0, 1)));
      look?.(t);
    });
  } finally { me.jump = 0; }
  me.x = end.x; me.y = end.y; me.s = toScale;
  tok(me, height > 9 * s0 || drop > 10 * s0 ? 5 : 2);
  return true;
}

// Its arms dip as it lands, and spring back.
const settle = (g, ms, k = 0.3) => animate(ms, g, t => { dip(g.me, k * Math.sin(Math.PI * t)); });

export default {
  label: 'Stiff jumps',
  size: 'medium',
  async walk(ledge, toX, g, { stayTurned = false } = {}) {
    const me = g.me;
    let geo = ledge.geom();
    if (!geo) return false;
    let dx = me.x - geo.x1;
    const goal = toX - geo.x1, dir = Math.sign(goal - dx);
    if (Math.abs(goal - dx) < 0.5) return true;
    setShape(me, 'side', 'side', dir);
    await wait(150, g);
    const quick = (me.hurry ? 1.7 : 1) * (me.design.moves?.pace ?? 1);
    try {
      while (Math.abs(goal - dx) > 0.5) {
        const from = dx, step = dir * Math.min(Math.abs(goal - dx), STEP * me.s), ms = AIR / quick;
        for (const t0 = clockNow(); ;) {
          await tick(g);
          const t = Math.min(1, (clockNow() - t0) / ms);
          geo = ledge.geom();
          if (!geo) return false;
          dx = from + step * t;
          me.x = geo.x1 + dx; me.y = geo.y;
          me.jump = Math.round(4 * HEIGHT * t * (1 - t)) * me.s;
          dip(me, -0.12 * Math.sin(Math.PI * t));
          if (t >= 1) break;
        }
        me.jump = 0;
        tok(me, 1);
        await settle(g, GROUND / quick);
      }
      if (!me.hurry) await quiver(g);
    } finally { me.jump = 0; me.rot = 0; dip(me, 0); }
    if (!stayTurned) { setShape(me, 'normal', 'front'); await wait(150, g); }
    return true;
  },

  // A small jump: one stiff hop.
  async hop(target, g, toScale) {
    const me = g.me, end = target();
    if (!end) return false;
    const dir = Math.abs(end.x - me.x) > 2 * me.s ? Math.sign(end.x - me.x) : 0;
    if (dir) { turnTo(me, dir); await wait(90, g); }
    if (!(await stiffJump(g, target, { over: 4, toScale }))) return false;
    await settle(g, 120);
    if (dir) { await quiver(g, 0.04, 260); setShape(me, 'normal', 'front'); await wait(100, g); }
    return true;
  },

  async travel(spot, g) {
    const me = g.me, end = spotPoint(me, spot);
    if (!end) return;
    const s = me.s, dir = Math.sign(end.x - me.x) || me.face || 1, rise = me.y - end.y;
    turnTo(me, dir);
    await wait(160, g);
    try {
      // Up: bounces on the spot, each higher than the last.
      if (rise > 6 * s) {
        const here = { x: me.x, y: me.y };
        for (const over of [3, 7, 12]) {
          await stiffJump(g, here, { over, ms: 150 + over * 22 });
          await settle(g, 70, 0.45);
        }
      }
      await stiffJump(g, () => spotPoint(me, spot), { over: rise > 6 * s ? 9 : 5, toScale: spotScale(me, spot) });
      await settle(g, 110, 0.5);
      await quiver(g, 0.07, 460);
    } finally { me.jump = 0; me.rot = 0; dip(me, 0); }
    setShape(me, 'normal', 'front');
    await wait(120, g);
  },
};
