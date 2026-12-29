// Zipped up (Foldi), its way to somewhere far. A zip comes up out of its corner and runs along it, zzzip, and it's a
// good deal smaller. Again, zzzip, and it's a tight little parcel that can hardly hold still. Off it shoots in one high
// arc, like a cork, and thuds down over there, as heavy as ever. The zip can't take that: it bursts open, too big for a
// moment, papers all over the place. Then it's Foldi again.

import { env, wait, animate, lerp, clamp, clockNow, isCurrent, rand } from '../core.js';
import { setShape, pulse, spotPoint, spotScale } from '../companion.js';
import { props } from '../stage.js';
import * as fx from '../particles.js';
import { paper } from './folderparts.js';
import { onSpot, placeOn, settingOff } from './footing.js';

const TEETH = '#DDE1E8', GAP = '#4A4038', PULL = '#F4F6FA', DUST = ['#E9E2D8', '#D8CFC2'];
const SIZES = [[9, 8], [7, 6]];                        // after the one zip, after the other (its pixels)

export default {
  label: 'Zip parcel',
  size: 'medium',
  async travel(spot, g, start) {
    const me = g.me, p = me.pose, normal = me.shapes.normal;
    let end = spotPoint(me, spot);
    if (!end) return;
    // Its size, held (the shape would go back by itself).
    const size = (bw, bh, leg) => { me.shape = { bw: Math.round(bw), bh: Math.round(bh), leg }; me.target = { ...me.shape, view: 'front', face: me.face }; };
    // The zip runs up the front, from its lower edge: k 0..1 how far it's shut. Its teeth are one column.
    const zip = { kind: 'zip', owner: me, k: 0, drawFront() {
      if (!me.rig) return;
      const ctx = env.ctx, s = me.s, { bw, bh, leg } = me.shape, h = Math.max(1, bh - 1), n = Math.round(h * zip.k);
      const c = Math.ceil(bw / 2) - (bw > 8 ? 2 : 1);              // (beside its eyes)
      const cos = Math.cos(me.rot), sin = Math.sin(me.rot), py = -(bh + 2 * leg) / 2 * s;       // (turned with it round its middle)
      ctx.save();
      ctx.translate(Math.round(me.x), Math.round(me.y - me.jump + me.bob));
      ctx.translate(0, py); ctx.transform(cos, sin, -sin, cos, 0, 0); ctx.translate(0, -py);
      const box = (c, r, w, hh, color) => { ctx.fillStyle = color; ctx.fillRect(c * s, (r - leg) * s, w * s, hh * s); };
      for (let r = 0; r < n; r++) box(c, -1 - r, 1, 1, r % 2 ? TEETH : GAP);
      if (n) { box(c, -1 - n, 1, 1, PULL); box(c + 1, -n, 1, 1, PULL); }
      ctx.restore();
    } };
    props.add(zip);
    try {
      const stood = placeOn(start, me.x, me.y), s0 = me.s;
      await settingOff(g, start, stood, async g => {
        p.eyes = 'down';
        await wait(200, g);
        let from = [normal.bw, normal.bh];
        for (const [i, [w, h]] of SIZES.entries()) {
          p.eyes = i ? 'closed' : 'down';
          p.armL = 'hold'; p.armR = 'hold';
          zip.k = 0;
          await animate(260, g, t => { zip.k = t; });
          // And in it goes.
          await animate(150, g, t => { size(lerp(from[0], w, t * t), lerp(from[1], h, t * t), i ? 0 : normal.leg); });
          if (i) p.legs = 'none';
          from = [w, h];
          for (const d of [-1, 1]) fx.emit({ kind: 'square', x: me.x + d * w / 2 * me.s, y: me.y - h / 2 * me.s, vx: d * rand(6, 11) * me.s, vy: -rand(1, 5) * me.s, life: 280, size: 0.7, color: '#FFFFFF', shrink: true });
          await wait(170, g);
        }
        p.armL = p.armR = 'none'; p.eyes = 'wide';
        // It can hardly hold still.
        await animate(620, g, t => {
          const q = Math.floor(clockNow() / 45) % 2 ? 1 : -1;
          me.x = stood().x + q * Math.round(1 + t) * 0.5 * s0;
          size(7 + (t > 0.75 ? 2 : 0), 6 - (t > 0.75 ? 2 : 0), 0);
        });
      });
      const { x, y } = Object.assign(me, stood());
      size(6, 7, 0);
      p.eyes = 'closed';
      fx.burst(x, y, s0, DUST, 10, 9, 0, 380);
      // Like a cork.
      end = spotPoint(me, spot) || end;
      const s1 = spotScale(me, spot), dist = Math.hypot(end.x - x, end.y - y), high = clamp(dist * 0.35, 12 * s0, 60 * s0), dir = Math.sign(end.x - x) || 1;
      const top = Math.min(y, end.y) - high;
      me.rotAround = 'center';
      const turns = dir * 2 * Math.PI * Math.max(1, Math.round(dist / (70 * s0)));
      let puffs = 0;
      await animate(clamp(dist * 1.15 / s0 * 4, 700, 1300), g, t => {
        end = spotPoint(me, spot) || end;
        // (Thrown: as fast coming down as going up, over its highest point.)
        const a = Math.sqrt(Math.max(0, y - Math.max(4 * s0, top))), b = Math.sqrt(Math.max(0, end.y - Math.max(4 * s0, top))), v = t * (a + b) - a;
        me.x = lerp(x, end.x, t); me.y = Math.max(4 * s0, top) + v * v;
        me.rot = turns * t;
        me.s = t > 0.55 ? s1 : s0;
        if (clockNow() > puffs && t < 0.6) { puffs = clockNow() + 45; fx.emit({ kind: 'square', x: me.x, y: me.y - 3 * me.s, vx: 0, vy: 0, life: 420, size: 1.2, color: DUST[0], shrink: true, fade: 0.8 }); }
      });
      Object.assign(me, { x: end.x, y: end.y, s: s1, rot: 0, rotAround: 'feet' });
      // Thud. Still as heavy as ever.
      size(9, 4, 0);
      fx.burst(me.x, me.y, s1, DUST, 14, 13, 0, 460);
      const there = onSpot(g, spot);
      await animate(260, there, t => { me.bob = Math.round(Math.sin(t * 22) * (1 - t) * 1.2) * s1; });
      me.bob = 0;
      // The zip gives up.
      p.eyes = 'wide';
      size(7, 6, 0);
      zip.k = 0.5;
      await wait(170, there);
      zip.k = 0;
      fx.emit({ kind: 'square', x: me.x, y: me.y - 5 * s1, vx: rand(-8, 8) * s1, vy: -20 * s1, g: 46 * s1, life: 700, size: 1, color: PULL });
      p.armL = p.armR = 'up'; p.legs = 'stand';
      await animate(110, there, t => { size(lerp(7, normal.bw + 4, t), lerp(6, normal.bh + 4, t), normal.leg); });
      for (let k = 0; k < 8; k++) paper(me, 1.1);
      await wait(130, there);
      setShape(me, 'normal', 'front');
      await wait(330, there);
      p.armL = p.armR = 'side'; p.eyes = 'closed';
      await wait(280, there);
    } finally {
      props.delete(zip);
      if (isCurrent(g)) {
        Object.assign(me, { rot: 0, rotAround: 'feet', bob: 0 });
        Object.assign(p, { armL: 'side', armR: 'side', legs: 'stand', eyes: 'center' });
        setShape(me, 'normal', 'front');
      }
    }
    pulse(me, 'normal');
  },
};
