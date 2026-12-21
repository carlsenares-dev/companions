// Wrapping a pest in linen like a mummy (Anubis, god of embalming): he flicks his hand and a strip
// of linen flies out to it and winds round and round it from the feet up, until a little mummy
// stands there with two eyes peeking out. It wobbles, hops, topples over and crumbles to dust. From
// afar, so in a duel he keeps his distance; there the linen winds round the other up to its chin and
// holds it still a moment while it wriggles, and then bursts off as the blow lands.
//
// wrapProp() is a mummy's wrapping over anything, for his other moves too.

import { env, wait, animate, lerp, rand, pick, clamp, easeOut, easeInOut } from '../core.js';
import { setShape, pulse, handPoint } from '../companion.js';
import { standHere, killMite } from '../acts.js';
import { props } from '../stage.js';
import * as fx from '../particles.js';
import { groundOf } from './weapons.js';

export const LINEN = ['#F6F0DF', '#E6DCC4', '#D2C6A8', '#B5A786'];
const DUST = ['#E8D3A0', '#D2B47A', '#B89660', ...LINEN.slice(1, 3)];
const PEST = { w: 6, h: 7 };               // the mummy a pest makes, in its pixels
const HOLD = 650;                          // how long the other stays wrapped up in a duel

// The wrapping as pixels [col, row, color], its bottom middle at (0, 0): w by h, wound up to `level`
// (0..1) from the bottom, its top corners rounded, with diagonal seams; eyes peek out of a pest's.
function wrapPx(w, h, level, eyes) {
  const px = [], top = h - Math.ceil(level * h), x0 = -Math.floor(w / 2);
  for (let r = top; r < h; r++) {
    for (let c = 0; c < w; c++) {
      if (r === 0 && (c === 0 || c === w - 1)) continue;
      const seam = r % 2 ? (c + r) % 4 === 2 : (c + r) % 4 === 0;
      px.push([x0 + c, r - h, seam ? LINEN[r % 2 ? 3 : 2] : LINEN[r % 2]]);
    }
  }
  if (eyes && top <= 2) for (const c of [Math.floor(w / 2) - 1, Math.floor(w / 2) + 1]) px.push([x0 + c, 2 - h, '#2A1C0E']);
  return px;
}

// A mummy's wrapping as a prop in front of everyone: `at()` gives its bottom middle and pixel size
// { x, y, k } every frame; w by h of those pixels, wound up to o.level, tipped over by o.rot (about
// the bottom corner it falls toward), jiggling while o.shake; o.strip is a linen strip still being
// wound on from a point { x, y } (its hand), or null.
export function wrapProp(owner, at, w, h, { eyes = false } = {}) {
  const o = { kind: 'linen', owner, at, w, h, eyes, level: 0, rot: 0, shake: 0, strip: null, alpha: 1 };
  o.drawFront = now => {
    const { x, y, k } = o.at(), ctx = env.ctx, a = ctx.globalAlpha;
    ctx.globalAlpha = a * o.alpha;
    // The strip from the hand to where it's winding on, rippling as it goes.
    if (o.strip && o.level < 1) {
      const from = o.strip, side = Math.sin(now / 60) > 0 ? 1 : -1;
      const to = { x: x + side * (w / 2) * k, y: y - Math.max(1, Math.ceil(o.level * h)) * k + k / 2 };
      const n = Math.max(2, Math.round(Math.hypot(to.x - from.x, to.y - from.y) / k));
      for (let i = 0; i <= n; i++) {
        const t = i / n, ripple = Math.sin(t * 9 - now / 50) * k * 0.6 * Math.sin(Math.PI * t);
        ctx.fillStyle = LINEN[i % 3 ? 0 : 2];
        ctx.fillRect(Math.round(lerp(from.x, to.x, t) - k / 2), Math.round(lerp(from.y, to.y, t) + ripple - k / 2), k, k);
      }
    }
    const jig = o.shake ? Math.round(Math.sin(now / 35) * o.shake) * k : 0;
    ctx.save();
    ctx.translate(Math.round(x + jig + Math.sign(o.rot) * (w / 2) * k), Math.round(y));
    ctx.rotate(o.rot);
    ctx.translate(-Math.sign(o.rot) * (w / 2) * k, 0);
    for (const [c, r, col] of wrapPx(w, h, o.level, o.eyes)) { ctx.fillStyle = col; ctx.fillRect(c * k, r * k, k, k); }
    ctx.restore();
    ctx.globalAlpha = a;
  };
  props.add(o);
  return o;
}

// Linen scraps and dust flying off a wrapping as it bursts or crumbles.
function scraps(x, y, k, n = 12, colors = LINEN) {
  fx.burst(x, y, k, colors, n, 9, 14, 520);
}

export default {
  label: 'Wraps it up like a mummy',
  range: 'far',
  async attack(g, mite) {
    const me = g.me, p = me.pose, s = me.s, dir = Math.sign(mite.x - me.x) || 1, arm = dir > 0 ? 'R' : 'L', key = 'arm' + arm;
    const foe = mite.foe;
    standHere(me);
    setShape(me, 'normal', 'front');
    p.eyes = dir > 0 ? 'right' : 'left';
    // A pest's mummy is its own size; the other's covers it up to the chin.
    const w = foe ? Math.max(5, foe.shape.bw) : PEST.w;
    const h = foe ? Math.max(5, Math.round((foe.shape.bh + foe.shape.leg) * 0.6)) : PEST.h;
    // (In a duel, on the other itself while it's held; where it was aimed while it's not there.)
    const at = () => (foe && mite.mode !== 'off' ? { x: foe.x, y: foe.y, k: foe.s } : { x: mite.x, y: foe ? mite.y : groundOf(mite), k: foe ? foe.s : mite.s });
    let wrap = null;
    try {
      // A flick of the hand...
      p[key] = 'up';
      await wait(240, g);
      p[key] = 'hold';
      pulse(me, 'squash');
      wrap = wrapProp(me, at, w, h, { eyes: !foe });
      // ...the strip flies out to it...
      const hand = () => handPoint(me, arm);
      const far = clamp(Math.abs(mite.x - me.x) / s, 6, 40);
      wrap.strip = { ...hand() };
      wrap.level = 0.01;
      await animate(clamp(far * 9, 160, 360), g, t => {
        const q = hand(), k = easeOut(t), there = at();
        wrap.strip = { x: lerp(there.x, q.x, k), y: lerp(there.y - 2 * there.k, q.y, k) };
      });
      // ...and winds round and round it, from the feet up.
      if (foe) {
        mite.hit = 1;
        if (mite.mode === 'on') { mite.still = true; mite.x = mite.x; }
      }
      await animate(foe ? 520 : 760, g, t => {
        wrap.strip = hand();
        wrap.level = Math.max(0.01, easeInOut(t));
        if (Math.random() < 0.25) { const q = at(); fx.emit({ kind: 'square', x: q.x + rand(-w / 2, w / 2) * q.k, y: q.y - wrap.level * h * q.k, vx: rand(-4, 4) * q.k, vy: rand(-5, -1) * q.k, life: 320, size: 0.5, color: pick(LINEN), shrink: true }); }
      });
      wrap.level = 1;
      wrap.strip = null;
      p[key] = 'side';
      if (foe) {
        // Wrapped up to its chin, held still, wriggling...
        if (mite.mode === 'off') { wrap.alpha = 0.6; await wait(120, g); }
        else { wrap.shake = 1; await wait(HOLD, g); wrap.shake = 0; }
        mite.hit = 0;
        // ...until the linen bursts off as the blow lands.
        const q = at();
        props.delete(wrap); wrap = null;
        scraps(q.x, q.y - (h / 2) * q.k, q.k, 16);
        killMite(mite);
      } else {
        // A little mummy stands there. It wobbles, hops, topples over...
        mite.alive = false; props.delete(mite);
        p.eyes = 'center';
        wrap.shake = 1;
        await wait(380, g);
        wrap.shake = 0;
        const q0 = at(), base = { x: q0.x, y: q0.y, k: q0.k };
        wrap.at = () => base;
        for (let k = 0; k < 2; k++) await animate(200, g, t => { base.y = q0.y - Math.sin(Math.PI * t) * 2 * q0.k; });
        const fall = dir > 0 ? 1 : -1;
        await animate(260, g, t => { wrap.rot = fall * (Math.PI / 2) * t * t; });
        pulse(me, 'squash');
        await wait(220, g);
        // ...and crumbles to dust.
        props.delete(wrap); wrap = null;
        scraps(base.x + fall * (h / 2) * base.k, base.y - 2 * base.k, base.k, 14, DUST);
        fx.puff(base.x + fall * (h / 2) * base.k, base.y - 2 * base.k, base.k, DUST[0]);
        // He bows his head, the job done.
        p.eyes = 'closed';
        await wait(420, g);
      }
    } finally {
      if (wrap) props.delete(wrap);
      Object.assign(p, { [key]: 'side', eyes: 'center' });
    }
    await wait(150, g);
  },
};
