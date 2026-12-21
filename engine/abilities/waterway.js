// A road of water through the air, from where a companion is to where it's going, for it to ride
// along (the capybara drifting in its swim ring, the otter swimming): water wells up at its feet
// and a stream (water.js) runs out from there in a long arc, up over whatever is between, down to
// the spot; it rides along it while the stream falls away behind it, and at the end the water
// splashes down and sinks into the ground. Not an ability itself.

import { clamp, lerp, animate, easeInOut, easeOut } from '../core.js';
import { spotPoint } from '../companion.js';
import { props } from '../stage.js';
import { stream, splash, bezier } from './water.js';

// The road from a (where it sets off) to b (where it's going): a curve that rises a little above
// the higher end, more for a longer way, so it arcs over what's between.
export function road(a, b, s) {
  const dist = Math.hypot(b.x - a.x, b.y - a.y), lift = clamp(dist * 0.22, 10 * s, 36 * s), top = Math.min(a.y, b.y) - lift;
  const c1 = { x: lerp(a.x, b.x, 0.2), y: top }, c2 = { x: lerp(a.x, b.x, 0.8), y: top };
  return t => bezier(a, c1, c2, b, t);
}

// Rides the road to `spot`: the stream runs out ahead (w: its thickness, in its pixels), then
// on(q, t, dir) places the rider every frame at the point q t of the way along (eased: it sets off
// gently and slows down at the end), dir the way it's heading (-1 left, 1 right), for ms. The
// water splashes down at the far end. False if the spot went away.
export async function ride(g, spot, water, { ms, w = 4, on }) {
  const me = g.me, s = me.s, from = { x: me.x, y: me.y };
  let end = spotPoint(me, spot);
  if (!end) return false;
  // The road follows the spot if its window moves (worked out again only then).
  let curve = road(from, end, s);
  const follow = () => { const e = spotPoint(me, spot); if (e && (e.x !== end.x || e.y !== end.y)) { end = e; curve = road(from, end, s); } };
  const path = t => curve(t);
  const dir = Math.sign(end.x - from.x) || 1;
  const st = stream(me, path, water, { w, from: 0, to: 0 });
  try {
    splash(me, from.x, from.y, water, 0.6);
    await animate(Math.max(400, ms * 0.18), g, t => { follow(); st.to = easeOut(t); on(path(0), 0, dir); });
    await animate(ms, g, t => {
      follow();
      const k = easeInOut(t);
      st.from = Math.max(0, k - 0.12);
      on(path(k), k, dir);
    });
    splash(me, end.x, end.y, water, 0.8);
    await animate(260, g, t => { st.from = lerp(0.88, 1, t); });
  } finally { props.delete(st); }
  return true;
}
