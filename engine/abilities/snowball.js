// A snowball: he bends down and scoops up snow, pats it round between his hands, winds up and throws
// it in an arc: splat, a burst of snow, the pest's down and a little heap of snow is left that melts
// away. In a duel it lands on the other from afar.
//
// snowballProp(), lob() and splat() are for anyone else who throws snowballs (a snowman), and so are
// the two halves of the throw, scoop() and hurl(), and a big snowball to roll (bigSnowball).

import { env, wait, animate, clamp, rand, pick } from '../core.js';
import { setShape, pulse, handPoint, baseOf } from '../companion.js';
import { hooks } from '../hooks.js';
import { killMite } from '../acts.js';
import { props } from '../stage.js';
import { blit } from '../pixels.js';
import * as fx from '../particles.js';
import { arc } from './pebble.js';
import { EMPTY } from './weapons.js';

export const SNOW = ['#FFFFFF', '#F2F7FF', '#DCE8F8', '#BFD3EE'];
// Snowballs from small to big (their middle at (0, 0)): white, a shade underneath.
const BALLS = [
  [[0, 0, SNOW[0]]],
  [[0, 0, SNOW[0]], [1, 0, SNOW[1]], [0, 1, SNOW[2]], [1, 1, SNOW[3]]].map(([c, r, k]) => [c - 1, r - 1, k]),
  [[0, -1, SNOW[0]], [-1, 0, SNOW[0]], [0, 0, SNOW[0]], [1, 0, SNOW[1]], [-1, 1, SNOW[2]], [0, 1, SNOW[2]], [1, 1, SNOW[3]], [1, -1, SNOW[1]], [-1, -1, SNOW[1]]],
];
// A heap of snow left on the ground, its bottom middle at (0, 0).
const HEAP = [[-1, -2, SNOW[0]], [0, -2, SNOW[0]], [-2, -1, SNOW[1]], [-1, -1, SNOW[0]], [0, -1, SNOW[0]], [1, -1, SNOW[2]]];

// A snowball as a prop in front of everyone, `size` 0..2: held (a function giving where) or at x, y.
export function snowballProp(owner, { size = 2, held = null, x = owner.x, y = owner.y } = {}) {
  const b = { kind: 'snowball', owner, size, held, x, y, alpha: 1 };
  b.drawFront = now => {
    const q = b.held ? b.held() : b, s = owner.s;
    blit(BALLS[clamp(Math.round(b.size), 0, 2)], q.x - s / 2, q.y - s / 2, s, now, null);
  };
  props.add(b);
  return b;
}

// It flies from a to b (points, or functions giving them) in an arc `height` of its thrower's pixels high.
export const lob = (g, ball, a, b, ms, height) => arc(g, ball, a, b, ms, height);

// Splat: a burst of snow at (x, y), and a little heap left on the ground at `ground` that melts away.
export function splat(x, y, s, { ground = null, power = 1 } = {}) {
  for (let k = 0; k < 14 * power; k++) {
    fx.emit({ kind: 'square', x, y, vx: rand(-16, 16) * s * power, vy: -rand(6, 20) * s * power, g: 70 * s, life: rand(380, 650), size: rand(0.45, 0.85), color: pick(SNOW), fade: 1 });
  }
  if (ground) fx.emit({ kind: 'sprite', art: HEAP, x: ground.x - s / 2, y: ground.y, life: 2600, scale: s, fade: 1 });
}

// A big snowball as a prop in front of everyone: r its radius (its owner's pixels), its bottom at
// (x, y), turned by `angle` as it rolls (the lumps on it go round). colors: [highlight, snow,
// shade, deep shade] (white snow by default). bits: things stuck in it that turn with it, each
// [angle, length (its pixels out of the snow), color] (a carrot nose, a twig, a hat brim).
export function bigSnowball(owner, { r = 4, x = owner.x, y = owner.y, colors = SNOW, bits = [] } = {}) {
  const b = { kind: 'bigSnowball', owner, r, x, y, angle: 0, alpha: 1, colors, bits };
  b.drawFront = () => drawBigBall(b, owner.s);
  props.add(b);
  return b;
}

const LUMPS = [[0.4, 0.55], [1.9, 0.7], [3.1, 0.35], [4.2, 0.75], [5.4, 0.5]];   // [angle, how far out] on the ball
function drawBigBall(b, s) {
  const ctx = env.ctx, R = b.r, n = Math.ceil(R), X = Math.round(b.x), Y = Math.round(b.y - R * s), [hi, main, shade, deep = shade] = b.colors;
  const lumps = LUMPS.map(([a, d]) => [Math.cos(a + b.angle) * d * R, Math.sin(a + b.angle) * d * R]);
  ctx.globalAlpha = b.alpha;
  for (let r = -n; r < n; r++) for (let c = -n; c < n; c++) {
    const x = c + 0.5, y = r + 0.5;
    if (x * x + y * y > R * R) continue;
    const lit = (-x - y) / (R * 1.41), dark = (x * 0.55 + y * 0.85) / R;
    const lump = R > 2.5 && lumps.some(([lx, ly]) => Math.abs(x - lx) < 0.6 && Math.abs(y - ly) < 0.6);
    ctx.fillStyle = dark > 0.78 ? deep : dark > 0.45 || lump ? shade : lit > 0.45 ? hi : main;
    ctx.fillRect(X + c * s, Y + r * s, s, s);
  }
  for (const [a, len, color] of b.bits) {
    const cos = Math.cos(a + b.angle), sin = Math.sin(a + b.angle);
    ctx.fillStyle = color;
    for (let k = 0; k < len; k++) ctx.fillRect(X + Math.floor(cos * (R + k)) * s, Y + Math.floor(sin * (R + k)) * s, s, s);
  }
  ctx.globalAlpha = 1;
}

// A unit of the snow that lies where it stands now, if any does.
export const takesOne = (me, ledge = me.anchor && baseOf(me.anchor)) => x => (ledge && hooks.weather?.take?.(ledge, x, 1)) || 0;

// The throw's first half: he bends down and scoops up snow, and pats it round between his hands. Where
// snow lies (the weather's: engine/weather/) it's a little less then. The snowball, held there (`units`: how much of
// that snow is in it; `takes(x)`: takes it there and says how much it got). `looks()`: where its eyes are meanwhile, if not on what it does. `there(x)`: whether there is any to be
// seen where its hands go, asked as it has bent down: if not it stands up again without a ball (null).
export async function scoop(g, takes = takesOne(g.me), { looks = () => 'down', there = () => true } = {}) {
  const me = g.me, p = me.pose, s = me.s;
  let ball = null;
  try {
    // He bends down and scoops up snow...
    setShape(me, 'normal', 'front');
    p.eyes = looks();
    Object.assign(p, { grip: EMPTY });                       // (whatever he carries, put away)
    me.target = { ...me.shapes.squash, view: 'front', face: me.face };
    Object.assign(p, { armL: 0.5, armR: 0.5 });
    await wait(260, g);
    if (!there(me.x)) { await findsNone(g); return null; }
    const units = takes(me.x);
    for (let k = 0; k < 6; k++) fx.emit({ kind: 'square', x: me.x + rand(-6, 6) * s, y: me.y - s, vx: rand(-4, 4) * s, vy: -rand(4, 9) * s, g: 50 * s,
      life: rand(300, 500), size: rand(0.4, 0.7), color: pick(SNOW), fade: 1 });
    setShape(me, 'normal', 'front');
    // ...and pats it round between his hands.
    const between = () => { const a = handPoint(me, 'L'), b = handPoint(me, 'R'); return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 - s }; };
    Object.assign(p, { armsFront: true, armL: -0.7, armR: -0.7, eyes: looks() });
    ball = Object.assign(snowballProp(me, { size: 0, held: between }), { units });
    for (let k = 0; k < 3; k++) {
      await animate(140, g, t => { p.armL = p.armR = -0.7 + 0.25 * Math.sin(Math.PI * t); });
      ball.size = k === 0 ? 1 : 2;
      fx.emit({ kind: 'square', x: between().x + rand(-1, 1) * s, y: between().y, vx: rand(-4, 4) * s, vy: -rand(2, 6) * s, g: 40 * s, life: 300, size: 0.4, color: SNOW[1], fade: 1 });
    }
    return ball;
  } catch (e) {
    if (ball) props.delete(ball);
    throw e;
  }
}

// None lies there any more: up again, its hands empty, and a look at the bare ground.
export async function findsNone(g) {
  const { me } = g, p = me.pose;
  setShape(me, 'normal', 'front');
  Object.assign(p, { armsFront: false, armL: 'side', armR: 'side', eyes: 'down' });
  await wait(620, g);
  p.eyes = 'closed'; await wait(130, g);
  p.eyes = 'down'; await wait(260, g);
}

// Its second half: he winds up on the side of dir (-1, 1) and throws the ball in an arc to aim()
// (read once he's wound up). Where it was aimed.
export async function hurl(g, ball, aim, dir) {
  const me = g.me, p = me.pose, s = me.s, arm = dir > 0 ? 'armR' : 'armL', hand = dir > 0 ? 'R' : 'L';
  Object.assign(p, { armsFront: false, armL: 'side', armR: 'side', [arm]: 'up', eyes: dir > 0 ? 'right' : 'left' });
  ball.held = () => handPoint(me, hand);
  await wait(260, g);
  p[arm] = 'hold';
  pulse(me, 'stretch');
  const to = aim(), from = handPoint(me, hand), far = Math.abs(to.x - from.x) / s;
  await lob(g, ball, from, to, clamp(far * 16, 300, 760), clamp(far * 0.25, 4, 16));
  return to;
}

export default {
  label: 'Throws a snowball',
  async attack(g, mite) {
    const me = g.me, p = me.pose, s = me.s, dir = Math.sign(mite.x - me.x) || 1, arm = dir > 0 ? 'armR' : 'armL';
    let ball = null;
    try {
      ball = await scoop(g);
      // He winds up, and throws.
      const aim = await hurl(g, ball, () => ({ x: mite.x, y: mite.y - 2 * s }), dir);
      // Splat!
      mite.hit = 1;
      splat(ball.x, ball.y, s, { ground: { x: aim.x, y: mite.y } });
      props.delete(ball); ball = null;
      killMite(mite);
      p[arm] = 'side';
      await wait(250, g);
    } finally {
      if (ball) props.delete(ball);
      Object.assign(p, { armsFront: false, armL: 'side', armR: 'side', eyes: 'center', grip: null });
    }
  },
};
