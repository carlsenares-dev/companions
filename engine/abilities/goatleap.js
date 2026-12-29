// Leaping like a mountain goat, Krampus's way across: side-on, he bounds along his surface in a
// few heavy hops, his chain clanking down with each one, then crouches and takes one big leap the
// rest of the way, bits of chain flying up behind him, and lands with a stomp: dust both ways, a
// clatter of chain and bells, and he straightens up.
//
// leapTo() is the big leap on its own, and stomp() the landing, for his other moves.

import { wait, animate, lerp, clamp, chance } from '../core.js';
import { spotPoint, spotScale, setShape, pulse } from '../companion.js';
import * as fx from '../particles.js';
import { hang } from './warleap.js';
import { clank } from './chainrattle.js';

const STEP = 20;                 // one bound along his surface (his pixels)
const LOW = 5;                   // ... and how high it goes
const DUST = ['#E9E2D8', '#D8CFC2'];

// Landing heavily: dust both ways along the ground, and his chain and bells clatter.
export function stomp(me, n = 8) {
  fx.burst(me.x, me.y, me.s, DUST, n, 7, 0, 340);
  clank(me, { notes: 1, links: 4 });
}

// Side-on toward dir at once, crouching low (ms), ready to spring.
async function crouch(g, dir, ms) {
  const me = g.me;
  me.view = 'side'; me.face = dir;
  me.shape = { ...me.shapes.side };
  me.target = { ...me.shapes.sideSquash, view: 'side', face: dir };
  me.pose.eyes = dir > 0 ? 'right' : 'left';
  await wait(ms, g);
}

// One big leap to target() (read live), in a high arc that hangs a moment at the top, leaning
// into it; he lands in a crouch with a stomp. high: how high the arc goes (his pixels).
export async function leapTo(g, target, { toScale = g.me.s, high = null, crouchMs = 260 } = {}) {
  const me = g.me, p = me.pose, s0 = me.s;
  let end = target();
  if (!end) return false;
  const dir = Math.sign(end.x - me.x) || me.face || 1;
  await crouch(g, dir, crouchMs);
  me.target = { ...me.shapes.side, view: 'side', face: dir };
  me.shape = { ...me.shapes.side, bw: me.shapes.side.bw - 1, bh: me.shapes.side.bh + 1 };   // (stretched, springing off)
  fx.burst(me.x, me.y, s0, DUST, 5, 5, 0, 280);
  const x0 = me.x, y0 = me.y, dist = Math.hypot(end.x - x0, end.y - y0);
  const h = (high ?? clamp(dist / s0 * 0.22, 8, 26)) * s0 + Math.max(0, y0 - end.y) * 0.25;
  me.rotAround = 'center';
  Object.assign(p, { legs: 'walk', stride: 1.3, armL: 'up', armR: 'up' });
  try {
    await animate(clamp(dist / (80 * s0), 0.55, 1.35) * 1000, g, t => {
      end = target() || end;
      const u = hang(t);
      me.x = lerp(x0, end.x, u); me.y = lerp(y0, end.y, u);
      me.jump = 4 * h * u * (1 - u);
      me.s = Math.round(lerp(s0, toScale, clamp((t - 0.4) / 0.4, 0, 1)));
      me.rot = dir * lerp(-0.14, 0.14, u);
      if (Math.random() < 0.25) clank(me, { notes: 0, links: 1 });
    });
  } finally {
    me.rot = 0; me.rotAround = 'feet'; me.jump = 0;
    Object.assign(p, { legs: 'stand', stride: 0, armL: 'side', armR: 'side' });
  }
  end = target() || end;
  me.x = end.x; me.y = end.y; me.s = toScale;
  // Down hard, a stomp, and up he straightens.
  me.shape = { ...me.shapes.sideSquash };
  me.target = { ...me.shapes.sideSquash, view: 'side', face: dir };
  stomp(me);
  await wait(200, g);
  setShape(me, 'side', 'side', dir);
  await wait(140, g);
  return true;
}

export default {
  label: 'Goat jump',
  size: 'medium',
  async travel(spot, g, from) {
    const me = g.me, p = me.pose;
    let end = spotPoint(me, spot);
    if (!end) return;
    const s = me.s, dir = Math.sign(end.x - me.x) || 1;
    // A few bounds along his own surface first, while the spot is far along it.
    const q0 = from?.geom();
    if (q0 && Math.abs(me.y - q0.y) < 2) {
      await crouch(g, dir, 160);
      me.target = { ...me.shapes.side, view: 'side', face: dir };
      let dx = me.x - q0.x1;                                  // (along his surface, which can move)
      for (let k = 0; k < 4; k++) {
        const q = from.geom();
        end = spotPoint(me, spot) || end;
        if (!q) break;
        const x = q.x1 + dx, room = (dir > 0 ? q.x2 - x : x - q.x1) - 10 * s, left = Math.abs(end.x - me.x);
        if (room < STEP * s || left < 2.4 * STEP * s) break;
        const a = dx, b = dx + dir * STEP * s;
        Object.assign(p, { legs: 'walk' });
        await animate(300, g, t => {
          const g2 = from.geom();
          if (!g2) return;
          me.x = g2.x1 + lerp(a, b, t); me.y = g2.y;
          me.jump = 4 * LOW * s * t * (1 - t);
          p.stride = 1.2 + 2 * Math.sin(Math.PI * t);
        });
        dx = b;
        me.jump = 0;
        pulse(me, 'sideSquash');
        clank(me, { notes: chance(0.4) ? 1 : 0, links: 2 });
        await wait(60, g);
      }
      Object.assign(p, { legs: 'stand', stride: 0 });
    }
    // The big leap, the rest of the way.
    await leapTo(g, () => spotPoint(me, spot), { toScale: spotScale(me, spot) });
    setShape(me, 'normal', 'front');
    await wait(160, g);
  },
};
