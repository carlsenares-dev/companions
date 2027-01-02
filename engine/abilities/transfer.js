// Sending itself over (Almost), its way to somewhere far, like a file: it goes piece by piece, tail first.
// Each one lifts off and flies across in a low arc, and over there it's put together again, its number
// counting up. At 99 % everything has arrived but the last piece, the one at its front end, which still
// stands at the start. It waits for it. It looks back. Then the last piece notices, and comes over in
// little hops, as fast as it can, and clicks in.

import { clockNow } from '../clock.js';
import { tick, wait, animate, clamp, lerp, isCurrent, easeInOut } from '../core.js';
import { setShape, spotPoint, spotScale, pulse } from '../companion.js';
import { buildCompanion } from '../rig.js';
import { evilLook } from '../skins.js';
import { goalOrShow } from '../travel.js';
import { props } from '../stage.js';
import { blit } from '../pixels.js';
import * as fx from '../particles.js';
import { filled, textOf } from './percent.js';

const PACKETS = 9, WIDE = 1;     // so many packets of so many columns, and then the last one: what's left at its front end
const GAP = 115;                 // ms from one leaving to the next
const SPEED = 170;               // how fast one flies, its pixels a second

// Its drawing, cut into packets from its tail end to its front end.
function packetsOf(me, now) {
  const look = me.evil ? evilLook(me.design, me.look) : me.look;
  const rig = buildCompanion(look.design || me.design, { ...me.pose, outfit: me.outfit, eyeColors: look.eyes, extra: look.extra, view: me.view, face: me.face, ...me.shape }, now);
  const left = -Math.floor(me.shape.bw / 2), out = Array.from({ length: PACKETS + 1 }, () => []);
  for (const px of rig.px) {
    const c = me.face < 0 ? left + me.shape.bw - 1 - px[0] : px[0] - left;      // (its columns from the tail end)
    out[clamp(Math.floor(c / WIDE), 0, PACKETS)].push(px);
  }
  return { list: out, look };
}

export default {
  label: 'File transfer',
  size: 'big',
  async travel(spot, g) {
    const me = g.me, p = me.pose;
    let end = spotPoint(me, spot);
    if (!end) return;
    const q = { pct: 99, text: textOf(0) };
    let sent = null, endDrawing;
    try {
      setShape(me, 'side', 'side', Math.abs(end.x - me.x) > 2 * me.s ? Math.sign(end.x - me.x) : me.face || 1);
      await wait(220, g);
      p.eyes = 'closed';
      await wait(160, g);
      const x0 = me.x, y0 = me.y, s0 = me.s, s1 = spotScale(me, spot), dist = Math.hypot(end.x - x0, end.y - y0);
      const fly = clamp(dist / (SPEED * s0), 0.45, 1.2) * 1000, rise = clamp(dist * 0.18, 6 * s0, 36 * s0);
      const t0 = clockNow(), arrived = (PACKETS - 1) * GAP + fly;
      let last = 0;                                    // how far the last one has come, 0..1
      const hops = clamp(Math.round(dist / (14 * s0)), 3, 6);
      const lastAt = u => {                            // in little hops, and the last one over the rest of it
        const k = Math.min(hops - 1, Math.floor(u * hops)), h = u * hops - k;
        return { x: lerp(x0, end.x, u), y: lerp(y0, end.y, u) - 4 * h * (1 - h) * (k === hops - 1 ? 13 : 5) * s0 };
      };
      endDrawing = filled(g, () => q);
      // Its packets, each where it is by now; the ones there stand in their places.
      sent = { kind: 'packets', owner: me, drawFront(now) {
        const { list, look } = packetsOf(me, now);
        list.forEach((px, i) => {
          if (i === PACKETS) { const at = lastAt(last); blit(px, at.x, at.y, last > 0.5 ? s1 : s0, now, look); return; }
          const u = clamp((now - t0 - i * GAP) / fly, 0, 1), e = easeInOut(u);
          const cy = 2 * (Math.min(y0, end.y) - rise) - (y0 + end.y) / 2;
          blit(px, lerp(x0, end.x, e), (1 - e) * (1 - e) * y0 + 2 * (1 - e) * e * cy + e * e * end.y, u > 0.5 ? s1 : s0, now, look);
        });
      } };
      props.add(sent);
      me.alpha = 0;
      // Where it's going, every frame. With its window closed nothing is sent any more: all of it is back in one piece.
      const goal = () => {
        const at = goalOrShow(me, spot);
        if (at) end = at; else if (sent) { props.delete(sent); sent = null; }
      };
      let there = 0;
      while (clockNow() - t0 < arrived) {
        await tick(g);
        goal();
        const by = clamp(Math.floor((clockNow() - t0 - fly) / GAP) + 1, 0, PACKETS);
        while (there < by) {
          there++;
          const c = (there - 0.5) * WIDE - me.shape.bw / 2;
          fx.burst(end.x + me.face * c * s1, end.y - 5 * s1, s1, ['#FFFFFF', me.look.color('@h', 0, 0, clockNow())], 3, 5, 0, 200);
        }
        q.text = textOf(99 * there / PACKETS);
      }
      q.text = textOf(99);
      Object.assign(me, { x: end.x, y: end.y, s: s1 });
      // All there but one. It waits. It looks back.
      p.eyes = 'center';
      await animate(520, g, goal);
      setShape(me, 'side', 'side', me.face);
      p.eyes = 'left'; p.variant = 'flat';
      await animate(620, g, goal);
      // There it comes.
      p.variant = 'oh'; p.eyes = 'center';
      await animate(clamp(dist / (SPEED * 0.8 * s0), 0.7, 1.5) * 1000, g, t => { goal(); me.x = end.x; me.y = end.y; last = t; });
      last = 1;
      if (sent) props.delete(sent);
      sent = null;
      me.alpha = 1;
      p.variant = null;
      pulse(me, 'sideSquash');
      fx.star(me.x + me.face * me.shape.bw / 2 * me.s, me.y - 9 * me.s, 420);
      await wait(260, g);
    } finally {
      endDrawing?.();
      if (sent) props.delete(sent);
      me.alpha = 1;
      if (isCurrent(g)) { Object.assign(p, { variant: null, eyes: 'center' }); }
    }
    setShape(me, 'normal', 'front');
    await wait(100, g);
  },
};
