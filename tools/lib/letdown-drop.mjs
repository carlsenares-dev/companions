// Lets somebody come down on the shared course (engine/abilities/letdown.js), all the way or cut short, and checks that
// everything is put back. The course's own tests are in letdown.test.mjs, everybody's in ways-down-1 to 4.
import test from 'node:test';
import assert from 'node:assert/strict';
import { makeStage, props, ability, loadAbilities, crooked, spotPoint } from './pretend-stage.mjs';
import { designs, ways } from './ways-down.mjs';

const { letDown } = await import('../../engine/abilities/letdown.js');
const { skinsFor } = await import('../../engine/skins.js');
const { wearForNow } = await import('../../engine/settings.js');
const ids = Object.keys(ways), anybody = ids.includes('zombie') ? 'zombie' : ids[0];
await loadAbilities(designs);

export async function drop({ id = anybody, s = 3, height = 88, mode = 'fall', own, cut, tempo = 1, duel = false,
  pace = 0, move, scale, fps = 30, skin, gone, text } = {}) {
  const stage = makeStage({ s, fps, h: height + 80, windows: [{ id: 'high', x1: 20, x2: 80, rise: height }] });
  try {
    const me = stage.add(designs[id], 'high', 72, { skin });
    if (skin) {
      wearForNow(me, { head: 'tophat', body: 'suit' });
    }
    const from = mode === 'trip' ? stage.ledge('high') : mode === 'fall' ? undefined : null;
    const goal = { x1: 0, x2: 200 * s, y: me.y + height * s, s: scale };
    const spot = { ledge: { kind: text ? 'text' : 'edge', geom: () => goal }, dx: (from ? 128 : 72) * s, rest: 'stand' };
    const start = stage.now(), frames = [], pose = { ...me.pose, stride: 0 }, tint = me.tint;
    const way = ability(ways[id]);
    assert.equal(way.down, true);
    let stopped = false, w = 0, h = 0;
    stage.run(me, g => {
      Object.assign(g, { tempo, duel });
      if (skin) me.face = -1;
      Object.assign(me, { moving: true, anchor: null, fall: { pace: pace * s } });
      return own ? letDown(spot, g, from, own) : way.travel(spot, g, from);
    });
    const done = await stage.play(16000, () => {
      const ms = stage.now() - start;
      if (ms > gone) stage.wins.length = 0;
      frames.push({ x: me.x, y: me.y, ms });
      if (me.busy && !stopped && ms >= cut) { me.gen++; stopped = true; }
      move?.(goal, ms, me);
      return !me.busy;
    }, ([l, t, r, b]) => {
      w = Math.max(w, (r - l) / s); h = Math.max(h, (b - t) / s);
    });
    if (stage.errors.length) throw stage.errors[0];
    assert.ok(done, id + ' timed out');
    assert.equal(stopped, cut !== undefined, 'cut in time');
    if (!stopped) {
      assert.deepEqual({ x: me.x, y: me.y }, spotPoint(me, spot));
      assert.equal(me.s, scale ?? s);
    }
    assert.equal(props.size, 0);
    assert.deepEqual(crooked(me), []);
    assert.equal(me.rotAround, 'feet');
    assert.deepEqual(me.pose, pose);
    assert.equal(me.tint, tint);
    return { frames, ms: stage.now() - start, w, h };
  } finally { stage.done(); }
}

// One part of everybody, so the parts can run beside each other.
export function everybody(part, of) {
  for (const id of ids.filter((_, i) => i % of === part - 1)) test(id + ' lands, and puts everything back even when stopped', async t => {
    let w = 0, h = 0;
    for (const mode of ['fall', 'trip']) {
      for (const s of [2, 3, 6]) {
        const run = await drop({ id, s, mode });
        w = Math.max(w, run.w); h = Math.max(h, run.h);
        if (s === 3) for (let k = 0; k < 10; k++) await drop({ id, mode, cut: run.ms * (k + 0.25) / 10 });
      }
      const duel = await drop({ id, mode, duel: true, height: 170 });
      assert.ok(duel.ms <= 1260, duel.ms);
    }
    for (const height of [10, 20, 30]) await drop({ id, height });
    // Out of sight for moments on the way: what it carries has nothing to be drawn at then.
    for (const mode of ['fall', 'trip']) await drop({ id, mode, move(goal, ms, me) { me.alpha = me.busy && ms % 300 < 150 ? 0 : 1; } });
    for (const skin of skinsFor(designs[id])) await drop({ id, skin, fps: 15, height: 45 });
    t.diagnostic('Widest ' + Math.ceil(w) + ', highest ' + Math.ceil(h));
  });
}
