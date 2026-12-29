// Hanging by its feet under something, upside down (rest 'hang': companion.js): under a title bar,
// under a line of text, under a window's bottom edge (the world's undersides: world.js). Where it
// fits, and turning over up into the hang and back down out of it. Not an ability itself: a way
// to rest any companion's abilities can use (a bat roosting: roost.js, dangle.js).

import { env, clamp, rand, animate, easeInOut, weighted } from '../core.js';
import { bodyAt, cast, spotPoint, spotScale, fits, heightOf, reachOf } from '../companion.js';
import { busyIn, discoverUndersides, visibleUnder } from '../world.js';

const hangs = me => me.anchor?.rest === 'hang';
// From its feet to the top of its head (what hangs below the spot).
const length = me => (me.shape.bh + me.shape.leg) * me.s;

// A spot to hang from: under something with room below for its body (and hat), showing, its
// body clear of the others (and of where they're going). The closer to `near` ({ x, y }), the
// likelier; `within` (screen pixels) leaves out the ones further away. Null if there's none.
export function hangSpot(me, { near = null, within = Infinity } = {}) {
  const others = cast.filter(o => o !== me && o.alpha > 0).flatMap(o => [o.bbox, o.dest && spotPoint(o, o.dest)]).filter(Boolean)
    .map(b => ('l' in b ? b : { l: b.x - 6 * env.S, r: b.x + 6 * env.S, t: b.y - 12 * env.S, b: b.y }));
  const cands = [];
  for (const u of discoverUndersides()) {
    const g = u.geom(), s = spotScale(me, { ledge: u });
    if (!g || !fits(me, u, s)) continue;
    const half = (reachOf(me) + 1) * s, lo = g.x1 + half, hi = g.x2 - half;
    if (hi < lo || g.y < 0 || g.y + heightOf(me, s) > env.H) continue;
    const x = near ? clamp(near.x, lo, hi) : rand(lo, hi), bottom = g.y + heightOf(me, s);
    if (!visibleUnder(u, x, g.y, s) || busyIn(bodyAt(me, x, g.y, s, 'hang'), u)) continue;
    if (others.some(b => b.r > x - half - 2 * s && b.l < x + half + 2 * s && b.b > g.y - 2 * s && b.t < bottom)) continue;
    const d = near ? Math.hypot(x - near.x, g.y - near.y) : 0;
    if (d <= within) cands.push({ spot: { ledge: u, dx: x - g.x1, rest: 'hang' }, w: 1 / (1 + d / (60 * s)) });
  }
  return weighted(cands, c => c.w)?.spot ?? null;
}

// Where it is, upright, just under a hang spot (where it turns over up into it), or null.
export function belowHang(me, spot) {
  const pt = spotPoint(me, spot);
  return pt && { x: pt.x, y: pt.y + length(me) };
}

// Up into the hang from just below it: it turns over (half a somersault, `dir` the way it turns)
// as its feet come up to the spot. The caller then arrives there (arrive in travel.js).
export async function turnUp(g, spot, dir = 1, ms = 420) {
  const me = g.me;
  let at = belowHang(me, spot);
  if (!at) return;
  me.rotAround = 'feet';
  await animate(ms, g, t => {
    at = belowHang(me, spot) || at;
    const k = easeInOut(t);
    me.x = at.x; me.y = at.y - length(me) * k; me.rot = dir * Math.PI * k;
  });
}

// Down out of the hang: it turns back upright, its body staying where it hung, and lets go.
export async function turnDown(g, dir = 1, ms = 380) {
  const me = g.me;
  if (!hangs(me)) return;
  const pt = spotPoint(me, me.anchor) || { x: me.x, y: me.y };
  me.anchor = null; me.moving = true;
  me.rotAround = 'feet';
  try {
    await animate(ms, g, t => {
      const k = easeInOut(t);
      me.x = pt.x; me.y = pt.y + length(me) * k; me.rot = dir * Math.PI * (1 - k);
    });
  } finally { me.rot = 0; me.moving = false; }
}
