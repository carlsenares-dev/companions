// Coming down like a falling star. In the Iliad Athena darts down from Olympus "like a star that
// the son of Cronus sends as a sign, bright, and many sparks fly from it". Stepping off an edge she
// shines brighter and brighter, and in a flash she's a star of light that streaks down in a gentle
// arc to the spot, sparks streaming behind it; it strikes the ground in a burst of sparkles, and
// there she is, down on one knee in the glow, which fades as she rises. Falling (dropped, or the
// window under her gone), she turns into the star at once. A short drop is only a shimmer of
// sparkles that lets her down lightly.
//
// It's only a way down ("down": true), so it also catches her when she's dropped; asked to go up,
// she takes the general way up she uses most, or jumps. The light is her outfit's (starlight.js).

import { wait, animate, lerp, clamp, easeOut, easeInOut } from '../core.js';
import { spotPoint, setShape, pulse, resetPose } from '../companion.js';
import { blendHex } from '../color.js';
import { upInstead } from '../travel.js';
import { props } from '../stage.js';
import * as fx from '../particles.js';
import { starlightOf, sparkle, mote, starProp } from './starlight.js';

const SHORT = 18;            // a drop shorter than this (her pixels) is only a shimmer
const SPEED = 140;           // how fast the star falls, her pixels per second

// She glows: every color blended toward her light by k.
const glowing = (light, k) => color => (color[0] === '#' ? blendHex(color.slice(0, 7), light, k) : color);

// A shimmer of sparkles under her feet lets her down lightly.
async function shimmer(g, spot, end) {
  const me = g.me, s = me.s, p = me.pose, light = starlightOf(me);
  Object.assign(p, { legs: 'stand', armL: 'up', armR: 'up', eyes: 'down' });
  const y0 = me.y, x0 = me.x, ms = clamp((end.y - y0) / (45 * s), 0.25, 0.6) * 1000;
  await animate(ms, g, t => {
    end = spotPoint(me, spot) || end;
    me.y = lerp(y0, end.y, easeInOut(t)); me.x = lerp(x0, end.x, easeInOut(t));
    if (Math.random() < 0.6) mote(me, me.x, me.y + s, light);
  });
  sparkle(me, me.x, me.y, 6, 4, light);
  Object.assign(p, { armL: 'side', armR: 'side', eyes: 'center' });
  pulse(me, 'squash');
  await wait(200, g);
}

// The falling star.
async function asStar(g, spot, end, from) {
  const me = g.me, p = me.pose, light = starlightOf(me), s = me.s, dir = Math.sign(end.x - me.x) || 1;
  let star = null;
  try {
    // Brighter and brighter (standing on the edge; falling, at once)...
    setShape(me, 'normal', 'front');
    Object.assign(p, { eyes: from ? 'up' : 'wide', armL: 'up', armR: 'up', legs: from ? 'stand' : 'kick' });
    if (from) {
      await animate(520, g, t => { me.tint = glowing(light[1], 0.8 * t * t); if (Math.random() < 0.5) mote(me, me.x, me.y - 8 * s, light); });
    }
    // ...and in a flash she's a star.
    const mid = () => ({ x: me.x, y: me.y - 8 * s });
    sparkle(me, mid().x, mid().y, 10, 7, light);
    fx.burst(mid().x, mid().y, s, light, 12, 12, 0, 360);
    star = starProp(me, { ...mid(), size: 6 });
    me.alpha = 0; me.tint = null;
    // It streaks down to the spot in a gentle arc, sparks streaming behind it.
    const x0 = me.x, y0 = me.y, dist = Math.hypot(end.x - x0, end.y - y0) / s, ms = clamp(dist / SPEED, 0.35, 0.9) * 1000;
    await animate(ms, g, t => {
      end = spotPoint(me, spot) || end;
      const k = t * t;                                         // (faster and faster)
      me.x = lerp(x0, end.x, k) + Math.sin(Math.PI * t) * dir * 6 * s; me.y = lerp(y0, end.y, k);
      Object.assign(star, mid(), { size: 6 + Math.sin(t * 20) });
      for (let i = 0; i < 2; i++) mote(me, star.x - dir * (i + 1) * s, star.y - (i + 1) * 2 * s, light);
      if (Math.random() < 0.3) fx.star(star.x, star.y - 3 * s, 300);
    });
    // It strikes the ground in a burst of sparkles, and there she is, down on one knee in the glow.
    me.x = end.x; me.y = end.y;
    props.delete(star); star = null;
    for (let k = 0; k < 18; k++) {
      const a = (k / 18) * Math.PI * 2;
      fx.emit({ kind: 'square', x: me.x, y: me.y - s, vx: Math.cos(a) * 22 * s, vy: Math.sin(a) * 8 * s - 4 * s, life: 420, size: 0.7, color: light[k % 3], shrink: true, fade: 0.95 });
    }
    sparkle(me, me.x, me.y - 6 * s, 8, 8, light);
    me.alpha = 1;
    resetPose(me);
    me.target = { ...me.shapes.sideSquash, view: 'side', face: dir };
    me.shape = { ...me.shapes.sideSquash };
    Object.assign(p, { legs: 'spread', eyes: 'down' });
    await animate(600, g, t => { me.tint = glowing(light[1], 0.7 * (1 - easeOut(t))); });
    me.tint = null;
    // She rises.
    Object.assign(p, { legs: 'stand', eyes: 'center' });
    setShape(me, 'side', 'side', dir);
    pulse(me, 'stretch');
    await wait(220, g);
  } finally {
    if (star) props.delete(star);
    me.tint = null; me.alpha = 1;
  }
}

export default {
  label: 'Falling star',
  size: 'medium',
  down: true,
  async travel(spot, g, from) {
    const me = g.me;
    let end = spotPoint(me, spot);
    if (!end) return;
    if (end.y < me.y + 4 * me.s) return upInstead(spot, g, from);
    resetPose(me);                                              // (dropped: it was kicking)
    if (end.y - me.y < SHORT * me.s) await shimmer(g, spot, end);
    else await asStar(g, spot, end, from);
    setShape(me, 'normal', 'front');
    await wait(150, g);
  },
};
