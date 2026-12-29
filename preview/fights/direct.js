// Sees to it that what was chosen (choices.js) does come in a fight, and soon. The fight is a real one, as it is anywhere
// (engine/fights.js), and goes on by itself but for what is set here from outside: what the two have with them, how many hits they have left, whose
// turn it is, and one attack that is asked for (`asks` on the duel).
//   place(...)     where they stand before it
//   equip(...)     what they have with them, before it
//   directing(...) asked after every frame, from the start to the end of it
import { env, pick } from '../../engine/core.js';
import { snapShape, spanOf } from '../../engine/companion.js';
import { arrive } from '../../engine/travel.js';
import { discoverLedges } from '../../engine/world.js';
import { duelOn } from '../../engine/duel.js';
import { plains, rangeOf, watch } from '../../engine/fights.js';
import { DRAWN } from '../../engine/abilities/playerextras.js';
import { DRAWN as PLAYER_DRAWN } from '../../engine/abilities/playerfight.js';
import { RULES } from '../../engine/abilities/playerbedfight.js';
import { coupleOf, isSkin } from './choices.js';

const SOON = 7000;               // ms: what needs a blow first, and hasn't got it by then, comes without
// In pixels at screen size: so far to each side of the middle they stand; so far on, beside their bodies, whoever comes to help waits behind one of them
// (nearer than 24 it is in their way, and goes somewhere else: engine/fights.js), and that much more where there is room; so far it stays from the end of
// what it stands on; and so much there is behind the other one: it is thrown back, and a friend may have to come down behind it.
const APART = 24, BEHIND = 32, MORE = 22, END = 10, FREE = 96;
const GENTLE = 17;               // so far at the most a blow throws the other one, where somebody else has to find a place beside it (blows.js)
// The weapons that can be switched off. (The box and the sword are always there.)
const OTHERS = ['mace', 'bow', 'rod', 'blocks'];

const half = me => Math.max(...spanOf(me).map(Math.abs)) * me.s;
// Behind whom the third one waits: behind the one it will strike.
function behind(c, designs) {
  const couple = c.do === 'together' && coupleOf(c);
  if (couple) return 'right';
  return designs[c.left].fight?.god ? 'left' : 'right';
}

// The two on the floor, on one window or on one each, not far apart; `windows`: their ids.
export function place(c, all, windows = ['browser:top', 'writer:top']) {
  const S = env.S, me = side => all[c[side]], ledges = discoverLedges();
  const put = (who, id, at) => {
    const ledge = ledges.find(l => l.id === id), q = ledge.geom(), wide = 12 * who.s;
    arrive(who, { ledge, dx: Math.min(q.x2 - wide, Math.max(q.x1 + wide, at(q))) - q.x1, rest: 'stand' });
    snapShape(who);
  };
  if (c.on === 'windows') {
    put(me('left'), windows[0], q => q.x2 - 40 * S);
    put(me('right'), windows[1], q => q.x1 + 30 * S);
    return;
  }
  const on = c.on === 'window' ? windows[0] : 'floor', side = c.third && behind(c, Object.fromEntries(Object.values(all).map(who => [who.design.id, who.design])));
  const third = side && all[c.third], way = side === 'left' ? -1 : 1, least = side ? half(me(side)) + half(third) + BEHIND * S : 0;
  // In the middle; with a third one as far to the other side as that needs, and with room behind the one there.
  const last = q => (way > 0 ? q.x2 : q.x1) - way * (half(third) + END * S);
  const middle = q => {
    const at = (q.x1 + q.x2) / 2;
    if (!side) return at;
    const free = (way > 0 ? q.x1 : q.x2) + way * (FREE + APART) * S, most = last(q) - way * (least + APART * S);
    return way > 0 ? Math.min(Math.max(at, free), most) : Math.max(Math.min(at, free), most);
  };
  put(me('left'), on, q => middle(q) - APART * S);
  put(me('right'), on, q => middle(q) + APART * S);
  if (side) put(third, on, q => { const far = middle(q) + way * (APART * S + least + MORE * S); return way > 0 ? Math.min(far, last(q)) : Math.max(far, last(q)); });
}

// What a player skin has with it: only what was chosen, or what it draws itself.
export function equip(c, all) {
  clearBeds();
  if (c.do === 'beds') {
    PLAYER_DRAWN.beds = true;
    const comes = c.brings === 'drink' ? pick(['speed', 'leap', 'unseen']) : c.brings === 'fall' ? pick(['save', 'fall']) : c.brings;
    RULES.brings = comes === 'any' ? null : [comes];
    RULES.kinds = c.covers === 'any' ? null : [c.covers, c.covers];
  } else if (c.do !== 'fight' && [c.left, c.right].every(id => isSkin(all[id].design))) {
    PLAYER_DRAWN.beds = false;
  }
  Object.assign(DRAWN, { id: c.do === 'fight' ? undefined : {}, late: undefined });
  const me = all[c[c.by]];
  if (c.do === 'weapon') for (const id of OTHERS) me.does[`attack.playerfight.${id}`] = id === c.which;
  const extra = c.do === 'armor' || c.do === 'charm' ? c.do : c.do === 'drink' ? c.which : null;
  if (extra) Object.assign(DRAWN, { id: { [me.design.id]: extra }, late: false });
}
export function clearBeds() {
  PLAYER_DRAWN.beds = null;
  Object.assign(RULES, { brings: null, kinds: null, ends: null });
}
// How many fights in a row the gods have won by then. (A friend who is sure to come needs some; one who isn't really one comes only then.)
export const winsFor = c => (c.do === 'friend' || c.do === 'together' ? '4' : c.third ? c.wins : '0');

// A number that makes the duel's own dice (helpRoll in engine/fight-help.js) fall like this.
function rollFor({ help, small = null, together = null }) {
  const fits = [0, 1, 2, 3, 4, 5].filter(n => (small === null || (n % 2 === 1) === small) && (together === null || (n % 3 === 0) === together));
  return (6 * Math.floor(Math.random() * 1600) + pick(fits) + (help ? 0.01 : 0.99)) / 9999;
}

// run(me, action): the runtime's command, for the third one: it watches, as everybody does who is around.
export function directing(c, all, run) {
  const me = all[c[c.by]], sides = { left: all[c.left], right: all[c.right] }, third = c.third && all[c.third];
  let D = null, began = null, plan = null;
  return now => {
    const live = duelOn();
    if (live && live !== D) {
      D = live; began = null;
      plan = PLANS[c.do]?.(c, D, { me, sides, third }) ?? null;
      if (plan) D.asks = who => (plan ? plan.asks(who) : null);
    }
    if (live && third?.idle && !live.result) run(third, g => watch(g, live));
    if (!live || !plan) return;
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
function oneBlow(D, by, { came, before = () => {}, each = () => {}, late = () => {}, ready = () => true, gentle = false }) {
  const f = D.f.get(by), o = D.f.get(D.fighters.find(who => who !== by));
  let gone = false;
  return {
    came,
    asks: who => { if (who !== by) return null; before(); return { move: plainOf(by, gentle), fate: 'hit' }; },
    each(now, ms) {
      still(o); f.runAt = Infinity;
      f.next = ready() || ms > SOON ? Math.min(f.next, now) : now + 50;
      D.calm = Math.min(D.calm, now + 100);
      each(now);
      if (ms > SOON && !gone) { gone = true; late(now); }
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
  return oneBlow(D, by, { ...more, gentle: true, ready: () => !!third.anchor && !third.moving,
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
  if (couple === 'aphrodite+ares') return comes(D, left, right, third, () => !!D.help);
  if (couple === 'bit+byte') {
    Object.assign(D.favor, { wins: 4, roll: rollFor({ help: true, small: true }) });
    return comes(D, left, right, third, () => !!D.help);
  }
  Object.assign(D.favor, { winner: left, roll: rollFor({ help: false, together: true }) });
  D.f.get(left).hp = 0.5;
  return blowFor(D, left, right, third, { came: () => D.favor.lastHit || !!D.ultra, late: now => { D.endAt = now; } });
}

// By chance, as it is anywhere; or with one that wins. (Then a friend who comes, as likely as ever, helps to that.)
function fight(c, D, { sides }) {
  if (!D.favor || c.winner === 'chance') return null;
  const winner = sides[c.winner], scaled = D.favor.roll * 9999, n = Math.floor(scaled), small = winner !== D.favor.god;
  Object.assign(D.favor, { winner, roll: ((n % 2 === 1) === small ? scaled : scaled + (n % 2 ? -1 : 1)) / 9999 });
  return null;
}

const PLANS = { fight, big: bigAttack, weapon, drink: drinks, charm, friend, together };
