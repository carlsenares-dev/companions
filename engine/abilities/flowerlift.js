// A great flower to catch her (Persephone): stepping off an edge (or falling), she drops, and from
// the ground below a great flower shoots up on its stem to meet her and catches her in its cup.
// Standing in it, she rides it down as the stem sinks slowly back into the ground; at the bottom
// she steps out, and the flower closes and sinks away, letting a few petals go. A short drop is
// only a flutter of petals and a soft landing.
//
// It's only a way down ("down": true), so it also catches her when she's dropped or the window
// under her goes; asked to go up, she takes the general way up she uses most, or jumps. The flower
// is her blooms' (blossoms.js): a pink cup in spring, a cold glowing one in winter.

import { clockNow } from '../clock.js';
import { env, tick, wait, animate, lerp, clamp, easeOut, easeInOut } from '../core.js';
import { spotPoint, setShape, pulse, resetPose } from '../companion.js';
import { upInstead } from '../travel.js';
import { props } from '../stage.js';
import { bloomOf, petals, drawVine, blitRaw } from './blossoms.js';

const SHORT = 16;          // a drop shorter than this (her pixels) is only a flutter of petals
const SINK = 22;           // how fast the stem lowers her, her pixels per second
const G = 200;             // how fast she falls before it catches her, her pixels per second squared
// The cup she stands in, rows from the top: its petals' tips curling out round her legs, its rim
// (where her feet are), the cup and its foot. A: its color, I: a light edge, O: inside.
const CUP = ['A.I.......I.A', 'AAI.......IAA', '.AAIOOOOOIAA.', '.AAAIOOOIAAA.', '..AAAAAAAAA..', '...AAAAAAA...', '.....AAA.....'];
const RIM = 2;             // the row of the cup her feet are on
const SEAT = 13;           // how wide one the cup is made for, its pixels: a wider one gets a bigger flower
const SET = CUP.length - RIM;   // how high her feet are with the cup on the ground

// The flower: its cup at (x, y), on a stem down to its root on the ground, in pixels of size s; `open` 0..1 (closing).
function flowerProp(me, root, s) {
  const colors = bloomOf(me);
  const f = { kind: 'bigflower', owner: me, s, alpha: 1, x: root.x, y: root.y, open: 1, drawFront(now) {
    const ctx = env.ctx, r = root;
    ctx.save();
    ctx.beginPath(); ctx.rect(-1e5, -1e5, 2e5, r.y + 1e5); ctx.clip();          // it grows up out of the ground
    const foot = f.y + (CUP.length - RIM) * s;
    if (foot < r.y) drawVine(ctx, s, { x: r.x, y: r.y }, { x: lerp(r.x, f.x, 0.3), y: lerp(r.y, foot, 0.5) }, { x: f.x, y: foot }, { w: 2, leaf: 5, colors });
    const w = Math.max(1, Math.round(6 * f.open)), px = [];
    CUP.forEach((row, k) => [...row].forEach((ch, c) => {
      const dc = c - 6;
      if (ch === '.' || Math.abs(dc) > w) return;
      px.push([dc, k - RIM, colors[ch]]);
    }));
    blitRaw(px, f.x - s / 2, f.y, s, now);
    ctx.restore();
  } };
  props.add(f);
  return f;
}

export default {
  label: 'Flower catch',
  size: 'big',
  down: true,
  async travel(spot, g, from) {
    const me = g.me, p = me.pose;
    let end = spotPoint(me, spot);
    if (!end) return;
    if (end.y < me.y + 4 * me.s) return upInstead(spot, g, from);
    resetPose(me);                                              // (dropped: she was kicking)
    setShape(me, 'normal', 'front');
    const s = me.s, u = s * Math.max(1, Math.round(me.shapes.normal.bw / SEAT));   // (u: the flower's pixels)
    if (end.y - me.y < SHORT * u) {
      Object.assign(p, { legs: 'spread', eyes: 'down' });
      const x0 = me.x, y0 = me.y;
      await animate(clamp((end.y - y0) / (40 * s), 0.25, 0.5) * 1000, g, t => { end = spotPoint(me, spot) || end; me.x = lerp(x0, end.x, t); me.y = lerp(y0, end.y, easeInOut(t)); });
      Object.assign(p, { legs: 'stand', eyes: 'center' });
      pulse(me, 'squash');
      petals(me, me.x, me.y, { n: 6, vy: -5, spread: 6 });
      await wait(200, g);
      return;
    }
    // She steps off toward the spot, and the flower shoots up from the ground there to catch her in its cup.
    const root = { x: end.x, y: end.y }, flower = flowerProp(me, root, u);
    flower.x = root.x; flower.y = root.y;
    try {
      Object.assign(p, { legs: from ? 'stand' : 'kick', armL: 'up', armR: 'up', eyes: 'down' });
      let vy = from ? -12 * s : 0, last = clockNow();
      const ms = 460, t0 = clockNow(), x0 = me.x, y0 = root.y;
      while (true) {
        await tick(g);
        const now = clockNow(), dt = Math.min(0.05, (now - last) / 1000), t = Math.min(1, (now - t0) / ms);
        last = now;
        vy += G * s * dt;
        me.y = Math.min(me.y + vy * dt, end.y - (SET + 1) * u);
        me.x = lerp(x0, root.x, easeOut(t));
        flower.x = me.x;
        flower.y = lerp(y0, me.y, easeOut(t));                    // up it comes, to meet her
        if (t >= 1 || flower.y <= me.y) break;
      }
      me.y = flower.y;
      Object.assign(p, { legs: 'stand', armL: 'side', armR: 'side', eyes: 'center' });
      pulse(me, 'squash');
      petals(me, me.x, me.y - s, { n: 8, vy: -6, spread: 8 });
      // Down it lowers her, the stem sinking back into the ground, drifting over the spot.
      const x1 = me.x, y1 = me.y;
      await animate(clamp((end.y - y1) / (SINK * s), 0.5, 2.4) * 1000, g, t => {
        end = spotPoint(me, spot) || end;
        Object.assign(root, { x: end.x, y: end.y });
        const k = easeInOut(t);
        me.x = lerp(x1, end.x, k); me.y = lerp(y1, end.y - SET * u, k);
        me.rot = Math.sin(t * Math.PI * 3) * 0.03;
        Object.assign(flower, { x: me.x, y: me.y });
      });
      me.rot = 0;
      // She steps out, and it closes and sinks away.
      await animate(260, g, t => { me.y = lerp(end.y - SET * u, end.y, t); me.jump = Math.sin(Math.PI * t) * 3 * s; });
      me.jump = 0; me.y = end.y;
      pulse(me, 'squash');
      await animate(480, g, t => { flower.open = 1 - easeOut(t); flower.y = lerp(end.y - SET * u, end.y + 2 * u, t); });
      petals(me, flower.x, end.y - 2 * s, { n: 6, vy: -3, spread: 5, fall: 8 });
    } finally {
      props.delete(flower);
      me.rot = 0; me.jump = 0;
      Object.assign(p, { legs: 'stand', armL: 'side', armR: 'side', eyes: 'center' });
    }
    setShape(me, 'normal', 'front');
    await wait(150, g);
  },
};
