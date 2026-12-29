// A page's edge whose beginning something covers for a while: whoever is further along it stays where they are (web/cut-edges.js).
import test from 'node:test';
import assert from 'node:assert/strict';
import { alongEdge, newWorld, placesHeld } from '../web/cut-edges.js';

const world = (...surfaces) => new Map(surfaces.map(g => [g.id, { y: 300, ...g }]));
const OPEN = world({ id: 'box:top', x1: 100, x2: 700 }), COVERED = world({ id: 'box:top', x1: 250, x2: 700, from: 100 });
let now = OPEN;
const tell = next => { now = next; newWorld(next); };
const ledge = id => ({ id, geom: () => now.get(id) ?? null }), xOf = place => place.ledge.geom().x1 + place.dx;

test('places on an edge stay where they are while something covers its beginning, and after it', () => {
  const box = ledge('box:top'), anchor = { ledge: box, dx: 400 }, dest = { ledge: box, dx: 200 }, prop = { ledge: box, dx: 300 };
  const people = () => [anchor, dest, null, undefined], things = () => new Set([prop, { x: 5 }]);
  placesHeld.push(people, things, people);
  tell(OPEN);
  for (const next of [COVERED, COVERED, world({ id: 'box:top', x1: 180, x2: 700, from: 100 }), OPEN]) {
    tell(next);
    assert.deepEqual([anchor, dest, prop].map(xOf), [500, 300, 400]);
  }
  // The page itself moves: they go along.
  tell(world({ id: 'box:top', x1: 270, x2: 720, from: 120 }));
  assert.deepEqual([anchor, dest, prop].map(xOf), [520, 320, 420]);
  tell(OPEN);
  placesHeld.length = 0;
});

test('a place on an edge that is gone for a while is where it was when that is back, covered or not', () => {
  const place = { ledge: ledge('box:top'), dx: 400 };
  placesHeld.push(() => [place]);
  tell(OPEN);
  for (const next of [world(), COVERED, world(), OPEN, COVERED, world(), COVERED]) {
    tell(next);
    if (next.size) assert.equal(xOf(place), 500);
  }
  placesHeld.length = 0;
  tell(OPEN);
});

test('places on another edge, or without a distance of their own, are left alone', () => {
  const other = { ledge: ledge('other:top'), dx: 40 }, bare = { ledge: ledge('box:top') };
  placesHeld.push(() => [other, bare]);
  tell(world({ id: 'box:top', x1: 100, x2: 700 }, { id: 'other:top', x1: 10, x2: 90 }));
  tell(world({ id: 'box:top', x1: 250, x2: 700, from: 100 }, { id: 'other:top', x1: 10, x2: 90 }));
  assert.deepEqual([other.dx, bare.dx], [40, undefined]);
  placesHeld.length = 0;
});

test('a move along an edge counts from the same point all the way, whatever covers its beginning meanwhile', () => {
  tell(OPEN);
  const box = ledge('box:top'), along = alongEdge(box);
  assert.deepEqual([along.id, along.geom().x1, along.geom().x2, along.pieceAt(300)], ['box:top', 100, 700, box]);
  assert.equal(alongEdge(along), along);
  tell(COVERED);
  assert.deepEqual([along.geom().x1, along.geom().x2], [100, 700]);
  const later = alongEdge(box);
  assert.equal(later.geom().x1, 250);
  tell(OPEN);
  assert.deepEqual([along.geom().x1, later.geom().x1], [100, 250]);
  tell(world());
  assert.equal(along.geom(), null);
  assert.equal(alongEdge(box), box);
});
