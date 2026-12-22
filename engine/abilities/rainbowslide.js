// Sliding down a rainbow, the leprechaun's way to get anywhere far. He looks over to where he's
// going and taps his shillelagh on the ground, and there a pot of gold pops up, glinting. A rainbow
// springs up from his feet and he rides up on its end as it arches over, sitting on it with his
// arms up; at the top it reaches on down to the pot, and down he whooshes, faster and faster,
// sparkles streaming off him, and lands in the pot with a splash of coins. He pops up out of it
// onto the spot, the pot goes in a twinkle, and the rainbow fades away from its start.
//
// rainbowProp() is the rainbow itself, from one point to another over an arch, for other moves.

import { env, wait, animate, lerp, clamp, rand, pick, hash, easeOut, easeInOut } from '../core.js';
import { spotPoint, spotScale, setShape, pulse } from '../companion.js';
import { baseOf } from '../travel.js';
import { props } from '../stage.js';
import * as fx from '../particles.js';
import { turnTo } from './jump.js';
import { potProp, popIn, popOut, splash, glitter, HEAP, RIM, POT_W } from './potofgold.js';
import { ownLookOf } from './anybody.js';

// Its seven bands, from the outside (the top, where it's ridden) in.
const BANDS = ['#F0524A', '#F8973A', '#FFD84A', '#5CCB6A', '#4AA8F0', '#6A6AE0', '#B06AE0'];
const SPARKLE = ['#FFFFFF', '#FFF6C8', '#FFE98A'];

// The arch from a to b (screen points) over its top at height `top` (screen y): a quarter of an
// ellipse up from a, standing straight up there, to the top, and another down to b, straight down
// at its end. Both quarters are as wide for their height, so it's one even arch. As points spaced
// along it, each with how far along it is (len).
function archPath(a, b, top) {
  const h1 = Math.max(1, a.y - top), h2 = Math.max(1, b.y - top);
  const tx = a.x + (b.x - a.x) * h1 / (h1 + h2), r1 = tx - a.x, r2 = b.x - tx, N = 90, pts = [];
  for (let i = 0; i <= N; i++) { const k = (i / N) * Math.PI / 2; pts.push({ x: a.x + r1 * (1 - Math.cos(k)), y: a.y - h1 * Math.sin(k) }); }
  for (let i = 1; i <= N; i++) { const k = (i / N) * Math.PI / 2; pts.push({ x: tx + r2 * Math.sin(k), y: top + h2 * (1 - Math.cos(k)) }); }
  let len = 0;
  pts.forEach((p, i) => { if (i) len += Math.hypot(p.x - pts[i - 1].x, p.y - pts[i - 1].y); p.len = len; });
  return { pts, length: len, peak: pts[N].len };
}

// The rainbow from a to b, arching up to `top`, in pixels of size s: its outer edge is the arch (what
// gets ridden), its bands inside it (`bands`: its colors from the outside in, the seven of the
// rainbow unless given). Drawn from its start as far as `shown` of its length, and no longer from
// its start up to `gone` (0..1: it fades away from its start). at(u) is the point u along its outer
// edge (screen pixels from its start) and the way it slopes there.
export function rainbowProp(owner, a, b, top, s, bands = BANDS) {
  const path = archPath(a, b, top), { pts, length } = path, dir = Math.sign(b.x - a.x) || 1;
  const ox = Math.round(a.x), oy = Math.round(a.y);
  const at = u => {
    const k = clamp(u, 0, length);
    let i = 1;
    while (i < pts.length - 1 && pts[i].len < k) i++;
    const p0 = pts[i - 1], p1 = pts[i], f = (k - p0.len) / Math.max(1e-6, p1.len - p0.len);
    return { x: lerp(p0.x, p1.x, f), y: lerp(p0.y, p1.y, f), angle: Math.atan2(p1.y - p0.y, p1.x - p0.x) };
  };
  // Its cells on the pixel grid (lined up with its start), each with its band and how far along it
  // is: stepping along its edge and in across its bands, closer than a pixel apart.
  const cells = new Map();
  for (let u = 0; u <= length; u += 0.4 * s) {
    const p = at(u), nx = -dir * Math.sin(p.angle), ny = dir * Math.cos(p.angle);   // toward the inside
    for (let d = 0.2 * s; d < bands.length * s; d += 0.45 * s) {
      const c = Math.floor((p.x + nx * d - ox) / s), r = Math.floor((p.y + ny * d - oy) / s - 1e-6), key = c * 4096 + r;
      const old = cells.get(key);
      if (!old || d < old.d) cells.set(key, { c, r, d, band: Math.floor(d / s), u: u / length });
    }
  }
  const list = [...cells.values()];
  const bow = { kind: 'rainbow', owner, s, length, peak: path.peak, at, shown: 0, gone: 0, alpha: 1 };
  bow.draw = now => {
    const ctx = env.ctx, tw = Math.floor(now / 110);
    for (const [k, cell] of list.entries()) {
      if (cell.u > bow.shown || cell.u < bow.gone) continue;
      ctx.fillStyle = hash(k, tw, 5) < 0.01 ? '#FFFFFF' : bands[cell.band];   // (a twinkle here and there)
      ctx.fillRect(ox + cell.c * s, oy + cell.r * s, s, s);
    }
  };
  props.add(bow);
  return bow;
}

// Sparkles off a point (its leading end, or him whooshing down it).
const sparkle = (x, y, s) => fx.emit({ kind: 'square', x: x + rand(-2, 2) * s, y: y + rand(-2, 2) * s, vx: rand(-4, 4) * s, vy: rand(-5, 2) * s,
  life: rand(280, 460), size: rand(0.4, 0.7), color: pick([...SPARKLE, pick(BANDS)]), shrink: true, fade: 0.95 });

// Leaning with the slope it's on, not all the way (also the Unicorn galloping along one:
// rainbowgallop.js).
export const lean = (angle, dir) => clamp(0.45 * dir * Math.atan2(Math.sin(angle), Math.abs(Math.cos(angle))), -0.5, 0.5);

const SUNK = 0.14;               // how deep he stands in the pot (of his height): his face shows over the coins
const HIDDEN = 0.45;             // the most of anyone the pot's front may hide: a short one stands higher up in the gold

async function slide(spot, g) {
  const me = g.me, p = me.pose, s = me.s, end = spotPoint(me, spot);
  const u = Math.max(s, Math.ceil(s * me.shapes.normal.bw / POT_W));   // the pot's pixels: a wide one's pot is as wide as it is
  const base = baseOf(spot), q = base.geom();
  if (!end || !q) return;
  // The pot goes just past the spot, on its surface, and not right over or under him (the rainbow
  // needs some room to arch).
  let side = Math.sign(end.x - me.x) || (end.x > env.W / 2 ? -1 : 1);
  const potAt = d => clamp(end.x + d * 10 * u, q.x1 + 8 * u, Math.max(q.x1 + 8 * u, q.x2 - 8 * u));
  let px = potAt(side);
  if (Math.abs(px - me.x) < 14 * u && Math.abs(potAt(-side) - me.x) > Math.abs(px - me.x)) px = potAt(-side);
  const dir = Math.sign(px - me.x) || side;
  const a = { x: me.x, y: me.y }, low = Math.min(a.y, q.y - HEAP * u);
  // How high it arches: higher the further it goes, but not off the top of the screen (if it can help it).
  let top = low - clamp(0.3 * Math.abs(px - a.x) + 8 * s, 14 * s, 64 * s);
  if (top < 28 * s) top = Math.min(low - 6 * s, 28 * s);
  let pot = null, bow = null;
  try {
    // He looks over there and taps his shillelagh on the ground: a pot of gold pops up.
    turnTo(me, 0);
    p.eyes = dir > 0 ? 'right' : 'left';
    await wait(250, g);
    p.armR = 0.35;
    await wait(160, g);
    p.armR = 'side';
    fx.burst(me.x + 4 * s, me.y, s, SPARKLE, 6, 6, 0, 300);
    pot = potProp(me, { ledge: base, x: px, s: u });
    popIn(pot);
    await wait(420, g);
    // A rainbow springs up from his feet, and he rides up on its end.
    bow = rainbowProp(me, a, { x: pot.x, y: pot.y - HEAP * u }, top, s);
    turnTo(me, dir);
    Object.assign(p, { sit: true, armL: 'up', armR: 'up', variant: ownLookOf(me, 'cheer'), eyes: dir > 0 ? 'right' : 'left' });
    me.rotAround = 'feet';
    pulse(me, 'sideSquash');
    const up = clamp(bow.peak / s * 9, 700, 1800);
    await animate(up, g, t => {
      const u = bow.peak * easeInOut(t), at = bow.at(u);
      bow.shown = Math.min(1, (u + 3 * s) / bow.length);
      me.x = at.x; me.y = at.y;
      me.rot = lean(at.angle, dir);
      if (Math.random() < 0.5) { const tip = bow.at(u + 3 * s); sparkle(tip.x, tip.y + 3 * s, s); }
    });
    // At the top it reaches on down to the pot; he looks down at it.
    p.eyes = 'down';
    const shown0 = bow.shown;
    await animate(380, g, t => {
      bow.shown = lerp(shown0, 1, easeOut(t));
      if (Math.random() < 0.6) { const tip = bow.at(bow.shown * bow.length); sparkle(tip.x, tip.y + 3 * s, s); }
    });
    glitter(pot, 4);
    await wait(160, g);
    // Down he whooshes, faster and faster.
    p.eyes = dir > 0 ? 'right' : 'left';
    const down = clamp((bow.length - bow.peak) / s * 8, 600, 1500);
    await animate(down, g, t => {
      const u = lerp(bow.peak, bow.length, t * t), at = bow.at(u);
      me.x = at.x; me.y = at.y;
      me.rot = lean(at.angle, dir);
      if (Math.random() < 0.3 + 0.6 * t) sparkle(me.x - dir * 2 * s, me.y - 2 * s, s);
    });
    // Splash, into the gold.
    const x0 = me.x, y0 = me.y, tall = me.shapes.normal.bh + me.shapes.normal.leg, raised = Math.max(0, (RIM + 1) * u - HIDDEN * tall * s);
    Object.assign(p, { sit: false, armL: 'side', armR: 'side' });
    turnTo(me, 0);
    await animate(160, g, t => { me.x = lerp(x0, pot.x, t); me.y = lerp(y0, pot.y - raised, t); me.rot *= 1 - t; me.sink = SUNK * t; });
    me.rot = 0;
    splash(pot, 12);
    pulse(me, 'squash');
    p.eyes = 'closed';
    await wait(420, g);
    // He pops up out of it onto the spot; the pot goes, and the rainbow fades from its start.
    Object.assign(p, { eyes: 'center', armL: 'up', armR: 'up' });
    const goal = () => spotPoint(me, spot) || end, x1 = me.x, y1 = me.y, s1 = me.s, to = spotScale(me, spot);
    let gone = false;
    await animate(460, g, t => {
      const e = goal();
      me.x = lerp(x1, e.x, t); me.y = lerp(y1, e.y, t);
      me.jump = 4 * 9 * s * t * (1 - t);
      me.sink = SUNK * Math.max(0, 1 - t * 3);
      me.s = Math.round(lerp(s1, to, t));
      bow.gone = 0.5 * t;
      if (!gone && t > 0.5) { gone = true; popOut(pot); }
    });
    Object.assign(me, { jump: 0, sink: 0 });
    Object.assign(p, { armL: 'side', armR: 'side', variant: null });
    pulse(me, 'squash');
    await animate(420, g, t => {
      bow.gone = 0.5 + 0.5 * t;
      if (Math.random() < 0.7) { const at = bow.at(bow.gone * bow.length); sparkle(at.x, at.y + 3 * s, s); }
    });
  } finally {
    if (pot) props.delete(pot);
    if (bow) props.delete(bow);
    Object.assign(p, { sit: false, variant: null, armL: 'side', armR: 'side', eyes: 'center' });
    Object.assign(me, { rot: 0, jump: 0, sink: 0 });
    me.rotAround = 'feet';
  }
  setShape(me, 'normal', 'front');
}

export default {
  label: 'Slides down a rainbow',
  async travel(spot, g) {
    if (!spotPoint(g.me, spot)) return;
    await slide(spot, g);
  },
};
