// Inside a snowball that was rolled up big, or a middle one that caught somebody and has a way to go: it takes along whom it meets (hits.js), who then goes round and round in it, their face in an opening of it, their hands and
// feet out at its rim, until the ball bursts. A large one takes up to three. (One without a way to go: stuck.js.) The ball (ball.js) knows their seats, and puts whoever those are for into place in every frame, after the last piece
// of its way: here is where that place is, and inside.js says how they sit there. The reaction itself (`rides`) only sees to the eyes and the arms, and to how it gets out again. The numbers are `riding` and `inside` in snow.js.
import { env, tick, animate, clamp, lerp, easeInOut, easeOut } from '../core.js';
import { clockNow } from '../clock.js';
import { groundLift, landsOn, onScreen, resetPose, rigOf, setShape, snapShape } from '../companion.js';
import { canSee } from '../clickable.js';
import { fallDown } from '../travel.js';
import { surfaceBelow } from '../world.js';
import { armsOut, drawLumps, drawOpening, insideOf, limbsOf, middleOf } from './inside.js';
import { ROUND, TURN, bowled, recovers } from './reactions.js';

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
export function riderOf(me, kind) {
  const { riding: { draws, shifts, raises }, inside: { sticks, opens } } = kind, it = insideOf(me, kind);
  let gen = null, begins = 0, from = null, first = null, placed = false, limbs = null, raised = clockNow();
  const up = { L: 0, R: 0 }, goal = { L: 0, R: 0 };
  // How far it is turned against the ball, and how near to the rim with its face (0: it has the ball for itself), and since when it goes from one such place to another.
  let place = null;
  const seat = () => {
    const t = easeInOut(clamp((clockNow() - place.since) / shifts, 0, 1));
    return { turned: lerp(place.was.turned, place.to.turned, t), out: lerp(place.was.out, place.to.out, t) };
  };
  const turn = angle => { from ??= angle; place ??= { since: -Infinity, was: { turned: 0, out: 0 }, to: { turned: 0, out: 0 } }; return angle - from + seat().turned; };        // (it gets in upright, however far the ball has rolled by then)
  // What of it is in the middle of a ball of R pixels, its limbs held for that.
  function sits(R, gives = 0) {
    const { out } = seat(), its = R / me.s, middle = middleOf(it, its, out, gives / me.s);
    limbs = limbsOf(me, it, middle, its, { out: sticks, gives: gives / me.s, legs: out < 0.02 });
    // (They come out as it gets to its place.)
    const { apart } = limbs, there = comes();
    me.pose.apart = there < 1 ? { L: Math.round(apart.L * there), R: Math.round(apart.R * there), legs: Math.round(apart.legs * there) } : apart;
    const now = clockNow(), by = (now - raised) / raises;
    raised = now;
    for (const k of ['L', 'R']) up[k] += clamp(goal[k] - up[k], -by, by);
    armsOut(me.pose, limbs, up, there);
    return middle;
  }
  const comes = () => easeOut(clamp((clockNow() - begins) / draws, 0, 1));
  const apart = () => { me.pose.apart = null; limbs = null; };
  return {
    me, it,
    // The run it's in from now on. And whether that is still this companion's.
    runs() { gen = me.gen; },
    current: () => gen === null || gen === me.gen,
    // It stands there in the shape it has in there, and is in from the next frame on. (`upright`: how far the ball has turned when it is upright in there, else as far as it has then.)
    sits(upright = null) { gen = me.gen; begins = clockNow(); first = { x: me.x, y: me.y, low: me.y + Math.min(0, lowest(me, 0)) * me.s }; from = upright; },
    // To which side its head is with the ball turned like that (radians, 0: up). And it goes over to another, to share the ball or to have it for itself again (`out`: 1 or 0); `now`: at once, it only gets in.
    side: turn,
    goes(angle, side, out, now = false) {
      const at = turn(angle), was = seat(), by = Math.atan2(Math.sin(side - at), Math.cos(side - at)), to = { turned: was.turned + by, out };
      place = { since: now ? -Infinity : clockNow(), was: now ? to : was, to };
    },
    // Its arms: how far each is raised (0 to 1); they get there in a moment.
    raises(L, R) { Object.assign(goal, { L, R }); },
    // How far under the middle of a ball turned so far it gets, as it looks in this frame: wings that open go deeper. (`gives`: the ball is pressed down by so much, and its feet go back into it.)
    reaches(angle, R, gives = 0) {
      const a = turn(angle), { x, y } = sits(R, gives);
      me.rig = rigOf(me, clockNow());
      return (lowest(me, a) - x * Math.sin(a) - y * Math.cos(a)) * me.s;
    },
    // Into its place in a ball that is shown there. It gets there in a few frames.
    put({ x, y, R, angle, gives = 0 }) {
      const a = turn(angle), at = sits(R, gives), cos = Math.cos(a), sin = Math.sin(a), k = comes();
      const place = { x: x - (at.x * cos - at.y * sin) * me.s, y: y - (at.x * sin + at.y * cos) * me.s };
      // (On its way there it never gets lower than what it stood on, or than it will be: its feet come out meanwhile.)
      const low = k < 1 ? lowest(me, a) * me.s : 0, y1 = k < 1 ? Math.min(lerp(first.y, place.y, k), Math.max(first.low, place.y + low) - low) : place.y;
      Object.assign(me, { rot: a % TURN, rotAround: 'feet', jump: 0, bob: 0, sink: 0, x: lerp(first.x, place.x, k), y: y1 });
      placed = true;
    },
    // What of the ball shows it: the snow up against what comes out of it, behind the ball, and its face, in front.
    behind(ball) { if (placed && limbs) drawLumps(me, limbs.lumps, ball, kind); },
    shows(ball, now) { if (placed) drawOpening(me, it, now, ball, this.opened(), kind); },
    // Where the ball cracks, beside its face, on the side with more snow: how far from its middle, as a share of its radius of R pixels.
    splits(R) {
      const { x } = middleOf(it, R / me.s, 0), { face } = it, to = Math.abs(face.x - x) < 0.6 ? (it.seed % 2 ? 1 : -1) : Math.sign(x - face.x);
      return clamp((face.x - x + to * (face.wide + 0.7)) * me.s / R, -0.5, 0.5);
    },
    // How far the opening round its face is open: that comes last as it gets in.
    opened: () => easeOut(clamp((clockNow() - begins - opens.from) / opens.within, 0, 1)),
    // The ball is gone, in the middle of a frame: its hands and feet are where they belong at once.
    bare: apart,
    // The ball doesn't have it any more. Cut short it's upright at once, for whatever begins now.
    lets() { const was = placed; placed = false; if (was || limbs) { apart(); me.rig = rigOf(me, clockNow()); } return was; },
    out() { if (this.lets()) { const at = upright(me); Object.assign(me, { x: inside(me, at.x), y: at.y, rot: 0, rotAround: 'feet', jump: 0 }); } },
  };
}

// Into its seat. Whether it is in there now: when it hung or was in the air, or the ball is gone by now or lies there, it isn't.
export function getsIn(me, { contact, seat, rider, leaves }, upright) {
  if (contact.inAir || contact.hanging || !seat.take(rider)) { leaves(); return false; }
  resetPose(me); setShape(me, 'normal', 'front'); snapShape(me);
  me.pose.eyes = 'closed';
  Object.assign(me, { moving: true, anchor: null, along: null, dest: null });
  me.rig = rigOf(me, clockNow());
  rider.sits(upright);
  seat.settles(rider);
  return true;
}

// The reaction. `it` as in reactions.js, with its seat in the ball, `rider` (riderOf) and leaves(): it isn't in there any more. Who doesn't get in is bowled over like anybody else.
// (The ball lets everybody out long before `lasts`, but it may be gone without a word: when the weather has failed.)
export async function rides(g, it) {
  const { me } = g, { seat, rider, leaves, kind: { riding: { wide, rights, kicks }, caught: { lasts } } } = it, p = me.pose;
  if (!getsIn(me, it)) return bowled(g, it);
  // Its arms and legs go on without anything to hold on to.
  p.legs = rider.it.legs;
  for (const from = clockNow(); seat.holds(rider) && clockNow() - from < lasts.rolling;) {
    await tick(g);
    const now = clockNow(), waves = Math.sin((now - from) / kicks * Math.PI);
    p.eyes = rider.opened() < 1 ? 'closed' : now - from < wide ? 'wide' : ROUND[Math.floor((now - from) / 130) % 4];
    rider.raises(0.5 + 0.5 * waves, 0.5 - 0.5 * waves);
  }
  leaves();
  if (rider.lets()) await getsUp(g, rights);
  Object.assign(p, { eyes: 'wide', armL: 'side', armR: 'side', legs: 'stand' });
  await fallDown(g);
  await recovers(g, it);
}

// The ball is gone from around it: it turns upright where it is, the short way, never into the ground.
export async function getsUp(g, ms) {
  const { me } = g, { x, y, ground } = upright(me), from = Math.atan2(Math.sin(me.rot), Math.cos(me.rot)), to = inside(me, x);
  Object.assign(me, { rotAround: 'center', x, y, jump: 0 });
  await animate(ms, g, t => {
    me.rot = from * (1 - easeOut(t)); me.x = lerp(x, to, t);
    me.jump = Math.max(0, groundLift(me, me.rot) * me.s - (ground - y));
  });
  Object.assign(me, { rot: 0, rotAround: 'feet', jump: 0 });
}
