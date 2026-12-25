// Dead, says the story, but dreaming. It goes down behind the edge until only the top of its head is left, and one feeler hangs over the
// edge. Bubbles come up out of the deep, and in every one of them somebody is bowing.

import { clockNow } from '../clock.js';
import { env, wait, animate, lerp, clamp, easeInOut } from '../core.js';
import { cast, setShape, snapShape, standOnly } from '../companion.js';
import { baseOf } from '../travel.js';
import { FLOOR } from '../world.js';
import { props } from '../stage.js';
import { tentacleProp } from './tentacle.js';
import { drawCopy } from './superposition.js';
import { ripples, drops, sinkTo, upright, BEARD } from './oldoneparts.js';

const EVERY = 4200, LASTS = 5200, RISE = 17;   // a dream every so often (ms), how long it is there (ms), and how high it goes (its pixels)

// The dreams: bubbles from over its head, somebody else in every one.
function dreamsProp(me) {
  const o = { kind: 'olddreams', owner: me, alpha: 1, list: [], next: clockNow() + 900, n: 0 };
  o.drawFront = now => {
    const { ctx } = env, s = me.s, u = Math.max(1, Math.round(s * 0.5)), a = ctx.globalAlpha;
    if (now > o.next) {
      const who = cast.filter(F => F !== me && !F.atHome && F.alpha > 0.5);
      o.list.push({ t0: now, F: who.length ? who[o.n % who.length] : me, side: o.n++ % 2 ? -1 : 1 }); o.next = now + EVERY;
    }
    o.list = o.list.filter(d => now - d.t0 < LASTS);
    for (const { t0, F, side } of o.list) {
      const t = (now - t0) / LASTS, { bw, bh, leg } = F.shapes.normal, tall = bh + leg, whole = 2 * Math.hypot(bw / 2 + 2, tall / 2);
      const R = Math.min(1, t * 6) * (whole / 2 + 1.5) * u + (t > 0.95 ? (t - 0.95) * 60 * u : 0), x = me.x + side * (2 + 3 * Math.sin(t * 7)) * s, y = me.y - (8 + RISE * t) * s - R;
      ctx.globalAlpha = a * o.alpha * (t > 0.95 ? (1 - t) * 20 : 1);
      ctx.fillStyle = '#D9F0EE66';
      ctx.beginPath(); ctx.arc(x, y, R, 0, 7); ctx.fill();
      const n = Math.ceil(R * 6.3 / u);
      for (let i = 0; i < n; i++) {                                // its skin, with a shine at the top left
        const w = i / n * 2 * Math.PI, shine = w > 3.7 && w < 4.3;
        ctx.fillStyle = shine ? '#FFFFFF' : '#5FA9B8';
        ctx.fillRect(Math.round((x + Math.cos(w) * R) / u) * u, Math.round((y + Math.sin(w) * R) / u) * u, u, u);
      }
      if (t < 0.12 || t > 0.95) continue;
      // Down it bows, and up again.
      ctx.save();
      ctx.translate(Math.round(x), Math.round(y + tall / 2 * u));
      ctx.rotate(-side * 0.3 * Math.max(0, Math.sin(t * 15)));
      drawCopy(F, now, { x: 0, y: 0, s: u, pose: { eyes: 'closed', legs: 'stand', sit: false }, shape: F.shapes.normal });
      ctx.restore();
    }
    ctx.globalAlpha = a;
  };
  props.add(o);
  return o;
}

export default {
  label: 'Dead but dreaming',
  sleep: {
    zeds: () => false,
    async fallAsleep(g) {
      const me = g.me, p = me.pose, s = me.s;
      if (me.anchor && me.anchor.rest !== 'stand') { me.anchor.rest = 'stand'; p.sit = false; }
      me.rot = 0; setShape(me, 'normal', 'front'); snapShape(me);
      Object.assign(p, { variant: null, eyes: 'center', armL: 'side', armR: 'side' });
      const base = me.anchor && baseOf(me.anchor), at = () => ({ x: me.x, y: me.y });
      const rings = ripples(me, at, { far: 14, every: 900, ms: 1600 });
      me.napGear = { rings };
      await sinkTo(g, BEARD * 0.6, 900);
      p.eyes = 'closed'; await wait(300, g); p.eyes = 'center'; await wait(260, g); p.eyes = 'closed';
      await sinkTo(g, BEARD, 800);
      // One feeler flops over the edge (on the floor it only lies there, and on a line of text, whose letters it would hang over).
      const flat = base === FLOOR || standOnly(me.anchor), side = me.x < env.W / 2 ? 1 : -1;
      const arm = tentacleProp(me, { front: true, bend: -side * (flat ? 0.08 : 0.3), curl: flat ? 0.5 : 0.25, from: () => ({ x: me.x + side * 6 * s, y: me.y - (flat ? 0.5 : -1) * s }),
        to: () => ({ x: me.x + side * (flat ? 14 : 8.5) * s, y: me.y + (flat ? -0.5 : 6 + arm.sway) * s }) });
      arm.sway = 0;
      Object.assign(me.napGear, { arm });
      await animate(420, g, t => { arm.reach = easeInOut(t); });
      rings.on = false;
      me.napGear.dreams = dreamsProp(me);
    },
    sleeping(me, now) {
      const breath = 0.5 + 0.5 * Math.sin(now / 1300);
      me.sink = BEARD + 0.045 * breath;
      if (me.napGear?.arm) me.napGear.arm.sway = 0.8 * breath;
    },
    async wakeUp(g) {
      const me = g.me, p = me.pose, { rings, arm, dreams } = me.napGear || {}, k = me.sink;
      if (rings) rings.on = false;
      if (arm) animate(260, g, t => { arm.reach = 1 - t; }).then(() => props.delete(arm), () => props.delete(arm));
      if (dreams) animate(300, g, t => { dreams.alpha = 1 - t; }).then(() => props.delete(dreams), () => props.delete(dreams));
      p.eyes = 'center'; await wait(420, g);
      await animate(520, g, t => { me.sink = clamp(lerp(k, 0, easeInOut(t)), 0, 1); });
      me.sink = 0; me.napGear = null;
      drops(me, me.x, me.y, 6);
      await wait(200, g);
    },
    cutShort(me) {
      for (const o of Object.values(me.napGear || {})) props.delete(o);
      upright(me);
    },
  },
};
