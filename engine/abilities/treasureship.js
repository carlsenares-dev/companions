// The first dream of the year (the Baku asleep). In Japan people put a picture of the treasure ship
// under their pillow at New Year, for a lucky dream, often with the Baku's name on its sail to keep
// the bad ones away. So that's what it dreams itself: it lies down on a red cushion (its design's
// "doze" side look), and through the dream over its head sails the ship, rocking on the waves, gold
// falling from the sky. The cushion and the ship are its design's items "pillow" and "ship".

import { clockNow } from '../clock.js';
import { env, wait, animate, clamp, easeOut, hash } from '../core.js';
import { setShape, snapShape } from '../companion.js';
import { itemArt } from '../rig.js';
import { props } from '../stage.js';
import { blit } from '../pixels.js';
import { bodyPoint } from './snooze.js';
import { dreamProp } from './dreamparts.js';

const SOFT = 3;                  // how high the cushion holds it
const WAVES = ['#5B7FD6', '#86A8EE', '#3F5FB4'];
const naps = new WeakMap();

const itemOf = (me, name) => itemArt(me.look.design || me.design, name);

// The dream: a night sky with stars, the ship riding the waves, a coin falling now and then.
const voyage = me => ({ x, y, s, now, k }) => {
  const ctx = env.ctx, u = Math.max(1, Math.round(s * 0.5)), X = Math.round(x), Y = Math.round(y), a = ctx.globalAlpha;
  ctx.globalAlpha = a * k;
  for (let i = 0; i < 9; i++) {
    const c = Math.round((hash(i, 3, 1) - 0.5) * 17 * s), r = Math.round((hash(i, 5, 2) * 6 - 6.5) * s);
    if (Math.hypot(c / (9.5 * s), r / (7 * s)) > 1 || Math.sin(now / 500 + i * 2) < -0.4) continue;
    ctx.fillStyle = i % 3 ? '#FFFFFF' : '#FFE58A';
    ctx.fillRect(X + c, Y + r, u, u);
  }
  for (let i = 0; i < 4; i++) {
    const t = (now / 1900 + i * 0.27) % 1, c = Math.round((hash(i, 7, Math.floor(now / 1900 + i * 0.27)) - 0.5) * 13 * s), r = Math.round((t * 9.5 - 6) * s);
    ctx.fillStyle = Math.floor(now / 120 + i) % 3 ? '#F6CF52' : '#FFF6C0';
    ctx.fillRect(X + c, Y + r, u, 2 * u);
  }
  const ship = itemOf(me, 'ship'), sway = Math.sin(now / 620);
  if (ship) {
    ctx.save();
    ctx.translate(X + Math.round(Math.sin(now / 2300) * 1.5 * s), Y + Math.round((4.6 + 0.4 * Math.cos(now / 620)) * s));
    ctx.rotate(0.07 * sway);
    blit(ship.px, 0, 0, u, now, me.look);
    ctx.restore();
  }
  // The sea in front, two rows of waves, as wide as the dream is there.
  for (let j = 0; j < 3; j++) {
    const half = [9, 8, 6.5][j] * s;
    for (let c = -half; c < half; c += u) {
      const lift = Math.round(Math.sin(c / (1.6 * s) + now / (j % 2 ? 380 : -460) + j * 2) * 0.5) * u;
      ctx.fillStyle = lift < 0 ? WAVES[1] : WAVES[j === 1 ? 0 : 2 * (j > 1)];
      ctx.fillRect(X + Math.round(c), Y + Math.round((4 + j) * s) + (j ? 0 : lift), u, Math.ceil(1.2 * s) + (j ? 0 : -lift));
    }
  }
  ctx.globalAlpha = a;
};

export default {
  label: 'Treasure ship',
  sleep: {
    zeds: () => false,                                       // (its dream shows that it's asleep)
    async fallAsleep(g) {
      const me = g.me, p = me.pose, s = me.s, face = me.face || 1;
      const nap = { cushion: null, dream: null, grow: 0, y: me.y, at: 0 };
      naps.set(me, nap);
      nap.cushion = { kind: 'cushion', owner: me, draw(now) {
        const art = itemOf(me, 'pillow');
        if (!art || nap.grow <= 0) return;
        const ctx = env.ctx, half = Math.round(13 * me.s * nap.grow);
        ctx.save();
        ctx.translate(Math.round(me.x), Math.round(me.y));
        ctx.beginPath(); ctx.rect(-half, -12 * me.s, 2 * half, 24 * me.s); ctx.clip();      // (it rolls out to both sides)
        blit(art.px, 0, 0, me.s, now, me.look);
        ctx.restore();
      } };
      props.add(nap.cushion);
      setShape(me, 'side', 'side', face);
      await animate(280, g, t => { nap.grow = easeOut(t); me.jump = SOFT * s * easeOut(t); });
      // Round it goes once, as dogs do, and down.
      setShape(me, 'side', 'side', -face);
      await wait(460, g);
      setShape(me, 'side', 'side', face);
      await wait(460, g);
      p.eyes = 'closed';
      const art = me.design.body.side?.variants?.doze?.art;
      if (art) {
        Object.assign(p, { variant: 'doze', legs: 'none' });
        me.target = { bw: art[0].length, bh: art.length, leg: 0, view: 'side', face };
        snapShape(me);
      }
      await animate(260, g, t => { me.jump = (SOFT - Math.sin(Math.PI * t)) * s; });
      await wait(420, g);
      const crown = () => bodyPoint(me, [8, -1]);
      nap.dream = dreamProp(me, { head: crown, mood: 'night', scene: voyage(me), size: 0.9 });
      nap.at = clockNow();
    },
    sleeping(me, now) {
      const nap = naps.get(me);
      if (!nap) return;
      me.jump = (SOFT + 0.35 * Math.sin(now / 900)) * me.s;
      if (nap.dream) nap.dream.k = clamp((now - nap.at) / 1100, 0, 1);
    },
    cutShort(me) { naps.delete(me); },
    async wakeUp(g) {
      const me = g.me, p = me.pose, s = me.s, nap = naps.get(me);
      naps.delete(me);
      if (!nap) return;
      try {
        const k0 = nap.dream?.k || 0;
        await animate(420, g, t => { if (nap.dream) nap.dream.k = k0 * (1 - t); });
        Object.assign(p, { variant: null, legs: 'stand' });
        setShape(me, 'side', 'side', me.face); snapShape(me);
        await wait(220, g);
        const h = me.jump;
        await animate(300, g, t => { me.jump = h * (1 - t) + 4 * 2.5 * s * t * (1 - t); nap.grow = 1 - easeOut(t); });
      } finally {
        if (nap.dream) props.delete(nap.dream);
        props.delete(nap.cushion);
        me.jump = 0; p.variant = null; p.legs = 'stand';
      }
      setShape(me, 'normal', 'front');
      await wait(200, g);
    },
  },
};
