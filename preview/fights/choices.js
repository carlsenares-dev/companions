// What two companions can show in a fight: the things there are, which of them these two can do, and in which ways.
// A choice is a plain object, and it can stand in an address (write, read):
//   left, right   who fights
//   third         who else is there, where a thing needs somebody
//   do            the thing (THINGS)
//   by            which side does it: 'left' or 'right'
//   which         one of several: a weapon, a drink, a big attack, two who do one together
//   brings       what comes in a fight with beds
//   covers       what both beds are covered with
//   end           of two gods: the big attack 'hits', or it goes 'past' and the other one's comes
//   winner        'left', 'right' or 'chance'
//   wins          how many fights in a row the gods have won: so often does a friend come to help
//   on            where they start: 'floor', 'window' (both on one) or 'windows' (one on each)
//   seed          which of all the ways it can go: the same one again goes exactly the same way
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
const usesDynamite = brings => brings === 'dynamite' || brings === 'blastjump';

// Two who do a big attack together, and whom they do it to. The first one fights, the second one comes.
const COUPLES = [
  { id: 'bit+byte', who: ['bit', 'byte'], against: d => isGod(d), foe: 'zeus' },
  { id: 'apollo+artemis', who: ['apollo', 'artemis'], against: d => !isMighty(d), foe: 'cerberus' },
  { id: 'aphrodite+ares', who: ['aphrodite', 'ares'], against: () => true, foe: 'zeus' },
];
export const coupleOf = c => COUPLES.find(q => q.id === c.which);

const names = (designs, list) => list.map(id => designs[id].name).join(' & ');
const both = (designs, c) => SIDES.map(side => designs[c[side]]);
const skins = pair => SIDES.filter((_, i) => isSkin(pair[i]));
// The one who isn't a god, where the other one is: whom a friend may help.
const smallSide = ([a, b]) => (isGod(a) && !isMighty(b) ? 'right' : isGod(b) && !isMighty(a) ? 'left' : null);

// Each thing: who of the two can do it (by), what else can be chosen (rows, by their key in the choice), and whether somebody else has to be there
// or may (third).
export const THINGS = [
  { id: 'fight', word: 'Fight',
    rows: (designs, c, pair) => (smallSide(pair) ? { winner: [option('chance', 'Chance'), ...SIDES.map(side => option(side, designs[c[side]].name))], ...(c.third && { wins: ['0', '1', '2', '3', '4'].map(n => option(n, n)) }) } : {}),
    third: pair => (smallSide(pair) || pair.some(d => d.id === 'aphrodite') ? 'may' : null) },
  // (Against a god an ordinary one has no use for its own: if it wins, it does so with a plain blow.)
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
  { id: 'friend', word: 'Friend', by: pair => [smallSide(pair)].filter(Boolean), third: () => 'must',
    rows: (designs, c) => ({ winner: SIDES.map(side => option(side, designs[c[side]].name)) }) },
  { id: 'together', word: 'Together', always: true, third: () => 'must', rows: designs => ({ which: COUPLES.map(q => option(q.id, names(designs, q.who))) }) },
];
export const thingOf = c => THINGS.find(t => t.id === c.do);

const canDo = (thing, pair) => thing.fits?.(pair) ?? (thing.always || !thing.by || thing.by(pair).length > 0);
export const thingsFor = (designs, c) => THINGS.filter(t => canDo(t, both(designs, c)));
export const doersFor = (designs, c) => thingOf(c).by?.(both(designs, c)) ?? [];
export const rowsFor = (designs, c) => thingOf(c).rows?.(designs, c, both(designs, c)) ?? {};
export const thirdFor = (designs, c) => thingOf(c).third?.(both(designs, c)) ?? null;
// Where they can start, on which desk (screen.js). (Somebody who comes to them needs a place beside them, on the same thing: the small desk's windows are
// too short for that. And whoever has to get away from a big attack needs all the room there is, also up over it.)
export function placesFor(designs, c, desk = 'wide') {
  if (c.do === 'beds') return c.brings === 'fall' ? [option('window', 'Window')] : [option('floor', 'Floor')];
  const only = c.end === 'past' || c.do === 'together' || (c.third && desk === 'narrow');
  return [option('floor', 'Floor'), ...(only ? [] : [option('window', 'Window'), ...(c.third ? [] : [option('windows', 'Two windows')])])];
}

// Who can be chosen for a place, the ones that fit best there first.
export function whoFor(designs, c, place) {
  const all = Object.keys(designs), here = SIDES.map(side => c[side]);
  if (place !== 'third') {
    const couple = c.do === 'together' && coupleOf(c);
    return couple ? all.filter(id => !couple.who.includes(id) && couple.against(designs[id])) : all;
  }
  if (here.includes('aphrodite') && !smallSide(both(designs, c))) return ['ares'];
  const small = smallSide(both(designs, c)), friends = friendsOf(c[small]);
  const others = all.filter(id => !here.includes(id) && (!isGod(designs[id]) || (id === 'ares' && c.do === 'fight' && here.includes('aphrodite'))));
  return others.sort((a, b) => friends.includes(b) - friends.includes(a));
}

// ---------- a whole choice ----------
export const FIRST = { left: 'zeus', right: 'poseidon', third: null, do: 'fight', by: 'left', which: null, brings: 'any', covers: 'any', end: 'hits', winner: 'chance', wins: '0', on: 'floor', seed: '1' };

// The choice as it can be had: what doesn't go with the rest of it is the first that does. The things are kept as long as they can be.
export function settled(designs, wanted, desk = 'wide') {
  const c = { ...FIRST, ...wanted }, has = id => Object.hasOwn(designs, id ?? '');
  if (!THINGS.some(t => t.id === c.do)) c.do = 'fight';
  if (!has(c.left)) c.left = FIRST.left;
  if (!has(c.right)) c.right = FIRST.right;
  if (c.do === 'together') {
    const couple = coupleOf(c) ?? COUPLES[0], foe = [c.right, c.left].find(id => !couple.who.includes(id) && couple.against(designs[id])) ?? couple.foe;
    Object.assign(c, { which: couple.id, left: couple.who[0], third: couple.who[1], right: foe });
  }
  // (Nobody fights itself.)
  if (c.left === c.right) c.right = [FIRST.right, FIRST.left].find(id => id !== c.left);
  const pair = both(designs, c);
  if (!canDo(thingOf(c), pair)) c.do = 'fight';
  const doers = doersFor(designs, c);
  if (!doers.includes(c.by)) c.by = doers[0] ?? 'left';
  const needs = thirdFor(designs, c), who = needs ? whoFor(designs, c, 'third') : [];
  if (c.do !== 'together' && !who.includes(c.third)) c.third = needs === 'must' ? who[0] : null;
  const rows = rowsFor(designs, c);
  for (const key of ['which', 'brings', 'covers', 'end', 'winner', 'wins']) {
    if (!rows[key]) c[key] = FIRST[key];
    else if (!rows[key].some(o => o.id === c[key])) c[key] = key === 'winner' && c.do === 'friend' ? c.by : rows[key][0].id;
  }
  if (c.do === 'beds' && c.covers === 'glass' && usesDynamite(c.brings)) c.covers = ANY.id;
  const places = placesFor(designs, c, desk);
  if (!places.some(p => p.id === c.on)) c.on = places[0].id;
  return c;
}

// Everything that says something in it, in the order of the page.
export function said(designs, c) {
  const rows = rowsFor(designs, c), doers = doersFor(designs, c);
  return Object.fromEntries(Object.entries({ left: c.left, right: c.right, third: c.third, do: c.do, by: doers.length > 1 && c.by,
    which: rows.which && c.which, brings: rows.brings && c.brings, covers: rows.covers && c.covers,
    end: rows.end && c.end, winner: rows.winner && c.winner, wins: rows.wins && c.wins, on: c.on, seed: c.seed }).filter(([, value]) => value));
}
export const write = (designs, c) => new URLSearchParams(said(designs, c)).toString();
export const read = text => Object.fromEntries([...new URLSearchParams(text.replace(/^#/, ''))].filter(([key]) => Object.hasOwn(FIRST, key)));
