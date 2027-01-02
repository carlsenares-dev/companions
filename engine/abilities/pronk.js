// Pronking, the way guanacos and their cousins bounce about when they feel good (Koro): it takes off
// from all four feet at once, its legs held stiff, hangs in the air a moment with its tail up, and
// comes down on all four again, boing. Every small jump is one, on the spot too (facing you). Far,
// it bounces along its surface while there's room, each spring higher than the last, and then takes
// one great spring the rest of the way, landing with its knees bent and a puff of dust.
//
// "hop" and "travel" in its moves. Its legs should have a row that gives ("give" in its legs), so
// they bend and stretch with their hooves whole.

import { wait, animate, lerp, clamp } from '../core.js';
import { setShape, spotPoint, spotScale } from '../companion.js';
import * as fx from '../particles.js';
import { arcHeight } from './bounce.js';
import { hang } from './warleap.js';

const DUST = ['#E9E2D8', '#D8CFC2'];
const STEP = 10;                 // a spring of the run-up: how far, its pixels
const RISE = [4, 6, 8];          // ...and how high, the first to the last
const ROCK = 0.13;               // how far it rocks back and forth in the air (radians)

// At once, side-on toward dir or facing you (0), its legs `bend` rows shorter (less than 0: longer),
// the way they stand or as `legs` says.
export function legsAt(me, dir, bend, legs = 'stand') {
  const base = dir ? me.shapes.side : me.shapes.normal;
  me.view = dir ? 'side' : 'front';
  if (dir) me.face = dir;
  me.shape = { ...base, leg: Math.max(1, base.leg - bend) };
  me.target = { ...me.shape, view: me.view, face: me.face };
  me.pose.legs = legs;
}

// One spring to target() (read live), `over` of its pixels above the higher end, in ms. crouch: how
// long its knees bend first. stay: it stays crouched, for the next one. False if there's nowhere to go.
export async function spring(g, target, { over, ms, crouch = 110, land = 90, toScale = g.me.s, timing = t => t, stay = false } = {}) {
  const me = g.me, p = me.pose, x0 = me.x, y0 = me.y, s0 = me.s;
  let end = target();
  if (!end) return false;
  const dir = Math.abs(end.x - x0) > 2 * s0 ? Math.sign(end.x - x0) : 0;
  legsAt(me, dir, 1);
  await wait(crouch / 2, g);
  legsAt(me, dir, 2);
  await wait(crouch / 2, g);
  const height = arcHeight(end.y - y0, over * s0);
  me.rotAround = 'center';
  try {
    await animate(ms, g, t => {
      end = target() || end;
      const u = timing(t);
      me.x = lerp(x0, end.x, u); me.y = lerp(y0, end.y, u);
      me.jump = 4 * height * u * (1 - u);
      me.s = Math.round(lerp(s0, toScale, clamp((t - 0.35) / 0.3, 0, 1)));
      // Stiff legs pushing off, apart at the top, and stiff again for the landing.
      legsAt(me, dir, -1, t > 0.3 && t < 0.7 ? 'spread' : 'stand');
      p.tail = 1.1 * Math.sin(Math.PI * t);
      me.rot = dir * ROCK * (2 * u - 1);                     // hindquarters down going up, up coming down
    });
  } finally { me.rot = 0; me.rotAround = 'feet'; me.jump = 0; p.tail = 0; p.legs = 'stand'; }
  me.x = end.x; me.y = end.y;
  legsAt(me, dir, 2);
  await wait(land, g);
  if (!stay) legsAt(me, dir, 0);
  return true;
}

export default {
  label: 'Stiff jumps',
  size: 'medium',

  // A small jump: onto something close by, or on the spot.
  async hop(target, g, toScale) {
    const me = g.me, end = target();
    if (!end) return false;
    const dist = Math.hypot(end.x - me.x, end.y - me.y);
    const ok = await spring(g, target, { over: clamp(dist / me.s * 0.3, 4, 12), ms: clamp(dist * 1.4, 340, 700), toScale });
    if (me.view === 'side') { setShape(me, 'normal', 'front'); await wait(120, g); }
    return ok;
  },

  async travel(spot, g, from) {
    const me = g.me, s = me.s;
    let end = spotPoint(me, spot);
    if (!end) return;
    const dir = Math.sign(end.x - me.x) || me.face || 1;
    for (const rise of from ? RISE : []) {
      const q = from.geom();
      end = spotPoint(me, spot) || end;
      if (!q) break;
      const room = (dir > 0 ? q.x2 - me.x : me.x - q.x1) - 7 * s, left = Math.abs(end.x - me.x);
      if (room < STEP * s || left < 2.5 * STEP * s) break;
      const at = me.x + dir * STEP * s - q.x1;
      await spring(g, () => { const l = from.geom(); return l && { x: l.x1 + at, y: l.y }; },
        { over: rise, ms: 300 + rise * 16, crouch: 80, land: 50, stay: true });
      fx.burst(me.x, me.y, s, DUST, 3, 4, 0, 240);
    }
    end = spotPoint(me, spot) || end;
    const dist = Math.hypot(end.x - me.x, end.y - me.y);
    await spring(g, () => spotPoint(me, spot), { over: clamp(dist / s * 0.15, 7, 24), ms: clamp(dist / (70 * s), 0.65, 1.5) * 1000,
      crouch: 260, land: 200, toScale: spotScale(me, spot), timing: hang });
    fx.burst(me.x, me.y, me.s, DUST, 8, 6, 0, 340);
    if (me.view === 'side') { setShape(me, 'normal', 'front'); await wait(140, g); }
  },
};
