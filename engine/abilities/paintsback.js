// Its own portrait (Painty): it puts up a sheet and paints itself, row by row, with great care. It's a very good
// likeness. It gets a golden frame. So good, in fact, that it blinks. It looks at Painty, takes out a little brush of
// its own, and paints it a mustache. Painty looks down at it for a while. And then up at the picture. And there is
// still paint on the brush.
//
// The picture is its own drawing in the colors it wears, so it's always a likeness. It needs room for the easel; without
// any it looks for a place, and leaves it.

import { env, wait, animate, clamp, easeOut, easeInOut, rand, isCurrent } from '../core.js';
import { clockNow } from '../clock.js';
import { setShape, pulse } from '../companion.js';
import { standHere } from '../acts.js';
import { props } from '../stage.js';
import { inkAt } from '../ink.js';
import * as fx from '../particles.js';
import { mouthOf } from './anybody.js';
import { roomBeside } from './roombeside.js';
import { itsTurn } from './nowandthen.js';
import { easelProp } from './easel.js';
import { BRUSH_INK, takeBrush, tipOf } from './paintover.js';

const INK = '#2A2024', GOLD = '#FFC82E', AROUND = '#FFF4D6';
const MARGIN = 2;                            // paper round the picture (its pixels)
const MUSTACHE = ['#..###..#', '.###.###.'];
const hairs = MUSTACHE.flatMap((row, r) => [...row].flatMap((ch, c) => (ch === '#' ? [[c - 4, r]] : [])));

// The mustache on its own face, painted on as far as `k` (0 to 1), from one end to the other.
function mustacheProp(me, from) {
  const prop = { kind: 'mustache', owner: me, k: 0, alpha: 1, drawFront() {
    const q = mouthOf(me), s = me.s, X = Math.round(q.x - s / 2), Y = Math.round(q.y + s / 2);
    env.ctx.fillStyle = INK;
    for (const [c, r] of hairs) if ((from > 0 ? 4 - c : c + 4) < 9 * prop.k) env.ctx.fillRect(X + c * s, Y + r * s, s, s);
  } };
  props.add(prop);
  return prop;
}

// The picture's own arm with its own little brush, out of the sheet toward the point `to()`: `k` how far (0 to 1).
function reachProp(me, easel, side, to) {
  const prop = { kind: 'pictureArm', owner: me, k: 0, stir: 0, drawFront(now) {
    const a = easel.at(side > 0 ? 0 : easel.w, MARGIN + me.design.body.arms.row), b = to(), s = me.s, ctx = env.ctx;
    if (!a || prop.k <= 0) return;
    const long = Math.hypot(b.x - a.x, b.y - a.y) * prop.k;
    const rect = (x, y, w, h, color) => { if (x + w > 0) { ctx.fillStyle = color; ctx.fillRect(Math.max(0, x), y, w + Math.min(0, x), h); } };
    ctx.save();
    ctx.translate(a.x, a.y); ctx.rotate(Math.atan2(b.y - a.y, b.x - a.x) + prop.stir * 0.12 * Math.sin(now / 70));
    rect(0, -s / 2, long - 5 * s, s, me.look.color('@arms', 0, 0, now));
    rect(long - 6 * s, -s / 2, 3 * s, s, BRUSH_INK.handle); rect(long - 3 * s, -s / 2, s, s, BRUSH_INK.metal); rect(long - 2 * s, -s / 2, s, s, BRUSH_INK.hair); rect(long - s, -s / 2, s, s, INK);
    ctx.restore();
  } };
  props.add(prop);
  return prop;
}

export default {
  label: 'Self-portrait',
  size: 'medium',
  async idle(g) {
    const me = g.me, p = me.pose, s = me.s, body = me.design.body;
    standHere(me);
    if (!me.anchor) return;
    const { art } = body, eyesAt = body.eyes.at, W = art[0].length + 2 * MARGIN, H = art.length + 2 * MARGIN - 1;
    const place = roomBeside(me, W + 2, { gap: 5 });
    if (!place) { for (const e of ['left', 'right']) { p.eyes = e; await wait(420, g); } p.eyes = 'center'; return; }
    if (!itsTurn(me, 'paintsback', 5, 10)) return;
    setShape(me, 'normal', 'front');
    const side = place.side, arm = side > 0 ? 'R' : 'L', key = 'arm' + arm, toward = side > 0 ? 'right' : 'left', away = side > 0 ? 'left' : 'right';
    let easel = null, brush = null, mine = null, reach = null;
    // The likeness, in the colors it wears now, its eyes looking `to` (or null: shut), with a mustache or without.
    const now = clockNow(), worn = (me.look.design || me.design).body, top = -(art.length + me.shapes.normal.leg), half = Math.floor(art[0].length / 2);
    const likeness = art.map((row, r) => [...row].map((ch, c) => (ch === '.' ? AROUND : me.look.color('@' + ch, c - half, r + top, now, inkAt(worn, 'front', c, r)).slice(0, 7))));
    let whiskers = 0;
    const face = to => {
      const cells = Array.from({ length: H }, (_, r) => Array.from({ length: W }, (_, c) => likeness[r - MARGIN]?.[c - MARGIN] ?? AROUND));
      const put = (c, r, color) => { cells[r + MARGIN][c + MARGIN] = color; };
      eyesAt.forEach(([c, r], i) => {
        if (!to) { put(c, r + 1, '#1A1A1A'); put(c + 1, r + 1, '#1A1A1A'); return; }
        for (const [x, y] of [[0, 0], [1, 0], [0, 1], [1, 1]]) put(c + x, r + y, '#FFFFFF');
        put(c + (to === 'left' ? 0 : to === 'right' ? 1 : 1 - i), r + (to === 'up' ? 0 : 1), '#1A1A1A');
      });
      const mc = Math.round((eyesAt[0][0] + eyesAt.at(-1)[0] + 1) / 2), mr = eyesAt[0][1] + 3;
      for (const [c, r] of hairs) if ((side > 0 ? c + 4 : 4 - c) < 9 * whiskers && likeness[mr + r]?.[mc + c]) put(mc + c, mr + r, INK);
      return cells;
    };
    const look = to => { easel.cells = face(to); };
    const blinks = async to => { look(null); await wait(120, g); look(to); };
    try {
      p.eyes = toward;
      easel = easelProp(me, place, W, H);
      await animate(280, g, t => { easel.up = easeOut(t); });
      brush = await takeBrush(g, arm);
      brush.tip = me.look;
      p.eyes = toward;
      // Row by row, with a look at itself now and then.
      const done = face('center'), all = W * H;
      await animate(2300, g, t => {
        const n = Math.floor(all * t), row = Math.floor(n / W), at = n % W;
        easel.cells = done.map((cells, r) => cells.map((color, c) => (r < row || (r === row && (r % 2 ? W - 1 - c : c) < at) ? color : null)));
        p[key] = row % 2 ? 'hold' : 'reach';
        brush.angle = side * (0.75 + 0.45 * Math.sin(t * 34));
        p.eyes = t > 0.3 && t < 0.42 ? 'down' : t > 0.7 && t < 0.78 ? 'closed' : toward;
        const q = easel.at(row % 2 ? W - at : at, row);
        if (q && Math.random() < 0.35) fx.emit({ kind: 'square', x: q.x, y: q.y, vx: rand(-6, 6) * s, vy: rand(-5, 2) * s, g: 20 * s, life: 260, size: 0.5, color: done[Math.min(H - 1, row)][clamp(at, 0, W - 1)], fade: 0.9 });
      });
      look('center');
      // A golden frame, no less.
      brush.angle = side * 0.2; p[key] = 'up';
      easel.frame = GOLD;
      for (const [c, r] of [[0, 0], [W, 0], [W, H], [0, H], [W / 2, -1]]) { const q = easel.at(c, r); if (q) fx.star(q.x, q.y, 520, { color: GOLD }); }
      await wait(250, g);
      p.eyes = 'closed';
      await wait(620, g);
      // It blinks.
      await blinks('center');
      await wait(260, g);
      p.eyes = toward;
      await wait(260, g);
      await blinks(away);
      p.eyes = 'wide';
      await wait(520, g);
      // Out of the picture comes an arm, and in its hand there's a brush.
      mine = mustacheProp(me, side);
      const end = () => { const q = mouthOf(me), k = clamp(mine.k, 0, 1); return { x: q.x + side * (4.5 - 8 * k) * s, y: q.y + 1.5 * s }; };
      reach = reachProp(me, easel, side, end);
      await animate(420, g, t => { reach.k = easeOut(t); });
      p.eyes = 'closed'; reach.stir = 1;
      await animate(620, g, t => { mine.k = t; });
      reach.stir = 0;
      await animate(300, g, t => { reach.k = 1 - easeInOut(t); });
      props.delete(reach); reach = null;
      // The picture looks the other way.
      look(toward);
      await wait(260, g);
      p.eyes = 'down'; await wait(620, g);
      p.eyes = 'center'; await wait(380, g);
      p.eyes = toward; await wait(620, g);
      await blinks(away);
      // There's still paint on the brush.
      brush.tip = { color: () => INK };
      p[key] = 'reach';
      await animate(680, g, t => { brush.angle = side * (1.15 + 0.3 * Math.sin(t * 22)); whiskers = t; look(t > 0.4 ? null : 'up'); });
      whiskers = 1;
      const q = tipOf(me, brush);
      fx.star(q.x, q.y, 420, { color: GOLD });
      p[key] = 'up'; brush.angle = side * 0.2;
      look('down'); await wait(330, g); look(away);
      await wait(260, g);
      // Now it's a likeness.
      p.eyes = 'closed'; look(null);
      for (let i = 0; i < 3; i++) await animate(210, g, t => { me.jump = 4 * 2 * s * t * (1 - t); });
      me.jump = 0;
      const h = easel.at(side > 0 ? -2 : W + 2, 0);
      if (h) fx.heart(h.x, h.y, s);
      p.eyes = toward; look(away);
      await wait(700, g);
      pulse(me, 'stretch');
      await animate(260, g, t => { easel.up = 1 - t; mine.alpha = 1 - t; });
      props.delete(mine); mine = null;
      await brush.put();
    } finally {
      for (const o of [easel, brush, mine, reach]) if (o) props.delete(o);
      if (isCurrent(g)) { me.jump = 0; Object.assign(p, { variant: null, eyes: 'center', armL: 'side', armR: 'side' }); }
    }
    await wait(200, g);
  },
};
