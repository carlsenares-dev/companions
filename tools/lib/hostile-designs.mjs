// Designs for tests of the check (engine/design-check.js): a plain one, one with every field a made
// companion can have, and many made to do harm.

// A drawing of w x h in one letter.
export const art = (w, h, letter = 'K') => Array(h).fill(letter.repeat(w));

// The design with the value at `path` ("body.eyes.at.0") changed; undefined takes it out. A new object.
export function change(design, path, value) {
  const out = structuredClone(design), keys = path.split('.'), last = keys.pop();
  let at = out;
  for (const key of keys) { if (at[key] === null || typeof at[key] !== 'object') { if (value === undefined) return out; at[key] = {}; } at = at[key]; }
  if (value === undefined) delete at[last];
  else Object.defineProperty(at, last, { value, writable: true, enumerable: true, configurable: true });
  return out;
}
export const get = (design, path) => path.split('.').reduce((at, key) => at?.[key], design);
export const frozen = value => { if (value && typeof value === 'object') { Object.values(value).forEach(frozen); Object.freeze(value); } return value; };

// The least a made companion can be, with what `more` adds to its body and `rest` to the design.
export const plain = ({ letter = 'K', more = {}, ...rest } = {}) => ({ name: 'Plain', ...rest,
  body: { kind: 'art', art: art(10, 10, letter), palette: { [letter]: '#3E8E5A' }, eyes: { style: 'none', at: [] }, legs: { cols: [2, 7], color: '#3E8E5A' }, ...more } });

const HEAD = { cols: [1, 8], top: 1 }, NECK = { head: [[5, 9, 4]], pivot: [5.5, 4], turn: 28, drop: 1 }, PATCH = [[-3, 2, ['K.', 'wK']]];
const LOOK = { art: art(10, 10, 'w'), eyes: [[2, 3]], arms: false, legs: [2, 6], head: HEAD, hat: { head: HEAD }, behind: PATCH, neck: NECK, hanging: false };
const SIDE_LOOK = { ...LOOK, tail: { at: [0.5, 5], art: ['KK', 'KK'], angle: 45, tip: { art: ['w'], angle: 20 } } };

// What goes in it with its legs: a look and a side view only say where they are.
export const LEGS = ['body.legs', 'body.variants.flap.legs', 'body.side.legs', 'body.side.variants.flap.legs', 'body.side.left.leg', 'body.side.left.variants.flap.legs', 'skins.robin.body.legs'];
// Every field of a made companion once. Nothing in it goes when something else does, except what the test names.
export const FULL = JSON.parse(JSON.stringify({
  name: 'Robin', about: 'A small bird that never stops looking around.', outfits: ['head', 'body'], does: { 'party.host': true, jetpack: false, topple: false }, bed: true,
  fight: { hits: [3, 5], tempo: 0.8 },
  shapes: { normal: [10, 10, 3], squash: [11, 9, 3], stretch: [9, 11, 3], tall: [9, 11, 3], side: [10, 10, 3], sideSquash: [11, 9, 3], lean: [10, 10, 3], lie: [12, 8, 0], sideLie: [10, 9, 0] },
  moves: { walk: 'waddle', hop: 'bounce', sleep: 'liedown', attack: 'stomp', travel: ['leap', 'flipdown'], idle: ['peekaboo', 'topple'], no: ['lean', 'chair'], weapon: 'sword', goo: ['main', 'w'], pace: 1.2, danceTempo: 0.8 },
  items: {
    sword: { art: ['.w.', '.w.', 'KKK', '.K.'], grip: [1, 3] },
    shield: { art: art(4, 4, 'w'), grip: [1, 2], front: true, reads: [1, 0, 2, 3] },
  },
  body: {
    kind: 'art', art: ['.KKKKKKKK.', 'KKKKKKKKKK', ...art(10, 7, 'K'), 'KKwwwwwwKK'],
    palette: { K: '#8C5063', w: '#FFFFFF', y: '#FFC93C80', b: '#101010', p: '#FF80C0' }, main: 'K', keep: ['w'], paint: ['K', 'arms'], tones: { K: 0.1 }, gap: 0.03, opacity: { w: 0.8 },
    eyes: { at: [[2, 3], [6, 3]], style: 'block', w: 2, h: 2, color: '#101010', white: '#FFFFFF', iris: '@K', lid: '@~K', glow: 'E', closed: { w: 'K' }, wide: 'duck',
      gaze: { left: { w: 'K' }, right: { K: 'w' } }, lenses: [[2, 3], [6, 3]], look: 'middle' },
    arms: { style: 'block', row: 5, at: 1, width: 3, length: 4, sleeve: 2, color: '#8C5063', hand: '#FFFFFF', swing: 1.5, rest: 0.3, art: art(3, 4), artR: art(3, 4, 'w'), sideArt: art(3, 4, 'b'),
      grip: 'sword', gripL: 'shield', wrist: -1, wristL: 1, wristSide: 0.5, upright: true, only: 'left',
      right: { row: 4, at: 2, width: 3, length: 4, sleeve: 1, color: '#101010', hand: '#8C5063', rest: 0.2 }, side: { row: 4, at: 1, width: 3, length: 4, sleeve: 1, color: '#101010', hand: '#8C5063', rest: 'forward' } },
    legs: { style: 'block', cols: [1, 6], width: 3, length: 3, color: '#8C5063', foot: '#101010', footRows: 1, art: art(3, 3), sideArt: art(3, 3, 'b'), splay: { hip: 8, reach: [-4, 4] }, give: 1 },
    side: {
      art: art(10, 10), eyes: [[7, 3]], eye: { w: 1, h: 2, white: '#FFFFFF', iris: '@b', look: 'out' }, legs: [2, 6], armRow: 5, armCol: 4, clothesRow: 5, mouths: [[6.5, 6]], head: HEAD, hat: { head: HEAD }, neck: NECK,
      splay: { hip: 8, reach: [-3, 3] }, back: { col: 1, rows: [3, 8] }, behind: PATCH, sized: { '11x9': { art: art(11, 9), eyes: [[7, 3]] } }, variants: { flap: SIDE_LOOK, duck: { art: art(12, 6) } },
      tail: { at: [0, 6.5], art: ['KK', 'KK', 'Kw'], angle: 120, tip: { art: ['ww'], angle: -30 } }, hanging: { parts: [{ at: [4, 7], art: ['wK', 'K.'] }] },
      left: { art: art(10, 10, 'w'), behind: PATCH, arm: art(3, 4, 'w'), leg: art(3, 3, 'w'), hanging: { parts: [] }, sized: { '11x9': { art: art(11, 9, 'w'), eyes: [[7, 3]] } }, variants: { flap: SIDE_LOOK } },
    },
    head: HEAD, neck: NECK, clothesRow: 5, mouths: [[4.5, 6]], variants: { flap: LOOK, duck: { art: art(12, 6) } }, sized: { '11x9': { art: art(11, 9), eyes: [[2, 3], [7, 3]] } }, behind: PATCH,
    cycle: { variants: ['', 'flap'], every: 200, under: ['duck'] }, hat: { letters: ['y'], head: HEAD }, dress: ['K'], overHat: ['w'], reads: ['Kw', 'yb'],
    hands: { at: [5, 5], letter: 'b', hour: 2, minute: 3.5 }, flicker: { every: 120, frames: [{}, { w: 'y' }] }, blink: { letter: 'w', off: 'K', period: 600 },
    fit: 'careful', hanging: { parts: [{ at: [1, 6], art: ['KK', 'Kw', '.w'] }, { at: [7, 7], art: ['K', 'w'] }], turn: 12, every: 1800 },
    aura: [{ colors: ['#FFFFFF', '@w', '@~main'], every: 300, area: [0, -0.2, 1, 0.5], size: [0.4, 0.8], life: 900, rise: 6, drift: 1.5, fade: 0.9, awake: true }], bob: [1, 1800], faces: 'right',
  },
  skins: {
    robin: {
      label: 'Red robin', colors: { w: '#FFE0C0', z: '#D8343F', arms: '#D8343F' }, eye: '#101010', eyes: { white: '#FFFFFF', iris: '@z', lid: '@~z', glow: 'E' }, fx: 'sparkle', wear: { head: 'crown', glasses: true },
      extra: { front: [[2, -2, ['z.z']]], side: [[4, -2, ['zz']]] }, opacity: { w: 0.5 }, items: { shield: { art: art(4, 4, 'z'), grip: [1, 2] } },
      body: { art: art(10, 10, 'z'), hat: null, cycle: { variants: ['', 'flap'], every: 300 }, side: { tail: null, armCol: 3 }, arms: { width: 3, grip: 'sword' }, legs: { footRows: 2 }, eyes: { white: '#FFE0C0' } },
    },
    gold: { off: true, colors: { w: '#FFF8E1' } },
  },
}));                                      // (each part its own, so changing one changes no other)

// The same with animations of its own (plays.js), and the looks that are their pictures.
export const WALK = 'my-walk00000001', DANCE = 'my-dance0000001', BITE = 'my-bite00000001', SWAY = 'my-sway00000001';
const picture = (w, h, more) => ({ art: art(w, h), arms: false, legs: [], hanging: false, ...more });
const PLAYS = [
  { id: WALK, label: 'Long steps', as: 'walk', view: 'side', stride: 4.5, steps: [[`${WALK}-0`, 80], [`${WALK}-1`, 5000]] },
  { id: DANCE, label: 'Wing dance', as: 'idle', view: 'front', back: true, times: 3, steps: [[`${DANCE}-0`, 130], [`${DANCE}-1`, 200], [`${DANCE}-0`, 130]] },
  { id: BITE, label: 'Bite', as: 'attack', view: 'side', hit: 1, steps: [[`${BITE}-0`, 100], [`${BITE}-1`, 100]] },
  { id: SWAY, label: 'Sway', as: 'dance', view: 'front', back: true, steps: [[`${SWAY}-0`, 250], [`${SWAY}-1`, 300], [`${SWAY}-0`, 250]] },
];
const FRONT_PICTURES = { [`${DANCE}-0`]: picture(12, 11), [`${DANCE}-1`]: picture(12, 11, { eyes: [[2, 3], [7, 3]], head: HEAD }), [`${SWAY}-0`]: picture(10, 11), [`${SWAY}-1`]: picture(10, 11) };
const SIDE_PICTURES = Object.fromEntries([[WALK, 10], [BITE, 20]].flatMap(([id, w]) => [0, 1].map(i => [`${id}-${i}`, picture(w, 10, { tail: false })])));

export const PLAYED = change(change(change(FULL, 'plays', PLAYS), 'body.variants', { ...FULL.body.variants, ...FRONT_PICTURES }), 'body.side.variants', { ...FULL.body.side.variants, ...SIDE_PICTURES });

// Three steps with a return through the middle step, so the round lasts four picture times.
export function withRound(as, ms) {
  const id = 'my-000000000001', looks = [0, 1, 2].map(n => `${id}-${n}`);
  const variants = { ...FULL.body.variants, ...Object.fromEntries(looks.map(look => [look, picture(10, 11)])) };
  return { ...FULL, body: { ...FULL.body, variants }, plays: [{ id, label: 'Round', as, view: 'front', back: true, steps: looks.map(look => [look, ms]) }] };
}

// What the check of a design has to stand up to: each a change to Robin that did harm before there was one, or
// would. [what, { path: value }, what it comes to: the error's code, or which parts are
// gone, what is there instead ({ path: value }), or null (it does nothing)].
const skin = { label: 'One', colors: { K: '#FF0000' } };
export const HARMFUL = [
  // Nothing to draw it from.
  ['no rows', { 'body.art': [] }, 'drawing'], ['a drawing that is a text', { 'body.art': 'KKKK' }, 'drawing'], ['no body', { body: undefined }, 'drawing'],
  ['rows of different length', { 'body.art': ['KKKK', 'KK', 'KKKK'] }, 'drawing'], ['a drawing of dots', { 'body.art': ['....', '....'] }, 'drawing'], ['too wide', { 'body.art': art(49, 4) }, 'drawing'],
  ['a color that is a number', { 'body.palette.K': 5 }, 'color'], ['a color by name', { 'body.palette.K': 'red' }, 'color'], ['a letter without a color', { 'body.palette.K': undefined }, 'color'],
  ['nothing to see', { 'body.opacity': undefined, 'body.palette': { K: '#8C506300', w: '#FFFFFF00', y: '#FFC93C', b: '#101010' } }, 'drawing'], ['too faint to see', { 'body.opacity': undefined, 'body.art': [...art(10, 9, 'w'), 'wwwwwwwwwK'], 'body.palette.w': '#FFFFFF20' }, 'drawing'],
  ['a player skin\'s plan', { plan: 'player' }, 'plan'], ['too many drawings', { 'body.variants': Object.fromEntries(Array.from({ length: 48 }, (_, i) => [`look${i}`, { art: art(48, 48) }])) }, 'big'],
  // The start, and a frame of everybody's.
  ['an outfit nobody has', { outfits: ['x'] }, ['outfits']], ['a move nobody has', { 'moves.attack': 'nothere' }, []], ['a file outside of the moves', { 'moves.travel': ['../../runtime/clock'] }, ['moves.travel']],
  ['a skin that is null', { 'skins.robin': null }, ['skins.robin']], ['a skin named like a part of every object', { 'skins.constructor': skin, 'skins.__proto__': skin, 'skins.toString': skin }, []],
  ['shapes without a side', { 'shapes.side': undefined }, ['shapes']], ['shapes without a lean', { 'shapes.lean': undefined }, ['shapes']], ['a shape that is a number', { 'shapes.squash': 5 }, ['shapes']],
  ['shapes that take all memory', { 'shapes.normal': [30000, 30000, 3] }, ['shapes']], ['a shape of no width', { 'shapes.squash': [0, 9, 3] }, ['shapes']],
  ['an idle animation without its looks', { 'body.cycle': { every: 200 } }, ['body.cycle']], ['one in no time', { 'body.cycle.every': 0 }, ['body.cycle']], ['one of a look that isn\'t there', { 'body.variants': undefined, 'body.side.variants': undefined, 'body.eyes.wide': undefined }, ['body.variants', 'body.side.variants', 'body.eyes.wide', 'body.cycle', 'skins.robin.body.cycle']],
  ['an eye color that is a number', { 'body.eyes.white': 5, 'body.eyes.color': 5 }, ['body.eyes.white', 'body.eyes.color']], ['eyes a billion wide', { 'body.eyes.w': 1e9 }, ['body.eyes.w']],
  ['a side eye a billion wide', { 'body.side.eye.w': 1e9 }, ['body.side.eye.w']], ['a skin\'s eyes a billion wide', { 'skins.robin.eyes.w': 1e9 }, []], ['the same in its body', { 'skins.robin.body.eyes.w': 1e9 }, []], ['and in that one\'s side view', { 'skins.robin.body.side.eye': { w: 1e9 } }, { 'skins.robin.body.side.eye': {} }],
  ['sunglasses a billion wide', { 'body.sized.11x9.eyes': [[-1e9, 3], [1e9, 3]] }, ['body.sized.11x9.eyes']], ['a drawing for one size, without the drawing', { 'body.sized.11x9.art': undefined }, ['body.sized']],
  ['legs a billion long', { 'body.legs.length': 1e9 }, ['body.legs.length']], ['legs a billion wide', { 'body.legs.width': 1e9 }, ['body.legs.width', 'body.legs.art', 'body.legs.give', 'body.legs.sideArt', 'body.side.left.leg']],
  ['a back of a billion rows', { 'body.side.back.rows': [0, 1e9] }, ['body.side.back']], ['legs that spread by nothing', { 'body.legs.splay.reach': [0, 0] }, ['body.legs.splay']],
  ['a look of dots', { 'body.variants.duck.art': ['....'], 'body.side.variants.duck.art': ['....'] }, ['body.variants.duck', 'body.side.variants.duck', 'body.cycle.under', 'body.eyes.wide']],
  ['a thing of dots', { 'items.shield.art': ['....', '....'] }, ['items.shield', 'body.arms.gripL']], ['a side view of dots', { 'body.side.art': art(10, 10, '.') }, ['body.side', 'skins.robin.body.side']],
  ['a main color that has none', { 'body.main': 'Q' }, ['body.main']], ['holding what every object has', { 'body.arms.grip': 'constructor', 'body.arms.rest': 'toString' }, ['body.arms.grip', 'body.arms.rest']], ['the same as a weapon', { 'moves.weapon': 'constructor' }, ['moves.weapon']],
  ['the same as a color', { 'body.eyes.iris': '@+constructor', 'skins.robin.eyes.iris': '@+constructor' }, ['body.eyes.iris', 'skins.robin.eyes.iris']],
  // Light without end, and places far away.
  ['light without colors', { 'body.aura.0.colors': undefined }, ['body.aura']], ['3,000 lights in no time', { 'body.aura': Array(3000).fill({ colors: ['#FFFFFF'], every: 0 }) }, ['body.aura']], ['a light in no time', { 'body.aura.0.every': 0 }, ['body.aura']], ['light without its time', { 'body.aura.0.every': undefined }, ['body.aura']],
  ['light anywhere on the screen', { 'body.aura.0.area': [-500, -500, 500, 500] }, ['body.aura.0.area']], ['something behind it, far away', { 'body.behind': [[1e6, 2, ['KK']]] }, ['body.behind']], ['a skin\'s, far away', { 'skins.robin.extra.front': [[0, 1e6, ['KK']]] }, ['skins.robin.extra.front']],
  ['something hanging far away', { 'body.hanging.parts.0.at': [1e9, 0] }, { 'body.hanging.parts': [{ at: [7, 7], art: ['K', 'w'] }] }], ['swinging all the way round', { 'body.hanging.turn': 1e9 }, ['body.hanging.turn']], ['swinging in no time', { 'body.hanging.every': 0 }, ['body.hanging.every']], ['a thousand hanging parts', { 'body.hanging.parts': Array(1000).fill({ at: [1, 6], art: ['K'] }) }, ['body.hanging']],
  ['a tail far away', { 'body.side.tail.at': [1e6, 0] }, ['body.side.tail']], ['a head far away', { 'body.head.top': 1e6 }, { 'body.head.top': 0 }], ['a place that is a text', { 'body.side.armCol': '4' }, ['body.side.armCol']], ['hands of a clock a thousand long', { 'body.hands.hour': 1000 }, ['body.hands']],
  ['a part of its thing that never turns, a billion wide', { 'items.shield.reads': [0, 0, 1e9, 1e9] }, ['items.shield.reads']], ['far away', { 'items.shield.reads': [1e9, 0, 1, 1] }, ['items.shield.reads']], ['a thousand places for its head', { 'body.neck.head': Array(1000).fill([0, 1, 2]) }, ['body.neck']],
  ['too much to draw at once', { 'body.behind': Array(4).fill([0, 0, art(48, 48)]) }, 'big'],
  // Half an object, and other kinds of value.
  ['half a hat', { 'body.hat.letters': undefined }, ['body.hat']], ['half a tail', { 'body.side.tail.art': undefined }, ['body.side.tail']], ['half a head', { 'body.head.cols': undefined }, ['body.head']], ['half a clock', { 'body.hands.letter': undefined }, ['body.hands']], ['half a flicker', { 'body.flicker.frames': undefined }, ['body.flicker']],
  ['a list for an object', { 'body.arms': [], 'body.legs': [], skins: [] }, ['body.arms', 'body.side.left.arm', 'skins', ...LEGS]], ['an object for a list', { 'body.keep': { 0: 'w' }, 'moves.travel': { 0: 'leap' }, outfits: { 0: 'head' } }, ['body.keep', 'moves.travel', 'outfits']],
  ['numbers without end', { 'body.legs.length': Infinity, 'moves.pace': -Infinity, 'fight.tempo': NaN }, ['body.legs.length', 'moves.pace', 'fight.tempo']],
  ['bob in no time', { 'body.bob': [5, 0] }, ['body.bob']], ['see-through by a text', { 'skins.robin.opacity': { w: '1' } }, ['skins.robin.opacity']], ['a skin with a class of the menu', { 'skins.robin.fx': 'on small card' }, ['skins.robin.fx']],
  ['a skin nobody can see', { 'skins.robin.colors.z': '#D8343F00' }, ['skins.robin']], ['a duel without end', { 'fight.hits': [1e9, 1e9] }, ['fight.hits']], ['no pace', { 'moves.pace': 0 }, ['moves.pace']],
  // What only our own designs have.
  ['a block for a body', { 'body.kind': 'block' }, []], ['moves of a duel', { 'fight.ultra': 'wrath', 'fight.fall': '../../ui/css' }, []], ['points nobody asks for', { 'body.beak': [1e9, 1], 'body.side.horn': 'x' }, []],
  ['a family', { babies: true, evil: { eyes: { w: 1e9 } }, winter: { colors: { K: 'x' } }, colors: { body: 'x' }, clothes: { suit: 'Suit' }, blocks: { brick: 'Bricks' } }, []], ['a field nobody knows', { nothere: 1, 'body.torso': [0, 1e9], 'body.__proto__': { art: [] }, '__proto__': { plan: 'player' } }, []],
  ['another companion\'s name', { id: '__proto__', group: 'constructor' }, null], ['no name', { name: undefined }, { name: 'Unnamed' }], ['a name that is a number', { name: 5 }, { name: 'Unnamed' }], ['a name of nothing', { name: ' \u202E ' }, { name: 'Unnamed' }],
];
// What the body's size does to a drawing of 48 x 48 with a look, a view or a part that is far too small for it: each
// place outside is drawn as many times further out, hundreds of squares away. Nothing is wrong with them, they only
// must not take clicks where nothing shows, nor cost much. [what, what its body has, its skins].
const K = ['K'], FAR = [[-16, -16, K], [63, 63, K]], small = { art: ['KK', 'KK'] };
export const FAR_OUT = [
  ['a look of one square, with things behind the body', { variants: { a: { art: K } }, cycle: { variants: ['a'], every: 5000 }, behind: FAR }],
  ['things behind a small look', { variants: { a: { art: art(4, 4), behind: [[-16, 0, K]] }, b: { art: art(4, 4) } } }],
  ['things behind a side view of one square', { side: { art: K, behind: [[-16, 0, K]], armCol: 0 } }],
  ['the same on its left side', { side: { art: K, left: { art: K, behind: [[16, 0, K]], arm: K } }, arms: { row: 3, color: '#123456', width: 1 } }],
  ['what a skin adds, on a small look', { variants: { b: { art: art(4, 4) } } }, { one: { label: 'One', extra: { front: [[-16, 0, K]] } }, two: { label: 'Two' } }],
  ['eyes of the body on a small look', { eyes: { at: [[40, 40]], style: 'pupil' }, variants: { a: { art: art(4, 4) }, b: { art: art(4, 4), eyes: [[1, 1]] } } }],
  ['a hat on a small side view', { side: { ...small, head: { cols: [0, 1], top: -16 }, hat: { head: { cols: [0, 1], top: -16 } }, armRow: 1 } }],
  ['a neck around a joint far away', { neck: { head: [[0, 47, 47]], pivot: [-16, 63], turn: 90, drop: 16 } }],
  ['a neck on a side look of one square, and what a skin adds above and below it', { neck: { head: [[0, 47, 63]], pivot: [24, 24], turn: 30, drop: 1 }, side: { art: art(48, 48), neck: { head: [[0, 47, 63]], pivot: [24, 24], turn: 30, drop: 1 }, variants: { a: { art: K } }, armCol: 0 }, variants: { a: { art: art(48, 48) } }, cycle: { variants: ['a'], every: 5000 } }, { one: { label: 'One', extra: { side: [[0, -16, K], [0, 63, K]] } } }],
  ['a tail on a small side view', { side: { ...small, tail: { at: [-10, 0], art: K }, armRow: 1 } }],
  ['a back on a small side view', { side: { ...small, back: { col: 0, rows: [-9, 1] }, armRow: 1 } }],
  ['hips on a small side view', { side: { ...small, splay: { hip: -9, reach: [16] }, armRow: 1 } }],
  ['arms far out on a small look', { arms: { row: 3, color: '#123456', at: -8 }, variants: { a: small, b: { ...small, arms: false } } }],
];
// One resized with care, with things far outside and a small look.
export const CAREFUL = plain({ more: { fit: 'careful', art: art(48, 48), behind: FAR, variants: { a: { art: art(4, 4) } }, cycle: { variants: ['a'], every: 5000 } } });
// The tallest drawing there can be, with long legs, arms, a tail in two pieces and a sword. stretched: by half as it stretches.
export function tallest({ stretched = false } = {}) {
  const head = { cols: [10, 40], top: 0 }, limb = { style: 'block', color: '#3E8E5A' }, neck = { head: [[22, 46, 20]], pivot: [34, 18], turn: 30, drop: 1 }, leg = 16;
  const shapes = { normal: [48, 48, leg], squash: [52, 40, leg], stretch: [44, 72, 18], tall: [44, 72, 18], lie: [56, 30, 0], side: [40, 48, leg], sideSquash: [44, 40, leg], lean: [40, 60, 18] };
  return {
    name: 'Tall', ...(stretched && { shapes }), items: { sword: { art: art(3, 16), grip: [1, 14] } }, moves: { walk: 'walk', sleep: 'sit', attack: 'stomp', weapon: 'sword' },
    body: {
      kind: 'art', art: art(48, 48), palette: { K: '#3E8E5A' }, eyes: { at: [[14, 10], [30, 10]], style: 'pupil' }, head, neck, behind: [[-6, 10, art(16, 48)], [44, 10, art(16, 48)]],
      arms: { ...limb, hand: '#3E8E5A', row: 14, at: 2, width: 6, length: 16, grip: 'sword' }, legs: { ...limb, cols: [8, 32], width: 8, length: leg }, variants: { duck: { art: art(48, 30) } },
      side: { art: art(40, 48), eyes: [[30, 10]], head, neck, legs: [6, 26], back: { col: 0, rows: [12, 36] }, tail: { at: [0, 34], art: art(8, 32), angle: 110, tip: { art: art(6, 32), angle: 20 } } },
      hanging: { parts: [{ at: [20, 30], art: art(6, 18) }] },
    },
  };
}
export const harm = (changes, design = FULL) => Object.entries(changes).reduce((all, [path, value]) => change(all, path, value), design);

// Pictures that take long to look at: as many as there may be, 96, each with every letter, in 24 skins. Almost every letter
// can be drawn as many others: eyes that shut and look aside, rows that keep their order, and as many flickers as may be.
export function manyPictures(letters) {
  const at = i => letters[i % letters.length], some = (n, to) => Object.fromEntries(Array.from({ length: 64 }, (_, i) => [at(n + i), at(to(i))]));
  const rows = n => Array.from({ length: 16 }, (_, r) => Array.from({ length: 16 }, (_, c) => at(r * 16 + c + n)).join(''));
  const ids = ['1', '2', '3', '4'].map(n => `my-00000000000${n}`), pictures = (ids, more) => Object.fromEntries(ids.flatMap(id => Array.from({ length: 24 }, (_, i) => [`${id}-${i}`, picture(16, 16, { art: rows(i), ...more })])));
  return {
    name: 'Slow', plays: ids.map((id, n) => ({ id, label: 'Slow', as: 'idle', view: n < 2 ? 'front' : 'side', times: 1, steps: Array.from({ length: 24 }, (_, i) => [`${id}-${i}`, 80]) })),
    body: {
      kind: 'art', art: rows(0), palette: Object.fromEntries(letters.map((ch, i) => [ch, `#${(0x202020 + i * 50021).toString(16)}`])),
      eyes: { style: 'none', at: [], closed: some(0, i => 64 + i), gaze: { left: some(0, i => 64 + (i + 21) % 64), right: some(0, i => 64 + (i + 42) % 64) } },
      reads: Array.from({ length: 16 }, (_, r) => letters.slice(r * 16, r * 16 + 16).join('')), flicker: { every: 60, frames: Array.from({ length: 32 }, (_, f) => some(64, i => i + f * 8 + 1)) },
      variants: pictures(ids.slice(0, 2)), side: { art: rows(0), variants: pictures(ids.slice(2), { tail: false }) },
    },
    skins: Object.fromEntries(Array.from({ length: 24 }, (_, i) => [`skin${i}`, { label: `Skin ${i}`, fx: 'aurora', opacity: Object.fromEntries(letters.map(ch => [ch, 1])) }])),
  };
}

// As much of everything as the check allows together: 48 x 48, sixteen looks in every letter, every limb, 24 skins.
export function largest({ letters, steps = 3, skins = 24, side = 48 }) {
  const noisy = (w, h, seed) => Array.from({ length: h }, (_, r) => Array.from({ length: w }, (_, c) => letters[(r * 7 + c * 13 + r * c + seed * 31) % letters.length]).join(''));
  const color = i => `#${(0x101010 + i * 4099).toString(16).padStart(6, '0').slice(-6)}`, palette = by => Object.fromEntries([...letters].map((ch, i) => [ch, color(i + by)]));
  const limb = { color: '#112233', style: 'block' }, looks = of => Object.fromEntries(Array.from({ length: 16 }, (_, i) => [`look${i}`, { art: noisy(side, side, i + of), eyes: [[2, 3], [20, 3]] }]));
  const eyes = { at: Array.from({ length: 8 }, (_, i) => [i * 6, 5]), w: 6, h: 6 }, variants = looks(1), hanging = { parts: Array.from({ length: 4 }, (_, i) => ({ at: [i * 12, side - 32], art: noisy(10, 32, i) })) };
  return {
    name: 'Largest', outfits: ['head', 'body'],
    body: {
      kind: 'art', art: noisy(side, side, 0), palette: palette(0), eyes, variants, fit: 'careful', hanging, cycle: { variants: Array.from({ length: steps }, (_, i) => `look${i % 16}`), every: 40, under: Object.keys(variants) },
      arms: { ...limb, row: 20, width: 6, length: 16, art: noisy(6, 16, 3) }, legs: { ...limb, cols: Array.from({ length: 6 }, (_, i) => i * 8), width: 8, length: 16, art: noisy(8, 16, 4) },
      side: { art: noisy(side, side, 5), eyes: eyes.at, hanging, legs: [2, 20], variants: looks(20), tail: { at: [0, 40], art: noisy(16, 32, 6), angle: 120, tip: { art: noisy(16, 32, 7), angle: 20 } } },
      aura: Array(4).fill({ colors: ['#FFFFFF'], every: 100, life: 3000, area: [-1, -1, 2, 2] }),
    },
    skins: Object.fromEntries(Array.from({ length: skins }, (_, i) => [`skin${i}`, { label: `Skin ${i}`, colors: palette(i + 1), extra: { front: [[-16, -16, noisy(20, 20, i % 2)]] }, fx: 'rainbow' }])),
  };
}
