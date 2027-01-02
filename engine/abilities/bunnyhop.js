// Hopping like a rabbit (the Easter Bunny): side-on it gets along in little hops, down into a
// crouch (its side view squashed), off stretched out with its ears streaming back (its side look
// "leap"), tipping nose up as it rises and nose down as it comes down, and into a crouch again;
// every few hops it sits up a moment. Every small jump is a hop too (onto something close by; on
// the spot, facing you, a squash and a stretch). Far, it bounds off: a few long, low bounds along
// its surface, then one big leap the rest of the way that hangs a moment at the top, and down with
// a thump of its hind feet and a puff of dust.
//
// "walk", "hop" and "travel" in its moves. Its design draws the crouch as its side view at the
// squashed size ("sized" at sideSquash), the leap as the side look "leap" (legs and all: its own
// legs are put away meanwhile) and the hop on the spot as its front at the squashed and stretched
// sizes.

import { wait, animate, lerp, clamp, rand } from '../core.js';
import { setShape, spotPoint, spotScale } from '../companion.js';
import * as fx from '../particles.js';
import { arcHeight } from './bounce.js';
import { hang } from './warleap.js';

const DUST = ['#E9E2D8', '#D8CFC2'];
const TILT = 0.2, BIG_TILT = 0.32;    // the most its body tips with its flight (radians)
const STEP = 6, LOW = 3;              // a hop along its surface: how far and how high (its pixels)
const HOPS = [3, 6];                  // hops between little rests on a long way
const BOUND = 12, BOUND_LOW = 4;      // a bound of the run-up when it goes far

// At once, side-on toward dir: 'crouch' (its side view squashed), 'leap' (stretched out, its legs
// drawn in) or 'side'; or facing you (dir 0): 'crouch' (squashed), 'leap' (stretched) or 'normal'.
// Crouched or in the air its nose holds still (its "cycle" waits), so it's drawn as designed.
export function hopPose(me, dir, how) {
  const p = me.pose, leap = how === 'leap' && dir ? me.design.body.side?.variants?.leap?.art : null;
  me.view = dir ? 'side' : 'front';
  if (dir) me.face = dir;
  p.variant = leap ? 'leap' : null;
  p.legs = leap ? 'none' : 'stand';
  p.pace = how === 'crouch' || how === 'leap' ? 0 : 1;
  const shape = how === 'crouch' ? (dir ? 'sideSquash' : 'squash') : how === 'leap' ? (dir ? 'side' : 'stretch') : dir ? 'side' : 'normal';
  me.shape = leap ? { bw: leap[0].length, bh: leap.length, leg: me.shapes.side.leg } : { ...me.shapes[shape] };
  me.target = { ...me.shape, view: me.view, face: me.face };
}

// One hop to target() (read live: { x, y }), `over` of its pixels above the higher end, taking ms:
// a crouch (crouch: ms, 0 when it's already crouched from the last hop), stretched out through the
// air, tipping with its flight up to `tilt` (straight up and down facing you when it isn't going
// sideways), and down into a crouch for `land` ms. timing: how it goes along the arc (hang: slowed
// at the top). After: 'crouch' (it stays down), 'side' or 'front' (it settles back, side-on or
// facing you). False if there was nowhere to hop to.
export async function hop(g, target, { over = LOW, ms = 300, crouch = 110, land = 90, toScale = g.me.s, tilt = TILT, timing = t => t,
  dust = false, after = 'front' } = {}) {
  const me = g.me, x0 = me.x, y0 = me.y, s0 = me.s;
  let end = target();
  if (!end) return false;
  const dir = Math.abs(end.x - x0) > 2 * s0 ? Math.sign(end.x - x0) : 0;
  if (crouch) { hopPose(me, dir, 'crouch'); await wait(crouch, g); }
  hopPose(me, dir, 'leap');
  const height = arcHeight(end.y - y0, over * s0);
  me.rotAround = 'center';
  try {
    await animate(ms, g, t => {
      end = target() || end;
      const u = timing(t);
      me.x = lerp(x0, end.x, u); me.y = lerp(y0, end.y, u);
      me.jump = 4 * height * u * (1 - u);
      me.s = Math.round(lerp(s0, toScale, clamp((t - 0.35) / 0.3, 0, 1)));
      if (dir) {                                             // nose up going up, down coming down
        const vy = (y0 - end.y) + 4 * height * (1 - 2 * u);
        me.rot = -dir * clamp(Math.atan2(vy, Math.abs(end.x - x0) + 1e-6), -tilt, tilt);
      }
    });
  } finally { me.rot = 0; me.rotAround = 'feet'; me.jump = 0; }
  me.x = end.x; me.y = end.y;
  hopPose(me, dir, 'crouch');
  if (dust) {                                                // a thump of its hind feet
    fx.burst(me.x - (dir || 1) * 3 * me.s, me.y, me.s, DUST, 5, 5, 0, 320);
    fx.burst(me.x + (dir || -1) * 3 * me.s, me.y, me.s, DUST, 3, 4, 0, 260);
  }
  await wait(land, g);
  if (after === 'side' && dir) hopPose(me, dir, 'side');
  else if (after !== 'crouch') { hopPose(me, dir, dir ? 'side' : 'normal'); if (dir) setShape(me, 'normal', 'front'); }
  return true;
}

export default {
  label: 'Bunny hops',
  size: 'medium',

  // Along its surface in little hops, sitting up now and then on a long way.
  async walk(ledge, toX, g, { stayTurned = false } = {}) {
    const me = g.me;
    const q = ledge.geom();
    if (!q) return false;
    const goal = toX - q.x1, from = me.x - q.x1, dist = Math.abs(goal - from), dir = Math.sign(goal - from);
    if (dist < 0.5) return true;
    const quick = (me.hurry ? 1.6 : 1) * (me.design.moves?.pace ?? 1);
    const n = Math.max(1, Math.round(dist / (STEP * me.s * quick)));
    let rest = Math.round(rand(...HOPS));
    for (let i = 1; i <= n; i++) {
      const at = goal - dir * dist * (n - i) / n;
      const ok = await hop(g, () => { const l = ledge.geom(); return l && { x: l.x1 + at, y: l.y }; },
        { ms: 300 / quick, crouch: i === 1 ? 140 : 0, land: 110 / quick, after: 'crouch' });
      if (!ok || !ledge.geom()) return false;
      if (--rest <= 0 && i < n && !me.hurry) {                // sits up a moment
        hopPose(me, dir, 'side');
        await wait(rand(260, 520), g);
        rest = Math.round(rand(...HOPS));
      }
    }
    hopPose(me, dir, 'side');
    if (!stayTurned) { setShape(me, 'normal', 'front'); await wait(160, g); }
    return true;
  },

  // A small jump: onto something close by, or a hop on the spot.
  hop(target, g, toScale) {
    const me = g.me, end = target();
    if (!end) return false;
    const dist = Math.hypot(end.x - me.x, end.y - me.y);
    return hop(g, target, { over: clamp(dist / me.s * 0.3, 3, 12), ms: clamp(dist * 1.4, 330, 700), toScale, crouch: 130, land: 100 });
  },

  // Far: a few long, low bounds along its surface while there's room, then one big leap.
  async travel(spot, g, from) {
    const me = g.me, s0 = me.s;
    let end = spotPoint(me, spot);
    if (!end) return;
    const dir = Math.sign(end.x - me.x) || me.face || 1;
    for (let k = 0; k < 3 && from; k++) {
      const q = from.geom();
      end = spotPoint(me, spot) || end;
      if (!q) break;
      const room = (dir > 0 ? q.x2 - me.x : me.x - q.x1) - 9 * s0, left = Math.abs(end.x - me.x);
      if (room < BOUND * s0 || left < 2.5 * BOUND * s0) break;
      const at = me.x + dir * BOUND * s0 - q.x1;
      await hop(g, () => { const l = from.geom(); return l && { x: l.x1 + at, y: l.y }; },
        { over: BOUND_LOW, ms: 380, crouch: k ? 0 : 170, land: 80, after: 'crouch' });
    }
    end = spotPoint(me, spot) || end;
    const dist = Math.hypot(end.x - me.x, end.y - me.y);
    await hop(g, () => spotPoint(me, spot), { over: clamp(dist / s0 * 0.15, 6, 22), ms: clamp(dist / (70 * s0), 0.6, 1.5) * 1000,
      crouch: 200, land: 240, toScale: spotScale(me, spot), tilt: BIG_TILT, timing: hang, dust: true, after: 'side' });
    await wait(140, g);
    setShape(me, 'normal', 'front');
    await wait(140, g);
  },
};
