// Leaping like a cat (Bastet): she turns to where she's going and looks up at it, crouches low with
// her eyes fixed on it, wiggles her hindquarters, her tail twitching, and springs: stretched out
// in a long arc, golden motes trailing, she lands soft on all four paws with a little puff of
// golden dust. A cat leaps many times its height; a goddess, as far as she likes.
//
// Every small jump of hers is a little spring too (hop). crouch() and leapTo() are for her pounce
// too (pawswat.js).

import { wait, animate, lerp, clamp } from '../core.js';
import { pulse, spotPoint, spotScale, setShape } from '../companion.js';
import { strike, onFeet } from './catposes.js';
import { motes, goldDust } from './sunlight.js';

// Down low facing `dir`, eyes on it, a wiggle of the hindquarters and a twitch of the tail.
export async function crouch(g, dir, { eyes = 'center' } = {}) {
  const me = g.me, p = me.pose, side = me.shapes.side;
  onFeet(me, dir);
  p.eyes = eyes;
  await wait(180, g);
  me.target = { ...side, leg: Math.max(1, side.leg - 2), view: 'side', face: dir };
  await wait(240, g);
  try {
    await animate(560, g, t => { me.rot = -dir * 0.045 * Math.sin(t * Math.PI * 6); p.tail = 0.25 * Math.sin(t * Math.PI * 4); });
  } finally { me.rot = 0; p.tail = 0; }
  await wait(90, g);
}

// The spring: stretched out ("leap", her own drawing) in an arc to target() (read live, as the
// spot may move), `high` of her pixels at most above the straight line, nose up as she rises and
// down as she comes down, her size going over to `s1` (a smaller spot). Lands on her feet, side-on.
export async function leapTo(g, target, { s1 = g.me.s, high = 10, speed = 75, trail = true } = {}) {
  const me = g.me, s0 = me.s;
  let end = target();
  if (!end) return;
  const x0 = me.x, y0 = me.y, dir = Math.sign(end.x - x0) || me.face, dist = Math.hypot(end.x - x0, end.y - y0);
  const h = Math.max(0, y0 - end.y) * 0.35 + clamp(dist * 0.2, 4 * s0, high * s0);
  pulse(me, 'stretch');
  strike(me, 'leap', dir);
  me.rotAround = 'center';
  try {
    await animate(clamp(dist / (speed * s0), 0.35, 1.5) * 1000, g, t => {
      end = target() || end;
      me.x = lerp(x0, end.x, t);
      me.y = lerp(y0, end.y, t) - 4 * h * t * (1 - t);
      me.s = Math.round(lerp(s0, s1, clamp((t - 0.4) / 0.4, 0, 1)));
      const vy = (end.y - y0) - 4 * h * (1 - 2 * t), vx = Math.abs(end.x - x0) + 4 * s0;
      me.rot = dir * clamp(Math.atan2(vy, vx), -0.7, 0.7) * 0.55;
      if (trail && Math.random() < 0.45) motes(me, me.x - dir * 6 * me.s, me.y - 4 * me.s, { n: 1, spread: 2, rise: 2, life: 500 });
    });
  } finally { me.rot = 0; me.rotAround = 'feet'; }
  me.x = end.x; me.y = end.y; me.s = s1;
  onFeet(me, dir);
  me.shape = { ...me.shapes.sideSquash };                    // soft on all four paws
  goldDust(me, me.x, me.y, 5);
}

export default {
  label: 'Cat jump',
  size: 'medium',
  // Every small jump a little cat's spring: a quick crouch and over she goes, side-on. A jump on
  // the spot (happy, clicked) is a little hop as she stands, facing you.
  async hop(target, g, toScale) {
    const me = g.me, end = target();
    if (!end) return false;
    if (Math.abs(end.x - me.x) < 2 * me.s && Math.abs(end.y - me.y) < 2 * me.s) {
      await animate(260, g, t => { me.jump = 4 * 2.2 * me.s * t * (1 - t); });
      me.jump = 0;
      await wait(60, g);
      return true;
    }
    const dir = Math.sign(end.x - me.x) || me.face;
    onFeet(me, dir);
    me.target = { ...me.shapes.side, leg: Math.max(1, me.shapes.side.leg - 1), view: 'side', face: dir };
    await wait(140, g);
    await leapTo(g, target, { s1: toScale, high: 8, speed: 85, trail: false });
    await wait(80, g);
    setShape(me, 'normal', 'front');
    return true;
  },
  async travel(spot, g) {
    const me = g.me, p = me.pose;
    const end = spotPoint(me, spot);
    if (!end) return;
    const dir = Math.sign(end.x - me.x) || me.face;
    await crouch(g, dir, { eyes: end.y < me.y - 8 * me.s ? 'up' : 'center' });
    p.eyes = 'center';
    await leapTo(g, () => spotPoint(me, spot), { s1: spotScale(me, spot), high: 16, speed: g.duel ? 110 : 75 });
    // A flick of the tail, and she turns to you.
    try { await animate(320, g, t => { p.tail = 0.35 * Math.sin(t * Math.PI * 2); }); } finally { p.tail = 0; }
    setShape(me, 'normal', 'front');
    await wait(150, g);
  },
};
