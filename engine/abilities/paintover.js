// Painting a friend, a painter's way: now and then it goes over to another companion that's standing
// around, takes the brush off its palette, dips it, and paints the friend in a new skin (often
// rainbow, sparkle or gold) with big brush strokes from the top down, the wet paint running in
// drips. It steps back to admire its work. The paint stays on for a while and then fades away
// pixel by pixel, back to the friend's own skin. With nobody around, it gives itself a new coat.
//
// The coat (coat()) is only how the friend is drawn: its own skin and its saved settings stay
// exactly as they are (the coat keeps its skin's key and label), and choosing another skin in the
// meantime simply washes the paint off (look-over.js: it's a layer over the skin). The held brush (brushProp()) is shared with Painty's other
// moves; while it's in its hand, its drawing's own brush is hidden (its "nobrush" look).

import { modeOf } from '../modes.js';
import { bystander } from '../records.js';
import { clockNow, later } from '../clock.js';
import { may, env, wait, animate, rand, clamp, hash, lerp, weighted, isCurrent, stoppable } from '../core.js';
import { recipient, standingBy } from './recipient.js';
import { sameSurface } from './company.js';
import { cast } from '../companion.js';
import { travelTo, baseOf } from '../travel.js';
import { props } from '../stage.js';
import { SKINS, lookFor, skinsFor } from '../skins.js';
import { layOver, liesOn, takeOff } from '../look-over.js';
import * as fx from '../particles.js';

// ---------- the coat ----------
const RAGGED = 0.25;              // how uneven the wet edge is, as a share of its height
const DRIP = 0.16;                // how much further down a drip runs
const FADE = 2600;                // ms the paint takes to fade away

// Paints `key` (a shared skin) over the companion's own look for holdMs, then fades it away.
// Returns the coat's state: set its `progress` (0..1) to paint it on from the top down.
// An optional paintLook supplies a move's own paint without modifying a cached shared look.
export function coat(me, key, holdMs, paintLook = null) {
  if (me.look.coat) takeOff(me, me.look.coat);          // a fresh coat replaces an old one, it doesn't stack
  const top = Math.min(-2, me.rig ? me.rig.top : -(me.shape.bh + me.shape.leg)), height = -top;
  // (own and paint: the look it's painted over, and the one it's painted in, as they are now.)
  const state = { own: null, paint: null, progress: 0, fadeFrom: clockNow() + holdMs, until: clockNow() + holdMs + FADE,
    make: (own, design) => coated(state, own, paintLook || lookFor(design, key), top, height) };
  layOver(me, state);
  // Once it has faded off completely, it's its own look again.
  later(() => takeOff(me, state), holdMs + FADE + 100);
  return state;
}
// Only a finished coat stays for its timed fade. A fresh coat may already be in its place.
export async function spread(ms, g, me, state, draw) {
  try {
    await animate(ms, g, t => {
      if (state) state.progress = t;
      draw?.(t);
    });
  } finally {
    if (state && state.progress < 1) takeOff(me, state);
  }
}

// `own` with the coat on.
function coated(state, own, paint, top, height) {
  const look = Object.create(own);                      // its own skin's key, label, eyes and gear
  Object.assign(state, { own, paint });
  look.coat = state;
  // Painted where the wet edge has reached (each column a little different, some running ahead in
  // drips), unless it has faded off there already. Rows count from its top (0) to the ground (1);
  // its arms and legs, drawn from their joints, count as the bottom.
  const painted = (c, r, now) => {
    const f = r < 0 ? (r - top) / height : 1 + r / height;
    const edge = state.progress * (1 + RAGGED + DRIP) - RAGGED * hash(c + 50, 3, 7) - (hash(c + 50, 9, 4) < 0.3 ? 0 : DRIP);
    if (f > edge) return false;
    const fade = (now - state.fadeFrom) / FADE;
    return fade <= 0 || 0.75 * hash(c + 50, r + 50, 11) + 0.25 * clamp(f, 0, 1) > fade;
  };
  // (What only its own skin has, a hat it draws on, keeps its color where the paint has none for it.)
  look.color = (tag, c, r, now, ink) => (painted(c, r, now) && (paint.has?.(tag) ?? true) ? paint : own).color(tag, c, r, now, ink);
  // Its skin's sparkles and shines come with the paint, while most of it is on.
  Object.defineProperty(look, 'fx', { get: () => {
    const fade = (clockNow() - state.fadeFrom) / FADE;
    return state.progress > 0.6 && fade < 0.5 ? paint.fx : own.fx;
  } });
  return look;
}

// A shared skin to paint it in: not the one it wears, nor one its design leaves out. Rainbow, sparkle and gold most of all.
function pickSkin(me) {
  const own = (me.look.coat?.own || me.look).key;
  const keys = skinsFor(me.design).filter(k => SKINS[k] && !['original', own].includes(k));
  return weighted(keys, k => (['rainbow', 'sparkle', 'gold'].includes(k) ? 3 : 1));
}

// ---------- the brush ----------
// Its colors, as on Painty's own drawing.
export const BRUSH_INK = { handle: '#7A4A9E', handleDark: '#5E3580', metal: '#D8DCE2', metalDark: '#A9B0BA', hair: '#E3BE8A', hairDark: '#C99A5E' };
// Upright from the grip at (0, 0), 2 pixels wide: handle, ferrule, bristles and the paint on the tip.
const { handle, handleDark, metal, metalDark, hair, hairDark } = BRUSH_INK;
const BRUSH = [[1, handle, handleDark], [0, handle, handleDark], [-1, handle, handleDark], [-2, handle, handleDark],
  [-3, metal, metalDark], [-4, hair, hairDark], [-5, hair, hairDark]];

// Where its hand is on screen (arm 'L' or 'R'), from its last drawing.
export function handOf(me, arm) {
  const h = me.rig?.hand[arm] || [arm === 'R' ? 8 : -9, -4];
  return { x: me.x + (h[0] + 0.5) * me.s, y: me.y - me.jump + me.bob + (h[1] + 0.5) * me.s };
}

// The brush in its hand, drawn in front of everyone: `angle` turns it (radians, 0 points up,
// positive leans right), `tip` is the look its paint is (null: a clean brush).
export function brushProp(me, arm = 'R', colorAt) {
  const brush = { kind: 'brush', owner: me, arm, angle: arm === 'R' ? 0.5 : -0.5, tip: null };
  brush.drawFront = now => {
    const ctx = env.ctx, s = me.s, at = brush.at?.() ?? handOf(me, brush.arm);
    ctx.save();
    ctx.translate(Math.round(at.x), Math.round(at.y));
    ctx.rotate(brush.angle);
    for (const [y, light, dark] of BRUSH) for (const x of [0, 1]) { ctx.fillStyle = colorAt ? colorAt(x, y, now) : x ? dark : light; ctx.fillRect((x - 1) * s, y * s, s, s); }
    if (brush.tip) for (const x of [0, 1]) { ctx.fillStyle = brush.tip.color(x ? '@~main' : '@main', x, -6, now); ctx.fillRect((x - 1) * s, -6 * s, s, s); }
    ctx.restore();
  };
  return brush;
}

// Where the tip of its brush is on screen now.
export function tipOf(me, brush) {
  const at = handOf(me, brush.arm), len = 6 * me.s;
  return { x: at.x + Math.sin(brush.angle) * len, y: at.y - Math.cos(brush.angle) * len };
}

// Takes the brush off its palette into its hand (and puts it back with put()).
export async function takeBrush(g, arm = 'R') {
  const me = g.me, p = me.pose, brush = brushProp(me, arm);
  p.variant = 'nobrush';
  p['arm' + arm] = 'up';
  props.add(brush);
  fx.star(handOf(me, arm).x, handOf(me, arm).y - 3 * me.s, 380);
  await wait(250, g);
  brush.put = async () => {
    p['arm' + arm] = 'up';
    await wait(200, g);
    props.delete(brush);
    if (p.variant === 'nobrush') p.variant = null;
    p['arm' + arm] = 'side';
    await wait(150, g);
  };
  return brush;
}

// Dips the brush into its palette and comes up with paint of `look` on it.
export async function dip(g, brush, look) {
  const me = g.me, p = me.pose, key = 'arm' + brush.arm;
  p[key] = 'down'; brush.angle = 0;
  await wait(220, g);
  brush.tip = look;
  const t = tipOf(me, brush), now = clockNow();
  fx.burst(t.x, t.y, me.s, [look.color('@main', 0, 0, now), look.color('@+main', 1, 0, now)], 6, 5, 20, 300);
  p[key] = 'up';
  await wait(200, g);
}

// ---------- painting a friend ----------
const PAINTING = 2600;            // ms of brush strokes
const STROKE = 330;               // ms per stroke, up and down again
const AGAIN = [45000, 100000];    // how long it waits before it paints again

// Where it stands to paint `o`: beside it on the same surface, on the side with room, its brush
// hand toward it (`side`: which side of `o` that is). Null if there's no room on either side.
function besideOf(me, o) {
  const base = baseOf(o.anchor), geo = base.geom(), s = Math.min(env.S, geo.s ?? env.S);
  const gap = ((o.shape.bw + me.shape.bw) / 2 + 4) * s;
  for (const side of me.x < o.x ? [-1, 1] : [1, -1]) {
    const x = o.x + side * gap;
    if (x > geo.x1 + 8 * s && x < geo.x2 - 8 * s) return { spot: { ledge: base, dx: x - geo.x1, rest: 'stand' }, side };
  }
  return null;
}

// The nearest companion it can go and paint, and where it'll stand: one that's standing around
// (not moving, carried, asleep, home or dancing), isn't freshly painted, and has room beside it.
function friendToPaint(me) {
  const free = cast.filter(o => standingBy(me, o) && bystander(o, 'pose') && o.anchor.rest && o.anchor.rest !== 'lean' && !o.look.coat && baseOf(o.anchor).geom());
  free.sort((a, b) => Math.hypot(a.x - me.x, a.y - me.y) - Math.hypot(b.x - me.x, b.y - me.y));
  for (const o of free) { const at = besideOf(me, o); if (at) return { o, at, here: recipient(o) }; }
  return null;
}

// Brush strokes on `o` over PAINTING ms: the coat goes on from the top down, the brush sweeping
// back and forth toward it (`toward`: -1 left, 1 right), paint flicking off at the wet edge and
// drips running down.
async function strokes(g, brush, o, state, toward) {
  const me = g.me, p = me.pose, key = 'arm' + brush.arm;
  let nextDrip = 0;
  await spread(PAINTING, g, o, state, t => {
    const now = clockNow(), k = (t * PAINTING) / STROKE, b = o.bbox;
    p[key] = Math.floor(k) % 2 ? 'hold' : 'reach';
    brush.angle = toward * (o === me ? 0.35 + 0.3 * Math.sin(k * Math.PI) : 0.9 + 0.45 * Math.sin(k * Math.PI));
    if (!b) return;
    const s = o.s, y = lerp(b.t, b.b, Math.min(1, t * 1.1)), color = c => state.paint.color('@main', c, 0, now);
    // Paint flicking off the brush along the stroke, across the friend at the wet edge.
    if (Math.random() < 0.6) {
      const x = lerp(b.l, b.r, 0.5 + 0.5 * Math.sin(k * Math.PI));
      fx.emit({ kind: 'square', x, y: y + rand(-1, 1) * s, vx: rand(-8, 8) * s, vy: rand(-3, 3) * s, life: 260, size: rand(0.4, 0.7), color: color(Math.round(x / s)), shrink: true, fade: 0.9 });
    }
    // Now and then a drip runs down off the wet paint.
    if (now > nextDrip && t > 0.15) {
      nextDrip = now + rand(180, 360);
      const x = rand(b.l + s, b.r - s);
      fx.emit({ kind: 'square', x, y, vx: 0, vy: 2 * s, g: 40 * s, life: rand(500, 800), size: 0.55, color: color(Math.round(x / s)), fade: 0.9 });
    }
  });
}

// It looks this way and that: whoever it came for has gone.
async function shrug(g) {
  const p = g.me.pose;
  for (const e of ['left', 'right', 'center']) { p.eyes = e; await wait(380, g); }
}

export default {
  label: 'Paints friends',
  size: ['small', 'medium'],
  async idle(g) {
    const me = g.me, p = me.pose, now = clockNow();
    if (me.idle && now < (me.paintAgain || 0)) return;    // it painted not long ago (asked to, a Show me, it paints again)
    me.paintAgain = now + rand(...AGAIN);
    // Over to a friend, or, with nobody around, a new coat for itself.
    const candidate = friendToPaint(me);
    const friend = candidate && may(g, 'medium', [candidate.o]) && candidate;
    let o = me, toward = -1;
    const ready = () => !friend || (friend.here() && sameSurface(me, o) && standingBy(me, o) && bystander(o, 'pose') && o.anchor.rest !== 'lean'
      && Math.abs(o.x - me.x) <= ((o.shape.bw + me.shape.bw) / 2 + 8) * me.s && Math.abs(o.y - me.y) <= 4 * me.s);
    if (friend) {
      o = friend.o;
      await travelTo(friend.at.spot, g);
      toward = -friend.at.side;                              // it stands on that side of the friend
      if (!ready() || o.look.coat) { await shrug(g); return; }
    }
    const key = pickSkin(o);
    if (!key) return;
    p.eyes = o === me ? 'up' : toward > 0 ? 'right' : 'left';
    // Its friend gets the brush hand; on itself it paints with the right hand, over its head.
    const brush = await takeBrush(g, o !== me && toward < 0 ? 'L' : 'R');
    try {
      await dip(g, brush, lookFor(o.design, key));
      if (!ready() || (friend && o.look.coat)) { await brush.put(); await shrug(g); return; }
      // (A friend that walks on meanwhile gets the rest of its coat all the same: only one that is taken away keeps none of it.)
      const state = coat(o, key, rand(14000, 22000));
      if (friend && modeOf(o)) state.remove = () => takeOff(o, state);
      await strokes(stoppable(g, () => (friend && !friend.here()) || !liesOn(o, state)), brush, o, state, toward);
      // Done: brush up, a sparkle or two on the fresh paint, and a good look at it.
      brush.angle = 0;
      p['arm' + brush.arm] = 'up';
      const b = o.bbox;
      if (b) for (let k = 0; k < 3; k++) fx.star(rand(b.l, b.r), rand(b.t, b.b), 520);
      await wait(400, g);
      p.eyes = 'closed';
      await wait(500, g);
      p.eyes = o === me ? 'down' : toward > 0 ? 'right' : 'left';
      await wait(500, g);
      await brush.put();
    } finally {
      props.delete(brush);
      if (isCurrent(g) && p.variant === 'nobrush') p.variant = null;   // (a new action has its own look)
    }
    p.eyes = 'center';
  },
};
