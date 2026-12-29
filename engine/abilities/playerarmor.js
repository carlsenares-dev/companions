// Armor of its own for a player skin: a moon, a lion or thorns (playerarmorsets.js). It puts it on
// piece by piece (playerdressing.js), ends in a pose, and goes about its day in it for a minute
// or so; then it shakes it off again. Which one is its own goes by its colors, and it's always the same one.
// A person can also choose one under Clothes ("clothes" in the design): that one stays on.
//
// While it's worn, boards, skirts and tails swing along, and in a duel every hit knocks a piece off.
// They come back after it, one by one; the one it had put on itself and lost with is gone. A hat takes
// the helmet's place, the nightcap too.

import { clockNow } from '../clock.js';
import { effect, rand, may, animate, wait } from '../core.js';
import { standHere } from '../acts.js';
import { activityOf } from '../activity.js';
import { toLab } from '../color.js';
import { duelOn } from '../duel.js';
import { idleIsHeld } from '../companion.js';
import { bringClothes } from '../outfits.js';
import { baseOf } from '../travel.js';
import * as fx from '../particles.js';
import { LIVES } from './playerarmorlives.js';
import { SETS } from './playerarmorsets.js';
import { putOn, shakeOff, worn, dust, tidy } from './playerdressing.js';
import { drawWorn, swinging, comesOff, pieceOf, placeOf, colorOf } from './playerworn.js';

const WEARS = [45000, 90000], AGAIN = 5 * 60000;     // how long it keeps it on, and how long until it feels like it again (ms)
const FORGETS = 2 * 60000;                           // on this much longer, it's gone by itself (it had no chance to take it off)
const TALL = 16;

const setOf = key => SETS.find(set => set.id === key) || null;
const wornBy = me => setOf(me.over?.key ?? me.outfit.body);

// Its own set: green goes with thorns, red and gold with the lion, blue, grey and black with the moon.
const own = new WeakMap();
export function ownSet(design) {
  if (!own.has(design)) {
    let green = 0, warm = 0, cool = 0.05;
    for (const [name, much] of [['main', 1], ['second', 0.5], ['bright', 0.6]]) {
      const hex = colorOf(design, name);
      if (!hex) continue;
      const [, a, b] = toLab(hex);
      green += much * Math.max(0, -a); warm += much * Math.max(0, a) + much * 0.5 * Math.max(0, b); cool += much * Math.max(0, -b);
    }
    own.set(design, setOf(green > warm && green > cool ? 'thornarmor' : warm > cool ? 'lionarmor' : 'moonarmor'));
  }
  return own.get(design);
}

// ---------- worn ----------
// What it lost in a duel, and when the next piece comes back.
const lost = new WeakMap();
const lostBy = me => { if (!lost.has(me)) lost.set(me, { gone: [], hits: 0, next: 0, won: undefined }); return lost.get(me); };
function duelling(me, set, now) {
  const q = lostBy(me), duel = duelOn(), f = duel?.f.get(me), as = LIVES[set.id].as(me, now);
  // (Other armor meanwhile, or the same chosen anew: that is whole, and has pieces of its own to lose from the next hit on.)
  if (q.set !== set || q.dressed !== me.dressed) Object.assign(q, { set, dressed: me.dressed, gone: [], hits: f ? f.max - f.hp : 0, duel: null, won: undefined });
  if (f) {
    if (q.duel?.deref() !== duel) q.duel = new WeakRef(duel);          // (in other clothes by its end nobody would ever let go of all that)
    const n = set.pieces.length, hits = f.max - f.hp;
    if (hits !== q.hits) {
      // From the top down, so many a hit that the last one takes the last of them.
      const order = set.pieces.map(p => p.id).reverse(), much = Math.ceil(n * Math.min(1, hits / f.max));
      for (const id of order.slice(q.gone.length, much)) { if (isOn(me, set, id)) comesOff(me, set, id, as); q.gone.push(id); }
      q.hits = hits;
    }
    q.next = now + 1100;
  } else if (q.duel || q.won !== undefined) {
    if (q.duel) {
      q.won = q.duel.deref()?.result?.winner === me;
      q.duel = null;
    }
    q.hits = 0;
    if (me.over && q.gone.length === set.pieces.length) { me.over = null; q.gone = []; q.won = undefined; return; }
    if (now < q.next || me.alpha < 1) return;
    q.next = now + 280;
    const id = q.gone.pop(), at = id && placeOf(pieceOf(set, id), 0, as.show);
    if (id && isOn(me, set, id)) fx.star(me.x + at.x * me.s, me.y - me.jump + at.y * me.s, 420);
    if (!id) { if (q.won && effect(me, 'cheer')) LIVES[set.id].won?.(me); q.won = undefined; }
  }
}
// Off with what it put on for one duel (its: playersuit.js), and nothing stays behind of what it lost in that: the pieces it still had fall off it
// (seen: false: it is gone already). In other clothes by now it keeps those.
export function dropSuit(me, its, seen = true) {
  if (me.over !== its) return;
  const set = setOf(its.key);
  if (seen) for (const { id } of set.pieces) if (isOn(me, set, id)) comesOff(me, set, id, LIVES[set.id].as(me, clockNow()));
  me.over = null;
  lost.delete(me);
}
function isOn(me, set, id) {
  if (lostBy(me).gone.includes(id) || (me.outfit.head !== 'none' && set.hatOn === undefined && pieceOf(set, id).head)) return false;
  return me.over?.on ? me.over.on.get(id) || false : true;
}

for (const set of SETS) bringClothes(set.id, {
  high: set.high, hatted: set.hatOn === undefined ? undefined : -set.hatOn,
  state(me, now) {
    if (me.over?.until && now > me.over.until + FORGETS) { me.over = null; fx.puff(me.x, me.y - 9 * me.s, me.s); }
    duelling(me, set, now);
    const hung = swinging(me, now);
    if (hung.landed) { if (hung.landed > 45) dust(me.x, me.y - me.jump, me.s, 4); LIVES[set.id].landed?.(me, hung.landed); hung.landed = 0; }
    if (!idleIsHeld()) LIVES[set.id].goes?.(me, now, hung);     // (a host can have everything at rest: nothing grows)
    return { on: id => isOn(me, set, id), hung, bare: !set.pieces.some(p => p.head && isOn(me, set, p.id)), ...LIVES[set.id].as(me, now, hung) };
  },
  draw(b, outfit, state) {
    if (!state) state = { on: id => !(outfit.head !== 'none' && set.hatOn === undefined && pieceOf(set, id).head), bare: false, ...LIVES[set.id].as(null, b.now) };
    if (set.hatOn !== undefined && !state.bare) b.hatOn = b.top + set.hatOn;
    return drawWorn(set, b, state);
  },
});

// Room above for all of it, where it stands. Never on a line of text.
export function roomFor(me, set) {
  const base = me.anchor && baseOf(me.anchor), q = base?.geom(), tall = (TALL + 2 + set.high) * me.s;
  return !!q && base.kind !== 'text' && !q.at && (q.room == null || q.room >= tall) && me.y >= tall;
}

// ---------- the day it wears it ----------
export async function dress(g, set = ownSet(g.me.design)) {
  const me = g.me;
  await putOn(g, set, { life: LIVES[set.id] });
  const suit = worn(me);
  // It can be taken away during the pose. Keep the usual random draw at the end of a full pose.
  suit.until = clockNow() + WEARS[1];
  await LIVES[set.id].pose(g);
  suit.until = clockNow() + rand(...WEARS);
}
export const undress = (g, set = wornBy(g.me)) => shakeOff(g, set, LIVES[set.id]);

// Tries the pieces on where they belong, then packs them in reverse order.
async function tryOn(g, set, on) {
  const me = g.me, p = me.pose, pieces = set.pieces;
  const suit = on ? me.over : { key: set.id, on: new Map() };
  if (!on) me.over = suit;
  const fit = async (piece, off) => {
    p.eyes = piece.head ? 'up' : 'down';
    await animate(460, g, t => {
      p.armL = p.armR = (piece.head ? 2.6 : 0.8) * Math.sin(Math.PI * t);
      if (t >= 0.5) {
        if (off) suit.on.delete(piece.id);
        else suit.on.set(piece.id, true);
      }
    });
  };
  try {
    if (!on) for (const piece of pieces) await fit(piece, false);
    for (const eyes of ['left', 'right', 'closed']) { p.eyes = eyes; await wait(420, g); }
    if (suit) {
      suit.on ??= new Map(pieces.map(piece => [piece.id, true]));
      for (const piece of [...pieces].reverse()) await fit(piece, true);
    }
  } finally {
    if (me.over === suit) me.over = null;
    tidy(me);
  }
}

const rested = new WeakMap();                    // until when it doesn't feel like it
export default {
  label: 'Puts on armor',
  size: 'small',
  smallReach: { local: true, up: 28, left: 14, right: 14 },
  // Its own armor has been on long enough: that comes off before it does anything else of its own (acts.js).
  due: me => !!me.over?.until && !!wornBy(me) && clockNow() > me.over.until && !duelOn()?.f.has(me),
  async idle(g) {
    const me = g.me, asked = !me.idle, on = wornBy(me), now = clockNow();
    if (duelOn()?.f.has(me)) return;
    if (!may(g, 'big')) {
      const set = on || ownSet(me.design);
      if (!on && !asked && (me.outfit.body !== 'none' || now <= (rested.get(me) || 0))) return;
      standHere(me);
      if (on || roomFor(me, set)) await tryOn(g, set, on);
      return;
    }
    if (me.over && on) {                         // its own: off with it when it's time, or when asked
      standHere(me);
      if (asked || now > (me.over.until || 0)) { await undress(g); rested.set(me, clockNow() + AGAIN * activityOf(me).rest); }
      else await LIVES[on.id].pose(g);
    } else if (on) { standHere(me); await LIVES[on.id].pose(g); }                        // chosen for it: it only shows it off
    else if (asked || (me.outfit.body === 'none' && now > (rested.get(me) || 0))) {      // (someone chose other clothes: it keeps to them)
      const set = ownSet(me.design);
      standHere(me);
      if (roomFor(me, set)) await dress(g, set);
    }
  },
};
