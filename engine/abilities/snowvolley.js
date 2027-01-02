// Snowballs at a pest (the Snowman), never the same move twice running: one scooped up, patted
// round and thrown in an arc (snowball.js); a quick volley of three little ones flicked from a twig
// hand; or a big one rolled along the ground, growing as he pushes it, and given a shove so it bowls
// the pest over and bursts. They all fly or roll at it from afar, so in a duel he keeps his distance
// ("range": "far"); a big one only rolls along the surface he's on, so when the other isn't on it he
// throws instead.

import { env, wait, animate, clamp, rand, pick, weighted, paced, easeOut, lerp } from '../core.js';
import { setShape, pulse, handPoint } from '../companion.js';
import { killMite, standHere } from '../acts.js';
import { baseOf } from '../travel.js';
import { props } from '../stage.js';
import * as fx from '../particles.js';
import snowball, { SNOW, snowballProp, scoop, hurl, lob, splat, bigSnowball } from './snowball.js';
import { ledgeOf } from './weapons.js';

// In a duel the other is far off, and a little snowball can't be seen from there: the same ball, as big as he can hold.
const BIGGER = 3.4;              // its radius, his pixels
function bigger(ball, me) {
  const big = bigSnowball(me, { r: BIGGER });
  props.delete(big);                                       // (only its drawing)
  ball.drawFront = () => { const q = ball.held ? ball.held() : ball; Object.assign(big, { x: q.x, y: q.y + BIGGER * me.s, alpha: ball.alpha }); big.drawFront(); };
  return ball;
}
// It bursts on the other in a duel: thick bits off to all sides that drop to the ground at once, and a splotch of it sticks where it
// struck, high or low (`at`, 0 its top to 1 its feet). snowOn() is all the splotches; they slide off when the attack is over.
const SPLOTCH = [[-1, -1], [0, -1], [-2, 0], [-1, 0], [0, 0], [1, 0], [-1, 1], [0, 1], [1, 1], [0, 2]];
function burst(me, mite, snow, x, y, power = 1) {
  const s = me.s, dir = Math.sign(mite.x - me.x) || 1;
  for (let k = 0; k < 13 * power; k++) fx.emit({ kind: 'square', x, y: y + rand(-2, 2) * s, vx: (rand(-15, 15) - dir * 4) * s, vy: rand(-13, 3) * s, g: 120 * s, life: rand(260, 460), size: rand(0.8, 1.6), color: pick(SNOW), shrink: true });
  if (mite.missed) return;
  snow.at.push([rand(0.1, 0.45), clamp((y - mite.foe.bbox.t) / Math.max(1, mite.foe.bbox.b - mite.foe.bbox.t), 0.15, 0.8)]);
  const q = ledgeOf(mite)?.geom();
  if (q) splat(mite.x, q.y - s, s, { ground: { x: mite.x, y: q.y }, power: 0.15 });      // (what's left of it on the ground)
}
function snowOn(me, mite) {
  const snow = { kind: 'snowOn', owner: me, at: [], drawFront() {
    const F = mite.foe, b = F.bbox, u = me.s, ctx = env.ctx;
    if (!b || F.alpha < 0.5) return;
    for (const [i, [x, y]] of snow.at.entries()) for (const [c, r] of SPLOTCH) {
      ctx.fillStyle = r === 2 || c === 1 ? SNOW[2] : SNOW[0];
      ctx.fillRect(Math.round((F.x > me.x ? b.l + x * (b.r - b.l) : b.r - x * (b.r - b.l)) + (i % 2 ? -c : c) * u), Math.round(b.t + y * (b.b - b.t) + r * u), u, u);
    }
  }, off() {
    const F = mite.foe, b = F.bbox;
    props.delete(snow);
    if (b && snow.at.length) fx.burst(F.x, (b.t + b.b) / 2, me.s, SNOW, 6 * snow.at.length, 4, 60, 380);
  } };
  props.add(snow);
  return snow;
}

// One scooped up, patted round and thrown.
const single = {
  label: snowball.label,
  async attack(g, mite) {
    if (!mite.foe) return snowball.attack(g, mite);
    const me = g.me, p = me.pose, dir = Math.sign(mite.x - me.x) || 1;
    const snow = snowOn(me, mite);
    let ball = null;
    try {
      ball = bigger(await scoop(paced(g, 0.65)), me);
      await hurl(paced(g, 0.85), ball, () => ({ x: mite.x, y: mite.y }), dir);
      mite.hit = 1;
      burst(me, mite, snow, ball.x, ball.y, 1.6);
      props.delete(ball); ball = null;
      killMite(mite);
      await wait(320, g);
    } finally {
      snow.off();
      if (ball) props.delete(ball);
      Object.assign(p, { armsFront: false, armL: 'side', armR: 'side', eyes: 'center', grip: null });
    }
  },
};

// A volley in a duel: the next one is on its way before the one before it is there, so that they strike as one. Once the other is
// out of the way, those still flying fall down.
async function barrage(g, mite) {
  const me = g.me, p = me.pose, s = me.s, dir = Math.sign(mite.x - me.x) || 1, arm = dir > 0 ? 'armR' : 'armL', hand = dir > 0 ? 'R' : 'L', balls = [], flights = [], snow = snowOn(me, mite);
  // One of them on its way, until it strikes or the other is gone.
  async function one(ball, k) {
    const from = handPoint(me, hand), far = Math.abs(mite.x - from.x) / s, up = clamp(far * 0.15, 3, 8) * s;
    let x = from.x, y = from.y, fell = 0;
    ball.held = null;
    await animate(clamp(far * 10, 240, 480), g, t => {
      if (mite.missed) { if (!fell) { fell = t; ({ x, y } = ball); } const k = (t - fell) / (1 - fell || 1); Object.assign(ball, { x: x + dir * 5 * s * k, y: y + 12 * s * k * k, alpha: 1 - k }); return; }
      ball.x = lerp(from.x, mite.x, t); ball.y = lerp(from.y, mite.y + (k - 1) * 2 * s, t) - 4 * up * t * (1 - t);
    });
    props.delete(ball);
    if (fell) return;
    mite.hit = 1; mite.hit = 0;
    burst(me, mite, snow, ball.x, ball.y);
  }
  try {
    setShape(me, 'normal', 'front');
    p.eyes = dir > 0 ? 'right' : 'left';
    for (let k = 0; k < 3 && !mite.missed; k++) {
      p[arm] = 'up';
      const ball = bigger(snowballProp(me, { held: () => handPoint(me, hand) }), me);
      balls.push(ball);
      await wait(k ? 90 : 240, g);
      p[arm] = 'hold';
      pulse(me, 'stretch');
      const flight = one(ball, k);
      flight.catch(() => {});                              // (cut short: whoever waits for it below says so)
      flights.push(flight);
      await wait(60, g);
    }
    await Promise.all(flights);
    await wait(300, g);
  } finally {
    snow.off();
    for (const ball of balls) props.delete(ball);
    Object.assign(p, { armL: 'side', armR: 'side', eyes: 'center' });
  }
}

// A volley: three little snowballs, flicked one after another from the twig hand nearer the pest.
const volley = {
  label: 'Three snowballs',
  async attack(g, mite) {
    if (mite.foe) return barrage(g, mite);
    const me = g.me, p = me.pose, s = me.s, dir = Math.sign(mite.x - me.x) || 1, arm = dir > 0 ? 'armR' : 'armL', hand = dir > 0 ? 'R' : 'L';
    let ball = null;
    try {
      setShape(me, 'normal', 'front');
      p.eyes = dir > 0 ? 'right' : 'left';
      for (let k = 0; k < 3; k++) {
        // Up comes a twig with a little snowball, and flick.
        p[arm] = 'up';
        ball = snowballProp(me, { size: 1, held: () => handPoint(me, hand) });
        await wait(170, g);
        p[arm] = 'hold';
        pulse(me, 'stretch');
        const to = { x: mite.x + (2 - k) * rand(-1, 1) * s, y: mite.y - 2 * s }, from = handPoint(me, hand), far = Math.abs(to.x - from.x) / s;
        await lob(g, ball, from, to, clamp(far * 11, 240, 520), clamp(far * 0.15, 3, 9));
        mite.hit = 1;
        splat(ball.x, ball.y, s, { power: 0.6 });
        props.delete(ball); ball = null;
        p[arm] = 'side';
        if (k < 2) { await wait(90, g); mite.hit = 0; }
      }
      splat(mite.x, mite.y - 2 * s, s, { ground: { x: mite.x, y: mite.y } });
      killMite(mite);
      await wait(250, g);
    } finally {
      if (ball) props.delete(ball);
      Object.assign(p, { armL: 'side', armR: 'side', eyes: 'center' });
    }
  },
};

// Is the pest (or the other, in a duel) on the surface it's on, so a ball can roll there?
function sameSurface(me, mite) {
  const mine = me.anchor && baseOf(me.anchor), theirs = mite.foe ? mite.foe.anchor && baseOf(mite.foe.anchor) : mite.ledge;
  return !!mine && !!theirs && mine === theirs && !!mine.geom();
}

// A big one: side-on, he pushes a snowball along in front of him (it grows as it rolls), gives it a
// shove, and it rolls on by itself and bowls the pest over.
const BIG = 4;                   // its radius at the end, his pixels
const bigball = {
  label: 'Big snowball',
  async attack(g, mite) {
    if (!sameSurface(g.me, mite)) return snowball.attack(g, mite);
    const me = g.me, p = me.pose, s = me.s, dir = Math.sign(mite.x - me.x) || 1, ledge = baseOf(me.anchor);
    const ground = () => ledge.geom()?.y ?? me.y;
    const ball = bigSnowball(me, { r: 1.5, x: me.x + dir * 9 * s, y: ground() });
    const moving = me.moving, snow = mite.foe && snowOn(me, mite), pushing = mite.foe ? paced(g, 0.6) : g;      // (quicker in a duel)
    try {
      setShape(me, 'side', 'side', dir);
      await wait(200, pushing);
      // He pushes it along a little, and it grows (his spot goes along).
      p.armR = 1.3;
      me.moving = true;
      const x0 = ball.x, push = 8 * s;
      await animate(1100, pushing, t => {
        ball.r = lerp(1.5, BIG, t);
        ball.x = x0 + dir * (push * t + (ball.r - 1.5) * s);
        ball.angle = dir * (ball.x - x0) / (3 * s);
        me.x = ball.x - dir * (9 + ball.r) * s;
        me.jump = Math.abs(Math.sin(t * 3 * Math.PI)) * 0.8 * s;
      });
      me.jump = 0;
      const q = ledge.geom();
      if (q && me.anchor) me.anchor = { ...me.anchor, dx: me.x - q.x1 };
      me.moving = moving;
      // A shove, and off it rolls by itself.
      p.armR = 'hold';
      pulse(me, 'sideSquash');
      const x1 = ball.x, to = mite.x - dir * (BIG - 1) * s, a0 = ball.angle;
      await animate(clamp(Math.abs(to - x1) / (60 * s), 0.25, 1.2) * 1000, g, t => {
        ball.x = lerp(x1, to, easeOut(t)); ball.y = ground();
        ball.angle = a0 + dir * (ball.x - x1) / (BIG * s);
      });
      // Strike! The pest's bowled over and the ball bursts.
      mite.hit = 1;
      if (snow) burst(me, mite, snow, ball.x, ball.y - BIG * s, 1.8);
      else splat(ball.x, ball.y - BIG * s, s, { ground: { x: ball.x, y: ball.y }, power: 1.3 });
      props.delete(ball);
      killMite(mite);
      p.armR = 'side';
      await wait(300, g);
      setShape(me, 'normal', 'front');
      await wait(150, g);
    } finally {
      snow?.off();
      props.delete(ball);
      me.jump = 0; me.moving = moving;
      p.armR = 'side';
    }
  },
};

// Each move: how likely it is on a pest, and in a duel.
export const MOVES = [
  { id: 'throw', move: single, pest: 3, duel: 1.2 },
  { id: 'volley', move: volley, pest: 2, duel: 1.6 },
  { id: 'bigball', move: bigball, pest: 2, duel: 1 },
];

export default {
  label: 'Snow attacks',
  range: 'far',
  moves: MOVES,
  showcase: MOVES.map(m => [m.move.label, m.move.attack]),
  async attack(g, mite) {
    const me = g.me;
    standHere(me);                                         // (up off an edge it sat on)
    const m = weighted(MOVES, ({ id, pest }) => (id === me.lastMove ? 0 : pest));
    me.lastMove = m.id;
    await m.move.attack(g, mite);
  },
};
