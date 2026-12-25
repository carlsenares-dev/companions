// On an ice floe (Tux), its way to somewhere far, up, down or across. A bit of sea wells up under it with a fine wide
// floe on it, and it stands there like a captain, one wing pointing the way. Crack, there goes a piece. It looks down for a
// moment, and then straight ahead again. Crack. In the end the floe is an ice cube with Tux on it, on one foot, and it
// still looks straight ahead. It steps off as if that had been the plan all along, and the cube goes plop.

import { env, wait, animate, clamp, lerp, easeInOut, easeOut, isCurrent, rand } from '../core.js';
import { clockNow } from '../clock.js';
import { setShape, spotPoint, spotScale } from '../companion.js';
import { props } from '../stage.js';
import * as fx from '../particles.js';
import { drawTurned } from './weapons.js';
import { onSpot, placeOn, settingOff } from './footing.js';

const TALL = 5;                  // how thick the floe is, its pixels
const SNOW = '#FFFFFF', ICE = ['#E9F6FD', '#C6E4F5', '#9CCDEB', '#7DB9DF'], LINE = '#4E93C4';
const SEA = ['#C9ECFB', '#6FBDE8', '#4C9FD6'];
const WHOLE = [-14, 13];         // from its left end to its right one, counted from the middle of Tux's feet
// What breaks off, when (0..1 of the way), and what is left: from the back and from the front in turn.
const CRACKS = [[0.24, [-7, 13]], [0.42, [-7, 7]], [0.58, [-3, 7]], [0.74, [-3, 2]]];

// The ice from column l to column r: snow on top, bluer and narrower toward the bottom. broken: that end is a clean break.
function icePx(l, r, broken = {}) {
  const px = [], small = r - l < 7;
  for (let k = 0; k < TALL; k++) {
    const inset = small || k < 2 ? 0 : k - 1, a = l + (broken.l ? 0 : inset), b = r - (broken.r ? 0 : inset);
    for (let c = a; c <= b; c++) px.push([c, k, k === 0 ? SNOW : k === 1 && (c * 7 + 3) % 5 < 2 ? SNOW : ICE[Math.min(3, k - 1)]]);
  }
  // A cube: lit from one side, with a shine on it.
  if (small) for (const q of px) if (q[1]) q[2] = q[0] === l + 1 && q[1] < 4 ? SNOW : q[0] >= r ? ICE[3] : ICE[q[1] < 3 ? 1 : 2];
  return px;
}
// A crack through it at column c, a zigzag from the top down as far as `t`.
const crackPx = (c, t) => Array.from({ length: Math.ceil(TALL * t) }, (_, k) => [c + (k % 2), k, LINE]);

// The floe and the bit of sea it's on, as a prop: at() its middle on top, on screen, and how it's turned.
function floeProp(me) {
  const prop = { kind: 'icefloe', owner: me, x: me.x, y: me.y, s: me.s, turn: 0, ends: WHOLE, broken: {}, crack: null, sea: 0, alpha: 1, show: 1, pieces: [], draw(now) {
    const { s, ends: [l, r] } = prop, ctx = env.ctx;
    for (const q of prop.pieces) {
      const t = (now - q.t0) / 900;
      if (t >= 1) continue;
      ctx.save(); ctx.globalAlpha *= 1 - t * t;
      drawTurned(q.px, q.x + q.vx * t, q.y + (-7 * t + 40 * t * t) * s, s, q.a0 + q.spin * t, null, now);
      ctx.restore();
    }
    if (prop.show > 0) {
      ctx.save();
      // (While it comes up, only what's over the ground is there.)
      if (prop.ground != null) { ctx.beginPath(); ctx.rect(0, 0, env.W, prop.ground); ctx.clip(); }
      const px = [...icePx(l, r, prop.broken), ...(prop.crack ? crackPx(prop.crack.c, prop.crack.t) : [])];
      drawTurned(px, prop.x + s / 2, prop.y + s / 2, s, prop.turn, null, now);
      ctx.restore();
    }
  }, drawFront(now) {
    // The swell, in front of the lower half of the ice: it runs along under it, and is lower toward its ends.
    if (prop.sea <= 0) return;
    // (Under the cube it's lower and less wide, so there's something to see of the cube.)
    const { s, ends: [l, r] } = prop, cube = r - l < 7, ctx = env.ctx, a = l - (cube ? 5 : 7), b = r + (cube ? 5 : 7), mid = (a + b) / 2, half = (b - a) / 2;
    ctx.save(); ctx.globalAlpha *= 0.85 * prop.sea;
    if (prop.ground != null) { ctx.beginPath(); ctx.rect(0, 0, env.W, prop.ground); ctx.clip(); }
    for (let c = a; c <= b; c++) {
      const edge = 1 - ((c - mid) / half) ** 2, wave = Math.sin(c * 0.55 - now / 260), up = Math.round(wave * 0.8 + 0.4), deep = Math.max(1, Math.round(3.2 * edge));
      for (let k = 0; k < deep; k++) { ctx.fillStyle = SEA[Math.min(2, k)]; ctx.fillRect(Math.round(prop.x + c * s), Math.round(prop.y + ((cube ? 4 : 3) - up + k) * s), s, s); }
    }
    ctx.restore();
  } };
  props.add(prop);
  return prop;
}
const chips = (x, y, s, n) => { for (let i = 0; i < n; i++) fx.emit({ kind: 'square', x: x + rand(-1, 1) * s, y: y + rand(0, 3) * s, vx: rand(-10, 10) * s, vy: -rand(4, 14) * s, g: 60 * s, life: rand(320, 520), size: rand(0.4, 0.8), color: i % 2 ? SNOW : ICE[1], fade: 1 }); };
const splash = (x, y, s, n) => { for (let i = 0; i < n; i++) fx.emit({ kind: 'square', x: x + rand(-2, 2) * s, y, vx: rand(-9, 9) * s, vy: -rand(8, 20) * s, g: 80 * s, life: rand(320, 520), size: rand(0.5, 0.9), color: SEA[i % 3], fade: 1 }); };

export default {
  label: 'Drifts over on an ice floe',
  async travel(spot, g, start) {
    const me = g.me, p = me.pose, s0 = me.s;
    let end = spotPoint(me, spot);
    if (!end) return;
    const x0 = me.x, y0 = me.y, shore = placeOn(start, x0, y0), dir = Math.sign(end.x - x0) || 1, s1 = spotScale(me, spot), floe = floeProp(me);
    try {
      // The sea comes up under its feet, with a floe on it.
      setShape(me, 'normal', 'front');
      p.eyes = 'down';
      Object.assign(floe, { ground: y0, y: y0 });
      await settingOff(g, start, shore, g => animate(520, g, t => {
        const q = shore();
        floe.ground = q.y; floe.x = me.x;
        me.y = floe.y = q.y - TALL * s0 * easeOut(t); floe.sea = t; me.rot = floe.turn = 0.06 * Math.sin(t * Math.PI * 2) * (1 - t);
      }));
      floe.ground = null;
      setShape(me, 'side', 'side', dir);
      p.eyes = 'center';
      p.armR = 1.75;
      await wait(260, g);
      // Away over the swell.
      const from = { x: me.x, y: me.y }, far = Math.hypot(end.x - x0, end.y - y0) / s0, ms = clamp(far * 22, 3300, 4700);
      // It gets off beside its place, a step before it.
      const goal = () => { end = spotPoint(me, spot) || end; return { x: end.x - dir * 7 * s1, y: end.y - TALL * s1 }; };
      let next = 0, look = 0, wobble = 0;
      await animate(ms, g, t => {
        me.s = Math.round(lerp(s0, s1, clamp((t - 0.4) / 0.3, 0, 1)));
        const q = goal(), k = easeInOut(t), now = clockNow(), s = floe.s = me.s;
        me.x = lerp(from.x, q.x, k);
        me.y = lerp(from.y, q.y, k) - (clamp(far * 0.12, 5, 20) * Math.sin(Math.PI * k) + 1.4 * Math.sin(now / 420) * Math.sin(Math.PI * t)) * s;
        const [at, left] = CRACKS[next] || [2];
        // First a line, then it's off.
        if (t > at - 0.05) {
          const side = left[0] !== floe.ends[0] ? 'l' : 'r', c = side === 'l' ? left[0] : left[1];
          floe.crack = { c, t: clamp((t - at + 0.05) / 0.05, 0, 1) };
          if (t >= at) {
            const off = side === 'l' ? [floe.ends[0], left[0] - 1] : [left[1] + 1, floe.ends[1]], w = off[1] - off[0] + 1, mid = off[0] + (w >> 1);
            floe.pieces.push({ px: icePx(off[0] - mid, off[1] - mid, side === 'l' ? { r: 1, l: floe.broken.l } : { l: 1, r: floe.broken.r }), x: me.x + mid * s, y: me.y, vx: (side === 'l' ? -9 : 9) * s, a0: floe.turn, spin: side === 'l' ? -1.3 : 1.3, t0: now });
            chips(me.x + c * s, me.y, s, 8);
            splash(me.x + mid * s, me.y + 3 * s, s, 7);
            floe.ends = left; floe.broken = { ...floe.broken, [side]: 1 }; floe.crack = null;
            next++; look = now + 330; wobble = now;
          }
        }
        // A look at what's left, and then straight ahead again, as if nothing had happened.
        p.eyes = now < look ? 'down' : 'center';
        const small = next / CRACKS.length, since = (now - wobble) / 700;
        const sway = 0.045 * Math.sin(now / 520), jolt = wobble && since < 1 ? 0.13 * Math.sin(since * Math.PI * 4) * (1 - since) : 0;
        floe.x = me.x; floe.y = me.y;
        me.rot = floe.turn = (sway * (1 + small) + jolt) * Math.min(1, t * 6, (1 - t) * 6 + 0.2);
        // On the cube there's only room for one foot. Its other wing helps a little, where nobody sees.
        if (next === CRACKS.length) { p.legs = 'kick'; p.stride = now / 500; }
      });
      let q = goal();
      floe.ground = q.y + TALL * s1;
      // There. It steps off, as planned.
      Object.assign(p, { legs: 'stand', eyes: 'closed', armR: 'side' });
      await wait(260, g);
      const a = { x: me.x, y: me.y };
      splash(a.x, a.y + 3 * s1, s1, 5);
      await animate(320, g, t => {
        q = goal();
        me.x = lerp(a.x, end.x, t); me.y = lerp(a.y, end.y, t * t) - 2.5 * s1 * 4 * t * (1 - t); me.rot = 0;
        floe.y = q.y + 1.2 * s1 * Math.sin(t * 9); floe.turn = 0.25 * Math.sin(t * 9);
      });
      Object.assign(me, { x: end.x, y: end.y, s: s1, rot: 0 });
      p.eyes = 'center';
      // Plop.
      const top = floe.y, there = onSpot(g, spot);
      await animate(300, there, t => { floe.y = top + (TALL + 2) * s1 * t * t; floe.turn = 0.25 + 0.5 * t; floe.sea = 1 - t; });
      floe.show = 0;
      splash(floe.x, q.y + TALL * s1, s1, 9);
      setShape(me, 'normal', 'front');
      p.eyes = 'closed';
      await wait(380, there);
    } finally {
      props.delete(floe);
      if (isCurrent(g)) { me.rot = 0; Object.assign(p, { eyes: 'center', armR: 'side', legs: 'stand', stride: 0 }); setShape(me, 'normal', 'front'); }
    }
  },
};
