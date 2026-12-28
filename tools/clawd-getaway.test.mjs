// Follow the real escape at window height, including the last frame of the sweep.
import test from 'node:test';
import assert from 'node:assert/strict';
import { LoggedCanvas } from './lib/logged-canvas.mjs';
import { makeStage, props, ability, loadAbilities } from './lib/pretend-stage.mjs';
import { designs } from './lib/live.mjs';
import { findWay, getAway } from '../engine/getaway.js';
import { spanOf } from '../engine/companion.js';

globalThis.document = { createElement: () => new LoggedCanvas() };
await loadAbilities(designs);
const half = me => Math.max(...spanOf(me).map(Math.abs)) * me.s;
const span = (me, ledge) => {
  const g = ledge.geom();
  return g && { lo: g.x1 + half(me), hi: g.x2 - half(me), g };
};

for (const name of ['ultracode', 'ultrathink']) test(`${name} stays clear of a god escaping along a window`, async () => {
  for (const [W, H, size] of [[760, 480, 3], [1920, 1080, 5]]) for (const both of [true, false]) for (const height of [0.12, 0.18, 0.4, 0.6]) {
    const s = H === 480 && height === 0.12 ? 2 : size; // leave room for the crown on the highest shelf
    const w = W / s, h = H / s, said = `${W}, ${height}, both ${both}`;
    const stage = makeStage({ seed: said, w, h, s, canvas: new LoggedCanvas(), windows: [{ id: 'shelf', x1: 0, x2: w, rise: h * (1 - height) - 6 }] });
    try {
      const me = stage.add(designs.zeus, 'shelf', 0.5 * w), by = stage.add(designs.clawd, both ? 'shelf' : 'floor', 0.24 * w);
      await stage.play(100);
      const move = ability(name), ways = move.clear(by, me);
      const kit = { home: { x: by.x, y: by.y }, span, crowded: () => false, ledges: [me.anchor.ledge], face() {}, drop() { throw Error('fell'); } };
      assert.deepEqual(ways.map(q => q.side), [1], said);
      // If the far side is full there is no escape back through the beam or crew.
      assert.equal(findWay(me, by, me, ways, { ...kit, crowded: (who, x) => x > me.x }), null, said);
      let end = false, landed = false, blow, observed = 0;
      stage.run(by, async g => {
        await move.ultra(g, [me], () => assert.fail('struck'), (target, ms) => {
          const place = { x: me.x, y: me.y }, way = findWay(me, by, place, ways, kit);
          assert.ok(way, said);
          blow = stage.now() + ms;
          stage.run(me, async run => {
            await getAway(run, by, place, way, blow - stage.now(), kit);
            landed = true;
          });
          return place;
        });
        end = true;
      });
      const done = await stage.play(10000, () => {
        const S = [...props].find(p => p.kind === name), now = stage.now();
        if (S && now >= blow - 115 && now <= blow + 450) {
          const edge = me.x - half(me);
          if (S.miss) {
            const tip = S.heart().x + S.far * Math.cos(S.angle);
            if (Number.isFinite(tip)) {
              assert.ok(tip + H * 0.17 < edge, `${said}, beam at ${tip}, edge ${edge}`);
              observed++;
            }
          } else if (name === 'ultracode') {
            for (const k of S.crew) if (k.seen) {
              assert.ok(k.seen.x + 8 * k.seen.u < edge, `${said}, crew at ${k.seen.x}, edge ${edge}`);
              observed++;
            }
          }
        }
        return end && landed;
      });
      assert.deepEqual(stage.errors.map(String), [], said);
      assert.ok(done && observed > 0 && me.anchor && !me.moving, said);
    } finally { stage.done(); }
  }
});
