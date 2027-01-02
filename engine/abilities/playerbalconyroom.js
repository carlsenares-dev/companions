// Where there's room for a balcony of blocks (playerbalcony.js): in the open air beside an end of the edge it stands on. The same question
// is asked before it's chosen (`room` of the ability: engine/idle-room.js), once more as it begins, and then in every frame: meanwhile its
// window can be dragged along, made wider or narrower, or closed. Not an ability itself.

import { clockNow } from '../clock.js';
import { env } from '../core.js';
import { fits, heightOf } from '../companion.js';
import { closestIn, leftFree } from '../apart.js';
import { alongEdge, piecesUnder } from '../edges.js';
import { baseOf } from '../travel.js';
import { layered, openAir, sameLine, showsAt, visibleOn, windowList, zOfLedge } from '../world.js';

// All in its pixels.
export const BEFORE = 9;         // it stands this far from the end before and after
const OUT = 39, IN = 20, DOWN = 8;      // so far out over the end goes what is seen of it while it's there, so far in, and so far down: measured (tools/playerbalcony.test.mjs)
const TALL = 18, OVER = 3;       // ... when it is so high (a hat leans over so much further, too), and it goes that much higher than it is
const HALF = 6;                  // half of it as it stands, with its arms
const BACK = 60;                 // it goes this far in at most, when somebody has come to where it stood before
const APPROACH = 175;            // about 8 seconds of walking leaves the whole move under about 32 seconds
const INSET = 2;                 // a window goes on a little beyond the end of its edge
const ASKS = 250;                // ms between two looks at the others
const FAR = 1e7;                 // (screen pixels: beyond every end)

// The end `dir` (1 the right one, -1 the left one) of the edge that `me` stands on, and the room there.
export function endOf(me, dir) {
  let on = baseOf(me.anchor), edge = alongEdge(on), last = null, asked = -Infinity, wanted = false;
  const outer = () => edge.pieceAt?.(dir * FAR) ?? on;
  // The last piece of the edge there, as it is now, or null once that's gone. (A line in a window can be told by another name from one moment
  // to the next: then it's the one that is there now.)
  function piece() {
    let q = outer().geom();
    const now = !q && last && sameLine(on, last.x - dir * BEFORE * me.s, last.y);
    if (now) { on = now; edge = alongEdge(on); q = outer().geom(); }
    if (q) last = { x: dir > 0 ? q.x2 : q.x1, y: q.y };
    return q;
  }
  // Whether the edge really ends there: not where the screen ends, nor beside a camera notch (`from`, `to`, `inside`: runtime/README.md).
  const ends = q => (dir < 0 ? q.from == null : q.to == null && !(q.inside && !q.edge && (q.from == null || q.x1 <= 0)));
  const tall = () => heightOf(me) + OVER * me.s, hat = () => Math.max(0, heightOf(me) / me.s - TALL);
  // The box from `a` to `b` (its pixels, outward from the end) that all of it is in, on screen.
  const box = (a, b, down = DOWN) => { const { x, y } = last, s = me.s, u = x + dir * a * s, v = x + dir * b * s; return { l: Math.min(u, v), r: Math.max(u, v), t: y - tall(), b: y + down * s }; };
  const spotAt = x => { const l = edge.pieceAt?.(x) ?? on, q = l.geom(); return q && x >= q.x1 - 1 && x <= q.x2 + 1 ? { ledge: l, dx: x - q.x1, rest: 'stand' } : null; };
  // The spot under its feet when they are `r` of its pixels out from the end (right at the end when only the rest of it is over the edge
  // still), or null: nothing is there but its blocks.
  const under = r => (piece() ? spotAt(last.x + dir * r * me.s) ?? (spotAt(me.x) && spotAt(last.x)) : null);
  // When the move ends early, look under its current feet on the screen.
  function support() {
    const spot = piece() && spotAt(me.x), q = spot && spot.ledge.geom();
    return q && q.y === me.y && fits(me, spot.ledge) && showsAt(on, me.x, q.y) ? spot : null;
  }
  function path(from, to) {
    const l = Math.min(from, to), r = Math.max(from, to), high = tall();
    if (l === r) return !!spotAt(l);
    // The pieces must cover the whole walk, including any seam between them.
    const pieces = piecesUnder(outer(), l, r).map(p => p.geom()).filter(Boolean).sort((a, b) => a.x1 - b.x1);
    let upTo = l;
    for (const q of pieces) {
      if (q.x1 > upTo || q.y !== last.y || (q.room != null && q.room < high)) break;
      upTo = Math.max(upTo, q.x2);
      if (upTo >= r) return true;
    }
    return false;
  }

  // Whether there's room for all of it from `from` on (how far in it stands). `first`: nothing of it is there yet. Then no window at all may be
  // where it would be. Later one in front of its own just covers it, like anybody who stands there (cover.js), unless that covers the end itself.
  function good(from = -BEFORE, first = false) {
    const q = piece();
    if (!q || q.at || !ends(q)) return false;
    const { x, y } = last, s = me.s, whole = edge.geom(), other = dir > 0 ? Math.max(0, whole.x1) : Math.min(env.W, whole.x2);
    if (Math.abs(x - other) < 2 * BEFORE * s || !showsAt(on, x - dir, y)) return false;
    const { l, r } = box(Math.min(from - HALF, -IN - hat()), 0), high = tall();
    if (!piecesUnder(outer(), l, r).every(p => { const { room } = p.geom(); return (room == null || room >= high) && fits(me, p); })) return false;
    const wins = windowList(), z = zOfLedge(on);
    if (wins.some(w => w.z > z && w.l <= x && x <= w.r && w.t <= y && y < w.b)) return false;
    const its = wins.filter(w => w.id === on.ownerId), skip = new Set((!first && layered() ? wins : its).map(w => w.id));
    if (first && !(its.every(w => dir * ((dir > 0 ? (w.ahead ?? w).r : (w.ahead ?? w).l) - x) <= INSET * s) && visibleOn(on, x - dir * BEFORE * s, y, s))) return false;
    return openAir(box(0, OUT + hat()), { skip });
  }
  // Whether nobody is there from `from` on, or on the way there, nor anything they built, but `own`.
  function clear(from, how) {
    const { x, y } = last, { l, r, t, b } = box(Math.min(from - HALF, -IN - hat()), OUT + hat());
    return leftFree(me, x, x, y, { l: l - x, r: r - x, t, b }, { least: 0, ...how }).length > 0;
  }
  // What it is on out there, for whoever asks what somebody moves along (me.along: the runtime does, and what is in front of whom). It's only its
  // own: no surface that anybody else could find. It goes wherever the end goes, and is gone when there's no room any more: then it falls from
  // where it is, unless there is something under its feet (r(): how far out they are). lasts(): whether it's still there at all. (Not by its run: the
  // frame in which something else begins for it would find nothing under it, and let it fall.)
  const ledge = (lasts, r) => {
    // Only the seam can move the ledge during a run. A size change ends the move.
    const back = BACK * me.s, out = (OUT + hat()) * me.s;
    return {
      id: 'playerbalcony', kind: 'balcony', weight: 0,
      get ownerId() { return on.ownerId; },
      geom() {
        const q = lasts() && piece();
        if (!q || !(good() || under(r()))) return null;
        const { x, y } = last, a = x - dir * back, b = x + dir * out;
        return { x1: Math.min(a, b), x2: Math.max(a, b), y, told: q.told };
      },
      pieceAt(x) { return spotAt(x)?.ledge ?? this; },
    };
  };
  piece();
  return {
    // Where it is now, on screen (where it was last, once it's gone), and where the edge begins that it stays on while it walks.
    at() { piece(); return last; },
    begins: () => edge.geom()?.x1 ?? last.x,
    edge: () => edge,
    good, under, support, path, ledge,
    // Whether there's room now, from where it stands, and nobody in the way.
    free() {
      if (!last) return false;
      const from = dir * (me.x - last.x) / me.s;
      return Math.abs(from + BEFORE) <= APPROACH && good(from, true) && path(me.x, last.x - dir * BEFORE * me.s) && clear(from);
    },
    // Whether somebody else needs the place by now: rests there, or is on the way there. (Who just comes past doesn't.)
    wanted(own) {
      const now = clockNow();
      if (!wanted && now - asked >= ASKS) { asked = now; wanted = !clear(-BEFORE, { own, passing: false }); }
      return wanted;
    },
    // How far in it stands afterwards, or null if there's nowhere free. With `here`, check just that point.
    home(own, here = null) {
      const { x, y } = last, s = me.s, w = HALF * s, q = under(-BEFORE)?.ledge.geom(), spot = x - dir * BEFORE * s;
      if (!q) return null;
      const lo = dir > 0 ? Math.max(q.x1 + BEFORE * s, x - BACK * s) : spot, hi = dir > 0 ? spot : Math.min(q.x2 - BEFORE * s, x + BACK * s);
      const to = closestIn(leftFree(me, here ?? lo, here ?? hi, y, { l: -w, r: w, t: y - tall(), b: y }, { own, passing: false }), spot);
      return to === null ? null : Math.abs(x - to) / s;
    },
    takes: () => box(-IN - hat(), OUT + hat()),
  };
}

// At which end there's room for it: 1 the right one, -1 the left one (the nearer one, if there is at both), 0 neither.
export function openEnd(me) {
  const base = me.anchor && baseOf(me.anchor), q = base?.geom();
  if (!q || base.kind !== 'edge') return 0;
  const near = me.x - q.x1 < q.x2 - me.x ? -1 : 1;
  return [near, -near].find(dir => endOf(me, dir).free()) ?? 0;
}
