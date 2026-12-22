// What the engine remembers of the surfaces a screen has had (engine/world.js). The app runs for weeks: windows come and
// go, and a text that is scrolled gives its lines new ids every time, so what's gone can't be kept for ever. But who sits
// where is compared by a surface's handle, so there is never a second one for it while anybody holds the first.
import test from 'node:test';
import assert from 'node:assert/strict';
import { setFlagsFromString } from 'node:v8';
import { runInNewContext } from 'node:vm';
import { initWorld, discoverLedges, discoverUndersides } from '../engine/world.js';

setFlagsFromString('--expose-gc');
const collect = runInNewContext('gc');
// What nobody holds is gone after this. (A weak reference that was looked at holds on until the turn is over.)
async function forget() { for (let i = 0; i < 3; i++) { await new Promise(done => setImmediate(done)); collect(); } }

const ROUNDS = 1000, LINES = 20;
const line = (k, i) => ({ id: `editor:g${k}l${i}:t`, ownerId: 'editor', kind: 'text', x1: 300, x2: 340, y: 100 + 20 * i });
const under = k => ({ id: `w${k}:under`, ownerId: `w${k}`, x1: 100, x2: 500, y: 600, room: 400 });
const EDGE = { id: 'editor:top', ownerId: 'editor', kind: 'edge', x1: 100, x2: 900, y: 80 };
const lines = k => Array.from({ length: LINES }, (_, i) => line(k, i));
// A screen with nothing on it yet; what is put there is what the engine finds next.
function screen() {
  const now = { surfaces: [], undersides: [], occluders: [] };
  initWorld({ snapshot: () => now });
  return now;
}
const alive = refs => refs.filter(ref => ref.deref()).length;

test('nothing keeps the handles of lines that were scrolled away', async () => {
  const now = screen(), had = [];
  for (let k = 0; k < ROUNDS; k++) {
    now.surfaces = [EDGE, ...lines(k)];
    had.push(...discoverLedges().filter(l => l.kind === 'text').map(l => new WeakRef(l)));
  }
  await forget();
  assert.equal(had.length, ROUNDS * LINES);
  assert.ok(alive(had) <= LINES, `${alive(had)} of ${had.length} kept`);
});

test('nor those of the undersides of windows that were closed', async () => {
  const now = screen(), had = [];
  for (let k = 0; k < 5 * ROUNDS; k++) { now.undersides = [under(k)]; had.push(new WeakRef(discoverUndersides()[0])); }
  await forget();
  assert.ok(alive(had) <= 1, `${alive(had)} of ${had.length} kept`);
});

test('and what is left of them is swept out: no list of old ids grows for ever', async () => {
  const now = screen(), Weak = globalThis.WeakRef, had = [];
  globalThis.WeakRef = class extends Weak { constructor(l) { super(l); had.push(new Weak(this)); } };
  try {
    for (let k = 0; k < ROUNDS; k++) {
      now.surfaces = lines(k);
      discoverLedges();
      if (k % 100 === 0) await forget();
    }
  } finally { globalThis.WeakRef = Weak; }
  await forget();
  assert.equal(had.length, ROUNDS * LINES);
  assert.ok(alive(had) < had.length / 2, `${alive(had)} of ${had.length} kept`);
});

test('a surface that comes back has the handle somebody still holds, however much came and went in between', async () => {
  const now = screen();
  now.surfaces = [EDGE]; now.undersides = [under(0)];
  const edge = discoverLedges()[0], below = discoverUndersides()[0];
  now.undersides = [];
  for (let k = 0; k < ROUNDS; k++) { now.surfaces = lines(k); now.undersides = [under(k + 1)]; discoverLedges(); discoverUndersides(); }
  await forget();
  for (let k = 0; k < ROUNDS; k++) { now.surfaces = lines(ROUNDS + k); discoverLedges(); }      // (the sweeping of what is left)
  assert.equal(edge.geom(), null, 'nothing there while it is gone');
  now.surfaces = [{ ...EDGE, y: 90 }]; now.undersides = [under(0)];
  assert.equal(discoverLedges()[0], edge);
  assert.equal(edge.geom().y, 90);
  assert.equal(discoverUndersides()[0], below);
});
