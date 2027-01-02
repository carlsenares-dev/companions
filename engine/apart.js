// Companions don't stand inside one another: where there is room beside the others, and who is drawn over whom.
//
// Whoever looks for a place asks freeBeside() which stretches of a surface the others leave: choosing a spot, a short walk
// along what it is on, a nap in a corner, a cushion fort, a place a page asks for. What puts somebody down without looking
// (a fall, a game cut short, a window moved with somebody on it) is put right afterwards: createLooks() sees two that rest
// over each other, and one of them steps aside.
import { clockNow, later } from './clock.js';
import { env, clamp } from './core.js';
import { baseOf, cast, bodyAt, spotPoint, spotScale, takesPlace } from './companion.js';
import { unseen } from './cover.js';
import { props } from './stage.js';

const LEAST = 20;              // no two stand closer than this, from feet to feet, however small they are (pixels of a drawing)
const NEAR = 110;              // from feet to feet: farther away than this, nobody is near (pixels of a drawing)
const CROWDED = 0.05;          // so much a place counts at least, however many are near it, next to one with nobody near
const TOUCH = 3;               // their bodies may be over each other by so much (pixels of the smaller one's drawing)

// The stretches of a surface that the others leave free for `me`: free(lo, hi, y, s, body) → [[from, to], ...], where its
// middle can be between lo and hi at the height y. `s`: the scale LEAST is counted in. `body`: its box there with its middle
// at 0 (bodyAt); without it only LEAST counts, for whoever has to make do with that. The others count where they are now
// and where they are going, as large as they are there. `but`: those that don't; `boxOf`: the room one takes, where that is
// more than its body; `over`: how far the two may be over each other (below 0: that much between them); `least`: in place of
// LEAST, for whoever has to squeeze in; `passing: false`: whoever is on the way, or in the hand, counts only where they are
// going, for whoever has a place already and doesn't mind who comes past it.
export function freeBeside(me, { but = [], boxOf = bodyAt, over = TOUCH, least = LEAST, passing = true } = {}) {
  const taken = [];
  for (const o of cast) {
    if (o === me || but.includes(o) || !takesPlace(o)) continue;
    if (passing || !(o.moving || o.held)) taken.push({ x: o.x, y: o.y, s: o.s, box: boxOf(o, o.x, o.y, o.s, o.anchor?.rest) });
    const to = o.dest && spotPoint(o, o.dest), s = to && spotScale(o, o.dest);
    if (to) taken.push({ ...to, s, box: boxOf(o, to.x, to.y, s, o.dest.rest) });
  }
  // (And what a thing keeps free for those it is for: `keeps` of it, the box on screen, or null for one of them.)
  for (const p of props) { const box = p.keeps?.(me); if (box) taken.push({ s: 0, box }); }
  return (lo, hi, y, s, body = null) => {
    let free = lo <= hi ? [[lo, hi]] : [];
    const without = (from, to) => { free = free.flatMap(([a, b]) => (to <= a || from >= b ? [[a, b]] : [[a, from], [to, b]].filter(([p, q]) => p <= q))); };
    for (const o of taken) {
      const near = Math.sqrt(Math.max(0, (least * s) ** 2 - (o.y - y) ** 2)), touch = over * Math.min(s, o.s);
      if (near) without(o.x - near, o.x + near);
      if (body && Math.min(body.b, o.box.b) - Math.max(body.t, o.box.t) > Math.max(0, touch)) without(o.box.l + touch - body.r, o.box.r - touch - body.l);
    }
    return free;
  };
}
// The same between lo and hi at the height y, but for what somebody built as well (`takes` of a thing: the box it takes on screen), all but
// `own`: for whoever wants to build something there itself. how: as for freeBeside.
export function leftFree(me, lo, hi, y, body, { own = null, ...how } = {}) {
  const { s } = me;
  let free = freeBeside(me, { over: -1, ...how })(lo, hi, y, s, body);
  for (const p of props) {
    const o = p !== own && p.takes?.();
    if (!o || o.b <= body.t || o.t >= body.b) continue;
    const from = o.l - body.r - s, to = o.r - body.l + s;
    free = free.flatMap(([a, b]) => (to <= a || from >= b ? [[a, b]] : [[a, from], [to, b]].filter(([u, v]) => u <= v)));
  }
  return free;
}
// How much a place counts for one that goes somewhere by itself, by how close others are to it or are going to be: likes(x, y) → 1 where
// nobody is near, less the closer they are and the more there are, and never nothing. It only weighs what chance decides, so they
// spread over the screen without having places of their own, and two do end up side by side now and then. (Those behind
// windows don't count: nobody sees them there. Who goes to somebody on purpose doesn't ask.)
export function roomAround(me) {
  const others = cast.filter(o => o !== me && takesPlace(o) && !unseen(o)).map(o => (o.dest && spotPoint(o, o.dest)) || { x: o.x, y: o.y });
  return (x, y) => {
    let likes = 1;
    for (const o of others) {
      const near = Math.hypot(o.x - x, o.y - y) / (NEAR * env.S);
      if (near < 1) likes *= near ** 2;                        // (whoever is nowhere, NaN, is not near)
      if (likes <= CROWDED) return CROWDED;
    }
    return likes;
  };
}
// The place in such stretches that is closest to x, or null.
export const closestIn = (free, x) => free.reduce((best, [a, b]) => {
  const at = Math.min(Math.max(x, a), b);
  return best === null || Math.abs(at - x) < Math.abs(best - x) ? at : best;
}, null);

// ---------- coming down together ----------
const SOON = 1000;             // ms: a fall that begins later than this has nothing to do with it any more
let parted = [];               // the two that it was for last, until both of them rest beside each other
// What these two did together is broken off (a duel whose window closes, somebody picks one of them up): up in the air, or with nothing under
// them any more, they would come down at one and the same place. Whoever falls comes down beside the other: on the side it is on, or on the far
// one where there is no room for it, and where nobody else stands, if there is such a place. Of each only the fall that comes of this counts, not
// where it goes later, and not where a person puts it. (Where neither falls and they end up over each other, one is asked to step aside at the next look.)
export function comeDownApart(a, b) {
  parted = [a, b];
  const until = clockNow() + SOON, way = Math.sign(b.x - a.x) || 1, fell = new Set(), landed = new Set(), sides = new Map();
  const falling = me => {
    if (me.fall?.byHand || me.fall?.thrown) landed.add(me);
    if (me.fall) fell.add(me); else if (me.anchor && fell.has(me)) landed.add(me);
    return !!me.fall && !!me.dest && !landed.has(me);
  };
  const look = () => {
    if (a.held || b.held) return;
    const first = falling(a), second = falling(b);
    if (!first && !second && clockNow() > until) return;
    later(look, 16);
    if (first) beside(a, b, -way); else if (second) beside(b, a, way);
  };
  const beside = (me, o, side) => {
    const on = baseOf(me.dest).geom();
    if (!on) return;
    const x = o.fall?.x ?? (o.dest && spotPoint(o, o.dest)?.x) ?? o.x, { s } = me, body = bodyAt(me, 0, on.y), half = Math.max(9 * s, body.r);
    const lo = Math.max(on.x1, 0) + half, hi = Math.min(on.x2, env.W) - half, air = { over: -2, passing: false };
    if (!(lo < hi)) return;
    if (!sides.has(me)) sides.set(me, Math.abs(me.x - x) > half ? Math.sign(me.x - x) : side);
    const free = [{ ...air }, { ...air, but: cast.filter(q => q !== o) }].map(how => freeBeside(me, how)(lo, hi, on.y, s, body)).find(places => places.length);
    const its = free?.map(([from, to]) => clamp(me.fall.x, from, to)).sort((p, q) => Math.abs(p - me.fall.x) - Math.abs(q - me.fall.x));
    me.fall.x = its?.find(at => Math.sign(at - x) === sides.get(me)) ?? its?.[0] ?? (sides.get(me) > 0 ? hi : lo);
  };
  look();
}

// ---------- over each other ----------
const EVERY = 700;             // ms between two looks at everybody
const LOOKS = 3;               // looks in a row that find two over each other before one is asked to go
const HIDES = 0.4;             // over each other: as drawn, so much of the smaller one's width and as much of its height
const STAYS = 60000;           // ms one isn't asked again once it went, wherever it ended up, nor after a person put it down
const AGAIN = 10000;           // ms after a search that found no place

const share = (a0, a1, b0, b1) => Math.min(a1, b1) - Math.max(a0, b0) >= HIDES * Math.min(a1 - a0, b1 - b0);
const hides = (a, b) => share(a.l, a.r, b.l, b.r) && share(a.t, a.b, b.t, b.b);
const rests = me => !!me.anchor && !me.moving && !!me.bbox && !unseen(me);
// One that sleeps at somebody's feet (me.beneath: underfoot.js) is there on purpose.
const together = (a, b) => a.beneath === b || b.beneath === a;
const over = (a, b) => rests(a) && rests(b) && hides(a.bbox, b.bbox) && !together(a, b);
// Whether it rests over somebody just now.
export const overSomebody = me => cast.some(o => o !== me && over(me, o));

// It went (or was put where it is on purpose), or it found no place: from now on it stays there for so long.
export function stays(me, went = true) {
  me.aside = false;
  me.staysUntil = clockNow() + (went ? STAYS : AGAIN);
}

// Looks through the whole cast now and then, for the runtime. Of two that rest over each other for a while one is asked to
// step aside: me.aside is true from then on, until the next look that finds it isn't needed any more.
//   canGo(me)   whether it can be asked just now: 0 (no), 1 (once it has finished what it does) or 2 (at once)
// The one that can go sooner goes, and of two alike the one that came on screen later.
export function createLooks(canGo) {
  let next = -Infinity, before = new Map(), found = new Map();   // 'id id' -> at how many looks in a row
  return now => {
    if (now < next) return;
    next = now + EVERY;
    [before, found] = [found, before];
    found.clear();
    for (const me of cast) me.aside = false;
    if (parted.length && parted.every(rests) && !over(...parted)) parted = [];
    for (let i = 1; i < cast.length; i++) {
      const b = cast[i];
      if (!rests(b)) continue;                                 // (known at once, so nobody else has to be looked at)
      for (let j = 0; j < i; j++) {
        const a = cast[j];
        if (!over(a, b)) continue;
        const pair = `${a.design.id} ${b.design.id}`, looks = Math.max(before.get(pair) ?? 0, parted.includes(a) && parted.includes(b) ? LOOKS - 1 : 0) + 1;
        found.set(pair, looks);
        if (looks < LOOKS || a.aside || b.aside) continue;
        const [canA, canB] = [a, b].map(me => (now < me.staysUntil ? 0 : canGo(me)));
        if (canA || canB) (canA > canB ? a : b).aside = true;
      }
    }
  };
}
