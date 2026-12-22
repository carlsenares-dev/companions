// What the engine remembers of the surfaces a screen has had (engine/world.js). The app runs for weeks: windows come and
// go, and a text that is scrolled gives its lines new ids every time, so what's gone can't be kept for ever.
import test from 'node:test';
import assert from 'node:assert/strict';
import { initWorld, discoverLedges, discoverUndersides } from '../engine/world.js';

const ROUNDS = 1000, LINES = 20, MOST = 1000;               // MOST: far fewer than there were, and more than one screen has
const line = (k, i) => ({ id: `editor:g${k}l${i}:t`, ownerId: 'editor', kind: 'text', x1: 300, x2: 340, y: 100 + 20 * i });
const under = k => ({ id: `w${k}:under`, ownerId: `w${k}`, x1: 100, x2: 500, y: 600, room: 400 });
const EDGE = { id: 'editor:top', ownerId: 'editor', kind: 'edge', x1: 100, x2: 900, y: 80 };
const lines = k => Array.from({ length: LINES }, (_, i) => line(k, i));
const rounds = Array.from({ length: ROUNDS }, (_, k) => k);
// A screen with nothing on it yet; what is put there is what the engine finds next.
function screen() {
  const now = { surfaces: [], undersides: [], occluders: [] };
  initWorld({ snapshot: () => now });
  return now;
}

// How many of these it still had: the same ones as before when their surfaces are all back at once.
const stillKept = (before, found) => { const again = new Set(found); return before.filter(l => again.has(l)).length; };

test('the handles of lines that were scrolled away are forgotten, that of the window stays', () => {
  const now = screen(), had = [];
  let top = null;
  for (const k of rounds) {
    now.surfaces = [EDGE, ...lines(k)];
    const found = discoverLedges(), edge = found.find(l => l.id === EDGE.id);
    assert.equal(edge, top ??= edge, 'a surface that is there keeps its handle');
    had.push(...found.filter(l => l.kind === 'text'));
  }
  assert.equal(new Set(had).size, ROUNDS * LINES);
  now.surfaces = [EDGE, ...rounds.flatMap(lines)];
  const kept = stillKept(had, discoverLedges());
  assert.ok(kept <= MOST, `${kept} of ${had.length} kept`);
});

test('the undersides of windows that were closed are forgotten too', () => {
  const now = screen(), had = [];
  for (let k = 0; k < 5 * MOST; k++) { now.undersides = [under(k)]; had.push(...discoverUndersides()); }
  now.undersides = had.map((_, k) => under(k));
  const kept = stillKept(had, discoverUndersides());
  assert.ok(kept <= MOST, `${kept} of ${had.length} kept`);
});

test('a surface that was gone for a moment has its old handle again, and a forgotten one still finds its own', () => {
  const now = screen();
  now.surfaces = [EDGE];
  const edge = discoverLedges()[0];
  now.surfaces = [];
  discoverLedges();
  assert.equal(edge.geom(), null, 'nothing there while it is gone');
  now.surfaces = [EDGE];
  assert.equal(discoverLedges()[0], edge);
  for (const k of rounds) { now.surfaces = lines(k); discoverLedges(); }
  now.surfaces = [{ ...EDGE, y: 90 }];
  discoverLedges();
  assert.equal(edge.geom().y, 90, 'whoever held on to it stands on it again');
});
