// Her hounds: she puts her fingers to her lips and whistles, and points at the pest. Out of a flash
// of moonlight behind her bound two of her hunting hounds, sleek white sighthounds with red collars.
// They race past her to the pest: the first leaps on it and shakes it, the second skids to a stop
// beside it, barking. Then they trot back to her side, and fade into motes of moonlight.
//
// The hounds are drawn here (houndProp): their colors are letters O, o (coat), R (collar) and N
// (eye, nose, claws) of her look, so her outfits have hounds of their own.

import { wait, animate, lerp, clamp, rand, easeOut } from '../core.js';
import { setShape, pointOf } from '../companion.js';
import { props } from '../stage.js';
import { blit } from '../pixels.js';
import * as fx from '../particles.js';
import { killMite } from '../acts.js';
import { drawTurned, groundOf, onSurfaceOf } from './weapons.js';
import { letterColor } from './fire.js';
import { moonOf, flare, motes } from './moonlight.js';

// A hound facing right, its legs left out (drawn turned).
const ART = [
  '............oo...',
  '...........OOOO..',
  '...........ONOOO.',
  '..oOOOOOOOROOOOON',
  '.o.OOOOOOOR......',
  'o..OOoooOOOO.....',
  '........OOO......',
];
const W = 17, TALL = 11;                       // its drawing's width, and how tall it stands (legs and all)
// Its legs: [col, row] where each turns (hind far, hind near, fore far, fore near), and how long it is.
const LEGS = [[3.5, 6.5, 5], [5.5, 6.5, 5], [8.5, 7.5, 4], [10.5, 7.5, 4]];
const PLAIN = { O: '#EFE8DC', o: '#B9AE9E', R: '#C2503E', N: '#3A2A22' };
const colorsOf = me => Object.fromEntries(Object.entries(PLAIN).map(([k, c]) => [k, letterColor(me, k) || c]));

function legAngle(gait, phase, i) {
  const fore = i >= 2, far = i % 2 === 0;
  if (gait === 'run') return -(0.8 * Math.sin(phase + (fore ? 0 : Math.PI) + (far ? 0.4 : 0)) + (fore ? 0.15 : -0.1));
  if (gait === 'trot') return 0.4 * Math.sin(phase + [0, Math.PI, Math.PI, 0][i]);
  if (gait === 'leap') return fore ? -0.85 : 0.75;
  return 0;
}

// A hound as a prop: x, y (the ground under its middle), dir, gait ('stand', 'trot', 'run',
// 'leap'), jump (how far up), alpha; its legs move on as it's drawn.
export function houndProp(me, { x, y, dir = 1, gait = 'stand', shade = 1 } = {}) {
  const base = colorsOf(me), colors = shade === 1 ? base : Object.fromEntries(Object.entries(base).map(([k, c]) => [k, darker(c, shade)]));
  const h = { kind: 'hound', owner: me, x, y, dir, gait, jump: 0, alpha: 0, phase: rand(0, 6), last: null, s: me.s, bob: 0 };
  h.draw = now => {
    const s = h.s, dt = h.last === null ? 0 : Math.min(0.05, (now - h.last) / 1000);
    h.last = now;
    h.phase += dt * (h.gait === 'run' ? 18 : h.gait === 'trot' ? 10 : 0);
    const lift = h.gait === 'run' && Math.sin(h.phase * 2) > 0 ? s : 0, y0 = h.y - h.jump - lift + h.bob;
    const at = (c, r) => ({ x: h.x + (c - W / 2) * s * h.dir, y: y0 + (r - TALL) * s });
    LEGS.forEach(([c, r, n], i) => {
      const leg = Array.from({ length: n }, (_, k) => [0, k, k === n - 1 ? colors.N : i % 2 === 0 ? colors.o : colors.O]);
      const hip = at(c, r);
      drawTurned(leg, hip.x, hip.y, s, h.dir * legAngle(h.gait, h.phase, i), null, now);
    });
    const left = at(h.dir > 0 ? 0 : W, 0);
    blit(ART.flatMap((row, r) => [...row].flatMap((ch, c) => (ch === '.' ? [] : [[h.dir > 0 ? c : W - 1 - c, r, colors[ch]]]))), left.x, left.y, s, now, null);
  };
  props.add(h);
  return h;
}
const darker = (hex, k) => '#' + [1, 3, 5].map(i => Math.round(parseInt(hex.slice(i, i + 2), 16) * k).toString(16).padStart(2, '0')).join('');

// A hound running from where it is to x over ms (on the ground at y), its legs galloping.
const run = (g, h, x, y, ms, gait = 'run') => {
  const x0 = h.x, y0 = h.y;
  h.gait = gait; h.dir = Math.sign(x - x0) || h.dir;
  return animate(ms, g, t => { h.x = lerp(x0, x, t); h.y = lerp(y0, y, t); });
};

export default {
  label: 'Lets loose her hounds',
  range: 'far',
  async attack(g, mite) {
    const me = g.me, s = me.s, p = me.pose, dir = Math.sign(mite.x - me.x) || 1, light = moonOf(me);
    const pack = [];
    try {
      setShape(me, 'side', 'side', dir);
      await wait(200, g);
      // Fingers to her lips: a whistle.
      p.armR = 2.5;
      await wait(220, g);
      const mouth = me.design.body.side?.mouths?.[0];          // (her lips in profile, "mouths" in her side view)
      for (let k = 0; k < 3; k++) {
        const lips = mouth ? pointOf(me, mouth) : { x: me.x + dir * 5 * s, y: me.y - 10 * s };
        fx.emit({ kind: 'square', x: lips.x, y: lips.y, vx: dir * rand(10, 16) * s, vy: -rand(3, 8) * s, life: 420, size: 0.5, color: '#FFFFFF', fade: 0.9 });
        await wait(90, g);
      }
      // She points, and out of a flash of moonlight behind her come her hounds.
      p.armR = Math.PI / 2;
      const ground = me.y, back = me.x - dir * 12 * s;
      flare(me, back, ground - 6 * s, light, { n: 16, speed: 14, arm: 3 });
      pack.push(houndProp(me, { x: back, y: ground, dir, gait: 'run', shade: 0.82 }), houndProp(me, { x: back - dir * 3 * s, y: ground, dir, gait: 'run' }));
      await animate(220, g, t => { for (const h of pack) h.alpha = t; });
      // They race to it: the first leaps on it, the second skids to a stop beside it.
      const at = { x: mite.x, y: groundOf(mite) }, [far, near] = pack;
      const ms = clamp(Math.abs(at.x - back) / (95 * s), 0.4, 1.1) * 1000;
      const stop = onSurfaceOf(mite, at.x - dir * 21 * s, 4 * s);
      const racing = run(g, far, stop, at.y, ms * 1.1);
      racing.catch(() => {});
      await run(g, near, at.x - dir * 14 * s, at.y, ms * 0.85);
      // The leap.
      near.gait = 'leap';
      const x0 = near.x, x1 = mite.x - dir * 2 * s;
      await animate(260, g, t => { near.x = lerp(x0, x1, t); near.jump = Math.sin(Math.PI * t) * 7 * s; });
      near.jump = 0; near.gait = 'stand';
      mite.hit = 1;
      fx.burst(mite.x, mite.y - 2 * s, s, ['#FFFFFF', ...mite.colors.slice(0, 2)], 10, 10, 20, 340);
      // It shakes it.
      await animate(520, g, t => { near.bob = Math.round(Math.sin(t * Math.PI * 8)) * 0.5 * s; mite.hit = t < 0.5 ? 1 : 0; });
      near.bob = 0;
      await racing;
      far.gait = 'stand';
      for (let k = 0; k < 2; k++) fx.emit({ kind: 'square', x: far.x + dir * 8 * s, y: far.y - 12 * s, vx: dir * 8 * s, vy: -6 * s, life: 300, size: 0.5, color: '#FFFFFF', fade: 0.8 });
      killMite(mite);
      await wait(260, g);
      // Back to her side, and away into moonlight.
      p.armR = 'side';
      p.eyes = dir > 0 ? 'right' : 'left';
      const home = [me.x + dir * 10 * s, me.x + dir * 16 * s];
      await Promise.all(pack.map((h, i) => { const r = run(g, h, home[i], me.y, clamp(Math.abs(home[i] - h.x) / (60 * s), 0.3, 1) * 1000, 'trot'); r.catch(() => {}); return r; }));
      for (const h of pack) { h.gait = 'stand'; h.dir = -dir; }
      await wait(380, g);
      for (const h of pack) motes(me, h.x, h.y - 6 * s, light, { n: 10, spread: 6 });
      await animate(420, g, t => { for (const h of pack) h.alpha = 1 - easeOut(t); });
    } finally {
      for (const h of pack) props.delete(h);
      Object.assign(p, { armR: 'side', eyes: 'center' });
    }
    if (mite.alive) killMite(mite);
    setShape(me, 'normal', 'front');
    await wait(160, g);
  },
};
