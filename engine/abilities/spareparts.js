// Made of leftovers (the Baku): when all the other animals were finished, it's said, it was put
// together from the parts nobody had taken. Now and then they remember whose they were. Its ox tail
// swings round and moos, and it looks round for the ox. Its tiger legs drop into a crouch and creep
// off with the rest of it. Its trunk goes up by itself and toots. Then it holds the lot of them
// still and has a think about that.

import { clockNow } from '../clock.js';
import { env, tick, wait, animate, clamp, easeInOut, readable } from '../core.js';
import { setShape } from '../companion.js';
import { standHere } from '../acts.js';
import { baseOf } from '../travel.js';
import { FLOOR, castleLeft } from '../world.js';
import { spoken } from '../speech.js';
import { drawText, textWidth } from '../pixelfont.js';
import { props } from '../stage.js';
import { bodyPoint } from './snooze.js';
import { trunkTip } from './dreamparts.js';

// A word at one of its parts (at: a screen point, read live), popping up and drifting off.
function noise(me, text, at, color) {
  const t0 = clockNow(), prop = { kind: 'partNoise', owner: me, drawFront(now) {
    const t = (now - t0) / 1100, r = readable(me.s), u = Math.max(1, Math.round(r * 0.55)), ctx = env.ctx;
    if (t >= 1) { props.delete(prop); return; }
    const q = at(), a = ctx.globalAlpha, w = textWidth(text, u);
    ctx.globalAlpha = a * clamp((1 - t) * 3, 0, 1);
    drawText(ctx, text, clamp(Math.round(q.x - w / 2), u, Math.max(u, env.W - w - u)), Math.round(q.y - (3 + 4 * Math.min(1, t * 3)) * me.s - 2.75 * (r - me.s)), u, color);
    ctx.globalAlpha = a;
  } };
  props.add(prop);
}

// Its legs walk off with it, low and slow, dx along what it stands on, and stop.
async function prowl(g, dx) {
  const me = g.me, p = me.pose, s = me.s, base = me.anchor && baseOf(me.anchor), side = me.shapes.side, x0 = me.x;
  const q = base?.geom();
  const lo = q ? q.x1 + 11 * s : x0, hi = q ? (base === FLOOR ? castleLeft() : q.x2) - 11 * s : x0, x1 = q && hi > lo ? clamp(x0 + dx, Math.min(lo, x0), Math.max(hi, x0)) : x0;
  me.target = { ...side, bh: side.bh - 1, leg: Math.max(1, side.leg - 1), view: 'side', face: me.face };
  p.legs = 'walk'; p.stride = 0;
  me.moving = true;
  try {
    const t0 = clockNow(), ms = 1500;
    let t = 0;
    while (t < 1) {
      await tick(g);
      t = Math.min(1, (clockNow() - t0) / ms);
      const now = base?.geom();
      if (q && !now) return;
      me.x = x0 + (now ? now.x1 - q.x1 : 0) + (x1 - x0) * easeInOut(t);
      p.stride = 9 * easeInOut(t) + (x1 === x0 ? 6 * t : 0);
    }
  } finally {
    me.moving = false;
    p.legs = 'stand'; p.stride = 0;
    const now = base?.geom();
    if (now && me.anchor) me.anchor = { ...me.anchor, dx: me.x - now.x1 };
  }
}

export default {
  label: 'Its borrowed parts remember whose they were',
  async idle(g) {
    const me = g.me, p = me.pose, s = me.s;
    standHere(me);
    if (!me.anchor) return;
    const q = baseOf(me.anchor).geom(), dir = q && q.x2 - me.x < 26 * s ? -1 : 1;
    try {
      setShape(me, 'side', 'side', dir);
      await wait(360, g);
      // The ox tail.
      noise(me, spoken('Moo!'), () => bodyPoint(me, [-1, 6]), '#B07A24');
      await animate(900, g, t => { p.tail = 1.1 * Math.sin(t * Math.PI * 3) * (1 - t * 0.4); if (t > 0.3) p.eyes = 'wide'; });
      p.tail = 0;
      p.eyes = dir > 0 ? 'left' : 'right';
      setShape(me, 'side', 'side', -dir);                     // (what was that?)
      await wait(700, g);
      setShape(me, 'side', 'side', dir);
      p.eyes = 'center';
      await wait(420, g);
      // The tiger's legs.
      noise(me, spoken('Grrr...'), () => ({ x: me.x, y: me.y - 19 * s }), '#E07B2E');
      p.eyes = 'down';
      await prowl(g, dir * 13 * s);
      p.eyes = 'wide';
      setShape(me, 'side', 'side', dir);
      await wait(420, g);
      // The elephant's trunk.
      p.variant = 'toot';
      const tip = trunkTip(me);
      noise(me, spoken('Toot!'), () => tip, '#5B74C8');
      me.rotAround = 'feet';
      await animate(620, g, t => { me.rot = -dir * 0.1 * Math.sin(Math.PI * t); });
      me.rot = 0;
      p.variant = null;
      await wait(260, g);
      // All right. Quiet now, all of you.
      setShape(me, 'normal', 'front');
      await wait(300, g);
      p.eyes = 'closed';
      await wait(520, g);
      p.eyes = 'left'; await wait(300, g);
      p.eyes = 'right'; await wait(300, g);
    } finally {
      Object.assign(p, { variant: null, tail: 0, eyes: 'center', legs: 'stand' });
      me.rot = 0; me.rotAround = 'feet';
    }
    setShape(me, 'normal', 'front');
    await wait(200, g);
  },
};
