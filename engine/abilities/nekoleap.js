// Leaping like a little cat (Neko): it turns to where it's going, crouches low with its eyes on it
// and springs, stretched out with its legs out front and back, in an arc, and lands soft on its paws
// with a little squash. A long way off, it first runs along what it's on, as close as it gets. Every
// small jump of its is a little spring like it (hop).

import { wait, animate, lerp, clamp } from '../core.js';
import { spotPoint, spotScale, setShape, pulse } from '../companion.js';
import { walkOn } from '../travel.js';

// Down low facing `dir`, ready to spring.
async function crouch(g, dir, ms = 220) {
  const me = g.me, side = me.shapes.side;
  setShape(me, 'side', 'side', dir);
  await wait(150, g);
  me.target = { ...side, leg: Math.max(1, side.leg - 1), view: 'side', face: dir };
  await wait(ms, g);
}

// The spring to target() (read live: the spot may move), `high` of its pixels at most above the
// straight line, nose up as it rises and down as it comes down, its size going over to `s1`.
export async function leap(g, target, { s1 = g.me.s, high = 10, speed = 70 } = {}) {
  const me = g.me, p = me.pose, s0 = me.s;
  let end = target();
  if (!end) return false;
  const x0 = me.x, y0 = me.y, dir = Math.sign(end.x - x0) || me.face || 1, dist = Math.hypot(end.x - x0, end.y - y0);
  const h = Math.max(0, y0 - end.y) * 0.35 + clamp(dist * 0.2, 3 * s0, high * s0);
  me.target = { ...me.shapes.side, view: 'side', face: dir };
  p.legs = 'spread';
  me.rotAround = 'center';
  try {
    await animate(clamp(dist / (speed * s0), 0.3, 1.2) * 1000, g, t => {
      end = target() || end;
      me.x = lerp(x0, end.x, t);
      me.y = lerp(y0, end.y, t) - 4 * h * t * (1 - t);
      me.s = Math.round(lerp(s0, s1, clamp((t - 0.4) / 0.4, 0, 1)));
      const vy = (end.y - y0) - 4 * h * (1 - 2 * t), vx = Math.abs(end.x - x0) + 4 * s0;
      me.rot = dir * clamp(Math.atan2(vy, vx), -0.6, 0.6) * 0.5;
    });
  } finally { me.rot = 0; me.rotAround = 'feet'; p.legs = 'stand'; }
  me.x = end.x; me.y = end.y; me.s = s1;
  pulse(me, 'sideSquash');
  return true;
}

export default {
  label: 'Cat jump',
  size: 'medium',
  // A small jump: a quick crouch and over it goes, side-on. One on the spot (happy, clicked) is a
  // little hop where it sits.
  async hop(target, g, toScale) {
    const me = g.me, end = target();
    if (!end) return false;
    if (Math.abs(end.x - me.x) < 2 * me.s && Math.abs(end.y - me.y) < 2 * me.s) {
      await animate(260, g, t => { me.jump = 4 * 2.2 * me.s * t * (1 - t); });
      me.jump = 0;
      await wait(60, g);
      return true;
    }
    await crouch(g, Math.sign(end.x - me.x) || me.face || 1, 120);
    await leap(g, target, { s1: toScale, high: 8, speed: 85 });
    await wait(80, g);
    setShape(me, 'normal', 'front');
    return true;
  },
  async travel(spot, g, from) {
    const me = g.me, s = me.s, end = spotPoint(me, spot);
    if (!end) return;
    // A long way along: it runs over first, as close below the spot as what it's on goes.
    const q = from?.geom();
    if (q && Math.abs(end.x - me.x) > 40 * s) {
      me.hurry = true;
      try { await walkOn(from, clamp(end.x, q.x1 + 9 * s, q.x2 - 9 * s), g, { stayTurned: true }); } finally { me.hurry = false; }
    }
    await crouch(g, Math.sign(end.x - me.x) || me.face || 1, end.y < me.y - 8 * s ? 380 : 220);
    await leap(g, () => spotPoint(me, spot), { s1: spotScale(me, spot), high: 16 });
    await wait(120, g);
    setShape(me, 'normal', 'front');
    await wait(150, g);
  },
};
