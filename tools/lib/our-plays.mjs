// Animations and skins somebody made for companions of ours, for tests: the parts of their files as the check of files gives them.
//   madeOf(design, way, as, { view, n, name })   an animation begun with one of the editor's beginnings (engine/beginnings.js):
//                                                { colors, follows, on, play }, or null where that body can't have it. n: its id
//   sixOf(file, n)                               one for now and then with six pictures, each another one
//   leaningOf(design, as, { view, n })           one with its upper half two columns further in every second picture, where the
//                                                editor has no beginning that moves
//   momentsOf(design)                            { walk | fly, sleep, attack, idle, dance }: one for each moment it has, those
//                                                that get about from the side
//   paintedOf(design, n, { from, color, every }) a skin with every square painted for which every(column, row, letter) is true,
//                                                in all drawings, started from one of the companion's own
// The same numbers always give the same. One whose body is a block (Clawd) is asked for the drawing there is of it.
import { limbColors } from '../../engine/arms.js';
import { mainOf } from '../../engine/at-rest.js';
import { asDrawing } from '../../engine/block.js';
import { airborne } from '../../engine/catalog.js';
import { cleanAnimation, cleanOwnSkin } from '../../engine/own-file.js';
import { drawingsOf, limbsOf } from '../../engine/own-skin.js';
import { lookFor } from '../../engine/skins.js';
import { standingFigure } from '../../engine/standing.js';
import { begin } from '../../engine/beginnings.js';

export const madeId = n => `my-${String(n).padStart(12, '0')}`;
const dotted = rows => rows.map(row => row.replaceAll(' ', '.'));

export function madeOf(design, way, as, { view = 'front', n = 1, name = `My ${way}` } = {}) {
  const figure = standingFigure(design, view), play = figure && begin(way, figure, { design, view, floats: airborne(design), as });
  if (!play) return null;
  const { body } = asDrawing(design), on = { view, palette: { ...body.palette, ...limbColors(body) }, art: dotted(mainOf(design, view)) };
  const got = cleanAnimation({ for: design.id, colors: figure.colors, follows: figure.follows, on, play: { id: madeId(n), name, ...play } });
  if (!got || got.left) throw new Error(`${design.id}, ${way}: not a clean file`);
  return { colors: got.colors, follows: got.follows, on: got.on, play: got.play };
}

export function leaningOf(design, as, { view = 'front', n = 1 } = {}) {
  const file = madeOf(design, 'still', as, { view, n, name: `My ${as}` });
  if (!file) return null;
  const [{ art, ...rest }] = file.play.pictures, half = art.length >> 1, by = as === 'fly' ? 0 : 2, wide = art.map(row => '.'.repeat(by) + row + '.'.repeat(by));
  const leaning = wide.map((row, r) => (r < half ? '..' + row.slice(0, -2) : row)), { times, ...play } = file.play;
  return { ...file, play: { ...play, ...(times && { times: 2 }), ...(['attack', 'fight'].includes(as) && { hit: 1 }), pictures: [wide, leaning].map(art => ({ ...rest, art, ms: 200 })) } };
}

export function momentsOf(design, { more = [] } = {}) {
  const floats = airborne(design), side = mainOf(design, 'side') ? 'side' : 'front';
  const all = [floats ? madeOf(design, 'breathe', 'fly', { view: side, n: 1 }) ?? leaningOf(design, 'fly', { view: side, n: 1 }) : madeOf(design, 'step', 'walk', { view: side, n: 1 }) ?? leaningOf(design, 'walk', { view: side, n: 1 }),
    madeOf(design, 'breathe', 'sleep', { n: 2 }) ?? leaningOf(design, 'sleep', { n: 2 }), leaningOf(design, 'attack', { n: 3 }), madeOf(design, 'hop', 'idle', { n: 4 }) ?? leaningOf(design, 'idle', { n: 4 }), madeOf(design, 'breathe', 'dance', { n: 6 }) ?? leaningOf(design, 'dance', { n: 6 })];
  const extra = ['hop', 'travel', 'pointer', 'win', 'lose', 'fight'].flatMap((as, i) => more.includes(as) ? [leaningOf(design, as, { n: 7 + i })] : []);
  return Object.fromEntries([...all, ...extra].filter(Boolean).map(file => [file.play.as, file]));
}

export function sixOf({ play, ...file }, n) {
  const letters = Object.keys(file.colors), pictures = Array.from({ length: 6 }, (_, i) => {
    const { art, ...rest } = play.pictures[i % play.pictures.length], drawn = art.flatMap((row, r) => [...row].flatMap((ch, c) => (ch === '.' ? [] : [[c, r]]))), [c, r] = drawn[(n * 6 + i * 7) % drawn.length];
    const other = letters.filter(ch => ch !== art[r][c]), ch = other[(n + i) % other.length];
    return { ...rest, art: art.with(r, art[r].slice(0, c) + ch + art[r].slice(c + 1)) };
  });
  return { ...file, play: { ...play, id: madeId(n), name: `Six ${n}`, times: 1, pictures } };
}

export function paintedOf(design, n, { from, color = '#12ab34', name = `Skin ${n}`, every = (c, r) => (c + r) % 3 === 0 } = {}) {
  const { body } = asDrawing((from && lookFor(design, from).design) || design), drawings = Object.fromEntries([...drawingsOf(body), ...limbsOf(body)].map(([key, on]) => [key, { on, ink: on.map((row, r) => [...row].map((ch, c) => (ch !== '.' && every(c, r, ch) ? 'a' : '.')).join('')) }]));
  const got = cleanOwnSkin({ id: madeId(n), name, ...(from && { from }), palette: { ...body.palette }, colors: {}, inks: { a: color }, drawings });
  if (!got || got.left) throw new Error(`${design.id}, ${name}: not a clean skin`);
  return got.skin;
}
