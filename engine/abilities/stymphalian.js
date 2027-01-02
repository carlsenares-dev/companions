// The Stymphalian birds, the bronze-feathered birds of Ares: a flock comes swooping down out of
// the sky and hovers over the pest, wings beating, and shoots its metal feathers at it like darts,
// volley after volley. The darts stick in the ground all around it, glinting, and the last volley
// strikes it. Then the flock wheels away up into the sky.
//
// The birds are drawn in the companion's own palette letters (its bronze; their eyes burn with its
// fire, fire.js), so they take on its outfit: steel birds for Mars, gold for the Golden God.

import { clockNow } from '../clock.js';
import { env, wait, animate, lerp, clamp, rand, easeInOut } from '../core.js';
import { props } from '../stage.js';
import { blit } from '../pixels.js';
import * as fx from '../particles.js';
import { killMite } from '../acts.js';
import { drawTurned, groundOf } from './weapons.js';
import { fireOf } from './fire.js';

// A bird facing right, its wingbeat (after the vulture's), in palette letters: bronze B with its
// light h and shade b, dark d, bright H; and O, its eye, which burns with the companion's fire.
const art = rows => rows.flatMap((row, r) => [...row].flatMap((ch, c) => (ch === '.' ? [] : [[c, r, ch === 'O' ? ch : '@' + ch]])));
const LOOKS = {
  up: art([
    'HH............',
    '.hBB..........',
    '..hBBB....hH..',
    '...hBBBHHhBOHH',
    '..dBBBBBHb....',
    '.d..BBBB......',
    'dd...d........',
  ]),
  glide: art([
    '..........hH..',
    '...hBBBHHhBOHH',
    'HhBBBBBBHb....',
    '.dBBBBBB......',
    'dd...d........',
  ]),
  down: art([
    '..........hH..',
    '....BBBHHhBOHH',
    '..dBBBBBHb....',
    '.d.hBBBB......',
    'dd.hBB.d......',
    '..hB..........',
    '.HH...........',
  ]),
};
const FLAPS = ['up', 'glide', 'down', 'glide'];
const SIZE = { up: [14, 7], glide: [14, 5], down: [14, 7] };
const BEAK = [13, 1];                   // where the darts leave from, from a bird's middle (facing right)
const DART = [[0, 0, '#FFFFFF'], ...art(['H', 'h', 'B', 'b']).map(([c, r, t]) => [c, r + 1, t])];   // a bronze feather, its point at (0, 0)
const FLOCK = 4, ROUNDS = 3;            // (in a duel only two volleys: one round the other, and the one that strikes)

// The flock as one prop, drawn in front of everyone: each bird at (x, y) (its middle) facing dir,
// beating its wings at its own pace.
function flock(me) {
  const birds = Array.from({ length: FLOCK }, (_, i) => ({ x: 0, y: 0, dir: 1, alpha: 1, beat: rand(70, 95), ph: i * 1.7 }));
  const eye = fireOf(me)[1];
  const prop = { kind: 'birds', owner: me, alpha: 1, birds, drawFront(now) {
    const ctx = env.ctx, alpha = ctx.globalAlpha;
    for (const b of birds) {
      if (b.alpha <= 0) continue;
      const look = FLAPS[Math.floor(now / b.beat + b.ph) % FLAPS.length], px = LOOKS[look], [w, h] = SIZE[look], s = me.s;
      const flipped = (b.dir > 0 ? px : px.map(([c, r, t]) => [w - 1 - c, r, t])).map(([c, r, t]) => [c, r, t === 'O' ? eye : t]);
      ctx.globalAlpha = alpha * b.alpha;
      blit(flipped, b.x - (w / 2) * s, b.y - (h / 2) * s, s, now, me.look);
      // A shine sweeping across its bronze now and then.
      const sweep = Math.floor((now / 45 + b.ph * 37) % 60);
      ctx.globalAlpha = alpha * b.alpha * 0.75;
      blit(flipped.filter(([c, r]) => c + r === sweep || c + r === sweep - 1).map(([c, r]) => [c, r, '#FFFFFF']), b.x - (w / 2) * s, b.y - (h / 2) * s, s, now, null);
    }
    ctx.globalAlpha = alpha;
  } };
  props.add(prop);
  return prop;
}

export default {
  label: 'Stymphalian birds',
  range: 'far',
  async attack(g, mite) {
    const me = g.me, s = me.s, duel = !!mite.foe, side = Math.sign(me.x - mite.x) || 1;   // they come in over it from its side
    const ground = () => groundOf(mite);
    const target = () => ({ x: mite.x, y: Math.min(ground(), mite.y - 1.5 * s) });
    const slot = i => ({ x: mite.x + (i - (FLOCK - 1) / 2) * 10 * s, y: Math.max(8 * s, ground() - 27 * s - (i % 2) * 5 * s) });
    const f = flock(me), darts = [];
    try {
      // Down out of the sky in a swooping line, one after another.
      const from = f.birds.map((b, i) => ({ x: me.x + side * (30 + i * 9) * s, y: Math.min(me.y, ground()) - (60 + i * 6) * s }));
      await animate(duel ? 760 : 1300, g, t => f.birds.forEach((b, i) => {
        const k = clamp((t - i * 0.08) / 0.68, 0, 1), e = easeInOut(k), q = slot(i);
        const x = lerp(from[i].x, q.x, e), y = lerp(from[i].y, q.y, e) + Math.sin(Math.PI * k) * 14 * s;
        b.dir = k < 0.9 ? Math.sign(q.x - from[i].x) || -side : Math.sign(mite.x - q.x) || -side;
        b.alpha = Math.min(1, k * 4);
        Object.assign(b, { x, y });
      }));
      // Volley after volley of bronze feathers, the last one at the pest itself.
      const hover = () => { const now = clockNow(); f.birds.forEach((b, i) => { const q = slot(i); b.x = q.x; b.y = q.y + Math.sin(now / 160 + i * 1.3) * s; b.dir = Math.sign(mite.x - q.x) || b.dir; }); };
      const shots = [], rounds = duel ? 2 : ROUNDS;
      for (let round = 0; round < rounds; round++) {
        const last = round === rounds - 1;
        for (const [i, b] of f.birds.entries()) {
          hover();
          const from = { x: b.x + b.dir * (BEAK[0] - 7) * s, y: b.y + BEAK[1] * s };
          const off = last ? rand(-1.5, 1.5) * s : rand(5, 10) * s * (Math.random() < 0.5 ? -1 : 1);
          const goal = () => (last ? target() : { x: mite.x + off, y: ground() });
          const dart = { kind: 'dart', owner: me, alpha: 1, x: from.x, y: from.y, angle: Math.atan2(goal().x - from.x, -(goal().y - from.y)) };
          dart.drawFront = now => drawTurned(DART, dart.x, dart.y, s, dart.angle, me.look, now);
          props.add(dart); darts.push(dart);
          shots.push(animate(170, g, t => {
            const q = goal();
            Object.assign(dart, { x: lerp(from.x, q.x, t), y: lerp(from.y, q.y, t), angle: Math.atan2(q.x - from.x, -(q.y - from.y)) });
            if (Math.random() < 0.6) fx.emit({ kind: 'square', x: dart.x, y: dart.y, life: 140, size: 0.4, color: '#FFFFFF', fade: 0.7 });
          }).then(() => {
            fx.star(dart.x, dart.y - s, 260);
            if (last) {                                       // it's struck
              fx.burst(dart.x, dart.y, s, ['#FFFFFF', ...mite.colors.slice(0, 2)], 6, 7, 0, 300);
              mite.hit = 1;
            } else {                                          // it sticks in the ground, quivering
              fx.burst(dart.x, dart.y, s, ['#E9E2D8', '#D8CFC2'], 3, 4, 0, 220);
              dart.y += s;
            }
          }));
          shots[shots.length - 1].catch(() => {});
          b.y -= s;                                           // the kick of the shot
          await wait(duel ? 40 : 110, g);
        }
        if (!duel) await wait(last ? 200 : 260, g);
      }
      await Promise.all(shots);
      killMite(mite);
      for (const d of darts) if (props.has(d)) animate(500, g, t => { d.alpha = 1 - t; }).catch(() => {});
      await wait(duel ? 60 : 380, g);
      // Off up into the sky, wheeling away.
      const at = f.birds.map(b => ({ x: b.x, y: b.y }));
      await animate(duel ? 640 : 1000, g, t => f.birds.forEach((b, i) => {
        const k = clamp((t - i * 0.07) / 0.72, 0, 1), e = k * k;
        b.dir = -side;
        b.x = at[i].x - side * e * 50 * s; b.y = at[i].y - e * 46 * s - Math.sin(Math.PI * k) * 4 * s;
        b.alpha = 1 - Math.max(0, (k - 0.6) / 0.4);
      }));
    } finally {
      props.delete(f);
      for (const d of darts) props.delete(d);
    }
    if (mite.alive) killMite(mite);
  },
};
