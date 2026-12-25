// How a drawing begins, and that it can begin twice under one id: somebody takes a picture or a ready shape, it's kept, Undo leads back to
// the first question, and what they choose there takes its place. A skin that was colored on the first in another window says nothing
// about the second. Tried by somebody who knows only what is promised (letters-from-outside.test.mjs has the rest).
import { click, openPage, until } from './lib/pretend-page.mjs';   // (first: it sets up a page without a browser)
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { quietly, world } from './lib/skin-hosts.mjs';
import { designOf, NAME } from './lib/drawn-skins.mjs';
import { bareOf, coloringIn, GREEN, look, RED, savedIn, skinDrafts } from './lib/letters-outside.mjs';
import { HOSTS, ok } from './lib/skins-outside.mjs';
import { textsWith } from '../maker/editor/kit.js';
import { createStart, OPEN_PICTURE } from '../maker/editor/start.js';
import { cleanSource, paint } from '../maker/source.js';

const t = textsWith(), at = name => `[data-focus="${name}"]`, ID = 'my-000000000001';
// The first question, on a page of its own: what it begins with.
async function asked(chooses) {
  const page = openPage(), begun = [], start = createStart(page.body, { t, onStart: source => begun.push(source) });
  await chooses({ ...page, start, to: name => click(page.find(at(name))) });
  await until(() => begun.length, 'it has begun');             // ("Go on" waits for a drawing that is still being worked out)
  assert.equal(begun.length, 1);
  start.destroy();
  return begun[0];
}
const shape = id => asked(async page => { await until(() => page.find(at(`start:shape:${id}`)), 'the ready shapes'); page.to(`start:shape:${id}`); });
const copy = id => asked(async page => {
  page.to('start:from:companion');
  await until(() => page.find(at(`ours:${id}`)), 'the list'); page.to(`ours:${id}`);
  await until(() => page.find('.ed-mine canvas'), 'its copy'); page.to('ours:start');
});
// A picture of plain blocks: rows of colors, each square many pixels wide, as somebody drew it elsewhere.
const picture = rows => asked(async page => {
  const [h, w] = [rows.length, rows[0].length], data = new Uint8ClampedArray(w * h * 4);
  rows.flat().forEach((color, i) => { if (color) data.set([1, 3, 5].map(from => parseInt(color.slice(from, from + 2), 16)).concat(255), i * 4); });
  const pixels = { width: w, height: h, data }, bytes = new Uint8Array(24), view = new DataView(bytes.buffer), before = globalThis.createImageBitmap;
  bytes.set([...'GIF89a'].map(ch => ch.charCodeAt(0))); bytes[13] = 0x2c;   // (a GIF's first bytes: its size, and that its first picture fills it)
  for (const from of [6, 18]) { view.setUint16(from, w, true); view.setUint16(from + 2, h, true); }
  globalThis.createImageBitmap = async () => ({ ...pixels, pixels, close() {} });
  try {
    page.start.element.dispatchEvent(new CustomEvent(OPEN_PICTURE, { detail: Object.assign(new Blob([bytes], { type: 'image/gif' }), { name: 'mine.gif' }) }));
    await until(() => page.find('.ed-view canvas.spr')?.width && page.find(at('picture:go')) && !page.find(at('picture:go')).getAttribute('aria-disabled'), 'its drawing', 4000);
    page.to('picture:go');
  } finally { globalThis.createImageBitmap = before; }
});
// A body in one color with a spot in another one, with an empty edge around it. That edge isn't in the drawing any more: the places here
// are those on the drawing. SPOT is in the middle, TOP on top.
const SPOT = [[3, 4], [4, 4]], TOP = [[3, 0], [4, 0]], BODY = [[0, 8]], BLUE = '#3366cc', WHITE = '#ffffff', MINT = '#66ccaa';
const figure = (body, spot, color) => Array.from({ length: 12 }, (_, r) => Array.from({ length: 10 }, (_, c) => (r < 1 || r > 10 || c < 1 || c > 8 ? null : spot.some(([x, y]) => x === c - 1 && y === r - 1) ? color : body)));

test('Whatever a drawing begins with, each of its colors has a name', () => quietly(async () => {
  for (const [what, begins] of Object.entries({ 'a ready shape': () => shape('block'), 'a copy of one of ours': () => copy('neko'), 'a picture': () => picture(figure(BLUE, SPOT, WHITE)) })) {
    const source = await begins(), names = Object.values(source.names ?? {});
    assert.ok(Object.keys(source.colors).length > 1, what);
    assert.deepEqual(Object.keys(source.names ?? {}).toSorted(), Object.keys(source.colors).toSorted(), what);
    assert.equal(new Set(names).size, names.length, what);
    assert.deepEqual(cleanSource(source), source, what);
    // The same once more is another drawing.
    assert.deepEqual(Object.values((await begins()).names).filter(name => names.includes(name)), [], what);
  }
}));

test('A grid without a pixel has no names, and its first color gets one', () => quietly(async () => {
  const source = await asked(async page => page.to('start:empty'));
  assert.equal(Object.hasOwn(source, 'names'), false);
  assert.equal(Object.keys(paint(source, 'front', [[1, 1]], RED).names ?? {}).length, 1);
}));

// Both begin under one id, in the first window. In the second one a skin is colored on the first of them. what: how each begins, and a place
// of the first that gets a color.
const TWICE = {
  'two pictures': { first: () => picture(figure(BLUE, SPOT, WHITE)), second: () => picture(figure(BLUE, TOP, MINT)), thing: SPOT, fresh: TOP },
  'the same picture twice': { first: () => picture(figure(BLUE, SPOT, WHITE)), second: () => picture(figure(BLUE, SPOT, WHITE)), thing: SPOT, fresh: SPOT },
};
for (const kind of HOSTS) for (const [what, { first, second, thing, fresh }] of Object.entries(TWICE)) for (const how of ['used at once', 'left unfinished'])
  test(`It begins twice under one id, with ${what}, and a skin colored on the first (${how}) colors nothing of the second (${kind})`, () => quietly(async () => {
    const [was, is] = [await first(), await second()], w = world(kind), one = await w.open(), two = await w.open(), of = (source, [[c, r]]) => source.colors[source.front.art[r][c]];
    const keep = async source => { const answer = one.drafts.keep(ID, source, NAME); await one.drafts.flush(); assert.equal(ok(await answer).became, 'kept'); };
    assert.deepEqual([of(was, thing), of(is, fresh)].map(color => typeof color), ['string', 'string']);
    await keep(was);
    const work = (await coloringIn(two, { id: ID })).color(thing, RED);
    if (how === 'used at once') ok(await work.use()); else await work.keep();
    // Undo, the first question, and the other one is on the grid. It has the place of the first as soon as it's kept.
    await keep(is);
    const places = { BODY, FRESH: fresh }, own = { BODY: of(is, BODY), FRESH: of(is, fresh) };
    if (how === 'left unfinished') {
      const again = await coloringIn(two, { id: ID, skin: work.id });
      assert.deepEqual(again.look(places), own);
      assert.equal(ok(await again.color(places.BODY, GREEN).use()).became, 'kept');
      Object.assign(own, { BODY: GREEN });
      assert.deepEqual(skinDrafts(w), []);
    }
    assert.deepEqual(look(w, work.id, places, { id: ID }), own);
    assert.deepEqual(bareOf(savedIn(w, { id: ID }).source), bareOf(is));
    // And used, it's the same.
    const { id, became } = await one.drafts.use(ID, { design: designOf(is), source: is, name: NAME });
    assert.deepEqual([id, became], [ID, 'kept']);
    assert.deepEqual(look(w, work.id, places, { id: ID }), own);
    for (const window of [...w.windows]) window.close();
  }));
