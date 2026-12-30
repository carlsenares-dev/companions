// Figures for looking at beginnings. The two painted ones reach different limits of the grid.
import { readFileSync } from 'node:fs';
import { asDrawing } from '../../engine/block.js';
import { airborne } from '../../engine/catalog.js';
import { cleanSource } from '../../engine/made-source.js';
import { build } from '../../maker/plans/free.js';
import { testDesign } from '../skin/test-design.mjs';
import { drawing, marked } from './drawn-sources.mjs';

const read = file => JSON.parse(readFileSync(new URL('../../' + file, import.meta.url)));
export const original = id => asDrawing(read('companions/' + id + '/design.json'));
export const extras = ['crouch', 'sit', 'nod', 'shake', 'look', 'stretch', 'shiver', 'cheer', 'clap', 'point', 'kick', 'punch', 'duck', 'land'];
export function movementBodies() {
  const tall = drawing(['.BBBBBB.', '.BWBBWB.', '.BKBBKB.', '.BBBBBB.', '..BBBB..', 'DDLLLLDD', 'DDLLLLDD', 'DDLLLLDD', 'WWLLLLWW', '..LLLL..', '..LLLL..', '..D..D..', '..D..D..', '..K..K..'],
    { kind: 'legs', arms: marked([0, 5, 1, 8], [6, 5, 7, 8]), legs: marked([2, 11, 2, 13], [5, 11, 5, 13]), eyes: marked([2, 1, 2, 2], [5, 1, 5, 2]) });
  const largest = drawing(Array.from({ length: 48 }, (_, r) => Array.from({ length: 48 }, (_, c) => {
    const x = Math.min(c, 47 - c), y = Math.min(r, 47 - r);
    if (x + y < 7) return '.';
    if (x >= 12 && x <= 15 && r >= 18 && r <= 24) return r < 20 && x < 14 ? 'W' : 'K';
    if (x >= 7 && x <= 12 && r >= 27 && r <= 29) return 'P';
    if (x >= 21 && r === 28) return 'K';
    return r >= 43 || x < 2 || x + y < 9 ? 'D' : 'B';
  }).join('')), { eyes: marked([12, 18, 15, 24], [32, 18, 35, 24]) });
  const body = (label, design, source) => ({ label, design, source, colors: source?.colors, floats: source ? source.kind === 'floats' : airborne(design) });
  const made = (label, source) => body(label, build(source, { name: label }).design, source);
  return [
    ...['clawd', 'ghost', 'bit', 'dog', 'tux', 'pigeon'].map(id => body(id, original(id))),
    body('player', testDesign('courier')), ...['robot', 'spider'].map(id => body(id, original(id))),
    made('tall', tall), made('template', cleanSource(read('maker/shapes.json').round)), made('largest', largest),
  ];
}
