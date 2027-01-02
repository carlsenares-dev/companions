// How a companion takes it that something of the weather hits it, for any body: with humor, and never for long. Each is a reaction for the
// runtime's `strike` (hits.js and bury.js start them; two more are in ride.js and stuck.js) and hears of `it`: { kind, contact: how it was at the touch, dir: to which
// side it goes (1 right, -1 left), off(ms): the snow on it comes off, ducks: that this is once too often, back(g): it may throw one back, once it stands
// upright on something again, stands(): from here on it does }. All it changes on its companion are things
// the runtime puts back by itself, so there is no `finally` here. Where the host holds everybody still (holdIdle) nobody turns or jumps. What the system
// says about motion doesn't count: whoever throws a ball wants to see what it does.
import { env, wait, tick, animate, chance, clamp, lerp, easeOut, easeInOut } from '../core.js';
import { clockNow } from '../clock.js';
import { hooks } from '../hooks.js';
import { applyRest, arrive, baseOf, groundLift, hoverBob, idleIsHeld, isRound, pointOf, pulse, reachOf, setShape, snapShape, spanOf, spotPoint, standHere } from '../companion.js';
import { fallDown } from '../travel.js';
import { FLOOR } from '../world.js';
import { keepsStill } from '../activity.js';
import { floats, restingX } from '../abilities/anybody.js';
import { everyFrame, footing } from '../abilities/footing.js';
import { dizzy } from '../abilities/ballroll.js';
import { shake } from '../abilities/snowdive.js';
import { tipOver } from '../abilities/topple.js';
import { turnDown } from '../abilities/hang.js';
import { SNOW_WEATHER } from './snow.js';

export const TURN = 2 * Math.PI, ROUND = ['left', 'up', 'right', 'down'];
const EYES = { pupil: 2, block: 1, notch: 1, none: 2 };   // how tall its eyes are, by their style (engine/rig.js), its pixels
const hangs = me => me.anchor?.rest === 'hang', aloft = me => me.anchor?.ledge.kind === 'air';
const lookBack = dir => (dir > 0 ? 'left' : 'right');      // to where that came from
const upright = me => Object.assign(me, { rot: 0, rotAround: 'feet', jump: 0 });

// Turned by `a` around its middle, its lowest side on the ground; one that floats goes no lower than it does upright.
function turned(me, a) {
  const lift = groundLift(me, a);
  Object.assign(me, { rotAround: 'center', rot: a, jump: (floats(me) || aloft(me) ? Math.max(0, lift) : lift) * me.s });
}
// How far it can go along what it stands on, of `d` pixels on the screen.
function room(me, d) {
  // Even a narrow body needs the screen clearance checked by visibleOn at rest.
  const half = Math.min(8 * me.s, env.W / 2);
  const way = restingX(me, baseOf(me.anchor), clamp(me.x + d, half, env.W - half)) - me.x;
  return way * d > 0 ? way : 0;
}
// Pushed along by so much while something else goes on.
function pushed(g, way, ms) {
  const foot = footing(g.me);
  animate(ms, g, t => foot.by(way * easeOut(t))).catch(() => {});
}

// ---------- a small one ----------
// Its eyes shut it's pushed over a little, looks who that was, and shakes the snow off. Whether it sits, leans or stands, it stays there.
export async function flinches(g, it) {
  const { me } = g, { dir, off, kind: { reacting: { tilt, hop, jolt, looks, shakes, laughs } } } = it, p = me.pose, still = idleIsHeld();
  if (!me.anchor) await fallDown(g);                       // (what it sat in is gone)
  const place = me.anchor, base = me.rot;
  Object.assign(p, { eyes: 'closed', armL: 'up', armR: 'up' });
  if (still) await wait(jolt, g);
  else {
    pulse(me, me.view === 'side' ? 'sideSquash' : 'squash');
    await animate(jolt, g, t => { const k = Math.sin(Math.PI * Math.sqrt(t)); me.rot = base + dir * tilt * k; me.jump = hop * me.s * k; });
    Object.assign(me, { rot: base, jump: 0 });
  }
  Object.assign(p, { armL: 'side', armR: 'side', eyes: 'wide' });
  await wait(looks * 0.4, g);
  p.eyes = lookBack(dir);
  await wait(looks * 0.6, g);
  off(shakes);
  p.eyes = 'closed';
  if (still) await wait(shakes, g);
  else await shake(g, shakes, base);
  p.eyes = 'center';
  if (!still && !keepsStill(me) && chance(laughs)) await laugh(g);
  if (me.anchor === place) applyRest(me, place);
  await goesOn(g, it);
}

// Two quick little hops, its eyes shut.
export async function laugh(g) {
  const { me } = g, p = me.pose;
  p.eyes = 'closed';
  await animate(520, g, t => { me.jump = Math.abs(Math.sin(t * TURN)) * 1.6 * me.s; });
  me.jump = 0; p.eyes = 'center';
}

// Hanging it swings, and goes on hanging there: by its feet, or upright (by its arms, or stuck on), those as they hold on.
export async function swings(g, it) {
  const { me } = g, { dir, off, kind: { reacting: { swing, swings: times, swinging } } } = it, p = me.pose, still = idleIsHeld(), { rot } = me, over = Math.cos(rot) < 0;
  p.eyes = 'closed';
  if (over) p.armL = p.armR = 'up';
  if (still) await wait(swinging / 4, g);
  else await animate(swinging, g, t => {
    me.rot = rot - dir * swing * Math.sin(t * times * TURN) * (1 - t);        // (the end of it that is down there goes to that side)
    p.eyes = t < 0.12 ? 'closed' : t < 0.4 ? 'wide' : lookBack(dir);
  });
  me.rot = rot;
  if (over) p.armL = p.armR = 'side';
  off();
}

// ---------- a middle one ----------
// Bowled over: off the edge if it's next to one, else down where it is. In the air it goes head over heels and comes down.
export async function bowled(g, it) {
  const { me } = g, { dir, contact, kind: { hits: { edge }, reacting: { lets, far } } } = it, p = me.pose, still = idleIsHeld();
  Object.assign(p, { eyes: 'wide', armL: 'up', armR: 'up' });
  const falls = hangs(me) || contact.inAir;
  if (hangs(me)) await turnDown(g, dir, lets);
  else if (contact.inAir && !still) await somersault(g, it, me.x + dir * far * me.s);
  if (falls || !me.anchor) await fallDown(g);              // (or it slept in a bed, which is gone)
  if (!falls) {
    if (still) return flinches(g, it);
    standHere(me); setShape(me, 'normal', 'front'); snapShape(me);
    const out = beyondEdge(me, dir, edge);
    if (out !== null) { await somersault(g, it, out); await notices(g, it); await fallDown(g); }
    else if (floats(me) || aloft(me)) await turnsOver(g, it);
    else await (rolls(g, it) ?? topples(g, it));
  }
  await recovers(g, it);
}
// Upright on something again it's dizzy, and the snow comes off. Now and then it laughs about it, and it may throw one back.
export async function recovers(g, it) {
  const { me } = g, { off, kind: { reacting: { dizzy: ms, laughs } } } = it, p = me.pose, still = idleIsHeld(), from = clockNow();
  off();
  if (still) await wait(ms / 2, g);
  else await dizzy(everyFrame(g, () => { p.eyes = ROUND[Math.floor((clockNow() - from) / 130) % 4]; }), ms);
  p.eyes = 'center';
  if (!still && !keepsStill(me) && chance(laughs)) await laugh(g);
  if (me.anchor) applyRest(me, me.anchor);
  await goesOn(g, it);
}
// Or it isn't dizzy at all, and only shakes itself.
export async function shakesOff(g, it, ms) {
  const { me } = g, p = me.pose;
  it.off(ms);
  p.eyes = 'closed';
  if (idleIsHeld()) await wait(ms, g); else await shake(g, ms);
  p.eyes = 'center';
  if (me.anchor) applyRest(me, me.anchor);
  await goesOn(g, it);
}

// Where it is when it's all past the edge on that side, or null: there is none near, or beyond it the screen ends.
function beyondEdge(me, dir, edge) {
  const base = baseOf(me.anchor), q = base.geom(), half = me.shape.bw / 2 * me.s, end = dir > 0 ? q?.x2 : q?.x1;
  if (!q || base === FLOOR || aloft(me) || dir * (end - me.x) - half > edge * env.S) return null;
  const x = end + dir * (half + 2 * me.s), wide = reachOf(me) * me.s;
  return x < wide || x > env.W - wide ? null : x;
}

// Over onto its side, and up again; onto its back when it would stand on its nose there (a wide one, or one drawn from the side).
async function topples(g, { dir, kind: { reacting: { tips, slides, lies, rises } } }) {
  const { me } = g, [left, right] = spanOf(me), onItsBack = me.design.body.faces || right - left > 1.2 * (me.shape.bh + me.shape.leg);
  pushed(g, room(me, dir * slides * me.s), 1.5 * tips);
  await tipOver(g, dir, tips, onItsBack ? Math.PI : Math.PI / 2);
  await lying(g, lies);
  const from = me.rot;
  await animate(rises, g, t => turned(me, from * (1 - easeInOut(t))));
  upright(me);
}
// It lies there with its legs in the air: kicking, then not, then it blinks.
async function lying(g, ms) {
  const p = g.me.pose;
  Object.assign(p, { eyes: 'closed', legs: 'kick', armL: 'up', armR: 'up' });
  await wait(ms * 0.45, g);
  Object.assign(p, { eyes: 'wide', legs: 'stand' });
  await wait(ms * 0.3, g);
  Object.assign(p, { eyes: 'center', armL: 'side', armR: 'side' });
  await wait(ms * 0.25, g);
}
// A ball rolls away on its back, and rocks back up. (null: there is no room for that.)
function rolls(g, { dir, kind: { reacting: { tips, lies, rises } } }) {
  const { me } = g, R = me.shape.bw / 2 * me.s, way = isRound(me) ? room(me, dir * Math.PI * R) : 0;
  if (Math.abs(way) < 1.5 * R) return null;
  const foot = footing(me), to = k => { turned(me, k * way / R); foot.by(k * way); };
  return (async () => {
    await animate(3 * tips, g, t => to(easeOut(t)));
    await lying(g, lies);
    await animate(1.6 * rises, g, t => to(1 - easeInOut(t)));
    upright(me);
  })();
}
// One that floats turns over in the air, drifts off with its head down, and comes round again.
async function turnsOver(g, { dir, kind: { reacting: { tips, lies, rises, drifts } } }) {
  const { me } = g, half = dir * Math.PI;
  pushed(g, room(me, dir * drifts * me.s), 2 * tips + lies);
  await animate(2 * tips, g, t => turned(me, half * easeOut(t)));
  animate(lies, g, t => turned(me, half + 0.2 * Math.sin(1.5 * TURN * t) * (1 - t))).catch(() => {});
  await lying(g, lies);
  await animate(1.3 * rises, g, t => turned(me, half * (1 + easeInOut(t))));
  upright(me);
}

// Head over heels through the air to x, with nothing under it from now on.
async function somersault(g, { dir, kind: { reacting: { tumbles, high } } }, x) {
  const { me } = g, p = me.pose, from = { x: me.x, y: me.y }, wide = reachOf(me) * me.s, to = clamp(x, Math.min(wide, from.x), Math.max(env.W - wide, from.x));
  Object.assign(me, { moving: true, anchor: null, rotAround: 'center' });
  Object.assign(p, { eyes: 'closed', legs: 'kick', armL: 'up', armR: 'up' });
  await animate(tumbles, g, t => Object.assign(me, { x: lerp(from.x, to, t), y: from.y - 4 * high * me.s * t * (1 - t), rot: dir * TURN * t }));
  upright(me);
}
// Out there in the air it hangs for a moment, its legs still running, until it looks down.
async function notices(g, { kind: { reacting: { hangs: ms } } }) {
  const p = g.me.pose;
  Object.assign(p, { eyes: 'center', legs: 'kick', armL: 'side', armR: 'side' });
  await wait(ms * 0.35, g);
  p.eyes = 'down';
  await wait(ms * 0.35, g);
  Object.assign(p, { eyes: 'wide', armL: 'up', armR: 'up' });
  await wait(ms * 0.3, g);
}

// ---------- its snowman ----------
// It sees a snowman fall that it built, off to the side `dir` of it: its arms fly up, then it lets them sink, looks at what is left there, and gets over it.
export async function dismayed(g, { dir, kind: { snowman: { dismay } } }) {
  const { me } = g, p = me.pose, place = me.anchor, still = idleIsHeld(), there = dir > 0 ? 'left' : 'right';
  if (!place) return;
  standHere(me); setShape(me, 'normal', 'front');
  Object.assign(p, { eyes: 'wide', armL: 'up', armR: 'up' });
  if (!still) { pulse(me, 'stretch'); await animate(260, g, t => { me.jump = 4 * 3 * me.s * t * (1 - t); }); me.jump = 0; }
  await wait(dismay, g);
  Object.assign(p, { armL: 'side', armR: 'side', eyes: there });
  pulse(me, 'squash');
  await wait(dismay, g);
  p.eyes = 'down';
  await wait(dismay * 0.8, g);
  p.eyes = 'closed';
  await wait(220, g);
  p.eyes = 'center';
  settles(me, place);
}

// What it still does about it, once it stands there as before.
async function goesOn(g, it) {
  it.stands?.();
  await ducking(g, it);
  await it.back?.(g);
}

// ---------- once too often ----------
// It ducks: down behind the edge it stands on, or the snow there, so that only its eyes look over it. Then it comes up again.
async function ducking(g, { ducks, kind: { hits: { ducks: lasts }, ducking: { down, least, most, peeks, peek, hides } } }) {
  const { me } = g, p = me.pose, place = me.anchor, still = idleIsHeld();
  if (!ducks || !place || hangs(me)) return;
  standHere(me); setShape(me, 'normal', 'front'); snapShape(me);
  me.steady = true;
  const low = lowOf(me, { least, most }), from = clockNow();
  ducks.begin();
  for (let last = from, now = from; now - from < lasts; last = now) {
    await tick(g);
    now = clockNow();
    const hidden = now - ducks.over() < hides, turn = ((now - from) % peeks) / peeks, up = !hidden && turn > 0.6;
    const want = hidden ? 1 : up ? low * (1 - peek) : low, step = (now - last) / down * (hidden ? 1 : low);
    me.sink = still ? want : me.sink + clamp(want - me.sink, -step, step);
    p.eyes = hidden ? 'closed' : up ? (turn < 0.8 ? 'left' : 'right') : turn < 0.3 ? 'wide' : 'up';
  }
  ducks.end();
  // The coast is clear.
  await comesUp(g, 2 * down, still ? 0 : 2);
  for (const eyes of ['left', 'right', 'center']) { p.eyes = eyes; await wait(320, g); }
  settles(me, place);
}
// So far down (a share of its height) that only its eyes look over the edge it stands on, or over the snow there.
function lowOf(me, { least, most }) {
  const snow = (hooks.weather?.depthAt?.(baseOf(me.anchor), me.x) ?? 0) * env.S / me.s;
  return clamp((eyeLine(me) - snow) / (me.shape.bh + me.shape.leg), least, most);
}
// Up again, with a hop of `hop` of its pixels.
async function comesUp(g, ms, hop) {
  const { me } = g, sunk = me.sink;
  await animate(ms, g, t => { me.sink = sunk * (1 - easeOut(t)); me.jump = 4 * hop * me.s * t * (1 - t); });
  Object.assign(me, { sink: 0, jump: 0, steady: false });
}
// Once, for something that flies over it: down there in no time, for so long in all, and up again. Where it looks is up to whoever asks for it.
export async function dip(g, ms) {
  const { me } = g, { ducking } = SNOW_WEATHER, down = Math.min(ducking.down * 0.75, ms / 3);
  if (!me.anchor) return;
  me.steady = true;
  const low = lowOf(me, ducking);
  await animate(down, g, t => { me.sink = low * easeOut(t); });
  await wait(Math.max(0, ms - 2.5 * down), g);
  await comesUp(g, 1.5 * down, 2);
}
// One at Still goes back to how it sat there.
export function settles(me, place) {
  if (!me.anchor) return;
  if (keepsStill(me) && place && spotPoint(me, place)) arrive(me, place); else applyRest(me, me.anchor);
}

// How far up from its feet (its pixels) the lower edge of its eyes is, as it's drawn now. For one with none drawn on it, a good way down from its top.
export function eyeLine(me) {
  const { rig, s } = me, { eyes, kind } = me.design.body;
  if (!rig) return 0.6 * (me.shape.bh + me.shape.leg);
  if (kind !== 'art') return -(rig.top + (rig.bottom - rig.top >= 5 ? 3 : 2));      // (as engine/rig.js puts them on a block)
  if (!eyes?.at?.length) return -(rig.top + 0.42 * (rig.bottom - rig.top + 1));
  const feet = me.y - me.jump + me.bob + hoverBob(me, clockNow());
  return Math.min(...eyes.at.map(at => (feet - pointOf(me, at).y) / s)) + 0.5 - (EYES[eyes.style ?? 'pupil'] ?? eyes.h ?? 3);
}
// And how tall they are, wide open.
export function eyesTall({ design: { body: { eyes, kind } } }) { return kind !== 'art' ? 1 : EYES[eyes?.style ?? 'pupil'] ?? eyes.h ?? 3; }
// How far its eyes get to that side as it looks there, and from where to where, also as it leans on its feet: { x, top, bottom } on the screen. Null for one
// with none drawn on it.
export function eyeOut(me, side) {
  const { eyes, kind } = me.design.body, style = eyes?.style ?? 'pupil', wide = style === 'notch' ? 1 : style === 'pupil' ? 2 : eyes?.w ?? 2, { s } = me;
  if (kind !== 'art' || !eyes?.at?.length || style === 'none') return null;
  const { x, y } = eyes.at.map(([c, r]) => pointOf(me, [side > 0 ? c + wide - 1 : c, r])).reduce((a, b) => ((b.x - a.x) * side > 0 ? b : a));
  const feet = me.y - me.jump + me.bob + hoverBob(me, clockNow()), half = eyesTall(me) / 2 * s, dx = x + 1.5 * side * s - me.x, dy = y - 0.5 * s + half - feet;
  const middle = feet + dx * Math.sin(me.rot) + dy * Math.cos(me.rot);
  return { x: me.x + dx * Math.cos(me.rot) - dy * Math.sin(me.rot), top: middle - half, bottom: middle + half };
}
