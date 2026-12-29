// One of our hats as somebody would have drawn it, for a copy of it: { colors: { a: '#…' }, rows }, rows from the lowest one up, as in the file of a hat
// (engine/own-file.js). It's drawn as it's worn, on a head eight columns wide.
import { drawOutfit, hatHeight } from '../engine/outfits.js';

const HEAD = { design: {}, L0: -4, R0: 3, top: 0, eyes: [], eyeSquares: new Set(), bodyPx: [] };

export function rowsOfHat(name) {
  const squares = new Map(), letters = new Map();
  drawOutfit({ head: name, body: 'none' }, {}, { ...HEAD, put(c, r, color) {
    if (!letters.has(color)) letters.set(color, String.fromCharCode(97 + letters.size));
    squares.set(`${c} ${r}`, [c, letters.get(color)]);
  } });
  const half = Math.max(...[...squares.values()].map(([c]) => Math.max(-c, c + 1)));
  return { colors: Object.fromEntries([...letters].map(([color, letter]) => [letter, color])),
    rows: Array.from({ length: hatHeight(name) }, (_, r) => Array.from({ length: 2 * half }, (_, c) => squares.get(`${c - half} ${-1 - r}`)?.[1] ?? '.').join('')) };
}
