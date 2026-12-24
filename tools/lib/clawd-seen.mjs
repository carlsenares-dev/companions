// Clawd as somebody sees him, for tests that ask about him from outside: what is drawn is laid flat, and each square has a color.
//   clawd()                        his design, anew each time, and frozen
//   PLAIN                          how he looks without anything on, { name: { view, shape or size, pose, rows } }: drawn once and
//                                  written down here, so that nothing done for his paint or his animations changes it.
//                                  # his body, arms and legs, o an eye, + the arm behind him, - an eye that is shut
//   SIZES                          the sizes he has, and some he passes through: [{ name, view, bw, bh, leg }]
//   seen(design, key, pose, now)   Map "column,row" -> color of him (or another one with stick limbs) in that skin; pose as in
//                                  engine/rig.js, what is missing as at rest. evil: true as an evil one
//   lettered(squares, own)         the same in rows, in the letters of PLAIN. own: { body, eye }, his colors in that skin
//   differ(a, b)                   the squares that aren't the same in both, in words
//   underEye(at, eye, away, own)   what lies under an eye, where nobody can paint: at(column, row) is what a square has (undefined:
//                                  there is none), away -1 or 1, the side its other eye isn't on, own what an unpainted square has
//   darker(color, by)              a color in the shade of the arm behind him (ARM) or of an eye that is shut (SHUT)
import { readFileSync } from 'node:fs';
import { colorOf } from '../../engine/pixels.js';
import { buildCompanion, shapesOf } from '../../engine/rig.js';
import { evilLook, lookFor } from '../../engine/skins.js';

export const frozen = value => { if (value && typeof value === 'object' && !Object.isFrozen(value)) { Object.freeze(value); Object.values(value).forEach(frozen); } return value; };
const text = readFileSync(new URL('../../companions/clawd/design.json', import.meta.url), 'utf8');
export const clawd = () => frozen(JSON.parse(text));
export const BODY = '#d77757', EYE = '#211a16', ARM = 0.78, SHUT = 0.6;
export const darker = (color, by) => '#' + color.slice(1).match(/../g).map(part => Math.round(parseInt(part, 16) * by).toString(16).padStart(2, '0')).join('');

export const PLAIN = {
  'as he stands': { view: 'front', shape: 'normal', rows: ['..############..', '..##o######o##..', '################', '..############..', '...#.#....#.#...'] },
  squashed: { view: 'front', shape: 'squash', rows: ['..#############..', '####o#######o####', '..#############..', '...#.#.....#.#...'] },
  stretched: { view: 'front', shape: 'stretch', rows: ['..##########..', '..##o####o##..', '##############', '..##########..', '..##########..', '...#.#..#.#...'] },
  tall: { view: 'front', shape: 'tall', rows: ['..##########..', '..##o####o##..', '##############', '..##########..', '..##########..', '...#.#..#.#...', '...#.#..#.#...'] },
  lying: { view: 'front', shape: 'lie', rows: ['..#############..', '####o#######o####', '..#############..'] },
  'from the side': { view: 'side', shape: 'side', rows: ['.#########..', '.###o###o#..', '+###########', '.#########..', '.#.#...#.#..'] },
  'squashed, from the side': { view: 'side', shape: 'sideSquash', rows: ['.##########..', '+###o####o###', '.##########..', '..#.#..#.#...'] },
  leaning: { view: 'side', shape: 'lean', rows: ['.#######..', '.#######..', '.###o#o#..', '+#########', '.#######..', '.#######..', '.#.#.#.#..', '.#.#.#.#..'] },
  small: { view: 'front', size: [6, 3, 1], rows: ['..######..', '####oo####', '..######..', '..#.##.#..'] },
  'small, from the side': { view: 'side', size: [5, 3, 1], rows: ['.#####..', '+###o###', '.#####..', '.#.#.#..'] },
  'a noodle': { view: 'front', size: [22, 2, 1], rows: ['..######################..', '####o################o####', '...#.#..............#.#...'] },
  'a pillar': { view: 'front', size: [7, 15, 1], rows: ['..#######..', '..#######..', '..##o#o##..', ...Array(4).fill('..#######..'), '###########', ...Array(7).fill('..#######..'), '..#.#.#.#..'] },
  'with his eyes shut': { view: 'front', shape: 'normal', pose: { eyes: 'closed' }, rows: ['..############..', '..##-######-##..', '################', '..############..', '...#.#....#.#...'] },
  'with his eyes shut, from the side': { view: 'side', shape: 'side', pose: { eyes: 'closed' }, rows: ['.#########..', '.###-###-#..', '+###########', '.#########..', '.#.#...#.#..'] },
  'looking left': { view: 'front', shape: 'normal', pose: { eyes: 'left' }, rows: ['..############..', '..#o######o###..', '################', '..############..', '...#.#....#.#...'] },
  'looking up, from the side': { view: 'side', shape: 'side', pose: { eyes: 'up' }, rows: ['.###o###o#..', '.#########..', '+###########', '.#########..', '.#.#...#.#..'] },
  'walking, his arms up': { view: 'front', shape: 'normal', pose: { eyes: 'wide', armL: 'up', armR: 'reach', legs: 'walkB' }, rows: ['#.##o######o##..#', '.###o######o####.', '..############...', '..############...', '..#.#......#.#...'] },
  'walking, from the side': { view: 'side', shape: 'side', pose: { eyes: 'wide', armL: 'up', armR: 'reach', legs: 'walkB' }, rows: ['.###o###o#..#', '.###o###o###.', '+#########...', '.#########...', '#.#.....#.#..'] },
  'breathing, an arm across': { view: 'front', shape: 'normal', pose: { breath: true, armL: 'none', armR: 'crossed' }, rows: ['.##########.', '##o######o##', '########+++#', '############', '.#.#....#.#.'] },
  sitting: { view: 'front', shape: 'normal', pose: { sit: true, armR: 'head', armL: 'hold' }, rows: ['..............#.', '...#############', '...##o######o###', '###############.', '...############.', '....#.#....#.#..', '....#......#.#..'] },
};

const HIS = shapesOf(clawd()), others = [[4, 2, 1], [6, 3, 1], [7, 3, 1], [8, 7, 0], [9, 5, 1], [11, 4, 1], [14, 3, 0], [16, 6, 1], [22, 2, 1], [24, 9, 2], [7, 15, 1]];
export const SIZES = [...Object.entries(HIS).map(([name, size]) => ({ name, view: /^side|^lean/.test(name) ? 'side' : 'front', ...size })),
  ...['front', 'side'].flatMap(view => others.map(([bw, bh, leg]) => ({ name: `${view} ${bw} by ${bh}`, view, bw, bh, leg })))];
export const sizeOf = ({ shape, size }) => (shape ? HIS[shape] : { bw: size[0], bh: size[1], leg: size[2] });

export function seen(design, key = 'original', { evil, name, ...pose } = {}, now = 0) {
  const worn = lookFor(design, key), look = evil ? evilLook(design, worn) : worn, out = new Map();
  const rig = buildCompanion(look.design || design, { ...shapesOf(design)[pose.view === 'side' ? 'side' : 'normal'], view: 'front', face: 1, eyes: 'center', armL: 'side', armR: 'side', legs: 'stand', pace: 1,
    outfit: { head: 'none', body: 'none' }, eyeColors: look.eyes, extra: look.extra, ...pose }, now);
  return squaresOf(rig, look, now, out);
}
// Of a picture that is drawn already: me.rig, in me.look.
export function squaresOf({ layers }, look, now = 0, out = new Map()) {
  for (const { px } of layers) for (const [c, r, tag, ink] of px ?? []) out.set(`${c},${r}`, colorOf(tag, c, r, now, look, ink).toLowerCase());
  return out;
}

export function lettered(squares, { body = BODY, eye = EYE } = {}) {
  const places = [...squares.keys()].map(place => place.split(',').map(Number)), [left, right, top] = [Math.min(...places.map(([c]) => c)), Math.max(...places.map(([c]) => c)), Math.min(...places.map(([, r]) => r))];
  const letters = { [darker(body, SHUT)]: '-', [darker(body, ARM)]: '+', [eye]: 'o', [body]: '#' };
  return Array.from({ length: Math.max(...places.map(([, r]) => r)) - top + 1 }, (_, r) => Array.from({ length: right - left + 1 }, (_, c) => { const color = squares.get(`${left + c},${top + r}`); return color ? letters[color] ?? '?' : '.'; }).join(''));
}

// What most of the four squares next to it have; of two that as many have a painted one, then one in its row, the one away from the other
// eye first.
export function underEye(at, [c, r], away, own) {
  const near = [[c + away, r], [c - away, r], [c, r - 1], [c, r + 1]].map(([x, y]) => at(x, y)).filter(one => one !== undefined), count = one => near.filter(other => other === one).length;
  const most = Math.max(...near.map(count)), best = near.filter(one => count(one) === most);
  return best.find(one => one !== own) ?? best[0];
}

export function differ(a, b) {
  return [...new Set([...a.keys(), ...b.keys()])].filter(place => a.get(place) !== b.get(place)).map(place => `${place}: ${a.get(place) ?? 'nothing'}, not ${b.get(place) ?? 'nothing'}`);
}
