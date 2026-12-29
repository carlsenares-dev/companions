// Paints itself a door (Painty), its way to get somewhere far: a few big strokes, and there's a red door with a golden
// knob. It opens it, and in it goes. At the other end a brush pokes out of nothing and paints the way out, from the
// inside. A very small one. It opens, two eyes look out: no. That's rubbed out, and painted again, bigger. Out it comes.
// The door it left by stays for a moment and runs off in drips.
//
// Behind the door it's all rainbow. Both doors stay on the surface they were painted on, inside its ends.

import { env, wait, animate, lerp, clamp, easeOut, easeInOut, rand, hash } from '../core.js';
import { spotPoint, spotScale, setShape, pulse } from '../companion.js';
import { goalOrShow } from '../travel.js';
import { props } from '../stage.js';
import * as fx from '../particles.js';
import { brushProp, takeBrush } from './paintover.js';
import { onSpot, placeOn, settingOff } from './footing.js';

const RED = '#E2531F', DARK = '#B83A12', FRAME = '#8B4A16', KNOB = '#FFC82E';
const BANDS = ['#FF5A5A', '#FF9B3D', '#FFD23F', '#4CD97B', '#3FA9F5', '#7C6BFF', '#C45BE8'];
const BIG = [13, 17], SMALL = [7, 7];        // the doors, their pixels

// A painted door, `at()` where its sill is on screen ({ x, y, s }, or null: not there just now). `drawn` how much of it
// is painted (0 to 1), `open` how far it stands open, `run` how far it has run off in drips, `peek` two eyes that look
// out of it (a side, 'closed', or null). `front`: the leaf is in front of whoever goes through.
function doorProp(me, [w, h], at) {
  const prop = { kind: 'door', owner: me, w, h, at, drawn: 0, open: 0, run: 0, alpha: 1, peek: null, front: false };
  const cells = [], leaf = [];
  for (let r = 0; r < h; r++) for (let c = 0; c < w; c++) {
    const corner = r === 0 && (c === 0 || c === w - 1);
    if (corner) continue;
    const rim = r === 0 || c === 0 || c === w - 1 || (r === 1 && (c === 1 || c === w - 2));
    if (rim) { cells.push([c, r, FRAME]); continue; }
    const panel = w > 9 && c > 2 && c < w - 3 && ((r > 2 && r < 8) || (r > 9 && r < h - 2)), line = c === 3 || c === w - 4 || [3, 7, 10, h - 3].includes(r);
    leaf.push([c, r, panel && line ? DARK : c === w - 3 && r === Math.floor(h * 0.53) ? KNOB : RED]);
  }
  // In strokes: down in broad bands, each a bit ragged.
  const order = (c, r) => (Math.floor(c / 3) + (r / h) * 0.8 + 0.15 * hash(c, r, 5)) / (Math.ceil(w / 3) + 0.1);
  const paint = (list, x, y, s, squeeze) => {
    for (const [c, r, color] of list) {
      if (order(c, r) > prop.drawn) continue;
      const drip = prop.run ? prop.run * prop.run * (6 + 12 * hash(c, 3, 9)) : 0;
      if (r + drip > h) continue;
      env.ctx.fillStyle = color;
      const x0 = Math.round(x + (1 + (c - 1) * squeeze) * s), x1 = Math.round(x + (1 + c * squeeze) * s);
      env.ctx.fillRect(squeeze === 1 ? x + c * s : x0, y + Math.round((r + drip) * s), squeeze === 1 ? s : Math.max(1, x1 - x0), Math.min(s, Math.round((h - r - drip) * s)));
    }
  };
  const place = () => { const q = prop.at(); return q && { s: q.s, x: Math.round(q.x - w * q.s / 2), y: Math.round(q.y) - h * q.s }; };
  const drawLeaf = q => paint(leaf, q.x, q.y, q.s, prop.open ? Math.max(0.16, Math.cos(prop.open * 1.45)) : 1);
  prop.draw = now => {
    const q = place(), ctx = env.ctx;
    if (!q || prop.drawn <= 0) return;
    if (prop.open > 0) for (const [c, r] of leaf) { ctx.fillStyle = BANDS[((Math.floor((r + c) / 2 - now / 90) % 7) + 7) % 7]; ctx.fillRect(q.x + c * q.s, q.y + r * q.s, q.s, q.s); }
    if (prop.open > 0.4 && prop.peek) for (const x of [2, 4]) {
      const y = Math.floor(h / 2) - 1, put = (c, r, n, m, color) => { ctx.fillStyle = color; ctx.fillRect(q.x + c * q.s, q.y + r * q.s, n * q.s, m * q.s); };
      if (x === 2) put(1, y - 1, w - 2, h - y + 1, me.look.color('@main', 0, -6, now).slice(0, 7));
      if (prop.peek === 'closed') put(x - 0.25, y + 1, 1.5, 0.5, '#1A1A1A');
      else { put(x - 0.25, y, 1.5, 1.5, '#FFFFFF'); put(x + (prop.peek === 'left' ? -0.25 : 0.5), y + 0.5, 0.75, 1, '#1A1A1A'); }
    }
    paint(cells, q.x, q.y, q.s, 1);
    if (!prop.front) drawLeaf(q);
  };
  prop.drawFront = () => { const q = prop.front && place(); if (q && prop.drawn > 0) drawLeaf(q); };
  props.add(prop);
  return prop;
}

export default {
  label: 'Painted door',
  size: 'medium',
  async travel(spot, g, start) {
    const me = g.me, p = me.pose, s = me.s;
    let end = spotPoint(me, spot);
    if (!end) return;
    const x0 = me.x, dir = Math.sign(end.x - x0) || 1, arm = dir > 0 ? 'R' : 'L', key = 'arm' + arm;
    // Beside it the way it's going, or as far that way as the surface goes.
    const q0 = start?.geom(), half = (BIG[0] / 2 + 1) * s, want = x0 + dir * 13 * s, stood = placeOn(start, x0, me.y);
    const off = !q0 || q0.at || q0.x2 - q0.x1 < 2 * half ? 0 : clamp(want, Math.min(x0, q0.x1 + half), Math.max(x0, q0.x2 - half)) - x0;
    const sill = () => (start && !start.geom() ? null : { x: stood().x + off, y: stood().y, s });
    const s1 = spotScale(me, spot);
    let brush = null;
    // Out of sight it's already where it's going, wherever that is just now.
    const there = (ms, each = () => {}) => animate(ms, g, t => { const q = goalOrShow(me, spot); if (q) { end = q; me.x = q.x; me.y = q.y; } each(t); });
    const flick = (x, y, u) => fx.emit({ kind: 'square', x, y, vx: rand(-7, 7) * u, vy: rand(-6, 3) * u, g: 20 * u, life: 260, size: 0.55, color: Math.random() < 0.7 ? RED : KNOB, fade: 0.9 });
    try {
      const door = doorProp(me, BIG, sill);
      await settingOff(g, start, stood, async g => {
        // A few big strokes.
        p.eyes = dir > 0 ? 'right' : 'left';
        brush = await takeBrush(g, arm);
        brush.tip = { color: () => RED };
        p.eyes = dir > 0 ? 'right' : 'left';
        await animate(880, g, t => {
          door.drawn = t * 1.02;
          const band = t * 5 % 1;
          p[key] = band < 0.5 ? 'up' : 'hold';
          brush.angle = dir * lerp(0.3, 1.7, band);
          if (Math.random() < 0.4) flick(me.x + off + (t - 0.5) * BIG[0] * s, me.y - (1 - band) * BIG[1] * s, s);
        });
        fx.star(me.x + off + 4 * s, me.y - 8 * s, 420, { color: KNOB });
        await animate(200, g, t => { door.open = easeOut(t); });
        // In it goes.
        props.delete(brush); brush = null;
        p[key] = 'side';
        const small = Math.max(1, Math.round(s * 0.6));
        await animate(480, g, t => {
          me.x = stood().x + off * easeInOut(Math.min(1, t * 1.5));
          p.legs = Math.floor(t * 6) % 2 ? 'walkA' : 'walkB';
          me.s = Math.round(lerp(s, small, clamp((t - 0.45) / 0.45, 0, 1)));
          me.alpha = clamp((1 - t) / 0.2, 0, 1);
        });
      });
      me.alpha = 0; p.legs = 'stand'; door.front = true; me.s = s1;
      await there(170, t => { door.open = 1 - t; });
      door.open = 0;
      // Over there a brush pokes out of nothing.
      const hand = { x: 0, y: 0, s: s1, jump: 0, bob: 0, rig: { hand: { R: [-0.5, -0.5] } } }, from = -dir;
      brush = brushProp(hand, 'R');
      brush.owner = me; brush.tip = { color: () => RED };
      // It's at `c`, `r` of the door's sill (its pixels), turned by `angle`.
      const hold = (c, r, angle) => { hand.x = end.x + c * s1; hand.y = end.y + r * s1; brush.angle = angle; };
      hold(0, -3, 0);
      props.add(brush);
      await there(260, t => { hold(from * 3, -3 - 2 * easeOut(t), from * 0.4); });
      await there(180, t => { hold(from * 3, -5, from * (0.4 + 0.3 * Math.sin(t * 12))); });
      const way = () => ({ ...end, s: s1 });
      const stroke = (d, ms, each) => there(ms, t => {
        each?.(t);
        d.drawn = t * 1.02;
        const band = t * 4 % 1;
        hold((t - 0.5) * d.w + from, -d.h * (1 - band), from * 0.35);
        if (Math.random() < 0.3) flick(end.x + (t - 0.5) * d.w * s1, end.y - (1 - band) * d.h * s1, s1);
      });
      // A very small one.
      const tiny = doorProp(me, SMALL, way);
      await stroke(tiny, 420);
      props.delete(brush);
      tiny.peek = 'right';
      await there(150, t => { tiny.open = easeOut(t); });
      await there(300);
      tiny.peek = 'left'; await there(280);
      tiny.peek = 'closed'; await there(140);
      tiny.peek = 'right'; await there(140);
      await there(120, t => { tiny.open = 1 - t; });
      tiny.open = 0;
      // Hm. Rubbed out, and once more, bigger. (The door it left by has run off meanwhile.)
      props.add(brush);
      fx.puff(end.x, end.y - 4 * s1, s1);
      await there(260, t => { hold(from * 4 * Math.cos(t * 14), -4, from * 0.8); tiny.run = t; door.run = t * 0.5; });
      props.delete(tiny);
      const big = doorProp(me, BIG, way);
      await stroke(big, 620, t => { door.run = 0.5 + 0.7 * t; });
      props.delete(brush); brush = null; props.delete(door);
      await there(170, t => { big.open = easeOut(t); });
      // There.
      p.variant = null; p.eyes = 'center';
      const tinyS = Math.max(1, Math.round(s1 * 0.6));
      await animate(300, g, t => {
        const q = goalOrShow(me, spot);
        if (q) { end = q; me.x = q.x; me.y = q.y; }
        me.alpha = Math.min(1, t * 4); me.s = Math.round(lerp(tinyS, s1, t));
      });
      me.alpha = 1; me.s = s1;
      pulse(me, 'stretch');
      for (let i = 0; i < 5; i++) fx.star(end.x + rand(-9, 9) * s1, end.y - rand(3, 17) * s1, 460, { color: BANDS[i] });
      const last = onSpot(g, spot);
      await animate(300, last, t => { end = spotPoint(me, spot) || end; big.open = 1 - t; });
      big.open = 0;
      await animate(420, last, t => { end = spotPoint(me, spot) || end; big.run = t; });
      props.delete(big);
    } finally {
      for (const q of [...props]) if (q.owner === me && (q.kind === 'door' || q === brush)) props.delete(q);
      if (brush) props.delete(brush);
      me.alpha = 1;
      p.legs = 'stand'; p.armL = p.armR = 'side'; p.eyes = 'center';
      if (p.variant === 'nobrush') p.variant = null;
    }
    setShape(me, 'normal', 'front');
    await wait(150, onSpot(g, spot));
  },
};
