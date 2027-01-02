// What stays of a companion's snowball when it is ended in the middle, held against what was promised for it and never against the code: nothing but the snow it was made of.
// The page and who looks at it: tools/lib/snow-outside.mjs. One seed again: OUTSIDE_SEED=7 node --test tools/snow-from-outside-ends.test.mjs
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { chance, eachSeed, hooks, mixed, NEVER, OFTEN, open, props, SECOND, SNOW_WEATHER, some, total } from './lib/snow-outside.mjs';
import { leftOn } from './lib/left-on.mjs';

// What can end one, at every point of its way. `soon`: it is gone at once; the others may go on with it. `counts`: the snow can be counted before and after.
const ENDINGS = {
  'picked up': { soon: true, counts: true, does: page => { page.drop = page.pickUp('bit'); } },
  'sent off': { soon: true, counts: true, does: page => { page.runtime.setOptions({ companions: ['cat'] }); page.drop = () => page.runtime.setOptions({ companions: ['cat', 'bit'] }); } },
  'its window closed': { soon: true, does: page => page.desk.let([[], [1450, 1590, 700]]) },
  'snow switched off': { soon: true, does: page => page.desk.choose({ kind: 'off' }) },
  'snow stopped': { soon: true, does: page => assert.equal(page.runtime.commands.stopSnow(), true) },
  'snowballs switched off': { soon: true, counts: true, does: page => page.desk.choose({ balls: false }) },
  'another size for all': { does: page => page.runtime.setOptions({ size: 3 }) },
  'another size of its own': { does: page => page.runtime.setCompanion('bit', { size: 2 }) },
  'another window over it': { counts: true, does: page => page.screen.occluders.push({ id: 'over it', l: 100, r: 1420, t: 100, b: 860, z: 9 }) },
};
const inAir = page => { const [ball] = page.gifts(); return ball?.at === 'air'; };
const STAGES = {
  'being made': page => hooks.weather.midst(page.me('bit')) && page.snow() < page.before - 0.9 && !page.held(),
  'held out': page => page.gifts()[0]?.ready,
  'in its hands again': page => page.gifts()[0]?.at === 'hand',
  'tossed up': inAir,
  'thrown at somebody': inAir,
};
// One companion makes one ball on a small window, where no snowman has room; alone there it tosses it up, with another one there it throws it at that one. Then something ends it `later` ms after it got to that stage.
async function ends(seed, stage, ending, later = 0) {
  const at = `seed ${seed}, ${stage}, ${ending}, ${Math.round(later)} ms later`, two = stage === 'thrown at somebody', { does, soon, counts } = ENDINGS[ending];
  const page = await open(['bit', 'cat'], { seed, dry: true, windows: [[560, two ? 1000 : 660, 620], [1450, 1590, 700]], numbers: mixed(NEVER, { offers: OFTEN.offers }, two ? { throws: { ...OFTEN.throws, back: 0 } } : {}) });
  try {
    page.stand('bit', 0, 600); page.stand('cat', two ? 0 : 1, two ? 950 : 1520);
    await page.play(SECOND);
    page.before = page.snow();
    page.rests('bit'); page.mouse.to({ x: 500, y: 580 });
    assert.ok(await page.until(() => STAGES[stage](page), 40 * SECOND, 16), `never came to it, ${at}`);
    await page.play(later, 16);
    const count = () => page.gifts().length + [...props].filter(p => p.kind === 'snowball' && !p.gift).length;
    const seen = { at, left: leftOn(page.me('bit')).length, taken: page.before - page.snow(), balls: count(), gone: null, back: -Infinity };
    // (No other one after it.)
    SNOW_WEATHER.offers.until = 0;
    let last = page.snow();
    const from = page.t;
    does(page);
    page.each = () => {
      if (seen.gone === null && !count()) Object.assign(seen, { gone: page.t - from, last });
      if (!counts) return;
      last = page.snow();
      // (What comes back lies there at once, or as soon as it has fallen; and then whoever stands there treads on it.)
      if (seen.gone !== null && page.t < from + seen.gone + 1) seen.back = Math.max(seen.back, last - seen.last);
      assert.ok(last < page.before + 0.1, `more snow than before, ${at}`);
    };
    await page.play(soon ? 1500 : 15 * SECOND);
    page.each = null;
    page.drop?.();
    assert.ok(seen.gone !== null && (!soon || seen.gone < 0.5), `the ball is still there, ${at}`);
    if (hooks.weather) assert.equal(count(), 0, `a ball stays, ${at}`);
    let left = [];
    assert.ok(await page.until(() => !(left = [...leftOn(page.me('bit')), ...leftOn(page.me('cat'))]).length, 30 * SECOND), `${left.join(', ')} stays, ${at}`);
    assert.deepEqual(page.errors, [], at);
    return seen;
  } finally { await page.close(); }
}
const MIDAIR = ['picked up', 'sent off'];

test('whatever ends it on its way, nothing of it stays, nobody is left tilted, hidden or holding something, and its snow lies there again', async () => {
  const sum = {};
  await eachSeed(1, async one => {
    const seed = one + 1, { between } = chance(seed), wrong = [];
    for (const stage of Object.keys(STAGES)) for (const [ending, { counts }] of Object.entries(ENDINGS)) {
      if (stage === 'thrown at somebody' && MIDAIR.includes(ending)) continue;       // (the next test)
      try {
        const seen = await ends(seed, stage, ending, between(0, stage === 'held out' ? 7000 : 250));
        assert.ok(seen.balls === 1 && seen.taken > 0.9, `there was none, ${JSON.stringify(seen)}`);
        if (counts) assert.ok(seen.back > 0.7 && seen.back < 1.1, `${seen.back.toFixed(2)} units came back, ${seen.at}`);
        total(sum, { [stage]: 1, [ending]: 1, 'something to be left': seen.left });
      } catch (e) { wrong.push(e.message); }
    }
    assert.deepEqual(wrong, []);
  });
  some(sum, ...Object.keys(STAGES), ...Object.keys(ENDINGS), 'something to be left');
});
// (With its thrower the ball goes, too, and so may the one unit it was made of: a companion that is taken away takes all of its own along.)
test('a ball in the air whose thrower is picked up or sent off goes with it, and nothing of it stays in the air or on anybody', async () => {
  await eachSeed(1, async seed => {
    for (const ending of MIDAIR) for (const later of [150, 350]) { const seen = await ends(seed, 'thrown at somebody', ending, later); assert.ok(seen.balls === 1 && seen.taken > 0.9, `there was none, ${JSON.stringify(seen)}`); }
  });
});
