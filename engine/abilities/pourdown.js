// The way down for a cat that is liquid: it melts where it is, pours itself over the edge in a
// stream of fur, stripes and all, gathers in a puddle at the bottom, ears first, and rises out of
// it. It's only a way down ("down": true): asked to go up, it takes the general way it uses most.

import { env, wait, animate, clamp, lerp } from '../core.js';
import { spotPoint, spotScale } from '../companion.js';
import { upInstead } from '../travel.js';
import { props } from '../stage.js';
import { melt, rise, puddle, furOf } from './meltdown.js';

const WIDE = 4;                  // the stream's width, its pixels
const FALL = 85;                 // how fast its head falls, its pixels a second (within reason)
const HEAP = [0, 0, 2, 5];       // a heap of fur, from the ground up: how much narrower each row is

// The stream between two points: st = { from, to (points), head, tail (0..1, how far its ends are
// along), top, bottom (0..1, how much of it lies up there and down there) }.
function streamProp(me, st) {
  const o = { kind: 'catStream', owner: me, drawFront(now) {
    const s = me.s, ctx = env.ctx, [fur, shade, mark] = furOf(me), puddleW = me.design.body.variants.melt.art[0].length;
    const heap = (at, k, ears) => {
      const w = Math.round(puddleW * Math.sqrt(k)), rows = k > 0.7 ? 4 : k > 0.35 ? 3 : k > 0.08 ? 2 : k > 0 ? 1 : 0;
      for (let r = 0; r < rows; r++) {
        const ww = w - HEAP[r];
        if (ww < 2) break;
        ctx.fillStyle = r ? fur : shade;
        ctx.fillRect(Math.round(at.x - ww * s / 2), Math.round(at.y - (r + 1) * s), ww * s, s);
      }
      if (ears && k > 0.6) for (const c of [-4, 3]) { ctx.fillStyle = fur; ctx.fillRect(Math.round(at.x + c * s), Math.round(at.y - (rows + 1) * s), s, s); }
    };
    heap(st.from, st.top, false);
    heap(st.to, st.bottom, true);
    // The fur in the air, row by row: it falls ever faster, so it curves over toward where it lands.
    const h = st.to.y - st.from.y, xAt = y => lerp(st.from.x, st.to.x, Math.sqrt(clamp((y - st.from.y) / h, 0, 1)));
    const y0 = st.from.y + h * st.tail ** 2, y1 = st.from.y + h * st.head ** 2;
    for (let y = y0, k = 0; y < y1; y += s, k++) {
      const x = xAt(y), next = xAt(Math.min(y + s, y1)), end = Math.min(k, (y1 - y) / s), w = end < 1 ? WIDE - 2 : WIDE;   // (its ends are rounded)
      const row = Math.floor((y - st.from.y) / s - now / 28);
      ctx.fillStyle = ((row % 6) + 6) % 6 < 2 ? mark : fur;
      const l = Math.min(x, next) - w * s / 2, r = Math.max(x, next) + w * s / 2;
      ctx.fillRect(Math.round(l), Math.round(y), Math.round(r - l), Math.ceil(Math.min(s, y1 - y)));
    }
  } };
  props.add(o);
  return o;
}

export default {
  label: 'Flows down',
  size: 'big',
  down: true,
  async travel(spot, g, from) {
    const me = g.me, s = me.s;
    let end = spotPoint(me, spot);
    if (!end) return;
    if (end.y < me.y + 4 * s) return upInstead(spot, g, from);
    await melt(g, 700);
    const st = { from: { x: me.x, y: me.y }, to: { ...end }, head: 0, tail: 0, top: 1, bottom: 0 };
    const fall = clamp((end.y - me.y) / (FALL * s), 0.35, 0.9) * 1000, stream = streamProp(me, st);
    me.alpha = 0;                                              // (all of it is in the stream now)
    try {
      const live = () => { st.to = spotPoint(me, spot) || st.to; };
      await animate(fall, g, t => { live(); st.head = t; st.top = 1 - 0.35 * t; });
      await animate(620, g, t => { live(); st.top = 0.65 * (1 - t); st.bottom = 0.6 * t; });
      st.top = 0;
      await animate(fall * 0.8, g, t => { live(); st.tail = t; st.bottom = 0.6 + 0.4 * t; });
      end = spotPoint(me, spot) || end;
      me.x = end.x; me.y = end.y; me.s = spotScale(me, spot);
      puddle(me);
    } finally { me.alpha = 1; props.delete(stream); }
    await wait(420, g);
    await rise(g);
    await wait(150, g);
  },
};
