// The companions a page brings itself (web/made.js, Companions.addDesign): checked like the file of one, with their moves,
// there for a start, and gone again. With the real runtime; the page around it is here only what made.js asks of it.
// (In a browser, with the files of the release build: "a design of the page's own" in web/check.mjs.)
import test, { afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { startLive, design } from './live-runtime.mjs';
import { ability } from '../engine/abilities.js';
import { encodePng, openSkin } from '../maker/skin/index.js';
import { createMade } from '../web/made.js';
import { FULL, HARMFUL, PLAYED, harm, plain } from './lib/hostile-designs.mjs';
import { TEST_SKINS } from './skin/test-skins.mjs';

let live = null;
afterEach(async () => { await live?.stop(); live = null; });
const ID = 'my-robin0000001', OTHER = 'my-other0000001', calm = { alive: false, gatherings: 'never' };
const robin = { ...PLAYED, id: ID };
async function page() {
  live = await startLive({ designs: { bit: design('bit') }, options: { ...calm, companions: ['bit'] } });
  const paints = [], made = createMade({ runtime: () => live?.runtime, starting: () => null, paint: async () => { paints.push(1); } });
  return { made, paints };
}
const listed = () => live.runtime.catalog().map(c => c.id);

test('one comes with its moves and can go on the page, once under its id, and goes again', async () => {
  const { made, paints } = await page();
  assert.equal(await made.add(robin), true);
  assert.deepEqual(live.runtime.catalog().at(-1), { id: ID, name: 'Robin', group: 'Yours', about: FULL.about });
  for (const name of ['waddle', 'bounce', 'liedown', 'stomp', 'leap', 'flipdown', 'peekaboo', 'topple']) assert.ok(ability(name), name);
  assert.deepEqual(live.cast.map(c => c.design.id), ['bit'], 'it is not on the page by itself');
  live.runtime.setOnScreen(ID, true);
  await live.step(60);
  assert.ok(live.painted('#8C5063') && !live.errors.length, 'it is drawn');
  assert.equal(paints.length, 0);

  live.changes.length = 0;
  await assert.rejects(made.add({ ...robin, name: 'Another' }), /There is a companion called my-robin0000001 already\./);
  assert.equal(live.all[ID].design.name, 'Robin');
  await assert.rejects(made.remove('bit'), /Unknown companion: bit/, 'only the page\'s own can be taken away');
  assert.deepEqual([listed().length, live.changes], [2, []]);

  await made.remove(ID);
  assert.deepEqual([listed(), live.cast.length, Object.keys(await made.designs())], [['bit'], 1, []]);
  assert.equal(await made.add({ ...robin, name: 'Another' }), true, 'its id is free again');
  assert.equal(live.all[ID].design.name, 'Another');
});

test('one that is refused, or has something no design has, changes nothing on the page', async () => {
  const { made } = await page();
  const refused = async (given, why, what) => {
    await assert.rejects(made.add(given), why, what);
    assert.deepEqual([listed(), Object.keys(await made.designs())], [['bit'], []], what);
  };
  for (const given of [undefined, null, 'robin', [], {}, FULL, { ...robin, id: 'clawd' }, { ...robin, id: '__proto__' }, { ...robin, id: 'my-<script>123' }]) await refused(given, /its id has to be "my-"/, String(given?.id));
  // Those the check refuses say why, and the ones with parts it leaves out come without these.
  let gone = 0;
  for (const [what, changes, comesTo] of HARMFUL) {
    if (typeof comesTo === 'string') { gone++; await refused({ ...harm(changes, robin), id: ID }, /^Error: This design can't be used: (?!its id).{8,}\.$/, what); }
  }
  assert.ok(gone > 10);
  const loop = { ...robin }; loop.body = { ...loop.body, loop };
  let deep = []; for (let i = 0; i < 1e5; i++) deep = [deep];
  await refused(loop, /no file can hold it/, 'in a circle');
  await refused({ ...robin, deep }, /no file can hold it/, 'deep');
  await refused({ ...robin, about: 'x'.repeat(300000) }, /more than 256 kB/, 'long');
  await refused({ ...robin, more: Array(1e6).fill(0) }, /more than 256 kB/, 'many');
  // Thirty steps down, each holding the next twice: small here, and a billion times the last one in a file.
  let shared = { x: 1 };
  for (let k = 0; k < 30; k++) shared = { a: shared, b: shared };
  const began = performance.now();
  await refused({ ...robin, shared }, /more than 256 kB/, 'one part many times over');
  assert.ok(performance.now() - began < 2000, 'told without writing it out');
  assert.deepEqual([live.changes, live.errors], [[], []]);

  // As a page would have it from a text: a prototype, code and markup in it stay words, or are left out.
  const text = JSON.stringify({ ...robin, name: '<img src=x onerror=a()>', about: '</script><script>a()</script>', run: 'a()' })
    .replace('{', '{"__proto__":{"polluted":true},"constructor":{"prototype":{"polluted":true}},').replace('"travel":[', '"travel":["../../runtime/clock","__proto__",');
  assert.equal(await made.add(JSON.parse(text)), true);
  const { design: here } = live.all[ID];
  assert.deepEqual([{}.polluted, here.polluted, here.run, Object.hasOwn(here, '__proto__'), here.moves.travel], [undefined, undefined, undefined, false, FULL.moves.travel]);
  assert.equal(here.name, '<img src=x onerror=a()>', 'a name is any text: whoever shows it writes it as text');
});

test('what is given is copied: the page changing it afterwards changes nothing', async () => {
  const { made } = await page(), mine = structuredClone(robin);
  await made.add(mine);
  mine.name = 'Changed'; mine.body.art[0] = 'KKKK';
  assert.deepEqual([live.all[ID].design.name, live.all[ID].design.body.art[0]], ['Robin', FULL.body.art[0]]);
});

test('a companion from a player skin gets its plan\'s moves, and what its looks need is brought first', async () => {
  const { made, paints } = await page(), { design: skin } = await openSkin(await encodePng(TEST_SKINS.gardener.draw()));
  await assert.rejects(made.add({ ...skin, id: ID, name: 'Mia', body: { ...skin.body, gap: 1 } }), /it isn't one that was made with Companions/);
  assert.equal(await made.add({ ...skin, id: ID, name: 'Mia' }), true);
  assert.deepEqual([paints.length, live.all[ID].design.moves.sleep, !!ability('playerfort')], [1, 'playerfort', true]);
  live.runtime.setOnScreen(ID, true);
  await live.step(60);
  assert.deepEqual([live.cast.length, live.errors], [2, []]);
});

test('a start knows those given before it, also one still being looked at; one it missed comes right after it', async () => {
  let runtime = null, started, starting = null;
  const made = createMade({ runtime: () => runtime, starting: () => starting, paint: null });
  const before = made.add(robin), bad = made.add({ ...plain(), id: OTHER, body: {} });
  bad.catch(() => {});
  const known = await made.designs();
  assert.deepEqual(Object.keys(known), [ID]);
  await assert.rejects(bad, /drawing/);
  assert.equal(await before, true);

  // A start on its way that has asked already: what comes now is added once it runs, and what is taken away goes then.
  starting = new Promise(resolve => { started = resolve; });
  let there = false;
  const late = made.add({ ...plain({ name: 'Late' }), id: OTHER }).then(on => { there = on; }), off = made.remove(ID);
  await new Promise(resolve => setTimeout(resolve, 20));
  assert.equal(there, false);
  live = await startLive({ designs: { bit: design('bit'), ...known }, options: { ...calm, companions: ['bit'] } });
  runtime = live.runtime; started();
  await Promise.all([late, off]);
  assert.deepEqual([there, listed()], [true, ['bit', OTHER]]);
});

test('one taken away while it is on its way does not come', async () => {
  const { made } = await page(), coming = made.add(robin);
  await made.remove(ID);
  assert.equal(await coming, false);
  assert.deepEqual([listed(), live.changes], [['bit'], []]);
  // Given again at once, it is the newer one.
  const first = made.add(robin), off = made.remove(ID), second = made.add({ ...robin, name: 'Second' });
  assert.deepEqual(await Promise.all([first, off, second]), [false, undefined, true]);
  assert.equal(live.all[ID].design.name, 'Second');
});
