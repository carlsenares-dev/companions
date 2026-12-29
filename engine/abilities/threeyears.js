// Sherlock Holmes goes over the edge, as at the Reichenbach Falls: a chasm opens at his feet, he topples in, and his hat comes
// after him. Three years later an old bookseller with a white beard stands somewhere else altogether. He throws off the
// beard, and it's him.

import { env, wait, animate, lerp, rand, pick, clamp, easeOut, easeInOut, isCurrent, readable } from '../core.js';

import { setShape, snapShape, spotPoint, spotScale, pulse } from '../companion.js';
import { goalOrShow } from '../travel.js';
import { props } from '../stage.js';
import { blit, sprite, square } from '../pixels.js';
import { inkAt } from '../ink.js';
import { drawText, textWidth, wrap } from '../pixelfont.js';
import { spoken } from '../speech.js';
import * as fx from '../particles.js';
import { placeOn, settingOff, onSpot } from './footing.js';
import { EMPTY } from './weapons.js';

const WIDE = 8, DEEP = 4;        // half the chasm's width, and how much of it one sees (his pixels)
const ROCK = ['#4B5263', '#363B49', '#262A35', '#1B1E27'], WATER = ['#FFFFFF', '#CFE6F5', '#9CC7E6'];
const LATER = 1250;              // how long three years are (ms)
const BOOKS = sprite(`
.rrrrrrr
.rRwwwwr
bbbbbbb.
bBwwwwb.`, { r: '#B24A3C', R: '#E8C25A', b: '#3F6B9A', B: '#E8C25A', w: '#F3EAD3' }, -4, -4);

// The chasm in the ground at at(), `open` 0 to 1: rock, and the water that falls into it.
function chasm(me, at) {
  const o = { kind: 'chasm', owner: me, open: 0, s: me.s, alpha: 1 };
  let next = 0;
  o.draw = now => {
    const { x, y } = at(), s = o.s, ctx = env.ctx, w = Math.round(WIDE * o.open);
    if (w < 1) return;
    for (let r = 0; r < DEEP; r++) {
      const half = Math.round(w * (1 - r * 0.13)) - (r ? 1 : 0);
      ctx.fillStyle = ROCK[r]; ctx.fillRect(Math.round(x) - half * s, Math.round(y) + r * s, 2 * half * s, s);
      for (let c = -half; c < half; c++) {
        const f = (c * 7 + Math.floor(now / 70) - r * 2) % 9;
        if ((c + 40) % 4 < 2 && f >= 0 && f < 4) { ctx.fillStyle = WATER[(c + 40 + r) % 3]; ctx.fillRect(Math.round(x) + c * s, Math.round(y) + r * s, s, s); }
      }
    }
    // Rough edges to both sides of it.
    for (const side of [-1, 1]) for (let k = 0; k < 4; k++) {
      const high = [1, 3, 2, 1][k], c = side > 0 ? w - 1 + k : -w - k;
      ctx.fillStyle = ROCK[k % 2]; ctx.fillRect(Math.round(x) + c * s, Math.round(y) - high * s, s, high * s);
      ctx.fillStyle = '#7C869A'; ctx.fillRect(Math.round(x) + c * s, Math.round(y) - high * s, s, s);
    }
    if (o.open > 0.6 && now > next) {
      next = now + 45;
      fx.emit({ kind: 'square', x: x + rand(-w, w) * s, y: y + s, vx: rand(-2, 2) * s, vy: -rand(8, 20) * s, g: 14 * s, life: rand(520, 950), size: rand(0.7, 1.6), color: pick(WATER), fade: 0.7 });
    }
  };
  props.add(o);
  return o;
}
// His hat by itself, the top rows of his drawing: at() is the middle under its brim.
function hatProp(me) {
  const { body } = me.look.design || me.design;
  const px = body.art.slice(0, 4).flatMap((row, r) => [...row].flatMap((ch, c) => (ch === '.' ? [] : [square(c - 5, r - 4, '@' + ch, inkAt(body, 'front', c, r))])));
  const o = { kind: 'hat', owner: me, x: 0, y: 0, floor: Infinity, alpha: 1 };
  o.drawFront = now => {
    const ctx = env.ctx; ctx.save(); ctx.beginPath(); ctx.rect(-1e5, -1e5, 2e5, o.floor + 1e5); ctx.clip();
    blit(px, o.x - Math.floor(me.s / 2), o.y, me.s, now, me.look);
    ctx.restore();
  };
  props.add(o);
  return o;
}
// The card between two scenes of a silent film.
function card(me, at) {
  const u = Math.max(1, Math.round(readable(me.s) * 0.5)), lines = wrap(spoken('Three years later'), 1, 46), o = { kind: 'titlecard', owner: me, alpha: 0 };
  o.drawFront = () => {
    const wide = Math.max(...lines.map(l => textWidth(l))), w = (wide + 14) * u, h = (12 + 9 * lines.length) * u, q = at(), ctx = env.ctx;
    const x = Math.round(clamp(q.x - w / 2, 2, Math.max(2, env.W - w - 2))), y = Math.round(clamp(q.y - 14 * me.s - h, 2, env.H));
    ctx.save(); ctx.globalAlpha *= o.alpha;
    ctx.fillStyle = '#17151A'; ctx.fillRect(x, y, w, h);
    ctx.fillStyle = '#EFE6CF';
    for (const [a, b, c, d] of [[2, 2, wide + 10, 1], [2, h / u - 3, wide + 10, 1], [2, 2, 1, h / u - 4], [wide + 11, 2, 1, h / u - 4]]) ctx.fillRect(x + a * u, y + b * u, c * u, d * u);
    lines.forEach((l, k) => drawText(ctx, l, x + (7 + (wide - textWidth(l)) / 2) * u, y + (7 + 9 * k) * u, u, '#EFE6CF'));
    ctx.restore();
  };
  props.add(o);
  return o;
}

export default {
  label: 'In disguise',
  size: 'medium',
  async travel(spot, g, start) {
    const me = g.me, p = me.pose, s0 = me.s, s1 = spotScale(me, spot);
    let end = spotPoint(me, spot);
    if (!end) return;
    const from = placeOn(start, me.x, me.y), dir = Math.sign(end.x - me.x) || 1, gone = [];
    const put = o => { gone.push(o); return o; };
    try {
      setShape(me, 'normal', 'front');
      const pit = put(chasm(me, from));
      let hat = null;
      await settingOff(g, start, from, async g => {
        p.eyes = 'down';
        await animate(420, g, t => { pit.open = easeOut(t); });
        p.eyes = 'wide'; me.rotAround = 'feet';
        // He sways on the edge of it.
        Object.assign(p, { armL: 'up', armR: 'up' });
        await animate(780, g, t => { me.rot = dir * 0.16 * Math.sin(t * 8.5) * (0.5 + 0.5 * t); });
        const a = me.rot;
        hat = put(hatProp(me)); hat.x = me.x; hat.y = me.y - (me.shape.bh + me.shape.leg - 4) * s0; hat.floor = me.y;
        p.variant = 'bare'; p.grip = EMPTY;
        await animate(520, g, t => { me.rot = lerp(a, dir * 1.45, t * t); me.sink = clamp((t - 0.25) / 0.75, 0, 1) ** 2; });
        me.alpha = 0; me.sink = 0; me.rot = 0;
      });
      // The hat needs a moment.
      const see = () => { const q = goalOrShow(me, spot); if (q) { end = q; me.x = q.x; me.y = q.y; me.s = s1; } };
      const y0 = hat.y;
      await animate(520, g, t => { see(); hat.y = y0 + Math.sin(t * 9) * 0.5 * s0; });
      await animate(330, g, t => { see(); hat.y = y0 + (hat.floor + 6 * s0 - y0) * t * t; });
      props.delete(hat);
      animate(320, g, t => { pit.open = 1 - easeInOut(t); }).then(() => props.delete(pit), () => {});
      const title = put(card(me, () => end));
      await animate(LATER, g, t => { see(); title.alpha = clamp(Math.min(t * 6, (1 - t) * 6), 0, 1); });
      props.delete(title);
      // An old man with books.
      see();
      const there = onSpot(g, spot);
      Object.assign(p, { variant: 'old', grip: EMPTY, armL: 0.5, armR: 0.5, eyes: 'center', armsFront: true });
      setShape(me, 'normal', 'front'); snapShape(me);
      me.alpha = 1;
      const books = put({ kind: 'books', owner: me, alpha: 1, drop: 0, drawFront(now) { blit(BOOKS, me.x, me.y - (3 - this.drop) * s1, s1, now, null); } });
      props.add(books);
      await wait(520, there);
      p.eyes = 'left'; await wait(340, there); p.eyes = 'right'; await wait(340, there); p.eyes = 'center'; await wait(260, there);
      // Off with it.
      p.variant = null; p.grip = null; p.armsFront = false; Object.assign(p, { armL: 'up', armR: 'up', eyes: 'wide' });
      pulse(me, 'stretch');
      const y = me.y - 8 * s1;
      for (let k = 0; k < 16; k++) fx.emit({ kind: 'square', x: me.x + rand(-4, 4) * s1, y: y + rand(-2, 3) * s1, vx: rand(-12, 12) * s1, vy: -rand(4, 16) * s1, g: 40 * s1, life: rand(500, 850), size: rand(0.8, 1.5), color: k % 4 ? '#EDEAE2' : '#2B2931', fade: 0.8 });
      fx.star(me.x - 6 * s1, y - 4 * s1, 420); fx.star(me.x + 6 * s1, y - 6 * s1, 520);
      p.variant = 'aha';
      await animate(230, there, t => { books.drop = 3 * t * t; });
      fx.puff(me.x, me.y, s1);
      await wait(420, there);
      await animate(260, there, t => { books.alpha = 1 - t; });
      await wait(120, there);
    } finally {
      for (const o of gone) props.delete(o);
      me.sink = 0;
      if (isCurrent(g)) { Object.assign(me, { rot: 0, alpha: 1 }); Object.assign(p, { variant: null, grip: null, armL: 'side', armR: 'side', armsFront: false, eyes: 'center' }); }
    }
  },
};
