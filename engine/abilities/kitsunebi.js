// Foxfire (kitsunebi), the Kitsune's: little pale flames, white at the heart and blue at the edges,
// that float about it, bob and flicker in a soft glow. Its attack (this file's own), its travel
// (foxfirewarp.js) and its moves with friends light them. A skin can give them colors of its own:
// letters I, O, A, C and Z in its "colors", from the white heart to the deepest edge (fire.js).
//
// The attack: side-on, it lights a foxfire at the tip of three of its tails; they circle over its
// back, and with a flick of its tails it sends them at the pest one after another: the first two
// singe it, the third sets it alight in a ring of pale flame and it's gone. From afar ("range":
// "far"), so in a duel it keeps its distance and the flames go where it aimed them.

import { env, lerp, rand, pick, wait, animate, easeInOut } from '../core.js';
import { setShape, pulse, pointOf } from '../companion.js';
import { props } from '../stage.js';
import { blit } from '../pixels.js';
import * as fx from '../particles.js';
import { killMite } from '../acts.js';
import { groundOf } from './weapons.js';
import { letterColor, flame, burning } from './fire.js';

export const FOXFIRE = ['#FFFFFF', '#E4F6FF', '#B0E0FF', '#78BCF8', '#5088E8'];
// Its foxfire's colors in the look it wears now, from the white heart out.
export const foxfireOf = me => FOXFIRE.map((c, i) => letterColor(me, 'IOACZ'[i]) || c);

// A foxfire, its bottom middle at (0, 0): rows from the top, its tip flickering.
const FLAME = ['.f.', '.f.', 'fff', 'fff', '.f.'];
const HEAT = (c, r) => (c === 1 && r > 1 ? 0 : 3.1) + (r < 2 ? 0.6 : 0);   // white in the middle, deep blue at the edges and tip

// Where the tips of its tails are on screen now, in the look it shows (the design's "tips", front
// or side, or a look's own), left to right.
export function tipsOf(me) {
  const body = me.design.body, side = me.view === 'side' && body.side, from = side ? body.side : body;
  const look = me.pose.variant && from.variants?.[me.pose.variant];
  return (look?.tips || from.tips || []).map(at => pointOf(me, at)).sort((a, b) => a.x - b.x);
}

// One flame at (x, y), `size` 0..1 of its height showing (lit from the bottom up), with its glow.
export function drawFlame(x, y, k, fire, now, { size = 1, alpha = 1, seed = 0 } = {}) {
  if (size <= 0 || alpha <= 0) return;
  const H = FLAME.length, px = [];
  FLAME.forEach((row, r) => [...row].forEach((ch, c) => {
    if (ch !== '.' && r >= Math.floor(H * (1 - size))) px.push([c - 1, r - H, flame(fire, c + seed, r, now, HEAT(c, r))]);
  }));
  const filled = new Set(px.map(([c, r]) => c + ',' + r)), glow = new Map();
  for (const [c, r] of px) for (const [dc, dr] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
    const key = (c + dc) + ',' + (r + dr);
    if (!filled.has(key)) glow.set(key, [c + dc, r + dr, fire[3]]);
  }
  const ctx = env.ctx, a = ctx.globalAlpha;
  ctx.globalAlpha = a * alpha * 0.3;
  blit([...glow.values()], x - k / 2, y, k, now, null);
  ctx.globalAlpha = a * alpha;
  blit(px, x - k / 2, y, k, now, null);
  ctx.globalAlpha = a;
}

// Foxfires as a prop, in front of everyone: prop.flames is a list of { x, y, size, alpha }, each
// bobbing gently where it is and now and then shedding a speck that rises.
export function foxfireProp(me) {
  const prop = { kind: 'foxfire', owner: me, flames: [], fire: foxfireOf(me) };
  prop.drawFront = now => {
    const k = Math.max(1, Math.round(me.s * 0.7));
    prop.flames.forEach((f, i) => {
      const y = f.y + Math.sin(now / 260 + i * 1.9) * 0.8 * k;
      drawFlame(f.x, y, k, prop.fire, now, { size: f.size ?? 1, alpha: f.alpha ?? 1, seed: i * 3 });
      if ((f.size ?? 1) >= 1 && (f.alpha ?? 1) > 0.5 && Math.random() < 0.06) {
        fx.emit({ kind: 'square', x: f.x + rand(-0.5, 0.5) * k, y: y - 5 * k, vy: -rand(4, 8) * me.s, life: rand(220, 360), size: 0.35, color: pick(prop.fire.slice(1, 4)), shrink: true, fade: 1 });
      }
    });
  };
  props.add(prop);
  return prop;
}

// A puff of foxfire specks at (x, y), out in every direction.
export const flare = (me, x, y, n = 10, speed = 9) => fx.burst(x, y, me.s, foxfireOf(me).slice(0, 4), n, speed, 0, 420);

// Lights a new foxfire at (x, y) in `prop`, growing up from nothing; resolves once it's lit.
export async function light(g, prop, x, y, ms = 160) {
  const f = { x, y, size: 0, alpha: 1 };
  prop.flames.push(f);
  flare(g.me, x, y - 2 * g.me.s, 4, 4);
  await animate(ms, g, t => { f.size = t; });
  f.size = 1;
  return f;
}

// Out it goes: smaller and fainter, a last speck rising.
export async function douse(g, prop, f, ms = 220) {
  await animate(ms, g, t => { f.size = 1 - t * 0.6; f.alpha = 1 - t; });
  fx.emit({ kind: 'square', x: f.x, y: f.y - 3 * g.me.s, vy: -6 * g.me.s, life: 300, size: 0.4, color: prop.fire[2], shrink: true, fade: 1 });
  prop.flames = prop.flames.filter(o => o !== f);
}

// One foxfire from where it is to the pest in an arc; it bursts on arrival.
async function fly(g, f, mite, fire, bend) {
  const me = g.me, s = me.s, from = { x: f.x, y: f.y };
  const goal = () => ({ x: mite.x, y: Math.min(groundOf(mite) - s, mite.y - 1.5 * s) + 2 * s });
  await animate(300, g, t => {
    const q = goal(), e = easeInOut(t);
    f.x = lerp(from.x, q.x, e); f.y = lerp(from.y, q.y, e) - Math.sin(Math.PI * t) * bend * s;
    if (Math.random() < 0.7) fx.emit({ kind: 'square', x: f.x, y: f.y - 2 * s, vx: rand(-2, 2) * s, vy: -rand(1, 3) * s, life: 240, size: 0.4, color: pick(fire.slice(1, 4)), shrink: true, fade: 0.9 });
  });
  fx.burst(f.x, f.y - 2 * s, s, [fire[0], fire[2], ...mite.colors.slice(0, 2)], 8, 8, 0, 320);
  fx.star(f.x, f.y - 3 * s, 260);
}

export default {
  label: 'Fox fire',
  range: 'far',
  async attack(g, mite) {
    const me = g.me, s = me.s, dir = Math.sign(mite.x - me.x) || 1, prop = foxfireProp(me), fire = prop.fire;
    setShape(me, 'side', 'side', dir);
    me.pose.eyes = dir > 0 ? 'right' : 'left';
    await wait(200, g);
    try {
      // A foxfire at the tip of each of three tails, one after another.
      const tips = tipsOf(me);
      for (let i = 0; i < 3; i++) {
        const t = tips[i % Math.max(1, tips.length)] || { x: me.x - dir * 5 * s, y: me.y - 12 * s };
        await light(g, prop, t.x, t.y, 130);
      }
      // They circle over its back, once.
      const over = () => ({ x: me.x - dir * 2 * s, y: me.y - 16 * s }), starts = prop.flames.map(f => ({ x: f.x, y: f.y }));
      await animate(650, g, t => {
        const c = over(), e = easeInOut(Math.min(1, t * 2.5));
        prop.flames.forEach((f, i) => {
          const a = t * Math.PI * 2 + (i * Math.PI * 2) / 3;
          f.x = lerp(starts[i].x, c.x + Math.cos(a) * 6 * s, e); f.y = lerp(starts[i].y, c.y + Math.sin(a) * 2.5 * s, e);
        });
      });
      // A flick of its tails, and off they fly: two together that singe it, then the last.
      pulse(me, 'sideSquash');
      const pair = prop.flames.slice(0, 2).map((f, i) => {
        const shot = wait(i * 70, g).then(() => fly(g, f, mite, fire, 8 + i * 5));
        shot.catch(() => {});
        return shot;
      });
      await Promise.all(pair);
      for (const f of prop.flames.slice(0, 2)) f.alpha = 0;
      mite.hit = 1;
      await wait(260, g);
      mite.hit = 0;
      pulse(me, 'sideSquash');
      const last = prop.flames[2];
      if (last) await fly(g, last, mite, fire, 12);
      if (last) last.alpha = 0;
      // It's alight in a ring of pale flame, and gone.
      burning(me, mite.x, groundOf(mite), fire, { wide: 3, tall: 4, life: 950 });
      await wait(180, g);
      killMite(mite);
      await wait(400, g);
    } finally {
      props.delete(prop);
      me.pose.eyes = 'center';
    }
    if (mite.alive) killMite(mite);
    setShape(me, 'normal', 'front');
    await wait(160, g);
  },
};

// Used by its other moves: a gentle glow of foxfire specks round a point (a lantern, a jewel).
export function glimmer(me, x, y, r = 4) {
  if (Math.random() < 0.3) fx.emit({ kind: 'square', x: x + rand(-r, r) * me.s, y: y + rand(-r, r) * me.s, vy: -rand(2, 5) * me.s, life: rand(260, 420), size: rand(0.3, 0.5), color: pick(foxfireOf(me).slice(0, 3)), shrink: true, fade: 1 });
}

