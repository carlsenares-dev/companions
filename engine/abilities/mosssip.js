// Moss is where water bears live, and lunch: a cushion of moss comes up beside it, it leans over, puts its
// snout to one of the leaves and sips. The leaf goes pale, and a green sip goes down, all the way into its
// belly, which glows green for a moment. Three leaves later it has had enough, and blinks.

import { clockNow } from '../clock.js';
import { env, wait, animate, lerp, rand, easeOut, easeInOut } from '../core.js';
import { setShape, pointOf, pulse } from '../companion.js';
import { standHere, lookAround } from '../acts.js';
import { props } from '../stage.js';
import { sprite, blit } from '../pixels.js';
import { blendHex } from '../color.js';
import * as fx from '../particles.js';
import { roomBeside } from './roombeside.js';

const MOSS = { a: '#A6D86B', b: '#7DBB52', c: '#568F42', d: '#3D6B36' };
// The cushion, and its three leaves standing up out of it: [column, height of its middle].
const CUSHION = ['....bbabb....', '..babbbabbb..', '.bbbcbbbcbbb.', 'cbcbbcbcbbcbc', 'dcdccdcdccdcd'];
const LEAVES = [[-4, 7], [0, 8], [4, 6]];
const LEAF = ['.a.', 'aab', 'aab', 'abb', '.b.', '.c.'];
const PALE = { a: '#F1F3D9', b: '#DDE3BE', c: '#C6D0A4' };

function mossProp(me, x, y) {
  const o = { kind: 'moss', owner: me, up: 0, x, y, sipped: [0, 0, 0], draw(now) {
    const s = me.s, ctx = env.ctx;
    if (o.up <= 0) return;
    ctx.save(); ctx.beginPath(); ctx.rect(x - 20 * s, y - 40 * s, 40 * s, 40 * s); ctx.clip();
    const low = Math.round((1 - o.up) * 12) * s;
    LEAVES.forEach(([c, h], i) => LEAF.forEach((row, r) => [...row].forEach((ch, k) => {
      if (ch === '.') return;
      const sway = r < 4 ? Math.round(Math.sin(now / 700 + i * 2) * 0.6) : 0;
      ctx.fillStyle = blendHex(MOSS[ch], PALE[ch], o.sipped[i]);
      ctx.fillRect(Math.round(x + (c - 1.5 + k + sway) * s), Math.round(y + (r - h - 2) * s + low), s, s);
    })));
    blit(sprite(CUSHION.join('\n'), MOSS, -6, -4), x - s / 2, y - s + low, s, now, null);
    ctx.restore();
  } };
  props.add(o);
  return o;
}

export default {
  label: 'Drinks moss',
  size: 'small',
  async idle(g) {
    const me = g.me, p = me.pose, s = me.s;
    standHere(me);
    if (!me.anchor) return;
    const room = roomBeside(me, 13), dir = room?.side;
    if (!room) { await lookAround(g); return; }
    let sip = null;
    try {
      setShape(me, 'side', 'side', dir);
      const moss = mossProp(me, room.x, me.y);
      await animate(600, g, t => { moss.up = easeOut(t); });
      await wait(500, g);
      me.rotAround = 'feet';
      const snout = () => pointOf(me, me.design.body.side.mouths[0]);
      for (const i of dir > 0 ? [0, 1, 2] : [2, 1, 0]) {
        const lean = 0.04 + 0.02 * (dir > 0 ? i : 2 - i), step = (dir > 0 ? i : 2 - i) * 2.6 * s, x0 = me.x, home = me.anchor && moss.x - dir * 14 * s + dir * step;
        // Over it leans, and sips.
        me.moving = true;
        await animate(520, g, t => { me.x = lerp(x0, home, easeInOut(t)); me.rot = dir * lean * easeInOut(t); p.legs = Math.floor(t * 4) % 2 ? 'walkA' : 'walkB'; });
        p.legs = 'stand';
        p.eyes = 'closed';
        await animate(900, g, t => { moss.sipped[i] = t; me.bob = Math.round(Math.sin(t * Math.PI * 6) > 0.4 ? 1 : 0) * s * 0.5; });
        me.bob = 0;
        // Down it goes: in at the snout, along, and into the belly.
        const a = snout(), b = { x: me.x - dir * 2 * s, y: me.y - 5 * s }, t0 = clockNow();
        sip = { kind: 'sip', owner: me, drawFront() {
          const t = Math.min(1, (clockNow() - t0) / 700), glow = clockNow() - t0 - 700, ctx = env.ctx, u = 2.2 * s;
          ctx.save();
          if (glow < 0) { ctx.globalAlpha = 0.75; ctx.fillStyle = '#8CCB55'; ctx.fillRect(Math.round(lerp(a.x - dir * 2 * s, b.x, t) - u / 2), Math.round(lerp(a.y, b.y, easeInOut(t)) - u / 2), u, u); }
          else if (glow < 900) {
            const k = Math.sin(Math.PI * glow / 900);
            ctx.fillStyle = '#9BE05C';
            for (const [w, h, q] of [[8, 4, 0.22], [6, 6, 0.22], [4, 3, 0.3]]) { ctx.globalAlpha = q * k; ctx.fillRect(Math.round(b.x - w / 2 * s), Math.round(b.y - h / 2 * s), w * s, h * s); }
          } else props.delete(sip);
          ctx.restore();
        } };
        props.add(sip);
        p.eyes = 'center';
        await wait(1050, g);
      }
      // Enough. It straightens up, and a small green bubble comes back.
      const x1 = me.x, back = moss.x - dir * 14 * s, r0 = me.rot;
      await animate(500, g, t => { me.x = lerp(x1, back, easeInOut(t)); me.rot = r0 * (1 - t); p.legs = Math.floor(t * 4) % 2 ? 'walkA' : 'walkB'; });
      Object.assign(me, { rot: 0, moving: false });
      p.legs = 'stand';
      await wait(300, g);
      pulse(me, 'sideSquash');
      const m = snout();
      fx.emit({ kind: 'square', x: m.x + dir * s, y: m.y, vx: dir * 4 * s, vy: -7 * s, life: 900, size: 1.2, color: '#B7E58A', wobble: true, fade: 0.8 });
      await wait(350, g);
      p.eyes = 'closed'; await wait(260, g); p.eyes = 'center';
      await animate(500, g, t => { moss.up = 1 - t; });
      props.delete(moss);
      setShape(me, 'normal', 'front');
      await wait(rand(200, 400), g);
    } finally {
      Object.assign(me, { rot: 0, moving: false, bob: 0 });
      Object.assign(p, { legs: 'stand', eyes: 'center' });
      setShape(me, 'normal', 'front');
    }
  },
};
