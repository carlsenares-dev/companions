// Rolling somewhere as a ball: a hamster running in its hamster ball, a hedgehog curled up into its
// ball of spines. Not an ability itself: the way of getting about those share. Along its own
// surface it rolls to the spot; anywhere else it bounces over in an arc (a springy leap up onto
// something, a drop down), lands with a bump and a smaller bounce short of the spot, and rolls the
// rest of the way, slowing down. The ball turns by the distance it covers, like a real one.
//
// The ball is { radius, frame } (ballOf): its radius in the companion's pixels, and what draws it,
// called every frame with the ball as it is: angle (how far it has turned, radians, clockwise when
// rolling right), dir (the way it's going) and air (how high off the ground it is, screen pixels).
// The companion's feet stay on the ground under the ball (me.y) and me.jump lifts it; frame() may
// lift it a little more (a curled-up hedgehog resting on its lowest spine). dizzy() is for after.

import { clockNow } from '../clock.js';
import { env, clamp, lerp, easeInOut, easeOut, tick, animate } from '../core.js';
import { spotPoint, spotScale } from '../companion.js';
import { baseOf } from '../travel.js';
import { props } from '../stage.js';
import { blit } from '../pixels.js';
import * as fx from '../particles.js';
import { arcHeight } from './bounce.js';

const SPEED = 34;                // rolling along, its pixels per second
const FLY = 70;                  // through the air
const SHORT = 16;                // it comes down this far short of the spot (its pixels) and rolls on
const DUST = ['#E9E2D8', '#D8CFC2'];

export const ballOf = (me, radius, frame) => ({ me, radius, frame, angle: 0, dir: me.face || 1, air: 0, x: me.x, y: me.y });

// The companion moved (me.x, me.y, me.jump): the ball turns by how far it went, and is drawn.
function turned(ball) {
  const me = ball.me, y = me.y - me.jump, d = Math.hypot(me.x - ball.x, y - ball.y);
  ball.angle += ball.dir * d / (ball.radius * me.s);
  ball.x = me.x; ball.y = y; ball.air = me.jump;
  ball.frame(ball);
}

// Turns the ball by hand where it is (spinning on the spot, rocking): `by` radians more.
export function spin(ball, by) {
  ball.angle += by;
  ball.me.jump = ball.air;
  ball.frame(ball);
}

// Rolls along `ledge` to x (a number, or a function read every frame) in ms (by default at its
// rolling speed), easing in and out (or as `ease` says). Standing on that surface (not travelling),
// its spot goes along. False if the surface went away.
export async function rollAlong(g, ball, ledge, toX, { ms = null, ease = easeInOut } = {}) {
  const me = g.me, goal = typeof toX === 'function' ? toX : () => toX, x0 = me.x;
  if (!ledge.geom()) return false;
  const here = me.anchor && baseOf(me.anchor) === ledge && !me.moving;
  ball.dir = Math.sign(goal() - x0) || ball.dir;
  ball.x = me.x; ball.y = me.y - ball.air;
  const dur = ms ?? clamp(Math.abs(goal() - x0) / (SPEED * me.s), 0.25, 3.5) * 1000;
  if (here) me.moving = true;
  try {
    for (const t0 = clockNow(); ;) {
      await tick(g);
      const t = Math.min(1, (clockNow() - t0) / dur), q = ledge.geom();
      if (!q) return false;
      me.x = lerp(x0, goal(), ease(t)); me.y = q.y; me.jump = 0;
      turned(ball);
      if (t >= 1) return true;
    }
  } finally {
    if (here) {
      me.moving = false;
      const q = ledge.geom();
      if (q && me.anchor) me.anchor = { ...me.anchor, dx: me.x - q.x1 };
    }
  }
}

// A bounce through the air to target() (read live), `over` (screen pixels) above the higher end,
// stepping to the size it'll be there.
async function arcTo(g, ball, target, { over, toScale = g.me.s, ms = null }) {
  const me = g.me, s0 = me.s, x0 = me.x, y0 = me.y;
  let end = target();
  const dist = Math.hypot(end.x - x0, end.y - y0), height = arcHeight(end.y - y0, over);
  ball.dir = Math.sign(end.x - x0) || ball.dir;
  await animate(ms ?? clamp(dist / (FLY * s0), 0.45, 1.8) * 1000, g, t => {
    end = target() || end;
    me.x = lerp(x0, end.x, t); me.y = lerp(y0, end.y, t);
    me.jump = 4 * height * t * (1 - t);
    me.s = Math.round(lerp(s0, toScale, clamp((t - 0.35) / 0.3, 0, 1)));
    turned(ball);
  });
  me.jump = 0;
}

// Rolls (and bounces) to the spot; `from` is the surface it starts on (travel's third argument).
export async function rollTo(spot, g, from, ball) {
  const me = g.me, s0 = me.s, target = baseOf(spot);
  let end = spotPoint(me, spot);
  if (!end) return;
  ball.dir = Math.sign(end.x - me.x) || ball.dir;
  ball.x = me.x; ball.y = me.y - ball.air;
  const there = () => (end = spotPoint(me, spot) || end);
  if (!from || from.id !== target.id || Math.abs(there().y - me.y) > 2) {
    // Over in an arc, down short of the spot on its surface: up onto something, high enough to
    // clear its edge; down, only a little up first.
    const short = k => () => {
      const q = target.geom(), e = there();
      return q ? { x: clamp(e.x - ball.dir * k * s0, q.x1 + 4 * s0, q.x2 - 4 * s0), y: q.y } : e;
    };
    const dist = Math.hypot(there().x - me.x, there().y - me.y), down = there().y > me.y + 10 * s0;
    await arcTo(g, ball, short(SHORT), { over: down ? 4 * s0 : clamp(dist * 0.18, 8 * s0, 24 * s0), toScale: spotScale(me, spot) });
    // A bump, and a smaller bounce on.
    fx.burst(me.x, me.y, me.s, DUST, 7, 6, 0, 340);
    await arcTo(g, ball, short(SHORT * 0.55), { over: 3 * me.s, ms: 260 });
    fx.burst(me.x, me.y, me.s, DUST, 4, 4, 0, 260);
  }
  // The rest of the way it rolls, slowing down.
  await rollAlong(g, ball, target, () => there().x, { ease: easeOut });
}

// A little dizzy (after a long roll): three stars circle over its head for ms, while it sways.
const STAR = [[0, -1, '#FFF6B0'], [-1, 0, '#FFE066'], [0, 0, '#FFFFFF'], [1, 0, '#FFE066'], [0, 1, '#FFF6B0']];
export async function dizzy(g, ms = 900) {
  const me = g.me, t0 = clockNow();
  const stars = { kind: 'dizzy', owner: me, drawFront(now) {
    const s = me.s, top = me.bbox ? me.bbox.t : me.y - (me.shape.bh + me.shape.leg) * s, fade = clamp((t0 + ms - now) / 250, 0, 1);
    for (let k = 0; k < 3; k++) {
      const a = (now - t0) / 170 + k * 2 * Math.PI / 3;
      env.ctx.globalAlpha = fade;
      blit(STAR, Math.round(me.x + Math.cos(a) * 5 * s), Math.round(top - s + Math.sin(a) * 1.5 * s), Math.max(1, Math.round(s * 0.8)), now, null);
    }
    env.ctx.globalAlpha = 1;
  } };
  props.add(stars);
  me.rotAround = 'feet';
  try {
    await animate(ms, g, t => { me.rot = 0.12 * Math.sin(t * 5 * Math.PI) * (1 - t); });
  } finally { props.delete(stars); me.rot = 0; }
}
