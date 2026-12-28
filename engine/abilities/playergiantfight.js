// The giant that fights: the big attack of the player skins. A leap back, a hand into its pockets, and its
// blocks fly together into a giant copy of itself (playergiantbody.js) that rises right under its feet. From
// then on it stands up there on the giant's head and steers: whatever the small one does with its arms, the
// mountain of cushions does in the same frame. Two steps that shake the ground. A sweep, and its opponent
// just ducks away under it. Then the small one scoops something up, and the giant has its opponent in its
// fist; and with one great arc, from high up there, it comes down on the ground with it. The giant sits
// down, holds a hand up to its head, its builder hops on and rides down, and the cushions come apart.
//
// Two skins: both build theirs, and the giants fight it out. The one that's going to lose hits first, so
// hard that the other giant's far arm flies off; that one leans back from under the next blow, takes a foot
// away with its last arm, and brings the same arm up from below.
//
// playergiant.js has the other thing these giants do, with friends: that one isn't a fight at all.
//
// roomFor() and roomForTwo() say where there's room for it now; without any a duel has no giant
// (barred() says when it can not come, and which of two skins it goes to: fights.js). All lengths named `u` are the giant's
// pixels. What a giant does is a list of marks for each of its parts: [ms, how far, (how it goes there)].

import { clockNow } from '../clock.js';
import { env, tick, wait, animate, clamp, lerp, rand, hash, easeOut, easeInOut, isCurrent, Cancelled } from '../core.js';
import { cast, setShape, pulse, arrive, baseOf, landsOn } from '../companion.js';
import { fallDown } from '../travel.js';
import { FLOOR, attacksInFront, castleLeft, ceiling, restsOnFloor, surfaceBelow, visibleOn } from '../world.js';
import { duelOn } from '../duel.js';
import { props } from '../stage.js';
import * as fx from '../particles.js';
import { holding } from './footing.js';
import { ownColor } from './playerblocks.js';
import { takeApart, pointOf, giantOf } from './playergiantbody.js';

const FLY = 330, TAKES = 700, BUILT = FLY + TAKES;   // ms: a block on its way, all of them after the first one, and both together
const STEP = 24, LEAST_STEP = 7;       // how far it goes with each of its two steps
const GRAB = 0.72, LUNGE = 10;         // its arm as it takes hold (radians), and how much further it goes with the blow
const APART = 21, BEHIND = 10;         // the air between two giants, from arm to arm, and behind one that leans back a little
// What it's like in a fight (giantOf): what comes off it falls so many times as hard as off the one that is for fun (playergiant.js), its fluff is
// gone sooner, and nothing of it is seen below the floor's line.
const FIGHTS = { weight: 2.2, lives: [360, 680], aboveFloor: true };
const FALL_IN = 0.5;                   // a giant is at least so many times as big a pixel as its builder: else it isn't one
const SOFT = ['#FFFFFF', '#F4EEE2', '#E6DDCD'], DUST = ['#E9E2D8', '#CDBFAD', '#F7F2EA'];
const FEATHER = [[0, 1, SOFT[2]], [1, 1, SOFT[1]], [1, 0, SOFT[0]], [2, 0, SOFT[0]], [3, 0, SOFT[1]], [3, -1, SOFT[0]], [4, -1, SOFT[2]]];
const GONE = new Error('it can not go on');   // (no room any more, or a giant without its builder)
const SAVED = new Error('it was not struck');

const heightOf = o => (o.shapes.normal.bh + o.shapes.normal.leg) * o.s, halfOf = o => o.shapes.normal.bw / 2 * o.s;
const part = (t, from, to) => clamp((t - from) / (to - from), 0, 1), late = k => k * k, early = easeOut;
// Where a list of marks is at time t.
function along(t, marks) {
  const i = marks.findIndex(m => m[0] > t);
  if (i <= 0) return i ? marks.at(-1)[1] : marks[0][1];
  const [from, a] = marks[i - 1], [to, b, how = easeInOut] = marks[i];
  return lerp(a, b, how((t - from) / (to - from)));
}

// ---------- room ----------
// What a giant of it would be made of. (Asked again and again while a duel goes on, so it's kept while it looks the same.)
const known = new WeakMap();
function madeOf(me) {
  const key = [me.look, me.evil, me.outfit.head, me.outfit.body, Math.floor(clockNow() / 4000)], was = known.get(me);
  if (was && key.every((k, i) => k === was.key[i])) return was.made;
  const made = takeApart(me);
  known.set(me, { key, made });
  return made;
}
const endsOf = ledge => { const q = ledge.geom(); return q && [Math.max(0, q.x1), Math.min(env.W, ledge === FLOOR ? Math.min(q.x2, castleLeft()) : q.x2)]; };
const groundOf = o => (o.anchor ? baseOf(o.anchor) : surfaceBelow(o.x, o.y - 1).ledge);
// The surfaces it could be on: the other one's, its own, the floor. The other one can be shaken down from where it is, never up.
function surfacesFor(me, foe) {
  const own = groundOf(me), its = groundOf(foe), from = its?.geom()?.y ?? foe.y;
  return [...new Set([its, own, FLOOR])].filter(l => {
    const q = ['floor', 'edge'].includes(l?.kind) && l.geom();
    return q && !q.at && q.y >= from - 2 && landsOn(me, l) && landsOn(foe, l);
  });
}
// How much there is over `ledge`, and how much of that one takes with its builder on its head (screen pixels).
const above = ledge => { const { y, room = Infinity } = ledge.geom(); return Math.min(y - (ceiling() ?? 0), room); };
const highOf = (me, made, u) => made.tall * u + made.tall / 7 * me.s;
// How big its pixels can be on `ledge`: with its builder on its head it's under the top of the screen, and no block is larger than
// its builder's pixels.
const largest = (me, made, ledge) => Math.min(me.s, Math.floor((above(ledge) - highOf(me, made, 0) - 4 * me.s) / made.tall));
// Nothing it would be behind, and all of the floor it takes, from l to r, free to stay on (a page's content passes under the rest). xs:
// where the two of them stand. (A big attack is in front of a desktop's windows, unless the person wants it behind them.)
function shows(ledge, me, xs, l, r) {
  const { y } = ledge.geom(), all = attacksInFront() ? xs : [...xs, ...Array.from({ length: 9 }, (_, k) => lerp(l, r, k / 8))];
  return (ledge !== FLOOR || restsOnFloor(l, r)) && all.every(x => visibleOn(ledge, clamp(x, 1, env.W - 1), y, me.s));
}
// Who else stands on `ledge`, each as [from, to] on screen with a little air around it.
const othersOn = (ledge, ...two) => cast.filter(o => !two.includes(o) && o.alpha >= 0.5 && !o.held && o.anchor && baseOf(o.anchor) === ledge).map(o => { const w = halfOf(o) + 2 * o.s; return [o.x - w, o.x + w]; });
// The best place for the two of them on `ledge`, as near to `wish` as can be, between lo and hi: at(x) gives { xs, l, r, out }, where they
// stand, what all of it takes on screen, and how much further it leans out to the left and right. Nobody else stands in there; one shown by
// itself goes where it covers the fewest.
function place(ledge, me, foe, wish, lo, hi, at, shown) {
  const others = othersOn(ledge, me, foe), [first, last] = endsOf(ledge), { x1 } = ledge.geom();
  let best = null;
  for (let d = 0; d <= hi - lo; d += 4 * me.s) for (const x of [wish + d, wish - d]) {
    if (x < lo || x > hi) continue;
    const { xs, l, r, out } = at(x), from = Math.max(l, first), to = Math.min(r, last), covers = others.filter(o => o[1] > from && o[0] < to).length;
    if (covers >= (best?.covers ?? (shown ? Infinity : 1)) || !shows(ledge, me, xs, Math.max(first, l - out[0]), Math.min(last, r + out[1]))) continue;
    best = { covers, xs: xs.map(v => v - x1), zone: [from - x1, to - x1] };
    if (!covers) return best;
  }
  return best;
}
// The better one of two, the first if they are as good.
const better = (a, b) => (b && (!a || b.covers < a.covers) ? b : a);
// Where a giant of its own can go against foe: { ledge, u (the size of its pixels on screen), dir (the way it goes), step (how far
// with each), dx (where it is built), mark (where it takes hold), zone (from where to where it takes the room), all three from the
// surface's left end, high (how much it takes over it) }, or null: no room for it. Free from behind it to where the other one runs. shown: by itself, not in a duel.
export function roomFor(me, foe, made = madeOf(me), least = Math.ceil(me.s * FALL_IN), shown = false) {
  const dir = Math.sign(foe.x - me.x) || 1;
  let best = null;
  for (const ledge of surfacesFor(me, foe)) {
    const [lo, hi] = endsOf(ledge), wide = hi - lo, from = x => (dir > 0 ? x - lo : hi - x), at = d => (dir > 0 ? lo + d : hi - d);
    for (let u = largest(me, made, ledge); u >= Math.max(1, least); u--) {
      const back = (made.half + BEHIND) * u, reach = reachOf(made) * u, beyond = LUNGE * u + halfOf(foe) + 3 * me.s, most = Math.min(STEP, (wide - back - reach - beyond) / (2 * u)), its = clamp(from(foe.x), 0, wide);
      for (let step = most; step >= LEAST_STEP; step -= 6) {
        // Caught where it has fled to: at least so far from where it is now, and so far that its builder has to leap back a good way.
        const way = 2 * step * u + reach, first = back + way, last = wide - beyond, wish = clamp(Math.max(from(foe.x) + 14 * env.S, from(me.x) + (2 * step - 42) * u + reach), first, last);
        const q = place(ledge, me, foe, wish, first, last, mark => {
          const [a, b] = [at(Math.min(mark - way - back, its - halfOf(foe))), at(Math.max(mark + beyond, its + halfOf(foe)))];
          return { xs: [at(mark - way), at(mark)], l: Math.min(a, b), r: Math.max(a, b), out: dir > 0 ? [0, 8 * u] : [8 * u, 0] };
        }, shown);
        if (q) best = better(best, { ...q, ledge, u, dir, step, dx: q.xs[0], mark: q.xs[1], high: highOf(me, made, u) });
        if (best?.covers === 0) return best;
      }
    }
  }
  return best;
}
const reachOf = ({ arm }) => arm.x + arm.long * Math.sin(GRAB);
// How far a giant of two gets from its place to its own side, away from the other one, in all it does there until `end` (marks: WINS or LOSES):
// one leans far back, the other is knocked over its outer foot. In its pixels.
const sweeps = new WeakMap();
function sweep(made, marks, end) {
  const known = sweeps.get(made) ?? new Map();
  if (!known.has(marks)) {
    let far = 0;
    for (let t = BUILT; t <= end; t += 30) {
      const pose = poseAt(marks, t, 1), x = markAt(marks, 'x', t);
      for (const p of made.parts) for (const [qx, qy] of p.box) far = Math.max(far, -x - pointOf(pose, p, qx, qy).x);
    }
    sweeps.set(made, known.set(marks, far));
  }
  return known.get(marks);
}
// The same for its giant and that of another skin, face to face: { ledge, u, dir (from it to the other one), dx: [its place, the other one's],
// zone, high }. Neither of them leans out of the screen.
export function roomForTwo(me, foe, made = madeOf(me), its = madeOf(foe), shown = false) {
  const dir = Math.sign(foe.x - me.x) || 1, outs = [sweep(made, WINS, OVER), sweep(its, LOSES, APART_AT)];
  let best = null;
  if (dir < 0) outs.reverse();
  for (const ledge of surfacesFor(me, foe)) {
    if (!surfacesFor(foe, me).includes(ledge)) continue;
    const [lo, hi] = endsOf(ledge), least = Math.ceil(Math.max(me.s, foe.s) * FALL_IN);
    for (let u = Math.min(largest(me, made, ledge), largest(foe, its, ledge)); u >= least; u--) {
      const between = (made.half + APART + its.half) * u, [l, r] = dir > 0 ? [made.half, its.half] : [its.half, made.half];
      const [wideL, wideR] = outs.map(w => w * u), first = Math.max(lo + (l + 3) * u, wideL - 2 * me.s), last = Math.min(hi - (r + 3) * u, env.W - wideR + 2 * me.s) - between;
      if (first > last) continue;
      // Half way between them, but not so near an end that one of them leans out over that, if that can be.
      const mid = (me.x + foe.x - between) / 2, inL = lo + wideL, inR = hi - wideR - between, wish = clamp(inL <= inR ? clamp(mid, inL, inR) : (inL + inR) / 2, first, last);
      // (Behind the other one's place there is the heap it comes down in.)
      const heap = Math.max(its.half + 3, HEAP.x + HEAP.wide) * u, [outL, outR] = dir > 0 ? [(made.half + 3) * u, heap] : [heap, (made.half + 3) * u];
      const q = place(ledge, me, foe, wish, first, last, x => ({ xs: dir > 0 ? [x, x + between] : [x + between, x], l: x - outL, r: x + between + outR, out: [Math.max(0, wideL - outL), Math.max(0, wideR - outR)] }), shown);
      if (q) best = better(best, { ...q, ledge, u, dir, dx: q.xs, high: Math.max(highOf(me, made, u), highOf(foe, its, u)) });
      if (best?.covers === 0) return best;
    }
  }
  return best;
}
// Whether the surface still has all the room it takes, to the sides and over it (S: one of these).
function fits({ ledge, zone: [l, r], high = 0 }) {
  const q = ledge.geom(), ends = q && endsOf(ledge);
  return !!q && q.x1 + l >= ends[0] - 2 && q.x1 + r <= ends[1] + 2 && above(ledge) >= high;
}
// Whether both of them would let a giant like this loose on each other.
const alike = (me, foe) => !!foe.design.plan && foe.design.plan === me.design.plan && foe.design.fight?.ultra === me.design.fight?.ultra;
// Whose giant wins if both have one: drawn once for each duel, evenly, from numbers of its own (no other draw in the duel changes for it).
const winners = new WeakMap();
function winnerOf(D) {
  if (!winners.has(D)) winners.set(D, D.fighters[hash(Math.floor(clockNow()), ...D.fighters.map(o => Math.round(o.x))) < 0.5 ? 0 : 1]);
  return winners.get(D);
}
// Whether the giant of this fighter (f) can not come now. The duel asks before it lets one loose (mayUnleash in fights.js). Of two
// skins with room for two giants it's always the one that wins who lets them loose. (One shown by itself comes for whoever it was
// asked of, smaller where there is little room.)
export function barred(D, { me, stands }) {
  if (D.alone) return !stands;
  const foe = D.fighters.find(o => o !== me);
  return alike(me, foe) && roomForTwo(me, foe) ? winnerOf(D) !== me : !roomFor(me, foe);
}

// ---------- the blow ----------
// Rays out of the point (x, y), `far` screen pixels long; and on the ground cracks, and clouds of dust that roll off both ways.
function crash(me, x, y, far, ground) {
  const t0 = clockNow(), q = Math.max(2, Math.round(far / 34)), colors = [SOFT[0], ownColor(me, 'main'), '#FFD15C'], n = ground ? 13 : 16;
  const cracks = ground ? [-1, 1].flatMap(side => { let r = 0; return Array.from({ length: 17 }, (_, c) => { if (Math.random() < 0.4 && r < 4) r++; return [side * (c + 1), r]; }); }) : [];
  const prop = { kind: 'crash', owner: me, aboveFloor: true, draw(now) {
    const ms = now - t0, { ctx } = env, a = ctx.globalAlpha, box = (color, bx, by, w, h) => { ctx.fillStyle = color; ctx.fillRect(Math.round(bx), Math.round(by), Math.round(w), Math.round(h)); };
    if (ms > 1500) { props.delete(prop); return; }
    ctx.globalAlpha = a * 0.75 * (1 - late(ms / 1500));
    for (const [c, r] of cracks) box('#3E3229', x + (c - 0.5) * 1.6 * q, y + r * q, 1.6 * q, q);
    const k = ms / 680;
    // (Each a pile of three, the first one the highest.)
    if (ground && k < 1) for (const side of [-1, 1]) for (let i = 0; i < 18; i++) {
      const pile = Math.floor(i / 3), level = i % 3, w = q * (6.5 - 1.3 * level - 0.6 * pile + 2 * hash(i, side, 5)) * (1 - 0.55 * k), d = 2.4 * far * easeOut(k) * (1 - 0.06 * pile) - (4.5 * pile + 1.6 * level) * q;
      if (d < 0) continue;
      const h = (level * 0.72 + 0.25 * hash(i, side, 9)) * w * (1 + k);
      ctx.globalAlpha = a * 0.92 * (1 - k * k);
      box(DUST[(i + pile) % 3], x + side * d - w / 2, y - h - w, w, w);
      box(SOFT[0], x + side * d - w / 2, y - h - w, w, w / 4);
    }
    const r = ms / 300;
    if (r < 1) for (let i = 0; i < n; i++) {
      const angle = ground ? -Math.PI * (i + 0.5) / n : 2 * Math.PI * i / n, long = far * (i % 2 ? 1 : 0.68), out = long * easeOut(r);
      ctx.globalAlpha = a * (1 - r * r);
      for (let d = Math.max(0.22 * long, out - 0.5 * long * (1 - r)); d < out; d += 1.5 * q) box(colors[i % 3], x + Math.cos(angle) * d - q, y + Math.sin(angle) * d - q, 2 * q, 2 * q);
    }
    ctx.globalAlpha = a;
  } };
  props.add(prop);
}
// Feathers out of (x, y), that take their time to come down. (With nobody left on the screen that ends sooner: playergiantbody.js.)
function feathers(x, y, u, n, way = 0) {
  const t0 = clockNow(), list = [], prop = { kind: 'feathers', owner: null, aboveFloor: true, drawFront(now) {
    const { ctx } = env, a = ctx.globalAlpha, ends = cast.length ? Infinity : prop.ends ??= now + 400;
    for (const f of list) {
      const t = (now - t0) / 1000, age = Math.max((now - t0) / f.life, 1 - (ends - now) / 400), X = f.x + f.vx * t + Math.sin(t * 5) * 4, Y = f.y + f.vy * t + 0.5 * f.g * t * t;
      if (age >= 1) continue;
      ctx.globalAlpha = a * (age > 0.6 ? (1 - age) / 0.4 : 1);
      for (const [c, r, color] of FEATHER) { ctx.fillStyle = color; ctx.fillRect(Math.round(X + c * f.scale), Math.round(Y + r * f.scale), f.scale, f.scale); }
    }
    ctx.globalAlpha = a;
    if (now >= ends || now - t0 > 1900) props.delete(prop);
  } };
  for (let i = 0; i < n; i++) {
    const a = rand(-1.5, 1.5) + 0.7 * way, v = rand(12, 74) * u;
    list.push({ x: x + Math.sin(a) * v * 0.4, y: y - Math.cos(a) * v * 0.55, vx: Math.sin(a) * v * 0.45, vy: rand(-6, 9) * u, g: rand(4, 12) * u, life: rand(900, 1900), scale: Math.max(1, Math.round(u * rand(0.4, 0.8))) });
  }
  props.add(prop);
}
// Something heavy came down there: dust to both sides.
function dusty(x, y, u, wide, n) {
  for (const d of [-1, 1]) for (let k = 0; k < n; k++) fx.emit({ kind: 'square', x: x + d * rand(0.7, 1) * wide * u, y: y - rand(0, 2) * u, vx: d * rand(12, 52) * u, vy: -rand(3, 21) * u, g: 34 * u, life: rand(360, 680), size: rand(1.4, 4) * u / env.S, color: DUST[k % 3], shrink: true, fade: 0.9, aboveFloor: true });
}

// The way a fist took, behind it: add(x, y) every frame of a swing. (Its own color, also if it is somebody else's thing.)
function trailOf(me, u, owner) {
  const points = [], colors = [SOFT[0], ownColor(me, 'main')], LASTS = 230;
  const prop = { kind: 'trail', owner, layer: -1, aboveFloor: true, draw(now) {
    const { ctx } = env, a = ctx.globalAlpha;
    while (points.length && now - points[0].t > LASTS) points.shift();
    if (!points.length) props.delete(prop);
    points.forEach(({ x, y, t }, i) => {
      const left = 1 - (now - t) / LASTS, w = Math.max(1, Math.round((2 + 15 * left) * u));
      ctx.globalAlpha = a * 0.6 * left;
      ctx.fillStyle = colors[i % 3 ? 0 : 1];
      ctx.fillRect(Math.round(x - w / 2), Math.round(y - w / 2), w, w);
    });
    ctx.globalAlpha = a;
  } };
  let was = null;
  return (x, y, now = clockNow()) => {
    // (Nothing behind one that hardly moves.)
    const fast = was && Math.hypot(x - was.x, y - was.y) > 0.08 * u * (now - was.now);
    if (!fast) { was = { x, y, now }; return; }
    if (!props.has(prop)) props.add(prop);
    if (was && now - was.now < 100) { const n = Math.ceil(Math.hypot(x - was.x, y - was.y) / (5 * u)); for (let k = 1; k < n; k++) points.push({ x: lerp(was.x, x, k / n), y: lerp(was.y, y, k / n), t: lerp(was.now, now, k / n) }); }
    points.push({ x, y, t: now }); was = { x, y, now };
  };
}

// ---------- a giant and who steers it ----------
// What it does, as marks: `near`, `far`: its arms, the near one is the one on the other one's side; legN, legF, stepN, stepF the same for its
// legs; x: how far it has gone that way; lean: over that way, below 0 the other way.
const markAt = (marks, k, t) => (marks[k] ? along(t, marks[k]) : 0), sidesOf = to => (to > 0 ? ['R', 'L'] : ['L', 'R']);
// The pose that makes of it at time t (giantOf). to: the way it looks (1 right, -1 left). lame: it has lost its near leg.
function poseAt(marks, t, to, lame = false) {
  const at = k => markAt(marks, k, t), [N, F] = sidesOf(to), lean = at('lean');
  return { ['arm' + N]: at('near'), ['arm' + F]: at('far'), ['leg' + N]: at('legN'), ['leg' + F]: at('legF'), ['step' + N]: at('stepN'), ['step' + F]: at('stepF'),
    crouch: at('crouch'), lift: at('lift'), rot: to * lean, on: lame || lean < 0 ? -to : to, squash: 0 };
}
// marks: what it does. swings: from when to
// when its near arm leaves a trail.
function steered(me, made, { ledge, u, to, dx, owner = me, duel }) {
  const { gen } = me, p = me.pose, s = me.s, [N, F] = sidesOf(to), q0 = ledge.geom();
  let here = { x: q0.x1 + dx, y: q0.y }, last = clockNow(), has = null, trail = null;
  const M = { me, u, to, N, F, giant: null, marks: {}, swings: [], x: 0, thumps: [], rides: false, lame: false, eyes: 'center',
    // Whether it's still ours to move: not once it does something else, or is in somebody's hand.
    get mine() { return me.gen === gen && !me.held && cast.includes(me); },
    ground() { const q = ledge.geom(); if (q) here = { x: q.x1 + dx + to * M.x * u, y: q.y }; return here; } };
  // Off the ground: from now on it's moved by hand.
  M.takesOff = () => { Object.assign(me, { anchor: null, dest: null, moving: true }); if (me !== owner) has = holding(me, owner); };
  M.builds = () => { trail = trailOf(me, u, owner); M.giant = giantOf(me, M.ground, u, to, made, { ...FIGHTS, owner, fly: FLY, takes: TAKES }); M.rides = true; last = clockNow(); };
  // The time t of the scene, for the giant and for the small one on its head.
  M.pose = t => {
    M.x = markAt(M.marks, 'x', t);
    Object.assign(M.giant.pose, poseAt(M.marks, t, to, M.lame), { eyes: M.eyes,
      squash: M.thumps.reduce((sum, [t1, k]) => (t < t1 ? sum : sum + k * Math.exp((t1 - t) / 110) * Math.cos((t - t1) / 42)), 0) });
    const f = M.swings.some(([from, end]) => t >= from && t <= end) && M.fist();
    if (f) trail(f.x, f.y);
    if (M.rides && M.mine) ride(t);
  };
  function ride(t) {
    const now = clockNow(), c = M.giant.crown(), P = M.giant.pose, going = P['step' + N] > 3 || P['step' + F] > 3, k = 1 - Math.exp((last - now) / 40);
    last = now;
    // (It rises with every row that is there: a hop from one to the next.)
    me.x = c.x; me.y = M.giant.built() ? c.y : lerp(me.y, c.y, k); me.rot = c.rot; me.rotAround = 'feet';
    if (!M.giant.built()) {
      const w = Math.sin(t / 42);
      Object.assign(p, { armL: 1.7 + 1.1 * w, armR: 1.7 - 1.1 * w, legs: Math.floor(t / 90) % 2 ? 'walkA' : 'walkB', eyes: 'center' });
      return;
    }
    Object.assign(p, { ['arm' + N]: Math.max(0, P['arm' + N]), ['arm' + F]: Math.max(0, P['arm' + F]), eyes: M.eyes,
      legs: going ? (P['step' + N] > 3 === N > 'M' ? 'walkA' : 'walkB') : Math.max(P['leg' + N], P['leg' + F]) > 0.2 ? 'spread' : 'stand' });
    const low = P.crouch > 9 ? 'squash' : 'normal';
    if (me.target.bh !== me.shapes[low].bh) setShape(me, low);
  }
  M.fist = () => M.giant.fist('arm' + N);
  // It comes down hard at t (k: how hard): the ground feels it.
  M.thump = (t, k, wide = 42) => { M.thumps.push([t, 0.09 * k]); const o = M.ground(); dusty(o.x, o.y, u, wide, Math.round(12 * k)); };
  // Down again on what it's built on, at x (screen).
  M.stands = x => {
    const q = ledge.geom(), [lo, hi] = endsOf(ledge);
    arrive(me, { ledge, dx: clamp(x, Math.min(lo + halfOf(me), hi), Math.max(hi - halfOf(me), lo)) - q.x1, rest: 'stand' });
    settled(me);
  };
  // Over, or cut short: the giant comes apart, and whoever is still up there falls from there. (frees: the duel has it again, `keeps`.)
  M.letsGo = () => { M.giant?.letGo(); if (M.mine && !me.anchor && (me === owner || has?.())) { me.y -= me.jump; settled(me); if (me !== owner) falls(me, duel); } M.frees?.(); };
  return M;
}
function settled(me) {
  Object.assign(me, { jump: 0, bob: 0, rot: 0, rotAround: 'feet' });
  Object.assign(me.pose, { armL: 'side', armR: 'side', legs: 'stand', stride: 0, eyes: 'center' });
  setShape(me, 'normal');
}
// Whoever was in somebody's hand falls from there. The two of the duel it's in, if any, do by themselves (fights.js), also when that
// has just been called off, so that there aren't two falls of the same one.
function falls(o, duel) {
  if (duel?.fighters.includes(o)) return;
  fallDown({ me: o, n: o.gen }, { dropped: true }).catch(e => { if (!(e instanceof Cancelled)) console.error(e); });
}
// A big leap, turning over backwards, to where its giant will be, for each of them. also(t): every frame, t ms from its end (below 0).
async function leapBack(g, Ms, also = () => {}) {
  const from = Ms.map(({ me }) => ({ x: me.x, y: me.y - me.jump })), S = env.S;
  const ms = clamp(300 + Math.max(...Ms.map((M, i) => Math.hypot(M.ground().x - from[i].x, M.ground().y - from[i].y))) / S * 1.1, 360, 560);
  for (const { me } of Ms) { setShape(me, 'normal', 'front'); pulse(me, 'squash'); me.pose.eyes = 'center'; }
  await animate(90, g, t => also(-ms - 90 * (1 - t)));
  Ms.forEach((M, i) => {
    const { me } = M;
    if (!M.mine) return;
    M.takesOff();
    Object.assign(me, { ...from[i], jump: 0, bob: 0, rotAround: 'center' });
    Object.assign(me.pose, { armL: 'up', armR: 'up', legs: 'spread' });
    dusty(me.x, me.y, me.s, 3, 4);
  });
  await animate(ms, g, t => {
    Ms.forEach((M, i) => {
      const { me } = M, to = M.ground(), a = from[i], turn = (Math.sign(to.x - a.x) || 1) * Math.PI * 2;
      if (M.mine) Object.assign(me, { x: lerp(a.x, to.x, t), y: lerp(a.y, to.y, to.y > a.y ? t * t : easeOut(t)), jump: 4 * clamp(Math.abs(to.x - a.x) * 0.22, 11 * me.s, 24 * me.s) * t * (1 - t), rot: turn * easeInOut(t) });
    });
    also(-ms * (1 - t));
  });
  for (const { me, mine } of Ms) if (mine) { Object.assign(me, { jump: 0, rot: 0, rotAround: 'feet' }); pulse(me, 'squash'); dusty(me.x, me.y, me.s, 4, 5); }
}
// The scene from its beginning to `end`: each of the events once ([ms, what]), and every frame. (S: the room it has.)
async function plays(g, S, end, events, frame) {
  const list = [...events].sort((a, b) => a[0] - b[0]);
  await animate(end, g, k => {
    if (!fits(S)) throw GONE;
    const t = k * end;
    frame(t);
    while (list.length && list[0][0] <= t) list.shift()[1](t);
  });
}
// What it all stood on is gone or too narrow now, or there is no room left for a giant: as far as they are up, the giants come apart in the
// air, and cushions out of there, or out of its pockets, come down on whoever it was for. The other one (foe, if it was ours to move) comes
// down too, as long as it does nothing else.
async function comesDown(g, strike, Ms = [], foe = null) {
  const { me } = g, foes = [...strike.due], t0 = clockNow(), up = Ms[0]?.giant;
  const giant = up ?? giantOf(me, () => ({ x: me.x, y: me.y }), Math.ceil(0.7 * me.s), 1, madeOf(me), FIGHTS), from = up?.crown() ?? { x: me.x, y: me.y - me.jump - heightOf(me) };
  for (const o of foes) giant.fling(o, 260, 5, from, strike.its);
  for (const M of Ms) M.letsGo();
  const high = foe && { y: foe.y, ground: surfaceBelow(foe.x, foe.y - 1).g.y };
  giant.letGo();
  if (me.anchor) Object.assign(me.pose, { armL: 'up', armR: 'up', eyes: 'center' });
  const fell = me.anchor ? null : fallDown(g, { dropped: true });
  fell?.catch(() => {});
  while (clockNow() - t0 < 440) {
    await tick(g);
    const t = (clockNow() - t0) / 1000;
    if (high && strike.due.has(foe) && strike.its(foe) && !foe.anchor && !foe.fall) foe.y = Math.min(high.ground, high.y + 150 * foe.s * t * t);
  }
  foes.forEach(strike);
  await fell;
  settled(me);
}

// ---------- alone ----------
// Its opponent: runs, ducks, and ends up in the giant's fist. `S`: the room there is.
function prey(foe, S, made, by, duel) {
  const { gen } = foe, p = foe.pose, { ledge, u, dir } = S, up = groundOf(foe) !== ledge || !foe.anchor;
  // (up: on something else, or in the air. The giant's first shake brings it down from there.)
  const drops = foe.anchor ? BUILT : -200, lands = drops + (up ? 380 : 0);
  let x0 = foe.x, y0 = foe.y - (foe.jump || 0);
  const runs = foe.design.body.side && (foe.design.moves?.walk === 'profile' || foe.design.body.side.art), sh = foe.shapes.normal, low = { bw: sh.bw + 2, bh: Math.max(3, Math.ceil(sh.bh * 0.55)), leg: Math.min(1, sh.leg) };
  const far = (...xs) => dir * Math.max(...xs.map(x => dir * x)), dx = x => x - ledge.geom().x1;
  const clear = Math.min(dir * S.mark, dir * S.dx + (made.half + 3) * u + halfOf(foe)) * dir, m0 = dx(x0), m1 = far(m0, clear), m2 = far(m1, lerp(m1, S.mark, 0.3));
  const way = [...(up ? [[drops, m0], [lands, m2]] : [[0, m0], [FLY, m1, early], [BUILT + 60, m2]]), [1980, S.mark, t => 0.75 * t + 0.25 * t * t]], hops = [[-380, 260, 6], [1540, 330, 9], [1935, 180, 6]];
  const F = { foe, held: null, up: false, struck: false, last: m0, walked: 0, get mine() { return !F.struck && foe.gen === gen && !foe.held && foe.alpha >= 0.5 && cast.includes(foe); } };
  F.runs = t => {
    if (F.open) { F.sinks(t); return; }
    if (!F.mine || F.up) return;
    if (up && t < drops) {
      x0 = foe.x; y0 = foe.y - foe.jump;
      Object.assign(p, { armL: 'up', armR: 'up', eyes: 'wide' });
      return;
    }
    const q = ledge.geom(), [lo, hi] = endsOf(ledge), x = clamp(along(t, way), lo - q.x1, hi - q.x1), down = up ? part(t, drops, lands) : 1, moved = (x - F.last) * dir, ducks = t > 1990 && t < 2350;
    F.last = x; F.walked += Math.abs(moved) / foe.s;
    if (down < 1) Object.assign(foe, { anchor: null, dest: null, moving: true, x: lerp(x0, q.x1 + x, down), y: lerp(y0, q.y, down * down), rot: dir * 0.4 * Math.sin(down * Math.PI) });
    else Object.assign(foe, { anchor: { ledge, dx: x, rest: 'stand' }, dest: null, moving: false, x: q.x1 + x, y: q.y });
    foe.jump = 0;
    for (const [from, ms, high] of hops) if (t > from && t < from + ms) { const k = (t - from) / ms; foe.jump = 4 * high * foe.s * k * (1 - k); }
    // Backwards at first, looking higher and higher up; then it turns and runs for it.
    const flees = t > Math.max(BUILT + 60, up ? lands : 0) && t < 1980, side = runs && flees, going = Math.abs(moved) > 0.05;
    if (flees !== F.flees || ducks !== F.ducks) {
      Object.assign(F, { flees, ducks });
      if (ducks) foe.target = { ...low, view: 'front', face: foe.face }; else setShape(foe, side ? 'side' : 'normal', side ? 'side' : 'front', side ? dir : foe.face);
    }
    foe.rotAround = 'feet';
    if (down === 1) foe.rot = ducks ? 0 : flees ? dir * 0.16 : dir * 0.13 * part(t, 200, 800) * (1 - part(t, 2350, 2420));
    p.stride = F.stride = F.walked / 2.2; p.legs = foe.jump || down < 1 ? 'spread' : !going ? 'stand' : side ? 'walk' : Math.floor(F.walked / 3) % 2 ? 'walkA' : 'walkB';
    const waves = Math.floor(t / 70) % 2;
    Object.assign(p, ducks ? { armL: 'up', armR: 'up', eyes: 'closed' } : { armL: flees || foe.jump ? 'up' : waves ? 'up' : 'side', armR: flees || foe.jump ? 'up' : waves ? 'side' : 'up', eyes: flees ? (dir > 0 ? 'left' : 'right') : 'wide' });
  };
  // In its fist: from where it is into it, in a moment.
  F.caught = t => { globalThis.TRACE?.('caught', F.mine, foe.gen, gen, foe.alpha, foe.held); if (!F.mine) return; setShape(foe, 'normal', 'front'); Object.assign(foe, { anchor: null, dest: null, moving: true, jump: 0 }); F.up = true; F.from = { x: foe.x, y: foe.y, t }; F.held = holding(foe, by); };
  F.hangs = (t, fist, blow) => {
    if (!F.up || !F.mine || !F.held?.() || !fist) return;
    const k = easeOut(part(t, F.from.t, F.from.t + 110)), q = ledge.geom(), swing = part(t, blow - 210, blow);
    foe.x = lerp(F.from.x, fist.x, k); foe.y = Math.min(q.y, lerp(F.from.y, fist.y + heightOf(foe) / 2, k));
    foe.rotAround = 'center'; foe.rot = swing ? -dir * 1.1 * Math.sin(swing * Math.PI) : 0.13 * Math.sin(t / 55) * k;
    Object.assign(p, { legs: 'kick', armL: Math.floor(t / 80) % 2 ? 'up' : 'side', armR: Math.floor(t / 80) % 2 ? 'side' : 'up', eyes: 'wide' });
  };
  // The blow took it: flat on the ground, and from here on it isn't ours any more.
  F.hit = x => {
    globalThis.TRACE?.('hit', F.mine, F.up, foe.gen, gen, foe.alpha);
    if (F.mine && F.up) {
      const q = ledge.geom(), [lo, hi] = endsOf(ledge), to = clamp(x, lo + halfOf(foe), hi - halfOf(foe));
      setShape(foe, 'normal', 'front');
      Object.assign(foe, { x: to, y: q.y, jump: 0, rot: 0, rotAround: 'feet', anchor: { ledge, dx: to - q.x1, rest: 'stand' }, moving: false, shape: { ...low }, nextMorph: clockNow() + 130 });
      Object.assign(p, { eyes: 'closed', armL: 'side', armR: 'side', legs: 'stand', stride: 0 });
    }
    F.struck = true;
  };
  // It didn't: the fist opens, and it comes down from there and stands. (Unless somebody else has it by now: a duel goes on.)
  F.opens = t => { if (F.mine && F.up) Object.assign(F, { up: false, open: { x: foe.x, y: foe.y, t } }); };
  F.sinks = t => {
    if (!F.mine || foe.anchor || foe.fall) return;
    const q = ledge.geom(), [lo, hi] = endsOf(ledge), k = part(t, F.open.t, F.open.t + 380), x = clamp(F.open.x, lo + halfOf(foe), hi - halfOf(foe));
    Object.assign(foe, { x: lerp(F.open.x, x, k), y: lerp(F.open.y, q.y, easeInOut(k)), rot: 0, rotAround: 'feet' });
    Object.assign(p, { legs: 'spread', armL: 'up', armR: 'up', eyes: 'wide' });
    if (k < 1) return;
    arrive(foe, { ledge, dx: x - q.x1, rest: 'stand' });
    settled(foe);
    pulse(foe, 'squash');
    F.struck = true;                                          // (nothing more to do with it)
  };
  F.letsGo = () => {
    globalThis.TRACE?.('letsGo', F.mine, F.up, F.struck, foe.gen, gen, foe.held, foe.alpha, cast.includes(foe), foe.anchor?.rest, foe.pose.stride, foe.pose.legs);
    if (p.stride === F.stride) p.stride = 0;                   // (also when it falls by now, a fall doesn't put that back; but not once it walks by itself)
    if (!F.mine) return;
    if (foe.jump) Object.assign(foe, { y: foe.y - foe.jump, jump: 0, anchor: null });      // (in the middle of a hop)
    const inAir = F.up ? F.held?.() : !foe.anchor;
    Object.assign(foe, { rot: 0, rotAround: 'feet' });
    Object.assign(p, { eyes: 'center', armL: 'side', armR: 'side', legs: 'stand', stride: 0 });
    setShape(foe, 'normal', 'front');
    if (inAir) falls(foe, duel);
  };
  return F;
}

const BLOW = 3640, DOWN = 5230;
async function alone(g, foes, strike, S, made, duel) {
  const { ledge, u, dir, step } = S, [foe, ...others] = foes, { arm, tall } = made, me = g.me;
  const M = steered(me, made, { ledge, u, to: dir, dx: S.dx }), F = prey(foe, S, made, me, duel), W = step, end = 2 * W + LUNGE;
  // Down to the middle of whoever stands there, and up again as high as there is room for.
  const mid = heightOf(foe) / 2 / u, low = clamp(arm.up - arm.long * Math.cos(GRAB) - mid, 0, 20), over = clamp(arm.up - arm.long * 0.3 - heightOf(foe) * 0.62 / u - 5, 6, 18);
  const hop = clamp((above(ledge) - heightOf(me) - 5 * me.s) / u - tall - 6, 4, 24);
  M.marks = {
    x: [[1120, 0], [1300, 0.12 * W], [1540, W, late], [1700, 1.12 * W], [1935, 2 * W, late], [3330, 2 * W], [BLOW, end, late]],
    stepN: [[1120, 0], [1330, 13, early], [1540, 0, late]], legN: [[1120, 0], [1330, 0.34], [1540, 0, late]],
    stepF: [[1540, 0], [1735, 13, early], [1935, 0, late]], legF: [[1540, 0], [1735, 0.3], [1935, 0, late], [3330, 0], [3480, 0.3], [BLOW, 0]],
    crouch: [[1935, 0], [2120, 20], [2230, over], [2350, 9], [2480, 9], [2650, low], [3060, 0], [3290, 12], [3420, 0, early], [BLOW, 21, late], [3840, 15], [4060, 0], [4200, 0], [4420, 21]],
    lift: [[3330, 0], [3480, hop, early], [BLOW, 0, late], [4060, 0], [4130, 5, early], [4200, 0, late]],
    lean: [[1120, 0], [1330, -0.075, early], [1540, 0, late], [1735, 0.075, early], [1935, 0, late], [2120, -0.03], [2340, 0.09, early], [2480, 0.07], [2650, 0.05], [3060, -0.05], [3290, -0.17], [3440, -0.12], [BLOW, 0.2, late], [3700, 0.21], [3880, 0.08], [4060, 0]],
    near: [[BUILT, 0], [1120, 0.35], [1330, 0.9], [1540, 0.3], [1735, 0.25], [1935, 0.5], [2130, 0.04], [2340, 2, early], [2480, 2.12], [2650, GRAB, late], [3060, 2.45], [3180, 2.3], [3290, 3.05], [3430, 3.1], [BLOW, 0.75, late], [3840, 0.7], [4060, 2.7], [4200, 2.5], [4420, 2.75], [4680, 2.75], [5060, 0.5]],
    far: [[BUILT, 0], [1120, 0.35], [1330, 0.2], [1540, 0.4], [1735, 1], [1935, 0.4], [2130, 1.1], [2340, 0.3, early], [2480, 0.4], [2650, 0.9], [3060, 0.5], [3290, 1.3], [BLOW, 1, late], [3840, 0.6], [4060, 2.7], [4200, 2.5], [4420, 0.3]],
  };
  M.swings = [[2110, 2360], [3400, BLOW + 20]];
  const toward = dir > 0 ? 'right' : 'left', looks = [[0, 'center'], [BUILT + 20, 'center'], [1070, 'closed'], [1130, toward], [3330, 'center'], [BLOW - 90, 'closed'], [BLOW + 130, toward], [3930, 'closed'], [4230, 'center'], [4420, toward], [5100, 'closed']];
  let hopped = null, stays = false;                            // stays: whoever it was for doesn't pop at the end, it stays where it lies or stands
  const grabs = t => { const f = M.fist(); F.caught(t); M.giant.grip = 'arm' + M.N; if (f) dusty(f.x, M.ground().y, u, 9, 4); };
  const lands = t => {
    const f = M.fist(), o = M.ground(), x = f?.x ?? o.x, hit = strike(foe);
    stays = !hit || !!duel?.friendly;
    M.giant.grip = null;
    M.thump(t, hit ? 1.7 : 0.6, 46);
    if (hit) {
      F.hit(x);
      crash(me, x, o.y, 78 * u, true);
      M.giant.sheds('arm' + M.N, 1, dir * 30, -90);
      M.giant.spills(x, o.y - 5 * u, 16, 200 * u / me.s, 0.7 * dir);
      feathers(x, o.y, u, 34, 0.3 * dir);
    } else F.opens(t);
    for (const one of others) M.giant.fling(one, 300, 5, { x, y: o.y - 10 * u }, strike.its);
    if (M.mine) pulse(me, 'squash');
  };
  try {
    await leapBack(g, [M], F.runs);
    M.builds();
    await plays(g, S, DOWN, [
      ...looks.map(([t, eyes]) => [t, () => { M.eyes = eyes; }]),
      [BUILT + 10, t => M.thump(t, 0.8)], [1540, t => M.thump(t, 1.1)], [1935, t => M.thump(t, 1.3)],
      // It brushes the ground, and a cushion stays there.
      [2165, () => { const f = M.fist(); M.giant.sheds('arm' + M.N, 1, dir * 34, -52); if (f) dusty(f.x, M.ground().y, u, 8, 6); }],
      [2645, grabs], [BLOW, lands], [BLOW + 300, () => others.forEach(strike)], [4200, t => M.thump(t, 0.5)],
      [4440, () => { hopped = { x: me.x, y: me.y, leaps: inTheWay() }; M.rides = false; setShape(me, 'normal'); }],
      [4900, () => { if (hopped.leaps) { pulse(me, 'squash'); dusty(me.x, me.y, me.s, 4, 5); } }],
      [5010, () => { if (!hopped.leaps) hopped = { x: me.x, y: me.y, t: 5010 }; }],
    ], t => {
      M.pose(t);
      F.runs(t); F.hangs(t, M.fist(), BLOW);
      if (t < 4440 || !hopped) return;
      const f = M.fist(), q = M.ground();
      if (hopped.leaps) {
        const k = part(t, 4440, 4900);
        Object.assign(me, { x: lerp(hopped.x, beside(f.x, 6), k), y: lerp(hopped.y, q.y, k * k), jump: 4 * 9 * me.s * k * (1 - k), rot: k < 1 ? dir * 2 * Math.PI * easeInOut(k) : 0, rotAround: k < 1 ? 'center' : 'feet' });
        Object.assign(me.pose, { armL: 'up', armR: 'up', legs: k < 1 ? 'spread' : 'stand', eyes: k < 1 ? 'closed' : toward });
        return;
      }
      // A hop onto its raised hand, down with that, and off it.
      const off = hopped.t, k = off ? part(t, off, DOWN) : part(t, 4440, 4690), to = off ? { x: beside(f.x), y: q.y } : { x: f.x, y: f.y - 3.5 * u };
      Object.assign(me, { x: lerp(hopped.x, to.x, k), y: lerp(hopped.y, to.y, k), jump: 4 * (off ? 5 : 10) * me.s * k * (1 - k), rot: 0 });
      Object.assign(me.pose, { armL: k < 1 ? 'up' : 1.4, armR: k < 1 ? 'up' : 1.4, legs: k < 1 ? 'spread' : 'stand', eyes: off ? toward : 'center' });
    });
    M.stands(me.x);
    pulse(me, 'squash');
    M.giant.melts(620);
    await wait(120, g);
  } catch (e) {
    if (e !== GONE) throw e;
    F.letsGo();
    await comesDown(g, strike, [M], foe);
  } finally {
    M.letsGo();
    F.letsGo();
  }
  // Off its hand it steps to where nobody lies.
  function beside(x, air = 4) { const at = foe.x - dir * (halfOf(foe) + halfOf(me) + air * me.s); return dir * Math.min(dir * x, dir * at); }
  // Somebody is where the hand comes down (a friend that was struck and had somebody else or the end of the surface behind it, or one that
  // wasn't struck): then it doesn't ride down there, it leaps off the head.
  function inTheWay() { const x = M.ground().x + dir * (arm.x + arm.long * Math.sin(0.5)) * u; return stays && cast.includes(foe) && foe.alpha >= 0.5 && beside(x) !== x; }
}

// ---------- two of them ----------
// Marks: `A` wins, `B` hits first. Both the same way round: each one's near side is the one the other is on.
const LAST = 3360, APART_AT = 3640, HEAP_AT = 4300, CLIMBS = 4720, OVER = 5320;
// (roomForTwo works out from them how far each of the two gets.)
const LOSES = {
  x: [[1150, 0], [1400, -5], [1530, 19, late], [1680, 17], [1950, 3], [2090, 5], [2260, 24, early], [2340, 24], [2470, 8], [2560, 5], [2700, -6], [2850, -11], [3000, -6], [3150, -8], [3300, 0]],
  lean: [[1150, 0], [1400, -0.13], [1530, 0.15, late], [1680, 0.1], [1900, 0], [2090, -0.05], [2260, 0.1, early], [2340, 0.07], [2470, 0], [2560, 0], [2700, 0.12], [2850, -0.12], [3000, 0.12], [3150, -0.14], [3300, 0.06], [LAST, 0.04], [3640, -0.5, early]],
  crouch: [[1150, 0], [1400, 6], [1530, 0], [1900, 0], [2090, 18], [2260, 0, early]],
  lift: [[2160, 0], [2260, 6, early], [2380, 0, late], [LAST, 0], [3640, 34, early]],
  near: [[BUILT, 0], [1150, 0.6], [1400, 2.55], [1530, 1.35, late], [1680, 1.2], [1950, 0.5], [2090, 0.02], [2270, 2.85, early], [2350, 2.9], [2560, 3], [2700, 2.85], [2850, 2.1], [3000, 0.6], [3130, 2.7], [3290, 2.9], [3640, 2.9]],
  far: [[BUILT, 0], [1150, 0.6], [1400, 0.3], [1530, 1], [1950, 0.5], [2090, 1], [2260, 0.3], [2420, 0.7], [2700, 2.5], [2850, 0.9], [3000, 2.6], [3150, 1.1], [3290, 2.7], [3640, 2.9]],
  legF: [[2560, 0], [2700, 0.16], [2850, -0.1], [3000, 0.16], [3150, 0], [LAST, 0], [3640, 0.5]],
};
const WINS = {
  x: [[1150, 0], [1510, 2], [1620, -13, early], [1950, -4], [2090, -4], [2230, -14, early], [2340, -14], [2480, 25, late], [2640, 24], [2900, 6], [3190, 4], [LAST, 21, late], [3560, 19], [4200, 5]],
  lean: [[1150, 0], [1510, 0.03], [1610, -0.24, early], [1850, 0.04], [1950, 0], [2090, -0.05], [2240, -0.36, early], [2330, -0.33], [2470, 0.03, late], [2640, 0.08], [2900, -0.04], [3190, -0.1], [LAST, 0.13, late], [3600, 0.03], [4000, 0]],
  crouch: [[1510, 0], [1610, 5, early], [1900, 0], [2330, 0], [2470, 21, late], [2640, 20], [2900, 10], [3190, 21], [LAST, 0, late], [4330, 0], [4560, 21]],
  lift: [[LAST - 90, 0], [LAST + 40, 12, early], [3560, 0, late], [4050, 0], [4130, 6, early], [4220, 0, late]],
  near: [[BUILT, 0], [1150, 0.6], [1510, 0.75], [1610, 1.3, early], [1900, 0.4], [2090, 0.3], [2240, 0.1, early], [2340, 0.1], [2480, 0.03, late], [2620, 1.5, early], [2720, 1.5], [2900, 0.5], [3190, 0], [LAST + 10, 2.25, late], [3560, 2.75, early], [3900, 2.2], [4130, 2.9], [4330, 2.6], [4560, 0.95]],
  far: [[BUILT, 0], [1150, 0.6], [1510, 0.75], [1610, 1.9, early], [1900, 0.2]],
};
const HEAP = { x: 16, wide: 50, high: 20, seat: 11 };   // the loser's, from where its giant stood, away from the other one (seat: its builder's pixels)
async function both(g, foes, strike, S, [madeA, madeB], duel) {
  const { ledge, u, dir } = S, [foe, ...others] = foes, me = g.me;
  const A = steered(me, madeA, { ledge, u, to: dir, dx: S.dx[0] }), B = steered(foe, madeB, { ledge, u, to: -dir, dx: S.dx[1], owner: me, duel }), Ms = [A, B];
  Object.assign(A, { marks: WINS }); Object.assign(B, { marks: LOSES });
  B.swings = [[1410, 1560], [2100, 2290], [3000, 3290]];
  A.swings = [[2400, 2640], [3200, LAST + 40]];
  const toA = dir > 0 ? 'left' : 'right', toB = dir > 0 ? 'right' : 'left', looks = [[A, 1070, 'closed'], [A, 1130, toB], [A, 1530, 'closed'], [A, 1700, toA], [A, 1930, toB], [A, LAST - 60, 'closed'], [A, LAST + 60, toB], [A, 4060, 'closed'], [A, 4330, toB],
    [B, 1100, 'closed'], [B, 1160, toA], [B, 1700, 'closed'], [B, 1880, toA], [B, 2560, 'center'], [B, 2720, toA], [B, 2860, 'center'], [B, 3010, toA], [B, LAST, 'closed']];
  let shot = null, landed = null, climbs = null;          // landed: its loser's place, once it is down there
  // Where a blow lands, half way between a fist and what it hits.
  const at = (M, k = 6) => { const f = M.fist() ?? M.ground(); return { x: f.x + M.to * k * u, y: f.y }; };
  const first = t => {
    const p = at(B);
    crash(me, p.x, p.y, 34 * u, false);
    // It goes right through, and comes out on the other side: up it whirls, higher than the head.
    const o = A.giant.fist('arm' + A.F);
    if (o) { crash(me, o.x + dir * 12 * u, o.y - 8 * u, 26 * u, false); feathers(o.x, o.y, u, 14, -dir); A.giant.spills(o.x, o.y, 5, 110 * u / me.s, -dir); }
    A.giant.loses('arm' + A.F, -dir * 62 * u / me.s, -205 * u / me.s, -dir * 9);
    A.giant.spills(p.x, p.y, 4, 90 * u / me.s, -dir);
    A.thump(t, 0.7, 40);
  };
  const foot = t => {
    const p = at(A), o = B.ground();
    crash(me, p.x, p.y, 30 * u, false);
    B.giant.loses('leg' + B.N, dir * 175 * u / foe.s, -90 * u / foe.s, dir * 13, true);
    B.lame = true;
    B.giant.spills(p.x, p.y, 5, 80 * u / foe.s, dir);
    dusty(o.x, o.y, u, 30, 8);
  };
  const last = t => {
    const p = at(A, 3), hit = strike(foe);
    for (const one of others) (hit ? B : A).giant.fling(one, 420, 6, p, strike.its);
    if (!hit) throw SAVED;
    B.frees = keeps(foe, me, duel);
    crash(me, p.x, p.y, 78 * u, false);
    A.giant.spills(p.x, p.y, 8, 120 * u / me.s, 0.5 * dir);
    feathers(p.x, p.y, u, 26, 0.4 * dir);
    A.thumps.push([t, 0.05]);
    const c = B.giant.crown();
    B.rides = false; shot = { x: c.x, y: c.y, t };
  };
  const apart = () => {
    const o = B.ground(), c = B.giant.crown();
    crash(foe, c.x, c.y + 60 * u, 60 * u, false);
    B.giant.spills(c.x, c.y + 40 * u, 16, 190 * u / foe.s, 0.6 * dir);
    feathers(c.x, c.y + 50 * u, u, 26, 0.3 * dir);
    B.giant.crumble(dir * HEAP.x, () => endsOf(ledge) ?? [o.x - 1e4, o.x + 1e4], HEAP.wide, HEAP.high, HEAP.seat * foe.s / u);
    B.giant.fluff(900, 2900);
  };
  try {
    await leapBack(g, Ms);
    if (!B.mine) throw GONE;
    for (const M of Ms) M.builds();
    await plays(g, S, OVER, [
      ...looks.map(([M, t, eyes]) => [t, () => { M.eyes = eyes; }]),
      [BUILT + 10, t => { A.thump(t, 0.8); B.thump(t, 0.8); }], [1530, first], [2380, t => B.thump(t, 0.7)], [2545, foot],
      [LAST, last], [LAST + 200, t => A.thump(t, 0.6)], [APART_AT, apart], [LAST + 420, () => others.forEach(strike)], [HEAP_AT, () => lands()], [4220, t => A.thump(t, 0.5)],
      [CLIMBS, () => { climbs = { x: me.x, y: me.y }; A.rides = false; setShape(me, 'normal'); }],
    ], t => {
      if (!landed && !B.mine) throw GONE;
      for (const M of Ms) if (M.giant.phase !== 'heap') M.pose(t);
      if (shot && !landed && B.mine) flung(t);
      if (landed && foe.anchor === landed) foe.moving = false;   // (whoever has it in its grip says it moves: inGrip in fights.js)
      if (climbs) slides(t);
    });
    A.stands(me.x);
    pulse(me, 'squash');
    A.giant.melts(620);
    await wait(120, g);
  } catch (e) {
    if (e === SAVED) await sinks();
    else if (e === GONE) await comesDown(g, strike, Ms, foe);
    else throw e;
  } finally { for (const M of Ms) if (M !== B || !landed) M.letsGo(); }

  // The middle of the heap.
  function bed() { const { x, y } = B.ground(); return { x: x + dir * HEAP.x * u, y }; }
  // The last blow didn't take it: both giants come apart softly, and their builders come down with them.
  async function sinks() {
    const MS = 640, turned = Ms.map(M => M.me.rot);
    for (const M of Ms) M.giant.melts(MS);
    await animate(MS + 40, g, t => {
      if (t * MS >= 420) others.forEach(strike);
      Ms.forEach((M, i) => {
        if (!M.mine) return;
        Object.assign(M.me, { y: clamp(M.giant.top(), M.me.y, M.ground().y), rot: turned[i] * (1 - t) });
        Object.assign(M.me.pose, { armL: 'up', armR: 'up', legs: 'stand', eyes: 'center' });
      });
    });
    for (const M of Ms) if (M.mine && ledge.geom()) M.stands(M.me.x);
    if (!me.anchor) await fallDown(g, { dropped: true });
  }
  // Its builder goes up with the blow, turning over and over, and comes down where its giant was.
  function flung(t) {
    const k = part(t, shot.t, HEAP_AT), o = bed(), up = 80 * u;
    // (Up as far as the top of the screen, then all the way down.)
    const top = Math.max(shot.y - up, heightOf(foe)), y = k < 0.36 ? lerp(shot.y, top, easeOut(k / 0.36)) : lerp(top, o.y, late((k - 0.36) / 0.64));
    Object.assign(foe, { x: lerp(shot.x, o.x, k), y, jump: 0, rotAround: 'center', rot: dir * Math.PI * 4 * k });
    Object.assign(foe.pose, { armL: 'up', armR: 'up', legs: 'kick', eyes: 'wide' });
  }
  // Into its own cushions.
  function lands() {
    const o = bed();
    if (B.mine) { B.stands(o.x); foe.pose.eyes = 'closed'; pulse(foe, 'squash'); }
    B.frees?.();
    for (const d of [-1, 1]) B.giant.spills(o.x + d * 16 * u, o.y - 12 * u, 3, 95 * u / foe.s, 1.4 * d);
    feathers(o.x, o.y - 8 * u, u, 16);
    landed = foe.anchor ?? {};
  }
  // Down the arm that is held out: onto the shoulder, along it, and off.
  function slides(t) {
    const f = A.fist() ?? A.ground(), o = A.ground(), P = A.giant, c = { x: o.x + dir * madeA.arm.x * u, y: o.y - (madeA.arm.up - P.pose.crouch + 6) * u };
    const h = part(t, CLIMBS, CLIMBS + 230), k = part(t, CLIMBS + 230, CLIMBS + 430), off = part(t, CLIMBS + 430, OVER);
    const x = off ? lerp(f.x, f.x + dir * 3 * me.s, off) : h < 1 ? lerp(climbs.x, c.x, h) : lerp(c.x, f.x, late(k)), y = off ? lerp(f.y - 4 * u, o.y, late(off)) : h < 1 ? lerp(climbs.y, c.y, h * h) : lerp(c.y, f.y - 4 * u, late(k));
    Object.assign(me, { x, y, jump: h < 1 ? 4 * 6 * me.s * h * (1 - h) : 4 * 3 * me.s * off * (1 - off), rot: h === 1 && !off ? -dir * 0.3 : 0 });
    Object.assign(me.pose, { armL: 'up', armR: 'up', legs: 'spread', eyes: toB });
  }
}

// Struck, but still in the air: the duel leaves it alone until this is called, as whoever is in somebody's grip (inGrip in fights.js),
// and counts the blow then. (A friendly one stays where it sits, as somebody who was let go of; any other goes down.)
function keeps(foe, me, duel) {
  const f = duel?.f.get(foe), grip = { still: true, done: false, from: me };
  if (!f) return () => {};
  Object.assign(f, { heldBy: grip, hp: 1 });
  return () => { if (!grip.done) { grip.done = true; f.hp = 0; } };
}

export default {
  label: 'Giant',
  barred,
  async ultra(g, targets, blow) {
    const me = g.me, foes = targets.filter(Boolean), [foe] = foes, made = takeApart(me), duel = duelOn(), shown = !duel || !!duel.alone;
    if (!foe || !isCurrent(g)) return;
    // Each of them is struck once, if it can be: only then it's seen to be. (due: who is still to be; its(o): where one is, for what is thrown at
    // it, as long as it does what it did as this began. After that, if it was struck, where it was then; else null.)
    const due = new Set(foes), runs = new Map(foes.map(o => [o, { gen: o.gen, took: false, at: null }]));
    const its = o => {
      const q = runs.get(o);
      if (cast.includes(o) && !o.held && o.gen === q.gen) q.at = { x: o.x, y: o.y, s: o.s }; else if (!q.took) return null;
      return q.at;
    };
    const strike = o => { const q = runs.get(o); if (due.delete(o)) { its(o); q.took = blow(o) !== false; } return q.took; };
    Object.assign(strike, { due, its });
    // (The duel has asked for room, but whoever watches had a moment after that to end what they did: there may be none any more.)
    const other = alike(me, foe) && takeApart(foe), two = other && roomForTwo(me, foe, made, other, shown);
    const S = two || roomFor(me, foe, made) || (shown && (roomFor(me, foe, made, undefined, true) ?? roomFor(me, foe, made, 1, true) ?? squeezed(me, foe, made)));
    if (S) blow.claim?.(foe);
    if (two) await both(g, foes, strike, S, [made, other], duel);
    else if (S) await alone(g, foes, strike, S, made, duel);
    else await comesDown(g, strike);
  },
};
// No room anywhere, and shown all the same: as small as it gets, in the middle of what the other one stands on, if that's wide enough, or of
// the floor.
function squeezed(me, foe, made) {
  const dir = Math.sign(foe.x - me.x) || 1, way = 2 * LEAST_STEP + reachOf(made), ledge = [groundOf(foe), FLOOR].find(l => { const ends = l && endsOf(l); return ends && ends[1] - ends[0] > way + made.half; }) ?? FLOOR;
  const [lo, hi] = endsOf(ledge), { x1 } = ledge.geom(), from = (lo + hi - dir * way) / 2, at = x => clamp(x, lo, hi) - x1;
  return { ledge, u: 1, dir, step: LEAST_STEP, dx: at(from), mark: at(from + dir * way), zone: [lo - x1, hi - x1] };
}
