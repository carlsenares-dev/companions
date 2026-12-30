// A person's own companions: making, changing, deleting them and bringing them back (maker/companions.js), and
// what is kept coming into a runtime (runtime/made.js), with a host and a runtime that fail when asked.
// node --test tools/made-companions.test.mjs
import test, { afterEach, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import './lib/files-from-others.mjs';
import { readFileSync } from 'node:fs';
import { startLive, design } from './live-runtime.mjs';
import { createKept } from '../preview/kept.js';
import { applyPlan, PLANS } from '../engine/plans.js';
import { isMadeId, newMadeId, readMade, withId, writeMade } from '../engine/made-file.js';
import { writeAnimation, writeSkin } from '../engine/own-file.js';
import { createMade, nameFromFile } from '../maker/companions.js';
import { createDrafts } from '../maker/drafts.js';
import { begun, changeColor, paint } from '../maker/source.js';
import { drawing } from './lib/drawn-sources.mjs';
import { build } from '../maker/plans/free.js';
import { encodePng, openSkin, reopenSkin } from '../maker/skin/index.js';
import { bindMade } from '../runtime/made.js';
import { STRINGS } from '../ui/strings.js';
import { ANIMATION, SKIN } from './lib/own-files.mjs';
import { TEST_SKINS } from './skin/test-skins.mjs';

const pngs = {};
for (const name of ['gardener', 'keeper', 'courier']) pngs[name] = await encodePng(TEST_SKINS[name].draw());
const signed = TEST_SKINS.keeper.draw();                       // a skin with something painted beside it: it may not be one
for (let y = 0; y < 8; y++) for (const x of [0, 1, 2, 3, 4, 5, 6, 7, 24, 25, 26, 27, 28, 29, 30, 31]) signed.data.set([200, 30, (x * y * 7) % 255, 255], (y * 64 + x) * 4);
const unsure = await encodePng(signed);

const BIT = { designs: { bit: design('bit') }, options: { alive: false, gatherings: 'never', companions: ['bit'] } };
let live, host, made, fails, calls, running = true;
beforeEach(async () => {
  live = await startLive(BIT);
  running = true;
  (async () => { while (running) await live.step(); })();
  fails = {}; calls = [];
  const kept = createKept({ setOnScreen: (id, on) => live.runtime.setOnScreen(id, on) });
  // fails[name]: a number of times to fail, or a function(…arguments) that says whether to. waits[name]: a promise to
  // wait for before it's done.
  const failing = (of, name) => async (...args) => {
    calls.push([name, ...args]);
    await host.waits[name];
    if (typeof fails[name] === 'function' ? fails[name](...args) : fails[name]-- > 0) throw Object.assign(new Error(`${name} fails`), { code: fails.code ?? 'write-failed' });
    return of[name](...args);
  };
  host = { ...kept, kept, waits: {} };
  for (const name of ['save', 'remove', 'restore', 'setOnScreen']) host[name] = failing(kept, name);
  made = createMade({ runtime: live.runtime, host });
  await made.ready;
});
afterEach(async () => { running = false; await live.stop(); });

const files = async () => Object.fromEntries((await host.kept.list()).files.map(({ id, text }) => [id, text]));
// Kept by somebody else, on whatever is kept now.
const keep = async (id, text) => host.kept.save(id, text, (await host.kept.list()).files.find(file => file.id === id)?.rev ?? 0);
const kept = async id => readMade((await files())[id], { id, source: true });
const ids = () => Object.keys(live.all).filter(isMadeId);
const isOn = id => live.cast.some(me => me.design.id === id);
const instead = (name, fn) => { const own = live.runtime[name]; live.runtime[name] = (...args) => fn((...a) => own(...a), ...args); return () => { live.runtime[name] = own; }; };
async function add(name = 'gardener', file = `${name}.png`) {
  const answer = await made.addSkin(pngs[name], file);
  assert.ok(answer.id, JSON.stringify(answer));
  return answer.id;
}
function refused(answer, code) {
  assert.equal(answer.refused?.code, code, JSON.stringify(answer));
  assert.equal(answer.refused.text, STRINGS[`made.no.${code}`]);
}
// Somebody else does this once the page has asked the host for `name`, and before that is done.
const justBefore = (name, fn) => Object.defineProperty(host.waits, name, { configurable: true, get() { delete host.waits[name]; return fn(); } });
// The same companion with another name, kept by somebody else.
async function elsewhere(id, name) {
  const { design, source } = readMade((await files())[id], { id, source: true });
  await keep(id, writeMade({ design: { ...design, name }, source }));
}
const nameOf = id => live.all[id]?.design.name;
const same = (a, b) => assert.equal(writeMade({ design: a }), writeMade({ design: b }));

// ---------- a new one ----------
test('a skin becomes a companion that is kept, shown and on screen', async () => {
  const answer = await made.addSkin(pngs.gardener, 'Nova_the-Great.png');
  assert.deepEqual(Object.keys(answer).sort(), ['id', 'onScreen']);
  assert.ok(isMadeId(answer.id) && answer.onScreen && isOn(answer.id));
  const { design, source } = await kept(answer.id);
  assert.equal(design.name, 'Nova the Great');
  assert.equal(design.group, 'Yours');
  same(live.all[answer.id].design, applyPlan(design));
  assert.ok(made.isMade(answer.id) && !made.isMade('bit'));
  const got = made.get(answer.id);
  assert.deepEqual(got.source, source);
  assert.equal(got.locked, false);
  assert.ok(['found', 'unsure', 'none'].includes(got.notes.eyes));
  assert.equal(made.get('bit'), null);
});

test('its moves, armor and blocks come from the plan at every start, and none of that is in its file', async () => {
  const { moves, clothes, blocks, items, fight } = PLANS.player.adds, id = await add();
  const fromPlan = () => { const { design } = live.all[id]; assert.deepEqual([design.moves, design.clothes, design.blocks, design.items, design.fight], [moves, clothes, blocks, items, fight]); };
  fromPlan();
  live.runtime.setCompanion(id, { outfit: { body: 'moonarmor' }, block: 'linen' });
  await made.change(id, { name: 'Ada' });
  const text = (await files())[id], names = Object.values(moves).flat().filter(name => name.startsWith('player'));
  assert.ok(names.length > 15);
  for (const name of [...names, ...Object.keys(clothes), ...Object.keys(blocks), 'moves', 'clothes', 'blocks']) assert.ok(!text.includes(`"${name}"`), name);
  // The next start: another runtime, the same files.
  running = false;
  await live.stop();
  live = await startLive(BIT);
  running = true;
  (async () => { while (running) await live.step(); })();
  await bindMade(live.runtime, host).ready;
  assert.equal(live.all[id].design.name, 'Ada');
  fromPlan();
});

test('files that are not skins are refused in words, and nothing is left of them', async () => {
  refused(await made.addSkin(new TextEncoder().encode('hello'), 'notes.txt'), 'not-png');
  refused(await made.addSkin(new Uint8Array(0), 'empty.png'), 'not-png');
  refused(await made.addSkin(new Uint8Array(made.maxBytes + 1), 'film.mov'), 'too-big');
  refused(await made.addSkin(pngs.gardener.slice(0, 200), 'half.png'), 'damaged');
  refused(await made.addSkin(await encodePng({ width: 64, height: 64, data: new Uint8ClampedArray(64 * 64 * 4).fill(180) }), 'photo.png'), 'not-skin');
  refused(await made.addSkin(await encodePng({ width: 40, height: 30, data: new Uint8ClampedArray(4800).fill(9) }), 'photo.png'), 'size');
  assert.deepEqual(ids(), []);
  assert.deepEqual(calls, []);
});

test('one that may not be a skin is asked about first', async () => {
  const answer = await made.addSkin(unsure, 'photo.png');
  assert.ok(answer.unsure, JSON.stringify(answer));
  assert.deepEqual([ids(), calls], [[], []]);
  const yes = await made.addSkin(unsure, 'photo.png', { confirmed: true });
  assert.ok(yes.onScreen && isOn(yes.id));
});

test('when it can not be shown, nothing is kept', async () => {
  for (const how of [async () => { throw new Error('no'); }, async () => false]) {
    const back = instead('addDesign', how);
    refused(await made.addSkin(pngs.gardener, 'nova.png'), 'not-shown');
    back();
  }
  assert.deepEqual([ids(), await files(), calls], [[], {}, []]);
  await add();
});

test('when it can not be saved, it goes away again', async () => {
  fails.save = 1;
  refused(await made.addSkin(pngs.gardener, 'nova.png'), 'write-failed');
  assert.deepEqual([ids(), await files()], [[], {}]);
  fails = { save: 1, code: 'something-new' };
  refused(await made.addSkin(pngs.gardener, 'nova.png'), 'not-saved');
  assert.deepEqual([ids(), await files()], [[], {}]);
});

test('when only putting it on screen fails, it is there but off', async () => {
  fails.setOnScreen = 1;
  const { id, onScreen } = await made.addSkin(pngs.gardener, 'nova.png');
  assert.equal(onScreen, false);
  assert.ok(live.all[id] && !isOn(id) && (await files())[id]);
  assert.deepEqual(await made.setOnScreen(id, true), { id, onScreen: true });
  assert.ok(isOn(id));
  fails.setOnScreen = 1;
  refused(await made.setOnScreen(id, false), 'not-on-screen');
  assert.ok(isOn(id));
});

test('put on screen by a host that can not save it: the answer says that it is there', async () => {
  const back = instead('setOnScreen', (own, id, on) => { own(id, on); throw Object.assign(new Error('no room'), { code: 'list-not-saved' }); });
  const { id, ...rest } = await made.addSkin(pngs.gardener, 'nova.png');
  assert.deepEqual(rest, { onScreen: true, unsaved: true });
  refused(await made.setOnScreen(id, true), 'on-not-saved');
  const { rev } = await made.remove(id);
  assert.deepEqual(await made.restore(id, rev), { id, onScreen: true, unsaved: true });
  refused(await made.setOnScreen(id, false), 'not-on-screen');
  back();
  assert.deepEqual(await made.setOnScreen(id, true), { id, onScreen: true });
});

test('one that somebody else took off, or put on, before the answer came stays like that here', async () => {
  const id = await add(), own = host.setOnScreen;
  for (const on of [true, false]) {
    live.runtime.setOnScreen(id, !on);
    host.setOnScreen = async (one, asked) => { await own(one, asked); live.runtime.setOnScreen(one, !asked); return !asked; };
    assert.deepEqual(await made.setOnScreen(id, on), { id, onScreen: !on });
    assert.equal(isOn(id), !on);
  }
  const { rev } = await made.remove(id);
  assert.deepEqual(await made.restore(id, rev), { id, onScreen: false }, 'also when it was brought back');
  // One that only an error took off here comes back when a person switches it on.
  host.setOnScreen = async () => true;
  assert.deepEqual([await made.setOnScreen(id, true), isOn(id)], [{ id, onScreen: true }, true]);
});

test('two files at once are two companions', async () => {
  const [a, b] = await Promise.all([made.addSkin(pngs.gardener, 'skin.png'), made.addSkin(pngs.gardener, 'skin.png')]);
  assert.notEqual(a.id, b.id);
  assert.ok(isOn(a.id) && isOn(b.id));
  assert.deepEqual([a, b].map(({ id }) => live.all[id].design.name).sort(), ['My skin', 'My skin 2']);
});

test('fifty at most, also when several come at once', async () => {
  const { design } = await openSkin(pngs.keeper);
  for (let i = 0; i < 48; i++) { const id = newMadeId(); await keep(id, writeMade({ design: { ...design, id, name: `n${i}` } })); }
  assert.ok(await live.until(() => ids().length === 48));
  const answers = await Promise.all([0, 1, 2].map(() => made.addSkin(pngs.gardener, 'nova.png')));
  assert.equal(answers.filter(a => a.id).length, 2);
  refused(answers.find(a => a.refused), 'too-many');
  refused(await made.addSkin(pngs.gardener, 'nova.png'), 'too-many');
  assert.equal(ids().length, 50);
  const { id } = answers.find(a => a.id);
  const { rev } = await made.remove(id);
  await add();
  refused(await made.addSkin(pngs.gardener, 'nova.png'), 'too-many');
  assert.equal((await made.restore(id, rev)).id, id, 'an Undo is not one more: only the limit of the files is in its way');
});

test('every reason a skin is refused for has its words in the menu', () => {
  const codes = ['too-big', 'not-png', 'size', 'damaged', 'too-old', 'not-skin'];
  for (const code of codes) assert.ok(STRINGS[`made.no.${code}`], code);
});

test('a valid skin opened without compression streams gets the macOS requirement', async () => {
  const { CompressionStream, DecompressionStream } = globalThis;
  delete globalThis.CompressionStream;
  delete globalThis.DecompressionStream;
  try {
    const answer = await made.addSkin(pngs.gardener, 'nova.png');
    assert.deepEqual(answer.refused, { code: 'too-old', text: `${STRINGS['made.no.too-old']} (macOS 13.3+)` });
  } finally { Object.assign(globalThis, { CompressionStream, DecompressionStream }); }
});

test('names from files', () => {
  const names = { 'nova.png': 'nova', 'Nova_the-Great.PNG': 'Nova the Great', 'Nova (2).png': 'Nova', 'Dr. Nova.png': 'Dr. Nova', 'skin.png': '', 'my_skin (3).png': '', 'download.png': '',
    '64x64.png': '', '8f3a22c19bd04411a2c1.png': '', '3f2504e0-4f89-11d3-9a0c-0305e82c3301.png': '', 'aGVsbG8gd29ybGQxMjM0NTY3ODkw.png': '', '': '', '....png': '',
    'مرحبا.png': 'مرحبا', '🐸.png': '🐸', 'Zoë.png': 'Zoë' };
  for (const [file, name] of Object.entries(names)) assert.equal(nameFromFile(file), name, file);
  assert.equal(nameFromFile(undefined), '');
  assert.ok([...nameFromFile('long name '.repeat(30) + '.png')].length <= 40);
  assert.ok(!/[\u202a-\u202e\u2066-\u2069\n]/.test(nameFromFile('ab\u202ecd\n.png')), 'nothing that turns text around');
});

// ---------- changes ----------
test('its name, its eyes and its arms change, and everything else stays', async () => {
  const id = await add();
  live.runtime.setCompanion(id, { outfit: { head: 'tophat' }, size: 1 });
  const before = live.all[id];
  assert.deepEqual(await made.change(id, { name: '  Ada\u202e  ' }), { id });
  assert.notEqual(live.all[id], before);
  assert.equal(live.all[id].design.name, 'Ada');
  assert.deepEqual(await made.change(id, { eyes: { c: 1, r: 4, w: 2, h: 1 }, arms: 'slim' }), { id });
  const { design, source } = await kept(id);
  assert.deepEqual([design.name, source.eyes, source.arms], ['Ada', { c: 1, r: 4, w: 2, h: 1 }, 'slim']);
  same(live.all[id].design, applyPlan(design));
  assert.ok(isOn(id));
  assert.equal(live.runtime.getCompanion(id).outfit.head, 'tophat');
  await made.change(id, { eyes: 'none' });
  assert.equal(made.get(id).notes.eyes, 'none');
  assert.equal(made.get(id).source.arms, 'slim', 'what was not named stays');
});

test('a name that is empty, and what changes nothing, saves nothing', async () => {
  const id = await add();
  calls = [];
  for (const what of [{ name: '   ' }, { name: 'gardener' }, { arms: 'auto' }, {}]) assert.deepEqual(await made.change(id, what), { id });
  assert.deepEqual(calls, []);
  assert.equal(live.all[id].design.name, 'gardener');
});

test('names of every kind stay text', async () => {
  const id = await add();
  for (const name of ['<b onclick="x">Bo</b>', 'مرحبا', '🐸'.repeat(20), 'x'.repeat(500)]) {
    assert.deepEqual(await made.change(id, { name }), { id });
    const { design } = await kept(id);
    assert.ok(design.name && [...design.name].length <= 40 && name.startsWith(design.name), design.name);
  }
});

test('what somebody colored on it and its animations stay through every change of its name, eyes and arms, and a new start', async () => {
  const id = await add('courier'), { source } = await kept(id), play = { ...ANIMATION.play, id: 'my-000000000002' };
  const added = { colors: { a: '#ff5fa2', k: '#1c2b24', b: '#ffe08a' }, follows: { a: { part: 'body', color: '#000000' } }, painted: { front: { head: ['aaaaaaaa', ...Array(7).fill('........')] }, left: { arm: ['b.', '..', '..', '..', '.b'] } }, plays: [play], picks: { attack: play.id, idle: [play.id] } };
  const opened = await reopenSkin(source, added);
  await keep(id, writeMade({ design: { ...(await kept(id)).design, ...opened.design }, source: opened.source }));
  assert.ok(await live.until(() => live.all[id].design.body.ink));
  for (const what of [{ name: 'Ada' }, { eyes: 'none' }, { arms: 'slim' }, { eyes: { c: 1, r: 4, w: 2, h: 1 }, arms: 'wide' }]) {
    assert.deepEqual(await made.change(id, what), { id });
    const now = await kept(id);
    for (const [field, value] of Object.entries(added)) assert.deepEqual(now.source[field], value, `${field} after ${JSON.stringify(what)}`);
    assert.ok(now.design.body.ink.drawings.front[0] === 'aaaaaaaa' && now.design.body.ink.drawings.leftArm[4] === '.b');
    same(live.all[id].design, applyPlan(now.design));
  }
  for (const png of [pngs.courier, pngs.keeper]) {
    assert.deepEqual(await made.useFile(id, png), { id });
    const now = readMade((await made.saveFile(id)).text, { id, source: true });
    assert.equal(now.source.skin, (await openSkin(png)).source.skin);
    for (const [field, value] of Object.entries(added)) assert.deepEqual(now.source[field], value, field);
    assert.equal(now.design.body.ink.drawings.front[0], 'aaaaaaaa');
  }
  // After a start its picture is looked at again, with all of it.
  const again = createMade({ runtime: live.runtime, host });
  await again.ready;
  for (const [field, value] of Object.entries(added)) assert.deepEqual(again.get(id).source[field], value);
  assert.ok(await live.until(() => again.get(id, { picture: true }).notes));
});

test('another file cannot take away paint that is only in the finished figure', async () => {
  const id = await add(), { design } = await openSkin(pngs.courier, {
    colors: { a: '#ff5fa2' }, painted: { front: { head: Array(8).fill('aaaaaaaa') } },
  });
  const text = writeMade({ design: { ...design, id, name: 'Kim' } });
  await keep(id, text);
  assert.ok(await live.until(() => live.all[id].design.body.ink));
  refused(await made.useFile(id, pngs.keeper), 'not-saved');
  assert.equal((await files())[id], text);
});

test('another file: its name, hat and size stay, its eyes and arms are looked for again', async () => {
  const id = await add();
  live.runtime.setCompanion(id, { outfit: { head: 'tophat' } });
  await made.change(id, { name: 'Ada', arms: 'slim', eyes: 'none' });
  assert.deepEqual(await made.useFile(id, pngs.courier), { id });
  const { design, source } = await kept(id);
  assert.deepEqual([design.name, source.eyes, source.arms], ['Ada', 'auto', 'auto']);
  const direct = await openSkin(pngs.courier);
  assert.equal(source.skin, direct.source.skin);
  assert.equal(live.runtime.getCompanion(id).outfit.head, 'tophat');
  refused(await made.useFile(id, new Uint8Array(10)), 'not-png');
  assert.ok((await made.useFile(id, unsure)).unsure);
  assert.equal((await kept(id)).source.skin, direct.source.skin);
  assert.deepEqual(await made.useFile(id, unsure, { confirmed: true }), { id });
});

test('a change that can not be saved leaves it as it was', async () => {
  const id = await add(), text = (await files())[id], before = live.all[id];
  fails.save = 1;
  refused(await made.change(id, { name: 'Ada' }), 'write-failed');
  assert.equal((await files())[id], text);
  assert.equal(live.all[id], before);
});

test('a change that can not be shown is taken back in its file too', async () => {
  const id = await add(), text = (await files())[id];
  for (const how of [async () => { throw new Error('no'); }, async () => false]) {
    const back = instead('replaceDesign', how);
    refused(await made.change(id, { eyes: 'none' }), 'not-shown');
    back();
    assert.equal((await files())[id], text);
    assert.equal(made.get(id).source.eyes, 'auto');
    same(live.all[id].design, applyPlan((await kept(id)).design));
    assert.ok(isOn(id));
  }
});

test('when it can not be taken back either, the answer says what is kept', async () => {
  const id = await add();
  let saves = 0;
  fails.save = () => ++saves === 2;
  const back = instead('replaceDesign', async () => { throw new Error('no'); });
  const answer = await made.change(id, { eyes: 'none' });
  back();
  refused(answer, 'half');
  assert.equal(answer.kept, 'new');
  assert.equal((await kept(id)).source.eyes, 'none');
  assert.deepEqual(await made.useFile(id, pngs.courier), { id });
  same(live.all[id].design, applyPlan((await kept(id)).design));
});

test('one that an error took off the screen gets another try with another file', async () => {
  const id = await add();
  live.all[id].pose = null;                                    // the next frame fails
  assert.ok(await live.until(() => live.failed().some(c => c.id === id)));
  assert.ok(!isOn(id));
  assert.deepEqual(await made.useFile(id, pngs.courier), { id });
  assert.ok(isOn(id));
});

test('changes come in the order they were asked for', async () => {
  const id = await add();
  calls = [];
  const answers = await Promise.all([made.change(id, { name: 'One' }), made.useFile(id, pngs.courier), made.change(id, { arms: 'slim' }), made.change(id, { name: 'Two' })]);
  assert.deepEqual(answers, [{ id }, { id }, { id }, { id }]);
  const { design, source } = await kept(id);
  assert.deepEqual([design.name, source.arms], ['Two', 'slim']);
  assert.equal(source.skin, (await openSkin(pngs.courier)).source.skin);
  same(live.all[id].design, applyPlan(design));
});

// ---------- another file takes the place of the one that was seen, and of no other ----------
const skinOf = async name => (await openSkin(pngs[name])).source.skin;

test('two other files at once: the second one was chosen for a picture that is gone by then', async () => {
  const id = await add(), [first, second] = await Promise.all([made.useFile(id, pngs.courier), made.useFile(id, pngs.keeper)]);
  assert.deepEqual(first, { id });
  refused(second, 'changed');
  assert.equal((await kept(id)).source.skin, await skinOf('courier'));
  assert.deepEqual(await made.useFile(id, pngs.keeper), { id });
  assert.equal((await kept(id)).source.skin, await skinOf('keeper'));
  same(live.all[id].design, applyPlan((await kept(id)).design));
});

test('another file: a picture somebody else put there meanwhile stays, also through the question whether it is a skin', async () => {
  const id = await add(), { source, rev } = made.get(id), on = { source, rev }, other = await openSkin(pngs.courier);
  // Another name isn't another picture.
  await elsewhere(id, 'Ada');
  assert.equal((await made.useFile(id, unsure, { on })).unsure.code, 'unsure');
  assert.deepEqual(await made.useFile(id, unsure, { confirmed: true, on }), { id });
  assert.deepEqual([(await kept(id)).design.name, (await kept(id)).source.skin !== source.skin], ['Ada', true]);
  // Its own one now is another than the one that was seen; and one somebody else chose is too, whether this page has heard of it or not.
  for (const heard of [true, false]) {
    const seen = made.get(id);
    const write = () => keep(id, writeMade({ design: { ...other.design, id, name: 'Kim' }, source: other.source }));
    if (heard) await write(); else justBefore('save', write);
    calls = [];
    for (const confirmed of heard ? [false, true] : [true, false]) refused(await made.useFile(id, unsure, { confirmed, on: seen }), 'changed');
    assert.equal(calls.filter(([name]) => name === 'save').length, heard ? 0 : 1);
    assert.deepEqual([(await kept(id)).design.name, (await kept(id)).source.skin], ['Kim', other.source.skin]);
    // As it is now it goes through.
    assert.deepEqual(await made.useFile(id, pngs.keeper, { on: made.get(id) }), { id });
    assert.deepEqual([(await kept(id)).design.name, (await kept(id)).source.skin], ['Kim', await skinOf('keeper')]);
  }
});

test('another file for one without a picture: its number counts', async () => {
  const id = await add(), { design } = await kept(id), bare = () => keep(id, writeMade({ design }));
  await bare();
  const seen = made.get(id);
  assert.equal(seen.source, null);
  await elsewhere(id, 'Ada');
  refused(await made.useFile(id, pngs.courier, { on: seen }), 'changed');
  assert.equal((await kept(id)).source, null);
  assert.deepEqual(await made.useFile(id, pngs.courier, { on: made.get(id) }), { id });
  // One that has a picture by now isn't the one without it.
  await bare();
  const without = made.get(id);
  await made.useFile(id, pngs.keeper);
  refused(await made.useFile(id, pngs.courier, { on: without }), 'changed');
  refused(await made.useFile(id, pngs.courier, { on: null }), 'changed');
  assert.equal((await kept(id)).source.skin, await skinOf('keeper'));
});

// ---------- what is there by now can't be read ----------
const LATER = '{"format":"companion","version":2}';

test('a change is never built on what can not be read here, whenever that is noticed', async () => {
  for (const [name, text] of [['newer', LATER], ['refused', '{"format":"companion","version":1}']]) for (const heard of [true, false]) {
    const id = await add(), before = await kept(id), write = () => keep(id, text);
    if (heard) await write(); else justBefore('save', write);
    calls = [];
    for (const answer of [await made.change(id, { name: 'Ada' }), await made.change(id, { arms: 'slim' }), await made.useFile(id, pngs.courier)]) refused(answer, 'newer');
    // It was tried once at most, on the number that was known then, and never on the new one.
    assert.equal(calls.filter(([did]) => did === 'save').length, heard ? 0 : 1, name);
    assert.equal((await files())[id], text);
    assert.deepEqual([nameOf(id), made.get(id).locked, made.get(id).source], [before.design.name, true, before.source], 'it goes on as it was');
  }
});

test('a damaged one is written anew, from what is shown, on its newest number', async () => {
  for (const heard of [true, false]) {
    const id = await add(), { rev } = made.get(id), write = () => keep(id, '{ broken');
    if (heard) await write(); else justBefore('save', write);
    calls = [];
    assert.deepEqual(await made.change(id, { name: 'Ada' }), { id });
    const saves = calls.filter(([did]) => did === 'save');
    assert.equal(saves.length, heard ? 1 : 2);
    assert.ok(saves.at(-1)[3] > rev);
    assert.deepEqual([(await kept(id)).design.name, nameOf(id), bindMade(live.runtime, host).problems()], ['Ada', 'Ada', []]);
  }
});

test('deleting one whose place something else has: it is gone, without an Undo, and the other file is untouched', async () => {
  const others = [writeSkin(SKIN), writeAnimation(ANIMATION), '{"format":"companion-song","version":3}'];
  for (const text of others) for (const heard of [true, false]) {
    const id = await add(), other = text.includes('song') ? text : withId(text, id);
    if (heard) await keep(id, other); else justBefore('remove', () => keep(id, other));
    const answer = await made.remove(id);
    refused(answer, 'gone');
    assert.deepEqual(Object.keys(answer), ['refused']);
    await bindMade(live.runtime, host).settled(id);
    assert.deepEqual([(await files())[id], made.isMade(id), live.all[id]], [other, false, undefined]);
    refused(await made.restore(id, 0), 'gone');
  }
  // Only changed: it's still there, and the next try deletes what is seen by then.
  const id = await add();
  justBefore('remove', () => elsewhere(id, 'Ada'));
  refused(await made.remove(id), 'not-deleted');
  const { rev } = await made.remove(id);
  assert.equal((await made.restore(id, rev)).id, id);
  assert.equal(nameOf(id), 'Ada');
});

test('a file from a newer version runs, and is never written over', async () => {
  const { design, source } = await openSkin(pngs.keeper), id = newMadeId();
  const text = JSON.stringify({ ...JSON.parse(writeMade({ design: { ...design, id, name: 'New' }, source })), mood: 'happy' });
  await keep(id, text);
  assert.ok(await live.until(() => live.all[id]));
  assert.equal(made.get(id).locked, true);
  for (const answer of [await made.change(id, { name: 'Ada' }), await made.useFile(id, pngs.courier)]) refused(answer, 'newer');
  assert.equal((await files())[id], text);
  const { rev } = await made.remove(id);
  assert.ok((await made.restore(id, rev)).id);
  assert.equal((await files())[id], text);
});

test('one without its picture can be renamed, but not redrawn until it gets one', async () => {
  const { design } = await openSkin(pngs.keeper), id = newMadeId();
  await keep(id, writeMade({ design: { ...design, id, name: 'Kim' } }));
  assert.ok(await live.until(() => live.all[id]));
  assert.deepEqual(made.get(id), { source: null, notes: null, locked: false, rev: bindMade(live.runtime, host).rev(id) });
  assert.deepEqual(await made.change(id, { name: 'Ada' }), { id });
  refused(await made.change(id, { arms: 'slim' }), 'no-picture');
  assert.deepEqual(await made.useFile(id, pngs.courier), { id });
  assert.ok(made.get(id).source);
});

const rectangle = (w, h, margin = 0) => begun(drawing(Array(h).fill('.'.repeat(margin) + 'B'.repeat(w) + '.'.repeat(margin))));
const drawn = source => ({ source, design: build(source).design, name: 'Blue' });

test('only a new picture over 28 squares on either side starts one size smaller', async t => {
  const drafts = createDrafts({ host, made });
  t.after(drafts.stop);
  for (const [source, fromPicture, size] of [
    [rectangle(36, 16), true, -1], [rectangle(24, 24), true, 0],
    [rectangle(16, 29), true, -1], [rectangle(28, 12, 4), true, 0],
    [rectangle(40, 40), false, 0],
  ]) {
    const id = newMadeId();
    assert.equal((await drafts.use(id, { ...drawn(source), fromPicture })).became, 'kept');
    assert.equal(live.runtime.getCompanion(id).size, size);
    assert.doesNotMatch((await files())[id], /fromPicture/);
  }
});

test('a picture left unfinished gets its size at first use, then edits and copies keep the chosen size', async t => {
  const id = newMadeId(), first = createDrafts({ host, made });
  first.keep(id, rectangle(24, 24), 'Blue', { fromPicture: true });
  await first.flush();
  first.stop();
  assert.equal(live.saved.has('companion.' + id), false);
  const drafts = createDrafts({ host, made });
  t.after(drafts.stop);
  assert.equal((await drafts.open(id)).from, 'draft');
  const source = rectangle(36, 24);
  await drafts.use(id, drawn(source));
  assert.equal(JSON.parse(live.saved.get('companion.' + id)).size, -1);
  live.runtime.setCompanion(id, { size: 1 });
  assert.equal((await drafts.use(id, drawn(changeColor(source, 'B', '#aa5566')))).became, 'kept');
  assert.equal(live.runtime.getCompanion(id).size, 1);
  const copy = await made.takeIn((await files())[id], { how: 'both', like: id });
  assert.equal(live.runtime.getCompanion(copy.id).size, 1);
});

test('a picture does not replace a size already stored for its id', async t => {
  const drafts = createDrafts({ host, made }), id = newMadeId();
  t.after(drafts.stop);
  live.saved.set('companion.' + id, JSON.stringify({ size: 2 }));
  await drafts.use(id, { ...drawn(rectangle(36, 24)), fromPicture: true });
  assert.equal(live.runtime.getCompanion(id).size, 2);
});

test('Use it keeps a color choice through a change of shade but never gives it to a new color with the same letter', async t => {
  const drafts = createDrafts({ host, made }), id = 'my-000000000001', { runtime } = live;
  t.after(drafts.stop);
  const use = source => drafts.use(id, { source, design: build(source, { name: 'Pebble' }).design, name: 'Pebble' });
  const first = begun(drawing(['AAAAAA', 'ABAAAA', 'AAAAAA', 'AAAAAA', 'AAAAAA', 'AAAAAA']));
  assert.equal((await use(first)).became, 'kept');
  runtime.setCompanion(id, { skin: 'gold', paint: { A: true, B: false } });
  const shade = changeColor(first, 'B', '#aa5566');
  assert.equal((await use(shade)).became, 'kept');
  assert.deepEqual(runtime.getCompanion(id).paint, { A: true, B: false });
  const erased = paint(shade, 'front', [[1, 1]], null), next = paint(erased, 'front', [[4, 4]], '#57ab56');
  assert.equal(next.front.art[4][4], 'B');
  assert.notEqual(next.names.B, first.names.B);
  assert.equal((await use(next)).became, 'kept');
  assert.deepEqual(runtime.getCompanion(id).paint, { A: true });
  assert.deepEqual(JSON.parse(live.saved.get(`companion.${id}`)).paint, { A: true });
});

test('one that was drawn comes on screen, keeps its drawing when it gets a name, and no skin changes it', async () => {
  const source = JSON.parse(readFileSync(new URL('./maker/bit.json', import.meta.url), 'utf8')), id = newMadeId();
  const { design: drawn } = build(source, { name: 'Pebble' });
  await keep(id, writeMade({ design: { ...drawn, id }, source }));
  await bindMade(live.runtime, host).settled(id);
  assert.equal(live.all[id].design.name, 'Pebble');
  assert.deepEqual(made.get(id), { source, notes: null, locked: false, rev: bindMade(live.runtime, host).rev(id) });
  assert.equal((await made.setOnScreen(id, true)).onScreen, true);
  assert.deepEqual(await made.change(id, { name: 'Rock' }), { id });
  assert.deepEqual(await kept(id), { design: { ...drawn, id, name: 'Rock', group: 'Yours' }, source });
  const text = (await files())[id];
  refused(await made.change(id, { eyes: 'none' }), 'failed');
  refused(await made.useFile(id, pngs.keeper), 'failed');
  assert.equal((await files())[id], text);
  const gone = await made.remove(id);
  assert.deepEqual([gone.id, (await made.restore(id, gone.rev)).id], [id, id]);
  assert.deepEqual((await kept(id)).source, source);
});

test('an error in one who hears of a picture that was looked at keeps nobody else from hearing of it', async t => {
  const { design, source } = await openSkin(pngs.keeper), id = newMadeId(), heard = [], said = t.mock.method(console, 'error', () => {});
  await keep(id, writeMade({ design: { ...design, id, name: 'Kim' }, source }));
  assert.ok(await live.until(() => live.all[id]));
  made.on(() => { throw new Error('a page that breaks'); });
  made.on(which => heard.push(which));
  made.get(id, { picture: true });
  assert.ok(await live.until(() => said.mock.callCount()));
  assert.deepEqual([heard, said.mock.calls.map(call => call.arguments[0].message)], [[id], ['a page that breaks']]);
});

test('what its picture says is found again after a start', async () => {
  const { design, source } = await openSkin(pngs.keeper), id = newMadeId(), heard = [];
  await keep(id, writeMade({ design: { ...design, id, name: 'Kim' }, source }));
  assert.ok(await live.until(() => live.all[id]));
  const off = made.on(which => heard.push(which));
  assert.equal(made.get(id, { picture: true }).notes, null);
  assert.ok(await live.until(() => heard.length));
  off();
  assert.deepEqual(heard, [id]);
  assert.deepEqual(made.get(id).notes, (await openSkin(pngs.keeper)).notes);
});

test('only the change controls read a saved player picture, once per version and never when locked', async t => {
  const first = readFileSync(new URL('./skin/saved-1.json', import.meta.url), 'utf8'), { design: { id }, source } = readMade(first, { source: true });
  const decode = globalThis.atob, card = () => made.get(id, { picture: true });
  let reads = 0;
  globalThis.atob = text => { reads++; return decode(text); };
  t.after(() => { globalThis.atob = decode; });
  await keep(id, first);
  await bindMade(live.runtime, host).settled(id);
  assert.equal(made.get(id).notes, null);
  assert.equal(reads, 0);
  card(); card();
  assert.ok(await live.until(() => card().notes));
  assert.equal(reads, 1);
  assert.deepEqual(await made.change(id, { eyes: 'none' }), { id });
  assert.equal(reads, 2, 'only the new choice');
  await keep(id, writeMade({ design: (await kept(id)).design, source: { ...source, by: 2 } }));
  assert.equal(card().locked, true);
  assert.equal(reads, 2);
});

test('a different player in the picture gets the new arms and leaves the saved companion alone', async () => {
  const id = await add(), { design } = await kept(id), { source } = await openSkin(pngs.courier);
  const text = writeMade({ design, source });
  await keep(id, text);
  const next = await made.change(id, { arms: 'slim' });
  assert.ok(next.id && next.id !== id);
  assert.deepEqual((await kept(next.id)).design.body, (await reopenSkin(source, { arms: 'slim' })).design.body);
  assert.equal((await files())[id], text);
});

test('a PNG prefix alone gives no eye controls and another picture starts a new companion', async () => {
  const id = await add(), { design, source } = await kept(id), text = writeMade({ design, source: { ...source, skin: 'iVBORw0KGgo=' } });
  await keep(id, text);
  assert.ok(await live.until(() => made.get(id, { picture: true }).unreadable));
  refused(await made.change(id, { eyes: 'none' }), 'no-picture');
  const next = await made.useFile(id, pngs.keeper);
  assert.ok(next.id && next.id !== id);
  assert.equal((await files())[id], text);
});

// ---------- deleting ----------
test('a delete and its undo bring everything back', async () => {
  const id = await add(), text = (await files())[id];
  live.runtime.setCompanion(id, { outfit: { head: 'tophat' }, does: { 'dance.wave': false } });
  const { rev, ...gone } = await made.remove(id);
  assert.deepEqual([gone, rev], [{ id }, (await host.kept.list()).rev], 'with its number, for the Undo');
  assert.deepEqual([ids(), await files(), made.isMade(id), made.get(id)], [[], {}, false, null]);
  assert.deepEqual(await made.restore(id, rev), { id, onScreen: true });
  assert.equal((await files())[id], text);
  assert.ok(isOn(id));
  assert.equal(live.runtime.getCompanion(id).outfit.head, 'tophat');
  assert.equal(live.runtime.getCompanion(id).does['dance.wave'], false);
});

test('one that was off comes back off', async () => {
  const id = await add();
  await made.setOnScreen(id, false);
  const { rev } = await made.remove(id);
  assert.deepEqual(await made.restore(id, rev), { id, onScreen: false });
  assert.ok(live.all[id] && !isOn(id));
});

test('a delete or an undo that fails', async () => {
  const id = await add();
  fails.remove = 1;
  refused(await made.remove(id), 'not-deleted');
  assert.ok(isOn(id) && (await files())[id]);
  const { rev } = await made.remove(id);
  fails.restore = 1;
  refused(await made.restore(id, rev), 'not-restored');
  assert.deepEqual(ids(), []);
  assert.deepEqual(await made.restore(id, rev), { id, onScreen: true }, 'it can be tried again');
  const again = await made.remove(id);
  fails.setOnScreen = 1;
  assert.deepEqual(await made.restore(id, again.rev), { id, onScreen: false });
});

test('nothing is saved after a delete: a change under way ends first, later ones find nothing', async () => {
  const id = await add();
  let go;
  host.waits.save = new Promise(done => { go = done; });
  calls = [];
  const change = made.change(id, { name: 'Ada' }), gone = made.remove(id), late = made.change(id, { arms: 'slim' });
  await live.until(() => calls.length);
  go();
  const { rev } = await gone;
  assert.deepEqual([await change, await gone], [{ id }, { id, rev }]);
  refused(await late, 'gone');
  const back = made.restore(id, rev), after = made.change(id, { arms: 'wide' });
  assert.equal((await back).id, id);
  assert.deepEqual(await after, { id });
  assert.deepEqual(calls.map(([name]) => name), ['save', 'remove', 'restore', 'setOnScreen', 'save']);
  const { design, source } = await kept(id);
  assert.deepEqual([design.name, source.arms], ['Ada', 'wide']);
});

test('back, only the list of who is on screen was not saved: it is back', async () => {
  const id = await add(), { restore } = host.kept;
  const { rev } = await made.remove(id);
  host.restore = async (...args) => { throw Object.assign(new Error('no room'), { code: 'list-not-saved', now: await restore(...args) }); };
  assert.deepEqual(await made.restore(id, rev), { id, onScreen: true });
  assert.ok(isOn(id) && (await files())[id]);
});

// ---------- what is kept, in another page's runtime ----------
test('files that come, change and go from elsewhere are followed', async () => {
  const { design, source } = await openSkin(pngs.keeper), id = newMadeId(), text = writeMade({ design: { ...design, id, name: 'Kim' }, source });
  await keep(id, text);
  assert.ok(await live.until(() => live.all[id]));
  assert.ok(!isOn(id), 'the host says who is on screen');
  const before = live.all[id];
  live.changes.length = 0;
  await keep(id, text);
  await live.step(5);
  assert.equal(live.all[id], before);
  assert.deepEqual(live.changes, [], 'the same file changes nothing');
  await keep(id, writeMade({ design: { ...design, id, name: 'Ada' }, source }));
  assert.ok(await live.until(() => live.all[id].design.name === 'Ada'));
  await host.kept.remove(id, bindMade(live.runtime, host).rev(id));
  assert.ok(await live.until(() => !live.all[id]));
});

test('at the start, files that can not be used are named and the others come', async () => {
  const { design } = await openSkin(pngs.keeper), [good, late, wrong] = [newMadeId(), newMadeId(), newMadeId()], heard = [];
  const text = (id, name = 'Kim') => writeMade({ design: { ...design, id, name } });
  running = false; await live.stop();
  live = await startLive(BIT);
  running = true; (async () => { while (running) await live.step(); })();
  const bound = bindMade(live.runtime, {
    subscribe: fn => { heard.push(fn); return () => {}; },
    async list() {
      heard[0]({ id: late, rev: 7, text: text(late, 'Newer') });
      return { rev: 6, files: [{ id: 'x', rev: 1, text: 'nonsense' }, { id: 'bit', rev: 2, text: text(good) }, { id: wrong, rev: 3, text: text(good) }, { id: good, rev: 4, text: text(good) }, { id: late, rev: 5, text: text(late, 'Older') }] };
    },
  });
  await bound.ready;
  assert.deepEqual(ids().sort(), [good, late].sort());
  assert.ok(await live.until(() => live.all[late]?.design.name === 'Newer'));
  assert.deepEqual(bound.problems().map(({ id, problem }) => [id, problem]).sort(), [['bit', 'refused'], ['x', 'refused'], [wrong, 'refused']].sort());
  assert.equal(live.all.bit.design.name, BIT.designs.bit.name);
  ['x', 'bit'].forEach((id, i) => heard[0]({ id, rev: 8 + i, text: null }));
  await bound.settled('bit');
  assert.ok(live.all.bit, 'a companion of the app is never touched');
  heard[0]({ id: wrong, rev: 10, text: text(wrong) });
  assert.ok(await live.until(() => live.all[wrong]));
  assert.equal(bound.problems().some(({ id }) => id === wrong), false);
});

test('a file of another kind is no companion: not shown, not counted, and named when it can not be used', async () => {
  const { design, source } = await openSkin(pngs.keeper), bound = bindMade(live.runtime, host), text = id => writeMade({ design: { ...design, id, name: 'Kim' }, source });
  const others = ['companion-skin', 'companion-animation', 'companion-song'].map(format => JSON.stringify({ format, version: 1, design: { ...design, name: 'No' }, for: 'bit' }));
  const named = () => bound.problems().map(({ problem, kind }) => [problem, kind]), unusable = [['refused', 'companion-skin'], ['refused', 'companion-animation'], ['newer', 'companion-song']];
  for (const other of others) await keep(newMadeId(), other);
  assert.deepEqual([ids(), bound.all(), named()], [[], [], unusable]);
  // It can come in the place of a companion, and the other way round.
  const id = await add();
  await keep(id, others[0]);
  await bound.settled(id);
  assert.deepEqual([ids(), made.isMade(id), named()], [[], false, [...unusable, ['refused', 'companion-skin']]]);
  await keep(id, text(id));
  await bound.settled(id);
  assert.deepEqual([ids(), nameOf(id), made.isMade(id), named()], [[id], 'Kim', true, unusable]);
  // None of its text is lost by that: it can be deleted and brought back like any other.
  await keep(id, others[1]);
  const rev = await bound.remove(id);
  assert.equal((await files())[id], undefined);
  await bound.restore(id, rev);
  assert.deepEqual([(await files())[id], named()], [others[1], [...unusable, ['refused', 'companion-animation']]]);
  // What says no kind is damaged, and that is said.
  const broken = newMadeId();
  await keep(broken, '{ "format": "Companion", "version": 1 }');
  assert.deepEqual(bound.problems().at(-1), { id: broken, rev: bound.rev(broken), problem: 'damaged' });
});

test('a file that comes in for another companion is set like that one, as far as it has that, before it is on screen', async () => {
  const old = await add(), skin = newMadeId(), file = (await files())[old], chosen = { size: 2, activity: 'calm', block: 'block:my-000000000001', does: { nap: false }, outfit: { head: 'crown' }, parachute: { color: 'gold', pattern: 'stripes' } };
  live.runtime.setCompanion(old, { ...chosen, skin });         // (a skin of its own, which only that one can have)
  const { worn, skin: wears, ...was } = live.runtime.getCompanion(old);
  assert.deepEqual([worn?.skin, wears, was.size, was.activity, was.outfit.head, was.does], ['original', skin, 2, 'calm', 'crown', { nap: false }], 'there is something to take over');
  assert.equal(was.block, chosen.block, 'the block file is missing');
  const { id, onScreen } = await made.takeIn(file, { how: 'both', like: old });
  assert.deepEqual([onScreen, live.runtime.getCompanion(id)], [true, { ...was, skin: 'original' }]);
  assert.deepEqual(JSON.parse(live.saved.get(`companion.${id}`)), live.runtime.getCompanion(id), 'and it is saved');
  // With a skin that every one has, and off the screen like that one.
  live.runtime.setCompanion(old, { skin: 'gold' });
  await made.setOnScreen(old, false);
  const next = await made.takeIn(file, { how: 'both', like: old });
  assert.deepEqual([next, isOn(next.id), live.runtime.getCompanion(next.id)], [{ id: next.id, kind: 'companion' }, false, { ...was, skin: 'gold' }]);
  // Of one that is gone nothing is known: like any other new one.
  await made.remove(old);
  const last = await made.takeIn(file, { how: 'both', like: old });
  assert.deepEqual([last.onScreen, live.runtime.getCompanion(last.id).size], [true, 0]);
  assert.deepEqual(live.errors, []);
});

test('a companion that can not be used is named with its number, and can be deleted and brought back', async () => {
  const bound = bindMade(live.runtime, host);
  for (const text of ['{ "format": "companion", "version": 1 }', '{ "format": "companion", "version": 1, "design": { "hello": 1 } }', '{ "format": "companion", "version": 2 }']) {
    const id = newMadeId(), { rev } = await keep(id, text);
    const [{ id: named, rev: number }] = bound.problems();
    assert.deepEqual([named, number], [id, rev], text);
    await assert.rejects(bound.remove(id, rev - 1), { code: 'changed' });
    const gone = await bound.remove(id, number);
    assert.deepEqual([bound.problems(), (await files())[id]], [[], undefined]);
    await assert.rejects(bound.restore(id), { code: 'changed' }, 'an Undo says which deletion it is for');
    const back = await bound.restore(id, gone);
    assert.deepEqual([bound.problems().map(p => [p.id, p.rev]), (await files())[id]], [[[id, back]], text]);
    // Without a number a delete is about what this page heard last.
    await bound.remove(id);
  }
});

test('ready waits for what was told while the list was read', async () => {
  running = false; await live.stop();
  live = await startLive(BIT);
  running = true; (async () => { while (running) await live.step(); })();
  const { design } = await openSkin(pngs.keeper), id = newMadeId(), text = writeMade({ design: { ...design, id, name: 'Kim' } });
  const back = instead('addDesign', async (own, given) => { await live.step(20); return own(given); });
  for (const list of [async () => ({ rev: 1, files: [{ id, rev: 1, text }] }), async () => { throw new Error('no disk'); }]) {
    let tell;
    const bound = bindMade(live.runtime, { subscribe: fn => { tell = fn; return () => {}; }, list: () => { tell({ id, rev: 1, text }); return list(); } });
    await bound.ready;
    assert.equal(nameOf(id), 'Kim');
    bound.stop();
    live.runtime.removeDesign(id);
  }
  back();
});

test('settled: once all that was heard of it so far has reached the runtime', async () => {
  const id = await add(), bound = bindMade(live.runtime, host);
  await bound.settled(id);
  await bound.settled('nobody');
  const back = instead('replaceDesign', async (own, ...args) => { await live.step(20); return own(...args); });
  await elsewhere(id, 'One');
  await elsewhere(id, 'Two');
  assert.notEqual(nameOf(id), 'Two');
  await bound.settled(id);
  assert.equal(nameOf(id), 'Two');
  back();
  const undo = instead('replaceDesign', async () => { throw new Error('no'); });
  await elsewhere(id, 'Three');
  assert.equal(await bound.settled(id).then(() => 'done'), 'done');
  undo();
  assert.deepEqual(bound.problems().map(p => [p.id, p.problem]), [[id, 'not-shown']]);
  await host.kept.remove(id, bindMade(live.runtime, host).rev(id));
  await bound.settled(id);
  assert.equal(live.all[id], undefined);
});

test('without a list there is nobody, and it says so', async () => {
  running = false; await live.stop();
  live = await startLive(BIT);
  running = true; (async () => { while (running) await live.step(); })();
  const bound = bindMade(live.runtime, { subscribe: () => () => {}, list: async () => { throw new Error('no disk'); } });
  await bound.ready;
  assert.deepEqual(bound.problems().map(({ id, problem }) => [id, problem]), [[null, 'unreadable']]);
});
