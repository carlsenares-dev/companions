// Its head is full (Clawd). It wants to remember a key, so in it goes, into its head. But there's a fish as
// well, and a cup, an umbrella, a sock, a cheese, and every one goes in too, and its head gets bigger and
// squarer each time, until it's a huge trembling block with two small eyes. So it squeezes itself together,
// smaller and smaller, down to a tiny brick, and pop, it's itself again. Now, what was it about? The key
// has come out and lies on top of its head. It looks left. It looks right. Nothing. Then the key slips down
// in front of it. Oh!

import { env, wait, animate, clamp, lerp, isCurrent, easeOut, easeInOut, rand } from '../core.js';
import { setShape, handPoint } from '../companion.js';
import { baseOf } from '../travel.js';
import { standHere } from '../acts.js';
import { props } from '../stage.js';
import { sprite, blit } from '../pixels.js';
import * as fx from '../particles.js';
import { sized, tinyUnit } from './crabparts.js';

// What it wants to remember, first of all, and what else there is. Each stands on its bottom row's middle.
const INK = { k: '#8A6410', y: '#F2C230', Y: '#FFE48A', b: '#2D6FB8', B: '#5AA7EE', w: '#FFFFFF', e: '#1E1E24', c: '#F4F1EA', d: '#B9B2A4', o: '#6B4326', r: '#D8433B', R: '#F0776C',
  t: '#2F9C95', T: '#6CC9C1', g: '#4FA25A', G: '#86CF7C', h: '#C98A1B', s: '#7A5BC8', S: '#A78BEA' };
const art = rows => { const list = rows.trim().split('\n'), w = Math.max(...list.map(l => l.length)); return sprite(rows, INK, -(w >> 1), -list.length); };
export const KEY = art(`
.yyy......
yY.yy.....
y...yyyyyy
yy.yy..k.k
.yyy...k.k
`);
export const THINGS = [art(`
....bb....
b.bBBBBb..
bbBBBBweB.
bbBBBBBBB.
b.bBBBBb..
....bb....
`), art(`
.d..d...
..d..d..
Tooooo..
tttttttt
ttttt..t
tttttttt
.tttt...
`), art(`
.....r.....
...rRrRr...
.rrRrrrRrr.
rrRrrrrrRrr
r..r.k.r..r
.....k.....
.....k.....
...k.k.....
...kkk.....
`), art(`
..wwww
..gggg
..GGGG
..gggg
.gGGGG
gGGGGg
.gggg.
`), art(`
.....yy
...yyYy
.yyYYYy
yyyyyyy
yYhYYYy
yYYYYhy
yyyyyyy
`)];
// Its size with so many things in its head: wide, high.
const SIZES = [[12, 4], [13, 6], [14, 8], [15, 10], [16, 12], [17, 14], [18, 16]];
// How small it squeezes itself, and in how many goes.
const SQUEEZE = [[15, 13], [13, 9], [10, 6], [8, 4], [7, 2]];

const topOf = me => me.y - me.jump + me.bob - (me.shape.bh + me.shape.leg) * me.s;

export default {
  label: 'Full head',
  size: 'medium',
  async idle(g) {
    const me = g.me, p = me.pose, u = () => tinyUnit(me);
    standHere(me);
    setShape(me, 'normal', 'front');
    const q = me.anchor && baseOf(me.anchor).geom(), wide = q ? clamp(Math.floor(2 * Math.min(me.x - q.x1, q.x2 - me.x) / me.s) - 2, 12, 18) : 18;
    const size = n => sized(me, Math.min(SIZES[n][0], wide), SIZES[n][1], 1);
    // What is in the air, each at (x, y); on its way into its head only what is over its top edge shows.
    const list = new Set();
    const air = { kind: 'thoughts', owner: me, draw(now) {
      const ctx = env.ctx;
      for (const o of list) {
        ctx.save();
        ctx.beginPath(); ctx.rect(-1e5, -1e5, 2e5, 1e5 + topOf(me)); ctx.clip();
        blit(o.art, o.x, o.y, u(), now, null);
        ctx.restore();
      }
    } };
    const front = { kind: 'keyOut', owner: me, at: null, alpha: 1, drawFront(now) { if (front.at) { const at = front.at(); blit(KEY, at.x, at.y, u(), now, null); } } };
    props.add(air); props.add(front);
    // One thing comes from the side in a curve, and in it goes from above.
    const into = async (o, side, ms) => {
      const x0 = clamp(me.x + side * 17 * me.s, 5 * me.s, env.W - 5 * me.s), y0 = topOf(me) - 2 * me.s;
      p.eyes = side < 0 ? 'left' : 'right';
      list.add(o);
      await animate(ms, g, t => {
        const over = topOf(me) - 5 * me.s, down = topOf(me) + 10 * u();
        const f = clamp(t / 0.62, 0, 1), d = clamp((t - 0.62) / 0.38, 0, 1);
        o.x = lerp(x0, me.x, easeInOut(f));
        o.y = lerp(lerp(y0, over, f) - 4 * me.s * 4 * f * (1 - f), down, d * d);
        if (t > 0.45) p.eyes = 'up';
      });
      list.delete(o);
    };
    try {
      // The key. This is what it's about.
      const key = { art: KEY, x: me.x, y: 0 };
      list.add(key);
      p.eyes = 'up'; p.armL = p.armR = 'up';
      await animate(1000, g, t => { key.x = me.x; key.y = topOf(me) - (3 + Math.sin(t * 7) * 0.5) * me.s - (1 - easeOut(clamp(t * 4, 0, 1))) * 6 * me.s; });
      fx.star(me.x + 3 * me.s, topOf(me) - 7 * me.s, 420, { color: '#FFD25A' });
      await wait(200, g);
      await animate(240, g, t => { key.y = lerp(topOf(me) - 3 * me.s, topOf(me) + 6 * u(), t * t); });
      list.delete(key);
      size(1);
      p.armL = p.armR = 'side'; p.eyes = 'closed';
      await wait(420, g);
      // But there's this as well, and that, and it goes ever quicker.
      for (const [i, thing] of THINGS.entries()) {
        await into({ art: thing, x: 0, y: 0 }, i % 2 ? 1 : -1, 620 - 70 * i);
        size(i + 2);
        me.shape.bh = Math.max(2, me.shape.bh - 1);           // (it gives a little under it)
        p.eyes = 'wide';
        await wait(i < 2 ? 200 : 110, g);
      }
      // Full. It trembles, and holds on to itself.
      p.armL = p.armR = 'up';
      await animate(850, g, t => {
        me.rot = 0.03 * Math.sin(t * 60) * (0.4 + t);
        me.target.bw = Math.min(18, wide) + (Math.floor(t * 14) % 2);
        if (rand(0, 1) < 0.1) fx.emit({ kind: 'square', x: me.x + rand(-8, 8) * me.s, y: topOf(me), vx: rand(-4, 4) * me.s, vy: -10 * me.s, g: 24 * me.s, life: 500, size: 0.7, color: '#8FD3F7', fade: 0.9 });
      });
      me.rot = 0;
      // Together with it, bit by bit.
      p.eyes = 'closed'; p.armL = p.armR = 'side';
      for (const [bw, bh] of SQUEEZE) {
        sized(me, Math.min(bw, wide), bh, bh > 4 ? 1 : 0, { at: true });
        for (const side of [-1, 1]) fx.emit({ kind: 'square', x: me.x + side * (bw / 2 + 1) * me.s, y: me.y - bh / 2 * me.s, vx: side * 9 * me.s, vy: -2 * me.s, life: 320, size: 0.8, color: '#EDE7DF', shrink: true, fade: 0.8 });
        await wait(bh > 4 ? 190 : 230, g);
      }
      p.legs = 'none'; p.armL = p.armR = 'none';
      await wait(300, g);
      p.eyes = 'center';
      await wait(560, g);
      // Pop! And out comes the key.
      Object.assign(p, { legs: 'stand', armL: 'up', armR: 'up', eyes: 'wide' });
      me.shape = { ...me.shapes.stretch };
      setShape(me, 'normal', 'front');
      fx.puff(me.x, me.y - 2 * me.s, me.s);
      const fall = { h: 0, x: 0 };
      front.at = () => ({ x: me.x + fall.x * me.s, y: topOf(me) - fall.h * me.s });
      await animate(520, g, t => { fall.h = 4 * 9 * t * (1 - t); });
      me.shape = { ...me.shapes.squash };
      Object.assign(p, { armL: 'side', armR: 'side', eyes: 'center' });
      await wait(480, g);
      // What was it again? Not on the left. Not on the right.
      for (const [eyes, ms] of [['left', 560], ['right', 560], ['down', 360], ['center', 360]]) { p.eyes = eyes; await wait(ms, g); }
      // There it goes, over the edge, right in front of its feet.
      const from = topOf(me), room = q ? [me.x - q.x1, q.x2 - me.x].map(w => w / me.s - 5) : [9, 9];
      const side = room[1] >= Math.min(9, room[0]) ? 1 : -1, far = clamp(room[side > 0 ? 1 : 0], 4, 9);
      let y = from;
      front.at = () => ({ x: me.x + fall.x * me.s, y });
      await animate(260, g, t => { fall.x = side * far * 0.55 * t; });
      await animate(230, g, t => { fall.x = side * far * lerp(0.55, 1, t); y = lerp(from, me.y, t * t); });
      p.eyes = 'down';
      await animate(160, g, t => { y = me.y - 4 * 1.2 * me.s * t * (1 - t); });
      await wait(260, g);
      p.eyes = 'wide';
      me.shape = { ...me.shapes.stretch };
      await wait(420, g);
      // Up with it. That's what it was!
      p[side > 0 ? 'armR' : 'armL'] = 'up'; p.eyes = 'closed';
      front.at = () => { const h = handPoint(me, side > 0 ? 'R' : 'L'); return { x: h.x + side * 2 * u(), y: h.y - me.s }; };
      fx.star(me.x + side * 10 * me.s, topOf(me) - 5 * me.s, 520, { color: '#FFD25A' });
      for (let i = 0; i < 2; i++) await animate(280, g, t => { me.jump = 4 * 2.5 * me.s * t * (1 - t); });
      me.jump = 0;
      await wait(300, g);
      await animate(220, g, t => { front.alpha = 1 - t; });
    } finally {
      props.delete(air); props.delete(front);
      if (isCurrent(g)) { Object.assign(p, { eyes: 'center', legs: 'stand', armL: 'side', armR: 'side' }); me.rot = me.jump = 0; setShape(me, 'normal', 'front'); }
    }
  },
};
