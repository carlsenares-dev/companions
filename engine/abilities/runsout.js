// Its sand runs out (Trickle). It plays with a ball, and time flies: the sand goes down much faster than by itself. With the last grain
// everything stands still, the ball in the air and itself in the middle of a jump. A friend comes to have a look, and turns it over.
// Then all of it happens backwards, every bounce, until the ball is where it came from.
//
// With nobody about, one grain has got caught at the edge. In the time that takes to fall it can just about do it by itself.
//
// Everything it does before it stops is worked out from the time alone (`scene`), so it can be played either way.
// turned() is the scene with both run tokens (its own first).

import { animate, chance, clamp, isCurrent, lerp, wait } from '../core.js';
import { clockNow } from '../clock.js';
import { cast, setShape } from '../companion.js';
import { hooks, standHere } from '../acts.js';
import { gatherings } from '../activity.js';
import { baseOf, travelTo } from '../travel.js';
import { FLOOR, castleLeft } from '../world.js';
import { props } from '../stage.js';
import { blit, sprite } from '../pixels.js';
import * as fx from '../particles.js';
import { free, sameSurface } from './company.js';
import { noBlink } from './temporary.js';
import { drawTurned } from './weapons.js';
import { ALL, atAngle, grains, keepsHat, setGrains, showing, turnedOver, upright } from './runningsand.js';

const AGAIN = 3 * 60000;                   // a friend at most once in this long (ms), at normal activity
const NEAR = 130;                          // how far a friend comes for it (its pixels)
const TALL = 15;
const BALL = sprite(`
.RRB.
RRRBB
RRWYY
GGYYY
.GYY.`, { R: '#F0506E', W: '#FFFFFF', B: '#3F9FE8', Y: '#FFC93C', G: '#5BBF7A' }, -2, -2);

// The ball: up from behind it, then each bounce [ms, how high, how far aside at its end].
const UP = 460, BOUNCES = [[560, 8, -1.5], [640, 11, 2], [760, 15, 11]];
const STOPS = UP + 560 + 640 + 760 * 0.7;  // ... and when everything stands still: it was about to miss it

// Where all of it is after t ms: the ball's middle from its feet and how far that is turned, its own jump and lean, its eyes, and the
// two specks that fly off where the ball last hit it.
function scene(t) {
  if (t < UP) {
    const u = t / UP, y = u < 0.62 ? lerp(-6, -25, 1 - (1 - u / 0.62) ** 2) : lerp(-25, -TALL - 2.5, ((u - 0.62) / 0.38) ** 2);
    return { x: 0, y, turn: u * 2, behind: u < 0.45, jump: 0, lean: 0, eyes: u > 0.3 ? 'up' : 'center', specks: null };
  }
  let from = UP, x = 0, k = 0;
  while (k < BOUNCES.length - 1 && t >= from + BOUNCES[k][0]) { from += BOUNCES[k][0]; x = BOUNCES[k][2]; k++; }
  const [ms, high, to] = BOUNCES[k], u = clamp((t - from) / ms, 0, 1), own = k === BOUNCES.length - 1 ? 5 : 1.6;
  const hop = Math.min(1, u / (own > 2 ? 1.1 : 0.45)), jump = own * 4 * hop * (1 - hop);
  return { x: lerp(x, to, u), y: -TALL - 2.5 - 4 * high * u * (1 - u) + (k === BOUNCES.length - 1 ? 9 * Math.max(0, u - 0.5) ** 2 : 0), turn: 2 + k * 1.7 + u * (k === 1 ? 2.4 : 1.7), jump, lean: own > 2 ? 0.14 * Math.sin(Math.PI * Math.min(1, u * 1.1)) : 0,
    eyes: own > 2 && u > 0.45 ? 'right' : u > 0.15 && u < 0.85 ? 'up' : 'center', specks: { x, u } };
}

function ballProp(me) {
  const o = { kind: 'runball', owner: me, t: 0, alpha: 1, draw: now => scene(o.t).behind && show(now), drawFront: now => scene(o.t).behind || show(now) };
  const show = now => {
    const q = scene(o.t), s = me.s, X = me.x + s / 2, px = [];
    drawTurned(BALL, X + q.x * s, me.y + q.y * s, s, q.turn, me.look, now);
    if (q.specks && q.specks.u < 0.75) for (const d of [-1, 1]) for (const k of [1, 1.8]) px.push([Math.round(q.specks.x + d * (3 + 7 * q.specks.u * k)), Math.round(-TALL - 1 - 9 * k * q.specks.u * (1 - q.specks.u * 0.9)), k === 1 ? '#FFC93C' : '#F7A8C4']);
    if (px.length) blit(px, me.x, me.y, s, now, me.look);
  };
  props.add(o);
  return o;
}
// All of it as it is after t ms of its play.
function put(g, ball, t) {
  const me = g.me, q = scene(t);
  ball.t = t;
  Object.assign(me, { rotAround: 'center', rot: q.lean, jump: q.jump * me.s });
  me.pose.eyes = q.eyes;
}

// It plays until the last grain is through, or until `left` are left. shows(up): what it shows of that many.
async function plays(g, ball, left, shows = up => ({ up })) {
  const had = Math.max(grains(g.me), 4);
  await animate(STOPS, g, t => {
    put(g, ball, t * STOPS);
    showing(g, { ...shows(Math.round(lerp(had, left, t))), runs: 2 });
  });
  put(g, ball, STOPS);
}
// Over it goes, as it hangs there.
async function over(g, dir, ms) {
  const me = g.me, a0 = me.rot, jump = me.jump, eyes = me.pose.eyes;
  await animate(ms, g, t => {
    const a = Math.PI * (t < 0.5 ? 2 * t * t : 1 - 2 * (1 - t) * (1 - t));
    atAngle(g, a, dir, 0);
    me.rot += a0;
    me.jump = jump;
  });
  turnedOver(g, 0);
  Object.assign(me, { rotAround: 'center', rot: a0, jump });
  me.pose.eyes = eyes;
}
// And all of it backwards.
async function backwards(g, ball) {
  const ms = STOPS / 1.45;
  await animate(ms, g, t => put(g, ball, STOPS * (1 - t)));
  upright(g);
  props.delete(ball);
  g.me.pose.eyes = 'center';
}

// The friend's place at its side, close by; null where there is no room. (To the left of it: the ball is on the other side.)
function besideIt(me, F) {
  const base = baseOf(me.anchor), q = base.geom(), s = Math.max(me.s, F.s);
  if (!q || q.at) return null;
  const x = me.x - ((me.shapes.normal.bw + F.shapes.normal.bw) / 2 + 2) * s;
  return x - F.shapes.normal.bw / 2 * s > q.x1 && x < (base === FLOOR ? castleLeft() : q.x2) ? { ledge: base, dx: x - q.x1, rest: 'stand' } : null;
}

export async function turned([g, gF]) {
  const me = g.me, F = gF.me, f = F.pose;
  standHere(me); standHere(F);
  if (!me.anchor || !F.anchor) return;
  await keepsHat(g, async () => {
    const ball = ballProp(me);
    try {
      f.eyes = F.x < me.x ? 'right' : 'left';
      await plays(g, ball, 0);
      noBlink(g, 20000);                                     // (not even that)
      showing(g, { up: 0 });
      await wait(900, gF);
      const at = besideIt(me, F);
      if (at) await travelTo(at, gF);
      if (!at || !sameSurface(me, F)) return;
      setShape(F, 'normal', 'front');
      f.eyes = 'right'; await wait(600, gF);
      f.eyes = 'up'; await wait(700, gF);
      f.eyes = 'right'; await wait(350, gF);
      // A push, and round it goes.
      await animate(170, gF, t => { F.rot = -0.12 * t; });
      const push = animate(300, gF, t => { F.rot = t < 0.4 ? lerp(-0.12, 0.2, t / 0.4) : 0.2 * (1 - (t - 0.4) / 0.6); });
      push.catch(() => {});
      await wait(90, g);
      noBlink(g, 1);
      await over(g, 1, 640);
      await push;
      F.rot = 0;
      f.eyes = 'up';
      await wait(160, g);
      await backwards(g, ball);
      me.pose.eyes = 'left'; f.eyes = 'right';
      await wait(420, g);
      me.pose.eyes = f.eyes = 'closed';
      fx.heart((me.x + F.x) / 2, me.y - 19 * me.s, me.s);
      await wait(900, g);
    } finally {
      props.delete(ball);
      if (isCurrent(gF)) { F.rot = 0; f.eyes = 'center'; }
      tidy(g);
    }
  });
}

// One grain is left, up at the edge. It slides down and falls, and as long as it does, there is time.
const SLIDES = [[4, 9], [5, 9], [5, 8], [6, 7], [6, 6]];
const EDGE = 13;                           // (with more than so many above, the others are up there with it)
// So many are above, one of them on its own, that far down.
const oneAt = (k, up = 1) => ({ up: up - 1, down: ALL - up, more: [[...SLIDES[k], 't']] });
async function alone(g) {
  const me = g.me, p = me.pose;
  await keepsHat(g, async () => {
    const ball = ballProp(me);
    try {
      await plays(g, ball, 1, up => (up > EDGE ? { up } : oneAt(0, up)));
      showing(g, oneAt(0));
      noBlink(g, 2300);
      await wait(2300, g);
      const eyes = p.eyes;
      await animate(620, g, t => { showing(g, oneAt(Math.min(4, Math.floor(t * 5)))); p.eyes = t > 0.5 ? 'wide' : eyes; });
      await over(g, 1, 430);
      await wait(120, g);
      await backwards(g, ball);
      p.eyes = 'closed';
      await wait(700, g);
      p.eyes = 'center';
    } finally { props.delete(ball); tidy(g); }
  });
}
function tidy(g) {
  if (!isCurrent(g)) return;
  upright(g);
  g.me.pose.eyes = 'center';
}

export default {
  label: 'Time flies',
  size: 'medium',
  async idle(g) {
    const me = g.me;
    standHere(me);
    if (!me.anchor) return;
    // A friend only now and then (less often, or never, as the screen's pace for getting together says);
    // asked to (a Show me), whenever one is about.
    const due = !me.idle || clockNow() - (me.turnedAt ?? -Infinity) > AGAIN * gatherings().wait;
    const friend = due && chance(me.idle ? 0.6 : 1) ? cast.filter(o => free(me, o) && Math.hypot(o.x - me.x, o.y - me.y) < NEAR * me.s && besideIt(me, o))
      .sort((a, b) => Math.abs(a.x - me.x) - Math.abs(b.x - me.x))[0] : null;
    if (friend && hooks.playWith?.(me, [friend], turned)) { me.turnedAt = clockNow(); return; }      // together from here
    await alone(g);
  },
};
