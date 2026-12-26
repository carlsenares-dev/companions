// An egg on its feet (Tux). One comes rolling up and knocks against it. Whose is that? Nobody's about, so onto its feet
// with it and the belly over it, as penguins do it, and very, very small steps from then on. There's a knock from
// inside. And another one. Out comes a very small one of somebody who is on screen, or a very small T-Rex. It looks up
// at Tux and knows what it is: a penguin. It rocks from foot to foot exactly as Tux does, flops onto its belly and
// slides off into the world. Tux couldn't be prouder.
//
// Where there's no room beside it the egg comes from above, and the little one stays on its feet until it goes.

import { env, wait, animate, clamp, lerp, easeInOut, easeOut, isCurrent, pick, rand } from '../core.js';
import { cast, makeCompanion, drawCompanion, morph, setShape, pulse } from '../companion.js';
import { designFor } from '../abilities.js';
import { standHere } from '../acts.js';
import { props, clearProps } from '../stage.js';
import { sprite } from '../pixels.js';
import { say } from '../speech.js';
import * as fx from '../particles.js';
import { turnTo } from './jump.js';
import { itsTurn } from './nowandthen.js';
import { sideFor } from './roomalong.js';
import { drawTurned } from './weapons.js';

const dino = designFor('dino');

const FAR = 30;                  // where the egg comes from and the little one goes to, from Tux's middle (its pixels)
const TALL = 7;                  // how high the egg is, and about how high the little one
const FOLD = 3.4;                // how much of the egg looks out from under the belly
const SHELL = { e: '#C9E8EA', E: '#97C8CF', w: '#F4FCFC' };
// The egg, standing on (0, 0); D: a speckle in the color of who is in there.
const EGG = color => sprite(`
..ee..
.ewee.
eweDee
eeeeeE
eDeeEE
eeeDEE
.eEEE.`, { ...SHELL, D: color }, -3, -7);
// How it cracks, further with every knock.
const CRACK = [[-1, -5], [0, -4], [1, -5], [2, -4], [-2, -4], [-3, -5], [0, -3], [1, -3]].map(([c, r]) => [c, r, '#46707A']);
const HALF = sprite(`
..ee..
.ewee.
ewEeEe`, SHELL, -3, -2);
const SNOW = ['#FFFFFF', '#E3F0FB', '#C3DBF0'];

const colorOf = design => { const { body } = design, c = body.palette?.[body.main] || body.color || design.color; return typeof c === 'string' && c[0] === '#' ? c : '#7FA36B'; };
// Who is in there: somebody who is on screen now, or a T-Rex. (Where that one's design can't be had, a very small Tux.)
function whoComes(me) {
  const others = cast.filter(o => o !== me && o.alpha > 0.5 && o.design.id !== me.design.id);
  return others.length ? pick(others) : { design: dino() ?? me.design };
}

// The egg and whoever comes out of it, as one prop. egg: { x, up, turn, fold (how much of it shows, from below), cracks,
// size }, from Tux's middle in its pixels; c: the little one, at (x, up).
function nestProp(me, who) {
  const c = makeCompanion(who.design, 1), color = colorOf(who.design), egg = EGG(color);
  c.s = Math.max(1, Math.round(TALL * me.s / (c.shape.bh + c.shape.leg)));
  if (who.look) c.look = who.look;
  const prop = { kind: 'eggonfeet', owner: me, c, x: 0, up: 0, there: false, egg: { x: 0, up: 0, turn: 0, fold: TALL, cracks: 0, size: 0 }, drawFront(now) {
    const ctx = env.ctx, s = me.s, e = prop.egg, y = me.y - me.jump;
    if (e.size > 0) {
      ctx.save();
      const x = Math.round(me.x + e.x * s), foot = Math.round(y - e.up * s);
      if (e.fold < TALL) {
        // Under the belly: a soft edge over it, in the color of the belly's shade.
        ctx.fillStyle = me.look.color('@w', 0, 0, now);
        ctx.fillRect(x - 4 * s, foot - Math.round((e.fold + 1) * s), 8 * s, s);
        ctx.beginPath(); ctx.rect(x - 5 * s, foot - e.fold * s, 10 * s, 12 * s); ctx.clip();
      }
      const mid = TALL / 2;                        // it rolls and rocks round its middle
      ctx.translate(x, foot - mid * s); ctx.rotate(e.turn); ctx.scale(e.size, e.size);
      drawTurned([...egg, ...CRACK.slice(0, e.cracks)].map(([a, r, t]) => [a, r + 4, t]), s / 2, s * 0, s, 0, null, now);
      ctx.restore();
    }
    if (prop.there) {
      Object.assign(c, { x: me.x + prop.x * s, y, evil: false });
      c.jump = prop.up * s;
      morph(c, now);
      drawCompanion(c, now);
    }
  } };
  props.add(prop);
  return prop;
}

export async function hatch(g, who = whoComes(g.me)) {
  const me = g.me, s = me.s, p = me.pose;
  standHere(me);
  if (!me.anchor) return;
  const side = sideFor(me, FAR + 4), nest = nestProp(me, who), { egg, c } = nest, q = c.pose, to = side > 0 ? 'right' : 'left';
  const gc = { me: c, get n() { return isCurrent(g) ? c.gen : -1; } };
  try {
    setShape(me, 'normal', 'front');
    if (side) {
      // It rolls up, and knocks.
      egg.x = side * FAR;
      p.eyes = to;
      await animate(1150, g, t => { egg.size = Math.min(1, t * 6); const k = 1 - (1 - t) ** 1.7; egg.x = side * lerp(FAR, 9, k); egg.turn = -side * (FAR - Math.abs(egg.x)) / 3.4; egg.up = 0.5 * Math.abs(Math.sin(egg.turn)); });
      await animate(420, g, t => { me.rot = -side * 0.09 * Math.sin(Math.PI * t); egg.x = side * (9 + 2 * Math.sin(Math.PI * t)); egg.turn = lerp(egg.turn, Math.round(egg.turn / (2 * Math.PI)) * 2 * Math.PI, t); });
      egg.turn = 0; egg.up = 0; me.rot = 0;
    } else {
      Object.assign(egg, { up: 46, size: 1 });
      p.eyes = 'up';
      await animate(620, g, t => { egg.up = lerp(46, 14, t * t); egg.turn = t * 4; });
      pulse(me, 'squash');
      egg.turn = 0;
    }
    p.eyes = 'wide';
    await wait(300, g);
    // Whose is that?
    for (const [eyes, ms] of [[side > 0 ? 'left' : 'right', 340], [to, 340], ['down', 260]]) { p.eyes = eyes; await wait(ms, g); }
    // Nobody's. So onto its feet with it, and the belly over it.
    const x0 = egg.x, up0 = egg.up;
    await animate(360, g, t => { egg.x = lerp(x0, 0, t); egg.up = lerp(up0, 1, t) + (side ? 5 * 4 * t * (1 - t) : 0); });
    await wait(140, g);
    p.eyes = 'closed';
    await animate(360, g, t => { egg.fold = lerp(TALL, FOLD, easeInOut(t)); me.bob = 0.6 * s * Math.sin(Math.PI * t); });
    fx.heart(me.x, me.y - 16 * s, s);
    await wait(300, g);
    // Very, very small steps.
    p.eyes = 'center';
    await animate(1050, g, t => { me.rot = 0.045 * Math.sin(t * Math.PI * 6) * Math.min(1, (1 - t) * 6); });
    me.rot = 0;
    // Knock. Knock, knock.
    for (const [cracks, rest] of [[2, 480], [5, 340], [8, 160]]) {
      p.eyes = 'wide';
      egg.cracks = cracks;
      await animate(190, g, t => { me.jump = 2.2 * s * Math.sin(Math.PI * t); egg.turn = 0.18 * Math.sin(t * Math.PI * 4); });
      me.jump = 0; egg.turn = 0;
      p.eyes = 'down';
      await wait(rest, g);
    }
    // The belly goes up, and there it is.
    await animate(260, g, t => { egg.fold = lerp(FOLD, TALL, t); });
    egg.fold = TALL;
    await animate(300, g, t => { egg.turn = 0.16 * Math.sin(t * Math.PI * 6); });
    const y = me.y - 5 * s;
    egg.size = 0;
    nest.there = true; nest.up = 1;
    q.eyes = 'closed';
    for (const k of [-1, 1]) half(g, me.x + k * 2 * s, y, s, k);
    for (let i = 0; i < 3; i++) fx.star(me.x + (i - 1) * 6 * s, me.y - (6 + i % 2 * 3) * s, 420 + i * 100);
    pulse(c, 'stretch');
    await animate(260, g, t => { nest.up = 1 + 2.5 * Math.sin(Math.PI * t); });
    // They look at each other.
    q.eyes = 'up';
    p.eyes = 'down';
    await wait(420, g);
    fx.heart(me.x, me.y - 16 * s, s);
    await wait(520, g);
    // So that's how one stands. And from foot to foot.
    p.eyes = 'center'; q.eyes = 'center';
    await animate(1150, g, t => { const a = Math.sin(t * Math.PI * 4); me.rot = 0.09 * a; c.rot = 0.16 * Math.sin((t - 0.06) * Math.PI * 4) * Math.min(1, t * 8); });
    me.rot = c.rot = 0;
    if (side) await intoTheWorld(g, gc, nest, side, to);
    else { p.eyes = 'down'; q.eyes = 'up'; await wait(420, g); p.eyes = q.eyes = 'closed'; fx.heart(me.x, me.y - 16 * s, s); await wait(900, g); fx.burst(c.x, c.y - 4 * s, s, SNOW, 9, 6, 0, 320); }
    nest.there = false;
    // Its child!
    p.eyes = 'closed';
    pulse(me, 'stretch');
    fx.heart(me.x, me.y - 16 * s, s);
    await animate(700, g, t => { me.jump = 1.6 * s * Math.abs(Math.sin(t * Math.PI * 2)); });
    me.jump = 0;
    await wait(260, g);
  } finally {
    props.delete(nest);
    clearProps(c); c.gen++;
    if (isCurrent(g)) { Object.assign(me, { rot: 0, jump: 0, bob: 0 }); p.eyes = 'center'; setShape(me, 'normal', 'front'); }
  }
  await wait(200, g);
}

// Off Tux's feet, a few steps rocking from side to side, and away on its belly.
async function intoTheWorld(g, gc, nest, side, to) {
  const me = g.me, s = me.s, p = me.pose, { c } = nest, q = c.pose, tall = c.shape.bh + c.shape.leg;
  p.eyes = to;
  await animate(340, g, t => { nest.x = side * 10 * t; nest.up = (1 - t) + 4 * 4 * t * (1 - t); });
  nest.up = 0;
  await say(gc, 'Peep!', 600);
  turnTo(c, side);
  q.legs = 'walk';
  await animate(950, g, t => { nest.x = side * lerp(10, 18, t); q.stride = t * 10; c.rot = 0.2 * Math.sin(t * Math.PI * 6); });
  c.rot = 0; q.legs = 'stand';
  await wait(160, g);
  // Flop. A tall one tips right over onto its belly, one that's long already only comes down on it.
  const over = clamp((tall / c.shape.bw - 0.8) / 0.6, 0.15, 1), leg = c.shape.leg * (1 - over);
  c.rotAround = 'center';
  await animate(240, g, t => { c.rot = side * 1.45 * over * t * t; nest.up = 2.5 * Math.sin(Math.PI * t) - (Math.max(0, tall - c.shape.bw) / 2 * over + leg) * c.s / s * t * t; if (t > 0.7) q.legs = 'none'; });
  for (let i = 0; i < 6; i++) snow(c, side);
  await wait(120, g);
  await animate(760, g, t => {
    nest.x = side * lerp(18, FAR, easeOut(t)); c.alpha = clamp((1 - t) * 3, 0, 1);
    if (t < 0.6 && Math.random() < 0.6) snow(c, side);
  });
  await wait(200, g);
}
const snow = (c, side) => fx.emit({ kind: 'square', x: c.x - side * 3 * c.s, y: c.y - c.s, vx: -side * rand(8, 26) * c.s, vy: -rand(8, 20) * c.s, g: 60 * c.s, life: rand(260, 440), size: rand(0.6, 1.1), color: pick(SNOW), fade: 1 });

// Half of the shell flies off to the side `k`.
function half(g, x, y, s, k) {
  const prop = { kind: 'eggshell', owner: g.me, t: 0, drawFront(now) {
    const { t } = prop;
    env.ctx.save(); env.ctx.globalAlpha *= clamp((1 - t) * 3, 0, 1);
    drawTurned(HALF, x + k * 13 * s * t, y - (12 * t - 17 * t * t) * s, s, k * 4 * t, null, now);
    env.ctx.restore();
  } };
  props.add(prop);
  animate(700, g, t => { prop.t = t; }).catch(() => {}).finally(() => props.delete(prop));
}

export default {
  label: 'Carries egg',
  async idle(g) {
    if (itsTurn(g.me, 'egg', 12, 24)) await hatch(g);
  },
};
