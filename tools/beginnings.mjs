// The beginnings of animations (engine/beginnings.js) as pictures: a PNG for each companion and view, a row for each
// beginning, its pictures from the left to the right on their ground, with where a hat sits as a line over the head.
//
//   node tools/beginnings.mjs <folder> [ids]     without ids: eight of all kinds of bodies. "all": every one of ours
//   node tools/beginnings.mjs <folder> --more [movements]    one sheet per movement, both views where offered, times in ms
//
// It says what is in each row. With --more only the requested sheets are replaced. Otherwise the folder
// has to be new, empty or one of this tool's (it is emptied first).
import fs from 'node:fs';
import path from 'node:path';
import { airborne } from '../engine/catalog.js';
import { drawText, textWidth } from '../engine/pixelfont.js';
import { standingFigure } from '../engine/standing.js';
import { encodePng } from '../maker/skin/png.js';
import { begin, beginnings, headOn, withHeads } from '../engine/beginnings.js';
import { freshFolder } from './lib/out-folder.mjs';
import { extras, movementBodies } from './lib/movement-bodies.mjs';

const EIGHT = ['snail', 'spider', 'jellyfish', 'bee', 'goldfish', 'snowman', 'zombie', 'cat'];
const movements = process.argv[3] === '--more';
const SCALE = movements ? 8 : 6, GAP = 2, PAPER = [244, 239, 232], SHEET = movements ? [222, 217, 207] : [250, 248, 243], GROUND = [186, 176, 162], HAT = [214, 64, 159];

const read = id => JSON.parse(fs.readFileSync(new URL(`../companions/${id}/design.json`, import.meta.url)));
const rgb = hex => [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16));

// rows: [{ pictures, colors }] → { width, height, data }, each picture on a sheet of its own.
function drawn(rows) {
  const size = ({ pictures: [{ art }] }) => [art[0].length, art.length], wide = Math.max(...rows.map(row => (size(row)[0] + GAP) * row.pictures.length)) + GAP, high = rows.reduce((sum, row) => sum + size(row)[1] + 2 * GAP + 1, GAP);
  const margin = movements ? 20 : 0, width = (wide + margin) * SCALE, height = high * SCALE, data = new Uint8ClampedArray(width * height * 4);
  const fill = (x, y, w, h, [r, g, b]) => { for (let j = y; j < y + h; j++) for (let i = x; i < x + w; i++) data.set([r, g, b, 255], (j * width + i) * 4); };
  const square = (c, r, color) => fill(c * SCALE, r * SCALE, SCALE, SCALE, color);
  const label = (name, x, y) => drawText({ fillRect(...args) { fill(...args, this.fillStyle); } }, name, x, y, 2, [67, 60, 53]);
  fill(0, 0, width, height, PAPER);
  let top = 2 * GAP;
  for (const row of rows) {
    const [w, h] = size(row);
    if (movements) label(row.name, GAP * SCALE, (top + h / 2) * SCALE - 5);
    row.pictures.forEach(({ art, head, ms }, i) => {
      const left = margin + GAP + i * (w + GAP);
      if (movements && ms) label(String(ms), (left + w / 2) * SCALE - textWidth(String(ms), 2) / 2, (top + h) * SCALE + 8);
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
const all = JSON.parse(fs.readFileSync(new URL('../companions/index.json', import.meta.url)));
if (movements) {
  const wanted = ids.length > 1 ? ids.slice(1) : extras;
  for (const id of wanted) if (!extras.includes(id)) throw new Error('Unknown movement: ' + id);
  fs.mkdirSync(folder, { recursive: true });
  const rows = new Map(wanted.map(id => [id, []]));
  for (const { label, design, colors, floats } of movementBodies()) {
    const seen = new Set();
    for (const view of ['front', 'side']) {
      const figure = standingFigure(design, view, { colors }), of = { design, view, floats };
      for (const { id, as } of beginnings(figure, of)) if (rows.has(id)) {
        seen.add(id);
        const play = begin(id, figure, { ...of, as: as[0] });
        rows.get(id).push({ name: label + ' ' + view, colors: figure.colors, ...play });
        if (id === 'sit' && as.includes('sleep')) {
          rows.get(id).push({ name: label + ' ' + view + ' sleep', colors: figure.colors, ...begin(id, figure, { ...of, as: 'sleep' }) });
        }
        console.log(id, label, view, as.join(','), play.pictures.length);
      }
    }
    for (const [id, list] of rows) if (!seen.has(id)) list.push({ name: label + ' -', pictures: [{ art: ['....'] }] });
  }
  for (const [id, list] of rows) fs.writeFileSync(path.join(folder, id + '.png'), await encodePng(drawn(list)));
} else {
  const out = freshFolder(folder);
  for (const id of ids[0] === 'all' ? all : ids.length ? ids : EIGHT) {
    const design = read(id), floats = airborne(design);
    for (const view of ['front', 'side']) {
      const figure = standingFigure(design, view), of = { design, view, floats }, head = figure && headOn(figure, design, view);
      const rows = beginnings(figure, of).filter(one => !one.more).flatMap(({ id: way, as }) => (way === 'still' ? as.filter(one => one === 'fly') : as.filter(one => one !== 'sleep')).map(one => ({ name: `${way} (${one})`, colors: figure.colors, ...withHeads(begin(way, figure, { ...of, as: one }), figure, head) })));
      console.log(`${id} ${view}: ${rows.length ? rows.map(row => row.name).join(', ') : 'nothing'}`);
      if (rows.length) fs.writeFileSync(path.join(out, `${id}-${view}.png`), await encodePng(drawn(rows)));
    }
  }
}
