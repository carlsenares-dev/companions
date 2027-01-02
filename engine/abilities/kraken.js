// The kraken, the giant of the deep (the sea god's monster in the old films: "Release the
// kraken!"). Called up by the sea god (seacall.js), the ground beyond the pest turns to deep water,
// bubbling, and the top of a huge head rises out of it; one great golden eye opens and fixes on
// the pest. Its arms burst up out of the water, swaying, with pale suckers down them; one lashes
// over, coils around the pest and drags it down into the deep. The eye closes, head and arms sink,
// and the water closes over them.
//
// The deep is the companion's sea (water.js); the kraken is the kraken's own deep red.

import { clockNow } from '../clock.js';
import { env, wait, animate, lerp, clamp, rand, easeOut, easeInOut } from '../core.js';
import { props } from '../stage.js';
import * as fx from '../particles.js';
import { killMite } from '../acts.js';
import { groundOf, hopBack, onSurfaceOf, pinned } from './weapons.js';
import { itself, missed } from './heavyblow.js';
import { waterOf, pool, bubbles, splash, bezier, farSide } from './water.js';

const SKIN = { K: '#8A2F5E', k: '#5A1B3E', d: '#3A0F28', L: '#B4528A', S: '#F4C9DA', Y: '#FFD54A', y: '#E09A1A', P: '#120810' };
const HEAD = 7;                  // its head's half-width, its pixels
const RIM = 15;                  // the pool's size

// A disc of its arm, radius r: lit from above, suckers on the side toward `side` (every other one).
function disc(list, x, y, r, sucker) {
  const n = Math.ceil(r);
  for (let yy = -n; yy <= n; yy++) for (let xx = -n; xx <= n; xx++) {
    const d = Math.hypot(xx, yy);
    if (d > r + 0.3) continue;
    list.push([Math.round(x + xx), Math.round(y + yy), yy < -r * 0.4 ? SKIN.L : d > r - 0.7 && yy > 0 ? SKIN.k : SKIN.K]);
  }
  if (sucker && r > 1) list.push([Math.round(x + sucker[0] * r * 0.8), Math.round(y + sucker[1] * r * 0.8), SKIN.S]);
}

export default {
  label: 'The kraken',
  range: 'far',
  async attack(g, mite) {
    const me = g.me, s = me.s, water = waterOf(me), away = Math.sign(mite.x - me.x) || 1, duel = !!mite.foe;
    const ground = () => groundOf(mite);
    // Where it comes up: beyond the pest on its surface (and there it stays).
    const hole = pinned(mite, onSurfaceOf(mite, farSide(mite, away) + away * ((duel ? 17 : 13) * s + hopBack(mite)), RIM * s));
    const depth = pool(me, hole().x, hole().y, water, { r: 0, look: 'dark' });
    if (props.has(mite)) { props.delete(mite); props.add(mite); }   // (a pest over the water, under the arm that coils round it)
    // What shows of it (all in its pixels from the hole's middle, up is negative): its head's rise,
    // its eye (0 shut .. 1 open), and its arms: each a base, a tip and how far up out of the water
    // it is (0..1), and whether it has hold of the pest.
    const k = { rise: 0, eye: 0, look: 0, arms: [{ base: -8, tip: { x: -14, y: -16 }, up: 0 }, { base: 9, tip: { x: 14, y: -18 }, up: 0 }, { base: -3, tip: { x: -4, y: -22 }, up: 0 }] };
    const t0 = clockNow();
    const beast = { kind: 'kraken', owner: me, alpha: 1, draw(now) {
      const h = hole(), list = [], sway = (now - t0) / 420;
      // Its arms: discs along a curve from under the water up to the tip, thinner and thinner,
      // the tip curling over.
      k.arms.forEach((a, i) => {
        if (a.up <= 0) return;
        const B = { x: a.base, y: 6 }, T = a.hold ? a.hold() : { x: a.tip.x + Math.sin(sway + i * 2) * 2, y: lerp(6, a.tip.y, a.up) };
        const C1 = { x: B.x - away * 0, y: lerp(6, T.y, 0.55) }, C2 = { x: T.x - Math.sign(T.x - B.x || 1) * 4 + Math.cos(sway + i) * 2, y: T.y - 4 };
        const n = 26;
        for (let j = 0; j <= n; j++) {
          const t = j / n, q = bezier(B, C1, C2, T, t), r = lerp(2.3, 0.7, t);
          disc(list, q.x, q.y, r, j % 3 === 1 ? [Math.sign(T.x - B.x) || 1, 0.3] : null);
        }
        if (a.hold) {                                          // coiled round the pest
          for (let j = 0; j < 10; j++) { const ang = (j / 10) * Math.PI * 2; disc(list, T.x + Math.cos(ang) * 3, T.y + Math.sin(ang) * 1.6, 0.9, null); }
        }
      });
      // Its head: a dome rising out of the water, with its great eye.
      if (k.rise > 0) {
        const top = -k.rise;
        for (let yy = Math.floor(top); yy <= 3; yy++) for (let xx = -HEAD - 1; xx <= HEAD + 1; xx++) {
          const e = Math.hypot(xx / (HEAD + 0.5), (yy - 3) / (k.rise + 3));
          if (e > 1) continue;
          list.push([xx, yy, yy < top + 2 && Math.abs(xx) < HEAD * 0.6 ? SKIN.L : e > 0.86 ? SKIN.k : (xx * 3 + yy * 5) % 11 === 0 ? SKIN.d : SKIN.K]);
        }
        // The eye: a golden ring with a slit pupil, looking toward the pest; its lids close over it.
        const ey = Math.round(top + k.rise * 0.45), ex = -away * 1, open = Math.round(k.eye * 2);
        for (let yy = -2; yy <= 2; yy++) for (let xx = -3; xx <= 3; xx++) {
          if (Math.hypot(xx / 3.2, yy / 2.2) > 1) continue;
          const lid = Math.abs(yy) > open;
          list.push([ex + xx, ey + yy, lid ? SKIN.k : Math.abs(xx - k.look) < 0.6 ? SKIN.P : Math.abs(yy) === 2 || Math.abs(xx) === 3 ? SKIN.y : SKIN.Y]);
        }
      }
      // Only what's above the water shows.
      const ctx = env.ctx;
      ctx.save();
      ctx.beginPath(); ctx.rect(-1e5, -1e5, 2e5, h.y + 1e5); ctx.clip();
      for (const [c, r, color] of list) { ctx.fillStyle = color; ctx.fillRect(Math.round(h.x + (c - 0.5) * s), Math.round(h.y + r * s), s, s); }
      ctx.restore();
    } };
    props.add(beast);
    try {
      // Its arms burst up out of the water, swaying.
      const armsUp = async () => {
        for (const [i, a] of k.arms.entries()) {
          splash(me, hole().x + a.base * s, hole().y, water, 0.8);
          animate(duel ? 260 : 500, g, t => { a.up = easeOut(t); }).catch(() => {});
          await wait(duel ? 90 : 160, g);
        }
      };
      if (duel) {
        // All at once: the ground turns to deep water, and up it comes, its eye already on the other.
        k.look = clamp((mite.x - hole().x) / s / 6, -2, 2);
        const arms = wait(200, g).then(armsUp);
        arms.catch(() => {});
        await animate(560, g, t => { depth.r = RIM * easeOut(Math.min(1, t * 2)); Object.assign(depth, hole()); k.rise = 7 * easeOut(clamp((t - 0.15) / 0.6, 0, 1)); k.eye = clamp((t - 0.45) / 0.3, 0, 1); });
        await arms;
        await wait(120, g);
      } else {
        // The ground turns to deep water, bubbling.
        await animate(600, g, t => { depth.r = RIM * easeOut(t); Object.assign(depth, hole()); if (Math.random() < 0.3) bubbles(me, hole().x + rand(-8, 8) * s, hole().y, water, 1, 8); });
        // Its head rises, and the eye opens and fixes on the pest.
        await animate(800, g, t => { k.rise = 7 * easeOut(t); Object.assign(depth, hole()); });
        await animate(300, g, t => { k.eye = t; });
        await animate(300, g, t => { k.look = clamp((mite.x - hole().x) / s / 6, -2, 2) * t; });
        await wait(250, g);
        await armsUp();
        await wait(500, g);
      }
      // One lashes over and coils round the pest...
      const grab = k.arms[2], o = mite.foe && itself(mite);
      // (One that has hopped back lands before it: over that one's head goes the arm then, and coils round nothing.)
      const at = () => ({ x: (mite.x - hole().x) / s, y: ((missed(mite, o) && o.bbox ? Math.min(mite.y, o.bbox.t - 6 * s) : mite.y) - 1.5 * s - hole().y) / s });
      const reach = { ...grab.tip };
      await animate(duel ? 260 : 380, g, t => { const q = at(), e = easeInOut(t); grab.tip = { x: lerp(reach.x, q.x, e), y: lerp(reach.y, q.y, e) - Math.sin(Math.PI * e) * 8 }; });
      grab.hold = at;
      mite.hit = 1;
      fx.burst(mite.x, mite.y - s, s, ['#FFFFFF', ...mite.colors.slice(0, 2)], 6, 8, 0, 280);
      await wait(duel ? 140 : 380, g);
      if (mite.missed) Object.assign(grab, { hold: null, tip: at() });   // (in a duel: nobody there any more, and back it goes with nothing)
      else {
        // ...and drags it down into the deep.
        mite.ledge = null;
        const mx = mite.x, my = mite.y, s0 = mite.s;
        await animate(duel ? 560 : 700, g, t => {
          const e = easeInOut(t);
          mite.x = lerp(mx, hole().x - away * 2 * s, e);
          mite.y = lerp(my, hole().y + 3 * s, e) - Math.sin(Math.PI * e) * 6 * s;
          mite.face = Math.floor(t * 10) % 2 ? 1 : -1;
          mite.alpha = t > 0.75 ? (1 - t) / 0.25 : 1;
          mite.s = Math.max(1, Math.round(lerp(s0, s0 * 0.7, e)));
        });
        splash(me, hole().x, hole().y, water, 1.3);
        killMite(mite);
        grab.hold = null; grab.tip = { x: -4, y: -4 }; grab.up = 0.3;
      }
      // The eye closes, head and arms sink, and the water closes over them.
      if (!duel) await animate(260, g, t => { k.eye = 1 - t; });
      await animate(duel ? 420 : 700, g, t => { k.rise = 7 * (1 - t); for (const a of k.arms) a.up = Math.min(a.up, 1 - t); if (duel) k.eye = Math.max(0, 1 - 2 * t); });
      bubbles(me, hole().x, hole().y, water, 5);
      await animate(duel ? 220 : 500, g, t => { depth.r = RIM * (1 - easeInOut(t)); });
    } finally {
      props.delete(beast);
      props.delete(depth);
    }
    if (mite.alive && !mite.missed) killMite(mite);
  },
};
