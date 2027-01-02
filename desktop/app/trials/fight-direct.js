// Sees to it that what was chosen (fight-choices.js) does come in a fight, and soon. The fight is a real one, as it is anywhere
// (engine/fights.js), and goes on by itself but for what is set here from outside: what the two have with them, how many hits they have left, whose
// turn it is, and one attack that is asked for (`asks` on the duel).
//   place(...)     where they stand before it, when somebody is to help or to fall off a window. False: there is no such place
//   equip(...)     what they have with them, before it. What comes back puts everything back
//   directing(...) asked after every frame, from the start to the end of it
import { clamp, env, pick, tick } from '../../engine/core.js';
import { arrive, baseOf, snapShape, spanOf } from '../../engine/companion.js';
import { clockNow } from '../../engine/clock.js';
import { discoverLedges, surfaceBelow, visibleOn } from '../../engine/world.js';
import * as fx from '../../engine/particles.js';
import { duelOn } from '../../engine/duel.js';
import { admit, doing } from '../../engine/records.js';
import { plains, rangeOf } from '../../engine/fights.js';
import { DRAWN } from '../../engine/abilities/playerextras.js';
import { DRAWN as PLAYER_DRAWN } from '../../engine/abilities/playerfight.js';
import { RULES } from '../../engine/abilities/playerbedfight.js';
import { coupleOf, isSkin } from './fight-choices.js';

const SOON = 7000;               // ms: what needs a blow first, and hasn't got it by then, comes without
const GENTLE = 17;               // so far at the most a blow throws the other one, where somebody else has to find a place beside it (blows.js)
// The weapons that can be switched off. (The box and the sword are always there.)
const OTHERS = ['mace', 'bow', 'rod', 'blocks'];

const half = me => Math.max(...spanOf(me).map(Math.abs)) * me.s;
// For somebody to come and help there has to be room: the two are put on what one of them stands on, or on the floor, whichever is wide enough first,
// a little apart and with room on both sides: where the fewest others are, and as near to the middle as that goes. (In pixels at screen size. FREE: so much there is behind the left one.)
const APART = 24, FREE = 96, BESIDE = 30, END = 10;
function puts(me, ledge, x) {
  arrive(me, { ledge, dx: x - ledge.geom().x1, rest: 'stand' }); snapShape(me);
  fx.puff(me.x, me.y, me.s);
}
export function place(c, all, cast) {
  if (c.do === 'beds' && c.brings === 'fall') return atTheEdge(all[c.left], all[c.right]);
  if (!c.third) return true;
  const S = env.S, [left, right, third] = [c.left, c.right, c.third].map(id => all[id]), wide = q => q.x2 - q.x1;
  const behind = half(right) + 2 * half(third) + (BESIDE + END) * S, needs = (FREE + 2 * APART) * S + behind;
  const floors = [left, right].map(me => me.anchor && baseOf(me.anchor)).concat(discoverLedges().filter(l => l.id === 'floor')).filter(l => l?.geom() && (l.kind === 'edge' || l.id === 'floor'));
  const ledge = floors.find(l => wide(l.geom()) >= needs) ?? floors.sort((a, b) => wide(b.geom()) - wide(a.geom()))[0];
  if (!ledge) return false;
  const q = ledge.geom(), before = (FREE + APART) * S, after = APART * S + behind, middle = (q.x1 + q.x2) / 2, first = q.x1 + before, last = Math.max(first, q.x2 - after);
  const others = cast.filter(me => ![left, right, third].includes(me) && Math.abs(me.y - q.y) < 30 * S);
  const inTheWay = x => others.filter(me => me.x + half(me) > x - before && me.x - half(me) < x + after).length;
  const places = [clamp(middle, first, last)];
  for (let x = first; x <= last; x += 10 * S) places.push(x);
  const x = places.sort((a, b) => inTheWay(a) - inTheWay(b) || Math.abs(a - middle) - Math.abs(b - middle))[0];
  puts(left, ledge, x - APART * S); puts(right, ledge, x + APART * S);
  return true;
}
// On a window with a free side and a long way down there (playerbededge.js), one of them with the back to it.
const OFF = 45, DOWN = 60;
function atTheEdge(left, right) {
  const S = env.S;
  for (const ledge of discoverLedges().filter(l => l.kind === 'edge')) {
    const q = ledge.geom();
    if (!q || q.x2 - q.x1 < 2 * (OFF + APART) * S) continue;
    for (const [way, lip, near, far] of [[1, q.x2, right, left], [-1, q.x1, left, right]]) {
      const x = lip - way * OFF * S, from = x - way * 2 * APART * S, free = n => { const at = lip + way * n * S; return at > 0 && at < env.W && surfaceBelow(at, q.y + 3).g.y - q.y > DOWN * S; };
      if (![2, 10, 20].every(free) || ![x, from].every(at => visibleOn(ledge, at, q.y, S))) continue;
      puts(near, ledge, x); puts(far, ledge, from);
      return true;
    }
  }
  return false;
}

// What a player skin has with it: only what was chosen, or what it draws itself. Everything that is set here is as it was before once the fight is over
// (what comes back): its switches aren't touched, it only has others for that long.
export function equip(c, all) {
  const before = { extra: { id: DRAWN.id, late: DRAWN.late }, beds: PLAYER_DRAWN.beds, rules: { ...RULES } };
  if (c.do === 'beds') {
    PLAYER_DRAWN.beds = true;
    const comes = c.brings === 'drink' ? pick(['speed', 'leap', 'unseen']) : c.brings === 'fall' ? pick(['save', 'fall']) : c.brings;
    RULES.brings = comes === 'any' ? null : [comes];
    RULES.kinds = c.covers === 'any' ? null : [c.covers, c.covers];
  } else if (c.do !== 'fight' && [c.left, c.right].every(id => isSkin(all[id].design))) {
    PLAYER_DRAWN.beds = false;
  }
  Object.assign(DRAWN, { id: c.do === 'fight' ? undefined : {}, late: undefined });
  const me = all[c[c.by]], does = me?.does, own = c.do === 'weapon' && { ...does, ...Object.fromEntries(OTHERS.map(id => [`attack.playerfight.${id}`, id === c.which])) };
  if (own) me.does = own;
  const extra = c.do === 'armor' || c.do === 'charm' ? c.do : c.do === 'drink' ? c.which : null;
  if (extra) Object.assign(DRAWN, { id: { [me.design.id]: extra }, late: false });
  return () => {
    Object.assign(DRAWN, before.extra);
    PLAYER_DRAWN.beds = before.beds;
    Object.assign(RULES, before.rules);
    if (own && me.does === own) me.does = does;          // (not where the person has switched something meanwhile)
  };
}

// A number that makes the duel's own dice (helpRoll in engine/fight-help.js) fall like this.
function rollFor({ help, small = null, together = null }) {
  const fits = [0, 1, 2, 3, 4, 5].filter(n => (small === null || (n % 2 === 1) === small) && (together === null || (n % 3 === 0) === together));
  return (6 * Math.floor(Math.random() * 1600) + pick(fits) + (help ? 0.01 : 0.99)) / 9999;
}

// The third one is put near them, and again when they have gone on far from it, until it is called: behind the one it will strike, with room between
// them, or where there is none for it behind the other one. (Walking there would take longer than the fight. How far that is: in pixels at screen size,
// beside their bodies.)
const NEAR = 24, FAR = 90, AGAIN = 1500;
function placeNear(me, foe, small) {
  const ledge = foe.anchor && baseOf(foe.anchor), q = ledge?.geom(), S = env.S;
  if (!q) return null;
  const places = [[foe, Math.sign(foe.x - small.x) || 1], [small, Math.sign(small.x - foe.x) || -1]].map(([who, way]) => {
    const x = clamp(who.x + way * (half(who) + half(me) + BESIDE * S), q.x1 + half(me) + END * S, q.x2 - half(me) - END * S);
    return { x, gap: (way * (x - who.x) - half(who) - half(me)) / S };
  });
  const { x } = places.find(p => p.gap >= NEAR) ?? places.sort((a, b) => b.gap - a.gap)[0];
  return [ledge, x];
}
async function staysNear(g, D, foe, small) {
  const { me } = g, runs = D.watchRuns ??= new Map();
  let settled = 0;
  runs.set(me, g);                                         // (as somebody who watches: whoever is called for help is one of those)
  try {
    while (!D.result && !D.help) {
      const at = me.anchor && baseOf(me.anchor) === (foe.anchor && baseOf(foe.anchor)) && (Math.abs(me.x - foe.x) - half(foe) - half(me)) / env.S;
      const to = foe.anchor && !foe.moving && !(at !== false && at >= NEAR && at <= FAR) && placeNear(me, foe, small);
      if (to && clockNow() > settled) {
        settled = clockNow() + AGAIN;
        puts(me, ...to);
      }
      me.pose.eyes = foe.x < me.x ? 'left' : 'right';
      await tick(g);
    }
  } finally { if (runs.get(me) === g) runs.delete(me); }
}

// run(me, action): the runtime's command, for the third one.
export function directing(c, all, run) {
  const me = all[c[c.by]], sides = { left: all[c.left], right: all[c.right] }, third = c.third && all[c.third];
  const struck = c.do === 'friend' ? Object.values(sides).find(who => who !== me) : sides.right, small = struck === sides.left ? sides.right : sides.left;
  let D = null, began = null, plan = null, comes = false;
  return now => {
    const live = duelOn();
    if (live && live !== D && Object.values(sides).every(who => live.fighters.includes(who))) {
      D = live; began = null; comes = false;
      if (D.favor) D.favor.onGodResult = null;             // (what somebody asked for doesn't count)
      plan = PLANS[c.do]?.(c, D, { me, sides, third }) ?? null;
      if (plan) D.asks = who => (plan ? plan.asks(who) : null);
      // (Nobody else comes to help, and the third one does in any mode: somebody asked for it.)
      if (third && D.canHelp) D.canHelp = who => who === third && admit(who, { id: 'help', by: sides.left, asked: true }, D.fighters, doing(sides.left));
    }
    if (plan && third && !comes) { comes = true; run(third, g => staysNear(g, live, struck, small)); }
    if (!live || live !== D || !plan) return;
    if (D.endAt !== Infinity) began ??= now;
    if (began !== null) plan.each(now, now - began);
    if (!plan.came()) return;
    // (It is there: from here on they do as they like again.)
    plan = null; D.asks = null;
    for (const f of D.f.values()) for (const [key, by] of [['next', now + 400], ['runAt', 0], ['high', 0]]) if (f[key] === Infinity) f[key] = by;
  };
}

// ---------- the plans ----------
// Begins nothing by itself. (Nor is one that flies up there, out of reach.)
const still = f => Object.assign(f, { next: Infinity, runAt: Infinity, high: Infinity, counter: null });
function plainOf(me, gentle) {
  const all = plains(me, rangeOf(me) === 'far'), near = gentle ? all.filter(m => (m.blow.hits?.far ?? 0) <= GENTLE) : [];
  return pick(near.length ? near : all).id;
}

// One strikes the other, until what comes of it has come (came). before(): right before each of its blows; ready(): whether it may begin one;
// late(): it takes too long. gentle: with a blow that doesn't throw the other one far.
function oneBlow(D, by, { came, before = () => {}, each = () => {}, late = () => {}, ready = () => true, soon = SOON, gentle = false }) {
  const f = D.f.get(by), o = D.f.get(D.fighters.find(who => who !== by));
  let gone = false;
  return {
    came,
    asks: who => { if (who !== by) return null; before(); return { move: plainOf(by, gentle), fate: 'hit' }; },
    each(now, ms) {
      still(o); f.runAt = Infinity;
      f.next = ready() || ms > soon ? Math.min(f.next, now) : now + 50;
      D.calm = Math.min(D.calm, now + 100);
      each(now);
      if (ms > soon && !gone) { gone = true; late(now); }
    },
  };
}

function bigAttack(c, D, { me }) {
  const foe = D.fighters.find(who => who !== me), f = D.f.get(me), o = D.f.get(foe);
  if (c.which) f.ultra = c.which;
  if (D.gods) {
    // (The one that is losing tries it first, and it goes past. Or it doesn't.)
    const past = c.end === 'past', winner = past ? foe : me, loser = past ? me : foe;
    D.gods.tries = past;
    f.stands = o.stands = false;
    D.f.get(loser).hp = 0.5;
    return oneBlow(D, winner, { came: () => D.gods?.due || !!D.ultra, late: now => { D.endAt = now; } });
  }
  if (D.favor) {
    Object.assign(D.favor, { winner: me, roll: rollFor({ help: false, together: false }) });
    f.hp = 0.5;
    return oneBlow(D, foe, { came: () => D.favor.lastHit || !!D.ultra, late: now => { D.endAt = now; } });
  }
  // (Its last stand: one hit left, and this is what it does about that.)
  D.alone = true;
  f.stands = true; o.stands = false; o.ultra = null;
  f.hp = 1.5;
  return oneBlow(D, foe, { came: () => !!D.ultra, late: now => { f.hp = 1; D.endAt = now + 7000; } });
}

function weapon(c, D, { me }) {
  const f = D.f.get(me), foe = D.fighters.find(who => who !== me), o = D.f.get(foe), { kit } = f;
  const fits = () => { const m = kit.moves.find(q => q.id === c.which); return !!m && !!foe.anchor && !!me.anchor && kit.fits(m, foe, gapOf(me, foe)); };
  // (As soon as there is room for it, and not only some of the time.)
  const may = kit.may;
  kit.may = (who, far) => (plan.done ? may(who, far) : fits());
  const plan = {
    done: false,
    came: () => plan.done,
    asks: who => (who === me && fits() ? { move: c.which, fate: 'hit' } : null),
    each(now, ms) {
      if (f.attack?.id === c.which && f.attack.connected) plan.done = true;
      still(o);
      const free = fits() || ms > SOON;
      f.next = free ? Math.min(f.next, now) : now + 50;
      D.calm = Math.min(D.calm, now + 100);
    },
  };
  return plan;
}
const gapOf = (a, b) => (Math.abs(a.x - b.x) - half(a) - half(b)) / env.S;

// It has its sip before anybody strikes. (The other one is calm from the start: with a sip begun it may strike at once, and that would spill it.)
function drinks(c, D, { me }) {
  const f = D.f.get(me), o = D.f.get(D.fighters.find(who => who !== me));
  o.calm = true;
  return {
    came: () => {
      if (!f.kit.extra?.used) return false;
      o.calm = false;
      return true;
    },
    asks: () => null,
    each(now, ms) {
      if (ms < SOON) { still(o); f.next = now + 200; } else o.calm = false;
    },
  };
}

// Its last hit is struck off, and the charm keeps it up.
function charm(c, D, { me }) {
  const foe = D.fighters.find(who => who !== me), f = D.f.get(me), o = D.f.get(foe);
  Object.assign(f, { hp: 0.5, stands: false, ultra: null });
  Object.assign(o, { stands: false, ultra: null });
  return oneBlow(D, foe, { came: () => !!f.kit.extra?.used });
}

// One blow that a third one has to come after. Whom it is for stays where it is until then (one that shoots would be off, far from its friend), and the
// blow waits while the third one is on its way somewhere.
function blowFor(D, small, by, third, { came, late = () => {}, ...more }) {
  const f = D.f.get(small);
  f.calm = true;
  return oneBlow(D, by, { ...more, gentle: true, soon: 2 * SOON, ready: () => !!third.anchor && !third.moving && baseOf(third.anchor) === (by.anchor && baseOf(by.anchor)),
    came() { const it = came(); if (it) f.calm = false; return it; },
    late(now) { f.calm = false; late(now); } });
}

// Somebody comes to help, at the blow that would beat the one it is for. (With no way in for it just then that blow doesn't decide it, and the
// next one is tried.)
function comes(D, small, by, third, came) {
  const f = D.f.get(small);
  let own = null;
  for (const q of D.f.values()) q.stands = false;
  return blowFor(D, small, by, third, { came, before() { f.hp = 0.5; },
    each() {
      if (!D.support || D.support.askForHelp === own) return;
      const asked = D.support.askForHelp;
      D.support.askForHelp = own = (duel, target) => {
        const comes = asked(duel, target);
        if (!comes && target === small && !D.help) { f.hp = 3; if (D.favor) D.favor.checked = false; }
        return comes;
      };
    } });
}
function friend(c, D, { me, sides, third }) {
  const god = D.favor.god;
  Object.assign(D.favor, { wins: 4, roll: rollFor({ help: true, small: sides[c.winner] === me }) });
  return comes(D, me, god, third, () => !!D.help);
}

function together(c, D, { sides, third }) {
  const { left, right } = sides, couple = coupleOf(c).id;
  if (couple === 'lovers') return comes(D, left, right, third, () => !!D.help);
  if (couple === 'bits') {
    Object.assign(D.favor, { wins: 4, roll: rollFor({ help: true, small: true }) });
    return comes(D, left, right, third, () => !!D.help);
  }
  Object.assign(D.favor, { winner: left, roll: rollFor({ help: false, together: true }) });
  D.f.get(left).hp = 0.5;
  return blowFor(D, left, right, third, { came: () => D.favor.lastHit || !!D.ultra, late: now => { D.endAt = now; } });
}

// By chance, as it is anywhere; or with one that wins. (Then a friend who comes, as likely as ever, helps to that.)
function fight(c, D, { sides }) {
  if (!D.favor || !sides[c.winner]) return null;
  const winner = sides[c.winner], scaled = D.favor.roll * 9999, n = Math.floor(scaled), small = winner !== D.favor.god;
  Object.assign(D.favor, { winner, roll: ((n % 2 === 1) === small ? scaled : scaled + (n % 2 ? -1 : 1)) / 9999 });
  return null;
}

const PLANS = { fight, big: bigAttack, weapon, drink: drinks, charm, friend, together };
