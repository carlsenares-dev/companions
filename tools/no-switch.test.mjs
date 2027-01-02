// Naps and the ready dances: everybody has them and nobody has a switch for them any more, whatever was saved when there were
// some. A design can still leave one out, and so can a page for a while.   node --test tools/no-switch.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { design, startLive } from './live-runtime.mjs';
import { designs } from './lib/live.mjs';
import { ACTIONS, ALWAYS, can, canByDefault, hasSwitch, possible } from '../engine/catalog.js';
import { asChosen, settingsOf } from '../engine/settings.js';
import { movesOf } from '../ui/menu/pages/moves-list.js';

const GONE = ['nap', ...ACTIONS.filter(({ group }) => group === 'dance').map(({ id }) => id)];
const OLD = Object.fromEntries(GONE.map(id => [id, false]));
async function page(run, { ids = ['bit'], saved = {} } = {}) {
  const live = await startLive({ designs: Object.fromEntries(ids.map(id => [id, design(id)])), saved, options: { companions: ids, alive: false, gatherings: 'never' } });
  try { await live.step(3); return await run(live); } finally { await live.stop(); }
}

test('naps, the ready dances and file basketball are what has no switch', () => {
  assert.ok(GONE.length > 5 && GONE.includes('dance.wave'), GONE.join(', '));
  assert.deepEqual([...ACTIONS, ...ALWAYS].map(({ id }) => id).filter(id => !hasSwitch(id)).sort(), [...GONE, 'basketball.throw', 'basketball.catch'].sort());
  for (const id of ['bed', 'party.join', 'attack.hoplite.thrust', 'bit.my-000000000001']) assert.equal(hasSwitch(id), true, id);
});

test('an "off" from before counts for nothing, for anybody, and stays as it was saved', async () => {
  const ids = ['bit', 'duck', 'terminal'], old = { ...OLD, pests: false }, saved = Object.fromEntries(ids.map(id => [`companion.${id}`, JSON.stringify({ does: old })]));
  await page(({ runtime, all, saved }) => {
    for (const id of ids) {
      const me = all[id];
      for (const gone of GONE) assert.deepEqual([can(me, gone), can(asChosen(me), gone)], [canByDefault(me.design, gone), canByDefault(me.design, gone)], `${id}: ${gone}`);
      assert.deepEqual([can(me, 'pests'), can(asChosen(me), 'pests')], [false, false], 'what has a switch goes by it');
      runtime.setCompanion(id, { skin: 'red' });
      assert.deepEqual([runtime.getCompanion(id).does, JSON.parse(saved.get(`companion.${id}`)).does, settingsOf(me).does], [old, old, old], id);
      assert.equal(can(me, 'nap'), true);
    }
  }, { ids, saved });
});

test('a companion that never does one still doesn\'t: its design says so', () => {
  const sleepless = { ...designs.bit, does: { nap: false, 'dance.wave': false } };
  assert.deepEqual(['nap', 'dance.wave', 'dance.bounce'].map(id => can({ design: sleepless, does: {} }, id)), [false, false, true]);
  const never = { ...designs.bit, moves: { ...designs.bit.moves, no: ['nap'] } };
  assert.equal(can({ design: never, does: {} }, 'nap'), false);
});

test('a page can go without for a while, and a choice for something else doesn\'t end that', () => page(({ runtime, all: { bit } }) => {
  const does = () => [can(bit, 'nap'), can(bit, 'dance.wave'), can(bit, 'poppixel')];
  runtime.forNow('bit', { does: { nap: false, 'dance.wave': false, poppixel: false } });
  assert.deepEqual(does(), [false, false, false]);
  // (With an old "off" that comes back with the rest, and with one that goes.)
  for (const next of [{ skin: 'gold' }, { does: { nap: false, colorcycle: false } }, { does: {} }]) {
    runtime.setCompanion('bit', next);
    assert.deepEqual(does(), [false, false, false], JSON.stringify(next));
  }
  runtime.setCompanion('bit', { does: { poppixel: false } });
  runtime.setCompanion('bit', { does: {} });
  assert.deepEqual(does(), [false, false, true], 'one with a switch goes by what was pressed');
  runtime.forNow('bit', null);
  assert.deepEqual(does(), [true, true, true]);
}));

test('the menu offers sleep without a switch and no switches for ready dances', async () => {
  const ids = ['bit', 'duck', 'terminal', 'ares'];
  await page(({ runtime, all }) => {
    for (const id of ids) {
      const me = all[id], rows = movesOf(runtime, me).flatMap(({ rows }) => rows);
      assert.deepEqual(rows.filter(row => GONE.includes(row.id)), [], id);
      assert.deepEqual(rows.filter(row => row.key === 'nap').map(row => !!row.isSwitch), possible(me.design, 'nap') ? [false] : [], id);
      assert.ok(rows.length > 10, id);
      for (const row of rows.filter(row => row.isSwitch)) assert.ok(hasSwitch(row.id) && possible(me.design, row.id), `${id}: ${row.id}`);
      assert.ok(GONE.every(gone => runtime.showMe.list(id).some(({ key }) => key === gone) === possible(me.design, gone)), `${id} can still show them`);
    }
  }, { ids });
});
