// What the log says of an overlay's frames when they are measured (app/timing.js), on a clock the test moves by hand.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createTiming, PARTS } from '../app/timing.js';

const jobs = () => new Promise(done => setImmediate(done));

test('every frame has the time each part of it took, also what its scripts do after it', async () => {
  let t = 1000, due = null, mode = 'mains';
  const timing = createTiming({ now: () => t }), took = ms => { t += ms; };
  const clock = timing.clock({ requestFrame: f => { due = f; return 7; }, cancelFrame: id => { due = id === 7 ? null : due; } }, () => ({ level: 'active', mode }));
  const pacing = timing.timed('pacing', () => { took(0.5); return 'active'; });
  // As in the runtime and the overlay's page: a frame's callback, the scripts in promise jobs, then the next one's pace.
  const frame = ({ moving = 1, acting = [3, 4] } = {}) => {
    assert.equal(clock.requestFrame(() => {
      took(moving); timing.mark('moving');
      took(5); timing.mark('drawing');
      took(3); timing.mark('areas');
      took(2); timing.mark('regions');
      (async () => { for (const ms of acting) { await null; await null; took(ms); } })();
    }), 7);
  };
  frame(); due(t); await jobs();
  assert.equal(pacing(), 'active');
  assert.deepEqual(timing.take().at, [], 'a frame is told when the next one has begun: until then something may be added');
  took(20);
  mode = 'battery';
  frame({ moving: 10 }); due(t); await jobs();
  took(20);
  frame(); due(t);
  const { at, levels, modes, ms, now } = timing.take();
  assert.deepEqual([at, levels, modes, now], [[1000, 1038.5], 'aa', 'mb', t]);
  assert.deepEqual(ms, { moving: [1, 10], drawing: [5, 5], areas: [3, 3], regions: [2, 2], acting: [7, 7], pacing: [0.5, 0] });
  assert.deepEqual(Object.keys(ms), PARTS);
  assert.deepEqual(timing.take().at, [], 'and only once');
  clock.requestFrame(() => {}); clock.cancelFrame(7);
  assert.equal(due, null);
});

test('areas that change between two frames are no part of the one before', async () => {
  let t = 0, due = null;
  const timing = createTiming({ now: () => t }), clock = timing.clock({ requestFrame: f => { due = f; }, cancelFrame: () => {} }, () => ({ level: 'calm', mode: 'mains' }));
  const frame = () => { clock.requestFrame(() => { t += 2; timing.mark('areas'); }); due(t); };
  frame(); await jobs();
  t += 400; timing.mark('areas'); timing.mark('regions');
  frame(); await jobs(); frame();
  const { areas, regions } = timing.take().ms;
  assert.deepEqual([areas, regions], [[2, 2], [0, 0]]);
});

test('the pace the weather asked for is told with the frame after which it did', async () => {
  let t = 0, due = null;
  const timing = createTiming({ now: () => t }), clock = timing.clock({ requestFrame: f => { due = f; }, cancelFrame: () => {} }, () => ({ level: 'active', mode: 'mains' }));
  assert.equal(timing.weatherAsked('fast'), 'fast', 'before any frame');
  for (const asked of ['drift', 'still', null, 'active', null]) {
    clock.requestFrame(() => {}); due(t += 30);
    if (asked) assert.equal(timing.weatherAsked(asked), asked);
    await jobs();
  }
  const { levels, weather } = timing.take();
  assert.deepEqual([levels, weather], ['aaaa', 'dssa'], 'one that says nothing asks for nothing');
});

test('worlds are counted from the one the page began with, and what came is told with its time', () => {
  let t = 5;
  const timing = createTiming({ now: () => t });
  timing.startsWithWorld();
  timing.worldCame(); t = 8.26; timing.worldCame(); timing.pointerCame(40, 50);
  const { worlds, pointer } = timing.take();
  assert.deepEqual([worlds, pointer], [[[2, 5], [3, 8.3]], [[8.3, 40, 50]]]);
  timing.worldCame();
  assert.deepEqual(timing.take().worlds, [[4, 8.3]]);
});

test('a part that throws is timed too, and one outside of any frame is nobody\'s', () => {
  let t = 0;
  const timing = createTiming({ now: () => t }), fails = timing.timed('pacing', () => { t += 3; throw new Error('oops'); });
  assert.throws(fails, /oops/);
  timing.mark('moving');
  assert.deepEqual(timing.take().at, []);
});
