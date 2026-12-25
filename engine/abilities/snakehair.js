// Snake hair (Medusa): where her snakes' heads and her own eyes are on screen, and her snakes
// hissing. Not an ability itself.
//
// Her design lists her snakes' heads ("snakes" in its body and side view: [col, row] of each head's
// eye), and draws them hissing in a "hiss" look of its own (front and side): every snake reared
// with its tongue out.

import { env, wait, rand, pick } from '../core.js';
import { pointOf } from '../companion.js';
import { props } from '../stage.js';
import * as fx from '../particles.js';

const BREATH = ['#FFFFFF', '#E8F4E0'];

// Her snakes' heads on screen, in the view she's in now.
export function snakeHeads(me) {
  const body = me.design.body, list = (me.view === 'side' && body.side ? body.side.snakes : body.snakes) || [];
  return list.map(cell => pointOf(me, cell));
}

// Her own eyes on screen: both from the front, the near one side-on (eyes `w` wide and `h` high).
export function eyesOf(me) {
  const body = me.design.body, side = me.view === 'side' && !!body.side;
  const at = side ? body.side.eyes || [] : body.eyes.at, w = (side ? body.side.eye?.w : null) ?? body.eyes.w ?? 2;
  return at.map(([c, r]) => pointOf(me, [c + (w - 1) / 2, r + ((body.eyes.h ?? 1) - 1) / 2]));
}

// A hiss off one of her snakes: a few short streaks of breath out from its head.
export function hissOff(me) {
  const heads = snakeHeads(me);
  if (!heads.length) return;
  const h = pick(heads), s = me.s, out = Math.sign(h.x - me.x) || (me.face || 1);
  for (let k = 0; k < 2; k++) fx.emit({ kind: 'square', x: h.x + out * s, y: h.y + rand(-1, 1) * s, vx: out * rand(8, 14) * s, vy: rand(-4, 2) * s, life: 260, size: 0.45, color: pick(BREATH), fade: 0.8 });
}

// One of her snakes striking out from her hair: a prop drawing it from its neck (from(): a point on
// screen, where its head was) to `reach` 0..1 of the way to a point (to()), arching up on the way,
// in her skin's colors (G, g, the snake; Y its eye; R its open mouth when `open`). The look she's
// in leaves that snake's head out of her drawing (her side view's "lunge").
export function lunge(me, from, to) {
  const prop = { kind: 'lunge', owner: me, alpha: 1, reach: 0, open: false };
  prop.drawFront = now => {
    const s = me.s, a = from(), b = to(), dir = Math.sign(b.x - a.x) || me.face || 1;
    const c = { x: b.x - dir * 2 * s, y: Math.min(a.y, b.y) - 6 * s };            // up and over, then down onto it
    const at = t => ({ x: (1 - t) * (1 - t) * a.x + 2 * (1 - t) * t * c.x + t * t * b.x, y: (1 - t) * (1 - t) * a.y + 2 * (1 - t) * t * c.y + t * t * b.y });
    const ctx = env.ctx, color = tag => me.look.color(tag, 0, 0, now);
    const cell = (x, y, tag) => { ctx.fillStyle = color(tag); ctx.fillRect(Math.round(x - s / 2), Math.round(y - s / 2), s, s); };
    const end = at(prop.reach), steps = Math.max(1, Math.round(Math.hypot(end.x - a.x, end.y - a.y) / (0.6 * s)));
    const body = (tag, dy) => { for (let k = 0; k <= steps; k++) { const q = at((prop.reach * k) / steps); cell(q.x - s / 2, q.y + dy, tag); cell(q.x + s / 2, q.y + dy, tag); } };
    body('@g', s);                                                                   // its body, two pixels thick, shaded underneath
    body('@G', 0);
    // Its head, a little bigger than its body, its eye at the front, its mouth open to bite.
    cell(end.x, end.y - s, '@G'); cell(end.x + dir * s, end.y - s, '@Y'); cell(end.x + dir * s, end.y, '@G');
    if (prop.open) { cell(end.x + 2 * dir * s, end.y - s, '@G'); cell(end.x + 2 * dir * s, end.y + s, '@R'); cell(end.x + dir * s, end.y + s, '@g'); }
    else cell(end.x + 2 * dir * s, end.y, '@G');
  };
  props.add(prop);
  return prop;
}

// All her snakes rear and hiss for ms (her "hiss" look), then go back to looking about.
export async function hiss(g, ms) {
  const me = g.me, p = me.pose, keep = p.variant;
  p.variant = 'hiss';
  try {
    for (let t = 0; t < ms; t += 90) { hissOff(me); await wait(90, g); }
  } finally { if (p.variant === 'hiss') p.variant = keep; }
}
