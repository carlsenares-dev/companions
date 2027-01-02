// The larger scenes that put things down beside their companion (abilities/inboxzero.js, snailrace.js, littlemeteor.js,
// supper.js): wherever one starts, on a surface that is hardly wide enough and under a ceiling that is hardly high enough, nothing
// of it hangs over the surface's ends or is drawn higher than it asked for. It ends, leaves nothing behind, takes no longer than a larger
// scene may, and a guest is never stood on. A canvas that records where something is painted measures it.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { makeStage, crooked, props, env, hooks, ability, loadAbilities, spotPoint } from './lib/pretend-stage.mjs';

const { dine } = await import('../engine/abilities/supper.js');
const { count } = await import('../engine/abilities/worries.js');
const { clockNow } = await import('../engine/clock.js');
const read = id => JSON.parse(readFileSync(new URL(`../companions/${id}/design.json`, import.meta.url), 'utf8'));
const SCENES = { unread: ['inboxzero', 46], snail: ['snailrace', 24], dino: ['littlemeteor', 48], dracula: ['supper', 26] };   // (so high at most, in its pixels)
const GUESTS = ['clawd', 'duck', 'snail', 'cat', 'capybara', 'ghost'];
const designs = Object.fromEntries([...Object.keys(SCENES), ...GUESTS].map(id => [id, read(id)]));
await loadAbilities(Object.values(designs));

// What a prop paints now: [left, top, right, bottom] on screen, or null.
function painted(prop) {
  const ctx = env.ctx;
  ctx.reset();
  prop.draw?.(clockNow()); prop.drawFront?.(clockNow());
  return ctx.bounds && Number.isFinite(ctx.bounds[0]) ? ctx.bounds : null;
}

for (const [id, [move, high]] of Object.entries(SCENES)) test(`${move}: nothing of it hangs over the ends, wherever it starts`, async () => {
  const sides = new Set();
  for (const at of [12, 20, 28, 36, 44, 52, 58]) {
    const s = at % 3 ? 3 : 4, stage = makeStage({ seed: `${move}${at}`, s, w: 200, h: 200, windows: [{ id: 'w', x1: 60, x2: 130, rise: 60 }] });
    try {
      const me = stage.add(designs[id], 'w', 60 + at);
      if (!ability(move).room(me)) continue;
      const t0 = stage.now(), y = spotPoint(me, me.anchor).y;
      let wide = [Infinity, -Infinity], up = 0, seen = 0;
      stage.run(me, g => ability(move).idle(g));
      assert.ok(await stage.play(40000, () => {
        for (const prop of props) {
          const b = prop.owner === me && !['glow', 'speech'].includes(prop.kind) && !prop.text && painted(prop);
          if (!b) continue;
          seen++;
          wide = [Math.min(wide[0], b[0]), Math.max(wide[1], b[2])]; up = Math.max(up, (y - b[1]) / s);
        }
        return stage.now() - t0 > 1000 && !me.busy;
      }), 'it ends');
      if (stage.errors.length) throw stage.errors[0];
      const took = (stage.now() - t0) / 1000;
      assert.ok(took >= 12 && took <= 22.5, `it takes ${took.toFixed(1)} s`);
      assert.ok(seen > 100, 'it puts something down');
      assert.ok(wide[0] >= 60 * s - s && wide[1] <= 130 * s + s, `from ${at}: ${wide.map(x => (x / s).toFixed(1))} on a surface from 60 to 130`);
      assert.ok(up <= high, `${up.toFixed(1)} high`);
      assert.equal(props.size, 0);
      assert.deepEqual(crooked(me), []);
      if (move === 'inboxzero') assert.equal(count(me), 1, 'the last one it keeps');
      sides.add(me.x > (60 + at) * s ? 1 : me.x < (60 + at) * s ? -1 : 0);
    } finally { stage.done(); }
  }
  assert.ok(sides.size, 'there is room for it in an ordinary window');
});

for (const guest of GUESTS) test(`supper: a table between him and ${guest}, and nobody in it`, async () => {
  for (const [at, friend] of [[90, 130], [150, 110]]) {
    const stage = makeStage({ seed: guest + at, s: 4, w: 240 });
    try {
      const me = stage.add(designs.dracula, 'floor', at), F = stage.add(designs[guest], 'floor', friend), x = F.x, t0 = stage.now();
      assert.ok(hooks.playWith(me, [F], dine));
      let gap = Infinity, seen = 0;
      assert.ok(await stage.play(60000, () => {
        const table = [...props].find(p => p.kind === 'table' && p.there), b = table && painted(table);
        if (b) { seen++; gap = Math.min(gap, F.x > me.x ? F.x - F.shapes.normal.bw / 2 * F.s - b[2] : b[0] - F.x - F.shapes.normal.bw / 2 * F.s); }
        return stage.now() - t0 > 1000 && !me.busy && !F.busy;
      }), 'it ends');
      if (stage.errors.length) throw stage.errors[0];
      assert.ok(seen > 100, 'there is a table');
      assert.ok(gap >= 0, `${guest} stands ${-gap} px in the table`);
      assert.ok(Math.abs(F.x - x) < 1, 'who is asked to supper stays where it is');
      assert.equal(props.size, 0);
      for (const o of [me, F]) assert.deepEqual(crooked(o), []);
    } finally { stage.done(); }
  }
});
