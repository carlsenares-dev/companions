// Over the other one's head in a duel, for what the player skins drink (playerdrink.js, playerunseen.js): off the ground, up and across,
// and down right behind it. Not an ability itself.

import { env, animate, clamp, lerp, putSince } from '../core.js';
import { resetPose } from '../companion.js';
import { arrive, baseOf } from '../travel.js';
import { TAU, gust, high, pound, press, smooth, tall } from './playersewing.js';

// How far apart two are, side by side, with a gap of so many pixels at screen size between them.
export const beside = (me, foe, gap = 7) => (me.shape.bw * me.s + foe.shape.bw * foe.s) / 2 + gap * env.S;
// up: so far over the other one's head (pixels at screen size).
const UP = 18, rise = (foe, up) => high(foe) + Math.max(0, foe.jump) + up * env.S;
// Whether it could: both on the same surface, room for it on the far side, and all of it on the screen up there. room(me, way): how far that
// one could go there.
export const clearOver = (me, foe, room, up = UP) => !!me.anchor && !!foe.anchor && baseOf(me.anchor).id === baseOf(foe.anchor).id && me.y - rise(foe, up) - tall(me) > 0
  && room(foe, Math.sign(foe.x - me.x) || 1) >= beside(me, foe) + 2 * env.S;

// turns: how often it turns over up there. quiet: no dust and no wind.
export async function overHead(g, foe, { up = UP, turns = 1, ms = 700, quiet = false } = {}) {
  const me = g.me, s = me.s, dir = Math.sign(foe.x - me.x) || 1, base = baseOf(me.anchor), x0 = me.x, h = rise(foe, up);
  let there = false;
  press(me, quiet ? 2 : 4);
  await animate(quiet ? 70 : 110, g, () => {});
  press(me, -1);
  if (!quiet) { gust(me, me.x, me.y, 0.9); pound(me.x, me.y, s, 0.5); }
  Object.assign(me, { moving: true, anchor: null, rotAround: 'center' });
  Object.assign(me.pose, { armL: 'up', armR: 'up', legs: 'spread' });
  try {
    await animate(ms, g, t => {
      const q = base.geom();
      if (q) me.y = q.y;
      // (High before it is over the other one, and down again only behind it.)
      me.x = lerp(x0, foe.x + dir * beside(me, foe), smooth(clamp((t - 0.12) / 0.76, 0, 1)));
      me.jump = h * (1 - Math.abs(2 * t - 1) ** 2.6);
      me.rot = dir * TAU * turns * smooth(clamp((t - 0.15) / 0.7, 0, 1));
    });
    there = true;
  } finally {
    // (Cut short up there it falls from where it was; put down somewhere else since, it stays there.)
    if (there) me.moving = false; else if (!putSince(g)) me.y -= me.jump;
    Object.assign(me, { jump: 0, rot: 0, rotAround: 'feet' });
  }
  const q = base.geom();
  if (!q) return false;
  arrive(me, { ledge: base, dx: clamp(me.x, q.x1, q.x2) - q.x1, rest: 'stand' });
  resetPose(me);
  press(me, quiet ? 1 : 3);
  if (!quiet) pound(me.x, me.y, s, 0.7);
  return true;
}
