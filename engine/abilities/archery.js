// Shooting her own bow (Artemis): her design's items "bow" (carried in her other hand, and slung on
// her back in profile), "bowUp" (raised, the string at rest), "bowDrawn" (drawn, an arrow on the
// string) and "arrow". She turns side-on and the bow comes off her back into her near hand (her
// side view's "nobow" look), she raises it at arm's length, aims, draws and looses: the arrow flies
// on its own (a prop) along a straight line or an arc, trailing her moonlight, and sticks in the
// ground where it lands, quivering, until it fades. Not an ability itself.

import { clockNow } from '../clock.js';
import { env, wait, animate, lerp, clamp, easeInOut } from '../core.js';
import { setShape, pointOf } from '../companion.js';
import { props } from '../stage.js';
import * as fx from '../particles.js';
import { itemPx, reachOf, gripAngle, fist, along, drawTurned, groundOf } from './weapons.js';
import { moonOf, trail, glint } from './moonlight.js';

export const UP = 'bowUp', DRAWN = 'bowDrawn';
const LOW = 0.35;                    // the arm held a little out, the bow ready
// On the drawn bow, in its pixels: from the hand to the arrow's tip, and back to its nock (the hand that draws is right behind it).
const drawn = me => { const cols = itemPx(me, DRAWN).map(([c]) => c); return { tip: Math.max(0, ...cols), nock: Math.max(0, -1 - Math.min(0, ...cols)) }; };

// Turns side-on the way `dir` says and takes up the bow: off her back into her near hand, held
// low, ready. (Its string at rest: "bowUp", the arrow not yet on it.)
export async function takeBow(g, dir) {
  const me = g.me, p = me.pose;
  setShape(me, 'side', 'side', dir);
  await wait(180, g);
  Object.assign(p, { variant: 'nobow', grip: UP, wrist: 0, armR: LOW });
  await wait(120, g);
}
// ...and puts it away: back on her back (or in her other hand, facing you).
export function putAway(me) { Object.assign(me.pose, { variant: null, grip: null, wrist: 0, armR: 'side' }); }

// Where her shoulder is (the near arm's joint), as drawn now.
function shoulder(me) {
  const body = me.design.body, side = body.side, w = body.arms.width || 2;
  return pointOf(me, [me.view === 'side' && side?.armCol !== undefined ? side.armCol + w / 2 : body.art[0].length - (body.arms.at || 0), body.arms.row]);
}
// How far her arm turns out (from hanging down) for the bow to point at `pt`: straight ahead is a
// quarter turn, up is more. (The bow stays square to her arm: wrist 0.)
export function aimAt(me, pt) {
  const sh = shoulder(me), dx = pt.x - sh.x, dy = pt.y - sh.y;
  return clamp(Math.atan2(me.face * dx, dy), 0.6, 2.45);   // (no steeper: with her big head a bow raised straight up would lie flat under her chin)
}
// Her arm swung from where it is to `out` over ms.
export const swing = (g, out, ms = 260, ease = easeInOut) => { const p = g.me.pose, a = typeof p.armR === 'number' ? p.armR : 0; return animate(ms, g, t => { p.armR = lerp(a, out, ease(t)); }); };

// The way an arrow on her bow points (from pointing up, clockwise, on screen), and where its tip is.
export const arrowAngle = me => gripAngle(me) + me.face * Math.PI / 2;
export const arrowTip = me => along(me, fist(me), arrowAngle(me), drawn(me).tip);
export const nockOf = me => along(me, fist(me), arrowAngle(me), -drawn(me).nock);

// The string drawn back (with an arrow on it), held a moment.
export async function drawBow(g, ms = 360) {
  const me = g.me;
  me.pose.grip = DRAWN;
  await wait(ms, g);
}
// Loose: the string snaps forward and the bow kicks a little; the arrow leaves it (returned as a
// flying arrow, its tip where it was on the string).
export async function loose(g) {
  const me = g.me, p = me.pose, a = arrowAngle(me), tip = arrowTip(me), nock = nockOf(me);
  p.grip = UP;
  const arrow = arrowProp(me, { ...tip, angle: a });
  fx.burst(nock.x, nock.y, me.s, ['#FFFFFF', moonOf(me)[1]], 4, 5, 0, 160);
  const out = p.armR;
  animate(140, g, t => { p.armR = out + 0.12 * Math.sin(Math.PI * t); }).catch(() => {});
  return arrow;
}

// ---------- arrows ----------
// An arrow as a prop: its tip at (x, y), pointing at `angle` (from up, clockwise), drawn in her
// colors in front of everyone.
export function arrowProp(me, { x, y, angle }) {
  const px = itemPx(me, 'arrow'), len = reachOf(px);
  const prop = { kind: 'arrow', owner: me, x, y, angle, alpha: 1, len, drawFront(now) {
    const nock = along(me, prop, prop.angle, -len);
    drawTurned(px, nock.x, nock.y, me.s, prop.angle, me.look, now);
  } };
  props.add(prop);
  return prop;
}

// Where something flying from `a` to `b` along an arc `lift` high is at t, and which way it heads
// (its angle, from up, clockwise).
export function arcAt(a, b, lift, t) {
  const cx = (a.x + b.x) / 2, cy = Math.min(a.y, b.y) - lift, u = 1 - t;
  const vx = 2 * u * (cx - a.x) + 2 * t * (b.x - cx), vy = 2 * u * (cy - a.y) + 2 * t * (b.y - cy);
  return { x: u * u * a.x + 2 * u * t * cx + t * t * b.x, y: u * u * a.y + 2 * u * t * cy + t * t * b.y, angle: Math.atan2(vx, -vy) };
}

// An arrow's flight from where it is to to() (read every frame; a point) along an arc `lift`
// high, at `speed` of her pixels a second, trailing her moonlight. fn(t) runs alongside.
export async function fly(g, arrow, to, { speed = 260, lift = 0, light = moonOf(g.me), thick = 1, fn = () => {} } = {}) {
  const me = g.me, a = { x: arrow.x, y: arrow.y }, dist = Math.hypot(to().x - a.x, to().y - a.y) + lift;
  await animate(clamp(dist / (speed * me.s), 0.08, 1.6) * 1000, g, t => {
    const q = arcAt(a, to(), lift, t);
    Object.assign(arrow, q);
    if (t > 0.05) trail(me, q.x, q.y, Math.sin(q.angle), -Math.cos(q.angle), light, thick);
    fn(t);
  });
}

// A thin line of light from `from` to the arrow's tail as it flies (`width` of her pixels), that
// stays a moment after it lands and fades (a perfect shot's wake). Goes by itself.
export function streak(me, from, arrow, color = moonOf(me)[1], { linger = 420, width = 0.5 } = {}) {
  const s = me.s, a = { ...from };
  let end = null, landed = null;
  const prop = { kind: 'streak', owner: me, alpha: 1, draw(now) {
    if (!landed && (arrow.landed || !props.has(arrow))) landed = now;
    if (!landed) end = along(me, arrow, arrow.angle, -arrow.len);
    const k = landed ? (now - landed) / linger : 0;
    if (k >= 1 || !end) { if (k >= 1) props.delete(prop); return; }
    const n = Math.max(1, Math.round(Math.hypot(end.x - a.x, end.y - a.y) / s)), ctx = env.ctx, alpha = ctx.globalAlpha, u = Math.max(1, Math.round(s * width));
    ctx.fillStyle = color;
    for (let i = 0; i <= n; i++) {
      ctx.globalAlpha = alpha * (0.15 + 0.6 * (i / n)) * (1 - k);
      ctx.fillRect(Math.round(lerp(a.x, end.x, i / n) - u / 2), Math.round(lerp(a.y, end.y, i / n) - u / 2), u, u);
    }
    ctx.globalAlpha = alpha;
  } };
  props.add(prop);
  return prop;
}

// Where an arrow aimed at a pest goes: its middle, a little above its feet.
export const markOf = mite => ({ x: mite.x, y: mite.y - 1.5 * mite.s });

// An arrow that has struck home at its tip: in the ground (a pest's surface, or under another
// companion in a duel) it sinks in a little and quivers, then fades with a glint; one that struck
// something in the air bursts into light. It goes by itself, after `life` ms.
export function lodge(me, arrow, mite, { life = 1300 } = {}) {
  const s = me.s, ground = groundOf(mite), light = moonOf(me);
  arrow.landed = true;
  if (ground - arrow.y > 3 * s) {                               // up in the air: it bursts into light
    fx.burst(arrow.x, arrow.y, s, light.slice(0, 3), 8, 8, 0, 300);
    props.delete(arrow);
    return;
  }
  // (A shallow shot stands in the ground at a slant, not lying flat.)
  const a = Math.sign(arrow.angle || 1) * Math.max(Math.abs(arrow.angle), 2.3), sink = 2, tip = along(me, { x: arrow.x, y: ground }, a, sink), t0 = clockNow();
  Object.assign(arrow, tip);
  fx.burst(tip.x, ground, s, ['#E9E2D8', '#CFC6B8'], 5, 6, 20, 280);
  const draw = arrow.drawFront;
  arrow.drawFront = now => {
    const k = (now - t0) / life;
    if (k >= 1) { props.delete(arrow); return; }
    arrow.angle = a + Math.sin(k * 60) * 0.1 * Math.max(0, 1 - k * 3);    // it quivers where it stuck
    arrow.alpha = k < 0.75 ? 1 : 1 - (k - 0.75) / 0.25;
    draw(now);
  };
  glint(me, tip.x - Math.sin(a) * 6 * s, tip.y + Math.cos(a) * 6 * s, { color: light[0], arm: 1, life: 400, delay: life * 0.7 });
}

// Back down to the ready, and away with the bow; she turns to face you.
export async function lower(g) {
  await swing(g, LOW, 220);
  putAway(g.me);
  setShape(g.me, 'normal', 'front');
  await wait(160, g);
}
