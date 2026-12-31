// What came in through a file that somebody opened, for "Less flashing": which ids are on that list and when they leave it (maker/opened.js),
// and what rests because of it (engine/opened.js). Each animation in each of its moments: tools/plays.test.mjs.
//   node --test tools/opened-files.test.mjs
import { tabs } from './lib/two-pages.mjs';                   // (first: it brings what the engine needs of a page while it loads)
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { flat, given } from './lib/made-plays.mjs';
import { ROWS, small } from './lib/drawn-skins.mjs';
import { ANIMATION, SKIN } from './lib/own-files.mjs';
import { drawCopy } from '../engine/abilities/onecopy.js';
import { drawCompanion, hoverBob, idleIsHeld, makeCompanion } from '../engine/companion.js';
import { env } from '../engine/core.js';
import { setLessFlashing } from '../engine/less-flashing.js';
import { readKept, writeMade } from '../engine/made-file.js';
import { OPENED, leftOut, openedIn, setOpened } from '../engine/opened.js';
import { writeAnimation, writeColor, writeSkin } from '../engine/own-file.js';
import { playNow, playOf, sceneId } from '../engine/play-pictures.js';
import { openScenes } from '../engine/scene-gate.js';
import { writeScene } from '../engine/scene-file.js';
import { lookFor } from '../engine/skins.js';
import { withPlays } from '../engine/plays.js';
import { createOpened } from '../maker/opened.js';
import { begun, pickPlay } from '../maker/source.js';
import { build } from '../maker/plans/free.js';

const A = 'my-000000000001', B = 'my-000000000002', NAP = 'my-000000000003', SPIN = 'my-000000000004';
const skin = id => writeSkin({ ...SKIN, skin: { ...SKIN.skin, id } }), animation = id => writeAnimation({ ...ANIMATION, play: { ...ANIMATION.play, id } });
const nap = { play: flat('sleep', [ROWS], { name: 'Nap', id: NAP }), colors: small().colors, follows: {} };
function companion(id, ...plays) {
  const source = begun(given(small(), ...plays)), { design } = build(source, { name: 'Nova' });
  return writeMade({ design: { ...design, id }, source });
}
const quietly = async run => { const { error } = console; console.error = () => {}; try { return await run(); } finally { console.error = error; } };
const listOf = page => openedIn(page.runtime.getPreference(OPENED));

test('a companion, its animations, a skin and an animation are on it once they were opened, and nothing else is', async () => {
  const page = await tabs().open();
  for (const [text, id] of [[companion(A, nap), A], [skin(B), B], [animation(SPIN), SPIN]]) assert.equal((await page.made.takeIn(text)).id, id);
  assert.deepEqual(listOf(page), [A, `${A}.${NAP}`, B, SPIN]);
  assert.equal((await page.made.takeIn(skin(B))).same, true);
  assert.equal(listOf(page).length, 4, 'opened once more it is there already');
  assert.equal((await page.made.takeIn(writeColor({ color: { id: 'my-000000000009', name: 'Pink', colors: ['#ff6fa8'] } }))).id, 'my-000000000009');
  assert.equal(listOf(page).length, 4, 'nothing of a color moves');
  // One that has to be another one than the one that is here has an id of its own, and that is on it.
  const both = await page.made.takeIn(companion(A, nap), { how: 'both' });
  assert.deepEqual(listOf(page).slice(4), [both.id, `${both.id}.${NAP}`]);
});

test('an animation in the file of a companion that nobody has picked yet is on it, too, and stays quiet once somebody picks it', async t => {
  t.after(() => { setLessFlashing(false); setOpened(null); });
  const page = await tabs().open(), { source } = readKept(companion(A, nap), { source: true }), unpicked = pickPlay(source, NAP, false);
  const text = writeMade({ design: { ...build(unpicked, { name: 'Nova' }).design, id: A }, source: unpicked }), read = readKept(text, { source: true });
  assert.deepEqual([read.design.plays ?? [], read.source.plays.map(play => play.id)], [[], [NAP]], 'it is only in the source');
  assert.equal((await page.made.takeIn(text)).id, A);
  assert.deepEqual(listOf(page), [A, `${A}.${NAP}`]);
  setOpened(page.runtime.getPreference(OPENED));
  const me = makeCompanion(withPlays({ ...build(pickPlay(read.source, NAP), { name: 'Nova' }).design, id: A }), 2);
  assert.equal(playNow(me, 'sleep')?.id, NAP, 'off: it plays');
  setLessFlashing(true);
  assert.equal(playNow(me, 'sleep'), null);
});

test('one that could not be kept is not on it, and one that was there before stays on it', async () => {
  const world = tabs(), page = await world.open();
  world.fill(true);
  assert.ok((await quietly(() => page.made.takeIn(animation(SPIN)))).refused);
  assert.deepEqual(listOf(page), []);
  world.fill(false);
  assert.equal((await page.made.takeIn(animation(SPIN))).id, SPIN);
  assert.deepEqual(listOf(page), [SPIN]);
});

test('the list is kept before the file is, so what was opened stays quiet when the app is closed right after it', async () => {
  const page = await tabs().open();
  let keep, asked = 0;
  page.runtime.isSaved = () => { asked++; return new Promise(done => { keep = done; }); };
  const opening = page.made.takeIn(animation(SPIN));
  while (!asked) await new Promise(done => setTimeout(done, 0));
  await new Promise(done => setTimeout(done, 20));
  assert.deepEqual([listOf(page), page.asked, page.files.now(SPIN)?.text ?? null], [[SPIN], [], null], 'on the list, and the host has not been asked to keep the file yet');
  keep(true);
  assert.equal((await opening).id, SPIN);
  assert.equal(page.asked[0][0], 'save');
});

test('deleted, it is still on it, and so it is once it is back; deleted for good it leaves the list, a companion with its animations', async () => {
  const world = tabs(), page = await world.open();
  await page.made.takeIn(companion(A, nap));
  await page.made.takeIn(companion(B, nap));
  const all = [A, `${A}.${NAP}`, B, `${B}.${NAP}`], gone = await page.made.remove(A);
  assert.equal((await page.made.deleted()).rows.length, 1);
  assert.deepEqual(listOf(page), all);
  await page.made.restore(A, gone.rev);
  await page.made.deleted();
  assert.deepEqual(listOf(page), all);
  await page.made.remove(A);
  world.values.set(`made.${A}`, '9');                          // (its text is over: only the number of a change is left)
  await page.host.list();
  assert.deepEqual((await page.made.deleted()).rows, []);
  assert.deepEqual(listOf(page), [B, `${B}.${NAP}`]);
});

test('a list the host does not have whole takes nothing off', async () => {
  const page = await tabs().open();
  await page.made.takeIn(animation(SPIN));
  const { deleted } = page.host;
  page.runtime.setPreference(OPENED, JSON.stringify([SPIN, B]));
  page.host.deleted = async () => ({ ...await deleted(), more: true });
  await page.made.deleted();
  assert.deepEqual(listOf(page), [SPIN, B]);
  page.host.deleted = deleted;
  await page.made.deleted();
  assert.deepEqual(listOf(page), [SPIN]);
});

test('the list never gets longer than what a host can keep: the oldest go first', () => {
  const kept = new Map(), runtime = { getPreference: key => kept.get(key) ?? null, setPreference: (key, value) => kept.set(key, value) }, opened = createOpened(runtime);
  const idOf = n => `my-${String(n).padStart(12, '0')}`;
  for (let n = 0; n < 1200; n++) opened.add({ kind: 'companion-animation', play: { id: idOf(n) } });
  const list = openedIn(kept.get(OPENED));
  assert.ok(kept.get(OPENED).length <= 16 * 1024 && list.length > 800, `${list.length} of them`);
  assert.equal(list.at(-1), idOf(1199));
});

test('whatever is kept there, only a list of words counts', () => {
  for (const text of [null, undefined, '', '{', '{}', 'null', '7', '"my-000000000001"']) assert.deepEqual(openedIn(text), [], String(text));
  assert.deepEqual(openedIn('["my-000000000001", 7, null, {}]'), [A]);
});

test('what a companion from a file does by itself and how its colors change stand still while the switch is on; one’s own goes on', t => {
  t.after(() => { setLessFlashing(false); setOpened(null); });
  const read = id => withPlays(readKept(companion(id, nap)).design), opened = makeCompanion(read(A), 2), own = makeCompanion(read(B), 2);
  own.look = { ...own.look, key: 'original' };
  setOpened(JSON.stringify([A, `${A}.${NAP}`, SPIN]));
  assert.deepEqual([opened, own].map(idleIsHeld), [false, false], 'off');
  setLessFlashing(true);
  assert.deepEqual([opened, own].map(idleIsHeld), [true, false]);
  assert.deepEqual([opened, own].map(me => !!playNow(me, 'sleep')), [false, true], 'the animation that was in its file');
  own.look = { ...own.look, key: SPIN, fx: 'rainbow' };
  assert.equal(idleIsHeld(own), true, 'a skin from a file whose colors change');
  assert.equal(idleIsHeld(), false, 'and nobody is held who isn’t asked about');
  setLessFlashing(false);
  assert.deepEqual([opened, own].map(idleIsHeld), [false, false]);
});

test('a body with pictures of its own that follow each other, and colors that flicker, shows its first picture all the while', t => {
  const { ctx } = env;
  t.after(() => { setLessFlashing(false); setOpened(null); env.ctx = ctx; });
  env.ctx = new Proxy({}, { get: () => () => ({}), set: () => true });      // (a screen on which nothing is to be seen)
  const { design } = readKept(companion(A)), [letter, other] = Object.keys(design.body.palette), upside = [...design.body.art].reverse();
  const moving = body => ({ ...design, body: { ...design.body, ...body } });
  const bodies = { cycle: moving({ variants: { ...design.body.variants, turned: { art: upside } }, cycle: { variants: ['', 'turned'], every: 40 } }), flicker: moving({ flicker: { every: 60, frames: [{ [letter]: other }, { [other]: letter }] } }) };
  setOpened(JSON.stringify([A]));
  for (const [what, its] of Object.entries(bodies)) {
    const me = Object.assign(makeCompanion(its, 2), { alpha: 1, x: 100, y: 100 });
    // How many different drawings there are of it in two seconds. (Only its squares are compared, nothing is shown.)
    const pictures = () => { const seen = new Set(); for (let now = 5000; now < 7000; now += 20) { drawCompanion(me, now); seen.add(JSON.stringify(me.rig.px)); } return seen.size; };
    assert.ok(pictures() > 1, `${what}: it moves`);
    setLessFlashing(true);
    assert.equal(pictures(), 1, `${what}: it stands still`);
    setLessFlashing(false);
    assert.ok(pictures() > 1, `${what}: and moves again`);
    // Another skin and back: it is still the same companion.
    setLessFlashing(true);
    for (const key of ['rainbow', 'red', 'original']) { me.look = lookFor(its, key); assert.equal(pictures(), 1, `${what}, in ${key}`); }
    setLessFlashing(false);
  }
});

test('a skin from a file whose colors change stands still on a companion of ours, also once it was taken off and put on again', t => {
  const { ctx } = env;
  t.after(() => { setLessFlashing(false); setOpened(null); env.ctx = ctx; });
  const { design } = readKept(companion(A)), fx = { label: 'Glitter', fx: 'rainbow' }, me = Object.assign(makeCompanion({ ...design, id: 'ours', skins: { [SPIN]: fx, own: fx } }, 2), { alpha: 1, x: 100, y: 100 });
  // Which colors are put on the screen in a second.
  let colors;
  env.ctx = new Proxy({}, { get: () => () => ({}), set: (_, name, value) => { if (name === 'fillStyle') colors.push(value); return true; } });
  const seen = () => { const all = new Set(); for (let now = 5000; now < 6000; now += 50) { colors = []; drawCompanion(me, now); all.add(colors.join()); } return all.size; };
  const wears = key => { me.look = lookFor(me.design, key); };
  setOpened(JSON.stringify([SPIN]));
  wears(SPIN);
  assert.ok(seen() > 1, 'off: its colors change');
  setLessFlashing(true);
  assert.equal(seen(), 1);
  wears('own');
  assert.ok(seen() > 1, 'one of their own changes');
  wears(SPIN);
  assert.equal(seen(), 1, 'and put on again it stands still again');
});

test('in a skin from a file that only stands there, a companion of ours goes on with what it does by itself', t => {
  t.after(() => { setLessFlashing(false); setOpened(null); });
  const { design } = readKept(companion(A)), its = more => ({ ...design, id: 'ours', body: { ...design.body, bob: [2, 2000], ...more }, skins: { [SPIN]: { label: 'Calm' }, glitter: { label: 'Glitter', fx: 'rainbow' } } });
  const bobs = (me, key) => { me.look = lookFor(me.design, key); return new Set([0, 500, 1000, 1500].map(now => hoverBob(me, now))).size > 1; };
  setOpened(JSON.stringify([SPIN, 'glitter']));
  setLessFlashing(true);
  assert.deepEqual([SPIN, 'glitter'].map(key => bobs(makeCompanion(its(), 2), key)), [true, false]);
  // (A skin can color each picture of a body in another way, so those stand still in any skin from a file.)
  const turned = { variants: { turned: { art: design.body.art } }, cycle: { variants: ['', 'turned'], every: 400 } }, light = { flicker: { every: 400, frames: [{}] } };
  assert.deepEqual([turned, light].map(more => bobs(makeCompanion(its(more), 2), SPIN)), [false, false]);
});

test('a copy of one that stands still, in a mirror or a lens, stands still as well', t => {
  const { ctx } = env;
  t.after(() => { setLessFlashing(false); setOpened(null); env.ctx = ctx; });
  const { design } = readKept(companion(A)), upside = [...design.body.art].reverse();
  const me = makeCompanion({ ...design, body: { ...design.body, variants: { ...design.body.variants, turned: { art: upside } }, cycle: { variants: ['', 'turned'], every: 40 } } }, 2);
  let drawn;
  env.ctx = { globalAlpha: 1, fillRect(...at) { drawn.push(this.fillStyle, ...at); } };
  const pictures = () => { const seen = new Set(); for (let now = 5000; now < 6000; now += 20) { drawn = []; drawCopy(me, now); seen.add(drawn.join()); } return seen.size; };
  setOpened(JSON.stringify([A]));
  assert.ok(pictures() > 1, 'off: it moves');
  setLessFlashing(true);
  assert.equal(pictures(), 1);
});

test('an animation somebody adds to a companion from a file later is their own', t => {
  t.after(() => { setLessFlashing(false); setOpened(null); });
  const later = { play: flat('idle', [ROWS], { name: 'Later', id: SPIN, times: 1 }), colors: small().colors, follows: {} };
  const design = withPlays(readKept(companion(A, nap, later)).design), me = makeCompanion(design, 2);
  setOpened(JSON.stringify([A, `${A}.${NAP}`]));
  setLessFlashing(true);
  assert.deepEqual([playNow(me, 'sleep'), playOf(me, `${A}.${SPIN}`)?.id], [null, SPIN]);
  assert.equal(leftOut(A), true);
});

test('an animation with things in it is on it under the name it plays by, and leaves it with its file', async () => {
  const { runtime } = await tabs().open(), opened = createOpened(runtime), scene = { kind: 'companion-scene', scene: { id: A } };
  opened.add({ kind: 'companion-animation', play: { id: B } });
  const takeBack = opened.add(scene);
  assert.deepEqual(openedIn(runtime.getPreference(OPENED)), [B, sceneId(A)]);
  assert.deepEqual(opened.all(), [B, A], 'the ids are those of the files');
  opened.forget([B]);
  assert.deepEqual(opened.all(), [A]);
  opened.forget([A]);
  assert.deepEqual(opened.all(), []);
  opened.add(scene);
  takeBack();
  assert.deepEqual(opened.all(), []);
  setOpened(JSON.stringify([sceneId(A)]));
  try {
    setLessFlashing(true);
    assert.deepEqual([leftOut(sceneId(A)), leftOut(sceneId(B)), leftOut(A)], [true, false, false]);
  } finally { setLessFlashing(false); setOpened('[]'); }
});

test('opening a scene file records it for Less flashing', async t => {
  openScenes(true);
  t.after(() => openScenes(false));
  const page = await tabs().open();
  const { scene } = JSON.parse(readFileSync(new URL('./scenes/ball-plain.scene.json', import.meta.url), 'utf8'));
  const answer = await page.made.takeIn(writeScene({ for: 'bit', scene: { ...scene, id: A } }));
  assert.deepEqual([answer.id, answer.kind, listOf(page)], [A, 'companion-scene', [sceneId(A)]]);
});
