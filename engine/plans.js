// Plans: bodies that many companions share, each with one set of moves made for exactly that body.
// A design that names one ("plan": "player" at its top level) has only its drawing and colors; how it
// moves, fights, sleeps and dresses comes from here every time it's loaded, applyPlan(design). So when
// a plan's set grows, every companion saved with it has the new moves at its next start.
//
// "player" is the figure a player skin becomes (maker/plans/player.js draws it): a head of 8 x 8, a body
// 5 rows high, block arms and legs, 16 high.
//
// Its body never changes, because saved companions have it: a different figure gets a plan of its own.
// `body` lists all of its measures; a saved design has to have exactly these (checkPlayer in made-file.js).

import { ACTIONS } from './catalog.js';

// The palette letters a plan's own things are drawn in: U+0240 to U+024F, which no drawing uses.
const letter = i => String.fromCharCode(0x240 + i);
const STEEL = { t: [letter(0), '#F4F6F8'], b: [letter(1), '#D7DCE3'], g: [letter(2), '#3A3A3A'], h: [letter(3), '#6B4A2B'] };   // tip, blade, guard, handle
const inSteel = rows => rows.map(row => [...row].map(ch => STEEL[ch]?.[0] ?? '.').join(''));

export const PLANS = {
  player: {
    body: {
      size: [8, 13],                                                       // the front drawing and the side view, the head their first 8 rows
      arms: { style: 'block', row: 8, width: 2, length: 5 },
      legs: { style: 'block', cols: [0, 4], width: 4, length: 3 },
      side: { legs: [2, 2], armCol: 3, back: { col: 2, rows: [8, 12] } },  // (turned, both legs are under its middle)
      sized: ['9x12', '9x11', '7x14'],                                     // the sizes it has drawings of its own for: landing, lying and, for some eyes, stretched
    },
    // What it adds to a design. It has a plain steel sword of its own, its tip 7 from the fist, as the swing expects.
    adds: {
      moves: {
        walk: 'profile', attack: 'playerfight', weapon: 'sword', sleep: 'playerfort',
        travel: ['playerbridge', 'playersave', 'playertree', 'playerfirework', 'playerbubble'],   // (playersave first of those that go down: one that's dropped lands in its pool)
        idle: ['playerbows', 'playerlikeness', 'playerpockets', 'playerswap', 'playerbed', 'playerhide', 'playerpillows', 'playerrace', 'playergiant', 'playerarmor', 'playerkitchen'],
      },
      // (Its giant wins whenever it comes: so it isn't a last stand as often as others are, and it takes a hit less in every other duel.)
      fight: { ultra: 'playergiantfight', stands: 0.1, hits: [1, 2] },
      outfits: ['head', 'body'],
      clothes: { moonarmor: 'Moon armor', lionarmor: 'Lion armor', thornarmor: 'Thorn armor' },
      // What it builds with, one of these (drawn in abilities/playerblocks.js); the first when nobody chose.
      blocks: { own: 'Its own colors', linen: 'Linen', sleepy: 'Sleepyhead', parcel: 'Parcel' },
      items: { sword: { art: inSteel(['.t.', '.b.', '.b.', '.b.', '.b.', 'ggg', '.h.', '.h.', '.h.']), grip: [1, 7] } },
    },
    palette: Object.fromEntries(Object.values(STEEL)),
  },
};

// Everything a plan decides. A design with a plan doesn't have these itself; if it does, the plan's count.
const DECIDED = ['moves', 'does', 'items', 'outfits', 'clothes', 'blocks', 'bed', 'fight', 'shapes'];

// The design as it runs: a new object with what its plan adds, the given one unchanged. One that was saved
// is checked first, without what this adds (readMade and checkPlayer in made-file.js). A design without
// a plan (or with one this version doesn't know) comes back as a copy with nothing added.
export function applyPlan(design) {
  const plan = Object.hasOwn(PLANS, design.plan ?? '') ? PLANS[design.plan] : null;
  if (!plan) return structuredClone(design);
  const own = structuredClone(Object.fromEntries(Object.entries(design).filter(([key]) => !DECIDED.includes(key))));
  const letters = Object.keys(plan.palette), { body } = own;
  // The shared skins (gold, blue, ...) leave the plan's own things as they are: with a list of what they
  // paint the plan's letters just aren't in it, without one they're on the list of what's kept.
  if (body.paint) body.paint = body.paint.filter(k => !letters.includes(k));
  else body.keep = [...new Set([...(body.keep || []), ...letters])];
  body.palette = { ...body.palette, ...plan.palette };
  // A companion's own ways to travel switch the general ones off (catalog.js). With a plan they stay
  // as they are for everyone, also when the plan gets ways of its own.
  const does = Object.fromEntries(ACTIONS.filter(a => a.general).map(a => [a.id, a.on ?? true]));
  return { ...own, does, ...structuredClone(plan.adds) };
}
