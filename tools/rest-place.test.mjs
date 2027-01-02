// Where somebody is while it rests in its own way: what it has put down goes along when its window is moved, and clicks go by what shows, also of one
// that something else draws lying down (`lies`, engine/companion.js). The real engine on a pretend stage: node --test tools/rest-place.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { LoggedCanvas } from './lib/logged-canvas.mjs';
globalThis.document ??= { createElement: () => new LoggedCanvas(300, 150, { counts: true }) };
globalThis.window ??= { devicePixelRatio: 1 };
const { makeStage, loadAbilities, ability, props } = await import('./lib/pretend-stage.mjs');
const { takesClick } = await import('../engine/clickable.js');

const design = id => JSON.parse(readFileSync(new URL(`../companions/${id}/design.json`, import.meta.url)));
// Its newest way to rest has gone on for `until` ms.
async function resting(id, { windows = [], on = 'floor', x = 60, face = 1, until, name }, check) {
  const d = design(id), s = 4;
  await loadAbilities({ [id]: d });
  const stage = makeStage({ s, w: 150, h: 80, seed: 'rest', fps: 30, canvas: new LoggedCanvas(150 * s, 80 * s, { counts: true }), windows });
  try {
    const me = stage.add(d, on, x, { rest: 'stand' });
    await stage.play(300);
    me.face = face;
    stage.run(me, g => ability(name).idle(g));
    await stage.play(until);
    await check({ me, stage, s });
  } finally { stage.done(); }
}
const WINDOW = { id: 'w', x1: 30, x2: 90, rise: 12 };

test('the shell goes along when the window under the hermit crab is moved while it airs its tail', () =>
  resting('hermit-crab', { name: 'outofshell', windows: [WINDOW], on: 'w', until: 4500 }, async ({ me, stage, s }) => {
    const shell = () => [...props].find(p => p.kind === 'home' && p.owner === me), from = () => [shell().x - me.x, shell().y - me.y].map(v => Math.round(v / s));
    const before = from();
    Object.assign(stage.wins[0], { x1: 60, x2: 120, rise: 30 });
    await stage.play(200);
    assert.deepEqual(from(), before, 'squares from the crab to its shell');
  }));

test('the loose shadow stays as long as it was when its window is moved', () =>
  resting('loose-shadow', { name: 'eveningshadow', windows: [WINDOW], on: 'w', until: 3900 }, async ({ me, stage }) => {
    const before = me.shape.bw;
    Object.assign(stage.wins[0], { x1: 75, x2: 135 });
    await stage.play(200);
    assert.ok(Math.abs(me.shape.bw - before) <= 1, `${before} wide, then ${me.shape.bw}`);
  }));

// (Columns and rows from its feet.)
for (const face of [1, -1]) {
  test(`Robin Hood lying down takes clicks from his head to his boots (facing ${face})`, () =>
    resting('robin-hood', { name: 'hatnap', face, until: 6000 }, ({ me, s }) => {
      const at = (c, r) => takesClick(me.hit, me.x + face * c * s, me.y + r * s);
      assert.deepEqual([at(-9.5, -6.5), at(-3.5, -3.5), at(8.5, -2.5)], [true, true, true]);
    }));
  test(`Clippy lying down takes clicks along the wire, and none where its top was (facing ${face})`, () =>
    resting('clippy', { name: 'straightwire', face, until: 6000 }, ({ me, s }) => {
      const at = (c, r) => takesClick(me.hit, me.x + face * c * s, me.y + r * s);
      assert.deepEqual([at(-10.5, -1.5), at(0.5, -1.5), at(10.5, -1.5), at(0.5, -20.5)], [true, true, true, false]);
    }));
}
for (const [id, name] of [['robin-hood', 'hatnap'], ['clippy', 'straightwire']]) test(`afterwards ${id} takes clicks where it stands again`, () =>
  resting(id, { name, until: 25000 }, ({ me, s }) => {
    assert.ok(!me.lies);
    assert.ok(takesClick(me.hit, me.x + 0.5 * s, me.y - 6.5 * s));
  }));
