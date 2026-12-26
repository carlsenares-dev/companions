// The Easter Bunny's basket (egghunt.js, basketnap.js): a wicker basket a little wider at its rim,
// woven in shades of willow, with a twisted handle arching over it and soft filling in it (green
// Easter grass, or straw to sleep on), painted eggs peeking out over its rim. Not an ability itself.
//
// basketPx(w, h, opts) draws it from (0, 0), the middle of its bottom, w of its pixels wide at the
// rim and h tall: the handle (`handle` pixels above the rim, 0 for none) and the rest apart, so the
// handle can go behind whoever sits in it.

import { env, hash } from '../core.js';
import { props } from '../stage.js';
import { blit } from '../pixels.js';
import { pawsOf } from './pebble.js';
import { eggPx } from './paintedeggs.js';

const WILLOW = { rim: '#E9C27F', light: '#D6A15A', mid: '#B57D3D', dark: '#8A5A2B' };
const FILLINGS = { grass: ['#7FD06A', '#5DB34A', '#A6E38C'], straw: ['#F4D98A', '#E3BE5E', '#FFF0BE', '#CFA44A'] };

// { back: the handle, front: the basket, its filling and the eggs } as pixels.
// eggs: the looks of the eggs peeking out, spread along it; filling: 'grass' or 'straw'.
export function basketPx(w, h, { handle = 0, eggs = [], filling = 'grass', now = 0, seed = 1 } = {}) {
  const half = Math.floor(w / 2), back = [], front = [];
  // The handle: a twisted arc from one end of the rim to the other.
  if (handle > 0) {
    const a = half - 1, top = c => -h - Math.max(1, Math.round(handle * Math.sqrt(Math.max(0, 1 - (c / a) ** 2))));
    for (let c = -a; c <= a; c++) {
      // Down to where the column further out starts (to the rim at the ends), so the steep parts have no gaps.
      const y = top(c), lowest = Math.abs(c) === a ? -h - 1 : top(c + (c < 0 ? -1 : 1)) - 1;
      for (let r = y; r <= Math.max(y, lowest); r++) back.push([c, r, (c + r + 40) % 2 ? WILLOW.light : WILLOW.mid]);
    }
  }
  // The filling, ragged over the rim, and the eggs peeking out of it (their top two rows).
  const fill = FILLINGS[filling];
  for (let c = -half + 1; c < half; c++) {
    const k = hash(c, seed, 5);
    if (k < 0.75) front.push([c, -h - 1, fill[Math.floor(hash(c, seed, 6) * fill.length)]]);
    if (k < 0.18) front.push([c, -h - 2, fill[Math.floor(hash(c, seed, 7) * fill.length)]]);
  }
  eggs.forEach((look, i) => {
    const ec = eggs.length === 1 ? 0 : Math.round(-half + 3 + (i * (w - 7)) / (eggs.length - 1));
    for (const [c, r, col] of eggPx(look, now)) if (r <= -5 && Math.abs(ec + c) < half) front.push([ec + c, r + 4 - h, col]);
  });
  // The rim, twisted, and the woven body, narrowing a little toward the bottom.
  for (let c = -half; c <= half; c++) front.push([c, -h, (c + 20) % 2 ? WILLOW.rim : WILLOW.light]);
  for (let k = 1; k < h; k++) {
    const r = -h + k, edge = half - Math.ceil(k / 2), bottom = k === h - 1;
    for (let c = -edge; c <= edge; c++) {
      const woven = (Math.floor((c + 40) / 2) + k) % 2 ? WILLOW.light : WILLOW.mid;
      front.push([c, r, bottom || Math.abs(c) === edge ? WILLOW.dark : woven]);
    }
  }
  return { back, front };
}

// The basket as a prop. Held (`held`: its owner holds it by the handle, `lift` of its pixels above
// its paws, the whole of it in front), or standing on a surface at x (the handle behind whoever
// sits in it). Its eggs are
// b.eggs (take them out as they go). Held, it goes where its owner goes: down a hole too, and out
// of sight with it.
export function basketProp(me, { w, h, handle, eggs = [], filling = 'grass', held = false, lift = 0, ledge = null, x = me.x }) {
  const q = ledge?.geom(), seed = Math.floor(hash(w, h, eggs.length) * 999) + 1;
  const b = { kind: 'basket', redraw: 'still', owner: me, w, h, handle, eggs: [...eggs], filling, held, ledge: q ? ledge : null, dx: q ? x - q.x1 : 0, x, y: q ? q.y : me.y, s: me.s, alpha: 1 };
  const where = () => {
    if (!b.held) return { x: b.x, y: b.y };
    const p = pawsOf(me);
    return { x: p.x, y: p.y + (h + handle - lift) * me.s };
  };
  const paint = (now, part) => {
    if (b.held && me.alpha <= 0) return;
    const px = basketPx(w, h, { handle, eggs: b.eggs, filling, now, seed });
    const at = where(), ctx = env.ctx, s = b.held ? me.s : b.s;
    ctx.save();
    if (b.held) {
      ctx.globalAlpha *= me.alpha;
      if (me.sink > 0) {                                     // down a hole with its owner, cut off at the surface
        ctx.beginPath(); ctx.rect(-1e5, -1e5, 2e5, me.y + 1e5); ctx.clip();
        at.y += me.sink * (me.shape.bh + me.shape.leg) * me.s;
      }
    }
    blit(part === 'back' ? px.back : px.front, at.x - s / 2, at.y, s, now, null);
    if (b.held && part === 'front') blit(px.back, at.x - s / 2, at.y, s, now, null);
    ctx.restore();
  };
  if (!held) b.draw = now => paint(now, 'back');
  b.drawFront = now => paint(now, 'front');
  props.add(b);
  return b;
}
