// Quantum tunneling, a quantum bit's way to somewhere far (Qubit): its shimmer quickens, it gathers
// itself in a little squash, and it fades away here pixel by pixel, each one blinking out with a
// glint, while a ripple of its two colors runs in a straight line to the spot, through anything in
// between (a window is no wall to it). Over there it flickers in pixel by pixel, and when the last
// one is in it's whole again and wobbles into shape. Up, down or across.

import { clockNow } from '../clock.js';
import { env, tick, wait, clamp, lerp, hash, rand } from '../core.js';
import { spotPoint, spotScale, setShape } from '../companion.js';
import { buildCompanion } from '../rig.js';
import { evilLook } from '../skins.js';
import { colorOf } from '../pixels.js';
import { props } from '../stage.js';
import * as fx from '../particles.js';
import { squish, turn, wobble } from './bounce.js';
import { stateColor } from './superposition.js';

const OUT = 560;                 // ms it takes to fade away here
const IN = 620;                  // ms it takes to flicker in over there
const SPEED = 260;               // how fast the ripple runs, its pixels per second
const GLINT = 0.07;              // a pixel blinks white this much of the way before it goes (or stays)

// Its pixels as it looks now (front on), for drawing it bit by bit.
function pixelsOf(me, now) {
  const look = me.evil ? evilLook(me.design, me.look) : me.look;
  const rig = buildCompanion(look.design || me.design, { ...me.pose, outfit: me.outfit, eyeColors: look.eyes, extra: look.extra,
    view: 'front', face: me.face, ...me.shapes.normal }, now);
  return { px: rig.px, look };
}

// Draws those of its pixels at (x, y) that shown(c, r) lets through: true (as they are) or 'glint' (white).
function drawSome(ctx, { px, look }, x, y, s, now, shown) {
  const X = Math.round(x), Y = Math.round(y);
  for (const [c, r, tag, ink] of px) {
    const how = shown(c, r);
    if (!how) continue;
    ctx.fillStyle = how === 'glint' ? '#FFFFFF' : colorOf(tag, c, r, now, look, ink);
    ctx.fillRect(X + c * s, Y + r * s, s, s);
  }
}

export default {
  label: 'Quantum tunnel',
  size: 'big',
  async travel(spot, g) {
    const me = g.me, p = me.pose;
    let end = spotPoint(me, spot);
    if (!end) return;
    const s0 = me.s, s1 = spotScale(me, spot), x0 = me.x, y0 = me.y, H = me.shapes.normal.bh;
    let ripple = null;
    try {
      // It looks over there, its shimmer quickens, and it gathers itself.
      turn(me, 0);
      setShape(me, 'normal', 'front');
      p.eyes = Math.abs(end.x - x0) > Math.abs(end.y - y0) ? (end.x < x0 ? 'left' : 'right') : end.y < y0 ? 'up' : 'down';
      p.pace = 3;
      for (let k = 1; k <= 2; k++) { squish(me, k); await wait(90, g); }
      squish(me, 0);
      // Away here and in over there, bit by bit, a ripple running between.
      const dist = Math.hypot(end.x - x0, end.y - y0), fly = clamp(dist / (SPEED * s0) * 1000, 380, 1100);
      const t0 = clockNow(), tWave = t0 + OUT * 0.35, tIn = tWave + fly - 160, done = tIn + IN;
      const colors = [stateColor(me, 0), '#FFFFFF', stateColor(me, 1)];
      ripple = { kind: 'tunnel', owner: me, draw(now) {
        const ctx = env.ctx, out = clamp((now - t0) / OUT, 0, 1), into = clamp((now - tIn) / IN, 0, 1), body = pixelsOf(me, now);
        // Here: each pixel goes at its own moment, with a glint just before.
        if (out < 1) {
          drawSome(ctx, body, x0, y0, s0, now, (c, r) => {
            const h = hash(c + 11, r + 11, 3);
            return h >= out + GLINT ? true : h >= out ? 'glint' : false;
          });
        }
        // There: each pixel flickers in at its own moment, and stays.
        if (into > 0) {
          const flick = Math.floor(now / 55);
          drawSome(ctx, body, end.x, end.y, s1, now, (c, r) => {
            const h = hash(c + 5, r + 5, 4);
            if (h < into - GLINT) return true;
            return h < into && (flick + Math.floor(h * 7)) % 2 ? 'glint' : false;
          });
        }
        // Between: a little wave packet of its colors, running straight there.
        const u = (now - tWave) / fly;
        if (u <= 0 || u >= 1.08) return;
        const ax = x0, ay = y0 - (H / 2) * s0, bx = end.x, by = end.y - (H / 2) * s1, len = Math.max(1, Math.hypot(bx - ax, by - ay));
        const nx = -(by - ay) / len, ny = (bx - ax) / len, step = (2 * s0) / len;
        for (let v = Math.max(0, u - 0.16); v <= Math.min(1, u + 0.04); v += step) {
          const k = Math.exp(-(((v - u) / 0.07) ** 2)), wave = Math.sin((v * len) / (2.2 * s0) - now / 45) * 3 * s0 * k;
          if (k < 0.08) continue;
          ctx.globalAlpha = Math.min(1, k * 1.3);
          ctx.fillStyle = colors[Math.floor(v * len / (2 * s0)) % 3];
          const q = Math.max(1, Math.round(s0 * 0.6));
          ctx.fillRect(Math.round(lerp(ax, bx, v) + nx * wave - q / 2), Math.round(lerp(ay, by, v) + ny * wave - q / 2), q, q);
        }
        ctx.globalAlpha = 1;
      } };
      props.add(ripple);
      me.alpha = 0;
      let moved = false;
      for (;;) {
        await tick(g);
        const now = clockNow();
        end = spotPoint(me, spot) || end;
        if (!moved && now >= tIn) { moved = true; Object.assign(me, { x: end.x, y: end.y, s: s1 }); }   // (it's over there now)
        if (now < t0 + OUT && Math.random() < 0.35) {
          fx.emit({ kind: 'square', x: x0 + rand(-6, 6) * s0, y: y0 - rand(1, 12) * s0, vx: rand(-2, 2) * s0, vy: -rand(2, 6) * s0,
            life: 300, size: 0.45, color: colors[Math.floor(Math.random() * 3)], shrink: true, fade: 0.9 });
        }
        if (now >= done) break;
      }
      // Whole again over there.
      Object.assign(me, { x: end.x, y: end.y, s: s1, alpha: 1 });
      props.delete(ripple); ripple = null;
      fx.star(me.x + 6 * me.s, me.y - 14 * me.s, 420);
      p.pace = 1;
      squish(me, 2);
      await wait(70, g);
      await wobble(g, 2);
      p.eyes = 'center';
      await wait(100, g);
    } finally {
      if (ripple) props.delete(ripple);
      me.alpha = 1; p.pace = 1;
    }
  },
};
