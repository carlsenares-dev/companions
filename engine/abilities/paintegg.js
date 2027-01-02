// Painting an Easter egg: a plain white egg appears beside it with a twinkle, it takes up a little
// brush, turns to the egg and paints it stroke by stroke from the bottom up (a pastel pattern,
// now and then a rainbow, rarely gold), a drop of paint flying now and then. Then it sits back and
// admires it: a sparkle and a heart, and the egg is left lying there a while (someone may find it
// in an egg hunt). Now and then the egg starts to rock: the bunny jumps back wide-eyed, the shell
// cracks, and out pops a chick wearing the top of it, peeps, and toddles off.

import { may, wait, animate, lerp, clamp, rand, chance, easeOut } from '../core.js';
import { setShape, pulse } from '../companion.js';
import { baseOf } from '../travel.js';
import { standHere, lookAround } from '../acts.js';
import { props } from '../stage.js';
import { blendHex } from '../color.js';
import { blit, sprite } from '../pixels.js';
import * as fx from '../particles.js';
import { pawsOf } from './pebble.js';
import { drawTurned, shove } from './weapons.js';
import { eggPx, eggLook, lyingEgg, hatch, HATCH, goldSparkle, shellColors } from './paintedeggs.js';
import { hopPose } from './bunnyhop.js';
import { restingX } from './anybody.js';
import { roomierSide, tight } from './endsof.js';

const GAP = 10;                  // from its middle to the egg's, its pixels (more for a wide one)
const STROKES = 9;
const HATCHES = 0.28;            // how often the egg hatches

// A little paintbrush pointing up from the end of its handle at (0, 0), its tip dipped in `paint`.
const brushPx = paint => [...sprite(`
P
p
m
h
h
H
`, { m: '#B7C0C6', h: '#C98A4E', H: '#9A6234' }, 0, -5), [0, -5, paint], [0, -4, paint]];

// The brush in its front paw, turned `angle` (from pointing up, toward the way it faces).
function brushOf(me) {
  const b = { kind: 'brush', owner: me, paint: '#FFFFFF', angle: 0.6 };
  b.drawFront = now => {
    if (me.alpha <= 0) return;
    const p = pawsOf(me), f = me.view === 'side' ? me.face : 1;
    drawTurned(brushPx(b.paint), p.x, p.y, me.s, f * b.angle, null, now);
  };
  props.add(b);
  return b;
}

export async function paintEgg(g, { hatches = chance(HATCHES) } = {}) {
  const me = g.me, s = me.s, base = me.anchor && baseOf(me.anchor), q = base?.geom();
  if (!q) return;
  standHere(me);
  const gap = Math.max(GAP, me.shapes.normal.bw / 2 + 5);
  const room = x => x > q.x1 + 8 * s && x < q.x2 - 8 * s;
  const dir = room(me.x + gap * s) && (!room(me.x - gap * s) || chance(0.5)) ? 1 : room(me.x - gap * s) ? -1 : 0;
  if (!dir) return;
  const look = eggLook({ golden: 1 / 12 }), colors = shellColors(look);
  let brush = null, egg = null;
  try {
    // A plain egg beside it, and a brush in its paw.
    hopPose(me, 0, 'normal');
    egg = lyingEgg(base, me.x + dir * gap * s, look, s, { by: me, painted: 0, hatches: 0.2, life: rand(90000, 150000) });
    egg.owner = me;                                          // (until it's done: interrupted, it goes)
    fx.star(egg.x, egg.y - 7 * s, 420);
    await wait(450, g);
    brush = brushOf(me);
    fx.star(pawsOf(me).x, pawsOf(me).y - 5 * s, 360);
    me.pose.eyes = dir > 0 ? 'right' : 'left';
    await wait(400, g);
    // Stroke by stroke, from the bottom up.
    hopPose(me, dir, 'side');
    await wait(200, g);
    for (let k = 0; k < STROKES; k++) {
      brush.paint = colors[Math.min(colors.length - 1, Math.floor(k * colors.length / STROKES))];
      const from = egg.painted, to = (k + 1) / STROKES;
      await animate(300, g, t => {
        egg.painted = lerp(from, to, t);
        brush.angle = lerp(1.65, 0.95, egg.painted) + 0.14 * Math.sin(t * 2 * Math.PI);   // a stroke, working up the egg
      });
      if (k % 3 === 1) fx.emit({ kind: 'square', x: egg.x + rand(-2, 2) * s, y: egg.y - rand(2, 5) * s, vx: rand(-6, 6) * s, vy: -rand(4, 9) * s,
        g: 60 * s, life: 420, size: 0.5, color: brush.paint, fade: 1 });
      await wait(k % 3 === 2 ? 260 : 90, g);
    }
    egg.painted = 1;
    // Done: it sits back and admires it.
    brush.angle = 0.3;
    await wait(250, g);
    props.delete(brush); brush = null;
    hopPose(me, 0, 'normal');
    fx.star(egg.x + s, egg.y - 7 * s, 480);
    if (look.pattern === 'golden') goldSparkle(egg.x, egg.y - 4 * s, s);
    await wait(500, g);
    me.pose.eyes = 'closed';
    fx.heart(me.x, (me.bbox ? me.bbox.t : me.y - 14 * s) - s, s);
    await wait(700, g);
    me.pose.eyes = dir > 0 ? 'right' : 'left';
    egg.owner = egg;                                         // it's left lying there
    if (!hatches) { await wait(300, g); return; }
    // ...and it starts to rock. Back it jumps, and out comes a chick.
    hatch(egg);
    await wait(500, g);
    me.pose.eyes = 'wide';
    pulse(me, 'stretch');
    await shove(g, restingX(me, base, me.x - dir * 4 * s), 220, easeOut, t => { me.jump = 4 * 3 * s * t * (1 - t); });
    me.jump = 0;
    await wait(1000, g);
    pulse(me, 'stretch');
    await wait(900, g);
    me.pose.eyes = 'closed';
    for (let k = 0; k < 2; k++) { fx.heart(me.x + rand(-3, 3) * s, (me.bbox ? me.bbox.t : me.y - 14 * s) - s, s); await wait(260, g); }
    me.pose.eyes = egg.away > 0 ? 'right' : 'left';                 // watches it go
    await wait(clamp(HATCH - 3300, 600, 1600), g);
  } finally {
    if (brush) props.delete(brush);
    if (egg?.owner === me) props.delete(egg);
    me.jump = 0;
    me.pose.eyes = 'center';
  }
  setShape(me, 'normal', 'front');
}

// The brush works up the shell in slow strokes, then it lifts the egg for a closer look.
async function littleEgg(g) {
  const me = g.me, p = me.pose, dir = roomierSide(me);
  standHere(me);
  if (tight(me, 10)) return lookAround(g);
  const { target } = me, { eyes } = p;
  setShape(me, 'side', 'side', dir);
  const look = { pattern: 'stripes', A: '#CA5189', B: '#397DB9' };
  const blank = eggPx({ pattern: 'halves', A: '#E4AA6B', B: '#B47548' });
  const paint = eggPx(look);
  const egg = { kind: 'egg', owner: me, alpha: 0, painted: 0, lift: 0, drawFront(now) {
    const s = me.s, x = 9 - Math.round(2 * egg.lift), up = Math.round(4 * egg.lift);
    const px = paint.map(([c, r, color], i) => [c, r, blendHex(blank[i][2], color, clamp(egg.painted * 6 + r + 1, 0, 1))]);
    blit(px, me.x + (dir * x - (dir < 0 ? 1 : 0)) * s, me.y - up * s, s, now, null);
  } };
  props.add(egg);
  let brush;
  try {
    p.eyes = 'down';
    await animate(1000, g, t => { egg.alpha = t; });
    brush = brushOf(me);
    brush.angle = 1.8; brush.paint = look.A; brush.alpha = 0;
    await animate(800, g, t => { brush.alpha = t; });
    for (let i = 0; i < 3; i++) {
      await animate(1800, g, t => {
        egg.painted = (i + t) / 3;
        brush.paint = blendHex(look.A, look.B, Math.sin(Math.PI * t) ** 2);
        brush.angle = lerp(1.8, 0.85, egg.painted) - 0.26 * Math.sin(2 * Math.PI * t);
      });
    }
    await animate(800, g, t => { brush.alpha = 1 - t; });
    p.eyes = dir > 0 ? 'right' : 'left';
    await animate(1300, g, t => { egg.lift = t; });
    await wait(2100, g);
    p.eyes = 'down';
    await animate(1400, g, t => { egg.lift = 1 - t; egg.alpha = 1 - t; });
    props.delete(brush);
    props.delete(egg);
    me.target = target;
    await wait(450, g);
  } finally {
    if (brush) props.delete(brush);
    props.delete(egg);
    me.target = target;
    p.eyes = eyes;
  }
}

export default {
  label: 'Paints egg',
  size: 'small',
  idle: g => may(g, 'medium') ? paintEgg(g) : littleEgg(g),
};
