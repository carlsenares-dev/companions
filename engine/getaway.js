// Out of the way of a big attack in the last moment (abilities/miss.js), when two gods fight. The attack says where nothing of it will be ("clear"),
// findWay looks where that is here and whether there is room to stand, and getAway goes there: in one leap that begins when it is almost too late,
// or low over the ground where the companion has a way of its own that is quick enough (`quick` beside its travel). What flies up where it leaps
// off and comes down is its own as well (`leaves` beside its travel: Zeus' crackle, Poseidon's splash). Part of fight-help.js, which brings
// what the duel knows (span, crowded, face, drop).
import { env, clamp, lerp, easeOut, easeInOut, tick, wait, animate } from './core.js';
import { clockNow } from './clock.js';
import { arrive, landsOn, ledgesFor, pulse, resetPose, scaleOf, spanOf, spotPoint } from './companion.js';
import { baseOf } from './travel.js';
import { FLOOR, visibleOn, windowList } from './world.js';
import { ability } from './abilities.js';
import { ownTravel } from './catalog.js';
import { arcHeight } from './abilities/bounce.js';
import { happyHop } from './acts.js';
import { room } from './abilities/miss.js';
import * as fx from './particles.js';

const RISE = 360, CROUCH = 70, LANDS = 170;             // ms: in the air before the blow, down on its knees before that, and down again after it
const AGAIN = 220;                                      // ms: so long before it comes down it looks once more where that is
const NEAR = 0.22;                                      // rather no further than this, of the screen's width
const DUST = ['#E9E2D8', '#D8CFC2'];
const half = me => Math.max(...spanOf(me).map(Math.abs)) * me.s, height = me => (me.shape.bh + me.shape.leg) * me.s;
const own = (me, what) => { for (const id of ownTravel(me.design)) { const its = ability(id); if (its?.[what]) return { id, [what]: its[what] }; } return null; };

// So far from the empty place nothing of the attack comes down, for all of its body.
const clearOf = me => room() + half(me) + 3 * env.S;
// Whether it can come down at x on that surface: not on the one it gets away from, nor on anybody else, and where it shows.
const free = (me, by, home, crowded, ledge, x, y, wins) => (Math.abs(y - home.y) >= height(by) + 4 * env.S || Math.abs(x - home.x) >= half(by) + half(me) + 10 * env.S)
  && !crowded(me, x, y) && visibleOn(ledge, x, y, me.s, wins);

const highest = (me, place) => place.y - height(me) - 3 * env.S;         // (all of it stays on the screen)

// How `me` gets away from what `by` has coming for it, from `place` ({ x, y }: where it stands): the best of the attack's ways there is room for, and
// null where there is none. `home`: where that one stands when it doesn't attack, and will again.
// { spot, over, after, early, low }: where it comes down, and as in the attack's ways.
export function findWay(me, by, place, ways, { span, crowded, home = by, ledges = ledgesFor(me) }) {
  const S = env.S, W = env.W, H = env.H, top = highest(me, place), wins = windowList(), here = me.anchor && baseOf(me.anchor), g0 = here?.geom();
  if (!g0) return null;
  const surfaces = [here, ...ledges.filter(l => l.id !== here.id && (l.kind === 'edge' || l === FLOOR) && Math.abs(l.geom()?.y - place.y) < 0.6 * H && landsOn(me, l))];
  // (First what is near, then as far as it goes.)
  const beside = ways.filter(way => way.side);
  for (const { side, most = 1, ...way } of [...beside.map(way => ({ ...way, most: NEAR })), ...beside, ...ways.filter(way => !way.side)]) {
    if (way.over > top) continue;                         // (any lower it would go right through it)
    const goes = { after: 0, over: 0, ...way };
    if (!side) return { ...goes, spot: { ledge: here, dx: place.x - g0.x1, rest: 'stand' } };
    for (const ledge of surfaces) {
      const sp = span(me, ledge);
      if (!sp || sp.g.y < height(me) + 6 * S) continue;
      for (let far = clearOf(me), d = far; d < far + most * W; d += 6 * S) {
        const x = place.x + side * d;
        if (x < sp.lo || x > sp.hi) break;
        if (free(me, by, home, crowded, ledge, x, sp.g.y, wins)) return { ...goes, spot: { ledge, dx: x - sp.g.x1, rest: 'stand' } };
      }
    }
  }
  return null;
}

// Where it comes down (at `to`, when that was chosen), looked at once more: the place may have gone along with its window, or somebody stands there by
// now. Then it's the nearest free one on the same surface, still clear of the attack. Without one it stays as it was.
function looksAgain(me, by, place, way, to, { span, crowded, home = by }) {
  const { ledge, rest } = way.spot, now = spotPoint(me, way.spot), sp = span?.(me, ledge), side = Math.sign(to.x - place.x), wins = windowList();
  if (!sp) return way;
  const ok = x => (side ? free(me, by, home, crowded, ledge, x, sp.g.y, wins) : !crowded(me, x, sp.g.y));      // (straight up it comes down where it stood)
  if (now && Math.abs(now.x - to.x) <= 2 * half(me) && ok(now.x)) return way;
  for (let d = 0; d < env.W; d += 3 * env.S) for (const x of [to.x + d, to.x - d]) {
    if (x >= sp.lo && x <= sp.hi && (!side || (x - place.x) * side >= clearOf(me)) && ok(x)) return { ...way, spot: { ledge, dx: x - sp.g.x1, rest } };
  }
  return way;
}

// It goes, `ms` before the blow that comes down on `place`. Whatever it was doing has ended. (Without a way any more it's up, as high as it can.)
export async function getAway(g, by, place, way, ms, kit) {
  const { face, drop } = kit;
  const me = g.me, S = env.S, from = { x: me.x, y: me.y };
  if (!me.anchor || !spotPoint(me, me.anchor)) return drop(g);
  way ??= { spot: me.anchor, over: clamp(0.5 * env.H, 20 * S, Math.max(20 * S, highest(me, from))), after: 900 };
  const blow = clockNow() + ms - (way.early ?? 0);
  const leap = own(me, 'leaves')?.leaves ?? (() => fx.burst(me.x, me.y, me.s, DUST, 8, 9, 0, 320));
  const to = spotPoint(me, way.spot);
  if (!to) return drop(g);
  // (Its own way is low over the ground: not where the other one stands in between.)
  const past = (by.x - from.x) * (to.x - by.x) > 0 && Math.abs(by.y - from.y) < height(by), quick = !way.over && !past && own(me, 'quick');
  resetPose(me);
  Object.assign(me, { rot: 0, rotAround: 'feet', jump: 0, bob: 0 });
  face(me, by);
  // It sees it coming.
  const dir = Math.sign(to.x - from.x) || Math.sign(from.x - by.x) || 1, last = blow - (quick ? 520 : RISE + CROUCH);
  Object.assign(me.pose, { eyes: 'wide', armL: 'up', armR: 'up' });
  while (clockNow() < last) { await tick(g); me.rot = dir * (0.05 + (Math.floor(clockNow() / 45) % 2 ? 0.02 : -0.02)); }
  me.rot = 0;
  if (quick) {
    way = looksAgain(me, by, place, way, to, kit);
    Object.assign(me, { moving: true, anchor: null, dest: way.spot, hurry: true });
    try { await ability(quick.id).travel(way.spot, g); } finally { me.hurry = false; }
    if (spotPoint(me, way.spot)) arrive(me, way.spot); else me.moving = false;
  } else await leaps(g, by, place, way, to, dir, blow, leap, kit);
  if (!me.anchor) await drop(g);
  // Phew. It looks at where it stood, and hops for joy.
  face(me, place);
  me.pose.eyes = 'wide';
  await wait(260, g);
  face(me, by);
  await happyHop(g, 1);
  face(me, by);
}

async function leaps(g, by, place, way, to, dir, blow, leap, kit) {
  const me = g.me, S = env.S, x0 = me.x, y0 = me.y, d = Math.abs(to.x - x0), light = (me.design.moves?.pace ?? 1) >= 1;
  pulse(me, me.view === 'side' ? 'sideSquash' : 'squash');
  await wait(CROUCH, g);
  // As high as it has to be at the blow; else a leap of its own height, or close over the ground, well on its way by then.
  const t0 = clockNow(), rise = Math.max(240, blow - t0), falls = way.over ? Math.max(300, way.after + (way.early ?? 0)) : Math.max(LANDS, way.after), all = rise + falls;
  const most = highest(me, { y: y0 }), high = way.over ? Math.min(way.over, Math.max(20 * S, most)) : way.low ? 4 * S : clamp(0.45 * d, 26 * S, Math.max(26 * S, Math.min(0.3 * env.H, most)));
  const arc = way.over ? high : arcHeight(to.y - y0, high), size = me.s, turns = !light || way.low ? 0 : way.over && way.after > 500 ? 2 : 1;
  leap(me, me.x, me.y);
  Object.assign(me, { moving: true, anchor: null, dest: way.spot, rotAround: 'center' });
  Object.assign(me.pose, { eyes: 'wide', armL: 'up', armR: 'up', legs: me.view === 'side' ? 'walk' : 'spread' });
  let end = to, looks = false, turn = null;
  try {
    await animate(all, g, t => {
      const at = t * all, k = way.over ? easeInOut(t) : easeOut(t);
      if (!looks && at >= all - AGAIN) {
        looks = true;
        const now = looksAgain(me, by, place, way, to, kit);
        if (now !== way) { way = now; me.dest = way.spot; turn = { x: me.x, at }; }
      }
      end = spotPoint(me, way.spot) ?? end;
      me.x = turn ? lerp(turn.x, end.x, at < all ? (at - turn.at) / (all - turn.at) : 1) : lerp(x0, end.x, k);
      me.y = lerp(y0, end.y, way.over ? easeInOut(t) : t);
      me.jump = way.over ? high * (at < rise ? easeOut(at / rise) : 1 - ((at - rise) / falls) ** 2) : 4 * arc * t * (1 - t);
      me.rot = turns ? dir * turns * 2 * Math.PI * easeInOut(t) : dir * (way.low ? 0.4 : 0.25) * Math.sin(Math.PI * t);
      me.s = Math.round(lerp(size, scaleOf(me), t));
    });
  } finally { Object.assign(me, { rot: 0, rotAround: 'feet', jump: 0 }); }                    // (cut short, the duel lets it fall from where it was seen)
  Object.assign(me.pose, { armL: 'side', armR: 'side', legs: 'stand' });
  // (Where it was going may have gone meanwhile.)
  if (!spotPoint(me, way.spot)) { me.moving = false; return; }
  arrive(me, way.spot);
  pulse(me, me.view === 'side' ? 'sideSquash' : 'squash');
  leap(me, me.x, me.y, true);
}
