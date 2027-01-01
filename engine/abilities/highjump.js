// A strong jump up onto something (or over to it): a deep crouch to gather itself, then off in a clear arc that slows at the
// top, and down softly, with a small squash. The quiet way up for whoever's own ways are all large. Not an ability itself:
// highJump() is for others, on any companion's run token.
//
//   await highJump(g, spot)
//   await highJump(g, spot, { crouching(t) {}, off() {}, flying(t, rise) {} })   with something of its own added: t 0 to 1,
//                                                                 rise 1 on the way up, 0 at the top, -1 coming down

import { animate, clamp, easeInOut, easeOut, lerp, rand, wait } from '../core.js';
import { setShape, spotPoint, spotScale } from '../companion.js';
import * as fx from '../particles.js';
import { hang } from './warleap.js';

const DUST = ['#E9E2D8', '#D8CFC2'];
const puff = (me, n) => {
  for (let k = 0; k < n; k++) fx.emit({ kind: 'square', x: me.x + rand(-5, 5) * me.s, y: me.y, vx: rand(-9, 9) * me.s, vy: -rand(1, 5) * me.s,
    life: rand(260, 420), size: rand(0.4, 0.8), color: DUST[k % 2], shrink: true, fade: 0.7 });
};

// The way from (x0, y0) up past the higher end by `above` and down onto `end`, for u 0 to 1: up beside a window first, then in
// over its edge, so it never goes through it. Gives x, y and how steep it is: 1 going up, 0 at the top, -1 coming down.
export function archTo(x0, y0, end, above, u) {
  const rise = Math.max(0, y0 - end.y) + above, drop = Math.max(0, end.y - y0) + above;
  const top = Math.sqrt(rise) / (Math.sqrt(rise) + Math.sqrt(drop)), k = u < top ? u / top - 1 : (u - top) / (1 - top);
  const aside = easeInOut(clamp((u - top * 0.35) / (1 - top * 0.35), 0, 1));
  return { x: lerp(x0, end.x, lerp(u, aside, 0.8)), y: u < top ? y0 - rise * (1 - k * k) : end.y - drop * (1 - k * k), steep: -k };
}

export async function highJump(g, spot, { crouching, off, flying } = {}) {
  const me = g.me, p = me.pose, s0 = me.s, s1 = spotScale(me, spot);
  let end = spotPoint(me, spot);
  if (!end) return;
  const before = { rot: me.rot, rotAround: me.rotAround }, dir = Math.sign(end.x - me.x) || me.face, side = !!me.shapes.side;
  const look = side ? 'side' : 'front', low = side ? me.shapes.sideSquash : me.shapes.squash;
  const stand = () => setShape(me, side ? 'side' : 'normal', look, dir);
  const down = () => { me.target = { ...low, view: look, face: dir }; };
  try {
    stand();
    p.eyes = 'up';
    await wait(180, g);
    down();
    p.legs = 'spread';
    await animate(420, g, t => { me.rot = -dir * 0.04 * easeOut(t); crouching?.(t); });
    // Off. The higher it is, the longer it takes, but less and less: a jump stays a jump.
    end = spotPoint(me, spot) || end;
    const x0 = me.x, y0 = me.y, far = Math.hypot(end.x - x0, end.y - y0) / s0;
    const over = clamp(far * 0.14, 5, 11) * s0, ms = clamp(420 + 62 * Math.sqrt(far), 560, 1250);
    puff(me, 6);
    off?.();
    setShape(me, 'stretch', look, dir);
    Object.assign(p, { armL: 'up', armR: 'up', legs: 'walkB' });
    me.rotAround = 'center';
    await animate(ms, g, t => {
      const now = spotPoint(me, spot);
      if (now) end = now;
      const u = lerp(t, hang(t), 0.35), at = archTo(x0, y0, end, over, u);
      me.x = at.x; me.y = at.y;
      me.s = Math.round(lerp(s0, s1, clamp((u - 0.5) / 0.3, 0, 1)));
      if (at.steep < 0.4) stand();
      me.rot = dir * 0.05 * clamp(at.steep - 0.2, -1, 1);
      flying?.(t, at.steep);
    });
    Object.assign(me, { x: end.x, y: end.y, s: s1, rot: 0 });
    down();
    Object.assign(p, { armL: 'side', armR: 'side', legs: 'spread', eyes: 'center' });
    puff(me, 4);
    await wait(170, g);
    p.legs = 'stand';
    stand();
    await wait(200, g);
    setShape(me, 'normal', 'front');
    await wait(120, g);
  } finally { Object.assign(me, before); }
}
