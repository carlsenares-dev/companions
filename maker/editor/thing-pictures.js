// The colors of a thing somebody draws (a bench, a ball), asked the same way as figure-pictures.js is about a companion's: a sheet in, another one out.
// A thing follows nothing: each of its letters is one solid color. Nothing is remembered here.
//
//   sheet     { colors, pictures: [{ art }] } and whatever else it has, as the row of a thing in a scene. Never changed
//   What each does, and null when there is no letter left (there can be 32): figure-pictures.js
import { MOST } from '../../engine/scene-file.js';
import { PAINT_LETTERS } from '../../engine/made-source.js';
import { once, only, solid, swapped, withPicture } from './figure-pictures.js';
import { areaAt } from './tools.js';

const lettersIn = once(sheet => { const all = new Set(sheet.pictures.flatMap(({ art }) => [...art.join('')])); all.delete('.'); return all; });
const shades = once(({ colors }) => Object.fromEntries(Object.entries(colors).map(([ch, color]) => [ch, solid(color)])));
const colorsIn = sheet => [...new Set(Object.keys(sheet.colors).filter(ch => lettersIn(sheet).has(ch)).map(ch => shades(sheet)[ch]))];
// What nothing in it shows any more isn't a color of it.
const used = sheet => (Object.keys(sheet.colors).every(ch => lettersIn(sheet).has(ch)) ? sheet : { ...sheet, colors: only(sheet.colors, ch => lettersIn(sheet).has(ch)) });
// { ch, next: the sheet that has it }, or null. has: the letters that stay in use.
function letterFor(sheet, color, has) {
  const known = Object.keys(sheet.colors).find(ch => shades(sheet)[ch] === color);
  if (known) return { ch: known, next: sheet };
  const colors = Object.keys(sheet.colors).length < MOST.colors ? sheet.colors : only(sheet.colors, ch => has.has(ch)), ch = [...PAINT_LETTERS].find(one => !Object.hasOwn(sheet.colors, one)) ?? [...PAINT_LETTERS].find(one => !Object.hasOwn(colors, one));
  return Object.keys(colors).length < MOST.colors && ch ? { ch, next: { ...sheet, colors: { ...colors, [ch]: color } } } : null;
}
const hasRoom = (sheet, color = null) => (color === null ? lettersIn(sheet).size < MOST.colors : letterFor(sheet, color, lettersIn(sheet)) !== null);

function painted(sheet, i, squares, color) {
  const { art } = sheet.pictures[i], rows = art.map(row => [...row]), its = squares.filter(([c, r]) => art[r]?.[c] !== undefined && (shades(sheet)[art[r][c]] ?? null) !== color);
  if (!its.length) return null;
  for (const [c, r] of its) rows[r][c] = '.';
  const emptied = rows.map(row => row.join('')), got = color === null ? { ch: '.', next: sheet } : letterFor(sheet, color, lettersIn(withPicture(sheet, i, { art: emptied })));
  if (!got) return null;
  for (const [c, r] of its) rows[r][c] = got.ch;
  return used(withPicture(got.next, i, { ...got.next.pictures[i], art: rows.map((row, r) => { const next = row.join(''); return next === art[r] ? art[r] : next; }) }));
}
const touching = (sheet, i, squares) => squares.flatMap(square => areaAt(sheet.pictures[i].art.map(row => [...row].map(ch => shades(sheet)[ch] ?? '')), square));
function recolored(sheet, from, to) {
  // (Several letters can show one color: they are one for whoever sees them.)
  const its = Object.keys(sheet.colors).filter(one => shades(sheet)[one] === from), into = Object.keys(sheet.colors).find(one => shades(sheet)[one] === to);
  if (!its.length) return sheet;
  return into ? used({ ...sheet, pictures: sheet.pictures.map(one => ({ ...one, art: swapped(one.art, Object.fromEntries(its.map(ch => [ch, into]))) })) }) : { ...sheet, colors: Object.fromEntries(Object.entries(sheet.colors).map(([one, color]) => [one, its.includes(one) ? to : color])) };
}
function lettered(sheet, cells) {
  let next = sheet;
  const to = new Map(), has = new Set(lettersIn(sheet));
  for (const [, , color] of cells) {
    if (to.has(color)) continue;
    const got = letterFor(next, solid(color), has);
    if (!got) return null;
    to.set(color, got.ch); has.add(got.ch); next = got.next;
  }
  return { next, cells: cells.map(([c, r, color]) => [c, r, to.get(color)]) };
}

export const things = { shades, colorsIn, used, hasRoom, painted, touching, recolored, lettered,
  pickedUp: () => null, keeps() {}, headFor: () => undefined, isSet: () => false, repainted: (sheet, one, art) => ({ ...one, art }) };
