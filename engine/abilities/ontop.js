// Sitting on top of another companion, as everyone does on a capybara: a spot on its back (or
// head) that goes where it goes, as a surface of its own for others to stand or sit on (a ledge:
// world.js), or as a point for a little bird to perch on. Its top is wherever its drawing is
// highest at that spot (hat and all), as it was last drawn, so they rise and fall with it as it
// breathes and lies down. Not an ability itself.

import { cast, pointOf } from '../companion.js';
import { cellPoint } from './heads.js';
import { bodyPoint } from './snooze.js';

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
  return { id: `top:${host.design.id}:${at}`, kind: 'top', host, ownerId: base?.ownerId ?? null, weight: 0,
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
  const head = (v && (side ? body.side : body).variants?.[v]?.head) || (side ? body.side : body).head;
  const art = side ? body.side.art : body.art, s = me.s;
  const q = cellPoint(me, head ? [(head.cols[0] + head.cols[1]) / 2, head.top] : [art[0].length / 2, 0]);
  const hat = me.rig && me.rig.seatTop < me.rig.top;
  return { x: q.x, y: hat ? me.y - me.jump + me.bob + me.rig.seatTop * s : q.y - s / 2 };
}

// The top of its head, in the middle, as it is drawn now, with all it has on there: a crest, a pirate's hat of its skin's,
// a hat it wears. (For any body, turned with it; null for a plain block of a body that isn't drawn.)
export function crown(me) {
  const { body } = me.look?.design || me.design, { art, head } = (me.view === 'side' && body.side?.art && body.side) || body;
  if (!art) return topAt(me, 0);                           // (a plain block of a body, Clawd's, has no drawing in which to look for a place)
  const c = head ? (head.cols[0] + head.cols[1]) / 2 : (art[0].length - 1) / 2;
  const col = (pointOf(me, [c, 0]).x - me.x) / me.s - 0.5, { px, top } = me.rig;
  let row = Infinity;
  for (const [x, y] of px) if (Math.abs(x - col) <= 1 && y < row) row = y;
  return bodyPoint(me, [c, (row < Infinity ? (row - top) * art.length / me.shape.bh : 0) - 0.5]);
}
