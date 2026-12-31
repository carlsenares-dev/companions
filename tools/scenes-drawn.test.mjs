// Pictures somebody drew of the companion for an animation with things in it (engine/fit-scene.js): in which design they are laid, where every square of them
// is, when they can't be shown, and that the companion's own design, its animations and it itself stay as they are.
//   node --test tools/scenes-drawn.test.mjs
import { design as read, nameOf, onWindow } from './lib/live-scenes.mjs';      // (first: it brings what the engine needs of a page while it loads)
import test from 'node:test';
import assert from 'node:assert/strict';
import { drawnScene, drawnView, SIZES } from './lib/drawn-scenes.mjs';
import { frozen } from './lib/hostile-designs.mjs';
import { everyMoment } from './lib/made-plays.mjs';
import { designOf, ID, small } from './lib/drawn-skins.mjs';
import { madeOf, paintedOf, sixOf } from './lib/our-plays.mjs';
import { ability } from '../engine/abilities.js';
import { mainOf } from '../engine/at-rest.js';
import { rigOf } from '../engine/companion.js';
import { pictureOn } from '../engine/fit-scene.js';
import { setLessFlashing } from '../engine/less-flashing.js';
import { inSkin, layOver, ownLook } from '../engine/look-over.js';
import { setOpened } from '../engine/opened.js';
import { heightUnder, plays, sceneId } from '../engine/play-pictures.js';
import { sceneParts } from '../engine/scene-file.js';
import { placeAt, pointAt, stepAt } from '../engine/scene-times.js';
import { lookFor } from '../engine/skins.js';
import { effective } from '../runtime/own.js';

const never = error => { throw error; };
const selfIn = ({ rows }) => rows.find(({ is }) => is === 'self');
const entryIn = (design, scene) => design.plays?.find(({ id }) => id === sceneId(scene.id));
const lay = (base, scenes, more = {}, had) => effective(base, { scenes, ...more }, never, had);

test('the made-up ones are right files', () => {
  for (const id of ['ares', 'clawd']) assert.ok(sceneParts({ format: 'companion-scene', version: 1, for: id, scene: drawnScene(read(id)) }), id);
});

test('every square is where the file says, in every picture, from both sides, looking both ways', () => {
  for (const id of ['ares', 'gingerbread', 'clawd', 'medusa', 'ghost', 'fox', 'chrome']) {
    const base = frozen(read(id)), scene = drawnScene(base), { design, rests } = lay(base, [scene]), { drawn } = entryIn(design, scene) ?? assert.fail(`${id}: ${JSON.stringify(rests)}`);
    const me = { design, look: lookFor(design), shapes: {}, pose: {}, evil: null, outfit: { body: 'none', head: 'none' } };
    for (const view of ['front', 'side'].filter(view => mainOf(base, view))) selfIn(scene)[view].pictures.forEach(({ art }, n) => {
      for (const face of [1, -1]) {
        const its = pictureOn(me, drawn, view, n), w = art[0].length, h = art.length, under = heightUnder(design, view), mirrored = face < 0 && (view === 'side' || base.body.faces === 'right');
        const rig = rigOf({ ...me, design: its.design, look: its.look, shape: its.shape, view, face, pose: { variant: its.variant, eyes: 'center', armL: 'side', armR: 'side', legs: 'stand' } }, 0);
        const seen = new Set((rig.layers ?? [rig]).flatMap(({ px }) => px ?? []).map(([c, r]) => `${c} ${r}`)), should = new Set();
        art.forEach((row, r) => [...row].forEach((ch, c) => { if (ch !== '.') { const [x, y] = pointAt(c + 0.5, h - r - 0.5, { w, h, self: true, under, mirrored }); should.add(`${Math.floor(x)} ${-Math.ceil(y)}`); } }));
        assert.deepEqual([...should].filter(at => !seen.has(at)), [], `${id}, ${view} ${n}, ${face}`);
        assert.deepEqual([its.shape.bw >= w, its.shape.leg], [true, under]);
      }
    });
  }
});

test('they are in a design of the scene\'s own: the companion\'s stays as it is, and so does every animation it has', () => {
  for (const id of ['ares', 'clawd']) {
    const base = frozen(read(id)), hop = frozen(madeOf(base, 'hop', 'idle', { n: 1 })), set = { animations: [hop] }, first = effective(base, set, never).design, label = ability(`${id}.${hop.play.id}`).label;
    const scenes = frozen([1, 2].map(n => drawnScene(base, { n }))), { design } = lay(base, scenes, set);
    assert.deepEqual([design.body === first.body, design.plays[0] === first.plays[0], design.plays.length], [true, true, 3], id);
    assert.equal(effective(base, set, never).design.plays, first.plays, `${id}: what was kept`);
    assert.deepEqual(design.moves.idle.slice(-3), [`${id}.${hop.play.id}`, nameOf(id, scenes[0]), nameOf(id, scenes[1])]);
    assert.deepEqual([ability(`${id}.${hop.play.id}`).label, ability(`${id}.my-000000000002`)?.label], [label, undefined], 'and no name of a move is another');
    const [a, b] = scenes.map(scene => entryIn(design, scene).drawn.design);
    assert.ok(a !== b && a.body !== design.body && b.body !== design.body);
  }
});

test('they need no room: a companion that has as many animations as it can have shows them, too', () => {
  const source = small(), base = frozen({ ...designOf(everyMoment(source)), id: ID }), scenes = Array.from({ length: 10 }, (_, n) => drawnScene(base, { n: n + 1 }));
  const { design, rests } = lay(base, scenes);
  assert.ok(base.plays.length > 5);
  assert.deepEqual([rests, design.plays.length, design.body === base.body], [[], base.plays.length + 10, true]);
  // One of ours that has room for few.
  const medusa = frozen(read('medusa')), animations = Array.from({ length: 6 }, (_, n) => sixOf(madeOf(medusa, 'still', 'idle'), n + 1)), many = Array.from({ length: 10 }, (_, n) => drawnScene(medusa, { n: n + 1 }));
  const full = lay(medusa, many, { animations }), left = full.rests.map(({ why }) => why);
  assert.ok(left.length > 0 && left.every(why => why === 'room'), left.join());
  assert.equal(full.design.plays.filter(({ scene }) => scene).length, 10);
});

test('why one rests, and that it does so whole when one of its two views can\'t be shown', () => {
  const base = frozen(read('gingerbread')), scene = drawnScene(base), self = selfIn(scene), change = (view, more) => ({ ...scene, rows: scene.rows.map(row => (row === self ? { ...self, [view]: { ...self[view], ...more } } : row)) });
  const other = view => ({ on: { ...self[view].on, art: self[view].on.art.map((row, r) => [...row].map((ch, c) => ((r + c) % 2 ? '.' : ch)).join('')) } });
  const wide = { pictures: [{ art: [`a${'.'.repeat(46)}a`.replaceAll('a', Object.keys(self.front.colors)[0])] }] };
  const whyOf = (its, from = base) => { const { design, rests } = lay(from, [its]); assert.equal(!!entryIn(design, its), !rests.length); return rests.map(({ id, why }) => { assert.equal(id, sceneId(its.id)); return why; }); };
  assert.deepEqual(whyOf(scene), []);
  for (const view of ['front', 'side']) assert.deepEqual(whyOf(change(view, other(view))), ['redrawn'], view);
  const { side, ...body } = base.body;
  assert.deepEqual(whyOf(scene, { ...base, body }), ['redrawn'], 'no drawing from the side any more');
  assert.equal(mainOf(base, 'front')[0].length % 2, 1);
  assert.equal(whyOf(change('front', wide)).length, 1, '48 wide, for one that is odd');
});

test('a skin that shows another figure cuts it, one of a person\'s that was started from that, too, and no other', () => {
  const base = frozen(read('ares')), scene = drawnScene(base), skins = [paintedOf(base, 50)], from = Object.keys(base.skins).find(key => base.skins[key].body);
  const { design } = lay(base, [scene], { skins }), its = entryIn(design, scene), goes = key => plays({ design, look: lookFor(design, key) }, its);
  assert.deepEqual(['original', 'gold', skins[0].id].map(goes), [true, true, true]);
  for (const key of Object.keys(base.skins)) assert.equal(goes(key), !its.notIn.includes(key), key);
  if (from && its.notIn.includes(from)) { const own = paintedOf(base, 51, { from }), next = lay(base, [scene], { skins: [own] }).design; assert.equal(plays({ design: next, look: lookFor(next, own.id) }, entryIn(next, scene)), false); }
});

test('other skins are put into the same entry, and nothing is made anew when nothing changed', () => {
  const base = frozen(read('ares')), scene = drawnScene(base), first = lay(base, [scene]).design, its = entryIn(first, scene), { drawn } = its;
  const again = lay(base, [structuredClone(scene)], {}, first).design;
  assert.ok(again.plays === first.plays && its.drawn === drawn);
  const skins = [paintedOf(base, 50)], next = lay(base, [scene], { skins }, first).design;
  assert.ok(next.plays === first.plays && entryIn(next, scene) === its && its.drawn !== drawn && its.drawn.design.skins[skins[0].id]);
});

// ---------- in the runtime ----------
const ARES = read('ares'), SCENE = drawnScene(ARES), NAMED = drawnScene(ARES, { n: 2, sizes: SIZES.slice(0, 2) });
const stateOf = me => ({ design: me.design, look: me.look, view: me.view, face: me.face, shape: { ...me.shape }, pose: { ...structuredClone(me.pose), blink: false }, s: me.s, rot: me.rot });

test('it shows each picture in its time, with what it wears, and is itself again after every one', () => onWindow(async live => {
  const { me } = live, before = stateOf(me), seen = new Set();
  layOver(me, inSkin('gold'));
  before.look = me.look;
  await live.begins(SCENE);
  while (me.around) {
    const ms = live.t(), { step } = placeAt(selfIn(SCENE), ms), { pic, side } = selfIn(SCENE).steps[step];
    await live.step(1, 33);
    if (!me.around) break;
    const now = selfIn(SCENE).steps[stepAt(selfIn(SCENE), live.t())];
    if (now.pic !== undefined) { const high = me.rig.bottom - me.rig.top + 1; seen.add(`${now.side ? 'side' : 'front'} ${now.pic} ${high}`); }
    assert.deepEqual(stateOf(me), before, `after ${ms} ms, ${pic} ${side}`);
  }
  assert.ok(seen.size >= 6, [...seen].join());
  assert.equal(ownLook(me).key, 'original');
}, { scenes: [SCENE] }));

test('interrupted at any moment, or broken in the middle of a picture, it is as if there had been none', async () => {
  for (const at of [40, 260, 410, 700, 1100]) await onWindow(async live => {
    const { me } = live, { design, look } = me;
    await live.begins(SCENE);
    while (live.t() < at) await live.step(1, 16);
    assert.ok(me.around);
    live.runtime.commands.run(me, async () => {});
    await live.step(2);
    assert.deepEqual([me.design === design, me.look === look, me.pose.variant, me.pose.sit, me.around, me.jump], [true, true, null, false, null, 0], `${at} ms`);
  }, { scenes: [SCENE] });
  await onWindow(async live => {
    const { me } = live;
    await live.begins(SCENE);
    while (live.t() < 300) await live.step(1, 16);
    const { drawn } = entryIn(me.design, SCENE);
    for (const view of ['front', 'side']) drawn[view].steps = null;
    await live.until(() => !me.around, 60);
    assert.ok(await live.until(() => me.idle && me.anchor, 200));
    assert.deepEqual([me.pose.variant, me.design.plays?.some(({ scene }) => scene) ?? false, me.design.body.variants === ARES.body.variants, me.anchor.rest], [null, false, true, 'stand']);
    assert.deepEqual(live.changes.filter(({ type }) => type === 'own').at(-1).rests, [{ id: SCENE.id, why: 'wrong' }]);
  }, { scenes: [SCENE], errors: 1 });
});

test('its skin is edited while a picture shows: it plays on, in the new one. A new file cuts it', () => onWindow(async live => {
  const { me, runtime } = live, [a, b] = ['#12ab34', '#ab1234'].map(color => paintedOf(ARES, 50, { color }));
  runtime.setOwn('ares', { skins: [a] });
  runtime.setCompanion('ares', { skin: a.id });
  await live.begins(NAMED);
  while (live.t() < 230) await live.step(1, 16);
  const { around } = me, colorsNow = () => { const { design, look } = pictureOn(me, around.play.drawn, 'front', 0); return [design.skins[a.id].ink.colors ?? design.skins[a.id].ink, look.key]; }, was = JSON.stringify(colorsNow());
  runtime.setOwn('ares', { skins: [b] });
  await live.step(1, 16);
  assert.equal(me.around, around);
  assert.notEqual(JSON.stringify(colorsNow()), was);
  runtime.setOwn('ares', { scenes: [{ ...NAMED, times: 2 }] });
  await live.step(2, 16);
  assert.notEqual(me.around, around);
}, { scenes: [NAMED] }));

test('"Less flashing" asks for the file of the scene, never for the pictures in its own design', () => onWindow(async live => {
  try {
    setOpened(JSON.stringify(['my-000000000001', 'my-000000000002']));
    setLessFlashing(true);
    await live.begins(NAMED);
    await live.step(8, 16);
    assert.ok(live.me.around);
    setOpened(JSON.stringify([sceneId(NAMED.id)]));
    await live.step(2, 16);
    assert.equal(live.me.around, null);
  } finally { setLessFlashing(false); setOpened('[]'); }
}, { scenes: [NAMED] }));
