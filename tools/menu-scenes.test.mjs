// Animations with things in them on a companion's tab Moves (ui/menu/own-moves.js), with the page's own buttons and over what is really kept: on and off, name, Delete
// and back, what can't be done with one here, and the same for a companion somebody made.
//   node --test tools/menu-scenes.test.mjs
import { movesPage } from './lib/moves-page.mjs';     // (first: it sets up a page without a browser)
import { until } from './lib/pretend-page.mjs';
import { settle } from './lib/skin-windows.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { animationWork, bareWork, markOf, readKept, writeDraft } from '../engine/made-file.js';
import { writeAnimation } from '../engine/own-file.js';
import { playName, sceneId } from '../engine/play-pictures.js';
import { writeScene } from '../engine/scene-file.js';
import { openScenes } from '../engine/scene-gate.js';
import { STRINGS } from '../ui/strings.js';
import { createMadeMenu } from '../ui/made.js';
import { theirsOf } from '../ui/menu/pages/make-yours.js';
import { checkInScene } from '../maker/scene-check.js';
import { begun } from '../maker/source.js';
import { ID, put, ROWS, small } from './lib/drawn-skins.mjs';
import { flat, given } from './lib/made-plays.mjs';
import { ANIMATION } from './lib/own-files.mjs';
import { skinId } from './lib/made-skins.mjs';
import { quietly, world } from './lib/skin-hosts.mjs';

const { scene: BLOCK } = JSON.parse(readFileSync(new URL('./scenes/up-on-a-block.scene.json', import.meta.url), 'utf8')), A = skinId(1);
for (const host of ['preview', 'app']) for (const whose of ['bit', ID]) test(`on, off, name, Delete and back (${whose === ID ? 'one somebody made' : 'one of ours'}, ${host})`, () => quietly(async () => {
  const w = world(host), window = await w.open(), id = whose === ID ? `${ID}:${sceneId(A)}` : sceneId(A);
  try {
    if (whose === ID) await put(window, small());
    await window.host.save(A, writeScene({ for: whose, scene: { ...structuredClone(BLOCK), id: A, name: 'Tower' } }), 0);
    await window.animations.ready;
    await window.animations.loadActionNames();
    await settle();
    const page = await movesPage({ after() {} }, window, { chosen: whose }), scene = () => (w.made().has(A) ? readKept(w.made().get(A)).scene : null), own = whose === ID ? w.made().get(ID) : null;
    assert.equal(page.isOn(`does:${id}`), true);
    await page.click(`does:${id}`);
    assert.deepEqual([page.isOn(`does:${id}`), scene().off], [false, true]);
    await page.click(`does:${id}`);
    assert.deepEqual([page.isOn(`does:${id}`), scene().off], [true, undefined]);
    // No editor for it, and no file as long as they are shut.
    const has = (await page.menu(id)).join(' | '), edit = `${STRINGS['editor.own.change']} (${STRINGS['made.no.editor']})`;
    assert.ok(has.includes(edit), has);
    for (const no of [STRINGS['made.saveFile'], STRINGS['editor.copy']]) assert.ok(!has.includes(no), has);
    await page.types(id, 'Castle');
    assert.equal(scene().name, 'Castle');
    const kept = w.made().get(A);
    await page.choose(id, STRINGS['made.delete']);
    assert.equal(scene(), null);
    await page.back();
    assert.deepEqual([w.made().get(A), page.isOn(`does:${id}`)], [kept, true]);
    // By its row in "Recently deleted" it's back in its place, too.
    const { rev } = await window.animations.remove(whose, sceneId(A)), row = (await window.drafts.deleted()).rows.find(one => one.id === A);
    assert.deepEqual([row.kind, row.rev, page.own.canShow(row)], ['companion-scene', rev, true]);
    const back = await window.drafts.restoreDeleted(row);
    page.own.isBack(row, back);
    await settle();
    assert.deepEqual([w.made().get(A), page.isOn(`does:${id}`), page.heard()], [kept, true, 'Castle is back']);
    if (own) assert.equal(w.made().get(ID), own, 'the companion\'s own file is as it was');
    assert.deepEqual(page.own.theirs().filter(one => one.for === whose).flatMap(one => one.rows.map(one => [one.id, one.name, !!one.does.save])), [[sceneId(A), 'Castle', false]]);
    openScenes(true);
    page.render();
    assert.ok((await page.menu(id)).some(one => one.includes(STRINGS['made.saveFile'])));
  } finally { openScenes(false); for (const one of [...w.windows]) one.close(); }
}));

test('Show me sends the switched-off scene to the picture on its own', async t => {
  const w = world('preview'), window = await w.open();
  t.after(() => window.close());
  const { scene } = JSON.parse(readFileSync(new URL('./scenes/ball-plain.scene.json', import.meta.url), 'utf8'));
  const id = sceneId(A), key = playName({ id: 'bit' }, { id });
  await window.host.save(A, writeScene({ for: 'bit', scene: { ...scene, id: A, off: true } }), 0);
  await window.animations.ready;
  await settle();
  const page = await movesPage(t, window);
  await page.click(`own:${id}`);
  assert.equal(page.played.length, 1);
  const [shown] = page.played;
  assert.deepEqual([shown.key, shown.how.own, shown.design.plays.map(({ id }) => id)], [key, id, [id]]);
  const received = await checkInScene(shown.design);
  assert.deepEqual(received.scenes, [shown.design.plays[0].scene]);
});

test('Moves shows both kinds of own animation for a companion made from an app icon', async t => {
  const w = world('preview'), window = await w.open(), plain = skinId(2);
  t.after(() => window.close());
  const source = { ...small(), icon: true }, play = flat('idle', [ROWS], { name: 'Hop', id: plain });
  await put(window, begun(given(source, { play, colors: source.colors, follows: {}, name: play.name })));
  assert.ok(window.made.isFromIcon(ID));
  const { scene } = JSON.parse(readFileSync(new URL('./scenes/ball-plain.scene.json', import.meta.url), 'utf8'));
  await window.host.save(A, writeScene({ for: ID, scene: { ...scene, id: A } }), 0);
  await window.animations.ready;
  await settle();
  const page = await movesPage(t, window, { chosen: ID });
  assert.deepEqual([plain, sceneId(A)].map(id => !!page.find(`own:${ID}:${id}`)), [true, true]);
});

for (const whose of ['bit', ID]) test(`the tile paints only the first picture of each visible row (${whose === ID ? 'made companion' : 'included companion'})`, async t => {
  const observer = globalThis.IntersectionObserver;
  globalThis.IntersectionObserver = undefined;
  t.after(() => { globalThis.IntersectionObserver = observer; });
  const w = world('preview'), window = await w.open();
  t.after(() => window.close());
  if (whose === ID) await put(window, small());
  const { scene } = JSON.parse(readFileSync(new URL('./scenes/ball-plain.scene.json', import.meta.url), 'utf8'));
  const [, ball, mark] = scene.rows;
  ball.colors.c = '#123456';
  ball.pictures[1].art = ball.pictures[1].art.map(line => line.replaceAll('a', 'c'));
  const id = sceneId(A), local = whose === ID ? `${whose}:${id}` : id;
  await window.host.save(A, writeScene({ for: whose, scene: { ...scene, id: A } }), 0);
  await window.animations.ready;
  await settle();
  const page = await movesPage(t, window, { chosen: whose });
  const tile = () => page.find(`own:${local}`)?.querySelector('canvas');
  await until(tile, 'scene tile canvas');
  const canvas = tile();
  assert.deepEqual([canvas.width, canvas.height], whose === ID ? [128, 64] : [236, 116]);
  const painted = canvas.getContext('2d').colors;
  assert.ok(painted.has(ball.colors.a));
  assert.ok(painted.has(mark.colors.a));
  assert.ok(!painted.has(ball.colors.c));
  assert.ok(painted.size > Object.keys(ball.colors).length + Object.keys(mark.colors).length);
});

test('Yours offers the file and unfinished changes separately for animations without their companions', async t => {
  const w = world('preview'), window = await w.open(), { host, drafts, made, runtime, scenes } = window;
  t.after(() => window.close());
  await put(window, small());
  await host.save(A, writeScene({ for: ID, scene: { ...BLOCK, id: A, name: 'Tower' } }), 0);
  const { visit } = await scenes.open(ID, { scene: A });
  const kept = scenes.keep(ID, visit, { ...BLOCK, id: A, times: 2 }, 'Tall tower');
  await scenes.flush();
  assert.equal((await kept).refused, undefined);

  const plain = { ...ANIMATION, for: 'bit', play: { ...ANIMATION.play, id: skinId(2), name: 'Twirl' } };
  await host.save(plain.play.id, writeAnimation(plain), 0);
  const source = animationWork(plain), changing = animationWork({ ...plain, play: { ...plain.play, times: 2 } });
  await host.drafts.save(skinId(3), writeDraft({ name: 'Slow twirl', was: markOf(bareWork(source)), source: changing }), 0);
  assert.equal((await drafts.remove(ID)).id, ID);
  runtime.removeDesign('bit');
  await settle();

  const page = await movesPage(t, window, { chosen: 'ghost' });
  const mine = createMadeMenu({ made, runtime, container: page.container, undo: page.undo, redraw() {}, partFor: () => page.own });
  t.after(() => mine.destroy());
  await settle();
  const { rows } = theirsOf(page.place, { around: { mine, maker: page.drawing, ownMoves: page.own } });
  const rowOf = name => rows.filter(row => row.name === name).map(({ noPage, says, does }) => [noPage, says, Object.keys(does)]);
  const without = STRINGS['made.no.companion'];
  assert.deepEqual(rowOf('Tall tower'), rowOf('Slow twirl'));
  assert.deepEqual(rowOf('Tall tower'), [[true, without, ['discard']]]);
  for (const name of ['Tower', 'Twirl']) {
    assert.deepEqual(rowOf(name).map(([noPage, says]) => [noPage, says]), [[true, without]]);
    assert.ok(rows.find(row => row.name === name).does.remove);
  }
});
