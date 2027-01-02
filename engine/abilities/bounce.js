// Bouncing, like a ball of jelly: it gets everywhere in squishy hops. It
// squashes down to spring, shoots up tall and narrow, rounds out at the top, stretches again as
// it falls and lands with a splat: flat and wide, a splash of goo, then
// it wobbles back into shape. It hops side-on the way it goes (straight up or down, as it faces).
// Far trips are one big bounce; soft as it is, it just drops and splats.
//
// "hop": "bounce" makes every small jump a bounce, "travel": ["bounce"] the far ones. The squash
// and stretch are whole steps of its size (+1: a pixel wider and lower); a design can draw each
// size by hand ("sized" in its body and side view) so its face stays whole. The goo is in its own
// main color; a design can name other letters for it ("goo" in its moves), which follow the skin too.

import { clockNow } from '../clock.js';
import { wait, animate, lerp, clamp, rand } from '../core.js';
import { spotPoint, spotScale } from '../companion.js';
import * as fx from '../particles.js';

// Its size k steps squashed (k < 0: stretched), at once and kept there. One with sizes of its own ("shapes" in its
// design) goes no lower and no higher than those do, so one that has the same size in all of them stays as it is.
export function squish(me, steps) {
  const base = me.view === 'side' && me.design.body.side ? me.shapes.side : me.shapes.normal, own = ownSteps(me.design.shapes);
  const k = own ? clamp(steps, own.up, own.down) : steps;
  me.shape = { bw: base.bw + k, bh: base.bh - k, leg: base.leg };
  me.target = { ...me.shape, view: me.view, face: me.face };
}

const FRONT = ['squash', 'stretch', 'tall', 'lie'], SIDE = ['sideSquash', 'lean', 'sideLie'];
function ownSteps(shapes) {
  if (!shapes) return null;
  const lower = [...FRONT.map(key => ['normal', key]), ...SIDE.map(key => ['side', key])].flatMap(([from, key]) => (shapes[from] && shapes[key] ? [shapes[from][1] - shapes[key][1]] : []));
  return { up: Math.min(0, ...lower), down: Math.max(0, ...lower) };
}

// Turned side-on toward dir (-1, 1), or to the front (0), at once.
export function turn(me, dir) {
  me.view = dir ? 'side' : 'front';
  if (dir) me.face = dir;
  squish(me, 0);
}

// Goo flying from under it, in its main color, or in its design's own goo colors taking turns
// ("goo" in its moves: letters of its palette, or "main").
export function splash(me, n, power) {
  const s = me.s, now = clockNow(), colors = (me.design.moves?.goo || ['main']).map(k => me.look.color('@' + k, 0, 0, now));
  for (let i = 0; i < n; i++) {
    const a = rand(Math.PI * 1.08, Math.PI * 1.92), v = rand(0.5, 1) * power * s;
    fx.emit({ kind: 'square', x: me.x + rand(-4, 4) * s, y: me.y - s, vx: Math.cos(a) * v, vy: Math.sin(a) * v, g: 80 * s,
      life: rand(420, 650), size: rand(0.7, 1.1), color: colors[i % colors.length], fade: 1 });
  }
}

// The height of a thrown arc (across evenly, up and down like a ball: me.jump = 4 * height * t *
// (1 - t) over a straight line between the ends) that peaks `over` above the higher end. drop:
// how far below the start it lands (negative: above). Jumping down, it hops up and out first.
export const arcHeight = (drop, over) => {
  const peak = Math.max(0, -drop) + over;
  return (2 * peak + 2 * Math.sqrt(peak * peak + peak * drop) + drop) / 4;
};

// Wobbling back into shape from a squash of k steps: a little past it (taller), then still.
export async function wobble(g, k) {
  const me = g.me;
  for (let i = k - 1; i >= 0; i--) { squish(me, i); await wait(55, g); }
  squish(me, -1); await wait(75, g);
  squish(me, 0);
}

// One bounce to target() (read live), landing at toScale. big: a far one, higher and deeper.
// onLand() runs the moment it splats down (on a pest, say).
export async function bounce(target, g, { toScale = g.me.s, big = false, onLand = null } = {}) {
  const me = g.me;
  let end = target();
  if (!end) return false;
  const dx = end.x - me.x;
  if (Math.abs(dx) > 2 * me.s) turn(me, Math.sign(dx)); else squish(me, 0);   // straight up or down it keeps facing as it is
  // Down it squashes, to spring.
  for (let k = 1; k <= (big ? 3 : 2); k++) { squish(me, k); await wait(big ? 120 : 75, g); }
  const x0 = me.x, y0 = me.y, s0 = me.s;
  end = target() || end;
  // How high it goes above the higher end; jumping down it hops up and out first, clear of the edge.
  const dist = Math.hypot(end.x - x0, end.y - y0), drop = end.y - y0;
  const over = big ? clamp(dist * 0.12, 8 * s0, 16 * s0) : clamp(dist * 0.5, 5 * s0, 12 * s0);
  const height = arcHeight(drop, over);
  const ms = big ? clamp(dist / (55 * s0), 0.7, 1.5) * 1000 : clamp(dist * 1.5, 380, 760);
  // Up tall and narrow, round at the top, stretched again as it falls.
  await animate(ms, g, t => {
    end = target() || end;
    me.x = lerp(x0, end.x, t); me.y = lerp(y0, end.y, t);
    me.jump = 4 * height * t * (1 - t);
    squish(me, t < 0.1 ? -1 : t < 0.38 ? -2 : t < 0.58 ? -1 : t < 0.8 ? 0 : -1);
    me.s = Math.round(lerp(s0, toScale, clamp((t - 0.35) / 0.3, 0, 1)));
  });
  me.jump = 0;
  // Splat: the harder the landing, the flatter it goes and the more goo flies.
  const hard = over + Math.max(0, drop) > 22 * s0;
  squish(me, hard ? 4 : 3);
  splash(me, hard ? 14 : 7, hard ? 17 : 11);
  onLand?.();
  await wait(hard ? 150 : 90, g);
  await wobble(g, hard ? 4 : 3);
  await wait(rand(60, 180), g);
  return true;
}

export default {
  label: 'Bounces',
  size: 'medium',
  hop: (target, g, toScale) => bounce(target, g, { toScale }),
  async travel(spot, g) {
    const me = g.me;
    await bounce(() => spotPoint(me, spot), g, { toScale: spotScale(me, spot), big: true });
  },
};
