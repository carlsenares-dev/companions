// Who begins a fight with whom, who wins it and how: every chance and every rule about that is here and nowhere else. fights.js plays it, and
// counts it, in one place (commit); whoever helps and every attack only tell it whether they have struck.
//
//   1. A god is beaten by nothing but a big attack that hits. An ordinary blow never takes its last hit, and the time doesn't either.
//   2. It is settled at the bow, each thing by a draw of its own (atTheBow), and nothing is drawn again after that.
//   3. At the end the first thing of ENDS comes that was drawn and can really be played just then. From there on it is that one.
//   4. Where nothing of it strikes the god, whatever the reason, the god ends it.
//   5. It does so with its big attack one time in two, never twice running; else with an ordinary blow, as it does where that attack has no room, or
//      with less flashing.
//   6. The more the gods win in a row, the more often somebody comes to help the other one. With a god beaten that begins again.
//   7. What counts is the blow or the attack that strikes: before it, with one of the two gone, nobody has won; after it nothing changes it.
//   8. Two gods are even, and so are a god and Clawd (gods-finish.js).
//   9. Before all of this: an arrow that has made peace, and then Ares, who comes for Aphrodite. He can turn it, and that isn't counted.
//  10. Two who aren't gods are even, too, but for those who could stand up to one (strong), who beat the others more often (ODDS.strong).
import { hash } from './core.js';

export const ODDS = {
  help: [0, 0.15, 0.35, 0.6, 0.85],       // somebody comes to help, after so many wins of the gods in a row (the last one: and after any more)
  anybody: 3,                             // ... from so many on not only a friend, but whoever is watching
  pair: 0.5,                              // two who have an attack of their own do it, whatever the count, when both are here
  big: 0.5,                               // a god ends it with its big attack, if its last win wasn't by that
  together: 1 / 3,                        // ... and another god comes for it, where the two have one together
  strong: 0.5,                            // one who could stand up to a god beats one who couldn't (0.5: even)
};

// What becomes of a big attack on a god, in 100: it hits, the god dodges it, blocks it, or sends it back. That follows from who the god is: those with
// a shield (and Zeus, who catches it), the quick ones, and the others. One row for each kind of attack there is.
const OUTCOMES = ['hits', 'dodged', 'blocked', 'returned'];
const AGAINST = {
  pair: { shield: [50, 5, 25, 20], quick: [50, 40, 10, 0], other: [50, 20, 30, 0] },
};
const KINDS = { ares: 'shield', athena: 'shield', zeus: 'shield', hermes: 'quick', artemis: 'quick', cupid: 'quick' };
export function becomes(attack, god, draw) {
  let left = 100 * draw;
  return OUTCOMES.find((_, i) => (left -= AGAINST[attack][KINDS[god] ?? 'other'][i]) < 0) ?? OUTCOMES[0];
}

// What can end it besides the god itself, the first one first (fight-help.js: what each needs to be played). Of these only an attack that hits can be
// seen so far: one that wouldn't doesn't begin, and the god ends it.
export const ENDS = ['pair', 'help'];

// ---------- who is who ----------
const fightOf = me => me.design.fight ?? {};
export const isGod = me => !!fightOf(me).god;
export const even = (a, b) => [a, b].every(me => isGod(me) || fightOf(me).godmode);
const STRONG = ['medusa', 'cthulhu'];
export const isStrong = me => !!fightOf(me).godmode || me.design.plan === 'player' || STRONG.includes(me.design.id);

// These two never begin one with each other, nor does one of them go for the other as an evil one. (Somebody who asks for it gets it.)
const NEVER = [['ares', 'aphrodite'], ['apollo', 'artemis'], ['cupid', 'aphrodite']];
export const mayBegin = (a, b) => a !== b && !NEVER.some(two => two.includes(a.design.id) && two.includes(b.design.id));
// Those of them who have somebody here to begin one with.
export const withSomebody = (some, all = some) => some.filter(me => all.some(o => mayBegin(me, o)));

// Who comes to help: no god, but a friend, and later on whoever is watching.
export const mayHelp = (me, { friend, watches, wins }) => !isGod(me) && (friend || (wins >= ODDS.anybody && watches));

// ---------- at the bow ----------
// A draw of its own for each thing, all from the one number a fighter has drawn anyway: so none of them takes a turn from the dice of the fight.
const THINGS = ['big', 'help', 'together', 'strong', 'pair', 'against'];
const drawn = (roll, thing) => hash(Math.floor(roll * 2 ** 31), THINGS.indexOf(thing) + 1);

// How this one is settled: null where the two are even. rolls: the number each of them has drawn (0 to 1); wins: how many the gods have won in a row;
// bigLast: the gods whose last win was by their big attack. plan: what somebody asked for, in the place of what would be drawn.
//   winner      who wins it, unless something strikes the god first
//   god         the god in it, where there is one. Then also:
//   big         it ends it with its big attack; together: and with another god
//   pair        the other one and a friend who has an attack together with it do that: what becomes of it (OUTCOMES), or null
//   help        somebody comes and saves the other one from the last blow
// As it goes on: lastHit, it comes to the last exchange now; waits, somebody can still come to it; checked, nobody is asked any more.
export function atTheBow(fighters, rolls, { wins = 0, bigLast = [], plan = {} } = {}) {
  const [a, b] = fighters, gods = fighters.filter(isGod);
  if (even(a, b)) return null;
  if (gods.length) {
    const [god] = gods, draw = thing => drawn(rolls[fighters.indexOf(god)], thing);
    return { god, winner: god, wins, lastHit: false, checked: false,
      big: draw('big') < (bigLast.includes(god.design.id) ? 0 : ODDS.big),
      together: draw('together') < ODDS.together,
      pair: draw('pair') < ODDS.pair ? becomes('pair', god.design.id, draw('against')) : null,
      help: draw('help') < ODDS.help[Math.min(wins, ODDS.help.length - 1)],
      ...plan };
  }
  if (isStrong(a) === isStrong(b) || ODDS.strong === 0.5) return null;
  const [strong, other] = isStrong(a) ? [a, b] : [b, a];
  return { winner: drawn(rolls[0], 'strong') < ODDS.strong ? strong : other, lastHit: false, checked: true };
}
