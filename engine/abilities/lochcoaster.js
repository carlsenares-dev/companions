// The scenic railway (Nessie). In July 1933 a man who had seen her cross the road told the paper of
// a long neck "which moved up and down in the manner of a scenic railway", as people called a roller
// coaster then. So that's how she gets about, too: a ribbon of water runs up through the air, over
// hill and dale, and she rides along it, up and down, her humps coming after her like the wagons of
// a train. Where it ends it splashes down and is her little loch again.

import { env, animate, clamp, lerp, easeInOut, easeOut } from '../core.js';
import { clockNow } from '../clock.js';
import { spotPoint, spotScale, setShape } from '../companion.js';
import { itemArt } from '../rig.js';
import { evilLook } from '../skins.js';
import { blit, mirror } from '../pixels.js';
import { props } from '../stage.js';
import { waterOf, stream, splash } from './water.js';
import { road } from './waterway.js';
import { apart, together, lochProp, leaveWater, turnTo, trickle, HUMPS } from './lochparts.js';

const SPEED = 46;                // her pixels a second along the ribbon
const THICK = 5;                 // the ribbon's thickness; it lies on the edge she's on at both ends
const LOW = THICK / 2;           // from the ribbon's middle down to where she and her humps stand in it
const [HUMPLET, HUMP] = HUMPS();
// What comes after her: how far behind on the ribbon (gap), and where it is in her drawing (at).
const WAGONS = [{ ...HUMP, gap: 8 }, { ...HUMPLET, gap: 15 }, { item: 'tail', at: -13, gap: 21 }];

// The ribbon from a to b: over what's between (waterway.js), with hills and dales on the way, more
// of them the longer it is.
function railway(a, b, s) {
  const way = road(a, b, s), dist = Math.hypot(b.x - a.x, b.y - a.y), hills = clamp(Math.round(dist / (46 * s)), 1, 3), high = clamp(dist * 0.07, 3 * s, 8 * s);
  const path = t => { const q = way(t); return { x: q.x, y: q.y + high * Math.sin(t * Math.PI * 2 * hills) * Math.sin(Math.PI * t) }; };
  let length = 0;
  for (let i = 1, q = path(0); i <= 40; i++) { const n = path(i / 40); length += Math.hypot(n.x - q.x, n.y - q.y); q = n; }
  const slope = t => { const q = path(clamp(t - 0.01, 0, 1)), n = path(clamp(t + 0.01, 0, 1)); return Math.atan2(n.y - q.y, Math.abs(n.x - q.x) || 1); };
  return { path, slope, length };
}

// Along at one speed, setting off and stopping gently.
const evenly = (t, soft = 0.14) => (t < soft ? t * t / (2 * soft) : t > 1 - soft ? 1 - soft - (1 - t) ** 2 / (2 * soft) : t - soft / 2) / (1 - soft);

// Her wagons behind the water, each at its place, tilted with the ribbon, and nothing of them below it.
function wagonsProp(me, places) {
  const prop = { kind: 'lochWagons', owner: me, draw(now) {
    const ctx = env.ctx, look = me.evil ? evilLook(me.design, me.look) : me.look, s = me.s;
    for (const { item, x, y, rot, face, sunk } of places()) {
      const art = itemArt(look.design || me.design, item);
      if (!art) continue;
      ctx.save();
      ctx.translate(Math.round(x), Math.round(y)); ctx.rotate(rot);
      ctx.beginPath(); ctx.rect(-1e4, -1e4, 2e4, 1e4); ctx.clip();
      blit(face < 0 ? mirror(art.px) : art.px, 0, sunk * s, s, now, look);
      ctx.restore();
    }
  } };
  props.add(prop);
  return prop;
}

export default {
  label: 'Rides a ribbon of water like a roller coaster',
  async travel(spot, g) {
    const me = g.me, p = me.pose, s = me.s, a = { x: me.x, y: me.y - LOW * s }, water = waterOf(me);
    let end = spotPoint(me, spot);
    if (!end) return;
    const dir = Math.abs(end.x - a.x) > 2 * s ? Math.sign(end.x - a.x) : me.face, s1 = spotScale(me, spot);
    const lay = () => railway(a, { x: end.x, y: end.y - LOW * s1 }, s);
    let rail = lay(), loch = null, goal = null, wagons = null, ribbon = null, k = 0;
    const follow = () => { const e = spotPoint(me, spot); if (e && (e.x !== end.x || e.y !== end.y)) { end = e; rail = lay(); } };
    // How far a wagon has got: 0 still in the water where she set off, 1 on the ribbon, and back to
    // 0 where she arrives. In the water it is where her drawing has it.
    const places = () => WAGONS.map(({ item, at, gap }) => {
      const t = k - gap * s / rail.length, on = clamp(k * rail.length / (gap * s), 0, 1) * clamp((1 - k) / 0.08, 0, 1), start = k < 0.5;
      const q = rail.path(clamp(t, 0, 1)), home = start ? { x: a.x, y: a.y } : { x: end.x, y: end.y - LOW * s1 };
      return { item, face: dir, x: lerp(home.x + dir * at * me.s, q.x, on), y: lerp(home.y, q.y, on) + LOW * me.s,
        rot: dir * rail.slope(clamp(t, 0, 1)) * on, sunk: item === 'tail' ? 8 * (1 - on) : 0 };
    });
    try {
      await turnTo(g, dir);
      loch = apart(me, { pace: 3 });
      p.eyes = 'up';
      ribbon = stream(me, t => rail.path(t), water, { w: THICK, front: true });
      splash(me, a.x + dir * 8 * s, a.y, water, 0.5);
      await animate(420, g, t => { ribbon.to = 0.42 * easeOut(t); me.sink = 0.1 * easeInOut(t); });
      // Off she goes; the water she sat in is left behind and drains away.
      props.delete(loch); loch = null;
      leaveWater(me, me.x, me.y, { face: dir });
      p.eyes = 'center';
      wagons = wagonsProp(me, places);
      goal = lochProp(me, { x: end.x, y: end.y, w: 0, face: dir, pace: 3 });
      let next = 0;
      const sink = me.sink;
      await animate(clamp(rail.length / (SPEED * s), 0.9, 4) * 1000, g, t => {
        follow();
        k = evenly(t);
        const q = rail.path(k), last = clamp((k - 0.9) / 0.1, 0, 1), tilt = rail.slope(k);
        me.s = Math.round(lerp(s, s1, last));
        me.x = q.x; me.y = q.y + LOW * me.s;
        me.sink = sink * Math.max(1 - k * 8, last);
        me.rot = dir * clamp(tilt, -1, 1) * 0.85 * Math.sin(Math.PI * Math.min(1, k * 6, (1 - k) * 6) / 2);
        p.eyes = tilt > 0.5 ? 'wide' : 'center';
        Object.assign(goal, { x: end.x, y: end.y, w: clamp((k - 0.8) / 0.12, 0, 1) });   // (her water's there before her)
        ribbon.from = clamp(k - (WAGONS[2].gap + 6) * s / rail.length, 0, 1); ribbon.to = clamp(k + 0.3, 0.42, 1);
        const now = clockNow();
        if (now > next) { next = now + 70; trickle(me, 4, -dir); }
      });
      // There: the ribbon splashes down and is her loch again.
      Object.assign(me, { x: end.x, y: end.y, s: s1, rot: 0 });
      props.delete(wagons); wagons = null;
      props.delete(goal); goal = null;
      loch = apart(me, { pace: 2 });
      splash(me, end.x, end.y - 2 * s1, water, 1.1);
      const from = ribbon.from;
      await animate(340, g, t => {
        me.sink = sink * (1 - easeInOut(t)); ribbon.from = lerp(from, 1, easeOut(t));
        loch.things.forEach((h, i) => { h.up = 1 + 0.2 * Math.sin(Math.PI * clamp(t * 1.5 - 0.3 * i, 0, 1)); });
      });
    } finally {
      if (ribbon) props.delete(ribbon);
      if (wagons) props.delete(wagons);
      if (goal) props.delete(goal);
      together(me, loch);
      p.eyes = 'center';
    }
    setShape(me, 'normal', 'front');
  },
};
