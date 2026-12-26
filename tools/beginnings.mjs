// The beginnings of animations (engine/beginnings.js) as pictures: a PNG for each companion and view, a row for each
// beginning, its pictures from the left to the right on their ground, with where a hat sits as a line over the head.
//
//   node tools/beginnings.mjs <folder> [ids]     without ids: eight of all kinds of bodies. "all": every one of ours
//
// It says what is in each row. The folder has to be new, empty or one of this tool's (it is emptied first).
import fs from 'node:fs';
import path from 'node:path';
import { airborne } from '../engine/catalog.js';
import { standingFigure } from '../engine/standing.js';
import { encodePng } from '../maker/skin/png.js';
import { begin, beginnings, headOn, withHeads } from '../engine/beginnings.js';
import { freshFolder } from './lib/out-folder.mjs';

const EIGHT = ['snail', 'spider', 'jellyfish', 'bee', 'goldfish', 'snowman', 'zombie', 'cat'];
const SCALE = 6, GAP = 2, PAPER = [244, 239, 232], SHEET = [250, 248, 243], GROUND = [186, 176, 162], HAT = [214, 64, 159];

const read = id => JSON.parse(fs.readFileSync(new URL(`../companions/${id}/design.json`, import.meta.url)));
const rgb = hex => [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16));

// rows: [{ pictures, colors }] → { width, height, data }, each picture on a sheet of its own.
function drawn(rows) {
  const size = ({ pictures: [{ art }] }) => [art[0].length, art.length], wide = Math.max(...rows.map(row => (size(row)[0] + GAP) * row.pictures.length)) + GAP, high = rows.reduce((sum, row) => sum + size(row)[1] + 2 * GAP + 1, GAP);
  const width = wide * SCALE, height = high * SCALE, data = new Uint8ClampedArray(width * height * 4);
  const fill = (x, y, w, h, [r, g, b]) => { for (let j = y; j < y + h; j++) for (let i = x; i < x + w; i++) data.set([r, g, b, 255], (j * width + i) * 4); };
  const square = (c, r, color) => fill(c * SCALE, r * SCALE, SCALE, SCALE, color);
  fill(0, 0, width, height, PAPER);
  let top = 2 * GAP;
  for (const row of rows) {
    const [w, h] = size(row);
    row.pictures.forEach(({ art, head }, i) => {
      const left = GAP + i * (w + GAP);
      fill(left * SCALE, top * SCALE, w * SCALE, h * SCALE, SHEET);
      fill(left * SCALE, (top + h) * SCALE, w * SCALE, 2, GROUND);
      art.forEach((line, r) => [...line].forEach((ch, c) => { if (ch !== '.') square(left + c, top + r, rgb(row.colors[ch])); }));
      if (head) fill((left + head.cols[0]) * SCALE, (top + head.top) * SCALE - 1, (head.cols[1] - head.cols[0] + 1) * SCALE, 2, HAT);
    });
    top += h + 2 * GAP + 1;
  }
  return { width, height, data };
}

const [folder, ...ids] = process.argv.slice(2);
if (!folder) throw new Error('Name a folder: node tools/beginnings.mjs <folder> [ids]');
const out = freshFolder(folder), all = JSON.parse(fs.readFileSync(new URL('../companions/index.json', import.meta.url)));
for (const id of ids[0] === 'all' ? all : ids.length ? ids : EIGHT) {
  const design = read(id), floats = airborne(design);
  for (const view of ['front', 'side']) {
    const figure = standingFigure(design, view), of = { design, view, floats }, head = figure && headOn(figure, design, view);
    const rows = beginnings(figure, of).flatMap(({ id: way, as }) => (way === 'still' ? as.filter(one => one === 'fly') : as.filter(one => one !== 'sleep')).map(one => ({ name: `${way} (${one})`, colors: figure.colors, ...withHeads(begin(way, figure, { ...of, as: one }), figure, head) })));
    console.log(`${id} ${view}: ${rows.length ? rows.map(row => row.name).join(', ') : 'nothing'}`);
    if (rows.length) fs.writeFileSync(path.join(out, `${id}-${view}.png`), await encodePng(drawn(rows)));
  }
}
