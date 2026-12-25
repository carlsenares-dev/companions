// Inside a snowball that was rolled up big: it takes along whom it meets (hits.js), who then goes round and round with it, its head sticking out, until the ball
// bursts. The ball (ball.js) knows a seat, and puts whoever that is for into place in every frame, after the last piece of its way: here is where that place is.
// The reaction itself (`rides`) only sees to the face, and to how it gets out again. The numbers are `riding` in snow.js.
import { env, tick, animate, clamp, lerp, easeOut } from '../core.js';
import { clockNow } from '../clock.js';
import { groundLift, landsOn, onScreen, resetPose, rigOf, setShape, snapShape } from '../companion.js';
import { canSee } from '../clickable.js';
import { fallDown } from '../travel.js';
import { surfaceBelow } from '../world.js';
import { ROUND, TURN, bowled, eyeLine, recovers } from './reactions.js';

// Whether it fits into a ball `wide` pixels across: from its eyes down it's no longer than that, as it stands. (It may be wider: then its sides stick out, too.)
export function fits(me, wide) {
  const standing = { ...me, pose: { ...me.pose }, shape: { ...me.shapes.normal }, view: 'front', gaze: null, jump: 0, bob: 0, sink: 0, moving: true };
  resetPose(standing);
  standing.rig = rigOf(standing, clockNow());
  return (eyeLine(standing) + Math.min(0, lowest(standing, 0))) * me.s <= wide;
}

// How far below its feet's place the lowest of it that can be seen gets, turned by `angle` around that place (its pixels; under 0: it ends above that). What stays
// level in it, a goldfish's bowl of water, is only carried round (drawTurned in companion.js).
function lowest({ rig, look }, angle) {
  const cos = Math.cos(angle), sin = Math.sin(angle), corner = Math.max(0, cos) + Math.max(0, sin), seen = canSee(look, clockNow());
  const level = rig.layers.find(layer => layer.level), still = new Set(level?.px);
  let low = -Infinity;
  for (const q of rig.px) if (seen(q)) low = Math.max(low, still.has(q) ? level.level[0] * sin + level.level[1] * cos + q[1] + 1 - level.level[1] : q[0] * sin + q[1] * cos + corner);
  return low === -Infinity ? 0 : low;
}

// Where its feet are when it's upright all at once and its middle stays where that is: { x, y }, not under what is there, and `ground`, how far down that is.
function upright(me) {
  const { rig, rot, s } = me, middle = (rig.level?.[1] ?? (rig.top + rig.bottom + 1) / 2) * s, x = me.x - middle * Math.sin(rot), y = me.y - me.jump + middle * Math.cos(rot);
  const ground = surfaceBelow(x, y, undefined, undefined, ledge => landsOn(me, ledge)).g.y;
  return { x, y: Math.min(y - middle, ground), ground };
}
const inside = (me, x) => clamp(x, ...onScreen(me, me.s, 0, env.W));

// Who is in the ball, or on the way into it: what its seat knows of a companion.
export function riderOf(me, { riding: { draws } }) {
  let gen = null, begins = 0, from = null, first = null, placed = false;
  const turn = angle => { from ??= angle; return angle - from; };        // (it gets in upright, however far the ball has rolled by then)
  // Its feet from the middle of a ball of R pixels: with its eyes on the rim, its top pointing away from there.
  const down = R => eyeLine(me) * me.s - R;
  return {
    // The run it's in from now on. And whether that is still this companion's.
    runs() { gen = me.gen; },
    current: () => gen === null || gen === me.gen,
    // It stands there in the shape it has in there, and is in from the next frame on.
    sits() { gen = me.gen; begins = clockNow(); first = { x: me.x, y: me.y }; },
    // How far under the middle of a ball turned so far it gets, as it looks in this frame: wings that open go deeper.
    reaches(angle, R) { const a = turn(angle); me.rig = rigOf(me, clockNow()); return down(R) * Math.cos(a) + lowest(me, a) * me.s; },
    // Into its place in a ball that is shown there. It gets there in a few frames, and turning meanwhile its feet, however wide apart, don't go into what it stood on.
    put({ x, y, R, angle }) {
      const a = turn(angle), d = down(R), k = easeOut(Math.min(1, (clockNow() - begins) / draws));
      const goal = { x: x - d * Math.sin(a), y: y + d * Math.cos(a) };
      // (Not where the ball goes down over an edge with it.)
      const least = k < 1 && goal.y <= first.y ? first.y - Math.max(0, lowest(me, a) - lowest(me, 0)) * me.s : Infinity;
      Object.assign(me, { rot: a % TURN, rotAround: 'feet', jump: 0, bob: 0, sink: 0, x: lerp(first.x, goal.x, k), y: Math.min(lerp(first.y, goal.y, k), least) });
      placed = true;
    },
    // The ball doesn't have it any more. Cut short it's upright at once, for whatever begins now.
    lets() { const was = placed; placed = false; return was; },
    out() { if (this.lets()) { const at = upright(me); Object.assign(me, { x: inside(me, at.x), y: at.y, rot: 0, rotAround: 'feet', jump: 0 }); } },
  };
}

// The reaction. `it` as in reactions.js, with its seat in the ball, `rider` (riderOf) and leaves(): it isn't in there any more. When it hung or was in the air, or the ball is gone by now
// or lies there, it's bowled over like anybody else.
export async function rides(g, it) {
  const { me } = g, { contact, seat, rider, leaves, kind: { riding: { wide, rights } } } = it, p = me.pose;
  if (contact.inAir || contact.hanging || !seat.take(rider)) { leaves(); return bowled(g, it); }
  resetPose(me); setShape(me, 'normal', 'front'); snapShape(me);
  Object.assign(p, { eyes: 'wide', armL: 'up', armR: 'up' });
  Object.assign(me, { moving: true, anchor: null, along: null, dest: null });
  me.rig = rigOf(me, clockNow());
  rider.sits();
  for (const from = clockNow(); seat.holds(rider);) {
    await tick(g);
    const now = clockNow();
    p.eyes = Math.cos(me.rot) < -0.5 ? 'closed' : now - from < wide ? 'wide' : ROUND[Math.floor((now - from) / 130) % 4];
  }
  leaves();
  if (rider.lets()) await getsUp(g, rights);
  Object.assign(p, { eyes: 'wide', armL: 'side', armR: 'side' });
  await fallDown(g);
  await recovers(g, it);
}

// The ball is gone from around it: it turns upright where it is, the short way, never into the ground.
async function getsUp(g, ms) {
  const { me } = g, { x, y, ground } = upright(me), from = Math.atan2(Math.sin(me.rot), Math.cos(me.rot)), to = inside(me, x);
  Object.assign(me, { rotAround: 'center', x, y, jump: 0 });
  await animate(ms, g, t => {
    me.rot = from * (1 - easeOut(t)); me.x = lerp(x, to, t);
    me.jump = Math.max(0, groundLift(me, me.rot) * me.s - (ground - y));
  });
  Object.assign(me, { rot: 0, rotAround: 'feet', jump: 0 });
}
