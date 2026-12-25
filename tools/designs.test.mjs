import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const companions = new URL('../companions/', import.meta.url);
// Lists of names, palette letters or colors. Every other list of strings is a drawing.
const WORDS = new Set(['moves', 'outfits', 'cycle', 'paint', 'keep', 'dress', 'overHat', 'letters', 'colors', 'trail', 'gold']);

function* drawings(value, path) {
  if (Array.isArray(value) && value.length && value.every(row => typeof row === 'string')) yield [path, value];
  else if (value && typeof value === 'object') for (const [key, v] of Object.entries(value)) if (!WORDS.has(key)) yield* drawings(v, `${path}/${key}`);
}

test('every row of a drawing is equally long', () => {
  const found = [], uneven = [];
  for (const id of JSON.parse(fs.readFileSync(new URL('index.json', companions), 'utf8'))) {
    const design = JSON.parse(fs.readFileSync(new URL(`${id}/design.json`, companions), 'utf8'));
    for (const [path, rows] of drawings(design, id)) {
      found.push(path);
      if (rows.some(row => row.length !== rows[0].length)) uneven.push(`${path}: ${JSON.stringify(rows)}`);
    }
  }
  assert.ok(found.length > 1000, `only ${found.length} drawings found`);
  assert.deepEqual(uneven, []);
});
