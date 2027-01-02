// The page's side of a recorded move (maker/editor/recorded.js), with a worker that is only pretended: two at once, one that is left, one that says
// nothing, a browser without workers.
import { afterEach, beforeEach, mock, test } from 'node:test';
import assert from 'node:assert/strict';
import { createRecorder } from '../maker/editor/recorded.js';

let workers;
class FakeWorker {
  constructor(url) { this.url = String(url); this.told = []; this.isThere = true; workers.push(this); }
  postMessage(data) { this.told.push(data); }
  terminate() { this.isThere = false; }
  says(data) { this.onmessage?.({ data }); }
  get films() { return this.told.filter(({ record }) => record).map(({ film }) => film); }
}
const CAT = { id: 'my-000000000001', name: 'Cat' }, FLOWS = { as: 'idle', id: 'pourdown' }, WALK = { as: 'walk', id: null }, cut = n => ({ ground: [], fine: { ms: n }, small: { ms: n } });
// (What was answered so far, once everything that waits for it has run.)
const now = async promise => { await new Promise(done => setImmediate(done)); return Promise.race([promise, Promise.resolve('waits')]); };
const signal = () => { const by = new AbortController(); return [by.signal, () => by.abort()]; };

beforeEach(() => { workers = []; globalThis.Worker = FakeWorker; mock.timers.enable({ apis: ['setTimeout'] }); });
afterEach(() => { mock.timers.reset(); delete globalThis.Worker; });

test('a move is recorded once, and kept for the next time', async () => {
  const recorder = createRecorder(), first = recorder.recorded(CAT, FLOWS), [worker] = workers;
  assert.match(worker.url, /maker\/film-worker\.js$/);
  assert.deepEqual(worker.told, []);                           // (not before it says that it's ready)
  worker.says({ ready: true });
  assert.deepEqual(worker.told, [{ film: 1, record: true, design: JSON.stringify(CAT), move: FLOWS }]);
  worker.says({ film: 1, alive: true });
  assert.equal(await now(first), 'waits');
  worker.says({ film: 1, done: true, cut: cut(5) });
  assert.deepEqual(await first, cut(5));
  assert.equal(await recorder.recorded(CAT, FLOWS), await first);
  assert.equal(worker.told.length, 1);
  recorder.recorded({ ...CAT, name: 'Other' }, FLOWS);         // (another design is another film)
  assert.equal(worker.told.length, 2);
  recorder.destroy();
});

test('two at once: one after the other, and the same one only once', async () => {
  const recorder = createRecorder(), one = recorder.recorded(CAT, FLOWS), two = recorder.recorded(CAT, WALK), again = recorder.recorded(CAT, FLOWS), [worker] = workers;
  worker.says({ ready: true });
  assert.deepEqual(worker.films, [1]);
  worker.says({ film: 1, done: true, cut: cut(1) });
  assert.deepEqual([await one, await again, await now(two)], [cut(1), cut(1), 'waits']);
  assert.deepEqual(worker.films, [1, 2]);
  worker.says({ film: 2, done: true, cut: cut(2) });
  assert.deepEqual(await two, cut(2));
  assert.equal(workers.length, 1);
  recorder.destroy();
});

test('whoever leaves gets nothing, the worker is told to stop, and the next one begins when it has', async () => {
  const recorder = createRecorder(), [left, leave] = signal(), one = recorder.recorded(CAT, FLOWS, { signal: left }), two = recorder.recorded(CAT, WALK), [worker] = workers;
  worker.says({ ready: true });
  leave();
  assert.equal(await one, null);
  assert.deepEqual(worker.told.at(-1), { stop: 1 });
  assert.deepEqual(worker.films, [1]);
  worker.says({ film: 1, done: true, cut: null });
  assert.deepEqual(worker.films, [1, 2]);
  worker.says({ film: 2, done: true, cut: cut(2) });
  assert.deepEqual(await two, cut(2));
  recorder.destroy();
});

test('left while it waits for its turn: it never begins; left and asked for again: it is made once more', async () => {
  const recorder = createRecorder(), [left, leave] = signal(), one = recorder.recorded(CAT, FLOWS, { signal: left }), [other, leaveOther] = signal(), two = recorder.recorded(CAT, WALK, { signal: other }), [worker] = workers;
  worker.says({ ready: true });
  leaveOther();
  assert.equal(await two, null);
  leave();
  const again = recorder.recorded(CAT, FLOWS);
  worker.says({ film: 1, done: true, cut: null });
  assert.equal(await one, null);
  assert.deepEqual(worker.films, [1, 2]);
  assert.deepEqual(worker.told.at(-1).move, FLOWS);
  worker.says({ film: 2, done: true, cut: cut(3) });
  assert.deepEqual(await again, cut(3));
  recorder.destroy();
});

test('left and asked for again at once: it gets a recording of its own, whatever becomes of the one that was left', async () => {
  // The worker says nothing any more: that is the end of the old one only.
  const recorder = createRecorder(), [left, leave] = signal(), one = recorder.recorded(CAT, FLOWS, { signal: left });
  workers[0].says({ ready: true });
  mock.timers.tick(1000); workers[0].says({ film: 1, alive: true });
  mock.timers.tick(2000);
  leave();
  const again = recorder.recorded(CAT, FLOWS);
  assert.equal(await one, null);
  mock.timers.tick(1000);
  assert.deepEqual([await now(again), workers.length, workers[0].isThere], ['waits', 2, false]);
  workers[1].says({ ready: true });
  // It has all of its time.
  for (let n = 0; n < 9; n++) { mock.timers.tick(2000); workers[1].says({ film: 2, alive: true }); }
  assert.equal(await now(again), 'waits');
  workers[1].says({ film: 2, done: true, cut: cut(6) });
  assert.deepEqual(await again, cut(6));
  recorder.destroy();
});

test('left and asked for again just as it got done: what came of it is good for both', async () => {
  const recorder = createRecorder(), [left, leave] = signal(), one = recorder.recorded(CAT, FLOWS, { signal: left }), [worker] = workers;
  worker.says({ ready: true });
  leave();
  const again = recorder.recorded(CAT, FLOWS), then = recorder.recorded(CAT, WALK);
  worker.says({ film: 1, done: true, cut: cut(7) });
  assert.deepEqual([await one, await again], [null, cut(7)]);
  assert.deepEqual([worker.films, worker.told.at(-1).move], [[1, 2], WALK]);
  worker.says({ film: 2, done: true, cut: cut(8) });
  assert.deepEqual(await then, cut(8));
  // Left twice, nobody waits: nothing more is recorded.
  const [other, leaveOther] = signal(), three = recorder.recorded(CAT, { as: 'idle', id: 'peekaboo' }, { signal: other }), [third, leaveThird] = signal();
  leaveOther();
  const four = recorder.recorded(CAT, { as: 'idle', id: 'peekaboo' }, { signal: third });
  leaveThird();
  worker.says({ film: 3, done: true, cut: { reason: 'failed' } });
  assert.deepEqual([await three, await four, worker.films], [null, null, [1, 2, 3]]);
  const five = recorder.recorded(CAT, { as: 'idle', id: 'peekaboo' });
  worker.says({ film: 4, done: true, cut: cut(9) });
  assert.deepEqual(await five, cut(9), 'that it failed with nobody there is no answer for the next one');
  recorder.destroy();
});

test('one that two wait for goes on when only one of them leaves', async () => {
  const recorder = createRecorder(), [left, leave] = signal(), one = recorder.recorded(CAT, FLOWS, { signal: left }), two = recorder.recorded(CAT, FLOWS), [worker] = workers;
  worker.says({ ready: true });
  leave();
  assert.equal(await one, null);
  assert.ok(!worker.told.some(data => 'stop' in data));
  worker.says({ film: 1, done: true, cut: cut(4) });
  assert.deepEqual(await two, cut(4));
  recorder.destroy();
});

test('a worker that says nothing any more is given up, also one that never gets done, and the next move gets a new one', async () => {
  const recorder = createRecorder(), one = recorder.recorded(CAT, FLOWS), two = recorder.recorded(CAT, WALK);
  workers[0].says({ ready: true });
  mock.timers.tick(2900); workers[0].says({ film: 1, alive: true });
  mock.timers.tick(2900);
  assert.equal(await now(one), 'waits');
  mock.timers.tick(200);
  assert.deepEqual(await one, { reason: 'stuck' });
  assert.ok(!workers[0].isThere);
  workers[1].says({ ready: true });
  for (let n = 0; n < 10; n++) { mock.timers.tick(2000); workers[1].says({ film: 2, alive: true }); }
  assert.deepEqual(await two, { reason: 'stuck' });
  const again = recorder.recorded(CAT, FLOWS);                 // (that isn't kept: the computer may only have been busy)
  workers[2].says({ ready: true });
  workers[2].says({ film: 3, done: true, cut: cut(1) });
  assert.deepEqual(await again, cut(1));
  recorder.destroy();
});

test('one that can\'t be had in pictures says why, and that is kept', async t => {
  const told = t.mock.method(console, 'error', () => {}), recorder = createRecorder(), one = recorder.recorded(CAT, FLOWS), [worker] = workers;
  worker.says({ ready: true });
  worker.says({ film: 1, done: true, cut: { reason: 'failed' }, failed: 'It threw' });
  assert.deepEqual([await one, await recorder.recorded(CAT, FLOWS)], [{ reason: 'failed' }, { reason: 'failed' }]);
  assert.equal(told.mock.calls[0].arguments[0], 'It threw');
  assert.equal(worker.films.length, 1);
  recorder.destroy();
});

test('no worker, one that can\'t draw, one that can\'t be loaded and one that never starts: none of them can', async () => {
  const unable = { reason: 'unable' }, tries = [() => { globalThis.Worker = class { constructor() { throw new Error('No workers here'); } }; }, () => workers[0].says({ ready: false }), () => workers[0].onerror({}), () => mock.timers.tick(10000)];
  for (const fails of tries) {
    workers = []; globalThis.Worker = FakeWorker;
    if (fails === tries[0]) fails();
    const recorder = createRecorder(), one = recorder.recorded(CAT, FLOWS);
    if (fails !== tries[0]) fails();
    assert.deepEqual([await one, await recorder.recorded(CAT, WALK)], [unable, unable]);
    assert.ok(workers.every(({ isThere }) => !isThere));
    recorder.destroy();
  }
});

test('the last twenty are kept, and the one used last longest', async () => {
  const recorder = createRecorder(), make = async n => { const one = recorder.recorded(CAT, { as: 'idle', id: `move${n}` }), worker = workers[0]; if (!n) worker.says({ ready: true }); const film = worker.films.at(-1); worker.says({ film, done: true, cut: cut(n) }); return one; };
  for (let n = 0; n < 20; n++) await make(n);
  await make(0);                                               // (used again: now 1 is the oldest)
  assert.equal(workers[0].films.length, 20);
  await make(20);
  await make(0);
  assert.equal(workers[0].films.length, 21);
  await make(1);
  assert.equal(workers[0].films.length, 22);
  recorder.destroy();
});

test('the worker goes when there has been nothing to do for a while, and all of it with the recorder', async () => {
  const recorder = createRecorder(), one = recorder.recorded(CAT, FLOWS);
  workers[0].says({ ready: true }); workers[0].says({ film: 1, done: true, cut: cut(1) });
  await one;
  mock.timers.tick(9000);
  assert.ok(workers[0].isThere);
  mock.timers.tick(1000);
  assert.ok(!workers[0].isThere);
  const two = recorder.recorded(CAT, WALK);
  workers[1].says({ ready: true });
  recorder.destroy();
  assert.deepEqual([await two, await recorder.recorded(CAT, WALK)], [null, null]);
  assert.ok(!workers[1].isThere);
});
