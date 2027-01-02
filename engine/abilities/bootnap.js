// He owns no bed. He owns boots. He hops out of them, one of them grows as large as he needs it, and in he drops, up to his chin. The
// hat slides over his eyes and goes up and down with his breath, and his tail hangs out over the edge and swings.

import { wait, animate, easeInOut, easeOut } from '../core.js';
import { setShape, snapShape, pulse } from '../companion.js';
import { standHere } from '../acts.js';
import { props } from '../stage.js';
import { blit, fitArt, sprite, square } from '../pixels.js';
import { inkAt } from '../ink.js';
import * as fx from '../particles.js';
import { designOf, drawTurned } from './weapons.js';
import { bootsProp, shod, unshod, DUST, SHINE } from './pussparts.js';

const LOOK = 'nap';
const CUFF = 10;                 // the row of that look where the boot begins
// His tail from (0, 0), where it comes over the edge, down.
const TAIL = sprite(['FF', 'FF', 'FF', 'FF', '.FF', '.FF', '.WW'].join('\n'), { F: '@F', W: '@W' }, -1, 0);

function inBoot(me) {
  const { art } = designOf(me).body.variants[LOOK];
  Object.assign(me.pose, { variant: LOOK, legs: 'none' });
  me.target = { bw: art[0].length, bh: art.length, leg: 0, view: 'front', face: me.face };
  snapShape(me);
}
// The boot by itself, k of its size (0 to 1): its rows and columns become more. (His paws aren't on it yet.)
function growing(me) {
  const { body } = designOf(me), rows = body.variants[LOOK].art.slice(CUFF).map(r => r.slice(1)), wide = rows[0].length, sizes = new Map();
  // (Which square of it each one is, as a letter each: so a painted one keeps its color.)
  const places = rows.map((row, r) => [...row].map((ch, c) => (ch === '.' ? '.' : String.fromCharCode(0x100 + r * wide + c))).join(''));
  const sized = (w, h) => fitArt(places, w, h).flatMap((row, y) => [...row].flatMap((place, x) => {
    if (place === '.') return [];
    const at = place.charCodeAt(0) - 0x100, r = Math.floor(at / wide), c = at % wide, paw = rows[r][c] === 'W';
    return [square(x - Math.round(w * 0.47), y - h, paw ? '@L' : '@' + rows[r][c], paw ? undefined : inkAt(body, `front.${LOOK}`, c + 1, r + CUFF))];
  }));
  const o = { kind: 'puss-boot', owner: me, k: 0, alpha: 1, drawFront(now) {
    const w = Math.round(5 + (wide - 5) * o.k), h = Math.round(4 + (rows.length - 4) * o.k);
    if (!sizes.has(w)) sizes.set(w, sized(w, h));
    blit(sizes.get(w), me.x, me.y, me.s, now, me.look);
  } };
  props.add(o);
  return o;
}
// The tail over the edge of it.
function tailOut(me) {
  const o = { kind: 'puss-tail', owner: me, rot: 0, k: 1, alpha: 1, redraw: 'drift', drawFront(now) {
    const { s } = me;
    drawTurned(TAIL.filter(([, r]) => r < 7 * o.k), me.x - 8 * s, me.y - me.jump - 8 * s, s, o.rot, me.look, now);
  } };
  props.add(o);
  return o;
}
function put(me) {
  if (me.napGear) props.delete(me.napGear);
  me.napGear = null;
  Object.assign(me.pose, { hatDrop: 0, variant: null, legs: 'stand' });
  me.jump = 0;
}

export default {
  label: 'Sleeps in a boot',
  sleep: {
    async fallAsleep(g) {
      const me = g.me, p = me.pose, { s } = me;
      let boots = null, boot = null;
      standHere(me);
      try {
        setShape(me, 'side', 'side', 1);
        await wait(300, g);
        pulse(me, 'sideSquash');
        await wait(90, g);
        // Out of them, and up.
        boots = bootsProp(me, 1);
        unshod(me, 1);
        await animate(260, g, t => { me.jump = (4 + 7 * easeOut(t)) * s; });
        props.delete(boots); boots = null;
        boot = growing(me);
        fx.burst(me.x, me.y - 2 * s, s, SHINE, 8, 10, 20, 480);
        await animate(420, g, t => { boot.k = easeInOut(t); me.jump = (11 + 5 * t) * s; p.tail = 0.4 * Math.sin(t * 9); });
        p.tail = 0;
        // In.
        const top = me.jump;
        await animate(170, g, t => { me.jump = top * (1 - 0.55 * t * t); });
      } finally {
        if (boots) props.delete(boots);
        if (boot) props.delete(boot);
      }
      me.jump = 0;
      inBoot(me);
      me.shape = { ...me.shape, bh: me.shape.bh - 2, bw: me.shape.bw + 1 };
      fx.burst(me.x, me.y, s, DUST, 6, 8, 0, 300);
      p.eyes = 'wide';
      await wait(500, g);
      // Comfortable. The tail comes out, and the hat slides down.
      p.eyes = 'closed';
      const tail = me.napGear = tailOut(me);
      await animate(420, g, t => { tail.k = t; tail.rot = 0.5 * (1 - t); });
      await wait(300, g);
      p.hatDrop = 1; await wait(260, g);
      p.hatDrop = 2;
      await wait(300, g);
    },
    sleeping(me, now) {
      me.pose.breath = false;
      me.pose.hatDrop = Math.sin(now / 950) > 0.2 ? 1 : 2;
      if (me.napGear) me.napGear.rot = 0.2 * Math.sin(now / 950);
    },
    zeds: me => ({ x: me.x + 5 * me.s, y: me.y - 17 * me.s }),
    async wakeUp(g) {
      const me = g.me, p = me.pose, { s } = me;
      p.hatDrop = 1; await wait(200, g);
      p.hatDrop = 0; p.eyes = 'wide';
      await wait(500, g);
      const tail = me.napGear;
      if (tail) await animate(240, g, t => { tail.k = 1 - t; });
      put(me);
      // Up and out of it, and it is a boot like the other one again.
      const boot = growing(me);
      try {
        unshod(me, 1);
        boot.k = 1;
        await animate(240, g, t => { me.jump = (5 + 7 * easeOut(t)) * s; });
        await animate(300, g, t => { boot.k = 1 - easeInOut(t); });
      } finally { props.delete(boot); }
      fx.burst(me.x, me.y - 2 * s, s, SHINE, 6, 8, 20, 420);
      const boots = bootsProp(me, 1), top = me.jump;
      try { await animate(170, g, t => { me.jump = top + (4 * s - top) * t * t; }); } finally { props.delete(boots); }
      me.jump = 0;
      shod(me, 1);
      me.shape = { ...me.shapes.sideSquash };
      await wait(160, g);
      setShape(me, 'normal', 'front');
      await wait(160, g);
    },
    cutShort: put,
  },
};
