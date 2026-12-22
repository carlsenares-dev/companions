// Sitting on top of another companion, as everyone does on a capybara: a spot on its back (or
// head) that goes where it goes, as a surface of its own for others to stand or sit on (a ledge:
// world.js), or as a point for a little bird to perch on. Its top is wherever its drawing is
// highest at that spot (hat and all), as it was last drawn, so they rise and fall with it as it
// breathes and lies down. Not an ability itself.

import { cast } from '../companion.js';
import { cellPoint } from './heads.js';

// The top of a companion's drawing at `at` of its width from its middle (-1 its left end, 1 its
// right), on screen: { x, y }, or null while it isn't drawn.
export function topAt(host, at) {
  const rig = host.rig;
  if (!rig || host.alpha <= 0) return null;
  const s = host.s, c = Math.round(at * host.shape.bw / 2 - 0.5);
  let top = Infinity;
  for (const [pc, pr] of rig.px) if (Math.abs(pc - c) <= 1 && pr < top) top = pr;
  if (top === Infinity) return null;
  return { x: host.x + (c + 0.5) * s, y: host.y - host.jump + host.bob + top * s };
}

// A ledge on top of `host` at `at` of its width (see topAt), one point wide, for another companion
// to hop onto (travelTo with 'hop') and sit on. It's there while the host is on screen and stays
// put (not carried, travelling or gone), so one sitting on it falls off when the host moves away.
export function topLedge(host, at) {
  const base = host.anchor?.base || host.anchor?.ledge;
  return { id: `top:${host.design.id}:${at}`, kind: 'top', ownerId: base?.ownerId ?? null, weight: 0,
    geom: () => {
      if (!cast.includes(host) || host.held || host.moving || !host.anchor) return null;
      const q = topAt(host, at);
      return q && { x1: q.x, x2: q.x, y: q.y };
    } };
}

// The top of its head on screen, in the middle of the head its design marks for the look it's in
// (front or side, a look's own if it has one), or of the hat it wears: where something sits on its
// head (a yuzu, a pebble coming down on it), and where its z's rise.
export function headTop(me) {
  const body = me.design.body, side = me.view === 'side' && !!body.side, v = me.pose.variant;
  const head = side ? body.side.variants?.[v]?.head || body.side.head : body.variants?.[v]?.head || body.head;
  const art = side ? body.side.art : body.art, s = me.s;
  const q = cellPoint(me, head ? [(head.cols[0] + head.cols[1]) / 2, head.top] : [art[0].length / 2, 0]);
  const hat = me.rig && me.rig.seatTop < me.rig.top;
  return { x: q.x, y: hat ? me.y - me.jump + me.bob + me.rig.seatTop * s : q.y - s / 2 };
}
