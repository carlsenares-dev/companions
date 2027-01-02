// Another one of it, only drawn, never a companion: it looks just as it does, wherever it's put, in its skin, with
// its hat, and turned as it is. And its drawing taken to its squares, each of which finds its place in another
// drawing of it. Not an ability itself (Codi's: mergeconflict.js, multicursor.js, straighten.js).

import { clockNow } from '../clock.js';
import { animate, clamp, easeInOut, lerp } from '../core.js';
import { makeCompanion, drawCompanion, reachOf, cast } from '../companion.js';
import { buildCompanion } from '../rig.js';
import { hatOn } from '../outfits.js';
import { visibleOn } from '../world.js';
import { props } from '../stage.js';
import { blit } from '../pixels.js';
import { endsOf } from './endsof.js';

const SAME = ['s', 'view', 'face', 'shape', 'look', 'outfit', 'evil', 'rot', 'rotAround', 'jump', 'bob', 'sink', 'gaze'];

// Another one of `me`, drawn while the prop is on stage. Each frame it's what `me` is, and then what like(c) makes of
// it: c.x and c.y where it stands, c.pose its own copy of the pose to change.
export function lookalike(me, like, { kind = 'lookalike' } = {}) {
  const c = makeCompanion(me.design, me.s);
  const prop = { kind, owner: me, c, alpha: 1, draw(now) {
    for (const key of SAME) c[key] = me[key];
    Object.assign(c, { x: me.x, y: me.y, alpha: prop.alpha, pose: { ...me.pose } });
    like(c, now);
    drawCompanion(c, now);
  } };
  props.add(prop);
  return prop;
}

// Places on the surface it stands on, of those asked for (`offs`, that many of its pixels from it), that show, are on
// the screen and that nobody stands on: how far each is from it on screen. `far`: how much room (its pixels) one of
// them needs on the side `dir` (-1, 1), when it's more than it takes standing.
export function placesFor(me, offs, dir = 0, far = 0) {
  const q = endsOf(me), s = me.s;
  if (!q) return [];
  const half = Math.max(9, reachOf(me)) * s;
  const lo = q.x1 + Math.max(half, dir < 0 ? far * s : 0), hi = q.x2 - Math.max(half, dir > 0 ? far * s : 0);
  return offs.map(o => o * s).filter(dx => {
    const x = me.x + dx;
    return x >= lo && x <= hi && visibleOn(q.base, x, q.y, s)
      && !cast.some(o => o !== me && o.alpha > 0.5 && Math.abs(o.y - q.y) < 3 * s && Math.abs(o.x - x) < (o.shape.bw / 2 + me.shape.bw / 2) * s);
  });
}

// Its squares as it's drawn now, in the pose and the shape it has.
const squares = (me, now) => buildCompanion(me.look.design || me.design, { ...me.pose, blink: false, outfit: { ...me.outfit, head: hatOn(me, me.look.wear) }, eyeColors: me.look.eyes,
  extra: me.look.extra, view: me.view, face: me.face, ...me.shape }, now).px;

// change() makes it look different (another look, another size), and every square of it goes from its place in the
// old drawing to one of the same color in the new one, in `ms`.
export async function rearrange(g, change, ms = 520) {
  const me = g.me, now = clockNow(), from = squares(me, now);
  change();
  const to = squares(me, now), byTag = list => { const m = new Map(); for (const q of list) { if (!m.has(q[2])) m.set(q[2], []); m.get(q[2]).push(q); } return m; };
  const old = byTag(from), ways = [];
  for (const [tag, list] of byTag(to)) {
    const src = old.get(tag) || from;
    let left = [...src];
    // As many as before (a face): they keep their order, and move together.
    if (src.length === list.length) { list.forEach(([c, r, , ...more], i) => ways.push({ a: src[i], b: [c, r], late: 0, rest: [tag, ...more] })); continue; }
    list.forEach(([c, r, , ...more], i) => {
      // The nearest one nobody has taken yet, so what is a line stays more or less one on its way.
      const far = q => Math.hypot(q[0] - c, q[1] - r);
      const q = left.reduce((best, one) => (far(one) < far(best) ? one : best));
      ways.push({ a: q, b: [c, r], late: i / list.length, rest: [tag, ...more] });
      left = left.length > 1 ? left.filter(one => one !== q) : [...src];
    });
  }
  const flight = { kind: 'rearranging', owner: me, t: 0, drawFront(when) {
    const s = me.s, px = ways.map(({ a, b, late, rest }) => {
      const k = easeInOut(clamp(flight.t * 1.6 - late * 0.6, 0, 1)), at = i => Math.round(lerp(a[i], b[i], k) * s) / s;
      return [at(0), at(1), ...rest];
    });
    blit(px, me.x, me.y - me.jump + me.bob, s, when, me.look);
  } };
  props.add(flight);
  me.alpha = 0;
  try { await animate(ms, g, t => { flight.t = t; }); } finally { props.delete(flight); me.alpha = 1; }
}
