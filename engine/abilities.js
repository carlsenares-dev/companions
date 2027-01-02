// Special abilities: ways to travel far, attacks and sleep styles that only some companions have
// (the gopher burrows, the Kitsune vanishes in foxfire, Tux belly-slides). Each one is a file
// engine/abilities/<name>.js whose default export has a label and the parts it offers:
//
//   export default {
//     label: 'Burrows through the ground',
//     size: 'medium',                                       // how large what it does of its own accord is (idle or travel): 'small', 'medium' or 'big'. Small: it stays within a walk or a hop,
//                                                           // what it shows stays close and about its own size, it moves gently, nobody else is in it (or only for hearts, sitting together, a look), about 20 seconds
//                                                           // at most. Big: a flash or a shake beyond itself, somebody hit, thrown or startled, more than three times its own height at one moment, or three or more in
//                                                           // it. Medium: everything else, and every trip that isn't big. Between two, the larger one. Where it differs with a friend: [alone, with one friend], null
//                                                           // for a way there isn't. The pointer's play says it in its own object
//                                                           // (What a person calls its size, calm, playful or big, is another thing: a line in mode-sizes.js)
//     snowSize: 'medium',                                   // ... and how large what it does in the snow is
//     travel: async (spot, g, from) => { ... },             // a way to get somewhere far
//     down: true,                                           // ... that only goes down (the baby dragon fluttering)
//     up: true,                                             // ... that only goes up (a tower tipping over onto a window)
//     often: 1,                                             // ... that comes only now and then (6: as often as any other)
//     withoutWall: 'leafboat',                             // ... a climb that can leave over the top of the screen if this other way is enabled
//     goes: (me, spot, from) => true,                       // ... that turns into another way for some trips (no wall to climb): whether it goes to this one itself
//     ready: me => true,                                    // ... that isn't always to be had: false while it isn't (sky windows: one row of them at a time)
//     part: 'sky',                                          // ... that needs a part a host may bring later, for a Show me of it (runtime/showme.js)
//     attack: async (g, mite) => { ... },                   // how it fights a pest (a bug or a glitch: pestkinds.js)
//     range: 'far',                                         // ... from afar (arrows, fireballs, beams): in a duel it keeps its distance (fights.js)
//     sleep: { fallAsleep: async g => { ... }, wakeUp: async g => { ... } },
//     idle: async g => { ... },                             // something it does now and then on its own
//     smallTrip: (me, dx, dy) => true,                      // a near trip that has a small way in Ambient and Relaxed
//     room: me => true,                                     // ... that says itself whether there's room for it where it is, before it is picked (idle-room.js): then
//                                                           // nobody measures how far it reaches (tools/idle-reach.mjs). It asks the same again as it begins
//     needs: { up: 26, sky: 47 },                           // how much room its trip or its own thing takes, in its pixels: the menu's big picture gives it that much (maker/scene-world.js);
//                                                           // on the screen nobody asks. Left out: it does with a window a hop high, one a bit higher than itself, and the floor between
//                                                           // them. Or (me) => it. Whatever turns into another way, or comes to nothing, with less room says it here:
//                                                           //   up      how high the window is that it goes up onto, or that it needs for the drop beside it
//                                                           //   down    how high the window is that it comes down from
//                                                           //   sky     how much there is over that window (or over the floor), itself and all it puts up there counted
//                                                           //   ledge   how wide the top of the window is that it goes up onto
//                                                           //   floor   how much floor there is, from the window at the left on (it begins at two fifths of it)
//                                                           //   across  true: it goes from the one window over to the other
//                                                           //   bare    true: only the floor, no window
//                                                           //   kin     true: another one of its own kind, there with it
//                                                           //   fits    (high, size) => whether there is room for it where the ground is so many of its pixels down, size screen
//                                                           //           pixels each: for a rule that no number says
//     hop: async (target, g, toScale) => { ... },           // its own way of doing every small jump
//     walk: async (ledge, toX, g, { stayTurned }) => { ... },   // its own way of walking along a surface (a penguin's waddle)
//     moves: [{ id, move, label, near, far, pest, duel, reach, power }],   // an attack made of several moves, all of them: each has a switch and a Show me of its own (catalog.js). near, far or pest: how
//                                                           // often on a bug close by, further off or anywhere (acts.js, oneOf); duel, reach, power: how a duel picks them (fights.js; duel 0: never there); label: only where the move is called something else here than by itself.
//                                                           // later: it came to be when many had chosen among the others (catalog.js); blow: in a duel it is this one, as blows.js has them; odds: how often
//                                                           // that hits, whoever it is for; partner: its Show me takes another companion; needs: as below
//     kit: (me, f) => ({ moves, fits, may, guards, guard }), // which of its moves it brings along to a duel, and from where each may begin (playerfight.js)
//     ultra: async (g, targets, strike, slips = () => null) => { ... }, // a duel's last resort, once ("ultra" in its design's "fight", one name or a list to pick from: fights.js)
//     clear: (me, foe) => [{ side, over, after }, ...],     // ... that can miss: the ways out of it (abilities/miss.js)
//     barred: (D, f) => ...,                               // ... that needs room: true while there is none for it in this duel, so it isn't let loose then
//     quick: true,                                          // a way to travel that has it off its place at once, out of a big attack's way (getaway.js)
//     leaves: (me, x, y, lands) => { ... },                 // what flies up where it leaps out of one's way, or comes down (its own, beside its travel)
//     together: { stand, thrown, also, play: async (g, gF, targets, strike, others) => { ... } }, // a friend's last blow together ("with" in "fight"; thrown: it has thrown whom it beats down itself, so that one only sits;
//                                                           // also: who comes along where they are free, ids, two of them at the most: others has their runs, or is empty)
//     rivalry: { ms, apart, room, play: async (g, gFoe, hit) => { ... } }, // what happens once in a duel of just these two ("rivals" in "fight"): runtime/README.md, "Two rivals"
//     fall: async (g, from) => { ... },                     // its own way of going down when it's beaten ("fall" in its "fight")
//     snow: async g => { ... },                             // what only it does where snow lies ("weather" in its moves: weather/moves.js), three to eight seconds, also in a Show me
//                                                           // without any snow; false before its first frame where there is no room for it. The snow itself it touches through insnow.js
//     always: true,                                         // ... every time it plays there by itself (else two times out of three, and a ball thrown up the third time); or (me) => whether it is so for it now
//     wide: 40,                                             // ... and so many of its pixels to either side of it it needs snow for that: a Show me brings as much (engine/weather/moves.js); left out: what is around it
//     pointer: { play: async (g, { shown }) => { ... },     // its own way to play with the pointer ("pointer" in its moves: pointer.js)
//                reach: 'screen', again: [lo, hi],          // ... from anywhere on screen (else only when it lingers close), seconds between plays
//                size: 'small' },                           // ... and how large it is
//     toYou: { invited: me => true, greets: async (g, why) => { ... } },   // beside its idle: how it greets the person (greeter.js). why: 'click' (instead of the hop), 'near' (their
//                                                           // pointer came to it: invited, asked in every frame while it rests) or 'peace' (their second snowball hit it: weather/hits.js)
//     swap: me => ({ letter: letter }),                     // letters of its drawing drawn as others, asked for in every frame ("always" in its moves: a painting's eyes)
//     patch: me => ({ col, row, rows }),                    // the same with squares laid over its drawing (the opening of a bowl that rolls); `inks` with them where they have paint (rig.js)
//   };
//
// A design names the ones it uses in "moves" ("travel": ["burrow"], "attack": "burrow",
// "sleep": "tailfan", "idle": ["graze"], "weather": ["snowplough"], "hop": "bounce", "walk": "waddle", "always": "monaeyes") and its ultra and fall in "fight". loadAbilities loads just those, so a new ability is one new file
// plus its name in the designs that use it. The engine's own styles (BUILT_IN, WALKS) need no file.

export const BUILT_IN = new Set(['sword', 'bed', 'sit']);
const WALKS = new Set(['walk', 'profile', 'hop', 'fly', 'roll', 'none']);   // the engine's own walk styles
const loaded = new Map();

// A design's last resorts in a duel, by name: "ultra" in its "fight" is one name, or a list of them. A duel picks one as it begins
// (fights.js); the first is the one that stands for them all (its name in the menu, its picture, what a helper takes from it).
export const ultrasOf = design => [design.fight?.ultra ?? []].flat();
// ... and those that can be played now.
export const readyUltras = design => ultrasOf(design).filter(name => ability(name)?.ultra);

// The abilities a design names that aren't built into the engine. (A name with a dot is an animation of its own, registered
// from its design: withPlays in plays.js. There is no file for it.)
export function abilityNames(design) {
  const m = design.moves || {};
  const fight = design.fight;
  return [...(m.travel || []), m.attack, m.sleep, ...(m.idle || []), ...(m.weather || []), m.hop, WALKS.has(m.walk) ? null : m.walk, m.pointer, m.always, ...ultrasOf(design), fight?.fall, ...Object.values(fight?.with ?? {}), ...Object.values(fight?.rivals ?? {})].filter(name => name && !BUILT_IN.has(name) && !name.includes('.'));
}

export async function loadAbilities(designs) {
  registerDesigns(designs);
  await importMoves(Object.values(designs));
  await loadWanted();
}

// The two halves of it, for the runtime: one design can fail there without the others, and a new
// version of one on screen counts (registerDesigns) only once all of it is here.
export async function importMoves(designs) {
  const names = new Set(designs.flatMap(abilityNames));
  await Promise.all([...names].filter(name => !loaded.has(name)).map(async name => {
    const mod = await import(new URL(`./abilities/${name}.js`, import.meta.url));
    loaded.set(name, mod.default);
  }));
}
// The other designs the loaded abilities asked for (designFor), unless they're here already.
export async function loadWanted() {
  await Promise.all([...wanted].filter(id => !known.has(id)).map(async id => {
    let design = null;
    try {
      const res = await fetch(new URL(`../companions/${id}/design.json`, import.meta.url));
      if (res.ok) design = await res.json();
    } catch { /* (it stays null) */ }
    if (!known.has(id)) known.set(id, design);               // (the runtime brought it meanwhile: its own counts)
  }));
}

// Another companion's design that an ability draws (Hades calling up Cerberus, who may not be on
// screen). Its module asks when it loads, `const cerberus = designFor('cerberus')`, and calls
// cerberus() when it needs it: the design, or null if it couldn't be had. loadAbilities loads them
// with the abilities, before anything runs (so a summons takes the same time every time: the gallery
// depends on it). A bundle registers its designs up front (registerDesigns): it can't fetch them,
// nor wait at a module's top level.
const known = new Map(), wanted = new Set();
export function designFor(id) {
  wanted.add(id);
  return () => known.get(id) ?? null;
}
export function registerDesigns(designs) {
  for (const [id, design] of Object.entries(designs)) known.set(id, design);
}
export function forgetDesign(id) { known.delete(id); }

// A bundle registers the ability modules it already imported (their default exports, by name),
// so loadAbilities has nothing left to import.
export function registerAbilities(abilities) {
  for (const [name, ab] of Object.entries(abilities)) loaded.set(name, ab);
}

export const ability = name => loaded.get(name) || null;
