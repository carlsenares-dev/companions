// The check a design goes through before the live preview shows it (maker/stage-check.js), for our own companions in a skin
// somebody made for them: with it they pass, with anything else changed they don't.
//   node --test tools/stage-check.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';

globalThis.fetch = async url => ({ ok: true, json: async () => JSON.parse(await readFile(fileURLToPath(url), 'utf8')) });
const { checkDesign } = await import('../maker/stage-check.js'), { openColoring } = await import('../maker/coloring.js'), { lookFor } = await import('../engine/skins.js'), { squareColor } = await import('../engine/drawings.js');
const { applyPlan } = await import('../engine/plans.js'), { build } = await import('../maker/plans/free.js'), { emptySource, paint } = await import('../maker/source.js'), { encodePng, openSkin } = await import('../maker/skin/index.js'), { TEST_SKINS } = await import('./skin/test-skins.mjs');
const load = async name => JSON.parse(await readFile(new URL(`../companions/${name}/design.json`, import.meta.url), 'utf8'));
const ID = 'my-000000000001', OTHER = 'my-000000000002', RED = '#ff0000';
const dressed = (design, skin, id = ID) => ({ ...design, skins: { ...design.skins, [id]: skin } });
const codeOf = design => checkDesign(design).then(() => null, error => error.code);
async function colored(name, does) {
  const design = await load(name), coloring = openColoring(design, { id: ID, name: 'Sunset' });
  does(coloring);
  return { design, worn: coloring.worn() };
}

test('one of ours in a skin somebody painted comes out as it went in, and is seen as painted', async () => {
  for (const name of ['clippy', 'medusa']) {                   // (without skins of its own, and with some)
    const { body: { art, main } } = await load(name), r = art.length >> 1, c = art[r].search(/[^.]/);
    const { design, worn } = await colored(name, one => { assert.ok(one.paint('front', [[c, r]], RED)); assert.ok(one.choose([main], '#00ff00')); }), got = await checkDesign(dressed(design, worn));
    assert.deepEqual(got.design, dressed(design, worn), name);
    assert.equal(squareColor({ design: got.design, look: lookFor(got.design, ID) }, 'front', c, r, 0), RED);
    assert.deepEqual((await checkDesign(design)).design, design, 'and without one, too');
  }
});

test('one that is no drawing has its body’s color', async () => {
  const { design, worn } = await colored('clawd', one => { one.choose(['body'], RED); one.choose(['eye'], '#ffffff'); }), got = await checkDesign(dressed(design, worn));
  assert.deepEqual(got.design, dressed(design, worn));
  assert.equal(await codeOf(dressed(design, { ...worn, colors: { body: 'url(x)' } })), 'skin');
});

test('one somebody made, from a drawing or of a player skin, wears one too, whether the design is from its file or the one that runs', async () => {
  const { design: drawn } = build(paint(emptySource('noLegs', 6, 6), 'front', Array.from({ length: 25 }, (_, i) => [i % 5, Math.floor(i / 5)]), '#3db4f5'), { name: 'Drawn' });
  const { design: player } = await openSkin(await encodePng(TEST_SKINS.keeper.draw())), keeper = { id: OTHER, name: 'Keeper', ...player };
  for (const design of [{ ...drawn, id: OTHER }, keeper, applyPlan(keeper)]) {
    const coloring = openColoring(design, { id: ID, name: 'Sunset' }), on = coloring.drawings()[0].on, r = on.length - 1, c = on[r].search(/[^.]/);
    assert.ok(coloring.paint('front', [[c, r]], RED));
    const got = await checkDesign(dressed(design, coloring.worn()));
    assert.deepEqual(got.design.skins, { [ID]: coloring.worn() }, design.name);
    assert.equal(squareColor({ design: got.design, look: lookFor(got.design, ID) }, 'front', c, r, 0), RED);
  }
  const { design: runs } = await checkDesign(keeper);
  assert.deepEqual(runs, applyPlan({ ...keeper, group: runs.group }), 'and it has the moves of its plan');
  assert.equal(await codeOf({ ...keeper, body: { ...keeper.body, art: keeper.body.art.slice(1) } }), 'damaged');
  for (const keep of [null, 5, ['nothing']]) assert.equal(await codeOf({ ...keeper, body: { ...keeper.body, keep } }), 'damaged');
  assert.equal(await codeOf(dressed(keeper, { colors: {} })), 'skin', 'one without a name');
});

test('what isn’t a skin for it is refused, and so is anything else that is different, with a skin or without', async () => {
  const { design, worn } = await colored('bit', one => one.paint('front', [[7, 9]], RED)), rows = worn.ink.drawings.front;
  for (const [what, skin] of Object.entries({ nothing: null, 'no name': { ...worn, label: undefined }, 'a grid of another size': { ...worn, ink: { ...worn.ink, drawings: { front: rows.slice(1) } } }, 'a color that is none': { ...worn, ink: { ...worn.ink, colors: { A: 'red' } } } })) assert.equal(await codeOf(dressed(design, skin)), 'skin', what);
  assert.equal(await codeOf({ ...dressed(design, worn), name: 'Other' }), 'changed');
  assert.equal(await codeOf(dressed(design, worn, 'sunset')), 'changed', 'a skin under another key is no one’s own');
  assert.equal(await codeOf({ ...design, skins: { ...design.skins, [ID]: worn, golden: { label: 'Golden', colors: {} } } }), 'changed');
  assert.equal(await codeOf(dressed(design, Object.fromEntries([['label', 'x'], ['colors', { __proto__: null, body: RED }]]))), null, 'a color it doesn’t have is left out');
  assert.deepEqual(Object.keys((await checkDesign(dressed(dressed(design, worn), worn, OTHER))).design.skins), [...Object.keys(design.skins), ID, OTHER]);
});
