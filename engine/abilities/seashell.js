// Sailing the sea foam on her shell, as she came ashore when she was born of the foam (Botticelli's
// Birth of Venus). Sea foam bubbles up at her feet and a great scallop shell rises out of it under
// her, its fan spreading up behind her; she stands on it with a hand on her heart, a breeze gets up
// behind her, and the shell glides off through the air on a cushion of foam, gently rising and
// falling as on a swell, roses tumbling in the wind around her and foam dripping from under it.
// Over the spot it settles, she steps off, and the shell sinks back into the foam, which fizzes
// away.
//
// The shell is pearl; the roses in the wind are her own (hearts.js).

import { env, clamp, lerp, rand, pick, hash, wait, animate, easeOut, easeInOut } from '../core.js';
import { setShape, spotPoint, spotScale } from '../companion.js';
import { props } from '../stage.js';
import { blit } from '../pixels.js';
import { hopTo } from '../travel.js';
import * as fx from '../particles.js';
import { petalsOf } from './hearts.js';

const PEARL = ['#FFF2E2', '#F8D3B4', '#E2A47E', '#B9744E', '#F2C14E'];   // light, main, rib, deep, gold
export const FOAM = ['#FFFFFF', '#EEFAF8', '#CDEFEA', '#A4DED7'];
const R = 15;                // the fan's radius, her pixels
const RIBS = 11, SPREAD = 1.3;   // its ribs, and how far either way from straight up it spreads (radians)
const SPEED = 46;            // how fast it sails, her pixels per second

// The shell's pixels around its hinge (0, 0), at its bottom: its fan of ribs spreading up to a
// scalloped rim, and the two little ears at the hinge. Worked out once.
const SHELL = (() => {
  const px = [];
  for (let y = -R - 2; y <= 0; y++) for (let x = -R - 2; x <= R + 2; x++) {
    const a = Math.atan2(x + 0.5, -(y - 0.5)), d = Math.hypot(x + 0.5, y - 0.5);
    if (Math.abs(a) > SPREAD) continue;
    const f = ((a + SPREAD) / (2 * SPREAD)) * RIBS, i = Math.floor(f), along = f - i;
    const rim = R + 0.9 * Math.sin(Math.PI * along);                  // each rib ends in a scallop
    if (d > rim || d < 1.2) continue;
    const edge = along < 0.18 || along > 0.92;                         // the groove between two ribs
    px.push([x, y, d > rim - 1 ? (edge ? PEARL[3] : PEARL[2]) : edge ? PEARL[2] : d < 3 ? PEARL[1] : i % 2 ? PEARL[1] : PEARL[0]]);
  }
  for (const [x, y] of [[-3, 0], [-2, 0], [-2, -1], [1, 0], [2, 0], [1, -1], [-1, 0], [0, 0]]) px.push([x, y, x === -1 || x === 0 ? PEARL[4] : PEARL[3]]);
  return px;
})();

// The shell as a prop, drawn behind the companions: its hinge at (x, y), risen `rise` 0..1 out of
// the foam (cut off below the foam's top until it's all out), and its cushion of foam under it,
// bubbling, `foam` 0..1 of its size.
function shellProp(me, x, y) {
  const o = { kind: 'seashell', owner: me, x, y, rise: 0, foam: 0, alpha: 1 };
  o.draw = now => {
    const s = me.s, X = Math.round(o.x - s / 2), Y = Math.round(o.y - s);
    const hidden = Math.round((1 - o.rise) * (R + 2));                 // rows still under the foam
    blit(o.rise >= 1 ? SHELL : SHELL.filter(([, r]) => r < -hidden).map(([c, r, t]) => [c, r + hidden, t]), X, Y, s, now, null);
  };
  // The foam, in front of the shell's foot and her feet.
  o.drawFront = now => {
    if (o.foam <= 0) return;
    const ctx = env.ctx, s = me.s, n = Math.round(19 * o.foam), tick = Math.floor(now / 140);
    for (let k = -n; k <= n; k++) {
      const h = hash(k, 5, tick), up = Math.round((1 - (Math.abs(k) / (n + 1)) ** 2) * 3 * o.foam + h * 0.8);
      for (let r = 0; r <= up; r++) {
        if (hash(k, r, tick + 3) < 0.15) continue;
        ctx.fillStyle = FOAM[r === up ? (h < 0.5 ? 0 : 1) : 2 + (h < 0.4 ? 1 : 0)];
        ctx.fillRect(Math.round(o.x + (k * 0.8 - 0.5) * s), Math.round(o.y + (1 - r) * s), s, s);
      }
    }
  };
  props.add(o);
  return o;
}

// Foam fizzing up around (x, y), and drips falling from it.
function fizz(me, x, y, n = 6) {
  const s = me.s;
  for (let k = 0; k < n; k++) fx.emit({ kind: 'square', x: x + rand(-10, 10) * s, y: y + rand(-1, 1) * s, vx: rand(-3, 3) * s, vy: -rand(2, 8) * s, g: 20 * s,
    life: rand(300, 600), size: rand(0.4, 0.8), color: pick(FOAM), shrink: true, fade: 0.95 });
}

// The breeze behind her: a puff of wind (little white streaks) and rose petals tumbling past.
function breeze(me, x, y, dir, roses) {
  const s = me.s;
  if (Math.random() < 0.25) fx.emit({ kind: 'square', x: x - dir * rand(10, 16) * s, y: y - rand(4, 18) * s, vx: dir * rand(20, 30) * s, vy: 0, life: rand(200, 320), size: 0.5, color: '#FFFFFF', fade: 0.7 });
  if (Math.random() < 0.12) fx.emit({ kind: 'square', x: x - dir * rand(8, 14) * s, y: y - rand(6, 22) * s, vx: dir * rand(10, 18) * s, vy: rand(-2, 3) * s, g: 3 * s,
    life: rand(800, 1200), size: rand(0.5, 0.8), color: pick(roses), wobble: true, fade: 0.95 });
}

export default {
  label: 'Sails the sea foam on her shell',
  async travel(spot, g) {
    const me = g.me, p = me.pose;
    let end = spotPoint(me, spot);
    if (!end) return;
    const s = me.s, dir = Math.sign(end.x - me.x) || (me.x > env.W / 2 ? -1 : 1), roses = petalsOf(me);
    const quick = !!g.duel, k = quick ? 0.5 : 1;          // in a fight, in a hurry
    setShape(me, 'normal', 'front');
    let shell = shellProp(me, me.x, me.y);
    try {
      // Foam bubbles up at her feet, and the shell rises out of it under her.
      p.eyes = 'down';
      await animate(500 * k, g, t => { shell.foam = easeOut(t); if (Math.random() < 0.3) fizz(me, me.x, me.y); });
      await animate(600 * k, g, t => { shell.rise = easeOut(t); me.y = shell.y - 2 * s * easeOut(t); if (Math.random() < 0.3) fizz(me, me.x, me.y); });
      // She stands on it, a hand on her heart, and a breeze gets up behind her.
      Object.assign(p, { armL: 'crossed', eyes: dir > 0 ? 'right' : 'left' });
      for (let i = 0; i < 10 * k; i++) { breeze(me, me.x, me.y, dir, roses); await wait(30, g); }
      // Off it glides on its foam, rising and falling as on a swell.
      const lift = 2 * s;
      const goal = () => { end = spotPoint(me, spot) || end; return end; };
      const from = { x: shell.x, y: shell.y }, b0 = goal();
      const peak = Math.min(from.y, b0.y) - clamp(Math.abs(b0.x - from.x) * 0.25 + 12 * s, 18 * s, 50 * s);
      const len = Math.hypot(b0.x - from.x, b0.y - from.y) + 2 * Math.abs(peak - Math.min(from.y, b0.y));
      const ms = clamp(len / s / SPEED, 1.8, 4) * 1000 * (quick ? 0.6 : 1);
      await animate(ms, g, t => {
        const b = goal(), e = easeInOut(t);
        const x = lerp(from.x, b.x, e), y = lerp(from.y, b.y, e) + (peak - Math.min(from.y, b.y)) * Math.sin(Math.PI * e) - Math.sin(t * Math.PI * 4) * 1.5 * s * Math.sin(Math.PI * t);
        Object.assign(shell, { x, y });
        me.x = x; me.y = y - lift;
        me.rot = Math.sin(t * Math.PI * 4) * 0.04 * Math.sin(Math.PI * t);
        breeze(me, me.x, me.y, dir, roses);
        if (Math.random() < 0.15) fx.emit({ kind: 'square', x: x + rand(-8, 8) * s, y: y + s, vx: rand(-2, 2) * s, vy: rand(0, 4) * s, g: 30 * s, life: rand(400, 700), size: rand(0.4, 0.7), color: pick(FOAM), fade: 1 });
      });
      me.rot = 0;
      // Over the spot it settles; she steps off, and it sinks back into the foam.
      p.armL = 'side';
      fizz(me, shell.x, shell.y, 8);
      await hopTo(() => spotPoint(me, spot) || end, g, spotScale(me, spot));
      p.eyes = 'center';
      // (In a fight she's straight back to it while it sinks.)
      const gone = shell;
      shell = null;
      const sink = (async () => {
        await animate(500, g, t => { gone.rise = 1 - easeInOut(t); if (Math.random() < 0.3) fizz(me, gone.x, gone.y); });
        await animate(400, g, t => { gone.foam = 1 - t; });
        fizz(me, gone.x, gone.y, 6);
      })().finally(() => props.delete(gone));
      if (quick) sink.catch(() => {});
      else { await sink; await wait(150, g); }
    } finally {
      if (shell) props.delete(shell);
      Object.assign(p, { armL: 'side' });
      me.rot = 0;
    }
  },
};
