// Animations somebody made for companions of ours, in a running runtime: laid in by runtime/own.js, each plays where its moment is,
// also with a skin on, and rests where it should.
//   node --test tools/own-plays-live.test.mjs
import { startLive, design as read } from './live-runtime.mjs';           // (first: it brings what the engine needs of a page while it loads)
import test from 'node:test';
import assert from 'node:assert/strict';
import { restsIn } from '../engine/own-play.js';
import { SKINS } from '../engine/skins.js';
import { effective } from '../runtime/own.js';
import { madeId, momentsOf, paintedOf } from './lib/our-plays.mjs';

const never = error => { throw error; };
// With arms and legs, one that floats, one that flies, the one with the most looks, the smallest, the largest, on four and on eight legs.
const TEN = ['bit', 'ares', 'jellyfish', 'bee', 'medusa', 'zeus', 'hamster', 'lisp-alien', 'cat', 'spider'];
const KEYS = { walk: 'near', fly: 'far', sleep: 'nap', attack: 'pests:bug' };

// It with one for each of its moments, all picked, on the floor in a skin. files: as momentsOf gives them.
async function withAll(id, { skin, skins = [], more = {} } = {}) {
  const base = read(id), files = momentsOf(base), plays = Object.fromEntries(Object.entries(files).filter(([as]) => as !== 'idle').map(([as, { play }]) => [as, play.id]));
  const { design, gone, rests } = effective(base, { animations: Object.values(files), plays, skins, ...more }, never);
  assert.deepEqual([gone, rests], [[], []], id);
  const live = await startLive({ designs: { [id]: design }, options: { alive: false, gatherings: 'never', companions: [id] } });
  if (skin) live.runtime.setCompanion(id, { skin });
  await live.step(60);
  // The picture that is on. (In the air it only changes how its own way looks, so it's asked for: flying in engine/plays.js.)
  const pictureOf = ({ pose, view }) => [pose.variant, pose.fly?.(null, view)].find(look => look?.startsWith('my-'));
  // Plays what Show me has under that key: { played, reason, looks: the pictures that were seen, off: none is on afterwards }.
  const show = async key => {
    const looks = new Set(), me = live.all[id];
    let answer = null;
    live.runtime.showMe.play(id, key).then(a => { answer = a; });
    for (let i = 0; i < 4000 && !answer; i++) { await live.step(); if (pictureOf(me)) looks.add(pictureOf(me)); }
    return { ...answer, looks: [...looks].sort(), off: !pictureOf(me) };
  };
  return { live, design, files, show, keyOf: as => KEYS[as] ?? `${id}.${files[as].play.id}` };
}
const picturesOf = (design, id) => [...new Set(design.plays.find(play => play.id === id).steps.map(([look]) => look))].sort();

for (const id of TEN) test(`${id}: one for each moment plays there, and is off afterwards`, async () => {
  const { live, design, files, show, keyOf } = await withAll(id);
  try {
    assert.equal(Object.keys(files).length, 4);
    for (const [as, { play }] of Object.entries(files)) {
      const { played, reason, looks, off } = await show(keyOf(as));
      assert.ok(played, `${as}: ${reason}`);
      assert.deepEqual([looks, off], [picturesOf(design, play.id), true], as);
    }
    assert.deepEqual([live.failed(), live.errors], [[], []]);
  } finally { await live.stop(); }
});

test('with a skin somebody made on, and with one of ours of other colors, all of them play', async () => {
  for (const [id, set] of [['bit', { skins: [paintedOf(read('bit'), 50)], skin: madeId(50) }], ['zeus', { skin: 'gold' }], ['cat', { skins: [paintedOf(read('cat'), 50)], skin: madeId(50) }]]) {
    const { live, design, files, show, keyOf } = await withAll(id, set);
    try {
      assert.equal(live.all[id].look.key, set.skin);
      for (const [as, { play }] of Object.entries(files)) assert.deepEqual((await show(keyOf(as))).looks, picturesOf(design, play.id), `${id} ${as}`);
      assert.deepEqual([live.failed(), live.errors], [[], []]);
    } finally { await live.stop(); }
  }
});

test('in a skin it rests in, and in one somebody made of that, the companion does what it does by itself', async () => {
  const base = read('zeus'), skins = [paintedOf(base, 50, { from: 'jupiter' })];
  assert.ok(['front', 'side'].every(view => restsIn(base, view).includes('jupiter')) && !SKINS.jupiter);
  for (const skin of ['jupiter', madeId(50)]) {
    const { live, files, show, keyOf } = await withAll('zeus', { skins, skin });
    try {
      assert.equal(live.all.zeus.look.key, skin);
      assert.deepEqual(await show(keyOf('idle')), { played: false, reason: 'skin', looks: [], off: true });
      for (const as of ['walk', 'sleep', 'attack']) { const { played, looks } = await show(keyOf(as)); assert.deepEqual([!!files[as], played, looks], [true, true, []], as); }
      // Another skin on, and it plays.
      live.runtime.setCompanion('zeus', { skin: 'original' });
      await live.step(5);
      assert.equal((await show(keyOf('idle'))).played, true);
      assert.deepEqual([live.failed(), live.errors], [[], []]);
    } finally { await live.stop(); }
  }
});
