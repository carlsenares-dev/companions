// A companion's main colors, guessed from its drawing (engine/maincolors.js): node --test tools/maincolors.test.mjs

import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { mainColors } from '../engine/maincolors.js';

const body = more => ({ body: { kind: 'art', main: 'A', art: ['AAAA', 'AEEA', 'ABBA'],
  palette: { A: '#2F7D3A', B: '#F2E6C8', C: '#5A3418', D: '#FFC21E', E: '#101010' }, eyes: { closed: { E: 'A' } }, ...more } });

test('legs drawn once each count like legs drawn once for all', () => {
  const rows = ['CCCC', 'CCCC', 'DCCC'];
  const once = mainColors(body({ legs: { cols: [0, 4], art: rows } })), each = mainColors(body({ legs: { cols: [0, 4], art: [rows, rows] } }));
  assert.deepEqual(once, { main: 'A', second: 'C', bright: 'D' });
  assert.deepEqual(each, once);
});

test('never its eyes, and clothes before skin', () => {
  assert.equal(mainColors(body()).second, 'B');
  assert.equal(mainColors(body({ art: ['AAAA', 'BBBB', 'BBBC'], paint: ['A', 'C'] })).second, 'C');
});

test('a color counts as one, however many letters have it', () => {
  // Trousers and sleeves in one blue, with a letter each: together more than the boots.
  const legs = { cols: [0, 4], art: ['CCCC', 'BBBB', 'BBBB'] }, two = { A: '#2F7D3A', B: '#5A3418', C: '#23395B', F: '#23395B' };
  assert.equal(mainColors(body({ art: ['AAAA', 'AAAA', 'FFFF'], palette: two, eyes: {}, legs })).second, 'F');
  assert.equal(mainColors(body({ art: ['AAAA', 'AAAA', 'AAAA'], palette: two, eyes: {}, legs })).second, 'B');
});

test('all in one color: only the main one', () => {
  assert.deepEqual(mainColors(body({ art: ['AAAA'], palette: { A: '#202020' }, eyes: {} })), { main: 'A', second: undefined, bright: undefined });
});

test('every companion has a main color, and letters its palette knows', () => {
  for (const id of fs.readdirSync('companions')) {
    const file = `companions/${id}/design.json`;
    if (!fs.existsSync(file)) continue;
    const design = JSON.parse(fs.readFileSync(file, 'utf8')), found = mainColors(design);
    assert.ok(found.main, id);
    if (design.body.kind !== 'art') continue;
    for (const k of Object.values(found)) assert.ok(!k || design.body.palette[k] || ((k === 'arms' || k === 'legs') && design.body[k].color), `${id}: ${k}`);
  }
});
