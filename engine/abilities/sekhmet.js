// Becoming Sekhmet, the lioness (Bastet's fierce side, and her strongest move). The sun flares up
// behind her, a blazing disk, and in a burst of sunfire she is Sekhmet, the lion-headed goddess
// whose breath made the desert: she roars, and a blast of hot wind and sand rolls over the pest and
// hurls it back; then she charges it like a lioness, kicking up sand, and bowls it over in a burst
// of fire. She shakes herself, and in a puff of gold she is the cat again. In a duel the roar and
// the charge are blows, and it costs the other two hits.
//
// Sekhmet is her own outfit ("sekhmet" in her skins: the lioness with her mane and sun disk), put
// on for the move and taken off after; worn already, she simply roars and charges.

import { doing } from '../records.js';
import { env, wait, animate, clamp, rand, pick, easeOut } from '../core.js';
import { setShape, pulse } from '../companion.js';
import { props } from '../stage.js';
import { inSkin, layOver, takeOff } from '../look-over.js';
import { blit } from '../pixels.js';
import { blendHex } from '../color.js';
import * as fx from '../particles.js';
import { killMite, miteTo } from '../acts.js';
import { shove } from './weapons.js';
import { fireOf } from './fire.js';
import { onFeet } from './catposes.js';
import { sunOf, diskPx, rays, sparkle } from './sunlight.js';

const SAND = ['#F2D69A', '#E2B86A', '#C99A4E', '#FFF0C8'];
const R = 4.5;                   // the sun disk's radius, her pixels

// She glows: every color blended toward the sun by k.
const glowing = (light, k) => color => (color[0] === '#' ? blendHex(color.slice(0, 7), light, k) : color);

// The sun blazing up behind her: a disk over her back, its rays turning, `k` (0..1) how far it's up.
function flareProp(me, at) {
  const sun = sunOf(me), disk = diskPx(R, sun);
  const prop = { kind: 'flare', owner: me, alpha: 1, k: 0 };
  prop.draw = now => {
    if (prop.k <= 0) return;
    const q = at(), s = me.s, y = q.y + (1 - prop.k) * 6 * s;
    rays(me, q.x, y, R, prop.k, sun, now);
    blit(disk, q.x - s / 2, y - s / 2, s, now, null);
  };
  props.add(prop);
  return prop;
}

// The roar's blast: arcs of hot air rolling out of `from` toward dir, `reach` of her pixels, sand
// and sparks of fire streaming with them. t (0..1) is how far it has rolled.
function blastProp(me, from, dir, reach) {
  const fire = fireOf(me);
  const prop = { kind: 'blast', owner: me, alpha: 1, t: 0 };
  prop.drawFront = now => {
    const ctx = env.ctx, s = me.s, q = from(), a0 = ctx.globalAlpha;
    for (let k = 0; k < 3; k++) {
      const Rk = (prop.t * reach) - k * 5;
      if (Rk < 2) continue;
      ctx.globalAlpha = a0 * clamp(1.3 * (1 - Rk / reach), 0, 1);
      const steps = Math.round(Rk * 1.2 + 4);
      for (let i = 0; i <= steps; i++) {
        const a = (dir > 0 ? 0 : Math.PI) + (i / steps - 0.5) * 1.1;
        ctx.fillStyle = k === 0 ? fire[1] : pick(SAND);
        ctx.fillRect(Math.round(q.x + Math.cos(a) * Rk * s), Math.round(q.y + Math.sin(a) * Rk * s * 0.8), s, s);
      }
    }
    ctx.globalAlpha = a0;
    if (prop.t > 0 && prop.t < 1) for (let i = 0; i < 2; i++) {
      fx.emit({ kind: 'square', x: q.x + dir * rand(0, prop.t * reach) * s, y: q.y + rand(-4, 4) * s, vx: dir * rand(30, 50) * s, vy: rand(-4, 4) * s,
        life: rand(220, 380), size: rand(0.4, 0.8), color: pick(i ? SAND : fire.slice(0, 3)), shrink: true, fade: 0.9 });
    }
  };
  props.add(prop);
  return prop;
}

export default {
  label: 'Lioness',
  async attack(g, mite) {
    const me = g.me, s = me.s, p = me.pose, dir = Math.sign(mite.x - me.x) || 1, sun = sunOf(me);
    const lion = me.look.key === 'sekhmet' ? null : inSkin('sekhmet');
    let flare = null, blast = null;
    try {
      onFeet(me, dir);
      p.eyes = 'center';
      await wait(250, g);
      // The sun flares up behind her...
      flare = flareProp(me, () => ({ x: me.x - dir * 3 * me.s, y: me.y - 15 * me.s }));
      await animate(520, g, t => { flare.k = easeOut(t); me.tint = glowing(sun[1], 0.55 * t); });
      // ...and in a burst of sunfire she is Sekhmet.
      fx.burst(me.x, me.y - 7 * s, s, [...sun.slice(0, 3), ...fireOf(me).slice(0, 3)], 22, 16, 0, 520);
      sparkle(me, me.x, me.y - 12 * s, 10, 10);
      if (lion) layOver(me, lion);
      if (lion) doing(me)?.event?.layers.push([me, lion]);
      pulse(me, 'stretch');
      await animate(300, g, t => { me.tint = glowing(sun[1], 0.55 * (1 - t)); flare.k = 1 - t; flare.alpha = 1 - t; });
      me.tint = null;
      props.delete(flare); flare = null;
      await wait(150, g);
      // She roars: hot wind and sand roll over it and hurl it back.
      p.variant = 'roar';
      pulse(me, 'sideSquash');
      const far = Math.abs(mite.x - me.x) / s, reach = clamp(far + 6, 16, 70);
      blast = blastProp(me, () => ({ x: me.x + dir * 8 * me.s, y: me.y - 7 * me.s }), dir, reach);
      let struck = false;
      await animate(700, g, t => {
        blast.t = t;
        if (!struck && t * reach >= far - 8) { struck = true; mite.hit = 1; }
      });
      mite.hit = 0;
      if (!mite.foe && mite.alive) await miteTo(g, mite, mite.x + dir * 5 * s, 200);
      props.delete(blast); blast = null;
      p.variant = null;
      // The lioness's charge: she bounds at it, kicking up sand, and bowls it over.
      await wait(120, g);
      const stride0 = p.stride || 0;
      p.legs = 'walk';
      await shove(g, () => mite.x - dir * 8 * s, clamp(far * 14, 260, 520), t => t * t, t => {
        p.stride = stride0 + t * 16;
        if (Math.random() < 0.6) fx.emit({ kind: 'square', x: me.x - dir * 6 * s, y: me.y - rand(0, 2) * s, vx: -dir * rand(8, 16) * s, vy: -rand(3, 8) * s,
          g: 20 * s, life: rand(240, 400), size: rand(0.5, 0.8), color: pick(SAND), shrink: true, fade: 0.9 });
      });
      p.legs = 'stand';
      mite.hit = 1;
      fx.burst(me.x + dir * 8 * s, me.y - 4 * s, s, fireOf(me).slice(0, 4), 16, 14, 0, 420);
      pulse(me, 'sideSquash');
      if (!mite.foe && mite.alive) await miteTo(g, mite, mite.x + dir * 7 * s, 180);
      mite.hit = 0;
      killMite(mite);
      await wait(450, g);
      // She shakes herself, and in a puff of gold she is the cat again.
      if (lion) {
        await animate(360, g, t => { me.rot = 0.08 * Math.sin(t * Math.PI * 6); });
        me.rot = 0;
        fx.puff(me.x, me.y - 7 * s, s, sun[1]);
        sparkle(me, me.x, me.y - 10 * s, 8, 9);
        takeOff(me, lion);
      }
      await wait(250, g);
    } finally {
      if (flare) props.delete(flare);
      if (blast) props.delete(blast);
      if (lion) takeOff(me, lion);
      me.tint = null; me.rot = 0;
      Object.assign(p, { variant: null, legs: 'stand' });
    }
    setShape(me, 'normal', 'front');
    await wait(150, g);
  },
};
