// An animation with things in it (engine/scenes.js) that throws: while it is drawn, while it is asked whether there is room for it, or in the middle of
// playing. It rests from then on, said once, and the companion comes down from where it was and goes on without it. And "Less flashing" ends one that plays.
//   node --test tools/scenes-wrong.test.mjs
import { as, fileOf, nameOf, onWindow } from './lib/live-scenes.mjs';   // (first: it brings what the engine needs of a page while it loads)
import test from 'node:test';
import assert from 'node:assert/strict';
import { playHere } from '../engine/plays.js';
import { playsFor } from '../engine/plays-here.js';
import { setLessFlashing } from '../engine/less-flashing.js';
import { setOpened } from '../engine/opened.js';

const TOWER = as(fileOf('tower'), 1), BENCH = as(fileOf('bench'), 2), NAME = nameOf('ares', TOWER);
const breaks = (thing, key) => Object.defineProperty(thing, key, { get() { throw new Error('one that is broken'); } });
const entry = me => me.design.plays.find(({ id }) => id === `scene-${TOWER.id}`);
// The scene that it plays from now on, which is nobody else's: what is broken in there isn't in the file.
const itsOwn = me => (entry(me).scene = structuredClone(entry(me).scene));
const rests = live => live.changes.filter(({ type }) => type === 'own').map(({ rests }) => rests);
// It is off, and only it, and the companion stands where it belongs.
async function restsNow(live, ground) {
  const { me } = live;
  assert.ok(await live.until(() => me.idle && me.anchor, 200), 'it goes on');
  await live.step(2);
  assert.deepEqual([me.anchor.rest, me.y, me.jump, me.around, me.inLeap, me.steady, me.pose.sit], ['stand', ground, 0, null, null, false, false]);
  assert.deepEqual([entry(me), me.design.moves.idle.includes(NAME), me.design.plays.length], [undefined, false, 1]);
  assert.deepEqual(rests(live).at(-1), [{ id: TOWER.id, why: 'wrong' }]);
  assert.equal(rests(live).filter(list => list.length).length, 1, 'said once');
}

for (const [says, breakIt] of [
  ['can\'t be drawn', scene => scene.rows.forEach(({ pictures = [] }) => pictures.forEach(picture => breaks(picture, 'art')))],
  ['breaks while it plays', scene => scene.rows.forEach(({ steps }) => steps.forEach(step => breaks(step, 'ms')))],
]) test(`one that ${says}`, () => onWindow(async live => {
  const { me } = live, ground = me.y, scene = itsOwn(me);
  await live.begins(TOWER);
  while (live.t() < 900) await live.step(1, 16);
  const seen = me.y - me.jump;
  assert.ok(me.around && seen < ground - 5);
  breakIt(scene);
  await live.step(1, 16);
  assert.ok(!me.around && live.things.length, 'over in that picture, and the companion is there');
  await live.step(1, 16);
  assert.ok(me.y - me.jump >= seen - 12 * me.s && me.y - me.jump < ground, `it falls from there: ${me.y - me.jump}`);
  await restsNow(live, ground);
}, { scenes: [TOWER, BENCH], errors: 1 }));

test('one that can\'t be measured has room nowhere', () => onWindow(async live => {
  const { me } = live, ground = me.y;
  for (const { pictures = [] } of itsOwn(me).rows) for (const picture of pictures) breaks(picture, 'art');
  assert.equal(playsFor(me.design).playHere(me, NAME), null);    // (as everybody asks for it: runtime/own-guard.js)
  live.runtime.commands.run(me, async () => {});
  await live.step(2);
  await restsNow(live, ground);
  // Its file is another one: it gets another try.
  live.runtime.setOwn('ares', { scenes: [{ ...TOWER, times: TOWER.times + 1 }, BENCH] });
  assert.ok(playHere(me, NAME) && !rests(live).at(-1).length);
}, { scenes: [TOWER, BENCH], errors: 1 }));

test('"Less flashing" ends one from a file that was opened, and no other', () => onWindow(async live => {
  const { me } = live;
  try {
    for (const [list, plays] of [[[BENCH.id, `scene-${BENCH.id}`], true], [[`scene-${TOWER.id}`], false]]) {
      setOpened(JSON.stringify(list));
      await live.begins(TOWER);
      await live.step(20, 16);
      setLessFlashing(true);
      await live.step(2, 16);
      assert.equal(!!me.around, plays);
      if (!plays) assert.equal(playHere(me, NAME), null);
      setLessFlashing(false);
      live.runtime.commands.run(me, async () => {});
      assert.ok(await live.until(() => me.idle && me.anchor, 200));
    }
  } finally { setLessFlashing(false); setOpened('[]'); }
}, { scenes: [TOWER, BENCH] }));
