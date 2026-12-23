// Designs made by chance for tests of the check (engine/design-check.js), the same for a number every time: each
// field is there or not, and its values are mostly the least and the most that field takes. Small looks on large
// bodies, places far outside, skins with bodies of their own: what each field allows by itself, put together.
import { randomFrom } from '../../preview/gallery/random.js';
import { MADE_MOVES } from '../../engine/made-moves.js';
import { NAMES } from '../../engine/design-check.js';

const LOOKS = ['leap', 'lie', 'curl', 'tuck', 'bite', 'duck', 'flap', 'wide'], OUT = 16;
const without = fields => Object.fromEntries(Object.entries(fields).filter(([, value]) => value !== undefined));

export function randomDesign(seed) {
  let random = randomFrom(Math.imul(seed + 1, 2654435761) >>> 0);
  const yes = chance => random() < chance, pick = list => list[Math.floor(random() * list.length)], maybe = (chance, make) => (yes(chance) ? make() : undefined);
  const times = (counts, make) => Array.from({ length: pick(counts) }, make);
  const edge = (lo, hi, between) => (yes(0.35) ? lo : yes(0.45) ? hi : between());
  const int = (lo, hi) => edge(lo, hi, () => lo + Math.floor(random() * (hi - lo + 1))), num = (lo, hi) => edge(lo, hi, () => lo + random() * (hi - lo));
  const size = () => pick([1, 2, 3, 4, 6, 10, 10, 13, 24, 48]);

  // Colors and drawings.
  const LETTERS = pick([['K'], ['K', 'w'], ['K', 'w', 'E', 'C', '0', 'z', 'À']]), letter = () => pick(LETTERS);
  const solid = () => `#${Math.floor(random() * 0xfffffe).toString(16).padStart(6, '0')}`, tag = () => `@${pick(['', '~', '^', '_', '+'])}${pick([...LETTERS, 'main'])}`, tint = () => pick([solid, tag])();
  const swap = () => Object.fromEntries(LETTERS.filter(() => yes(0.5)).map(from => [from, letter()]));
  const drawing = (w, h, holes = pick([0, 0, 0.3, 0.9])) => {
    const rows = Array.from({ length: h }, () => Array.from({ length: w }, () => (yes(holes) ? '.' : letter())).join(''));
    if (rows.every(row => /^\.+$/.test(row))) rows[0] = LETTERS[0] + rows[0].slice(1);
    return rows;
  };

  // Places in a drawing of w x h, up to 16 squares outside it.
  const col = w => int(-OUT, w - 1 + OUT), row = h => int(-OUT, h - 1 + OUT), point = (w, h) => [num(-OUT, w - 1 + OUT), num(-OUT, h - 1 + OUT)];
  const eyePlaces = (w, h) => times([0, 1, 2, 2, 8], () => [int(0, w - 1), int(0, h - 1)]), legPlaces = w => times([1, 2, 2, 4, 12], () => col(w));
  const head = (w, h) => without({ cols: [col(w), col(w)].sort((a, b) => a - b), top: maybe(0.7, () => row(h)) });
  const neck = (w, h) => ({ head: times([1, 4], () => [col(w), col(w), row(h)]), pivot: point(w, h), turn: num(-90, 90), drop: num(0, 16) });
  const splay = h => ({ hip: row(h), reach: times([1, 2, 12], () => pick([-16, -1, 1, 16])) });
  const patches = (w, h, most) => times([0, 1, most], () => [col(w), row(h), drawing(int(1, 8), int(1, 8), 0)]);
  const hanging = (w, h) => times([0, 1, 2, 8], () => { const wide = int(1, Math.min(6, w)), high = int(1, Math.min(16, h)); return { at: [int(0, w - wide), int(0, h - high)], art: drawing(wide, high, 0.2) }; });
  const sized = (w, h) => Object.fromEntries(times([1, 3], () => {
    const key = [w, h].map(n => Math.max(1, pick([n, n + 1, n - 1, Math.floor(n * 1.5)]))), [wide, high] = key.map(n => Math.min(48, pick([n, 1])));
    return [key.join('x'), without({ art: drawing(wide, high), eyes: maybe(0.5, () => eyePlaces(wide, high)) })];
  }));
  const tailPiece = () => ({ art: drawing(pick([1, 3, 16]), pick([1, 4, 32])), angle: num(-180, 180) });
  const look = (w, h, side) => {
    const own = yes(0.6), [wide, high] = own ? [pick([w, size()]), pick([h, size()])] : [w, h];
    return without({
      art: own ? drawing(wide, high) : undefined, eyes: maybe(0.3, () => eyePlaces(wide, high)), arms: maybe(0.2, () => false), legs: maybe(0.3, () => legPlaces(wide)), head: maybe(0.3, () => head(wide, high)),
      hat: maybe(0.1, () => ({ head: head(wide, high) })), behind: maybe(0.2, () => patches(wide, high, 4)), neck: maybe(0.2, () => neck(wide, high)),
      tail: side ? maybe(0.3, () => pick([false, { at: point(wide, high) }, { ...tailPiece(), tip: tailPiece() }])) : undefined,
    });
  };
  const looks = (w, h, side) => Object.fromEntries(LOOKS.filter(() => yes(0.4)).map(name => [name, look(w, h, side)]));

  // Its body.
  const W = size(), H = size(), SW = pick([W, W, size()]), SH = pick([H, H, size()]), armWidth = int(1, 6), legWidth = int(1, 8), legs = pick(['some', 'some', 'none', 'floats']);
  const items = maybe(0.5, () => Object.fromEntries(['sword', 'thing'].map(name => { const w = pick([1, 3, 32]), h = pick([1, 5, 32]); return [name, without({ art: drawing(w, h), grip: maybe(0.7, () => [int(-4, w + 3), int(-4, h + 3)]), front: maybe(0.3, () => true) })]; })));
  const item = () => pick([...NAMES.items, ...Object.keys(items || {}), ...Object.keys(items || {})]);
  const armsOf = () => without({
    row: row(H), style: pick([undefined, 'block', 'block', 'none']), at: maybe(0.5, () => int(-8, 8)), width: armWidth, length: int(1, 16), sleeve: maybe(0.5, () => int(0, 16)), color: solid(), hand: solid(), swing: maybe(0.4, () => num(0, 4)),
    rest: maybe(0.4, () => pick([num(-3.2, 3.2), ...NAMES.arms])), art: maybe(0.3, () => drawing(armWidth, int(1, 16))), sideArt: maybe(0.3, () => drawing(armWidth, int(1, 16))), grip: maybe(0.4, item), gripL: maybe(0.2, item),
    wrist: maybe(0.3, () => num(-3.2, 3.2)), upright: maybe(0.3, () => true),
  });
  const legsOf = () => without({
    style: pick([undefined, 'block', 'block']), cols: legPlaces(W), width: legWidth, length: maybe(0.8, () => int(0, 16)), color: solid(), foot: maybe(0.4, solid), footRows: maybe(0.4, () => int(1, 4)),
    art: maybe(0.3, () => drawing(legWidth, int(1, 16))), sideArt: maybe(0.3, () => drawing(legWidth, int(1, 16))), splay: maybe(0.2, () => splay(H)), give: maybe(0.3, () => int(0, 15)),
  });
  const eyes = () => without({
    at: eyePlaces(W, H), style: pick(['pupil', 'block', 'bead', 'notch', 'none', undefined]), w: maybe(0.5, () => int(1, 6)), h: maybe(0.5, () => int(1, 6)), color: maybe(0.6, solid), white: maybe(0.4, tint), iris: maybe(0.4, tint), lid: maybe(0.4, tint),
    closed: maybe(0.4, swap), gaze: maybe(0.3, () => ({ left: swap(), right: swap() })), wide: maybe(0.4, () => pick(LOOKS)), lenses: maybe(0.2, () => [[col(W), row(H)], [col(W), row(H)]]),
  });
  const side = maybe(0.7, () => without({
    art: drawing(SW, SH), eyes: maybe(0.8, () => eyePlaces(SW, SH)), legs: maybe(0.5, () => legPlaces(SW)), armRow: maybe(0.5, () => row(SH)), armCol: maybe(0.5, () => col(SW)), clothesRow: maybe(0.4, () => row(SH)), head: maybe(0.4, () => head(SW, SH)),
    hat: maybe(0.2, () => ({ head: head(SW, SH) })), neck: maybe(0.4, () => neck(SW, SH)), splay: maybe(0.2, () => splay(SH)), back: maybe(0.4, () => ({ col: col(SW), rows: [row(SH), row(SH)] })), behind: maybe(0.3, () => patches(SW, SH, 4)),
    sized: maybe(0.4, () => sized(SW, SH)), variants: maybe(0.7, () => looks(SW, SH, true)), tail: maybe(0.4, () => ({ at: point(SW, SH), ...tailPiece(), tip: tailPiece() })), hanging: maybe(0.3, () => ({ parts: hanging(SW, SH) })),
    left: maybe(0.4, () => without({ art: maybe(0.7, () => drawing(SW, SH)), behind: maybe(0.3, () => patches(SW, SH, 4)), variants: maybe(0.5, () => looks(SW, SH, true)), arm: maybe(0.4, () => drawing(armWidth, 4)), leg: maybe(0.4, () => drawing(legWidth, 4)) })),
  }));
  const variants = maybe(0.7, () => looks(W, H, false)), names = Object.keys({ ...variants, ...side?.variants });
  const body = without({
    kind: 'art', art: drawing(W, H), palette: Object.fromEntries([...LETTERS, 'q'].map(ch => [ch, solid()])), main: maybe(0.5, letter), eyes: maybe(0.8, eyes), arms: maybe(0.6, armsOf), legs: { some: legsOf, floats: () => ({ style: 'none', length: int(1, 16) }), none: () => undefined }[legs](), side,
    head: maybe(0.5, () => head(W, H)), neck: maybe(0.3, () => neck(W, H)), clothesRow: maybe(0.4, () => row(H)), variants, sized: maybe(0.5, () => sized(W, H)), behind: maybe(0.3, () => patches(W, H, 4)), fit: maybe(0.5, () => 'careful'),
    hanging: maybe(0.3, () => ({ parts: hanging(W, H), turn: num(0, 30) })), cycle: names.length ? maybe(0.5, () => ({ variants: times([1, 2, 5], () => pick(['', ...names])), every: num(40, 5000), under: names.filter(() => yes(0.3)) })) : undefined,
    hat: maybe(0.3, () => without({ letters: [letter()], head: maybe(0.6, () => head(W, H)) })), overHat: maybe(0.3, () => [letter()]), hands: maybe(0.3, () => ({ at: [col(W), row(H)], letter: letter(), hour: num(1, 24), minute: num(1, 24) })),
    flicker: maybe(0.3, () => ({ every: num(60, 2000), frames: times([1, 4], swap) })), aura: maybe(0.3, () => [{ colors: [tint()], every: num(100, 10000) }]),
  });

  // Arms that differ, or one: from chances of their own, so everything else of a number's design stays as it was.
  const apart = (arms, chance) => {
    if (!arms) return;
    const before = random;
    random = randomFrom(Math.imul(seed + 1, 1103515245) >>> 0);
    const arm = () => without({ row: maybe(0.6, () => row(H)), at: maybe(0.4, () => int(-8, 8)), width: maybe(0.6, () => int(1, 6)), length: maybe(0.6, () => int(1, 16)), sleeve: maybe(0.3, () => int(0, 16)), color: maybe(0.5, solid), hand: maybe(0.5, solid), rest: maybe(0.3, () => num(-3.2, 3.2)) });
    const shown = own => drawing(own?.width ?? armWidth, yes(0.8) ? own?.length ?? arms.length ?? 4 : int(1, 16));
    if (yes(chance)) Object.assign(arms, without({ right: maybe(0.6, arm), only: maybe(0.3, () => pick(['left', 'right'])), side: maybe(0.3, arm) }));
    if (arms.right && yes(0.5)) arms.artR = shown(arms.right);
    if (arms.side && yes(0.7)) arms.sideArt = shown(arms.side);
    random = before;
  };
  apart(body.arms, 0.5);
  // Arms that are lifted, and a place of its own for the right one from the side: from chances of their own too.
  {
    const before = random, { arms, side } = body;
    random = randomFrom(Math.imul(seed + 1, 69069) >>> 0);
    for (const arm of [arms, arms?.right, arms?.side]) if (arm && yes(0.3)) arm.lift = yes(0.7);
    if (side && yes(arms?.right ? 0.5 : 0.1)) side.armColR = col(SW);
    random = before;
  }

  // Its sizes, and skins with colors, additions and bodies of their own.
  const leg = () => int(0, (body.legs?.length ?? 1) + 2), near = (w, h) => [int(Math.ceil(w / 2), Math.floor(w * 1.5)), int(Math.ceil(Math.max(h / 2, Math.min(3, h))), Math.floor(h * 1.5)), leg()], turned = side ? [SW, SH] : [W, H];
  const shapes = maybe(0.5, () => ({ normal: [W, H, leg()], side: side ? [SW, SH, leg()] : near(W, H), squash: near(W, H), stretch: near(W, H), tall: near(W, H), lie: near(W, H), sideSquash: near(...turned), lean: near(...turned), sideLie: near(...turned) }));
  const skinBody = () => without({
    art: maybe(0.6, () => (yes(0.6) ? drawing(W, H) : drawing(size(), size()))), variants: maybe(0.2, () => pick([null, { flap: look(W, H, false) }])), behind: maybe(0.3, () => pick([null, patches(W, H, 4)])), neck: maybe(0.2, () => null),
    arms: maybe(0.4, () => without({ style: maybe(0.4, () => 'block'), length: maybe(0.4, () => int(1, 16)), art: maybe(0.4, () => null), grip: maybe(0.4, item) })), legs: maybe(0.3, () => without({ cols: maybe(0.4, () => legPlaces(W)), sideArt: maybe(0.4, () => null) })),
    side: maybe(0.4, () => without({ art: maybe(0.5, () => drawing(SW, SH)), legs: maybe(0.4, () => legPlaces(SW)), tail: maybe(0.3, () => null), left: maybe(0.4, () => null) })),
  });
  const skin = name => without({
    label: name, colors: maybe(0.7, () => ({ [letter()]: solid(), Z: solid() })), extra: maybe(0.5, () => ({ front: patches(W, H, 16), side: patches(SW, SH, 16) })), fx: maybe(0.4, () => pick(NAMES.effects)),
    wear: maybe(0.3, () => ({ head: pick(NAMES.hats) })), items: items && maybe(0.3, () => ({ sword: { art: drawing(3, pick([5, 32])) } })), body: maybe(0.7, skinBody),
  });
  const moves = without({ travel: maybe(0.5, () => times([3], () => pick(Object.keys(MADE_MOVES)))), idle: maybe(0.5, () => times([3], () => pick(Object.keys(MADE_MOVES)))), weapon: maybe(0.4, item) });
  const skins = maybe(0.6, () => Object.fromEntries(times([1, 2], (_, i) => [`skin${i}`, skin(`Skin ${i}`)])));
  for (const { body } of Object.values(skins || {})) apart(body?.arms, 0.3);
  return without({ name: `Chance ${seed}`, items, moves, body, shapes, skins });
}
