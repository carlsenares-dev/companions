// Its way of going far: as a picture puzzle. It comes apart into nine tiles, they fly over one after the other, and over there they
// are put together again. Not quite right the first time.

import { env, wait, animate, clamp, lerp, rand, easeInOut, easeOut, isCurrent } from '../core.js';
import { setShape, snapShape, spotPoint, spotScale, pulse } from '../companion.js';
import { goalOrShow } from '../travel.js';
import { props } from '../stage.js';
import { blit } from '../pixels.js';
import * as fx from '../particles.js';
import { placeOn, settingOff, onSpot } from './footing.js';
import { inkOf, yes } from './notaparts.js';

const W = 6, H = 4, L = -9, T = -12;     // a tile, and the top left corner of all nine (its pixels, from its feet)
const APART = 200, EACH = 70, TURN = 260;
const WRONG = [4, 1, 2, 3, 0, 7, 6, 5, 8];   // where each tile ends up at first (its face in the corner, the end of its label under its chin)

// The nine tiles of its picture as it stands there now. Each one is at x, y on screen (its top left corner), at the scale s.
function puzzle(me) {
  const px = me.rig?.px || [], tiles = Array.from({ length: 9 }, (_, k) => ({ c: L + (k % 3) * W, r: T + Math.floor(k / 3) * H, ...place(k, me, me.s, 0), s: me.s, rot: 0 }));
  // (What sticks out past them, a hat, goes with the tile next to it.)
  const third = (n, size) => clamp(Math.floor(n / size), 0, 2);
  tiles.forEach((t, k) => { t.px = px.filter(([c, r]) => third(c - L, W) + 3 * third(r - T, H) === k).map(([c, r, tag, ink]) => [c - t.c, r - t.r, tag, ink]); });
  const o = { kind: 'notapuzzle', owner: me, alpha: 1, tiles, card: 1 };
  o.drawFront = now => {
    const ctx = env.ctx, a = ctx.globalAlpha, paper = inkOf(me, 'C');
    for (const t of tiles) {
      ctx.save();
      ctx.translate(Math.round(t.x), Math.round(t.y));
      if (t.rot) { ctx.translate(W / 2 * t.s, H / 2 * t.s); ctx.rotate(t.rot); ctx.translate(-W / 2 * t.s, -H / 2 * t.s); }
      ctx.globalAlpha = a * o.card; ctx.fillStyle = paper; ctx.fillRect(0, 0, W * t.s, H * t.s);
      ctx.globalAlpha = a;
      blit(t.px, 0, 0, t.s, now, me.look);
      ctx.restore();
    }
  };
  props.add(o);
  return o;
}
// Where the place k is, round its feet at q: with `gap` of its pixels between them.
const place = (k, q, s, gap) => ({ x: q.x + (L + (k % 3) * W + ((k % 3) - 1) * gap) * s, y: q.y + (T + Math.floor(k / 3) * H + (Math.floor(k / 3) - 2) * gap) * s });

export default {
  label: 'Nine tiles',
  size: 'big',
  async travel(spot, g, start) {
    const me = g.me, p = me.pose, s0 = me.s, s1 = spotScale(me, spot);
    let end = spotPoint(me, spot), o = null;
    if (!end) return;
    const from = placeOn(start, me.x, me.y);
    try {
      setShape(me, 'normal', 'front'); snapShape(me);
      Object.assign(p, { eyes: end.x < me.x ? 'left' : 'right', variant: null });
      await settingOff(g, start, from, async g => {
        await wait(260, g);
        o = puzzle(me); o.card = 0;
        me.alpha = 0;
        await animate(APART, g, t => { o.card = t; o.tiles.forEach((tile, k) => Object.assign(tile, place(k, me, s0, easeOut(t)))); });
        await wait(120, g);
      });
      const a = { x: me.x, y: me.y }, far = Math.hypot(end.x - a.x, end.y - a.y) / s0, ms = clamp(far * 8, 520, 1150), lift = clamp(far * 0.22, 8, 26) * s0;
      const turns = o.tiles.map(() => (rand(0, 1) < 0.5 ? -1 : 1)), all = ms + 8 * EACH, at = [...WRONG];
      await animate(all, g, T1 => {
        end = goalOrShow(me, spot) || end;
        o.tiles.forEach((tile, k) => {
          const t = clamp((T1 * all - k * EACH) / ms, 0, 1), e = easeInOut(t), A = place(k, a, s0, 1), B = place(at[k], end, s1, 1);
          tile.s = Math.round(lerp(s0, s1, t));
          tile.x = lerp(A.x, B.x, e); tile.y = lerp(A.y, B.y, e) - lift * 4 * e * (1 - e);
          tile.rot = t < 1 ? turns[k] * 2 * Math.PI * e : 0;
          if (k === 4) { me.x = lerp(a.x, end.x, e); me.y = lerp(a.y, end.y, e); }
        });
      });
      Object.assign(me, { x: end.x, y: end.y, s: s1 });
      const there = onSpot(g, spot), lay = (gap = 1) => o.tiles.forEach((tile, k) => Object.assign(tile, place(at[k], me, s1, gap)));
      // Hm. That's not it.
      await animate(620, there, () => lay());
      for (const [i, j] of [[0, 4], [5, 7]]) {
        await animate(TURN, there, t => {
          lay();
          const e = easeInOut(t), out = 2 * s1 * Math.sin(e * Math.PI);
          for (const [k, side] of [[i, -1], [j, 1]]) { const A = place(at[k], me, s1, 1), B = place(k, me, s1, 1); Object.assign(o.tiles[k], { x: lerp(A.x, B.x, e) + side * out, y: lerp(A.y, B.y, e) - side * out }); }
        });
        at[i] = i; at[j] = j;
        await animate(130, there, () => lay());
      }
      await animate(150, there, t => { o.card = 1 - t; lay(1 - t); });
      props.delete(o); o = null;
      me.alpha = 1; p.eyes = 'center'; pulse(me, 'squash');
      fx.puff(me.x, me.y, s1);
      await yes(there);
      await wait(200, there);
    } finally {
      if (o) props.delete(o);
      me.alpha = 1;
      if (isCurrent(g)) Object.assign(p, { variant: null, eyes: 'center' });
    }
  },
};
