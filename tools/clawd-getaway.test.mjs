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

test('near a side of the screen ultracode hovers with its arms on the screen too', async () => {
  for (const [W, H, s] of [[760, 480, 3], [1920, 1080, 5]]) for (const [from, to] of [[0.06, 0.16], [0.94, 0.84]]) {
    const w = W / s, h = H / s, said = `${W}, from ${from} to ${to}`;
    const stage = makeStage({ seed: said, w, h, s, canvas: new LoggedCanvas(), windows: [{ id: 'shelf', x1: 0, x2: w, rise: h * 0.6 - 6 }] });
    try {
      const me = stage.add(designs.zeus, 'shelf', to * w), by = stage.add(designs.clawd, 'shelf', from * w);
      await stage.play(100);
      let asked = 0, end = false, out = 0;
      stage.run(by, async g => { await ability('ultracode').ultra(g, [me], () => {}, () => { asked++; return null; }); end = true; });
      const done = await stage.play(12000, () => { out = Math.max(out, -by.bbox.l, by.bbox.r - W); return end; });
      assert.deepEqual(stage.errors.map(String), [], said);
      assert.ok(done && asked === 1, said);
      assert.ok(out <= 1, `${said}: ${Math.round(out)} pixels of it outside the screen`);
    } finally { stage.done(); }
  }
});

for (const name of ['ultracode', 'ultrathink']) test(`${name} stays clear of a god escaping along a window`, async () => {
  for (const [W, H, size] of [[760, 480, 3], [1920, 1080, 5]]) for (const both of [true, false]) for (const height of [0.12, 0.18, 0.4, 0.6]) for (const [from, to] of [[0.24, 0.5], [0.2, 0.42]]) {
    const s = H === 480 && height === 0.12 ? 2 : size; // leave room for the crown on the highest shelf
    const w = W / s, h = H / s, said = `${W}, ${height}, both ${both}, from ${from} to ${to}`;
    const stage = makeStage({ seed: said, w, h, s, canvas: new LoggedCanvas(), windows: [{ id: 'shelf', x1: 0, x2: w, rise: h * (1 - height) - 6 }] });
    try {
      const me = stage.add(designs.zeus, 'shelf', to * w), by = stage.add(designs.clawd, both ? 'shelf' : 'floor', from * w);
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
        const S = [...props].find(p => p.kind === name), now = stage.now(), its = me.bbox, clawds = by.bbox;
        if (me.moving && !landed) assert.ok(its.t >= 0, `${said}, ${Math.round(its.t)} at the top of the screen`);
        // (Ultracode hovers right beside the one it is for. Ultrathink stays where Clawd is.)
        if (S && blow && name === 'ultracode') assert.ok(Math.min(clawds.r, its.r) - Math.max(clawds.l, its.l) < 0.25 * (its.r - its.l) || Math.min(clawds.b, its.b) - Math.max(clawds.t, its.t) < 0.25 * (its.b - its.t), `${said}, through Clawd ${Math.round(blow - now)} ms before the blow`);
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
