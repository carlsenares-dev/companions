// Wrong values anywhere in a design: each value of seven designs of different kinds (with legs, floating,
// with skins that are whole outfits, with things of their own, and one with every field there is) is replaced
// by each of a list of bad ones. What the check (engine/design-check.js) makes of it is clean, and the real
// engine draws it in every skin and look, front and side, without an error, without a size or a place that
// isn't a number and without a huge canvas (tools/lib/wear-design.mjs is strict about all of them). And designs made
// by chance, at the ends of what each field takes (tools/lib/random-designs.mjs). Of all of them:
//   no letter is drawn that has no color
//   node --test tools/design-sweep.test.mjs                 a fixed part, seconds
//   SWEEP=100000 node --test tools/design-sweep.test.mjs    so many of each design: with this, all of them (minutes),
//                                                           and so many made by chance
import test from 'node:test';
import assert from 'node:assert/strict';
import { wearAll } from './lib/wear-design.mjs';
import { design as ours } from './live-runtime.mjs';
import { FULL, change } from './lib/hostile-designs.mjs';
import { randomDesign } from './lib/random-designs.mjs';
import { cleanDesign, DesignError } from '../engine/design-check.js';

const BAD = [null, -1, 0, 1e9, JSON.parse('1e999'), '', 'constructor', [], {}, [[[1e9, null], {}], 'K']];
const MANY = Number(process.env.SWEEP) || 150;
const CHANCE = Number(process.env.SWEEP) || 400;
const STEP = 7919;                       // (a prime: a part has some of everything)

const pathsIn = (value, at = '') => (value && typeof value === 'object' ? Object.entries(value).flatMap(([key, part]) => [`${at}${key}`, ...pathsIn(part, `${at}${key}.`)]) : []);
const clean = design => cleanDesign(design, { made: true });

for (const [name, design] of [...['bit', 'ares', 'anansi', 'ghost', 'dog', 'jack-o-lantern'].map(id => [id, ours(id)]), ['one with every field', FULL]]) {
  test(`${name}, with one wrong value`, t => {
    const paths = pathsIn(design), all = paths.length * BAD.length, step = all % STEP ? STEP : 1, most = Math.min(MANY, all), drawn = new Set();
    let refused = 0;
    for (let i = 0; i < most; i++) {
      const k = (i * step) % all, path = paths[Math.floor(k / BAD.length)], bad = BAD[k % BAD.length], what = `${path} = ${JSON.stringify(bad)}`;
      const input = change(design, path, bad), before = JSON.stringify(input);
      for (const made of [false, true]) {
        let out;
        try { out = cleanDesign(input, { made }); } catch (e) { assert.ok(e instanceof DesignError, `${what}: ${e.stack}`); if (made) refused++; continue; }
        if (!made) continue;
        const text = JSON.stringify(out.design);
        if (drawn.has(text)) continue;
        drawn.add(text);
        const again = clean(out.design);
        assert.deepEqual([again.design, again.notes], [out.design, []], `${what}: clean once is clean`);
        try { wearAll(out.design, { quick: true }); } catch (e) { assert.fail(`${what}: ${e.stack}`); }
      }
      assert.equal(JSON.stringify(input), before, `${what}: the input is as it was`);
    }
    assert.ok(drawn.size > 10 && refused < most / 2);
    t.diagnostic(`${most} of ${all} tried, ${drawn.size} different designs drawn, ${refused} refused`);
  });
}

test('designs made by chance', t => {
  let drawn = 0;
  for (let seed = 0; seed < CHANCE; seed++) {
    let out;
    try { out = clean(randomDesign(seed)); } catch (e) { assert.ok(e instanceof DesignError, `${seed}: ${e.stack}`); continue; }
    const again = clean(out.design);
    assert.deepEqual([again.design, again.notes], [out.design, []], `${seed}: clean once is clean`);
    try { wearAll(out.design, { quick: seed % 10 > 0 }); } catch (e) { assert.fail(`${seed}: ${e.stack}`); }
    drawn++;
  }
  assert.ok(drawn > CHANCE * 0.7, `${drawn} drawn`);
  t.diagnostic(`${drawn} of ${CHANCE} drawn`);
});
