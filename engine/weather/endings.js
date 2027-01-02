// What becomes of a snowball that somebody made for the person, and that nobody took (offers.js, throwback.js). It never lies about: whoever has it has an idea what else it is good for. First one look at the pointer and a small sigh, with the
// ball still in its hand, then the idea, and off it goes, the first of these that can be:
//
//   at somebody     it throws it at one of the others, who may throw one back (throws.js, and by its rules, only that the way comes no nearer to the pointer than the ball was in its hand)
//   a snowman       nobody is there for that, nor to build one with: it puts the ball down into the snow, pats it in and builds one of the heap (building.js), away from the pointer
//   on its own head up it goes, and down on whoever threw it (the second half of what the Snowman does alone: practise in abilities/snowballfight.js)
//   nothing         no room, less motion, the host holds everybody still, or it may play in the snow no more: it crumbles in its hands
//
// Everybody does that with what it has: with the arm that holds the ball, or, without hands or as small as the ball, with a kick. The ball is the one that was held out, as large, and in the same place in the frame before and after:
// ball.js gives it away (`gives`), and from then on it is one of this run's own, that nobody can take. Whatever interrupts this, it bursts where it is, and always it gives back just the snow it was made of. The numbers are `endings` in snow.js.
import { admit, effect, env, animate, clamp, easeInOut, easeOut, isCurrent, lerp, pick, rand, wait, Cancelled, stoppable } from '../core.js';
import { baseOf, cast, handPoint, idleIsHeld, pulse, setShape } from '../companion.js';
import { armsKind } from '../arms.js';
import { can } from '../catalog.js';
import { eyesOn } from '../pointer-moves.js';
import { pointerAt } from '../pointer.js';
import * as fx from '../particles.js';
import * as world from '../world.js';
import { props } from '../stage.js';
import { placeOn } from '../abilities/footing.js';
import { SNOW } from '../abilities/snowball.js';
import { kickHop, leanBack, middleOf, onHead, ontoItself, tossOf } from '../abilities/snowballfight.js';
import { createBallLook } from './balllook.js';
import { drops, tilts, yardOn } from './fight.js';
import { snowOn } from './hits.js';
import { enough, friendFor } from './moves.js';
import { laugh } from './reactions.js';
import { HALF } from './teasing.js';

const OUT = Math.PI / 2, UP = Math.PI, IN = -0.8;          // an arm held out, up, and in front of its middle (radians)

// `throws`: throws.js. builds(me, far): how this one would build a snowman now, alone and where it stands, as a script for its run token, or null; far(x1, x2): whether that stretch of its edge is clear of the pointer. on(): there is snow, and there may
// be snowballs. less(): whether there is to be less motion.
export function createEndings({ kind, throws, builds, on = () => true, less = () => false }) {
  const own = kind.endings, look = createBallLook(kind);
  const seen = { somebody: 0, snowman: 0, itself: 0, crumbled: 0, burst: 0 };      // (to look at)
  let at = null;                                           // whoever is at it now (their run's token)

  // It has this ball, { x, y, r, angle, units }, on that side: in that hand, where that is at inHand(), or (`low`) beside its feet.
  async function ends(g, { x, y, r, angle, units }, { side, low, inHand }) {
    const { me } = g, p = me.pose, yard = yardOn(baseOf(me.anchor)), hand = side > 0 ? 'R' : 'L', R = r * env.S;
    const ball = { kind: 'snowball', gift: true, owner: me, x, y, r, angle, units, held: null, alpha: 1, sky: world.ceiling() ?? 0, ground: Infinity };
    let was = { x, y };
    const inIts = () => (me.anchor ? was = inHand() : was);      // (where it was, once its surface is gone: this run is about to end)
    ball.held = low ? placeOn(yard.ledge, x, y) : inIts;
    ball.drawFront = now => { if (ball.held) Object.assign(ball, ball.held()); look(ball.r, now, ball); };
    const p0 = pointerAt(), it = { g: stoppable(g, () => !on()), whole: g, me, yard, ball, side, low, hand, arm: 'arm' + hand, block: armsKind((me.look?.design || me.design).body) === 'block', inIts, up: 0, back: 0, R, keeps: p0 ? Math.hypot(x - p0.x, y - p0.y) : Infinity };
    at = g;
    yard.balls.add(ball); props.add(ball);
    me.rotAround = 'feet';
    try {
      const still = less() || idleIsHeld() || !can(me, 'weather');
      await sighs(it, still);
      if (still || !(await atSomebody(it) || await asSnowman(it) || await onItself(it))) await crumbles(it);
    } catch (e) {
      if (!(e instanceof Cancelled) || !isCurrent(g)) throw e;      // (no snow, no snowballs: that's all)
    } finally {
      if (at === g) at = null;
      for (const one of yard.balls) { seen.burst++; drops(yard, one, { power: powerOf(it) }); }
      Object.assign(p, { armsFront: false, armL: 'side', armR: 'side', eyes: 'center', grip: null, blink: false });
      Object.assign(me, { rot: 0, jump: 0 });
      if (isCurrent(g)) setShape(me, 'normal', 'front');
    }
  }
  const powerOf = ({ R, me }) => clamp(R / (HALF * me.s), 0.8, 1.7);

  // ---------- nobody wants it ----------
  // Not for you? It looks at them once more, and sinks a little, eyes shut.
  async function sighs({ g, me, side }, still) {
    const p = me.pose, q = pointerAt();
    if (q) eyesOn(me, q); else p.eyes = side > 0 ? 'right' : 'left';
    await wait(own.looks, g);
    p.eyes = 'closed';
    if (!still) setShape(me, 'squash', 'front');
    await wait(own.sinks, g);
    p.eyes = 'down';
    setShape(me, 'normal', 'front');
    await wait(own.sinks / 2, g);
  }
  // Oh! And its eyes are on what it is about to do.
  async function idea({ g, me }, sees) {
    me.pose.eyes = 'wide';
    pulse(me, 'stretch');
    await wait(own.idea, g);
    sees();
    await wait(own.sees, g);
  }

  // Up with the ball on that hand from wherever that is (`up`: how far it has come, 0 to 1), over the head, leaning back by `leans`. (Neither of it any further where that brings the ball nearer to the pointer than it was held out.)
  const high = ({ me, hand, R }) => { const h = handPoint(me, hand); return { x: h.x, y: h.y - 0.7 * R }; };
  async function raises(it, g, ms, dir = 0) {
    const { me, ball, arm, block, inIts, keeps } = it, p = me.pose;
    let { up } = it, last = 0, back = 0;                 // (it may be up there already, and whoever that was for is gone)
    ball.held = () => { const a = inIts(), b = high(it), k = easeInOut(up); return { x: lerp(a.x, b.x, k), y: lerp(a.y, b.y, k) }; };
    const near = () => { const q = pointerAt(), b = ball.held(); return !!q && Math.hypot(b.x - q.x, b.y - q.y) < keeps - 0.5; };
    await animate(ms, g, t => {
      if (dir) {
        const rot = -dir * own.leans * easeOut(t);
        tilts(me, rot);
        if (near()) tilts(me, back); else back = rot;
      }
      if (!near()) up = Math.min(1, up + t - last);
      last = t;
      it.up = up; it.back = back;
      p[arm] = armUp(it);
    });
  }
  const armUp = ({ block, up }) => (block ? lerp(OUT, UP, easeInOut(up)) : up > 0.5 ? 'up' : 'hold');
  // And that arm down again after it, on its side or across its body.
  function lowers({ me, arm, block, up }, t, across = false) {
    const p = me.pose, from = lerp(OUT, UP, easeInOut(up));
    if (!block) { p[arm] = t < 0.5 ? 'hold' : 'side'; return; }
    p.armsFront = across && t < 0.8;
    p[arm] = t >= 1 ? 'side' : across ? (t < 0.5 ? lerp(-from, IN, easeOut(t / 0.5)) : lerp(IN, 0, easeInOut((t - 0.5) / 0.5))) : lerp(from, 0, easeOut(t));
  }

  // ---------- at somebody ----------
  async function atSomebody(it) {
    const { g, whole, me, yard, ball, side, low } = it, o = throws.goalFor(me, ball, it);
    if (!o || !admit(me, 'throw', [o])) return false;
    await idea(it, () => eyesOn(me, middleOf(o)));
    const dir = low ? side : Math.sign(o.x - me.x) || side, across = dir !== side;
    const goes = await throws.passes(whole, g, yard, ball, o, {
      dir, keeps: it.keeps,
      // Back as far as it goes, and a moment longer: here it comes.
      async winds(g) {
        if (low) await leanBack(g, dir, own.winds, own.leans, tilts); else await raises(it, g, own.winds, dir);
        await wait(own.stays, g);
      },
      async swings(g) {
        if (low) { await kickHop(g, dir, own.leans, tilts); return; }
        const back = it.back * -dir, over = own.leans * own.follows;
        pulse(me, 'stretch');
        await animate(own.swings, g, t => {
          lowers(it, Math.min(1, t / 0.6), across);
          tilts(me, dir * (t < 0.3 ? lerp(-back, over, easeOut(t / 0.3)) : over * (1 - easeInOut((t - 0.3) / 0.7))));
        });
        tilts(me, 0);
      },
      // No way there any more: it still has it.
      async rests(g) { const from = me.rot; await animate(own.winds / 2, g, t => { tilts(me, from * (1 - easeOut(t))); }); tilts(me, 0); },
    });
    if (goes) seen.somebody++;
    return goes;
  }

  // ---------- a snowman ----------
  // Whether a stretch of its edge is clear of the pointer, however high that is over it.
  const clearOf = ({ me }) => (x1, x2) => { const q = pointerAt(), far = kind.up.beside * env.S, high = kind.up.tall * env.S; return !q || q.x < x1 - far || q.x > x2 + far || q.y < me.y - high - far || q.y > me.y + far; };
  async function asSnowman(it) {
    const { g, whole, me, side } = it, far = clearOf(it);
    if (friendFor(me) || !builds(me, far) || !effect(me, 'snowman')) return false;
    await idea(it, () => { me.pose.eyes = side > 0 ? 'right' : 'left'; });
    await patsIn(it);
    seen.snowman++;
    const script = builds(me, far);
    if (script && await script(whole)) enough(me); else await wait(own.sees, g);
    return true;
  }
  // Down with it beside its feet, and into the snow it goes, a pat at a time: with its hand, or with its whole side.
  async function patsIn(it) {
    const { g, me, yard, ball, side, low, arm, block, R } = it, p = me.pose, { S } = env, ground = me.y, top = () => ground - yard.top(ball.x), from = ball.held();
    const to = placeOn(yard.ledge, low ? from.x : me.x + side * (me.shape.bw / 2 + 1) * me.s + side * R * 0.8, Math.max(from.y, top() - 0.6 * R)), start = placeOn(yard.ledge, from.x, from.y);
    let k = 0, deep = 0;
    ball.held = () => { const a = start(), b = to(); return { x: lerp(a.x, b.x, k), y: lerp(a.y, b.y, k * k) + deep * 1.5 * R }; };
    if (!low) {
      const was = armUp(it);
      p.eyes = 'down';
      await animate(own.puts, g, t => { k = easeInOut(t); if (block) p[arm] = lerp(was, 0.5, k); });
      if (!block) p[arm] = 'side';
    } else k = 1;
    snows(it, 3);
    p.eyes = side > 0 ? 'right' : 'left';
    for (let n = 0; n < own.pats; n++) {
      const was = deep;
      await animate(own.pat, g, t => {
        const hit = Math.sin(Math.PI * t);
        if (block && !low) p[arm] = 0.5 + 0.7 * (1 - hit);
        tilts(me, side * (low || !block ? 0.12 : 0.05) * hit);
        ball.ground = to().y + 0.6 * R;                    // (what of it is in the snow isn't seen)
        deep = lerp(was, (n + 1) / own.pats, easeOut(clamp(2 * t, 0, 1)));
        ball.angle += side * 0.02 * hit;
      });
      snows(it, 3);
    }
    tilts(me, 0);
    if (!low) p[arm] = 'side';
    yard.balls.delete(ball); props.delete(ball);
    yard.puts(ball.x, ball.units);
    await wait(own.pat, g);
  }
  // Some of it jumps up there.
  function snows({ me: { s }, ball: { x }, yard, me }, n) {
    for (let k = 0; k < n; k++) fx.emit({ kind: 'square', x: x + rand(-3, 3) * s, y: me.y - yard.top(x), vx: rand(-7, 7) * s, vy: -rand(4, 10) * s, g: 60 * s, life: rand(260, 420), size: rand(0.5, 0.9), color: pick(SNOW), fade: 1 });
  }

  // ---------- on its own head ----------
  const isNear = (x, y, R) => { const q = pointerAt(); return !!q && Math.hypot(x - q.x, y - q.y) < own.clear * env.S + R; };
  // Whether there is room for that: under the top of the screen, and never close to the pointer.
  function roomOver({ me, ball, side, low, R }) {
    const head = onHead(me), from = low ? ball : { x: me.x + side * (me.shape.bw / 2 + 1) * me.s, y: head.y }, { high: up } = tossOf(me, low), top = world.ceiling() ?? 0;
    for (let t = 0; t <= 1; t += 0.05) {
      const x = lerp(from.x, head.x, t), y = lerp(from.y, head.y - 0.6 * R, t) - 4 * up * me.s * t * (1 - t);
      if (y - R < top || (t > 0 && isNear(x, y, R))) return false;
    }
    return true;
  }
  async function onItself(it) {
    if (!roomOver(it) || !admit(it.me, 'snowball')) return false;
    const { g, whole, me, yard, ball, side, low, R } = it, p = me.pose;
    await idea(it, () => { p.eyes = 'up'; });
    // (The pointer comes into its way: it falls apart there.)
    const free = stoppable(g, () => ball.held === false && isNear(ball.x, ball.y, R));
    if (!low) {
      pulse(me, 'squash');
      await raises(it, free, own.winds);
      p.eyes = 'up';
      await wait(own.stays, free);
      Object.assign(ball, ball.held());
      pulse(me, 'stretch');
    }
    let on = null;
    try {
      await ontoItself(free, ball, { low, side, R, async lands() {
        // Oh! And there it sits, on its own head.
        yard.balls.delete(ball); yard.puts(me.x, ball.units);
        on = snowOn(me, kind, () => cast);
        on.add(ball.x, ball.y, 2 * ball.r);
        seen.itself++;
        Object.assign(p, { armL: 'side', armR: 'side', eyes: 'wide' });
        pulse(me, 'squash');
        await wait(own.surprised, g);
        on.off(own.surprised);
      } });
      await laugh(g);
    } finally { if (!isCurrent(whole)) on?.off(0); }
    return true;
  }

  // ---------- nothing ----------
  // It crumbles in its hands, or where it lies.
  async function crumbles({ g, me, yard, ball, side, low, arm, R }) {
    const p = me.pose, { r } = ball, held = ball.held;
    p.eyes = low ? (side > 0 ? 'right' : 'left') : 'down';
    ball.held = () => { const q = held(); return { x: q.x, y: q.y + 0.7 * (r - ball.r) * env.S }; };
    let n = 0;
    await animate(own.crumbles, g, t => {
      ball.r = lerp(r, 0.3 * r, t);
      for (; n < 12 * t; n++) fx.emit({ kind: 'square', x: ball.x + rand(-0.8, 0.8) * R, y: ball.y + rand(-0.2, 0.6) * R, vx: rand(-3, 3) * me.s, vy: rand(0, 4) * me.s, g: 60 * me.s, life: rand(260, 420), size: rand(0.6, 1.2), color: pick(SNOW), fade: 1 });
    });
    yard.balls.delete(ball); props.delete(ball);
    yard.puts(ball.x, ball.units);
    seen.crumbled++;
    if (!low) p[arm] = 'side';
    await wait(own.sees, g);
  }

  return { ends, isAt: me => at !== null && isCurrent(at) && at.me === me, seen: () => ({ ...seen }) };
}
