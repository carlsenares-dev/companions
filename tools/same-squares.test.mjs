// Where the squares of one picture are in another (maker/editor/same-squares.js), on every companion: in a hop each square's way is
// known, since all of it goes up, or a row goes and all above comes down.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { airborne } from '../engine/catalog.js';
import { standingFigure } from '../engine/standing.js';
import { begin } from '../engine/beginnings.js';
import { placesIn } from '../maker/editor/same-squares.js';

const all = new URL('../companions/', import.meta.url), ids = readdirSync(all, { withFileTypes: true }).filter(one => one.isDirectory()).map(({ name }) => name);
const hops = ids.flatMap(id => {
  const design = JSON.parse(readFileSync(new URL(`${id}/design.json`, all), 'utf8')), figure = standingFigure(design, 'front'), made = figure && begin('hop', figure, { design, view: 'front', floats: airborne(design) });
  return made ? [{ id, arts: made.pictures.map(({ art }) => art) }] : [];
});
const shifted = (art, by) => art.map((_, r) => art[r - by] ?? '.'.repeat(art[0].length));
// How many colored squares there are, and how many of them went where `to` says, or nowhere, or somewhere else.
function count(places, art, to) {
  const w = art[0].length, n = { all: 0, right: 0, lost: 0 };
  art.forEach((row, r) => [...row].forEach((ch, c) => { if (ch === '.' || to(r) === null) return; n.all++; const got = places[r * w + c]; if (got === to(r) * w + c) n.right++; else if (got < 0) n.lost++; }));
  return n;
}

test('there are companions that hop', () => assert.ok(hops.length > 40, `${hops.length} of them`));

test('what is up in the air as a whole is found square by square, on every companion', () => {
  let seen = 0;
  for (const { id, arts: [stands, ...others] } of hops) for (const other of others) for (const by of [1, 2]) {
    if (other.join() !== shifted(stands, -by).join()) continue;
    const { all, right } = count(placesIn(stands, other), stands, r => r - by);
    assert.equal(right, all, `${id}, ${by} up`);
    seen++;
  }
  assert.ok(seen > hops.length, `${seen} pictures`);
});

test('when it presses down a row goes, and nearly everything over and under it is found', () => {
  const sum = { all: 0, right: 0, lost: 0 };
  let seen = 0;
  for (const { arts } of hops) {
    const [stands, down] = arts, h = stands.length;
    if (arts.length < 6) continue;
    // (Which row went: from there up everything is one row lower.)
    const gone = Array.from({ length: h }, (_, n) => h - 1 - n).find(row => down.every((line, r) => line === (r > row ? stands[r] : stands[r - 1] ?? '.'.repeat(line.length))));
    if (gone === undefined) continue;
    const n = count(placesIn(stands, down), stands, r => (r === gone ? null : r < gone ? r + 1 : r));
    for (const name of Object.keys(sum)) sum[name] += n[name];
    seen++;
  }
  assert.ok(seen > 30, `${seen} companions`);
  // (Over all squares together, so a few large companions with even bodies move it: 96.96 % with the cast of today.)
  assert.ok(sum.right / sum.all > 0.965, `${sum.right} of ${sum.all}, ${sum.lost} found nowhere`);
});

test('no two squares go to the same place, and only to one with the same letter', () => {
  for (const { arts: [stands, down] } of hops.slice(0, 20)) {
    const places = placesIn(stands, down), went = [...places].filter(at => at >= 0), [a, b] = [stands.join(''), down.join('')];
    assert.equal(new Set(went).size, went.length);
    places.forEach((to, from) => { if (to >= 0) assert.equal(a[from], b[to]); });
  }
});

test('something beside it goes where the companion goes, and what is nowhere has no place', () => {
  const stands = ['........', '........', '..AAAA..', '..AKKA..', '..AAAA..', '..B..B..'], up = shifted(stands, -1), places = placesIn(stands, up), at = (c, r) => r * 8 + c;
  assert.equal(places[at(3, 1)], at(3, 0), 'over its head');
  assert.equal(places[at(3, 3)], at(3, 2), 'an eye');
  assert.equal(placesIn(stands, stands.map(row => row.replaceAll('K', 'A')))[at(3, 3)], -1);
});
