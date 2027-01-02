// A screen saver's way with pests (Corner): a little screen of its own pops up round the two of them,
// and it bounces about in there, straight diagonals, off the sides, the top, the floor and the pest, a
// new color at every touch. The third bounce is one too many for the pest. It never aims at anything
// but the first one: the frame opens at a size where the rest comes about by itself (it works that
// out: diagonals.js), and off goes the picture.

import { env, wait, animate, lerp, easeOut } from '../core.js';
import { setShape } from '../companion.js';
import { standHere, killMite } from '../acts.js';
import { baseOf } from '../travel.js';
import { props } from '../stage.js';
import * as fx from '../particles.js';
import { follow } from './diagonals.js';
import { colorNow, lightUp, nextColor, throughPoints } from './edgecolors.js';

const SPEED = 62;                 // its pixels a second, sideways and up or down
const SIDE = { l: 'r', r: 'l', t: 'b', b: 't' };

// Its way inside a frame that opens `back` behind it and `beyond` past the pest (its pixels), high
// enough to come down on the pest first: [{ x, y, side (of it, that touches), hit }] until it's down
// on the floor again after the last hit; null when it takes too long.
function wayIn(me, pest, floor, ends, hits, back, beyond) {
  const s = me.s, half = (me.shapes.normal.bw / 2) * s, tall = me.shapes.normal.bh * s, dir = Math.sign(pest.x - me.x) || 1;
  const up = (Math.abs(pest.x - me.x) + (floor - pest.t)) / 2, near = me.x - dir * (half + back * s), far = pest.x + dir * (half + beyond * s);
  const walls = { l: Math.max(ends[0], Math.min(near, far)), r: Math.min(ends[1], Math.max(near, far)), t: floor - up - tall, b: floor };
  if (walls.r - walls.l < 2 * half + 8 * s) return null;
  const space = { walls, solids: [{ id: 'pest', ...pest, b: floor + s }] }, turns = [];
  let n = 0;
  const done = follow(space, { l: half, r: half, h: tall }, me.x, floor, { x: dir, y: -1 }, SPEED * s * 3.4, ({ touch }) => {
    const { q, side } = touch.wall, hit = !!q;
    turns.push({ x: touch.x, y: touch.y, side: q ? SIDE[side] || 'b' : side, hit });
    if (hit && ++n === hits) space.solids = [];
    return n >= hits && !hit && side === 'b' ? turns : null;
  });
  return done && { turns: done, walls };
}

export default {
  label: 'Bounce attack',
  async attack(g, mite) {
    const me = g.me, s = me.s, p = me.pose, foe = mite.foe, dir = Math.sign(mite.x - me.x) || 1;
    standHere(me);
    setShape(me, 'normal', 'front');
    p.eyes = dir < 0 ? 'left' : 'right';
    const base = me.anchor ? baseOf(me.anchor) : null, geo = base?.geom(), floor = geo?.y ?? me.y, ends = geo ? [geo.x1, geo.x2] : [0, env.W];
    // A fighter flies off at the first bounce. Only a pest stays put for the return trip.
    const w = foe ? (foe.shape.bw / 2) * foe.s : 3 * mite.s, h = foe ? (foe.shape.bh + foe.shape.leg) * foe.s * 0.8 : 4 * mite.s, hits = foe ? 1 : 3;
    const at = foe ? foe.x : mite.x, pest = { x: at, l: at - w, r: at + w, t: floor - h };
    // The frame's size: the one its way through is over soonest in.
    let best = null;
    for (let back = 1; back <= 9; back += 2) for (let beyond = 2; beyond <= 14; beyond += 2) {
      const way = wayIn(me, pest, floor, ends, hits, back, beyond);
      if (way && (!best || way.turns.length < best.turns.length)) best = way;
    }
    if (!best) {                                                        // no room for a frame: straight down on it
      const up = (Math.abs(mite.x - me.x) + h) / 2, top = { x: me.x + dir * up, y: floor - up };
      best = { turns: [{ ...top, side: 't' }, { x: mite.x, y: floor - h, side: 'b', hit: true }, { x: mite.x - dir * h, y: floor, side: 'b' }], walls: null };
    }
    const frame = { kind: 'ricochet', owner: me, open: 0, draw() {
      if (!best.walls || frame.open <= 0) return;
      const ctx = env.ctx, { l, r, t, b } = best.walls, u = Math.max(1, Math.round(s * 0.5)), cx = (l + r) / 2, cy = (t + b) / 2;
      const x0 = Math.round(lerp(cx, l, frame.open)), x1 = Math.round(lerp(cx, r, frame.open)), y0 = Math.round(lerp(cy, t, frame.open)), y1 = Math.round(lerp(cy, b, frame.open)), k = 3 * s;
      ctx.fillStyle = '#1D1826'; ctx.globalAlpha = 0.16; ctx.fillRect(x0, y0, x1 - x0, y1 - y0); ctx.globalAlpha = 1;
      ctx.fillStyle = colorNow(me);                                     // its corners, like the ones on its face
      for (const [x, y, sx, sy] of [[x0, y0, 1, 1], [x1, y0, -1, 1], [x0, y1, 1, -1], [x1, y1, -1, -1]]) {
        ctx.fillRect(sx > 0 ? x : x - k, sy > 0 ? y : y - u, k, u); ctx.fillRect(sx > 0 ? x : x - u, sy > 0 ? y : y - k, u, k);
      }
    } };
    props.add(frame);
    try {
      let struck = 0;
      try {
        await animate(220, g, t => { frame.open = easeOut(t); });
        p.eyes = 'wide';
        await wait(160, g);
        p.eyes = dir < 0 ? 'left' : 'right';
        me.moving = true;
        const total = best.turns.filter(q => q.hit).length;
        await throughPoints(g, best.turns, SPEED, { ground: floor, turned: i => {
          const turn = best.turns[i];
          nextColor(me); lightUp(me, turn.side);
          mite.hit = 0;
          if (turn.hit) {
            struck++;
            mite.hit = 1;
            fx.burst(turn.x, turn.y, s, ['#FFFFFF', ...(mite.colors || []), colorNow(me)], 7, 9, 20, 300);
            if (struck === total) killMite(mite);
          }
          const next = best.turns[i + 1];
          if (next) p.eyes = next.x < turn.x ? 'left' : 'right';
        } });
      } finally {
        me.moving = false; me.jump = 0; mite.hit = 0;
        if (geo && me.anchor && base.geom()) { me.y = base.geom().y; me.anchor = { ...me.anchor, dx: me.x - base.geom().x1 }; }
      }
      p.eyes = 'center';
      await animate(200, g, t => { frame.open = 1 - easeOut(t); });
    } finally { props.delete(frame); }
    await wait(200, g);
  },
};
