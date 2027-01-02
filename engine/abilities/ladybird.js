// A ladybird comes along, and the Tin Woodman holds quite still for it. Up his leg it goes, over the plate, over his nose and up the funnel,
// as ladybirds do, always to the very top. There it turns round once and flies off. He has held still for so long that he has to creak
// himself loose before he can wave.

import { animate, clamp, clockNow, easeInOut, isCurrent, lerp, tick, wait } from '../core.js';
import { setShape, standHere } from '../companion.js';
import { props } from '../stage.js';
import { mirror, sprite, blit } from '../pixels.js';
import * as fx from '../particles.js';
import { squeaks } from './tinparts.js';

const COLORS = { R: '#E23B3F', r: '#FF8A80', k: '#2A2430', w: '#DCE6F2' };
// From the side, from above (climbing), and as it flies, with its wings up and down.
const WALKS = ['.rRR..\nRkRRkk\nRRRkRk\n.k.k..', '.rRR..\nRkRRkk\nRRRkRk\nk.k.k.'].map(rows => sprite(rows, COLORS, -3, -4));
const CLIMBS = ['.kkk.\nrRkRR\nRkRkR\nRRkRR\n.RkR.', '.kkk.\nrRkRR\nRRkRR\nRkRkR\n.RkR.'].map(rows => sprite(rows, COLORS, -2, -2));
const FLIES = ['ww..ww\n.ww.w.\n.rRRkk\n.RkRRk', '......\n......\n.rRRkk\nwRkRRk\nww.w..'].map(rows => sprite(rows, COLORS, -3, -5));
const LEFT = new Map([...WALKS, ...FLIES].map(px => [px, mirror(px)]));

// Where it sits on top of him, whatever he has on his head just now: its middle is one below the highest square there.
function perch(me) {
  let top = Infinity;
  for (const q of me.rig?.px ?? []) if (Math.abs(q[0]) <= 1 && q[1] < top) top = q[1];
  return top < Infinity ? top + 1 : -16;
}
// It, so many of his pixels from his feet: it goes where he goes. how: 'flies', 'walks' (facing way) or 'climbs'. sits: up there, on
// whatever that is by now; when it is gone from under it (a high hat taken off), it flies.
function ladybird(me) {
  const o = { kind: 'ladybird', owner: me, x: 0, y: 0, way: 1, how: 'flies', still: false, sits: false,
    drawFront(now) {
      if (o.sits) { const y = perch(me); if (y > o.y + 2) Object.assign(o, { how: 'flies', still: false, sits: false }); else o.y = y; }
      const two = o.how === 'flies' ? FLIES : o.how === 'walks' ? WALKS : CLIMBS, px = two[o.still ? 0 : Math.floor(now / (o.how === 'flies' ? 60 : 130)) % 2];
      blit(o.way < 0 && o.how !== 'climbs' ? LEFT.get(px) : px, me.x + Math.round(o.x) * me.s, me.y + Math.round(o.y) * me.s, me.s, now, null);
    } };
  props.add(o);
  return o;
}

export default {
  label: 'Ladybird visit',
  size: 'small',
  async idle(g) {
    const me = g.me, p = me.pose, s = me.s;
    standHere(me);
    setShape(me, 'normal', 'front');
    // It comes from the side of his free hand, unless there is no room for it there.
    const from = me.x > 26 * s ? -1 : 1, look = from > 0 ? 'right' : 'left', it = ladybird(me);
    const goes = (ms, to, ease = t => t, lift = 0) => { const a = { x: it.x, y: it.y }; return animate(ms, g, t => { const k = ease(t); it.x = lerp(a.x, to.x, k); it.y = lerp(a.y, to.y, k) - lift * Math.sin(Math.PI * k); }); };
    try {
      Object.assign(it, { x: from * 24, y: -24, way: -from });
      p.eyes = look;
      await goes(900, { x: from * 9, y: 0 }, easeInOut, 0);
      Object.assign(it, { how: 'walks', still: true });
      await wait(260, g);
      // Nobody move.
      p.eyes = 'down';
      it.still = false;
      await goes(520, { x: from * 5, y: 0 });
      p.eyes = 'wide';
      Object.assign(it, { how: 'climbs', y: -2 });       // (its feet on the ground, and not in it)
      // Up it goes, with a rest on the plate and one on his nose.
      await goes(180, { x: from * 2, y: -3 });
      await goes(620, { x: 0, y: -5 });
      p.eyes = 'down';
      it.still = true;
      await wait(520, g);
      it.still = false;
      await goes(560, { x: 0, y: -9 });
      it.still = true;
      p.eyes = 'center';
      // (It tickles.)
      await animate(520, g, t => { me.rot = 0.035 * Math.sin(t * 6 * Math.PI) * (1 - t); });
      me.rot = 0;
      it.still = false;
      p.eyes = 'up';
      await animate(760, g, t => { it.y = lerp(-9, perch(me), t); });
      Object.assign(it, { still: true, sits: true });
      for (const end = clockNow() + 520; it.sits && clockNow() < end;) await tick(g);
      // Off.
      Object.assign(it, { how: 'flies', still: false, sits: false, way: from });
      const a = { x: it.x, y: it.y }, t0 = clockNow();
      const flown = () => { const t = clamp((clockNow() - t0) / 1300, 0, 1); it.x = a.x + from * 26 * t * t; it.y = a.y - 16 * t - 2 * Math.sin(t * 9); it.alpha = clamp((1 - t) * 4, 0, 1); };
      p.eyes = look;
      await animate(560, g, flown);
      // And now he can't move.
      const arm = from > 0 ? 'armR' : 'armL';
      for (const k of [0.5, 1.1, 1.9]) {
        squeaks(me, me.x + from * 7 * s, me.y - 7 * s);
        const was = typeof p[arm] === 'number' ? p[arm] : 0;
        await animate(130, g, t => { flown(); p[arm] = lerp(was, k, t); me.rot = -from * 0.03 * Math.sin(Math.PI * t); });
        await animate(170, g, flown);
      }
      props.delete(it);
      me.rot = 0;
      fx.heart(me.x, me.y - 19 * s, s);
      p.eyes = 'closed';
      await animate(900, g, t => { p[arm] = 2.1 + 0.35 * Math.sin(t * 6 * Math.PI); });
      p[arm] = 'side';
      p.eyes = 'center';
      await wait(200, g);
    } finally {
      props.delete(it);
      p.armL = p.armR = 'side';
      if (isCurrent(g)) { me.rot = 0; p.eyes = 'center'; }
    }
  },
};
