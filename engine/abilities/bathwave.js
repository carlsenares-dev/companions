// A wave of bath water, a rubber duck's way with a pest: it turns to it and squeaks, the
// water wells up under it into a wave, and it rides the wave as it rolls at the pest and
// crashes down on it in a burst of foam. The pest is washed away, tumbling. The water runs off,
// a few bubbles rising, and the duck, back on its feet, shakes itself dry. Any drawing can ride it: the
// wave is as long and high as it takes to carry it, and only one with a beak squeaks.

import { env, wait, animate, clamp, lerp, rand, pick, hash, easeOut, easeInOut } from '../core.js';
import { setShape, pulse } from '../companion.js';
import { baseOf } from '../travel.js';
import { props } from '../stage.js';
import * as fx from '../particles.js';
import { squeeze } from './squeak.js';
import { restingX } from './anybody.js';
import { bubble } from './swim.js';

const WATER = { foam: '#F2FBFF', light: '#8AD8F7', mid: '#4EBBEA', deep: '#2D93D2' };
const SPRAY = ['#FFFFFF', '#CDEFFF', '#8AD8F7'];
const LENGTH = 20;               // the wave's length behind its front, its pixels: at least, and longer than who rides it
const HIGH = 8;                  // its height at the crest, its pixels, at least

// How high the wave is u of the way back from its front (0 at the front, 1 at its tail), as a share
// of its crest: a steep front, the crest just behind it, a long back.
const profile = u => (u < 0.18 ? 0.55 + 0.45 * Math.sin((u / 0.18) * Math.PI / 2) : Math.cos(((u - 0.18) / 0.82) * Math.PI / 2) ** 1.5);

// The wave as a prop: w = { x (its front on screen), y (the surface), dir (the way it rolls), h (its
// crest's height in its pixels), len }, drawn behind the companions, in front of the pest.
function waveOf(me, x, y, dir, len) {
  const w = { kind: 'wave', owner: me, x, y, dir, h: 0, len };
  w.draw = now => {
    const ctx = env.ctx, s = me.s, flow = Math.floor(now / 90);
    for (let j = 0; j < w.len; j++) {
      const top = Math.round(w.h * profile(j / w.len));
      for (let k = 0; k < top; k++) {
        const bubbly = hash(j, k + flow, 4) < 0.05;
        ctx.fillStyle = k === top - 1 || bubbly ? WATER.foam : k === top - 2 ? WATER.light : k < 2 ? WATER.deep : WATER.mid;
        ctx.fillRect(Math.round(w.x - dir * j * s - (dir > 0 ? s : 0)), Math.round(w.y - (k + 1) * s), s, s);
      }
    }
    // The crest curling over in front, in foam.
    const crest = Math.round(w.h);
    if (crest >= 4) for (const [dj, dk] of [[1, crest - 1], [2, crest - 2], [1, crest - 2]]) {
      ctx.fillStyle = WATER.foam;
      ctx.fillRect(Math.round(w.x + dir * (dj - 1) * s - (dir > 0 ? 0 : s)), Math.round(w.y - (dk + 1) * s), s, s);
    }
  };
  props.add(w);
  return w;
}

// The wave's height (in its pixels) at x on screen.
function heightAt(w, x, s) {
  const j = (w.x - x) * w.dir / s;
  return j < 0 || j > w.len ? 0 : w.h * profile(j / w.len);
}

// Spray off the crest.
function spray(w, s, n, power = 1) {
  for (let i = 0; i < n; i++) {
    fx.emit({ kind: 'square', x: w.x + w.dir * rand(0, 2) * s, y: w.y - w.h * s, vx: w.dir * rand(2, 10) * s * power, vy: -rand(6, 14) * s * power, g: 60 * s,
      life: rand(350, 600), size: rand(0.45, 0.8), color: pick(SPRAY), fade: 0.9 });
  }
}

export default {
  label: 'Bath wave',
  async attack(g, mite) {
    const me = g.me, s = me.s, p = me.pose, dir = Math.sign(mite.x - me.x) || 1;
    const base = me.anchor ? baseOf(me.anchor) : null, q = base?.geom();
    setShape(me, 'side', 'side', dir);
    await wait(220, g);
    const squeaks = Object.hasOwn(me.design.body, 'beak');
    const press = async loud => { if (squeaks) return squeeze(g, loud); pulse(me, me.view === 'side' ? 'sideSquash' : 'squash'); await wait(110, g); };
    await press(1.4);                                     // a cross squeak
    const { bw, bh } = me.shapes.side, length = Math.max(LENGTH, bw + 6), high = Math.max(HIGH, Math.round(bh * 0.4));
    const back = Math.max(6, Math.round(bw * 0.42)) * s, w = waveOf(me, me.x + dir * back, (q || me).y, dir, length);
    me.moving = true;
    try {
      // The water wells up under it, and it floats up on it.
      const x0 = me.x;
      await animate(600, g, t => { w.h = high * easeOut(t); me.jump = heightAt(w, me.x, s) * s; if (Math.random() < 0.3) spray(w, s, 1, 0.5); });
      // The wave rolls at the pest, the duck riding just behind the crest.
      const from = w.x, to = mite.x + dir * 3 * s, ms = clamp(Math.abs(to - from) / (60 * s), 0.4, 1.2) * 1000;
      await animate(ms, g, t => {
        w.x = lerp(from, to, t * t);                     // gathering speed
        me.x = w.x - dir * back; me.jump = heightAt(w, me.x, s) * s;
        if (Math.random() < 0.6) spray(w, s, 1);
      });
      // Crash: foam everywhere, and the pest is washed away, tumbling.
      spray(w, s, 18, 1.4);
      fx.burst(mite.x, mite.y - 2 * s, s, SPRAY, 14, 12, 40, 500);
      const washed = (async () => {
        const mx = mite.x, my = mite.y;
        if (mite.foe) mite.hit = 1;                       // (in a duel the crash is the blow)
        mite.ledge = null;
        await animate(700, g, t => {
          mite.x = mx + dir * 22 * s * easeOut(t); mite.y = my - 3 * s * Math.sin(t * Math.PI);
          mite.face = Math.floor(t * 10) % 2 ? 1 : -1;
          if (!mite.foe) mite.alpha = 1 - t * t;          // in a duel (fights.js) it's washed back, not away
        });
        if (mite.foe) mite.down();
        else { mite.alive = false; props.delete(mite); }
      })();
      washed.catch(() => {});                                     // awaited below; cut short, it just stops
      // The water runs off: lower and longer, until it's gone, a few bubbles left rising. It sets it down with
      // all of it on the surface.
      const x1 = w.x, x2 = me.x, rest = restingX(me, base, x2);
      await animate(700, g, t => {
        w.h = high * (1 - easeInOut(t)); w.len = length * (1 + t); w.x = x1 + dir * 4 * s * t;
        me.x = lerp(x2, rest, easeInOut(t)); me.jump = heightAt(w, me.x, s) * s;
        if (Math.random() < 0.15) bubble(me.x + rand(-8, 8) * s, w.y - rand(0, 2) * s, s);
      });
      await washed;
    } finally {
      props.delete(w);
      me.jump = 0; me.moving = false;
      const at = base?.geom();
      if (at && me.anchor) me.anchor = { ...me.anchor, dx: clamp(me.x, at.x1, at.x2) - at.x1 };   // it stays where the wave left it
    }
    // Back down, and it shakes itself dry.
    await press(0.6);
    setShape(me, 'normal', 'front');
    p.eyes = 'closed';
    me.rotAround = 'feet';
    await animate(520, g, t => {
      me.rot = 0.12 * Math.sin(t * Math.PI * 8) * (1 - t);
      if (Math.random() < 0.4) fx.emit({ kind: 'square', x: me.x + rand(-6, 6) * s, y: me.y - rand(3, 11) * s, vx: rand(-10, 10) * s, vy: -rand(2, 7) * s,
        g: 60 * s, life: 380, size: 0.5, color: pick(SPRAY), fade: 0.9 });
    });
    me.rot = 0;
    p.eyes = 'center';
  },
};
