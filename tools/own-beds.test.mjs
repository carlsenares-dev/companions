// Three who make their own bed: Anansi in his web, the Kitsune under its tails, the Wolpertinger in the grass. And the
// Kitsune's wedding procession. What one would not see at a glance: that the web is only spun where there is room for it,
// that every skin has the looks these moves put on, and that nothing of them is left afterwards.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { makeStage, loadAbilities, ability, props } from './lib/pretend-stage.mjs';
import { lookFor } from '../engine/skins.js';
import { sleep } from '../engine/acts.js';

const load = id => JSON.parse(fs.readFileSync(new URL(`../companions/${id}/design.json`, import.meta.url)));
const designs = Object.fromEntries(['anansi', 'kitsune', 'wolpertinger'].map(id => [id, load(id)]));
await loadAbilities(designs);

// One of them asleep for a minute at `x` (in its pixels) on a window `rise` high, in a skin; `see` at every frame of it.
let start = 1e9;
async function nap(id, { x = 100, x1 = 40, x2 = 160, rise = 20, skin, face = 1 } = {}, see = () => {}) {
  const stage = makeStage({ seed: id, start: (start += 1e7), fps: 15, windows: [{ id: 'w', x1, x2, rise }] });
  try {
    const me = stage.add(designs[id], 'w', x, skin ? { skin } : {});
    me.face = face;
    const mine = () => [...props].filter(p => p.owner === me), until = stage.now() + 60000;
    stage.run(me, g => sleep(g, () => stage.now() > until, { minMs: 0 }));
    await stage.play(90000, () => { see(me, mine(), stage); return !me.busy; });
    if (stage.errors.length) throw stage.errors[0];
    await stage.play(2500);
    assert.deepEqual([me.pose.variant ?? null, me.veil ?? null, me.rot, me.jump, me.alpha, mine().map(p => p.kind)], [null, null, 0, 0, 1, []], `${id} is itself again`);
  } finally { stage.done(); }
}

test('Anansi spins his web only where all of it has room, and sleeps as a ball anywhere else', async () => {
  const asleep = async where => { let web = false, ball = 0; await nap('anansi', where, (me, mine) => { if (!me.sleeping) return; web ||= mine.some(p => p.kind === 'orbweb'); ball += ['ball', 'peek'].includes(me.pose.variant) ? 1 : 0; }); assert.ok(ball > 500, `asleep as a ball in ${ball} frames`); return web; };
  assert.equal(await asleep({}), true, 'in the middle of a window');
  assert.equal(await asleep({ x: 50 }), false, 'at its end');
  assert.equal(await asleep({ x1: 84, x2: 116 }), false, 'on a narrow one');
  assert.equal(await asleep({ rise: 138 }), false, 'close to the top of the screen');
});

test('each skin has the looks they sleep in, and its own ears, wings and tails', async () => {
  for (const [id, view, name] of [['anansi', 'front', 'ball'], ['anansi', 'front', 'peek'], ['kitsune', 'side', 'tucked'], ['kitsune', 'side', 'bride'], ['wolpertinger', 'front', 'nest']]) {
    for (const skin of ['original', ...Object.keys(designs[id].skins ?? {})]) {
      const body = lookFor(designs[id], skin).design?.body ?? designs[id].body;
      assert.ok((view === 'side' ? body.side : body).variants?.[name]?.art || (view === 'front' && body.variants?.[name]), `${id} in ${skin} has the look "${name}"`);
    }
  }
  for (const id of ['kitsune', 'wolpertinger']) for (const skin of Object.keys(designs[id].skins)) for (const face of [1, -1]) {
    let drawn = 0;
    await nap(id, { skin, face }, me => { if (me.sleeping) drawn += me.veil ? 1 : 0; });
    assert.ok(drawn > 500, `${id} in ${skin}`);
  }
});

test('asleep they ask for calm frames most of the time', async () => {
  for (const id of Object.keys(designs)) {
    let frames = 0, quick = 0;
    await nap(id, {}, (me, mine, stage) => {
      if (!me.sleeping) return;
      frames++;
      if (mine.some(p => { const asks = typeof p.redraw === 'function' ? p.redraw(stage.now()) : p.redraw; return !['still', 'calm'].includes(asks); })) quick++;
      assert.ok(!me.veil || me.veil.paced, `${id} says when it moves`);
    });
    assert.ok(quick < frames * 0.45, `${id}: ${quick} of ${frames} frames`);
  }
});

test('the procession gets there, no higher over the two places than the flames did', async () => {
  for (const [from, to, at] of [['floor', 'w', 30], ['w', 'floor', 20]]) for (const skin of ['original', 'spirit']) {
    const stage = makeStage({ seed: 'wedding', start: (start += 1e7), fps: 30, windows: [{ id: 'w', x1: 75, x2: 160, rise: 32 }] });
    try {
      const me = stage.add(designs.kitsune, from, from === 'w' ? 110 : 25, { skin }), { s } = me, spot = { ledge: stage.ledge(to), dx: at * s, rest: 'stand' }, high = Math.min(me.y, spot.ledge.geom().y);
      let top = Infinity, seen = 0, frames = 0;
      Object.assign(me, { moving: true, anchor: null });
      stage.run(me, async g => { try { await ability('foxfirewarp').travel(spot, g, null); me.anchor = spot; } finally { me.moving = false; } });
      await stage.play(9000, () => { top = Math.min(top, me.y); frames++; if (me.alpha > 0.15) seen++; return !me.busy; });
      if (stage.errors.length) throw stage.errors[0];
      assert.equal(me.alpha, 1);
      assert.ok(Math.abs(me.y - spot.ledge.geom().y) < 1 && Math.abs(me.x - spot.ledge.geom().x1 - spot.dx) < 1, 'it is there');
      assert.equal(seen, frames, 'one sees it all the way');
      assert.ok(high - top <= 36 * s, `${(high - top) / s} over them`);
      assert.deepEqual([...props].filter(p => p.owner === me), []);
    } finally { stage.done(); }
  }
});
