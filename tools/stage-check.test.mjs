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

test('one whose body is a block comes out as that block, painted', async () => {
  const { design, worn } = await colored('clawd', one => { one.choose(['B', 'arms'], RED); one.choose(['eye'], '#ffffff'); one.paint('front', [[0, 0]], '#00ff00'); }), got = await checkDesign(dressed(design, worn));
  assert.deepEqual(got, { design: dressed(design, worn), notes: [] });
  assert.deepEqual([got.design.body, got.design.skins[ID].ink.drawings.front[0]], [design.body, 'A...........']);
  // (What is no color is left out, as for any other companion.)
  const other = await checkDesign(dressed(design, { ...worn, colors: { ...worn.colors, B: 'url(x)' } }));
  assert.deepEqual([other.design.skins[ID].colors.B, other.notes.length], [undefined, 1]);
  assert.equal(await codeOf(dressed(design, { ...worn, ink: { ...worn.ink, drawings: { front: worn.ink.drawings.front.slice(1) } } })), 'skin', 'a grid of another size');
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

// ---------- with animations laid in ----------
const { animated, dotted, MY, MY_OTHER } = await import('./lib/animated.mjs'), { layPlays } = await import('../engine/lay-plays.js'), { PICTURE_LETTERS } = await import('../engine/play-pictures.js');
const { asBlock, asDrawing } = await import('../engine/block.js'), { layOwn } = await import('../engine/own-play.js'), { fitSkin } = await import('../engine/own-skin.js'), { paintPictures } = await import('../engine/play-paint.js'), { momentsOf, paintedOf } = await import('./lib/our-plays.mjs');
const copy = value => JSON.parse(JSON.stringify(value));
const keeperOf = async () => { const { design } = await openSkin(await encodePng(TEST_SKINS.keeper.draw())); return { id: OTHER, name: 'Keeper', ...design }; };
const MOVED = [['bit', ['idle'], ['walk', { id: MY_OTHER }]], ['medusa', ['sleep']], ['goldfish', ['walk']], ['jellyfish', ['fly']], ['bee', ['fly', { view: 'side' }]], ['clippy', ['attack', { way: 'still' }]]];

test('one of ours with animations somebody made for it comes out as it went in', async () => {
  for (const [name, ...plays] of MOVED) {
    const mine = copy(animated(await load(name), ...plays)), got = await checkDesign(mine);
    assert.deepEqual([copy(got.design), got.notes], [mine, []], name);
    assert.notEqual(got.design.plays, mine.plays);
  }
});

test('... and in a skin of its own, also with single squares of a picture colored', async () => {
  const mine = copy(animated(await load('bit'), 'idle')), coloring = openColoring(mine, { id: ID, name: 'Sunset' }), where = `front.${MY}-0`, { art } = mine.body.variants[`${MY}-0`], r = art.findIndex(row => /[^.]/.test(row)), c = art[r].search(/[^.]/);
  assert.ok(coloring.paint(where, [[c, r]], RED));
  const worn = dressed(mine, copy(coloring.worn())), got = await checkDesign(worn);
  assert.deepEqual(copy(got.design), worn);
  const ink = change => dressed(mine, { ...worn.skins[ID], ink: { ...worn.skins[ID].ink, drawings: { [where]: change(worn.skins[ID].ink.drawings[where]) } } });
  assert.equal(await codeOf(ink(rows => rows.slice(1))), 'skin', 'a grid that doesn’t fit the picture');
  assert.equal(await codeOf(ink(rows => rows.map(row => row.replaceAll(/[^.]/g, '!')))), 'skin', 'colors that aren’t there');
});

test('a companion of a player skin with animations: whether from its file or as it runs', async () => {
  const keeper = await keeperOf();
  for (const design of [keeper, applyPlan(keeper)]) {
    const mine = copy(animated(design, 'idle')), got = await checkDesign(mine);
    assert.deepEqual(copy(got.design.plays), mine.plays);
    for (const look of Object.keys(mine.body.variants).filter(look => look.startsWith('my-'))) assert.deepEqual(copy(got.design.body.variants[look]), mine.body.variants[look]);
    assert.deepEqual(copy((await checkDesign(copy(got.design))).design), copy(got.design), 'a second time it is the same');
    assert.equal(await codeOf({ ...mine, body: { ...mine.body, art: mine.body.art.slice(1) } }), 'damaged');
  }
});

test('with animations, too, everything else of one of ours has to be as it comes', async () => {
  const mine = copy(animated(await load('bit'), 'idle', ['walk', { id: MY_OTHER }])), change = does => { const one = copy(mine); does(one); return one; };
  const changes = {
    'another name': one => { one.name = 'Other'; }, 'another move': one => { one.moves.walk = 'waddle'; }, 'a move for a bug': one => { one.moves.idle.push('bamboo'); },
    'a field that nobody knows': one => { one.more = 1; }, 'one in its body': one => { one.body.more = 1; }, 'another square': one => { one.body.art[0] = one.body.art[0].replace(/[^.]/, '.'); },
    'a color of its own changed': one => { one.body.palette[one.body.main] = RED; }, 'a look of ours changed': one => { const [look] = Object.keys(one.body.variants).filter(look => !look.startsWith('my-')); one.body.variants[look].art[0] += '.'; },
    'a look more': one => { one.body.variants.other = one.body.variants[`${MY}-0`]; }, 'a look with an animation’s name in no animation': one => { delete one.plays; },
    'a skin more': one => { one.skins.golden = { label: 'Golden', colors: {} }; }, 'light': one => { one.body.aura = [{ colors: [RED], every: 1 }]; },
  };
  for (const [what, does] of Object.entries(changes)) assert.equal(await codeOf(change(does)), 'changed', what);
});

test('animations that the check of designs has a word to say about are refused, and nothing of them comes in', async () => {
  const mine = copy(animated(await load('bit'), 'idle', ['walk', { id: MY_OTHER }])), change = does => { const one = copy(mine); does(one); return one; }, look = `${MY}-0`;
  const own = Object.keys(mine.body.palette), other = [...PICTURE_LETTERS].find(ch => !own.includes(ch));
  const colored = color => one => { one.body.palette[other] = color; one.body.variants[look].art[0] = one.body.variants[look].art[0].replace(/./, other); };
  const changes = {
    'an id that is none': one => { one.plays[0].id = 'idle'; }, 'two with one id': one => { one.plays[1].id = MY; }, 'one for a moment there is none of': one => { one.plays[0].as = 'dance'; },
    'flying, for one that walks': one => { one.plays[0].as = 'fly'; }, 'no pictures': one => { one.plays[0].steps = []; }, 'a picture that isn’t there': one => { one.plays[0].steps[0][0] = `${MY}-23`; },
    'a look of ours as a picture': one => { one.plays[0].steps[0][0] = Object.keys(one.body.variants).find(key => !key.startsWith('my-')); }, 'a picture in no time': one => { one.plays[0].steps[0][1] = 0; }, 'one that never ends': one => { one.plays[0].steps[0][1] = 1e12; },
    'times without end': one => { one.plays[0].times = 1e9; }, 'null for one': one => { one.plays[0] = null; }, 'a text for one': one => { one.plays[0] = 'walk'; }, 'ten thousand': one => { one.plays = Array(10000).fill(one.plays[0]); },
    'rows of different length': one => { one.body.variants[look].art[1] += '.'; }, 'a picture as wide as it likes': one => { one.body.variants[look].art = one.body.variants[look].art.map(row => row.padEnd(4001, '.')); }, 'nothing to see': one => { one.body.variants[look].art = one.body.variants[look].art.map(row => '.'.repeat(row.length)); },
    'a letter without a color': one => { one.body.variants[look].art[0] = one.body.variants[look].art[0].replace(/./, other); }, 'art that is a text': one => { one.body.variants[look].art = 'KKKK'; },
    'a color that is an address': colored('url(https://example.com)'), 'a color that is an object': colored({}),
    'a letter that isn’t for pictures': one => { one.body.palette.Z = RED; one.body.variants[look].art[0] = one.body.variants[look].art[0].replace(/./, 'Z'); },
  };
  for (const [what, does] of Object.entries(changes)) assert.equal(await codeOf(change(does)), what === 'a letter that isn’t for pictures' ? 'changed' : 'plays', what);   // (that letter is one of its own colors, then)
  assert.equal(await codeOf(change(colored(RED))), null, 'a color that is one');
  // Fields beside what an animation has are left out, as in every design.
  const more = change(one => { one.plays[0].script = 'x'; one.body.variants[look].onload = 'x'; }), code = await codeOf(more);
  if (code === null) assert.ok(!JSON.stringify((await checkDesign(more)).design).includes('"x"')); else assert.equal(code, 'plays');
});

test('too many squares or looks for it are refused as well', async () => {
  // 24 pictures as large as they can be for a drawing that wide, each another one.
  const full = ({ body: { art } }) => { const w = 48 - (art[0].length % 2); return { id: ID, name: 'Big', as: 'idle', view: 'front', times: 1, pictures: Array.from({ length: 24 }, (_, i) => ({ ms: 80, art: Array.from({ length: 48 }, (_, r) => (r === i ? 'B' : 'A') + 'A'.repeat(w - 1)) })) }; }, colors = { A: RED, B: '#00ff00' };
  const medusa = await load('medusa'), bit = await load('bit');
  assert.deepEqual(layPlays(medusa, [full(medusa)], { colors }).left, [{ id: ID, why: 'room' }], 'the editor says so before');
  const { design: one, left } = layPlays(bit, [full(bit)], { colors }), many = copy(one);
  assert.deepEqual([left, copy((await checkDesign(copy(one))).design)], [[], copy(one)], 'one is let through');
  for (let n = 2; n < 6; n++) {
    const id = `my-${String(n).padStart(12, '0')}`, renamed = look => look.replace(ID, id);
    many.plays.push({ ...many.plays[0], id, steps: many.plays[0].steps.map(([look, ms]) => [renamed(look), ms]) });
    for (const [look] of many.plays[0].steps) many.body.variants[renamed(look)] = copy(many.body.variants[look]);
  }
  assert.equal(await codeOf(many), 'plays');
});

test('Clawd, whose body is a block, comes out with his animations and skins as he went in, and with nothing else', async () => {
  const clawd = await load('clawd'), { design: drawn } = layOwn(asDrawing(clawd), Object.values(momentsOf(clawd))), { skin } = fitSkin(paintedOf(clawd, 2), clawd);
  const sent = copy(asBlock(clawd, { ...drawn, skins: { [OTHER]: paintPictures({ ...drawn, skins: { [OTHER]: skin } }, OTHER) } })), { design: got } = await checkDesign(sent);
  assert.deepEqual(copy(got), sent);
  assert.deepEqual([got.plays.length, got.body.kind, Object.keys(got.skins[OTHER].ink.drawings).length > 2], [5, 'block', true]);
  const change = does => { const one = copy(sent); does(one); return codeOf(one); }, [look] = Object.keys(sent.body.variants), [turned] = Object.keys(sent.body.sideVariants);
  for (const [what, does, code] of [
    ['no block', one => { one.body.kind = 'art'; }, 'changed'], ['another size', one => { one.shapes.normal = [14, 4, 1]; }, 'changed'], ['as wide as it likes', one => { one.shapes.side = [1e9, 1e9, 1]; }, 'changed'], ['no colors', one => { delete one.colors; }, 'changed'],
    ['another color', one => { one.colors.body = RED; }, 'changed'], ['a side', one => { one.body.side = { art: ['BBBB'] }; }, 'changed'], ['eyes somewhere else', one => { one.body.eyes.at = [[0, 0]]; }, 'changed'],
    ['a picture without a letter', one => { one.body.variants[look].art[0] = '?'.repeat(one.body.variants[look].art[0].length); }, 'plays'], ['one from the side with rows that differ', one => { one.body.sideVariants[turned].art[0] += 'B'; }, 'plays'],
    ['a color that is none', one => { one.body.palette = { ...one.body.palette, [PICTURE_LETTERS[0]]: 'url(x)' }; }, 'plays'],
  ]) assert.equal(await change(does), code, what);
  assert.equal(await codeOf({ ...clawd, plays: animated(await load('bit'), 'idle').plays }), 'changed', 'those of another one, without their pictures');
});
