// One little gap (Painty): it puts up a sheet with a house drawn on it, takes its bucket and fills it in. The sun:
// yellow. The roof: red. Lovely. The wall... has a gap in its line. The color runs out through it into the sky, over
// the edge of the sheet, down the easel, along the ground and up Painty, until everything is one color and there's
// nothing but two eyes in it, blinking. Then it all goes backwards, step by step. There it is, the gap. A dab with the
// brush, and once more: this time it stays where it belongs.
//
// The color really spreads from square to square, so it finds the gap by itself. It needs room for the easel beside
// it; without any it looks for a place, and leaves it.

import { env, wait, animate, lerp, clamp, easeOut, easeInOut, rand, isCurrent } from '../core.js';
import { setShape, pulse, handPoint } from '../companion.js';
import { standHere } from '../acts.js';
import { props } from '../stage.js';
import * as fx from '../particles.js';
import { roomBeside } from './roombeside.js';
import { itsTurn } from './nowandthen.js';
import { easelProp } from './easel.js';
import { takeBrush } from './paintover.js';
import { dyed } from './dyed.js';

const LINE = '#33333B', DOOR = '#8B4A16', GLASS = '#A9DDF7';
const SUN = '#FFD23F', ROOF = '#E2531F', WALL = '#FF6FAE';
const LEGEND = { '#': LINE, d: DOOR, w: GLASS };
const HOUSE = [
  '...................',
  '......#.......###..',
  '.....#.#.....#...#.',
  '....#...#....#...#.',
  '...#.....#...#...#.',
  '..#.......#...###..',
  '.###########.......',
  '..#.......#........',
  '..#.ww.dd.#........',
  '..#.ww.dd.#........',
  '..#....dd..........',
  '..#....dd.#........',
  '###################',
  '...................',
];
const GAP = [10, 10];                        // the square of the line that's missing: [col, row]
const W = HOUSE[0].length, H = HOUSE.length;

// How far each square is from [col, row], going from square to square: a drawn one lets nothing past, unless
// `through` (then it only counts as further away). Infinity: it doesn't get there.
export function flood(cells, [c0, r0], through = false) {
  const far = Array.from({ length: H }, () => Array(W).fill(Infinity)), next = [[c0, r0]];
  far[r0][c0] = 0;
  for (let i = 0; i < next.length; i++) {
    const [c, r] = next[i];
    for (const [x, y] of [[c + 1, r], [c - 1, r], [c, r + 1], [c, r - 1]]) {
      if (x < 0 || y < 0 || x >= W || y >= H || far[y][x] < Infinity || (!through && cells[y][x])) continue;
      far[y][x] = far[r][c] + 1; next.push([x, y]);
    }
  }
  return far;
}

// Its bucket, in its hand: tipped by `angle`, and while it pours, a stream to the point `to` on screen.
function bucketProp(me, arm) {
  const prop = { kind: 'bucket', owner: me, arm, angle: 0, ink: SUN, to: null, pour: 0, soaked: false, drawFront(now) {
    const h = handPoint(me, prop.arm), s = me.s, ctx = env.ctx, side = prop.arm === 'R' ? 1 : -1;
    const rect = (c, r, w, n, color) => { ctx.fillStyle = prop.soaked || color; ctx.fillRect(c * s, r * s, w * s, n * s); };
    if (prop.to && prop.pour > 0) {
      const x0 = h.x + side * 3 * s, y0 = h.y - 2 * s, n = Math.ceil(Math.hypot(prop.to.x - x0, prop.to.y - y0) / s * 1.4);
      ctx.fillStyle = prop.ink;
      for (let i = 0; i <= n * prop.pour; i++) {
        const t = i / n, x = lerp(x0, prop.to.x, t), y = lerp(y0, prop.to.y, t) - 5 * s * 4 * t * (1 - t) + Math.sin(now / 60 + i) * 0.3 * s;
        ctx.fillRect(Math.round(x - s / 2), Math.round(y - s / 2), s, s);
      }
    }
    ctx.save();
    ctx.translate(Math.round(h.x), Math.round(h.y)); ctx.rotate(side * prop.angle);
    rect(-2, -1, 5, 4, '#B9C0CC'); rect(-2, -1, 1, 4, '#E3E8EE'); rect(2, -1, 1, 4, '#8F96A3'); rect(-1, 3, 3, 1, '#8F96A3');
    rect(-2, -2, 5, 1, prop.ink); rect(-1.5, 0, 2, 1.5, prop.ink);
    ctx.restore();
  } };
  props.add(prop);
  return prop;
}

export default {
  label: 'Paint spill',
  size: 'medium',
  async idle(g) {
    const me = g.me, p = me.pose, s = me.s;
    standHere(me);
    if (!me.anchor) return;
    const place = roomBeside(me, W + 2, { gap: 4 });
    if (!place) { for (const e of ['left', 'right']) { p.eyes = e; await wait(420, g); } p.eyes = 'center'; return; }
    if (!itsTurn(me, 'onegap', 3, 7)) return;
    setShape(me, 'normal', 'front');
    const side = place.side, arm = side > 0 ? 'R' : 'L', key = 'arm' + arm, toward = side > 0 ? 'right' : 'left', away = side > 0 ? 'left' : 'right';
    let easel = null, bucket = null, brush = null, dye = null, spill = null;
    const lines = HOUSE.map(row => [...row].map(ch => LEGEND[ch] || null));
    // Fills in from [col, row] with `ink`, over `ms`: every square it gets to, the nearest first.
    const fill = async (from, ink, ms) => {
      const far = flood(easel.cells, from), last = Math.max(...far.flat().filter(d => d < Infinity)), was = easel.cells.map(row => [...row]);
      await animate(ms, g, t => { easel.cells = was.map((row, r) => row.map((color, c) => (far[r][c] <= last * t ? ink : color))); });
    };
    // The bucket tipped over the square [col, row], `then` what comes of it.
    const tip = async (at, ink, then) => {
      bucket.ink = ink;
      p[key] = 'reach';
      await animate(150, g, t => { bucket.angle = 1.25 * t; });
      const q = easel.at(at[0] + 0.5, at[1] + 0.5);
      if (!q) return;
      bucket.to = q;
      await animate(130, g, t => { bucket.pour = t; });
      fx.burst(q.x, q.y, s, [ink, '#FFFFFF'], 5, 6, 10, 260);
      await then();
    };
    const upright = async () => { bucket.to = null; bucket.pour = 0; const a = bucket.angle; await animate(130, g, t => { bucket.angle = a * (1 - t); }); p[key] = 'hold'; };
    try {
      // Up goes the easel, and there's a house on it already.
      p.eyes = toward;
      easel = easelProp(me, place, W, H);
      easel.cells = lines.map(row => [...row]);
      await animate(280, g, t => { easel.up = easeOut(t); });
      p.variant = 'nobrush'; p[key] = 'hold';
      bucket = bucketProp(me, arm);
      await wait(260, g);
      // The sun. The roof. Lovely.
      await tip([15, 3], SUN, () => fill([15, 3], SUN, 220));
      await upright();
      await tip([6, 4], ROOF, () => fill([6, 4], ROOF, 260));
      await upright();
      p.eyes = 'closed';
      await wait(300, g);
      p.eyes = toward;
      const before = easel.cells.map(row => [...row]);
      // The wall...
      const seed = [5, 11], far = flood(easel.cells, seed), out = far[GAP[1]][GAP[0]], all = flood(easel.cells, GAP, true);
      const inside = far.map(row => row.map(d => d < out)), wall = before.map((row, r) => row.map((c, i) => (inside[r][i] ? WALL : c)));
      const last = Math.max(...far.flat().filter(d => d < Infinity));
      const spread = upTo => { easel.cells = before.map((row, r) => row.map((color, c) => (far[r][c] <= upTo ? WALL : color))); };
      await tip(seed, WALL, () => animate(420, g, t => { spread((out - 1) * t); }));
      // ...has a gap in its line. One square of it is out already.
      spread(out);
      const hole = easel.at(GAP[0] + 0.5, GAP[1] + 0.5);
      if (hole) fx.burst(hole.x, hole.y, s, [WALL], 4, 5, 10, 260);
      p.eyes = 'wide';
      await upright();
      await wait(330, g);
      await animate(900, g, t => { spread(lerp(out, last, t * t * 0.4 + t * 0.6)); });
      const sky = easel.cells.map(row => [...row]);
      // Over everything that's drawn, over the edge, down the easel and along the ground...
      easel.ink = WALL;
      const most = Math.max(...all.flat());
      await animate(620, g, t => {
        easel.cells = sky.map((row, r) => row.map((color, c) => (all[r][c] <= most * t * 1.6 ? WALL : color)));
        easel.soaked = clamp(t * 1.6 - 0.6, 0, 1);
        p.eyes = t < 0.5 ? 'wide' : 'down';
      });
      spill = { kind: 'spill', owner: me, k: 0, draw() {
        const q = place.ledge.geom();
        if (!q || spill.k <= 0) return;
        const x0 = q.x1 + place.dx + side * W * 0.42 * s, x1 = me.x - side * 6 * s, x = lerp(x0, x1, spill.k);
        env.ctx.fillStyle = WALL; env.ctx.fillRect(Math.round(Math.min(x0, x)), Math.round(q.y) - s, Math.round(Math.abs(x - x0)), s);
      } };
      props.add(spill);
      await animate(360, g, t => { spill.k = easeOut(t); });
      // ...and up it.
      dye = dyed(me, () => WALL);
      dye.from = 1; dye.to = 2;
      p.armL = p.armR = 'up';
      await animate(700, g, t => { dye.from = 1 - 1.05 * t; });
      dye.from = -1;
      bucket.soaked = WALL;
      p[key] = 'hold'; p[side > 0 ? 'armL' : 'armR'] = 'side';
      p.eyes = 'center';
      // Two eyes.
      await wait(520, g);
      for (let i = 0; i < 2; i++) { p.eyes = 'closed'; await wait(120, g); p.eyes = 'center'; await wait(300, g); }
      p.eyes = away; await wait(260, g); p.eyes = toward; await wait(320, g);
      // Backwards, then. Step by step.
      const steps = [
        () => { dye.off(); dye = null; bucket.soaked = false; props.delete(spill); spill = null; },
        () => { easel.soaked = 0; easel.cells = sky; },
        () => { easel.cells = wall; },
        () => { easel.cells = before; },
      ];
      for (const step of steps) {
        step();
        pulse(me, 'squash');
        const q = easel.at(W / 2, H / 2);
        if (q) for (let i = 0; i < 3; i++) fx.star(q.x + rand(-8, 8) * s, q.y + rand(-7, 7) * s, 260);
        await wait(230, g);
      }
      await wait(200, g);
      // There it is. A dab with the brush.
      props.delete(bucket); bucket = null;
      p.eyes = 'down';
      brush = await takeBrush(g, arm);
      brush.tip = { color: () => LINE };
      p.eyes = toward; p[key] = 'reach';
      await animate(260, g, t => { brush.angle = side * lerp(0.5, 1.5, easeInOut(t)); });
      easel.cells = before.map((row, r) => row.map((c, i) => (i === GAP[0] && r === GAP[1] ? LINE : c)));
      const dab = easel.at(GAP[0] + 0.5, GAP[1] + 0.5);
      if (dab) fx.star(dab.x, dab.y, 420, { color: '#FFD23F' });
      await wait(300, g);
      props.delete(brush); brush = null;
      p.variant = 'nobrush'; p[key] = 'hold';
      // And once more. It holds its breath...
      bucket = bucketProp(me, arm);
      p.eyes = 'closed';
      await tip(seed, WALL, () => fill(seed, WALL, 420));
      await upright();
      p.eyes = toward;
      await wait(420, g);
      // It stays where it belongs.
      props.delete(bucket); bucket = null;
      p.variant = null; p.eyes = 'closed'; p.armL = p.armR = 'up';
      const mid = easel.at(W / 2, 0);
      if (mid) for (let i = 0; i < 6; i++) fx.star(mid.x + rand(-9, 9) * s, mid.y + rand(-2, H) * s, 520, { color: [SUN, WALL, ROOF][i % 3] });
      for (let i = 0; i < 2; i++) await animate(280, g, t => { me.jump = 4 * 3 * s * t * (1 - t); });
      me.jump = 0; p.armL = p.armR = 'side';
      await wait(520, g);
      await animate(240, g, t => { easel.up = 1 - t; });
    } finally {
      dye?.off();
      for (const o of [easel, bucket, brush, spill]) if (o) props.delete(o);
      if (isCurrent(g)) { me.jump = 0; Object.assign(p, { variant: null, eyes: 'center', armL: 'side', armR: 'side' }); }
    }
    await wait(200, g);
  },
};
