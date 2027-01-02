// A tentacle reaching out of a companion, as long as it needs to be: to grab an edge and pull
// itself up or swing over, to boop a bug, to toss something, to hug a friend. Not an ability
// itself: the drawing and the little moves its abilities share (the octopus, tentacleswing.js and
// the rest). It came from the Octocat's stretchy arm.
//
//   const t = tentacleProp(me, { from: () => rootOf(me, dir), to: () => point, bend: -0.3 });
//   await animate(200, g, k => { t.reach = k; });   // out it shoots (reach: how far out, 0..1)
//   ...
//   props.delete(t);
//
// It bends in a soft curve that sways a little, unless it's to be still (bend: how far its middle bulges
// out, as a share of its length; the sign says to which side), two of its pixels thick with suckers along
// one side and thin at the tip, which curls up when it holds nothing (curl, 0..1). It's drawn in its
// skin's colors (its main color, and the suckers' palette letter S), so a skin or a camouflage colors it
// too; behind everyone, or in front (front: true) when it wraps around something.

import { wait, animate, lerp, clamp } from '../core.js';
import { pointOf, setShape, pulse } from '../companion.js';
import { props } from '../stage.js';
import { blit } from '../pixels.js';

// Where a tentacle comes out of its body on side `dir` (1: its right, or forward when it's side-on;
// -1: its left), on screen: where its design's arms join it ("row" and "at" in its arms, "armCol"
// side-on), turned with its body (rot) the way the drawing is (companion.js).
export function rootOf(me, dir = 1) {
  const body = me.design.body, arms = body.arms, w = arms?.width || 2, side = me.view === 'side' && body.side;
  const W = body.art[0].length, row = ((side ? body.side.armRow : undefined) ?? arms?.row ?? body.art.length / 2) + w / 2 - 0.5;
  const col = side ? (body.side.armCol ?? body.side.art[0].length / 2) + w / 2 - 0.5
    : dir > 0 ? W - (arms?.at || 0) + w / 2 - 0.5 : (arms?.at || 0) - w / 2 - 0.5;
  return turned(me, pointOf(me, [col, row]));
}

// A point on its drawing as it shows when its whole drawing is turned (rot, around its feet, top or
// middle, as companion.js turns it).
export function turned(me, p) {
  if (Math.abs(me.rot) < 0.001 || !me.rig) return p;
  const s = me.s, Y = Math.round(me.y - me.jump + me.bob), rig = me.rig;
  const py = me.rotAround === 'top' ? Y + rig.top * s : me.rotAround === 'center' ? Y + ((rig.top + rig.bottom + 1) * s) / 2 : Y;
  const cos = Math.cos(me.rot), sin = Math.sin(me.rot), X = Math.round(me.x);
  return { x: X + (p.x - X) * cos - (p.y - py) * sin, y: py + (p.x - X) * sin + (p.y - py) * cos };
}

// The top of its head, in the middle, on screen: where it hangs from when it swings on a tentacle.
export function crownOf(me) {
  const body = me.design.body, art = me.view === 'side' && body.side ? body.side.art : body.art;
  return turned(me, pointOf(me, [art[0].length / 2 - 0.5, 0]));
}

// The tentacle, from from() to to() (screen points, read every frame). front: drawn in front of
// everyone (wrapped around a friend), else behind.
export function tentacleProp(me, { from, to, bend = 0.3, curl = 0, front = false, still = false, tipStyle = null }) {
  const t = { kind: 'tentacle', owner: me, from, to, bend, curl, still, tipStyle, reach: 0 };
  t[front ? 'drawFront' : 'draw'] = now => drawTentacle(me, t, now);
  props.add(t);
  return t;
}

const SUCKER_EVERY = 3;                   // a sucker every this many of its pixels along it
const TIP = 2;                            // the last pixels, one thick
const CURL = 4;                           // pixels in a curled tip, turning round a little more each

// It's drawn as a band two of its pixels wide that follows the curve: sampled three times a pixel,
// each sample marks the pixel it's on and the one beside it on the side it bulges to (a sucker there
// now and then). A curled tip keeps turning past the end, toward the suckers' side.
function drawTentacle(me, t, now) {
  const s = me.s, m = t.from(), e = t.to();
  if (!m || !e || t.reach <= 0) return;
  const dx = e.x - m.x, dy = e.y - m.y, len = Math.hypot(dx, dy) / s;
  if (len < 1) return;
  const flesh = '@main', sucker = me.design.body.palette?.S ? '@S' : '@+main';
  // A soft curve through a point off to one side of its middle, swaying a little.
  const bend = t.bend + (t.still ? 0 : Math.sin(now / 190) * 0.05), side = Math.sign(bend) || 1;
  const cx = dx / 2 - dy * bend, cy = dy / 2 + dx * bend;           // (from m, in screen pixels)
  const at = u => { const v = 1 - u; return [(2 * u * v * cx + u * u * dx) / s, (2 * u * v * cy + u * u * dy) / s]; };
  const n = Math.ceil(len * 3), end = Math.min(1, t.reach), middle = new Map(), beside = new Map();
  let walked = 0, [px0, py0] = at(0), x = px0, y = py0, ux = dx, uy = dy;
  for (let i = 0; i <= n * end; i++) {
    const u = i / n, [x2, y2] = at(Math.min(1, u + 1 / n));
    [x, y] = at(u);
    walked += Math.hypot(x - px0, y - py0); px0 = x; py0 = y;
    middle.set(`${Math.round(x)},${Math.round(y)}`, flesh);
    const tl = Math.hypot(x2 - x, y2 - y) || 1;
    if (x2 !== x || y2 !== y) { ux = (x2 - x) / tl; uy = (y2 - y) / tl; }
    if ((end - u) * len <= TIP) continue;
    const c = Math.round(x - uy * side), r = Math.round(y + ux * side);
    if (Math.floor(walked) % SUCKER_EVERY === 1) beside.set(`${c},${r}`, sucker);
    else if (!beside.has(`${c},${r}`)) beside.set(`${c},${r}`, flesh);
  }
  // The curled tip: on from the end, turning toward the suckers a little more with every pixel.
  if (t.curl > 0 && end >= 1) {
    let a = Math.atan2(uy, ux);
    for (let k = 1; k <= CURL; k++) {
      a += side * t.curl * 0.75;
      x += Math.cos(a); y += Math.sin(a);
      middle.set(`${Math.round(x)},${Math.round(y)}`, k === CURL ? sucker : flesh);
    }
  }
  const tipKey = `${Math.round(x)},${Math.round(y)}`, px = [];
  for (const part of [beside, middle]) for (const [k, tag] of part) {
    const [c, r] = k.split(',').map(Number);
    px.push(t.tipStyle && part === middle && k === tipKey ? [c, r, ...t.tipStyle(tag)] : [c, r, tag]);
  }
  blit(px, m.x - s / 2, m.y - s / 2, s, now, me.look);
}

// Out it shoots to to() (and sticks there, with a little squash of its body), in ms.
export async function reachOut(g, t, ms) {
  t.curl = 0;
  await animate(ms, g, k => { t.reach = 1 - (1 - k) * (1 - k); });
}

// Back it snaps (and is gone), in ms.
export async function pullBack(g, t, ms = 160) {
  await animate(ms, g, k => { t.reach = 1 - k; });
  props.delete(t);
}

// ---------- hopping ----------
// A squishy hop to target() (read live), an octopus's way: it crouches with its tentacles spread,
// springs up with them trailing together under it ("tuck" in its design, if it has one), and
// lands softly, tentacles out again. The size steps gradually if the destination needs a
// different size (text, inside the search bar).
export async function springTo(target, g, toScale = g.me.s) {
  const me = g.me, p = me.pose, tuck = me.design.body.variants?.tuck ? 'tuck' : null;
  let end = target();
  if (!end) return false;
  pulse(me, 'squash');
  await wait(110, g);
  const x0 = me.x, y0 = me.y, s0 = me.s;
  end = target() || end;
  const dist = Math.hypot(end.x - x0, end.y - y0);
  const height = clamp(dist * 0.3, 3 * s0, 14 * s0) + Math.max(0, y0 - end.y) * 0.3;
  const dur = clamp(dist * 1.4, 330, 720);
  p.eyes = end.x < x0 - 2 ? 'left' : end.x > x0 + 2 ? 'right' : end.y < y0 ? 'up' : 'down';
  p.variant = tuck;
  setShape(me, 'stretch');
  try {
    await animate(dur, g, k => {
      end = target() || end;
      me.x = lerp(x0, end.x, k); me.y = lerp(y0, end.y, k);
      me.jump = 4 * height * k * (1 - k);
      if (k > 0.45) setShape(me, 'normal');
      if (k > 0.7) p.variant = null;                 // its tentacles reach down to land
      me.s = Math.round(lerp(s0, toScale, clamp((k - 0.35) / 0.3, 0, 1)));
    });
  } finally {
    me.jump = 0;
    if (p.variant === tuck) p.variant = null;
  }
  pulse(me, 'squash');
  await wait(90, g);
  p.eyes = 'center';
  return true;
}
