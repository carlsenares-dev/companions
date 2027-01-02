import test from 'node:test';
import assert from 'node:assert/strict';
import { checkRescue, observeTrips } from './lib/trip-watch.mjs';

const starts = [], options = [], results = [];
let hops = 0;
observeTrips({
  options(me, reason, comparison) { options.push({ reason, ...comparison }); },
  depart(me, spot, from, way, check) {
    starts.push(check?.choice ?? trips.measure(me, spot, from, way));
  },
  substitute(me, id) { return id; },
  hop() { hops++; },
  result(check, answer) { results.push(answer); },
});
const { live, WINDOW } = await import('./lib/live.mjs');
const { trips } = await import('../engine/mode-trips.js');
const { travelTo } = await import('../engine/travel.js');
const { FLOOR } = await import('../engine/world.js');

test('compare the real departure to the quieter and nearer options it could have taken', async t => {
  const w = await live(['clawd'], { surfaces: [WINDOW, { ...WINDOW, id: 'high', y: 180 }], options: { mode: 'ambient' } });
  t.after(async () => { await w.close(); assert.deepEqual(w.errors, []); });
  const a = w.me('clawd');
  await w.until(() => a.idle);
  a.design = { ...a.design, moves: { ...a.design.moves, travel: [] } };      // (so that it has the general ways to choose from)
  w.place('clawd', 'floor', 610);
  w.runtime.commands.run(a, g => trips.rescue(g, 'back'));
  await w.until(() => a.idle, 30000);
  assert.equal(options.length, 1);
  assert.equal(options[0].reason, 'back');
  assert.deepEqual(results, ['there']);
  const list = options[0], { best, choices } = list;
  checkRescue(list, starts[0].name);
  assert.equal(starts[0].distance, 380);
  const loud = choices.find(c => c.rank > best.rank);
  const far = choices.find(c => c.rank === best.rank && c.direct > best.direct);
  assert.ok(loud && far);
  assert.throws(() => checkRescue({ choices, best: loud }, loud.name), /louder rescue/);
  assert.throws(() => checkRescue({ choices, best: far }, far.name), /farther rescue/);
  assert.throws(() => checkRescue(list, 'hook'), /different rescue/);
  // A requested trip has no quiet plan. Measure its actual way too.
  w.runtime.commands.run(a, g => travelTo({ ledge: FLOOR, dx: 610, rest: 'stand' }, g, 'hop'));
  await w.until(() => a.idle);
  assert.equal(starts[1].distance, 380);
  assert.equal(starts[1].name, 'hop');
  assert.ok(hops > 0);
});
