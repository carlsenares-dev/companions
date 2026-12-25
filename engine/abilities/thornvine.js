// A thorny rose vine (Aphrodite): every rose has its thorns. Side-on, she touches her rose to the
// ground, and a green vine springs up there and creeps over to the pest, thorns along it and leaves
// unfurling as it goes. Reaching it, it coils round it; a rose bursts into bloom on top of the coil,
// and the coil pulls tight, its thorns pricking: done. Then the vine withers away into falling
// petals. In a duel it coils round the other's feet, pricks and lets go.
//
// The rose that blooms is her roses' colors (hearts.js), so it follows her skin.

import { env, wait, animate, lerp, rand, pick, hash, easeOut, easeInOut } from '../core.js';
import { setShape, pulse } from '../companion.js';
import { props } from '../stage.js';
import { blendHex } from '../color.js';
import * as fx from '../particles.js';
import { killMite } from '../acts.js';
import { holdAt, carryAngle, groundOf } from './weapons.js';
import { petalsOf, petals } from './hearts.js';

const GREEN = ['#4E9A4F', '#2F6B36', '#7CC36F'];     // the vine, its shade, a new leaf
const THORN = '#E8E0C8';
const WITHERED = '#8A6E46';
const DIRT = ['#8C7B6B', '#A89584'];

// A point on the curve from a to c, bent toward b, at t.
const curve = (a, b, c, t) => ({ x: (1 - t) ** 2 * a.x + 2 * (1 - t) * t * b.x + t * t * c.x, y: (1 - t) ** 2 * a.y + 2 * (1 - t) * t * b.y + t * t * c.y });

// The vine as a prop: from `from()` along the ground (or bending up over a gap) to `to()`, grown
// `len` 0..1 of the way, behind the companions; then its coil round `to()`, `coil` 0..1 of the way
// round, `w` by `h` of her pixels, pulled in by `tight`, its back half behind whatever it coils
// round and its front half and the rose on top in front of it; the rose `bloom` 0..1 open; and
// `wither` 0..1 browning it all.
function vineProp(me, from, to, { w = 9, h = 5 } = {}) {
  const prop = { kind: 'vine', owner: me, alpha: 1, len: 0, coil: 0, tight: 0, bloom: 0, wither: 0, w, h };
  const roses = petalsOf(me);
  const dotter = () => {
    const ctx = env.ctx, s = me.s;
    return (x, y, col) => { ctx.fillStyle = prop.wither ? blendHex(col, WITHERED, prop.wither) : col; ctx.fillRect(Math.round(x - s / 2), Math.round(y - s / 2), s, s); };
  };
  // The coil's pixels on its back half (front: false) or front half.
  const coil = (dot, front) => {
    const s = me.s, c = to(), k = 1 - 0.3 * prop.tight, rx = (prop.w / 2) * k * s, ry = (prop.h / 2) * k * s, cy = c.y - (prop.h / 2) * s;
    const m = Math.round(prop.w * 2.2);
    for (let j = 0; j <= m * prop.coil; j++) {
      const t = j / m, ang = Math.PI / 2 + t * Math.PI * 2;            // from the bottom round
      if ((Math.sin(ang) > 0) !== front) continue;
      const x = c.x + Math.cos(ang) * rx, y = cy + Math.sin(ang) * ry - t * s;   // rising a little as it winds
      dot(x, y, GREEN[j % 5 === 0 ? 1 : 0]);
      if (j % 3 === 1) dot(x + Math.cos(ang) * s, y + Math.sin(ang) * s, THORN);
    }
    if (front && prop.bloom > 0) {                                    // the rose on top
      const ty = cy - ry - 2 * s;
      dot(c.x, ty + s, GREEN[0]);
      dot(c.x, ty, roses[1]);
      if (prop.bloom > 0.5) for (const [dx, dy, col] of [[-1, 0, roses[2]], [1, 0, roses[2]], [0, -1, roses[1]], [-1, -1, roses[0]], [1, -1, roses[2]]]) dot(c.x + dx * s, ty + dy * s, col);
    }
  };
  prop.draw = () => {
    const s = me.s, a = from(), c = to(), dot = dotter();
    const lift = Math.max(0, a.y - c.y) * 0.6 + Math.abs(c.x - a.x) * 0.05;
    const b = { x: (a.x + c.x) / 2, y: Math.min(a.y, c.y) - lift };
    const n = Math.max(2, Math.round(Math.hypot(c.x - a.x, c.y - a.y) / s * 1.2));
    let last = null;
    for (let k = 0; k <= n * prop.len; k++) {
      const q = curve(a, b, c, k / n), y = q.y - s / 2 - (Math.sin(k * 0.9) > 0.6 ? s : 0);
      if (last && Math.abs(Math.round((q.x - last.x) / s)) < 1 && Math.abs(Math.round((y - last.y) / s)) < 1) continue;
      dot(q.x, y, GREEN[hash(k, 1, 7) < 0.25 ? 1 : 0]);
      if (k % 4 === 2) dot(q.x, y - s, THORN);                       // a thorn
      if (k % 7 === 5) dot(q.x + s, y - s, GREEN[2]);                // a leaf
      last = { x: q.x, y };
    }
    if (prop.len < 1 && prop.len > 0) {                              // its growing tip, a bud
      const q = curve(a, b, c, prop.len);
      dot(q.x, q.y - 1.5 * s, GREEN[2]);
    }
    if (prop.coil > 0) coil(dot, false);
  };
  prop.drawFront = () => { if (prop.coil > 0) coil(dotter(), true); };
  props.add(prop);
  return prop;
}

export default {
  label: 'A thorny rose vine',
  range: 'far',
  async attack(g, mite) {
    const me = g.me, s = me.s, p = me.pose, dir = Math.sign(mite.x - me.x) || 1;
    const ground = () => groundOf(mite);
    const start = () => ({ x: me.x + dir * 6 * s, y: me.y });
    const end = () => ({ x: mite.x, y: ground() });
    const foe = mite.foe, size = foe ? { w: Math.max(9, foe.shape.bw + 2), h: 5 } : { w: 9, h: 5 };
    setShape(me, 'side', 'side', dir);
    await wait(180, g);
    let vine = null;
    try {
      // Her rose touches the ground...
      p.grip = 'rose';
      p.eyes = dir > 0 ? 'right' : 'left';
      const a0 = carryAngle(me);
      await animate(260, g, t => holdAt(me, lerp(0, 0.9, easeOut(t)), lerp(a0, Math.PI * 0.8, easeOut(t))));
      pulse(me, 'sideSquash');
      fx.burst(start().x, start().y, s, DIRT, 5, 5, 20, 300);
      // ...and a vine springs up there and creeps over to it.
      vine = vineProp(me, start, end, size);
      const dist = Math.abs(end().x - start().x) / s;
      await animate(Math.max(450, Math.min(1000, dist * 14)), g, t => { vine.len = t; if (Math.random() < 0.15) petals(me, start().x, start().y - s, 1, 1, [GREEN[2], GREEN[0]]); });
      await animate(200, g, t => holdAt(me, lerp(0.9, 0, t), lerp(Math.PI * 0.8, a0, t)));
      Object.assign(p, { grip: null, wrist: 0, armR: 'side' });
      // It coils round it...
      await animate(520, g, t => { vine.coil = easeInOut(t); });
      // ...a rose blooms on top...
      await animate(380, g, t => { vine.bloom = t; });
      petals(me, mite.x, ground() - size.h * s - 2 * s, 3, 1.5);
      await wait(200, g);
      // ...and it pulls tight, thorns pricking.
      await animate(140, g, t => { vine.tight = t; });
      mite.hit = 1;
      fx.burst(mite.x, ground() - 3 * s, s, [THORN, '#FFFFFF', ...mite.colors.slice(0, 1)], 10, 9, 0, 300);
      fx.star(mite.x, ground() - 6 * s, 320);
      await wait(320, g);
      mite.hit = 0;
      killMite(mite);
      // The vine withers away into falling petals.
      await animate(700, g, t => {
        vine.wither = t; vine.alpha = 1 - easeOut(Math.max(0, t - 0.3) / 0.7);
        if (Math.random() < 0.2) petals(me, lerp(start().x, end().x, rand(0, 1)), ground() - 2 * s, 1, 1, [WITHERED, pick(petalsOf(me))]);
      });
      props.delete(vine); vine = null;
    } finally {
      if (vine) props.delete(vine);
      Object.assign(p, { grip: null, wrist: 0, armR: 'side', eyes: 'center' });
    }
    setShape(me, 'normal', 'front');
    await wait(180, g);
  },
};
