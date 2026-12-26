// Two gods let their big attacks loose at each other (engine/fights.js: clashOfGods): the one that is going to lose goes first, and its attack
// comes at the other one. Right before it lands the other one's goes through it: the first one goes to pieces there, and the second one goes on, in
// one line, to whoever began, and hits. What the attacks share for it is here. Not an ability itself.
//
// An attack that can do this says so beside its ultra:
//   meets: { lands: 5470, clash }
//   comes: async (g, foe, hold) => { ... }          the attack as the one that goes first
//   through: async (g, from, foe, hit) => { ... }   the attack as the one that answers
// `lands`: about how long it takes until it is there (ms), so that the other one gets ready in time; what counts is where the two really are.
// comes: as against anybody, up to right before its foe's body (before). There it is held (hold.until) and says where its head is on the screen;
// when the other's head touches it, all that is large of it goes in that same frame (`gone`), it never strikes, and what is left of it lies about
// (hold.leaves). Then it waits for the blow that comes (hold.struck) and ends as it is then, up in the air if that's where it was.
// through: it gets ready, with nothing but itself and what it holds, waits until the first one is there (from.comes), and lets go of its attack's head,
// which flies through the held point and on (flies).
// Whatever either of them puts on the screen has it as its owner.

import { clockNow } from '../clock.js';
import { env, clamp, lerp, tick, animate } from '../core.js';
import { props } from '../stage.js';
import { square } from '../pixels.js';
import { inkAt } from '../ink.js';
import { designOf, itemPx, drawTurned } from './weapons.js';

// ---------- where they meet ----------
const FINGER = 4;              // so far before the other one's body the first one is held (pixels at screen size)
const WATCHED = 420;           // ms it is held at least, so that one sees whose it is and where it is
const NEVER = 15000;           // ms after which something is wrong with the other one
const height = me => (me.shape.bh + me.shape.leg) * me.s;
// The middle of somebody as it is seen, up in the air or not.
export const middleOf = me => ({ x: me.x, y: me.y - me.jump - height(me) / 2 });

// The point right before foe's body that my attack comes to, on my side of it and rather high up: something to aim at like a companion (x, y, s,
// jump, shape), which stays with foe. `before`: that it is one.
export const before = (foe, me) => ({ before: true, s: env.S, jump: 0, shape: { bw: 8, bh: 8, leg: 0 },
  get x() { const side = Math.sign(me.x - foe.x) || 1; return clamp(foe.x + side * ((foe.shape.bw / 2) * foe.s + FINGER * env.S), 4 * env.S, env.W - 4 * env.S); },
  get y() { return Math.max(6 * env.S, foe.y - foe.jump - 0.72 * height(foe)); } });

// What the two attacks know of each other: `hold` for the first one, `from` for the one that answers.
export function meeting() {
  let head = null, gone = null, since = Infinity, touched = false, blow = null;
  const left = new Set();
  async function until(done, g, idle) {
    for (const end = clockNow() + NEVER; !done();) {
      await tick(g);
      if (!done()) idle();
      if (clockNow() > end) throw new Error('One of two big attacks waits for the other one, which never comes');
    }
  }
  const hold = {
    // Its foe has nothing in its hand afterwards (Zeus: his thunderbolt lies there).
    unarmed: false,
    // Held, its head at at() on the screen, until the other's touches it. goes(): in that frame. idle(): in every frame until then.
    until(g, at, goes, idle = () => {}) { head = at; gone = goes; since = clockNow(); return until(() => touched, g, idle); },
    struck: (g, idle = () => {}) => until(() => blow, g, idle),
    leaves(prop) { left.add(prop); props.add(prop); return prop; },
  };
  const from = {
    // Whether the first one is there yet, and where its head is then.
    get there() { return !!head; }, get x() { return head().x; }, get y() { return head().y; },
    comes: (g, idle = () => {}) => until(() => clockNow() - since >= WATCHED, g, idle),
    touch(way) { if (touched) return; touched = true; gone(way); },
  };
  return { hold, from, get touched() { return touched; }, get blow() { return blow; }, lands(how) { blow = how; }, clear() { for (const prop of left) props.delete(prop); } };
}

// (For ultracode.js as it is, which can't do this yet.)
export async function inStep(_, ms) { return ms; }
export async function holds(g, idle) { for (;;) { await tick(g); idle(); } }

// The head of the attack that answers: from its hand (a point on the screen) through the held point and on to foe's body, where it hits. at({ x, y, way, far, t }): in
// every frame, `way` the direction it goes in ([x, y], 1 long), `far` how many screen pixels it has come, `t` 0 to 1 up to the held point and to 2 from there on.
// Right in the first one it is slow for a moment: one sees them touch. From close by, or from above and below, it goes on in a short arc.
const PUSH = 110;                                  // ms it takes to get through
export async function flies(g, hand, from, foe, at, hit) {
  // (Out of its hand, but as high as its head at least: from low down it would go up steeply, or under its feet.)
  const { me } = g, start = { x: hand.x, y: Math.min(hand.y, me.y - me.jump - 0.72 * height(me)) };
  const S = env.S, P = { x: from.x, y: from.y }, long = Math.hypot(P.x - start.x, P.y - start.y), first = long > 1 ? [(P.x - start.x) / long, (P.y - start.y) / long] : [Math.sign(foe.x - start.x) || 1, 0];
  let far = 0, last = start, way = first;
  const goes = (x, y, t) => {
    const d = Math.hypot(x - last.x, y - last.y);
    if (d > 0.5) way = [(x - last.x) / d, (y - last.y) / d];
    far += d; last = { x, y };
    at({ x, y, way, far, t });
  };
  await animate(clamp(long / S * 7, 130, 240), g, t => { const k = t * t; goes(lerp(start.x, from.x, k), lerp(start.y, from.y, k), t); });
  from.touch(way);
  const body = () => middleOf(foe), gap = Math.hypot(body().x - P.x, body().y - P.y), lift = Math.max(0, 46 * S - gap) * 0.9, slow = Math.min(3 * S, gap * 0.1);
  const bend = { x: lerp(P.x, body().x, 0.35) + first[0] * gap * 0.12, y: Math.max(8 * S, lerp(P.y, body().y, 0.35) + first[1] * gap * 0.12 - lift) }, late = PUSH + clamp(gap / S * 4.6, 300, 520);
  await animate(late, g, t => {
    // (Slowly through it, then quicker and quicker. `k`: how far along the way.)
    const ms = t * late, u = clamp((ms - PUSH) / (late - PUSH), 0, 1), s0 = slow / Math.max(1, gap), k = ms < PUSH ? s0 * ms / PUSH : lerp(s0, 1, 0.45 * u + 0.55 * u * u), to = body();
    goes((1 - k) * (1 - k) * P.x + 2 * k * (1 - k) * bend.x + k * k * to.x, (1 - k) * (1 - k) * P.y + 2 * k * (1 - k) * bend.y + k * k * to.y, 1 + t);
  });
  hit(last, way);
}

// ---------- who has won ----------
// Down on one knee, toward `toward`: the leg that stands in front of it, and its weapon upright in the ground beside that. One without a side
// view (Clawd) goes down on its front legs, and the two at its back still stand (`lift`: how far up its middle is then, its pixels).
// `k`: how far down it is (0 to 1), which the weapon comes down with.
const LEANS = 0.2;                          // how far it leans, down there (radians)
function kneeOf(me, toward, weapon) {
  const s = me.s, side = me.view === 'side', { body } = designOf(me), { legs } = body, own = side && legs?.sideArt, drawn = own || legs?.art, art = drawn && !Array.isArray(drawn[0]) ? drawn : null, wide = art ? art[0].length : 1;
  const leg = legs?.style === 'none' ? [] : [0, 1].flatMap(r => Array.from({ length: wide }, (_, c) => {
    const row = Math.min(r, (art?.length ?? 1) - 1);
    return square(toward < 0 ? wide - 1 - c : c, r, art ? `@${art[row][c]}` : '@body', art ? inkAt(body, own ? 'legSide' : 'leg', c, row) : undefined);
  })).filter(([, , tag]) => tag !== '@.');
  const half = me.shapes[side ? 'side' : 'normal'].bw / 2, lift = side ? 0 : half * Math.sin(LEANS);
  const item = weapon ? itemPx(me, weapon) : [], low = Math.max(0, ...item.map(([, r]) => r));
  const knee = { kind: 'knee', owner: me, alpha: 1, k: 0, weapon: item.length > 0, leans: LEANS, lift,
    get hand() { return { x: me.x + toward * (half + 3) * s, y: me.y - (low - 1) * s }; },
    draw(now) {
      if (knee.k > 0 && item.length) drawTurned(item, knee.hand.x, knee.hand.y - 5 * s * (1 - knee.k), s, 0, me.look, now);
      if (knee.k > 0 && !side && leg.length) for (const at of [1.5, 3.5]) drawTurned([[0, 0, '@body'], [0, 1, '@body'], [0, 2, '@body']], me.x - toward * (half - at) * s, me.y - 2.5 * s, s, 0, me.look, now);
    },
    drawFront(now) { if (knee.k > 0.5 && side) drawTurned(leg, me.x + toward * (half - 1) * s - (wide / 2 - 0.5) * s, me.y - 1.5 * s, s, 0, me.look, now); },
  };
  props.add(knee);
  return knee;
}

// Around the one that has won: a small glow of gold, no larger than itself and a little more. `k`: how bright it is (0 to 1).
const GOLD = ['#FFF6CF', '#FFE680', '#FFC93C'], HALO = [[7, 0.16], [5, 0.24], [3, 0.38]];      // (how far out each of its rings goes, its pixels, and how strong it is)
function glowOf(me) {
  const glow = { kind: 'glow', owner: me, alpha: 1, k: 0, draw(now) {
    const { ctx } = env, a = ctx.globalAlpha, s = me.s, { y } = middleOf(me), tall = height(me) / s / 2;
    if (glow.k <= 0) return;
    HALO.forEach(([out, strong], i) => {
      const rx = me.shape.bw / 2 + out + 0.6 * Math.sin(now / 260 + i), ry = tall + out;
      ctx.globalAlpha = a * strong * glow.k; ctx.fillStyle = GOLD[2 - i];
      for (let r = -Math.round(ry); r <= ry; r++) {
        const half = Math.round(rx * Math.sqrt(Math.max(0, 1 - (r / ry) ** 2))), top = Math.round(y + r * s);
        if (half > 0 && top < me.y) ctx.fillRect(Math.round(me.x) - half * s, top, 2 * half * s, s);
      }
    });
    ctx.globalAlpha = a;
  } };
  props.add(glow);
  return glow;
}

// For whoever has the two of them meet (fights.js), who gets it with the attack: a website loads it with those who have one.
export const clash = { meeting, middle: middleOf, knee: kneeOf, glow: glowOf };
