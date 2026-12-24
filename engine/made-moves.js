// The moves a companion made in the pixel editor can have, and what each asks of its drawing. Only
// data: the editor's pickers and the check on a companion's file both read it.
//
// An id is an ability's name (engine/abilities/) or one of the engine's own styles (walk, sword, bed
// ...), and never changes: saved companions name it. Each entry has
//   as       the lists in a design's "moves" it may stand in: walk, hop, travel, sleep, attack, idle,
//            pointer
//   down     a way to travel that only goes down
//   needs    without these it throws or looks wrong: the picker greys it out, the check drops it
//   uses     it works without these and is better with them. In both:
//              arms       true, or "block" for arms that turn at the shoulder
//              legs, floats  true or false (one that floats has no legs and hovers over the ground)
//              side       a side view drawn by hand: every move that turns side-on is better with one
//              looks, sideLooks  names of other drawings of it ("variants", front and side)
//              marks      points and parts: neck, tail, horn, stem, hat
//              items      things it holds, by the name in its "moves" (weapon)
//              sized      drawings for its squashes, a pixel wider and lower each
//              round      a round drawing
//   letters  palette letters it reads, each with its color when the drawing has none
//   partner  it needs another companion on screen
//   more     true: the picker shows it only behind "More"
//   mood     what it does while it rests: calm, funny or magic, to choose by
//   ownSize  the looks above that may have a size of their own (the others are as big as the drawing
//            they stand for)
// Arms and legs move along in every move, if it has any: they're listed only where they matter.
//
// No move here reads a palette letter, so no letter is taken from the people who paint. That stays so:
// a new move uses the look's own colors, or letters from U+0240 to U+024F.
//
// Each kind of body sees at most six choices for each part at first, and the rest behind "More". tools/made-moves.test.mjs plays every
// entry on plain drawings that have what it needs and nothing else.

export const MADE_MOVES = {
  // Along a surface.
  walk: { as: ['walk'], needs: { legs: true } },
  profile: { as: ['walk'], needs: { legs: true }, uses: { side: true } },
  waddle: { as: ['walk'], needs: { floats: false }, uses: { side: true } },
  hop: { as: ['walk'], needs: { floats: false } },
  scoot: { as: ['walk'], needs: { floats: false }, uses: { sized: true } },
  roll: { as: ['walk'], needs: { floats: false }, uses: { round: true } },
  none: { as: ['walk'], needs: { floats: true } },
  dash: { as: ['walk'], more: true, needs: { floats: false }, uses: { side: true } },
  gambol: { as: ['walk'], more: true, needs: { floats: false }, uses: { side: true } },
  shamble: { as: ['walk'], more: true, needs: { floats: false }, uses: { side: true } },
  bloomwalk: { as: ['walk'], more: true, needs: { floats: false }, uses: { side: true } },
  pointertrail: { as: ['walk'], more: true, needs: { floats: false } },

  // Small jumps, and ways to get far.
  leap: { as: ['hop', 'travel'], needs: { floats: false }, uses: { side: true, sideLooks: ['leap'], sized: true }, ownSize: ['leap'] },
  bounce: { as: ['hop', 'travel'], needs: { floats: false }, uses: { side: true, sized: true } },
  slowhop: { as: ['hop'], more: true, needs: { floats: false } },
  squeak: { as: ['hop'], more: true, needs: { floats: false } },
  slink: { as: ['walk', 'hop'], more: true, needs: { floats: false }, uses: { side: true } },
  rubberband: { as: ['walk', 'hop'], more: true, needs: { floats: false }, uses: { side: true } },
  fly: { as: ['travel'], uses: { side: true } },
  teleport: { as: ['travel'] },
  burrow: { as: ['travel', 'attack'], needs: { floats: false } },
  flipdown: { as: ['travel'], down: true, needs: { floats: false }, uses: { side: true } },
  waft: { as: ['travel'], needs: { floats: true }, uses: { side: true } },
  swim: { as: ['travel'], needs: { floats: true } },
  driftdown: { as: ['travel'], down: true, needs: { floats: true }, uses: { side: true } },
  scatter: { as: ['travel'], more: true },
  bubble: { as: ['travel'], more: true },
  rainbowslide: { as: ['travel'], more: true, uses: { side: true } },
  shootingstar: { as: ['travel'], more: true, uses: { side: true } },
  cranelift: { as: ['travel'], more: true },
  lilypads: { as: ['travel'], more: true, needs: { floats: false }, uses: { side: true, sideLooks: ['leap'] }, ownSize: ['leap'] },
  flowerlift: { as: ['travel'], more: true, down: true },

  // Asleep.
  bed: { as: ['sleep'] },
  sit: { as: ['sleep'] },
  liedown: { as: ['sleep'], needs: { floats: false }, uses: { side: true, sideLooks: ['lie'], marks: ['neck', 'tail'] }, ownSize: ['lie'] },
  grave: { as: ['sleep'], uses: { side: true } },
  dig: { as: ['sleep'], uses: { looks: ['twitch'] } },
  dreamcloud: { as: ['sleep'], uses: { looks: ['curl', 'tuck'], sideLooks: ['curl'] } },
  hover: { as: ['sleep'], needs: { floats: true }, uses: { looks: ['doze'] } },
  armchair: { as: ['sleep'], more: true, uses: { arms: 'block' } },
  coinnap: { as: ['sleep'], more: true },
  webhammock: { as: ['sleep'], more: true },
  petalbed: { as: ['sleep'], more: true, uses: { looks: ['snug', 'pollen'] } },
  moonnap: { as: ['sleep'], more: true },
  boxnap: { as: ['sleep'], more: true, uses: { side: true, looks: ['snug'] } },

  // When a bug turns up.
  sword: { as: ['attack'], needs: { arms: true } },
  swing: { as: ['attack'], needs: { arms: 'block' }, uses: { side: true, items: ['weapon'] } },
  stomp: { as: ['attack'], uses: { side: true, sized: true } },
  bite: { as: ['attack'], uses: { side: true, sideLooks: ['bite'] }, ownSize: ['bite'] },
  timber: { as: ['attack'], needs: { floats: false } },
  sting: { as: ['attack'], needs: { floats: true }, uses: { side: true, looks: ['angry'], sideLooks: ['angry'] } },
  triplefire: { as: ['attack'], more: true, uses: { side: true } },
  stormcloud: { as: ['attack'], more: true, uses: { arms: 'block', side: true, items: ['weapon'] } },
  bathwave: { as: ['attack'], more: true, uses: { side: true } },
  giftwrap: { as: ['attack'], more: true, uses: { looks: ['cheer'] } },
  bananapeel: { as: ['attack'], more: true, uses: { side: true } },
  blownkiss: { as: ['attack'], more: true, uses: { arms: 'block', side: true } },

  // With the person's pointer, while it's calm: one of them, instead of the play everyone has (pointer.js).
  nekochase: { as: ['pointer'], uses: { arms: true } },
  pointertag: { as: ['pointer'], uses: { arms: true } },
  fetchball: { as: ['pointer'], uses: { side: true, marks: ['tail'] } },

  // Now and then, while it rests.
  peekaboo: { as: ['idle'], mood: 'funny' },
  topple: { as: ['idle'], mood: 'funny' },
  tailchase: { as: ['idle'], mood: 'funny' },
  popup: { as: ['idle'], mood: 'funny' },
  colorcycle: { as: ['idle'], mood: 'magic', uses: { sized: true } },
  camouflage: { as: ['idle'], mood: 'magic' },
  rainshower: { as: ['idle'], mood: 'calm', more: true, uses: { looks: ['bliss'] } },
  onsen: { as: ['idle'], mood: 'calm', more: true, uses: { looks: ['bliss'] } },
  moonrise: { as: ['idle'], mood: 'calm', more: true },
  batvisit: { as: ['idle'], mood: 'calm', more: true, uses: { looks: ['happy'], marks: ['stem'] } },
  company: { as: ['idle'], mood: 'calm', more: true, uses: { sideLooks: ['loaf'] } },
  nodoff: { as: ['idle'], mood: 'calm', more: true, uses: { side: true } },
  voxelbuild: { as: ['idle'], mood: 'calm', more: true },
  olivetree: { as: ['idle'], mood: 'calm', more: true },
  clover: { as: ['idle'], mood: 'calm', more: true, uses: { side: true, looks: ['cheer'] } },
  paintegg: { as: ['idle'], mood: 'calm', more: true, uses: { side: true } },
  hamsterwheel: { as: ['idle'], mood: 'funny', more: true, uses: { side: true } },
  mudbath: { as: ['idle'], mood: 'funny', more: true, uses: { side: true, looks: ['muddy'] } },
  gumbubble: { as: ['idle'], mood: 'funny', more: true, uses: { looks: ['oh', 'puddle', 'happy'] } },
  proudegg: { as: ['idle'], mood: 'funny', more: true, uses: { side: true, looks: ['brood', 'bawk', 'flap', 'flapUp'], marks: ['neck'] } },
  weatherfrog: { as: ['idle'], mood: 'funny', more: true, uses: { looks: ['beam', 'hum'] } },
  softshoe: { as: ['idle'], mood: 'funny', more: true, uses: { side: true, looks: ['sing'] } },
  mirrortwin: { as: ['idle'], mood: 'funny', more: true },
  meltdown: { as: ['idle'], mood: 'funny', more: true },
  redbadge: { as: ['idle'], mood: 'funny', more: true },
  jiggle: { as: ['idle'], mood: 'funny', more: true },
  constellation: { as: ['idle'], mood: 'magic', more: true },
  rainbow: { as: ['idle'], mood: 'magic', more: true, uses: { looks: ['nobrush'] } },
  rainbowribbon: { as: ['idle'], mood: 'magic', more: true, uses: { side: true } },
  fountain: { as: ['idle'], mood: 'magic', more: true },
  cloudthrone: { as: ['idle'], mood: 'magic', more: true },
  twinkle: { as: ['idle'], mood: 'magic', more: true },
  flowerring: { as: ['idle'], mood: 'magic', more: true, uses: { side: true } },
  wisp: { as: ['idle'], mood: 'magic', more: true },
  minibits: { as: ['idle'], mood: 'magic', more: true },
};

// What a made companion starts with, by its kind of body, as the "moves" of its design. Complete as
// they are, whatever else its drawing has. With no way to travel of its own it has the general ones
// (jetpack, grappling hook, wormhole, parachute). One that floats can't walk: the first way in its
// "travel" also takes it every short way, so it has to go up, down and across.
export const MADE_DEFAULTS = {
  legs: { walk: 'walk', travel: [], sleep: 'liedown', attack: 'stomp', idle: ['peekaboo', 'topple', 'colorcycle'] },
  noLegs: { walk: 'scoot', hop: 'bounce', travel: [], sleep: 'dreamcloud', attack: 'stomp', idle: ['peekaboo', 'topple', 'colorcycle'] },
  floats: { walk: 'none', travel: ['fly'], sleep: 'hover', attack: 'sting', idle: ['peekaboo', 'colorcycle', 'camouflage'] },
};
