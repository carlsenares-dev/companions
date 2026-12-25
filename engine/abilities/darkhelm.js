// The Helm of Darkness, the cap of invisibility the Cyclopes made for Hades: shadow swirls up
// round its head and sets into a black helm with glowing eye slits, and it fades away into smoke
// until only its eyes are left burning in the air, and then not even those. A shimmer slips along
// the ground; it steps out of thin air behind the pest, already swinging, and reaps it with a
// sweep of its bident. The helm goes back to smoke.
//
// It needs block arms and a weapon it carries (weapons.js); its eyes are its design's ("eyes" in
// its body), the shadow and fire its outfit's (fire.js, souls.js).

import { env, wait, animate, lerp, clamp, rand, pick, easeInOut } from '../core.js';
import { setShape, pulse, pointOf } from '../companion.js';
import { props } from '../stage.js';
import { blit } from '../pixels.js';
import * as fx from '../particles.js';
import { killMite } from '../acts.js';
import { weaponOf, itemPx, reachOf, gripAngle, holdAt, carryAngle, fist, along, shove, onSurfaceOf } from './weapons.js';
import { fireOf } from './fire.js';
import { smoke } from './souls.js';

// The helm over its head, from the top-left of its drawing, front and side views (Hades's): black
// iron (K, k, j) with a crest of shadow (X, x) and eye slits glowing with its fire (F).
const HELM = {
  front: [
    '.....xXx.....',
    '....xXXXx....',
    '...xXXXXXx...',
    '..KKKKKKKKK..',
    '.KkjjkKkjjkK.',
    '.KkKKKKKKKkK.',
    'KKKKKKKKKKKKK',
    'KkKKKKKKKKKkK',
    'KkKFFKKKFFKkK',
    'KKKKKKkKKKKKK',
    '.KKKKKkKKKKK.',
    '.KK.KKkKK.KK.',
  ],
  side: [
    '.....xXx.....',
    '....xXXXx....',
    '...xXXXXXx...',
    '...KKKKKKKKK.',
    '..KkjjkKkjjkK',
    '..KkKKKKKKKKK',
    '.KKKKKKKKKKKK',
    '.KkKKKKKKKKKK',
    '.KkKKKKKKKFFK',
    '.KKKKKKKKKKKK',
    '..KKKKKKKKKK.',
    '...KK.KKKKK..',
  ],
};
const IRON = { K: '#121118', k: '#2C2B38', j: '#4A4958', X: '#1E1A2C', x: '#3A3350' };
const BEHIND = 13;               // how far past the pest it steps out, its pixels
const BACK = -0.55, SWUNG = 1.7;  // the sweep: its arm's turn out from hanging (radians), back and through

export default {
  label: 'The Helm of Darkness',
  async attack(g, mite) {
    const me = g.me, s = me.s, p = me.pose, fire = fireOf(me), weapon = weaponOf(me), reach = reachOf(itemPx(me, weapon));
    const dir = Math.sign(mite.x - me.x) || 1;
    setShape(me, 'normal', 'front');
    await wait(150, g);
    // The helm, drawn over its head while `on` (0..1: how much of it has set, from the top down).
    const eyes = me.design.body.eyes?.at || [];
    const helm = { kind: 'helm', owner: me, alpha: 1, on: 0, eyesOnly: false, drawFront(now) {
      const ctx = env.ctx, a = ctx.globalAlpha;
      if (helm.eyesOnly) {                                  // invisible: only its eyes, burning in the air
        for (const [c, r] of eyes) blit([[0, 0, fire[1]], [1, 0, fire[0]]], pointOf(me, [c, r]).x - s / 2, pointOf(me, [c, r]).y - s / 2, s, now, null);
        return;
      }
      if (helm.on <= 0) return;
      // Cell by cell where its head is, so it follows its shape and the way it faces.
      const art = HELM[me.view === 'side' ? 'side' : 'front'], rows = Math.round(art.length * helm.on);
      ctx.globalAlpha = a * me.alpha;
      art.slice(0, rows).forEach((row, r) => [...row].forEach((ch, c) => {
        if (ch === '.') return;
        const q = pointOf(me, [c, r]);
        ctx.fillStyle = ch === 'F' ? fire[Math.floor(now / 120 + c) % 2] : IRON[ch];
        ctx.fillRect(Math.round(q.x - s / 2), Math.round(q.y - s / 2), s, s);
      }));
      ctx.globalAlpha = a;
    } };
    props.add(helm);
    try {
      // Shadow swirls up round its head and sets into the helm.
      p.eyes = 'up';
      const head = () => pointOf(me, [6, 4]);
      await animate(700, g, t => {
        const c = head(), a = t * 14 + rand(0, 1), r = (1 - t) * 12 * s;
        fx.emit({ kind: 'square', x: c.x + Math.cos(a) * r, y: c.y + Math.sin(a) * r * 0.6, vx: -Math.cos(a) * 12 * s, vy: -Math.sin(a) * 6 * s, life: 260,
          size: rand(0.6, 1), color: pick(['#120E1C', '#231D33', '#3A3350']), shrink: true, fade: 0.9 });
        helm.on = clamp((t - 0.35) / 0.6, 0, 1);
      });
      helm.on = 1;
      pulse(me, 'stretch');
      fx.star(head().x + 4 * s, head().y + 2 * s, 360);
      p.eyes = dir > 0 ? 'right' : 'left';
      await wait(300, g);
      // It fades into smoke, until only its eyes are left; then those blink out too.
      await animate(520, g, t => {
        me.alpha = 1 - t;
        if (Math.random() < 0.6) smoke(me, me.x, me.y - rand(2, 18) * s, 1, 6);
      });
      me.alpha = 0; helm.eyesOnly = true;
      await wait(420, g);
      helm.eyesOnly = false; helm.on = 0;
      fx.burst(pointOf(me, [6, 8]).x, pointOf(me, [6, 8]).y, s, [fire[1], fire[0]], 6, 5, 0, 260);
      // A shimmer slips along the ground to behind the pest.
      const to = () => onSurfaceOf(mite, mite.x + dir * BEHIND * s, 7 * s);
      await shove(g, to, clamp(Math.abs(to() - me.x) / (90 * s), 0.3, 0.8) * 1000, easeInOut, () => {
        if (Math.random() < 0.7) fx.emit({ kind: 'square', x: me.x + rand(-3, 3) * s, y: me.y - rand(1, 8) * s, vx: rand(-2, 2) * s, vy: -rand(1, 4) * s, life: rand(300, 500),
          size: rand(0.5, 0.9), color: pick(['#231D33', '#3A3350', fire[2]]), shrink: true, fade: 0.5 });
      });
      // Out of thin air behind it, already swinging.
      const back = Math.sign(mite.x - me.x) || -dir;
      setShape(me, 'side', 'side', back);
      me.shape = { ...me.shapes.side };
      me.view = 'side'; me.face = back;
      p.grip = weapon;
      holdAt(me, BACK, Math.PI + 0.45);
      smoke(me, me.x, me.y - 10 * s, 14, 7);
      fx.burst(me.x, me.y - 10 * s, s, ['#120E1C', '#231D33', fire[2], fire[1]], 14, 12, 0, 420);
      helm.on = 1;
      await animate(200, g, t => { me.alpha = t; });
      me.alpha = 1;
      // The sweep, a streak behind the prongs.
      let last = null;
      await animate(200, g, t => {
        const k = t * t;
        holdAt(me, lerp(BACK, SWUNG, k), lerp(Math.PI + 0.45, Math.PI / 2 + 0.35, k));
        me.rot = back * lerp(-0.05, 0.1, k);
        const q = along(me, fist(me), gripAngle(me), reach);
        if (last) for (let i = 1; i <= 3; i++) fx.emit({ kind: 'square', x: lerp(last.x, q.x, i / 3), y: lerp(last.y, q.y, i / 3), life: 220, size: 0.55, color: i % 2 ? '#FFFFFF' : fire[1], fade: 0.85 });
        last = q;
      });
      fx.burst(mite.x, mite.y - 2 * s, s, ['#FFFFFF', ...fire.slice(0, 3), ...mite.colors.slice(0, 2)], 14, 13, 10, 420);
      fx.star(mite.x, mite.y - 4 * s, 420);
      mite.hit = 1;
      await wait(150, g);
      killMite(mite);
      await animate(260, g, t => { me.rot = back * 0.1 * (1 - t); });
      me.rot = 0;
      // The helm goes back to smoke.
      await wait(200, g);
      smoke(me, head().x, head().y, 12, 6);
      props.delete(helm);
      await animate(300, g, t => holdAt(me, lerp(SWUNG, 0, easeInOut(t)), lerp(Math.PI / 2 + 0.35, carryAngle(me), easeInOut(t))));
    } finally {
      props.delete(helm);
      Object.assign(p, { grip: null, wrist: 0, armR: 'side', eyes: 'center' });
      me.alpha = 1; me.rot = 0;
    }
    if (mite.alive) killMite(mite);
    setShape(me, 'normal', 'front');
    await wait(180, g);
  },
};
