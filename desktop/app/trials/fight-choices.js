// What two companions can show in a fight: the things there are, which of them these two can do, and in which ways.
// A choice is a plain object. What these two have nothing to choose about is null in it:
//   left, right   who fights
//   third         who else is there, where a thing needs somebody
//   do            the thing (THINGS)
//   by            which side does it: 'left' or 'right'
//   which         one of several: a weapon, a drink, a big attack, two who do one together
//   brings        what comes in a fight with beds
//   covers        what both beds are covered with
//   end           how it ends. Of two gods: the big attack 'hits', or it goes 'past' and the other one's comes. With one god: with its 'big' attack
//                 or a 'blow', or by 'chance', as anywhere, or as it is after 'three' wins of the gods
// No word of it is longer than 12 letters, except for the companions' own ids: it travels through the app in 64 (choice.js).
import { ability, ultrasOf } from '../../engine/abilities.js';
import { friendsOf } from '../../engine/friends.js';

export const isGod = d => !!d.fight?.god;
export const isSkin = d => d.plan === 'player';
// (Two of these end it with their big attacks.)
const isMighty = d => isGod(d) || !!d.fight?.godmode;
export const SIDES = ['left', 'right'];

const option = (id, word) => ({ id, word });
const WEAPONS = [option('box', 'Box'), option('sword', 'Sword'), option('mace', 'Mace'), option('bow', 'Bow'), option('rod', 'Rod'), option('blocks', 'Blocks')];
const DRINKS = [option('quick', 'Quick'), option('high', 'High'), option('unseen', 'Unseen')];
const ANY = option('any', 'Any');
const BRINGS = [ANY, option('dynamite', 'Dynamite'), option('fireball', 'Fireball'), option('jump', 'Leap'),
  option('blastjump', 'Ride'), option('drink', 'Drink'), option('fruit', 'Fruit'), option('bow', 'Bow'), option('rod', 'Rod'), option('fall', 'Fall')];
const COVERS = [ANY, option('wool', 'Wool'), option('hotdog', 'Wood'), option('stone', 'Stone'), option('glass', 'Glass'), option('obsidian', 'Obsidian')];
const BIG = option('big', 'Big attack'), BLOW = option('blow', 'A blow');
const usesDynamite = brings => brings === 'dynamite' || brings === 'blastjump';

// Two who do a big attack together, and whom they do it to. The first one fights, the second one comes.
const COUPLES = [
  { id: 'bits', who: ['bit', 'byte'], against: d => isGod(d), foe: 'zeus' },
  { id: 'twins', who: ['apollo', 'artemis'], against: d => !isMighty(d), foe: 'cerberus' },
  { id: 'lovers', who: ['aphrodite', 'ares'], against: () => true, foe: 'zeus' },
];
const couplesIn = designs => COUPLES.filter(q => q.who.every(id => Object.hasOwn(designs, id)));
export const coupleOf = c => COUPLES.find(q => q.id === c.which);

const names = (designs, list) => list.map(id => designs[id].name).join(' & ');
const both = (designs, c) => SIDES.map(side => designs[c[side]]);
const skins = pair => SIDES.filter((_, i) => isSkin(pair[i]));
// The one who isn't a god, where the other one is: whom a friend may help.
const smallSide = ([a, b]) => (isGod(a) && !isMighty(b) ? 'right' : isGod(b) && !isMighty(a) ? 'left' : null);

// Each thing: who of the two can do it (by), what else can be chosen (rows, by their key in the choice), and whether somebody else has to be
// there (third).
export const THINGS = [
  { id: 'fight', word: 'Fight',
    rows: (designs, c, pair) => (smallSide(pair) ? { end: [option('chance', 'By chance'), option('three', 'By chance, after three wins'), BIG, BLOW] } : {}) },
  // (Against a god an ordinary one has no use for its own yet: who-wins.js.)
  { id: 'big', word: 'Big attack', by: pair => SIDES.filter((side, i) => side !== smallSide(pair) && ultrasOf(pair[i]).length),
    rows: (designs, c, pair) => {
      const own = ultrasOf(designs[c[c.by]]);
      return { ...(own.length > 1 && { which: own.map(name => option(name, ability(name)?.label ?? name)) }),
        ...(pair.every(isMighty) && { end: [option('hits', 'Hits'), option('past', 'Goes past')] }) };
    } },
  { id: 'weapon', word: 'Weapon', by: skins, rows: () => ({ which: WEAPONS }) },
  { id: 'armor', word: 'Armor', by: skins },
  { id: 'drink', word: 'Drink', by: skins, rows: () => ({ which: DRINKS }) },
  // (Not against a god: who wins that is settled before, and the charm could change nothing.)
  { id: 'charm', word: 'Charm', by: pair => (pair.some(isGod) ? [] : skins(pair)) },
  { id: 'beds', word: 'Beds', fits: pair => pair.every(isSkin), rows: (_, c) => ({
    brings: BRINGS.map(o => ({ ...o, disabled: c.covers === 'glass' && usesDynamite(o.id) })),
    covers: COVERS.map(o => ({ ...o, disabled: o.id === 'glass' && usesDynamite(c.brings) })),
  }) },
  { id: 'friend', word: 'Friend', by: pair => [smallSide(pair)].filter(Boolean), third: true,
    rows: () => ({ end: [BIG, BLOW] }) },
  { id: 'together', word: 'Together', always: true, third: true, rows: designs => ({ which: couplesIn(designs).map(q => option(q.id, names(designs, q.who))) }) },
];
export const thingOf = c => THINGS.find(t => t.id === c.do);

const canDo = (thing, pair) => thing.fits?.(pair) ?? (thing.always || !thing.by || thing.by(pair).length > 0);
export const thingsFor = (designs, c) => THINGS.filter(t => canDo(t, both(designs, c)));
export const doersFor = (designs, c) => thingOf(c).by?.(both(designs, c)) ?? [];
export const rowsFor = (designs, c) => thingOf(c).rows?.(designs, c, both(designs, c)) ?? {};
// Who can be chosen for a place. For the third one: who isn't a god, the small one's own friends first.
export function whoFor(designs, c, place) {
  const all = Object.keys(designs), couple = c.do === 'together' && coupleOf(c);
  if (couple) return place === 'left' ? [couple.who[0]] : place === 'third' ? [couple.who[1]] : all.filter(id => !couple.who.includes(id) && couple.against(designs[id]));
  if (place !== 'third') return all;
  if (!thingOf(c).third) return [];
  const friends = friendsOf(c[smallSide(both(designs, c))]);
  return all.filter(id => id !== c.left && id !== c.right && !isGod(designs[id])).sort((a, b) => friends.includes(b) - friends.includes(a));
}

// ---------- a whole choice ----------
const FIRST = { left: 'zeus', right: 'poseidon', third: null, do: 'fight', by: null, which: null, brings: null, covers: null, end: null };
const ROWS = ['which', 'brings', 'covers', 'end'];

// The choice as it can be had: what doesn't go with the rest of it is the first that does. The things are kept as long as they can be.
export function settled(designs, wanted) {
  const c = { ...FIRST, ...wanted }, has = id => Object.hasOwn(designs, id ?? '');
  for (const key of Object.keys(c)) if (!Object.hasOwn(FIRST, key)) delete c[key];
  if (!THINGS.some(t => t.id === c.do)) c.do = 'fight';
  if (c.do === 'together') {
    const foeOf = couple => [c.right, c.left, couple.foe, ...Object.keys(designs)].find(id => has(id) && !couple.who.includes(id) && couple.against(designs[id]));
    const may = couplesIn(designs).filter(foeOf), couple = may.find(q => q.id === c.which) ?? may[0], foe = couple && foeOf(couple);
    if (foe) Object.assign(c, { which: couple.id, left: couple.who[0], third: couple.who[1], right: foe });
    else c.do = 'fight';
  }
  // (Nobody fights itself.)
  const all = Object.keys(designs);
  if (!has(c.left)) c.left = [FIRST.left, ...all].find(id => has(id) && id !== c.right);
  if (!has(c.right) || c.left === c.right) c.right = [FIRST.right, FIRST.left, ...all].find(id => has(id) && id !== c.left);
  if (!canDo(thingOf(c), both(designs, c))) c.do = 'fight';
  const third = () => whoFor(designs, c, 'third');
  if (thingOf(c).third && !third().length) c.do = 'fight';
  const doers = doersFor(designs, c), who = third();
  if (!doers.includes(c.by)) c.by = doers[0] ?? null;
  if (!who.includes(c.third)) c.third = who[0] ?? null;
  for (const key of ROWS) {
    const list = rowsFor(designs, c)[key];               // (who does it says which there are)
    if (!list) c[key] = null;
    else if (!list.some(o => o.id === c[key])) c[key] = list[0].id;
  }
  if (c.do === 'beds' && c.covers === 'glass' && usesDynamite(c.brings)) c.covers = ANY.id;
  return c;
}

// All of it for a menu: the choice put right, and what there is to choose with it.
export function options(designs, wanted) {
  const choice = settled(designs, wanted), who = place => whoFor(designs, choice, place);
  return { choice, things: thingsFor(designs, choice).map(({ id, word }) => option(id, word)), doers: doersFor(designs, choice),
    rows: rowsFor(designs, choice), thirds: who('third'), who: { left: who('left'), right: who('right') } };
}
