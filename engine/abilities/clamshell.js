// A nap in a great shell: it plants its trident beside it, a pool of sea water wells up at its
// feet, and a giant scallop shell rises out of it and opens. It sits down in it, folds its arms and
// closes its eyes; the shell's open half stands up behind it like the back of a throne, little
// waves lap at its rim, and bubbles rise with its z's. Waking, it gets up, the shell sinks back into
// the pool, the water soaks away, and it takes its trident back.
//
// It needs a trident (or a spear) to plant (weapons.js); the pool is its outfit's sea (water.js).

import { env, wait, animate, rand, easeOut, easeInOut } from '../core.js';
import { setShape, snapShape } from '../companion.js';
import { props } from '../stage.js';
import { plantSpear, pullSpear } from './weapons.js';
import { waterOf, pool, splash, bubbles } from './water.js';

const PEARL = { rim: '#FFF6EE', light: '#FCE3D6', mid: '#F4BFA8', rib: '#DE927C', deep: '#B8695A' };
const R = 9;                      // the shell's radius, its pixels

// The shell's back: a fan of ribs standing up behind it, `up` (0..1) of the way out of the water.
// And its bowl: the low front lip it sits in. Both around (x, y), the surface under it.
function shellOf(me, x, y) {
  const s = me.s, sh = { up: 0 };
  const put = (list, c, r, color) => list.push([c, r, color]);
  const back = { kind: 'shell', owner: me, alpha: 1, draw() {
    if (sh.up <= 0) return;
    const list = [], lift = Math.round((1 - sh.up) * (R + 2));
    for (let yy = -R; yy <= 0; yy++) for (let xx = -R; xx <= R; xx++) {
      const d = Math.hypot(xx, yy * 1.05);
      if (d > R + 0.3) continue;
      const ang = Math.atan2(-yy, xx), rib = Math.round(ang / Math.PI * 12) % 2 === 0;
      const scallop = d > R - 0.8 && Math.round(ang / Math.PI * 12 * 2) % 2 === 0;
      put(list, xx, yy - 3 + lift, d > R - 0.8 ? (scallop ? PEARL.rim : PEARL.light) : d < 2.5 ? PEARL.deep : rib ? PEARL.rib : PEARL.mid);
    }
    paint(list, y);
  } };
  const bowl = { kind: 'shell', owner: me, alpha: 1, drawFront(now) {
    if (sh.up <= 0) return;
    const list = [], lift = Math.round((1 - sh.up) * 6);
    for (let xx = -R + 1; xx <= R - 1; xx++) {
      const h = Math.round(3 - Math.abs(xx) / R * 2.2);
      for (let r = 0; r < h; r++) put(list, xx, -r + lift, r === h - 1 ? PEARL.rim : xx % 3 === 0 ? PEARL.rib : PEARL.mid);
    }
    for (let xx = -R; xx <= R; xx++) if (Math.sin(xx * 0.8 + now / 220) > 0.3) put(list, xx, 1 + lift, '#FFFFFF');   // little waves lapping at it
    paint(list, y);
  } };
  const paint = (list, y0) => {
    const ctx = env.ctx;
    ctx.save(); ctx.beginPath(); ctx.rect(-1e5, -1e5, 2e5, y0 + 2 * s + 1e5); ctx.clip();       // (out of the water)
    for (const [c, r, color] of list) { ctx.fillStyle = color; ctx.fillRect(Math.round(x + (c - 0.5) * s), Math.round(y0 + r * s), s, s); }
    ctx.restore();
  };
  props.add(back); props.add(bowl);
  sh.remove = () => { props.delete(back); props.delete(bowl); };
  return sh;
}

export default {
  label: 'Naps in a great shell',
  sleep: {
    // Its z's rise from beside its crown.
    zeds: me => ({ x: me.x + 4 * me.s, y: me.y - (me.shape.bh + me.shape.leg - 1) * me.s }),
    sleeping(me, now) {
      if (Math.random() < 0.012) bubbles(me, me.x + rand(-2, 4) * me.s, me.y - (me.shape.bh - 2) * me.s, waterOf(me), 1, 10);
    },
    async fallAsleep(g) {
      const me = g.me, p = me.pose, s = me.s, water = waterOf(me);
      me.rot = 0;                                           // (from leaning on a wall: upright)
      setShape(me, 'normal', 'front');
      await wait(200, g);
      const stuck = await plantSpear(g, 11);
      // A pool wells up at its feet, and the shell rises out of it and opens.
      const y = me.y, water0 = pool(me, me.x, y, water, { r: 0 });
      await animate(400, g, t => { water0.r = (R + 3) * easeOut(t); });
      const shell = shellOf(me, me.x, y);
      splash(me, me.x, y, water, 1);
      await animate(700, g, t => { shell.up = easeOut(t); });
      me.napGear = { stuck, water0, shell };
      // It sits down in it, arms folded, and closes its eyes.
      Object.assign(p, { armR: 'crossed', armL: 'none', sit: false, legs: 'none' });
      me.target = { ...me.shapes.normal, leg: 0, view: 'front', face: me.face };
      await wait(240, g);
      snapShape(me);
      await wait(300, g);
    },
    async wakeUp(g) {
      const me = g.me, p = me.pose, s = me.s;
      // Up onto its feet; the shell sinks back into the pool and the water soaks away.
      Object.assign(p, { legs: 'stand', armR: 'side', armL: 'side' });
      setShape(me, 'normal', 'front');
      await wait(260, g);
      const { stuck, water0, shell } = me.napGear || {};
      try {
        if (shell) await animate(500, g, t => { shell.up = 1 - easeInOut(t); });
        if (water0) { bubbles(me, me.x, me.y, waterOf(me), 3); await animate(400, g, t => { water0.r = (R + 3) * (1 - t); }); }
      } finally {
        shell?.remove();
        if (water0) props.delete(water0);
      }
      await pullSpear(g, stuck);
      me.napGear = null;
    },
  },
};
