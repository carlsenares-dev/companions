// Throws at the person's pointer. Now and then, a few times in a snowfall, somebody who stands in the snow looks at the pointer, a glint in its eye. It makes a snowball without taking its eyes off it, winds up
// towards it and throws, and the ball bursts right beside the tip. Then it laughs at the pointer. Whoever sees that is to see whom it was meant for.
//
// The pointer is the person's (engine/pointer.js), so this is the one thing that comes close to it, and it begins only with one that rests: for a moment already, but not for long, with nobody working, no other
// snowball about and no window over the whole page (a film, a talk). From then on the pointer may move: it is aimed at where that is as the ball leaves the hand, and with a pointer that is somewhere else by
// the time the ball comes down there it has missed, and shows it. The ball stays on its thrower's side of the tip and never comes over it, takes no click, leaves nothing, and is gone at once when the person
// goes on working. Never with less motion. Nobody does it whose "Pointer play" the person has switched off. (For most it is off from the start: that alone says nothing about snowballs, which have a
// switch of their own.)
//
// These are balls of the thrower's own, as in a snowball fight (fight.js), and not the page's one that a person can take (ball.js). The numbers are `teases` in snow.js.
import { env, animate, clamp, easeInOut, easeOut, isCurrent, lerp, pick, rand, wait, Cancelled, stoppable } from '../core.js';
import { clockNow } from '../clock.js';
import { hooks } from '../hooks.js';
import { baseOf, heightOf, idleIsHeld, pulse, setShape, standHere } from '../companion.js';
import { can } from '../catalog.js';
import { gatherings } from '../activity.js';
import { screenMode } from '../modes.js';
import { calm, pointerAt, restingFor } from '../pointer.js';
import { eyesOn } from '../pointer-moves.js';
import * as fx from '../particles.js';
import * as world from '../world.js';
import { props } from '../stage.js';
import { blit } from '../pixels.js';
import { everyFrame } from '../abilities/footing.js';
import { SNOW } from '../abilities/snowball.js';
import { handless } from '../abilities/snowballfight.js';
import { drops, lets, makes, ready, tilts, yardOn } from './fight.js';
import { showsAt, snowFor, standsInIt } from './moves.js';
import { twinkles } from './throwback.js';

// The ball in the air: with a rim, as the one that can be taken has it (balllook.js), or it couldn't be seen in front of a white page. HALF: from its middle to its edge (its thrower's pixels `s`).
const ROUND = [' rrr ', 'r001r', 'r012r', 'r123r', ' rrr '].flatMap((row, r) => [...row].map((k, c) => [c - 2, r - 2, k]).filter(([, , k]) => k !== ' '));
export const HALF = 2.5;
export function rimmed({ colors: { rim } }) {
  const round = ROUND.map(([c, r, k]) => [c, r, k === 'r' ? rim : SNOW[k]]);
  return (ball, s, now) => blit(round, ball.x - s / 2, ball.y - s / 2, s, now, null);
}
// A window lies over the whole page: a film, a talk.
export const covered = () => world.windowList().some(world.coversAll);

// free(): nobody makes the person a snowball or has one for them, none is in the hand or on its way, and nobody else throws one at anybody nor waits to. resting(): how long the person hasn't worked (moving the pointer is no work). less(): whether there is
// to be less motion.
export function createTeasing({ kind, cast, free, resting, less = () => false }) {
  const own = kind.teases, { rim } = kind.colors, draw = rimmed(kind);
  let snowfall = null, n = 0;                            // how many were thrown in this snowfall
  let last = -Infinity, looked = -Infinity;              // when the last one was, and when somebody was looked for
  let out = null;                                        // whoever does it now (their run's token)

  // ---------- when ----------
  // It begins with one that came to rest a moment ago. After that a move of it is no matter, only work is.
  const atRest = () => !!pointerAt()?.hover && calm() && restingFor() >= own.rests && restingFor() <= own.moved && atEase();
  const atEase = () => resting() >= own.free;
  const pause = ms => { const { wait: pace } = gatherings(); return pace < Infinity ? ms * pace : Infinity; };
  const joins = me => can(me, 'weather') && !me.evil && standsInIt(me) && (hooks.joins?.(me, null) ?? true);

  // ---------- where to ----------
  const handOf = me => ({ x: me.x, y: me.y - heightOf(me) * 0.7 });
  const clear = me => HALF * me.s + own.beside * env.S;    // so far from the tip its middle stays
  const near = (x, y, r) => cast().some(({ bbox: b, alpha }) => b && alpha > 0 && x > b.l - r && x < b.r + r && y > b.t - r && y < b.b + r);
  // Where it bursts: at the pointer's tip, on the side of whoever throws it (above it, for one that is right over it): { x, y, tip, side: 1 right of it, -1 left, 0 above }. On its way there it is never nearer.
  // Null: the person works, or it can't be thrown at from here.
  function aim(me, from = handOf(me)) {
    const p = pointerAt(), { S } = env, hand = handOf(me);
    if (!p?.hover || !atEase() || !free() || covered()) return null;
    const far = clear(me), dx = from.x - p.x, side = Math.abs(dx) > far ? Math.sign(dx) : 0, to = { x: p.x + side * far, y: p.y - (side ? 0 : far), tip: p, side }, way = Math.hypot(p.x - hand.x, p.y - hand.y) / S;
    return way < own.near[0] || way > own.near[1] || (!side && from.y > to.y) || near(to.x, to.y, 4 * S) ? null : to;
  }
  // The way of a ball from there: { ms, up: how high over the straight line (page pixels) }. Never over the top of the screen.
  function arcTo(from, to, s) {
    const far = Math.hypot(to.x - from.x, to.y - from.y) / s, room = Math.max(0, Math.min(from.y, to.y) - (world.ceiling() ?? 0) - 3 * s);
    return { ms: clamp(far * 7, ...own.flies), up: Math.min(clamp(Math.abs(to.x - from.x) / s * 0.3, 5, 16) * s, room) };
  }

  // Asked by one that rests: its script, or null. `began`: the last snowfall; plays(): whether anybody still plays in the snow of it.
  function notice(me, began, plays = () => true, accept = () => true) {
    const now = clockNow();
    if (began !== snowfall) { snowfall = began; n = 0; }
    if (out && !isCurrent(out)) out = null;
    if (out || began === null || idleIsHeld() || less() || !joins(me)) return null;
    if (n >= own.most || !(now - last > pause(own.again)) || !free() || (!import.meta.companionsEmbed && screenMode.verdict ? !can(me, 'pointer', false) : me.does?.pointer === false) || !atRest() || now - looked < own.looksFor) return null;
    const ready = plays() && aim(me) && snowFor(me, Math.sign(pointerAt().x - me.x) || 1);
    if (ready && !accept()) return null;
    looked = now;
    return ready && throws;
  }

  // ---------- what it does ----------
  async function throws(g) {
    const { me } = g, p = me.pose, yard = yardOn(baseOf(me.anchor)), at = aim(me);
    if (!at) return;
    // Its eyes on the pointer from here on, whatever else it does (where it was last, once that is gone).
    let tip = at.tip;
    const looks = () => { tip = pointerAt() ?? tip; eyesOn(me, tip); return p.eyes; }, watch = everyFrame(g, looks);
    const one = { g: watch, me, dir: Math.sign(tip.x - me.x) || 1, bare: handless(me), looks, there: x => showsAt(yard.ledge, x) }, still = () => me.anchor && aim(me);
    out = g;
    try {
      // You there! It leans over to it, a glint in its eye, and back again.
      standHere(me);
      ready(one);
      looks();
      twinkles(me, one.dir);
      await animate(own.looks, watch, t => tilts(me, one.dir * own.nods * easeInOut(clamp(t < 0.7 ? 4 * t : (1 - t) / 0.3, 0, 1))));
      if (!still()) return;
      const ball = await makes(yard, one);
      if (!ball) return;
      const side = Math.sign(tip.x - me.x) || one.dir;
      // The person works again, or it is out of reach: it lets it drop. (Without hands it can only kick to the side the ball lies on.)
      if (!still() || (one.bare && side !== one.dir)) { drops(yard, ball, { power: 0.4 }); await wait(own.looks / 2, watch); return; }
      one.dir = side;
      let goes = null;
      await lets(yard, one, ball, async from => { goes = await flies(watch, yard, ball, from, one.dir); }, own);
      if (goes === 'hit') await laughsAt(watch, one.dir, own); else if (goes === 'missed') await ohWell(g, watch, own.looks);
    } finally {
      if (out === g) out = null;
      for (const ball of yard.balls) drops(yard, ball, { power: 0.4 });
      if (yard.loose) yard.puts(yard.loose.at().x, yard.loose.units);
      Object.assign(p, { armsFront: false, armL: 'side', armR: 'side', eyes: 'center', grip: null });
      Object.assign(me, { rot: 0, jump: 0 });
    }
  }
  // Its way through the air, to where the pointer is as it is let go: 'hit', 'missed', or null: it came to nothing. A pointer that comes to it on its way gets it there.
  async function flies(g, yard, ball, start, dir) {
    const { me } = g, from = start(), to = me.anchor && aim(me, from), far = clear(me);
    if (!to || dir * (to.tip.x - me.x) < -far) { drops(yard, ball, { power: 0.4 }); return null; }
    n++; last = clockNow();
    ball.held = null;
    ball.drawFront = at => draw(ball, me.s, at);
    const { ms, up } = arcTo(from, to, me.s), it = stoppable(g, () => met || !atEase());
    let met = null;
    try {
      await animate(ms, it, t => {
        const p = pointerAt(), x = lerp(from.x, to.x, t), y = lerp(from.y, to.y, t) - 4 * up * t * (1 - t);
        if (p && Math.hypot(x - p.x, y - p.y) < far - 0.5) {
          const dx = ball.x - p.x, dy = ball.y - p.y, d = Math.hypot(dx, dy) || 1;
          met = { x: p.x + dx / d * far, y: p.y + dy / d * far, tip: p, side: Math.abs(dx) > Math.abs(dy) ? Math.sign(dx) : 0 };
        }
        Object.assign(ball, met ?? { x, y });
      });
    } catch (e) {
      if (!(e instanceof Cancelled) || !isCurrent(g)) throw e;
    }
    yard.balls.delete(ball); props.delete(ball);
    if (!atEase()) return null;                            // (they work: nothing of it comes to the pointer any more)
    const p = pointerAt();
    bursts(met ?? to, me.s);
    return met || (p && Math.hypot(p.x - to.tip.x, p.y - to.tip.y) <= own.strays * env.S) ? 'hit' : 'missed';
  }
  // Some of it flies off, back to the side it came from, and some slides down there, as down a pane. All of it stays on that side of the tip and is gone in a moment. (Every third speck is as dark as the rim,
  // for a white page.)
  function bursts({ tip, side }, s) {
    const { S } = env, [off, slides] = own.specks, tint = k => (k % 3 ? pick(SNOW) : rim), out = k => side || (k % 2 ? 1 : -1);
    for (let k = 0; k < off; k++) {
      const a = Math.PI * ((k + rand(0.2, 0.8)) / off - 0.5), v = rand(16, 32) * s, way = side || Math.sign(Math.sin(a)) || 1;
      const [vx, vy] = side ? [side * Math.cos(a) * v, Math.sin(a) * v - 5 * s] : [Math.sin(a) * v, -Math.cos(a) * v];
      fx.emit({ kind: 'square', x: tip.x + way * (own.beside + 1) * S, y: tip.y + (side ? 2 * Math.sin(a) : -2) * s, vx, vy, g: 60 * s, life: rand(0.5, 0.8) * own.bursts, size: rand(0.9, 1.6), color: tint(k), shrink: true, fade: 1 });
    }
    for (let k = 0; k < slides; k++) {
      fx.emit({ kind: 'square', x: tip.x + out(k) * (own.beside + 0.8 + 0.9 * (k % 3)) * S, y: tip.y + (k / slides - 0.6) * 4 * s, vy: rand(2, 8) * s, g: rand(30, 60) * s, life: rand(0.8, 1) * own.bursts, size: rand(1, 1.7), color: tint(k + 1), fade: 1 });
    }
  }

  return { notice, thrower: () => (out && isCurrent(out) ? out.me : null), thrown: () => n };
}

// Got you! It points at it, on that side, and bounces with laughter, rocking to and fro, and looks at it all the while (`g`: a token that sees to that).
export async function laughsAt(g, dir, { laughs, rocks, looks }) {
  const { me } = g, p = me.pose, arm = dir > 0 ? 'armR' : 'armL';
  p[arm] = 'reach';
  pulse(me, 'stretch');
  for (let k = 0; k < laughs; k++) {
    const high = 3 * me.s * (1 - k / (laughs + 1)), over = (k % 2 ? 1 : -1) * dir * rocks;
    await animate(220, g, t => { tilts(me, over * Math.sin(Math.PI * t)); me.jump += 4 * high * t * (1 - t); });
    pulse(me, 'squash');
  }
  tilts(me, 0);
  p[arm] = 'side';
  await wait(looks / 2, g);
}
// Missed. It looks where that went (`watch`: a token that sees to it), puts its arms out, oh well, and lets them sink again, and its head.
export async function ohWell(g, watch, looks) {
  const { me } = g, p = me.pose;
  await wait(looks * 0.8, watch);
  Object.assign(p, { armL: 'reach', armR: 'reach', eyes: 'closed' });
  await animate(180, g, t => { me.jump = 0.8 * me.s * easeOut(t); });
  await wait(260, g);
  Object.assign(p, { armL: 'side', armR: 'side', eyes: 'down' });
  me.jump = 0;
  setShape(me, 'squash', 'front');
  await wait(looks * 0.8, g);
  setShape(me, 'normal', 'front');
  await wait(160, g);
}
