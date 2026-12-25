// By drive (Clack), its way to somewhere far: a drive comes up out of the ground under it, it drops into the slot,
// clunk, and it whirrs in there, and grinds. What's on it goes over to another drive, and there somebody presses
// the button, and out it pops like a slice of toast.

import { clockNow } from '../clock.js';
import { env, wait, animate, lerp, clamp, rand, easeOut } from '../core.js';
import { setShape, spotPoint, spotScale } from '../companion.js';
import { goalOrShow } from '../travel.js';
import { props } from '../stage.js';
import * as fx from '../particles.js';

const FRONT = [
  'LLLLLLLLLLLLLLLLLLLLL',
  'LkkkkkkkkkkkkkkkkkkkD',
  'LCCCCCCCCCCCCCCCCCCCD',
  'LCCCCCCCCCCCCCCCCCCCD',
  'LCDDDDDDCCCCCCCgCbbbD',
  'LCCCCCCCCCCCCCCCCbbbD',
  'LCDDDDDDCCCCCCCCCCCCD',
  'DDDDDDDDDDDDDDDDDDDDD',
];
const COLORS = { L: '#F3EDDD', C: '#DDD3BD', D: '#B3A78C', k: '#26262C', b: '#C6BA9E' };
const HIGH = FRONT.length;

// A drive at at() (the middle of its foot), `up` 0..1 out of the ground; busy: its light flickers; pressed: its button.
function driveAt(me, at) {
  const prop = { kind: 'diskdrive', owner: me, up: 0, busy: false, pressed: false, shake: 0, done: () => props.delete(prop),
    top: () => { const q = at(); return q && { x: q.x, y: q.y - Math.round(HIGH * prop.up) * me.s }; },
    drawFront(now) {
      const q = at(), ctx = env.ctx, s = me.s, rows = Math.round(HIGH * prop.up);
      if (!q || rows <= 0) return;
      const X = Math.round(q.x + s / 2 - FRONT[0].length * s / 2) + Math.round(Math.sin(now / 13) * prop.shake) * Math.max(1, Math.round(s / 3)), Y = Math.round(q.y) - rows * s;
      const lit = prop.busy && Math.floor(now / 70 + Math.sin(now / 90)) % 2;
      FRONT.slice(0, rows).forEach((row, r) => [...row].forEach((ch, c) => {
        ctx.fillStyle = ch === 'g' ? (lit ? '#7CFF6B' : '#4F6B4A') : ch === 'b' && prop.pressed ? '#9F9377' : COLORS[ch];
        ctx.fillRect(X + c * s, Y + r * s, s, s);
      }));
    } };
  props.add(prop);
  return prop;
}

export default {
  label: 'Goes in one drive and comes out of another',
  async travel(spot, g) {
    const me = g.me, p = me.pose, here = { x: me.x, y: me.y };
    let end = spotPoint(me, spot), next = 0;
    if (!end) return;
    const s1 = spotScale(me, spot), there = () => (end = spotPoint(me, spot) || end);
    const on = (d, sink) => { const q = d.top(); if (q) { me.x = q.x; me.y = q.y; } me.sink = sink; };
    setShape(me, 'normal', 'front');
    const one = driveAt(me, () => here);
    let two = null;
    try {
      p.eyes = 'down';
      await animate(260, g, t => { one.up = easeOut(t); on(one, 0); });
      p.eyes = 'closed';
      // In: halfway, and clunk.
      await animate(200, g, t => on(one, 0.45 * t));
      await wait(110, g);
      await animate(130, g, t => on(one, 0.45 + 1.15 * t * t));
      me.alpha = 0;
      one.shake = 1; one.busy = true;
      const inside = () => { goalOrShow(me, spot); };
      await animate(120, g, t => { one.shake = 2 * (1 - t); inside(); });
      await animate(420, g, t => { one.shake = Math.sin(t * 40) > 0 ? 1 : 0; inside(); });
      one.shake = 0;
      // Over it goes, square by square, while the first drive goes down again and the other one comes up.
      const q = one.top(), s0 = me.s, t0 = clockNow(), far = Math.hypot(end.x - here.x, end.y - here.y), ms = clamp(far / s0 * 5, 380, 900), colors = ['l', 'B', 'W', 'O', 'S'].map(ch => me.look.color('@' + ch, 0, 0, t0));
      two = driveAt(me, there);
      await animate(ms, g, t => {
        const now = clockNow(), to = two.top();
        one.up = 1 - clamp(t * 2 - 0.6, 0, 1); one.busy = t < 0.5;
        two.up = clamp(t * 2 - 0.9, 0, 1); two.busy = t > 0.6;
        if (now > next && to) { next = now + 26; const k = t; fx.emit({ kind: 'square', x: lerp(q.x, to.x, k) + rand(-2, 2) * s0, y: lerp(q.y, to.y, k) - Math.sin(k * Math.PI) * 12 * s0 + rand(-2, 2) * s0, vx: 0, vy: 0, life: 360, size: rand(0.6, 1), color: colors[Math.floor(rand(0, colors.length))], shrink: true }); }
        me.x = lerp(here.x, end.x, t); me.y = lerp(here.y, end.y, t); me.s = Math.round(lerp(s0, s1, t));
        inside();
      });
      one.done();
      me.s = s1; two.up = 1; two.busy = true;
      await animate(240, g, inside);
      // The button.
      two.pressed = true; two.busy = false;
      me.alpha = 1; p.eyes = 'wide';
      await animate(110, g, t => { there(); on(two, 1.6 * (1 - t)); });
      // Out it pops, and lands when the drive has gone.
      const from = two.top(), y0 = from ? from.y : me.y;
      me.sink = 0;
      await animate(520, g, t => { there(); two.pressed = t < 0.3; two.up = 1 - clamp(t * 2.2 - 0.5, 0, 1); me.x = end.x; me.y = end.y; me.jump = (end.y - y0) * (1 - t) + 4 * 9 * me.s * t * (1 - t); });
      me.jump = 0;
      p.eyes = 'closed';
      fx.puff(me.x, me.y, me.s);
      await wait(160, g);
    } finally {
      one.done(); two?.done();
      Object.assign(me, { sink: 0, jump: 0, alpha: 1 });
      p.eyes = 'center';
    }
  },
};
