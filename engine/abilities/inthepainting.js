// It is the painting. A gold frame comes down around it, and there it all is: the sky, the water, the railing, and two people
// far back. It keeps quite still, for a while. Then the two come a little closer, and it sees them.

import { clockNow } from '../clock.js';
import { env, wait, animate, lerp, easeOut, easeInOut, isCurrent, may } from '../core.js';
import { setShape, pulse } from '../companion.js';
import { standHere } from '../acts.js';
import { props } from '../stage.js';
import * as fx from '../particles.js';
import { skyProp, scream } from './skywaves.js';

const W = 14, TOP = 23, LOW = 2;       // the picture: from its middle to its sides, up and down (its pixels)
const GOLD = ['#FFE58A', '#E9B93C', '#B98420', '#8A5E14'], DARK = '#1F2536';

// The picture in its frame: down (0: still above the screen, 1: in its place), rot (how crooked it hangs), near (how close the two
// people at the back have come), look (they look round the edge of their hats).
function picture(me, close = false) {
  const o = { kind: 'framedpicture', owner: me, down: 0, rot: 0, near: 0, alpha: 1, out: 0 };
  // (The sky is its own prop elsewhere; here it's a part of the picture.)
  const sky = close ? null : skyProp(me, { wide: W, tall: 14, at: () => ({ x: 0, y: -16 * me.s }), edge: false });
  if (sky) { props.delete(sky); o.sky = sky; sky.big = 1; }
  const y0 = () => me.y - (1 - o.down) * (me.y + 8 * me.s);
  const placed = fn => { const { ctx } = env, s = me.s; ctx.save(); ctx.translate(Math.round(me.x), Math.round(y0())); if (o.rot) { ctx.translate(0, -TOP * s); ctx.rotate(o.rot); ctx.translate(0, TOP * s); } fn(ctx, s); ctx.restore(); };
  const box = (ctx, s, l, t, w, h, color) => { ctx.fillStyle = color; ctx.fillRect(l * s, t * s, w * s, h * s); };
  if (close) {
    o.down = 1;
    o.drawFront = () => placed((ctx, s) => {
      const top = -Math.max(14, -(me.rig?.hatTop ?? 0)) - 3;
      box(ctx, s, -8, top, 16, 1, GOLD[1]);
      box(ctx, s, -7, top + 1, 14, 1, GOLD[3]);
      for (const x of [-8, 6]) {
        box(ctx, s, x, top + 1, 2, -top - 2, GOLD[2]);
        box(ctx, s, x, top + 2, 1, -top - 4, GOLD[1]);
      }
      box(ctx, s, -8, -2, 16, 1, GOLD[1]);
      box(ctx, s, -8, -1, 16, 1, GOLD[3]);
    });
    props.add(o);
    return o;
  }
  o.draw = now => placed((ctx, s) => {
    ctx.save();
    ctx.beginPath(); ctx.rect(-W * s, -TOP * s, 2 * W * s, (TOP - LOW) * s); ctx.clip();
    sky.draw(now);
    // The fjord, a hill, and the bridge that runs back to the left.
    const t = now / 900;
    for (let r = 0; r < 7; r++) { const l = 2 + Math.round(1.6 * Math.sin(r * 0.9 + t)) - r; box(ctx, s, l, -14 + r, W - l, 1, ['#3E6AA3', '#2C4F86', '#5C89BD'][(r + Math.floor(t)) % 3]); }
    for (let r = 0; r < 12; r++) box(ctx, s, -W, -12 + r, 8 + Math.round(r * 1.75), 1, r % 3 ? '#8A5A34' : '#6B4226');
    for (let r = 0; r < 12; r++) { const c = -W + 8 + Math.round(r * 1.75); box(ctx, s, c, -14 + r, 2, 1, '#4A2C1A'); if (r % 4 === 1) box(ctx, s, c, -14 + r, 1, 4, '#4A2C1A'); }
    // The two at the back.
    const k = o.near, h = Math.round(lerp(5, 8, k)), y = Math.round(lerp(-10, -6, k));
    for (const [c, d] of [[-12.5, 0], [-9, 0.7]]) {
      const x = c + (k > 0 && k < 1 ? 0.3 * Math.sin(clockNow() / 70 + d) : 0), w = k > 0.5 ? 3 : 2;
      box(ctx, s, x, y - h + 2, w, h - 2, DARK); box(ctx, s, x, y - h, w, 2, '#E3C08F'); box(ctx, s, x - 0.5, y - h - 0.6, w + 1, 1, DARK); box(ctx, s, x + 0.2, y - h - 1.8, w - 0.4, 1.4, DARK);
      if (k > 0.5) box(ctx, s, x + 1.6, y - h + 0.7, 0.8, 0.8, DARK);
    }
    ctx.restore();
  });
  o.drawFront = () => placed((ctx, s) => {
    const l = -W, r = W, t = -TOP, b = -LOW;
    // Four sides of old gold, light above and dark below, with a knob at every corner.
    [[l - 3, t - 3, r - l + 6, 1, GOLD[0]], [l - 3, t - 2, r - l + 6, 1, GOLD[1]], [l - 1, t - 1, r - l + 2, 1, GOLD[3]],
      [l - 3, t - 2, 1, b - t + 5, GOLD[0]], [l - 2, t - 1, 1, b - t + 3, GOLD[1]], [l - 1, t - 1, 1, b - t + 2, GOLD[3]],
      [r, t - 1, 1, b - t + 2, GOLD[2]], [r + 1, t - 1, 1, b - t + 3, GOLD[1]], [r + 2, t - 2, 1, b - t + 5, GOLD[2]],
      [l - 1, b, r - l + 2, 1, GOLD[2]], [l - 2, b + 1, r - l + 4, 1, GOLD[1]], [l - 3, b + 2, r - l + 6, 1, GOLD[3]]].forEach(q => box(ctx, s, ...q));
    for (const [c, e] of [[l - 4, t - 4], [r, t - 4], [l - 4, b - 1], [r, b - 1]]) { box(ctx, s, c, e, 4, 4, GOLD[1]); box(ctx, s, c, e, 3, 1, GOLD[0]); box(ctx, s, c + 1, e + 1, 2, 2, GOLD[2]); }
    for (let c = l + 2; c < r - 1; c += 5) { box(ctx, s, c, t - 2, 2, 1, GOLD[0]); box(ctx, s, c, b + 1, 2, 1, GOLD[0]); }
  });
  props.add(o);
  return o;
}

// A close gold frame fades in around the still figure, whose eyes glance aside and back.
async function quiet(g) {
  const { me } = g;
  standHere(me);
  if (!me.anchor) return;
  const { pose: p, target, nextBlink } = me, { eyes, variant, pace, blink } = p;
  let frame;
  try {
    setShape(me, 'normal', 'front');
    me.nextBlink = Infinity;
    Object.assign(p, { eyes: null, variant: 'calm', pace: 0, blink: false });
    await wait(600, g);
    frame = picture(me, true);
    frame.alpha = 0;
    await animate(1500, g, t => { frame.alpha = easeInOut(t); });
    await wait(2100, g);
    p.eyes = 'left'; await wait(1350, g);
    p.eyes = null; await wait(1200, g);
    await animate(1500, g, t => { frame.alpha = 1 - easeInOut(t); });
  } finally {
    if (frame) props.delete(frame);
    Object.assign(p, { eyes, variant, pace, blink });
    Object.assign(me, { target, nextBlink });
  }
}

export default {
  label: 'Gold frame',
  size: 'small',
  async idle(g) {
    if (!may(g, 'big')) return quiet(g);
    const me = g.me, p = me.pose, s = me.s;
    standHere(me);
    if (!me.anchor) return;
    let o = null;
    try {
      setShape(me, 'normal', 'front');
      p.variant = 'calm'; p.eyes = 'up';
      await wait(350, g);
      o = picture(me);
      await animate(560, g, t => { o.down = t < 0.72 ? (t / 0.72) ** 2 : 1 - 0.05 * Math.sin((t - 0.72) / 0.28 * Math.PI); });
      o.down = 1;
      for (const d of [-1, 1]) fx.puff(me.x + d * 13 * s, me.y - 2 * s, s);
      pulse(me, 'squash');
      p.eyes = 'left'; await wait(280, g); p.eyes = 'right'; await wait(280, g);
      // Then it knows what to do.
      p.variant = null; p.eyes = 'center';
      await wait(1900, g);
      p.eyes = 'left'; await wait(300, g); p.eyes = 'center'; await wait(500, g);
      // The two at the back come closer. They have never been closer.
      await animate(900, g, t => { o.near = easeInOut(t); });
      o.near = 1;
      await wait(700, g);
      p.eyes = 'left';
      await wait(900, g);
      o.sky.fast = 5;
      let swing = 0;
      await scream(g, 1700, { each: (t, gust) => { swing = Math.max(swing, gust); o.rot = 0.12 * swing + 0.02 * gust * Math.sin(clockNow() / 30); o.near = Math.max(0, 1 - t * 3); } });
      o.sky.fast = 1;
      p.variant = 'mute'; p.eyes = 'center';
      await wait(700, g);
      // The picture hangs crooked. It puts it straight.
      p.eyes = 'up'; await wait(350, g);
      p.variant = 'hi';
      const r = o.rot;
      await animate(420, g, t => { o.rot = r * (1 - easeOut(t)); });
      o.rot = 0;
      p.variant = 'calm'; p.eyes = 'closed'; await wait(500, g);
      p.eyes = 'up';
      await animate(420, g, t => { o.down = 1 - t * t; });
      p.eyes = 'center';
      await wait(250, g);
    } finally {
      if (o) props.delete(o);
      if (isCurrent(g)) { me.rot = 0; Object.assign(p, { variant: null, eyes: 'center', pace: 1 }); }
    }
  },
};
