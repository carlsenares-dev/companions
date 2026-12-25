// A nap under a bower of roses (Aphrodite). Two rose vines spring up out of the ground either side of
// her and climb, leaves unfurling, until they meet over her head in an arch; roses open all along
// it. She sits down under it and drops off, and one of her doves comes fluttering down, settles on
// the top of the arch, tucks its head in and sleeps too. Now and then a petal drifts down on her,
// and a little heart floats up with her z's as she dreams. Waking, the dove shakes itself and flies
// off, she gets up, and the bower's leaves drift down as it fades away.
//
// The roses are her roses' colors (hearts.js); the dove is one of hers (doves.js).

import { clockNow } from '../clock.js';
import { env, wait, animate, rand, hash, easeOut } from '../core.js';
import { setShape, snapShape } from '../companion.js';
import { props } from '../stage.js';
import { changesBy } from '../changes.js';
import { blendHex } from '../color.js';
import { petalsOf, petals, floatHeart } from './hearts.js';
import { doveProp, flyDove, skyBy } from './doves.js';

const GREEN = ['#4E9A4F', '#2F6B36', '#7CC36F'];
const HALF = 9, TALL = 19;       // the arch: how far either side of her its posts stand, and how high its top is (her pixels)
const STEPS = 30;                // pixels along each half, from the ground to the top

// A point along one half of the arch (side -1 or 1), t from the ground (0) to the top (1): up the
// post, then curving in over her head.
function along(side, t) {
  const a = (Math.PI / 2) * Math.max(0, (t - 0.45) / 0.55);            // straight up, then round
  const up = Math.min(t / 0.45, 1) * (TALL - 7);
  return { x: side * (HALF - (t > 0.45 ? HALF * (1 - Math.cos(a)) : 0)), y: -(up + (t > 0.45 ? 7 * Math.sin(a) : 0)) };
}

// The bower as a prop, drawn behind her, standing where she is: grown `grow` 0..1 up from the ground,
// its roses `bloom` 0..1 open, faded by `fade` (browning, and alpha).
function bowerProp(me) {
  const roses = petalsOf(me);
  const prop = { kind: 'bower', redraw: 'still', owner: me, alpha: 1, grow: 0, bloom: 0, fade: 0 };
  prop.draw = () => {
    const ctx = env.ctx, s = me.s;
    const dot = (p, col) => { ctx.fillStyle = prop.fade ? blendHex(col, '#9A7A50', prop.fade) : col; ctx.fillRect(Math.round(me.x + (p.x - 0.5) * s), Math.round(me.y + (p.y - 1) * s), s, s); };
    for (const side of [-1, 1]) {
      let last = null;
      for (let k = 0; k <= STEPS * prop.grow; k++) {
        const q = along(side, k / STEPS), p = { x: Math.round(q.x), y: Math.round(q.y) };
        if (last && last.x === p.x && last.y === p.y) continue;
        dot(p, GREEN[hash(k, side + 2, 3) < 0.3 ? 1 : 0]);
        if (k % 5 === 2) dot({ x: p.x - side, y: p.y }, GREEN[2]);               // a leaf, to the inside
        if (k % 5 === 4) dot({ x: p.x + side, y: p.y - 1 }, GREEN[1]);           // and one to the outside
        last = p;
      }
      // Roses along it, opening.
      if (prop.bloom > 0) for (const t of [0.22, 0.48, 0.7, 0.9]) {
        if (t > prop.grow) continue;
        const q = along(side, t), x = Math.round(q.x) + (t < 0.45 ? side : 0), y = Math.round(q.y);
        dot({ x, y }, roses[1]);
        if (prop.bloom > 0.5) { dot({ x: x + 1, y }, roses[2]); dot({ x, y: y - 1 }, roses[0]); dot({ x: x - 1, y: y - 1 }, roses[1]); }
      }
    }
  };
  props.add(prop);
  prop.top = () => ({ x: me.x, y: me.y + (along(1, 1).y - 1) * me.s });
  return prop;
}

export default {
  label: 'Naps under a bower of roses',
  sleep: {
    // Her z's rise beside her head, away from the dove.
    zeds: me => ({ x: me.x + 5 * me.s, y: me.y - (me.shape.bh + me.shape.leg - 4) * me.s }),
    async fallAsleep(g) {
      const me = g.me, p = me.pose, s = me.s;
      me.rot = 0;                                           // (from leaning on a wall: upright)
      setShape(me, 'normal', 'front');
      await wait(200, g);
      // Two vines spring up either side of her and meet over her head; roses open along them.
      const bower = bowerProp(me);
      const gear = me.napGear = { bower, dove: null, step: 0, t0: clockNow(), next: 0 };
      p.eyes = 'up';
      await animate(1400, g, t => { bower.grow = easeOut(t); if (Math.random() < 0.08) petals(me, me.x + rand(-HALF, HALF) * s, me.y - rand(4, TALL) * s, 1, 1, GREEN); });
      await animate(500, g, t => { bower.bloom = t; });
      petals(me, me.x, me.y - TALL * s, 4, HALF);
      // She sits down under it.
      Object.assign(p, { sit: false, legs: 'none', armR: 'side', eyes: 'closed' });
      me.target = { ...me.shapes.normal, leg: 0, view: 'front', face: me.face };
      await wait(240, g);
      snapShape(me);
      // One of her doves settles on the top of the arch and tucks its head in.
      const dove = doveProp(me, { ...skyBy(me, 1), dir: -1 });
      me.napGear.dove = dove;
      await flyDove(g, dove, bower.top, 1400, { lift: -10 });
      await wait(400, g);
      dove.look = 'tucked';
      changesBy(dove, now => now > gear.next);              // (when the next petal or heart comes)
      await wait(200, g);
    },
    // Now and then a petal drifts down on her, and a little heart floats up as she dreams.
    sleeping(me, now) {
      const gear = me.napGear;
      if (!gear) return;
      if (gear.dove) Object.assign(gear.dove, gear.bower.top());
      if (now > gear.next) {
        gear.next = now + rand(1800, 3200);
        const s = me.s;
        if (Math.random() < 0.5) petals(me, me.x + rand(-6, 6) * s, me.y - (TALL - 2) * s, 1, 2);
        else floatHeart(me, me.x + 5 * s, me.y - 12 * s, { size: 0, vy: -4, life: 1400 });
      }
    },
    async wakeUp(g) {
      const me = g.me, p = me.pose, s = me.s, { bower, dove } = me.napGear || {};
      try {
        if (dove) {
          // The dove shakes itself and flies off.
          dove.look = 'perch';
          await wait(300, g);
          await flyDove(g, dove, skyBy(me, -1), 1200, { lift: 4, land: false, fn: t => { dove.alpha = t > 0.7 ? (1 - t) / 0.3 : 1; } });
          props.delete(dove);
        }
        // Up she gets, and the bower fades away, its leaves drifting down.
        Object.assign(p, { legs: 'stand', eyes: 'center' });
        setShape(me, 'normal', 'front');
        if (bower) {
          await animate(900, g, t => {
            bower.fade = t; bower.alpha = 1 - easeOut(Math.max(0, t - 0.3) / 0.7);
            if (Math.random() < 0.2) petals(me, me.x + rand(-HALF, HALF) * s, me.y - rand(2, TALL) * s, 1, 1, [...GREEN, ...petalsOf(me)]);
          });
        }
      } finally {
        if (dove) props.delete(dove);
        if (bower) props.delete(bower);
        me.napGear = null;
      }
    },
  },
};
