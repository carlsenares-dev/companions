// Quick bows (the player skins): it says hello by bending its knees and straightening up again, a few times
// in a row. Always at the same speed: how many, and where it waits a moment, is what differs from time to time.
// One of three ways (GREETS), alone, to you, or with a friend on the same surface, who answers:
//   crouch  that and nothing else, sometimes as a knock-knock whose last two knocks it waits for in vain
//   block   its sword in its hand: a few crouches, the sword held up across it a few times, crouches again
//   swing   crouching all the while, and cutting the air with its sword
//
// To you it does it also when you click it, when your pointer comes to it and stays a moment, mostly cutting the air as it
// does, and, hit by your second snowball, to ask for peace, mostly with its sword held up (toYou).
//
// The friend can be anyone; how it answers is in helloback.js. bob() and meet() are for the other moves of
// the player skins too (the likeness, the swap).

import { clockNow } from '../clock.js';
import { may, animate, wait, isCurrent, clamp, lerp, rand, chance, pick, easeInOut, easeOut, stoppable } from '../core.js';
import { cast, setShape, pulse, fits } from '../companion.js';
import { travelTo, baseOf } from '../travel.js';
import { FLOOR, castleLeft, visibleOn } from '../world.js';
import { hooks, standHere } from '../acts.js';
import { gatherings } from '../activity.js';
import { modeOf } from '../modes.js';
import { busy, distanceTo, eachPlace, pointerAt, pointerWas, restingFor } from '../pointer.js';
import { eyesOn } from '../pointer-moves.js';
import { unseen } from '../cover.js';
import * as fx from '../particles.js';
import { props } from '../stage.js';
import { another } from './another.js';
import { free, sameSurface } from './company.js';
import { armOf, differ } from '../arms.js';
import { answers } from './helloback.js';
import { everyFrame } from './footing.js';
import { hold, inHand, comesOut, putAway } from './playersewing.js';
import { toolOf } from './playerbaseparts.js';

const AGAIN = 3 * 60000;         // on its own, one of them with a friend at most once in this long (ms), at normal activity
const NEAR = 64;                 // how far away the friend can be (its pixels)
const DUST = ['#E9E2D8', '#D8CFC2'];
let metAt = -Infinity;

// ---------- one bow ----------
// How low it is: 0 upright, 1 knees bent and pressed a little flat. Its drawing stays whole.
export function dip(me, k) {
  const side = me.view === 'side', up = side ? me.shapes.side : me.shapes.normal, knees = clamp(up.leg - 1, 0, 2);
  const low = side ? me.shapes.sideSquash : me.shapes.squash, bw = isSkin(me) ? up.bw : low.bw;   // (a player skin doesn't spread: it only goes down)
  me.shape = k > 0.6 ? { bw, bh: low.bh - (knees ? 0 : 1), leg: up.leg - knees } : { ...up, leg: up.leg - Math.round(k * knees) };
  me.target = { ...me.shape, view: me.view, face: me.face };
}
// Down and up again in ms. deep: how far its arms go out, and how far it leans, side-on or towards
// someone (to: 1 right, -1 left).
export async function bob(g, ms = 190, { deep = 1, dust = false, to = 0 } = {}) {
  const me = g.me, p = me.pose, side = me.view === 'side';
  let puffed = !dust;
  await animate(ms, g, t => {
    const k = t < 0.3 ? easeOut(t / 0.3) : t < 0.62 ? 1 : 1 - easeInOut((t - 0.62) / 0.38);
    dip(me, k);
    if (side) { me.rot = me.face * 0.17 * deep * k; p.armR = -0.6 * deep * k; } else { me.rot = to * 0.12 * deep * k; p.armL = p.armR = 0.1 + 0.5 * deep * k; }
    if (!puffed && k === 1) { puffed = true; for (const d of [-1, 1]) fx.emit({ kind: 'square', x: me.x + d * 5 * me.s, y: me.y, vx: d * rand(5, 10) * me.s, vy: -rand(1, 3) * me.s, life: 220, size: 0.6, color: pick(DUST), shrink: true, fade: 0.8 }); }
  });
  upright(me);
}
function upright(me) {
  dip(me, 0);
  me.rot = 0;
  Object.assign(me.pose, { armL: 'side', armR: 'side' });
}
// A few of them: how long each takes, a wait written as a number below 0.
export async function bobs(g, list, opts) {
  for (const ms of list) if (ms < 0) await wait(-ms, g); else await bob(g, ms, opts);
}

// ---------- the ways ----------
const CROUCH = 230, BLOCK = 190, SWING = 230;   // ms: one crouch, never faster; the sword up and down again; one cut
const DOWN = t => (t < 0.22 ? easeOut(t / 0.22) : t < 0.6 ? 1 : t < 0.84 ? 1 - easeInOut((t - 0.6) / 0.24) : 0);
const some = (lo, hi) => lo + Math.floor(Math.random() * (hi - lo + 1));

// When it does what: { kind: 'crouch', 'block' or 'swing', at, ms }, the first at 0. long: a whole greeting, else a short one
// for a friend, who wants to answer.
export const GREETS = {
  crouch(long) {
    const list = [], runs = long ? some(3, 5) : some(1, 2);
    let t = 0;
    for (let k = 0; k < runs; k++) { for (let n = long ? some(1, 4) : some(2, 4); n > 0; n--) t = put(list, 'crouch', t, CROUCH); t += rand(120, 460); }
    return list;
  },
  // Crouches and the sword in turn, one to four of each.
  block(long) {
    const list = [], runs = long ? 2 * some(2, 3) + 1 : 3;
    let t = 0;
    for (let k = 0; k < runs; k++) { for (let n = long ? some(1, 4) : some(1, 3); n > 0; n--) t = k % 2 ? put(list, 'block', t, BLOCK) : put(list, 'crouch', t, CROUCH); t += rand(0, 110); }
    return list;
  },
  // Both at once, each at its own pace.
  swing(long) {
    const list = [];
    let t = 0;
    for (let n = long ? some(9, 14) : some(4, 6); n > 0; n--) t = put(list, 'crouch', t, CROUCH) + (chance(0.2) ? rand(90, 260) : 0);
    for (let at = rand(150, 420); at + SWING < t;) at = put(list, 'swing', at, SWING) + (chance(0.3) ? rand(160, 480) : rand(0, 60));
    return list;
  },
};
function put(list, kind, at, ms) { list.push({ kind, at, ms }); return at + ms; }
const KNOCKS = [1, 2, 1, 1];     // knock, knock-knock, knock, knock ...

// Its sword in its hand as it carries it, held up across it (k: 0 to 1), and from where to where a cut goes: how far its arm is
// out, and where the blade points (from straight up toward its right hand's side).
const REST = [0.6, 0.6], UP = [-1, -0.55], CUT = [[2.1, 0.15], [-0.95, -1.75]];
const mix = (a, b, k) => [lerp(a[0], b[0], k), lerp(a[1], b[1], k)];

// It does what the list says, facing you: seen from the side it would be a bow, and its face is what one knows it by.
async function greets(g, list, { sword = null } = {}) {
  const me = g.me, p = me.pose, end = Math.max(...list.map(q => q.at + q.ms));
  const now = (kind, t) => { const q = list.find(q => q.kind === kind && t >= q.at && t < q.at + q.ms); return q ? (t - q.at) / q.ms : -1; };
  await animate(end, g, e => {
    const t = e * end, c = now('crouch', t), k = c < 0 ? 0 : DOWN(c);
    dip(me, k);
    me.rot = 0;
    p.armL = 0.1 + 0.3 * k;
    if (!sword) { p.armR = p.armL; return; }
    const b = now('block', t), w = now('swing', t), [from, past] = CUT;
    let at = REST;
    if (b >= 0) at = mix(REST, UP, b < 0.3 ? easeOut(b / 0.3) : b < 0.68 ? 1 : 1 - easeInOut((b - 0.68) / 0.32));
    if (w >= 0) at = w < 0.3 ? mix(REST, from, easeOut(w / 0.3)) : w < 0.62 ? mix(from, past, easeInOut((w - 0.3) / 0.32)) : mix(past, REST, easeInOut((w - 0.62) / 0.38));
    p.armsFront = b >= 0 || w >= 0.3;
    hold(me, sword, at[0] + 0.3 * k, at[1]);                 // (bent down it lifts its hand a little)
  });
}
// Its sword out of its pocket, and away again.
async function draws(g) {
  const me = g.me, sword = inHand(g, toolOf(me, 'sword')), [out, tilt] = REST;
  hold(me, sword, -0.3, tilt);
  try { await comesOut(g, sword, 240, t => hold(me, sword, lerp(-0.3, out, easeOut(t)), tilt)); } catch (e) { props.delete(sword); throw e; }
  return sword;
}
async function putsAway(g, sword) {
  await putAway(g, sword, 150);
  g.me.pose.armR = 'side';
}
// Out with it, what it does with it (script, given the sword), and away with it again.
async function withSword(g, script) {
  const sword = await draws(g);
  try { await script(sword); await wait(160, g); await putsAway(g, sword); } finally { props.delete(sword); }
}
const swordOf = ({ design: { body: { arms } } }) => !!arms && arms.only !== 'left';
// One of the ways at random, another one than last time; without the arm for it only the first.
export const oneWay = me => (swordOf(me) ? another(me, 'playerbows', ['crouch', 'block', 'swing']) : 'crouch');

// ---------- to you ----------
// Knock, knock-knock, knock, knock ... and it waits for the last two.
async function knocks(g) {
  const me = g.me, p = me.pose, list = [];
  let t = 0;
  for (const n of KNOCKS) { for (let k = 0; k < n; k++) t = put(list, 'crouch', t, CROUCH); t += n > 1 ? 150 : 210; }
  await greets(g, list);
  await wait(330, g);
  pulse(me, 'stretch');                                      // Well?
  p.eyes = pick(['left', 'right']); await wait(230, g);
  p.eyes = 'center'; await wait(rand(330, 520), g);
  if (chance(0.35)) { Object.assign(p, { armL: 1.1, armR: 1.1 }); await wait(360, g); Object.assign(p, { armL: 'side', armR: 'side' }); await wait(120, g); }   // Nothing?
  await greets(g, [0, 1].map(k => ({ kind: 'crouch', at: k * (CROUCH + 60), ms: CROUCH })));
}
// how: one of GREETS or 'knock'.
export async function bowToYou(g, how = oneWay(g.me)) {
  const me = g.me, p = me.pose;
  if (me.anchor?.rest !== 'stand') standHere(me);
  setShape(me, 'normal', 'front');
  p.eyes = 'center';
  await wait(200, g);
  try {
    if (!may(g, 'medium')) await bobs(g, [620, -320, 480], { deep: 0.8 });
    else if (how === 'knock' || (how === 'crouch' && chance(0.35))) await knocks(g);
    else if (how === 'crouch') await greets(g, GREETS.crouch(true));
    else await withSword(g, sword => greets(g, GREETS[how](true), { sword }));
    await wait(250, g);
  } finally { tidy(g); }
}
// ---------- because you came ----------
const NEARBY = 26, STAYS = 700, LATELY = 6000;   // how close your pointer has to be (its pixels), for how long, and how long ago it may have moved last (ms)
const AWAY = 8000, STILL_HERE = 45000;           // before the next time: after it was gone meanwhile, and if it never was (ms)
const IN_AMBIENT = 60000;                        // ... and in Ambient, gone or not: people often stop where it sits, at the top of a window
const greeted = new WeakMap();                   // a companion -> { at: when it last did, gone: whether your pointer has left it since }

// Your pointer came to it: it's over it or beside it and stays there, however much it moves about. Passing by isn't enough, and
// neither is one that was left lying there. Never while you're busy.
function invited(me) {
  const now = clockNow(), p = pointerAt(), last = greeted.get(me), near = (x, y) => distanceTo(me, { x, y }) < NEARBY * me.s;
  if (!p?.hover || !near(p.x, p.y)) { if (last) last.gone = true; return false; }
  if (last && now - last.at < (modeOf(me) === 'ambient' ? IN_AMBIENT : last.gone ? AWAY : STILL_HERE) || busy(now) || restingFor(now) > LATELY || unseen(me)) return false;
  const was = pointerWas(STAYS, now);
  let stays = !!was && near(was.x, was.y);
  if (stays) eachPlace((x, y) => (stays = near(x, y)), STAYS, 0, now);
  return stays;
}
const crouching = n => { const list = []; let t = 0; while (n--) t = put(list, 'crouch', t, CROUCH) + 30; return list; };
// The same with its sword going up again and again meanwhile.
const guarding = n => { const list = crouching(n), end = list.at(-1).at + CROUCH; for (let t = 90; t + BLOCK <= end;) t = put(list, 'block', t, BLOCK) + 20; return list; };
const ARMED = 0.75;                              // so often it has its sword in its hand for that
const heartOver = me => fx.heart(me.x, (me.bbox?.t ?? me.y - 17 * me.s) - 3 * me.s, me.s);

// (armed: whether with its sword.)
const TO_YOU = {
  // Hello!
  async click(g) {
    await greets(g, crouching(2));
    heartOver(g.me);
    await wait(260, g);
  },
  // Oh, it's you. Hello!
  async near(g, armed) {
    const me = g.me;
    greeted.set(me, { at: clockNow(), gone: false });
    if (pointerAt()) eyesOn(me, pointerAt());
    await wait(280, g);
    me.pose.eyes = 'center';
    if (armed) await withSword(g, sword => greets(g, GREETS.swing(false), { sword }));
    else await greets(g, modeOf(me) === 'ambient' ? [{ kind: 'crouch', at: 0, ms: 620 }] : GREETS.crouch(false));
    await wait(250, g);
  },
  // It sees who that was, crouches, and waits whether another one comes. None does: friends.
  async peace(g, armed) {
    const me = g.me, watching = ms => wait(ms, everyFrame(g, () => { if (pointerAt()) eyesOn(me, pointerAt()); }));
    await watching(420);
    const asks = async sword => {
      for (const n of [2, 3]) {
        me.pose.eyes = 'center';
        await greets(g, sword ? guarding(n) : crouching(n), { sword });
        await watching(n > 2 ? 1100 : 380);
      }
    };
    await (armed ? withSword(g, asks) : asks(null));
    me.pose.eyes = 'center';
    pulse(me, 'stretch');
    heartOver(me);
    await wait(420, g);
  },
};
async function greetsYou(g, why, armed = chance(ARMED)) {
  const me = g.me;
  if (me.anchor.rest !== 'stand') standHere(me);
  setShape(me, 'normal', 'front');
  me.pose.eyes = 'center';
  try { await TO_YOU[why](g, armed && swordOf(me) && modeOf(me) !== 'ambient' && may(g, 'medium')); } finally { tidy(g); }
}
// As it was, if nobody else has taken it up meanwhile.
function tidy(g) {
  const me = g.me;
  if (!isCurrent(g)) return;
  Object.assign(me, { rot: 0, jump: 0, bob: 0 });
  Object.assign(me.pose, { eyes: 'center', armL: 'side', armR: 'side', armsFront: false, legs: 'stand', stride: 0 });
  setShape(me, 'normal', 'front');
}

// ---------- to a friend ----------
// Half of what it takes up, its pixels, with the arm on the side the other one stands on (to: 1 right, -1 left).
const half = (o, to) => {
  const { arms } = o.design.body, arm = differ(arms) ? armOf(arms, to > 0 ? 'R' : 'L') : arms;
  return o.shapes.normal.bw / 2 + ((!arm?.missing && arm?.width) || 1.5);
};
// The two walk towards each other until they stand `gap` of their pixels apart. Returns the side the second one is
// on (1 right, -1 left), or 0 if there's no room for that or one of them didn't get there.
export async function meet(gA, gB, gap, calm = false) {
  const A = gA.me, B = gB.me;
  standHere(A); standHere(B);
  if (!sameSurface(A, B)) return 0;
  const base = baseOf(A.anchor), q = base.geom(), s = Math.max(A.s, B.s), side = Math.sign(B.x - A.x) || 1, apart = Math.abs(B.x - A.x);
  if (!q || q.at || base.kind === 'text' || !fits(A, base) || !fits(B, base)) return 0;
  if (apart < (gap - 2) * s || apart > (gap + 5) * s) {
    const lo = q.x1 + 7 * s, hi = (base === FLOOR ? Math.min(q.x2, castleLeft()) : q.x2) - 7 * s, d = gap * s;
    if (hi - lo < d) return 0;
    const mid = clamp((A.x + B.x) / 2, lo + d / 2, hi - d / 2), goals = [mid - side * d / 2, mid + side * d / 2];
    if (!goals.every(x => visibleOn(base, x, q.y, s))) return 0;
    A.pose.eyes = side > 0 ? 'right' : 'left'; B.pose.eyes = side > 0 ? 'left' : 'right';
    await wait(140, gA);
    A.hurry = B.hurry = !calm;
    try { await Promise.all([gA, gB].map((g, i) => travelTo({ ledge: base, dx: goals[i] - q.x1, rest: 'stand' }, g, 'walk'))); }
    finally { A.hurry = B.hurry = false; }
  }
  return sameSurface(A, B) && Math.abs(Math.abs(B.x - A.x) - gap * s) < 8 * s ? side : 0;
}
// A run token for g's part of something two do together: it ends as soon as either is called away.
export const withFriend = (g, other) => stoppable(g, () => !isCurrent(other));

const isSkin = o => [o.design.moves?.idle].flat().includes('playerbows');
const BLADE = 17;                // from the middle of one with its sword to the tip, its pixels
// how, back: the way of the first, and of the other one if it is a player skin too.
export async function contest([ga, gb], how = oneWay(ga.me), back = oneWay(gb.me)) {
  // (Over, too, when they no longer stand as they met: put somewhere else by a window that went, their swords would be in each other.)
  let met = null;
  const parted = () => met !== null && (!sameSurface(A, B) || Math.abs(Math.abs(B.x - A.x) - met) > 3 * A.s);
  const gA = stoppable(ga, () => !isCurrent(gb) || parted()), gB = stoppable(gb, () => !isCurrent(ga) || parted()), A = ga.me, B = gb.me, both = isSkin(B);
  const calm = !may(ga, 'medium'), armed = way => !calm && way !== 'crouch';
  const to = Math.sign(B.x - A.x) || 1, near = half(A, to) + half(B, -to) + 4.5;
  if (!both) back = 'crouch';
  // (With a sword it keeps its distance, where there is room for that.)
  const far = Math.max(near, armed(how) ? BLADE + half(B, -to) : 0, armed(back) ? BLADE + half(A, to) : 0);
  let side = await meet(gA, gB, far, calm);
  if (!side && far > near) { how = back = 'crouch'; side = await meet(gA, gB, near, calm); }
  if (!side) return;
  met = Math.abs(B.x - A.x);
  const swords = new Map();
  try {
    const toA = { to: -side };
    for (const [o, to] of [[A, side], [B, -side]]) { setShape(o, 'normal', 'front'); o.pose.eyes = to > 0 ? 'right' : 'left'; }
    await wait(260, gA);
    if (calm) {
      const slowly = (g, ms) => greets(g, [{ kind: 'crouch', at: 0, ms }]);
      for (const ms of [900, 760]) {
        await slowly(gA, ms);
        await wait(210, gA);
        await (both ? slowly(gB, ms) : answers(gB, { ...toA, other: A, bobs: () => bob(gB, ms * 0.7, toA), again: ms < 900 }));
        await wait(340, gB);
      }
      await wait(480, gA);
      return;
    }
    // Hello. Hello! And again, both of them.
    const ready = async (g, way) => { if (armed(way)) swords.set(g, await draws(g)); };
    const says = (g, way) => greets(g, GREETS[way](false), { sword: swords.get(g) });
    const back1 = (times, again) => (both ? says(gB, back) : answers(gB, { ...toA, other: A, times, again, bobs: n => bobs(gB, Array(n).fill(CROUCH), toA) }));
    await ready(gA, how);
    await says(gA, how);
    if (both) await ready(gB, back);
    await wait(170, gB);
    await back1(some(2, 3), false);
    await wait(rand(120, 260), gA);
    await Promise.all([says(gA, how), wait(rand(200, 420), gB).then(() => back1(some(2, 4), true))]);
    await wait(230, gA);
    await Promise.all([...swords].map(([g, sword]) => putsAway(g, sword)));
    fx.heart((A.x + B.x) / 2, Math.min(...[A, B].map(o => o.bbox?.t ?? o.y - 17 * o.s)) - 2 * A.s, A.s);
    await wait(520, gA);
  } finally { for (const it of swords.values()) props.delete(it); for (const g of [ga, gb]) tidy(g); }
}
export default {
  label: 'Says hello',
  size: 'small',
  toYou: { invited, greets: greetsYou },
  async idle(g) {
    const me = g.me, due = !me.idle || clockNow() - metAt > AGAIN * gatherings().wait;
    if (!me.anchor) return;
    const friend = due && !g.together && chance(me.idle ? 0.5 : 1)
      && cast.filter(o => free(me, o) && sameSurface(me, o) && Math.abs(o.x - me.x) < NEAR * me.s).sort((a, b) => Math.abs(a.x - me.x) - Math.abs(b.x - me.x))[0];
    if (friend && hooks.playWith?.(me, [friend], contest)) { metAt = clockNow(); return; }   // together from here
    await bowToYou(g);
  },
};
