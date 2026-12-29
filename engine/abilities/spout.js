// Spouting, like a whale coming up for air (Moby Dock): it takes a deep breath, and a fountain of
// water shoots up from its blowhole (its design's "blowhole": [col, row] in its drawing, the top of
// its head), spraying out at the top and raining down around it in drops. In the spray a little
// rainbow shows for a moment while it looks up at it. Then the fountain sinks back.
// blow() is for its other moves too (it wakes up with a snort of water).

import { clockNow } from '../clock.js';
import { may, env, wait, animate, tick, rand, hash, clamp, easeOut, easeInOut } from '../core.js';
import { pointOf } from '../companion.js';
import { props } from '../stage.js';
import * as fx from '../particles.js';

const WATER = ['#FFFFFF', '#D9F3FD', '#9EDCF5', '#62C4EC'];
const BANDS = ['#FF5A5A', '#FFB13D', '#FFE66B', '#6BE07A', '#5AB4FF', '#9A7BFF'];
const R = 8;                     // the rainbow's outer edge, its pixels from its middle
const AHEAD = 3;                 // how far ahead of the blowhole the rainbow's middle is, its pixels

// The rainbow's cells around (0, 0): an arc standing on its middle.
const BOW = [];
for (let y = -R; y < 0; y++) for (let x = -R; x < R; x++) {
  const band = Math.floor(R - Math.hypot(x + 0.5, y + 0.5));
  if (band >= 0 && band < BANDS.length) BOW.push([x, y, BANDS[band]]);
}

// Where the water comes out: the top of its blowhole on screen.
function holeOf(me) {
  const at = me.design.body.blowhole || [Math.floor(me.design.body.art[0].length / 2), 0];
  const p = pointOf(me, at);
  return { x: p.x, y: p.y - me.s / 2 };
}

// The fountain as a prop behind it: a column `h` of its pixels high, flowing, wider at the top,
// and the rainbow in the spray a little ahead of it, `bow` of the way in (0..1).
function fountain(me, soft = false) {
  const f = { kind: 'spout', owner: me, h: 0, bow: 0 };
  f.draw = now => {
    const ctx = env.ctx, s = me.s, hole = holeOf(me), x0 = Math.round(hole.x - s), y0 = Math.round(hole.y);
    if (soft) {
      const x = hole.x - me.face * s / 4;
      for (let r = 0; r < Math.round(f.h); r++) for (const c of [0, 1]) { ctx.fillStyle = WATER[c ? 3 : 2]; ctx.fillRect(Math.round(x + (c - 1) * s), Math.round(hole.y - (r + 1) * s), s, s); }
      // What it threw up comes down on both sides of it, onto its back.
      for (const [j, delay, high] of [[-3, 0.1, 5], [2.2, 0.16, 5.5], [-1.8, 0.26, 6], [3.2, 0.3, 4.6]]) {
        const t = clamp((f.fall - delay) / 0.62, 0, 1);
        if (t <= 0 || t >= 1) continue;
        ctx.save();
        ctx.globalAlpha *= Math.min(1, 4 * t, 4 * (1 - t));
        ctx.fillStyle = WATER[3];
        ctx.fillRect(Math.round(x + (j * t - 0.5) * s), Math.round(hole.y - high * Math.sin(Math.PI * t) * s), s, s);
        ctx.restore();
      }
      return;
    }
    if (f.bow > 0) {
      ctx.globalAlpha = 0.55 * f.bow;
      const bx = Math.round(hole.x + me.face * AHEAD * s);
      for (const [c, r, color] of BOW) { ctx.fillStyle = color; ctx.fillRect(bx + c * s, y0 + r * s - 2 * s, s, s); }
      ctx.globalAlpha = 1;
    }
    const h = Math.round(f.h), flow = Math.floor(now / 45);
    for (let k = 0; k < h; k++) {
      const wide = k >= h - 2 && h > 3 ? 1 : 0;              // the spray opening out at the top
      for (let j = -wide; j < 2 + wide; j++) {
        const foam = j < 0 || j > 1 || k === h - 1, v = hash(j + 5, k - flow, 3);   // white foam at the edges of the top
        ctx.fillStyle = foam ? WATER[Math.floor(v * 2)] : WATER[1 + Math.floor(v * 3)];
        ctx.fillRect(x0 + j * s, y0 - (k + 1) * s, s, s);
      }
    }
  };
  return f;
}

// Drops flying out of the top of the fountain and raining down.
function spray(me, f, n) {
  const s = me.s, hole = holeOf(me), top = hole.y - f.h * s;
  for (let i = 0; i < n; i++) {
    const side = Math.random() < 0.5 ? -1 : 1;
    fx.emit({ kind: 'square', x: hole.x + side * rand(0, 1.5) * s, y: top, vx: side * rand(3, 11) * s, vy: -rand(2, 9) * s, g: 70 * s,
      life: rand(500, 850), size: rand(0.45, 0.75), color: WATER[Math.floor(rand(0, WATER.length))], fade: 0.9 });
  }
}

// A breath, then the fountain: up to `height` of its pixels, for `ms`, the rainbow showing if asked.
export async function blow(g, { height = 11, ms = 1500, rainbow = true } = {}) {
  const me = g.me, s = me.s, p = me.pose, f = fountain(me);
  p.eyes = 'closed';
  await animate(380, g, t => { me.jump = -Math.sin(t * Math.PI / 2) * 0.8 * s; });   // it sinks a little, breathing in
  props.add(f);
  try {
    // Up it shoots, and it bobs up with it.
    await animate(260, g, t => { f.h = height * easeOut(t); me.jump = -0.8 * s * (1 - t) + 0.6 * s * t; spray(me, f, 1); });
    p.eyes = rainbow ? 'up' : 'closed';
    const t0 = clockNow();
    while (clockNow() - t0 < ms) {
      await tick(g);
      const t = (clockNow() - t0) / ms;
      f.h = height + Math.round(Math.sin(t * 19) * 0.7);           // it surges a little
      if (rainbow) f.bow = Math.min(1, Math.max(0, (t - 0.15) * 3));
      spray(me, f, Math.random() < 0.7 ? 2 : 1);
      if (rainbow && Math.random() < 0.04) {                         // a glint in the rainbow
        const a = rand(0.3, Math.PI - 0.3), r = R - rand(0, BANDS.length), hole = holeOf(me);
        fx.star(hole.x + me.face * AHEAD * s + Math.cos(a) * r * s, hole.y - 2 * s - Math.sin(a) * r * s, 420);
      }
    }
    // The fountain sinks back; the rainbow fades a little after.
    const h0 = f.h;
    await animate(420, g, t => { f.h = h0 * (1 - easeInOut(t)); me.jump = 0.6 * s * (1 - t); if (t < 0.6) spray(me, f, 1); });
    me.jump = 0;
    if (f.bow > 0) { p.eyes = 'closed'; await animate(600, g, t => { f.bow = 1 - t; }); }
  } finally {
    props.delete(f);
    me.jump = 0;
  }
}

// Two soft breaths lift a little water and let it fall back onto the whale.
async function quiet(g) {
  const me = g.me, p = me.pose, { eyes } = p, { steady } = me;
  if (!me.anchor) return;
  const f = fountain(me, true);
  f.fall = 0;
  try {
    me.steady = true;
    p.eyes = 'closed';
    await wait(950, g);
    props.add(f);
    for (let n = 0; n < 2; n++) {
      await animate(2850, g, t => {
        f.h = 4.4 * Math.sin(Math.PI * Math.min(1, 1.5 * t)) ** 2;
        f.fall = t;
      });
      await wait(850, g);
    }
  } finally {
    props.delete(f);
    me.steady = steady;
    p.eyes = eyes;
  }
}

export default {
  label: 'Sprays water',
  size: 'small',
  async idle(g) {
    if (!may(g, 'medium')) return quiet(g);
    const me = g.me;
    if (!me.anchor) return;
    await blow(g);
    me.pose.eyes = 'center';
    await wait(400, g);
  },
};
