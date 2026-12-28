// Apollo sleeps when the sun sets: he lays his lyre down beside him and sits, and behind him a big
// evening sun sinks slowly below the edge he sits on, warm and red-gold, leaving a soft sunset glow
// along it. Dusk falls on him as it goes (his colors dim toward evening blue), and now and then the
// first star of the evening twinkles above. Waking, the sun rises again behind him, the dusk lifts,
// he stretches up into the morning light and takes up his lyre.
//
// The sun is his outfit's (apollosun.js). If the nap is cut short, the runtime clears his props, and
// the dusk goes with the sun.

import { napTint, endDrawing } from './temporary.js';
import { env, wait, animate, rand, easeInOut, easeOut } from '../core.js';
import { setShape, snapShape } from '../companion.js';
import { props } from '../stage.js';
import { changesBy } from '../changes.js';
import { EMPTY, itemProp, onSurface } from './weapons.js';
import { glint } from './moonlight.js';
import { sunProp, dusk } from './apollosun.js';

const naps = new WeakMap();
const DIM = 0.3;              // how far dusk dims him
const SUN = { r: 6, high: -11, low: 7 };   // the evening sun: its size, and its middle from his feet, up and set

// The sunset glow along the edge he sits on: a wide, flat band of warm light, `k` (0..1) bright.
function afterglowProp(me, color) {
  const prop = { kind: 'sunsetGlow', owner: me, alpha: 1, k: 0, draw() {
    if (prop.k <= 0) return;
    const ctx = env.ctx, s = me.s, R = 24 * s, x = me.x, y = me.y;
    const glow = ctx.createRadialGradient(x, y, 0, x, y, R);
    glow.addColorStop(0, color); glow.addColorStop(1, color + '00');
    ctx.save();
    ctx.globalAlpha *= 0.4 * prop.k;
    ctx.fillStyle = glow;
    ctx.translate(x, y); ctx.scale(1, 0.35); ctx.translate(-x, -y);
    ctx.fillRect(x - R, y - R, 2 * R, R);           // only the half above the edge
    ctx.restore();
  } };
  props.add(prop);
  return prop;
}

// Dusk on him, as long as the evening sun is there: `nap.k` (0..1) of the way.
function duskWhile(me, nap) {
  const tint = c => {
    if (!props.has(nap.sun)) { if (me.tint === tint) endDrawing(me); return c; }
    const f = dusk(nap.k * DIM);
    return f ? f(c) : c;
  };
  napTint(me, tint);
}

const warm = col => (/^#[0-9A-Fa-f]{6}$/.test(col) ? col : '#F08A3A');


export default {
  label: 'Sunset nap',
  sleep: {
    cutShort: endDrawing,
    zeds: me => ({ x: me.x + 4 * me.s, y: me.y - 11 * me.s }),
    async fallAsleep(g) {
      const me = g.me, p = me.pose, s = me.s;
      me.rot = 0;
      setShape(me, 'normal', 'front');
      await wait(160, g);
      const nap = { k: 0, sun: null, glow: null, lyre: null };
      try {
        // His lyre down beside him, and he sits.
        p.grip = EMPTY;
        nap.lyre = itemProp(me, 'lyre', { x: onSurface(me, me.x + 7 * s), y: me.y - 4 * s, angle: 0.2 });
        const draw = nap.lyre.draw;
        nap.lyre.draw = now => { nap.lyre.x = onSurface(me, me.x + 7 * me.s); nap.lyre.y = me.y - 4 * me.s; nap.lyre.s = me.s; draw(now); };
        await wait(220, g);
        Object.assign(p, { armL: 'crossed', armR: 'crossed', legs: 'none', sit: false });
        me.target = { ...me.shapes.normal, leg: 1, view: 'front', face: me.face };
        await wait(240, g); snapShape(me);
        // Behind him the evening sun sinks below the edge, leaving its glow; dusk falls on him.
        nap.sun = sunProp(me, { x: me.x, y: me.y + SUN.high * s, r: SUN.r, rays: 0.5, glow: 1.4, horizon: me.y });
        const sun = nap.day = nap.sun.sun;
        nap.sun.sun = [sun[1], sun[2], sun[3], sun[4], sun[4]];          // redder, low in the sky
        nap.glow = afterglowProp(me, warm(sun[4]));
        duskWhile(me, nap);
        p.eyes = 'up';
        await animate(1900, g, t => {
          const k = easeInOut(t);
          nap.sun.y = me.y + (SUN.high + (SUN.low - SUN.high) * k) * s; nap.sun.horizon = me.y; nap.sun.x = me.x;
          nap.sun.rays = 0.5 * (1 - k);
          nap.glow.k = Math.min(1, t * 1.6);
          nap.k = k;
          if (t > 0.55) p.eyes = 'closed';
        });
        naps.set(me, nap);
        changesBy(nap.glow, now => now > (nap.star || 0));
      } catch (e) {
        for (const prop of [nap.sun, nap.glow, nap.lyre]) if (prop) props.delete(prop);
        endDrawing(me); p.grip = null;
        throw e;
      }
    },
    // While he sleeps: the sun stays set and the glow stays with him (his window may move), breathing
    // a little; now and then the first star of the evening.
    sleeping(me, now) {
      const nap = naps.get(me);
      if (!nap) return;
      const s = me.s;
      nap.sun.x = me.x; nap.sun.y = me.y + SUN.low * s; nap.sun.horizon = me.y;
      nap.glow.k = 0.75 + 0.15 * Math.sin(now / 1400);
      if (now > (nap.star || 0)) {
        nap.star = now + rand(2600, 4200);
        if (nap.starred) glint(me, me.x + rand(-14, 14) * s, me.y - rand(18, 27) * s, { arm: 1, life: 900, color: '#FFF6D8' });
        nap.starred = true;
      }
    },
    async wakeUp(g) {
      const me = g.me, p = me.pose, s = me.s, nap = naps.get(me);
      try {
        if (nap) {
          // The sun rises again behind him, and the dusk lifts.
          await animate(1300, g, t => {
            const k = easeOut(t);
            nap.sun.x = me.x; nap.sun.horizon = me.y;
            nap.sun.y = me.y + (SUN.low + (SUN.high - SUN.low) * k) * s;
            nap.sun.rays = k;
            nap.k = 1 - k;
            nap.glow.k = 0.8 * (1 - t);
            if (t > 0.45) nap.sun.sun = nap.day;                       // morning: his own bright sun again
            if (t > 0.4) p.eyes = 'wide';
          });
          endDrawing(me);
        }
        Object.assign(p, { legs: 'stand', armL: 'up', armR: 'up', eyes: 'closed' });
        setShape(me, 'normal', 'front');
        await wait(420, g);
        if (nap) await animate(320, g, t => { nap.sun.alpha = 1 - t; });
        p.grip = null;
      } finally {
        if (nap) for (const prop of [nap.sun, nap.glow, nap.lyre]) props.delete(prop);
        naps.delete(me);
        endDrawing(me);
        Object.assign(p, { grip: null, armL: 'side', armR: 'side' });
      }
    },
  },
};
