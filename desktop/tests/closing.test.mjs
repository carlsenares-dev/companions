// The settings window before it closes (app/closing.js), with a menu and requests that end when the test says so.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createClosing } from '../app/closing.js';
import { t } from '../../ui/strings.js';

const AGAIN = ' Close the window again to close it anyway.';
const later = () => { let end; const promise = new Promise(resolve => { end = resolve; }); return { promise, end }; };

// every: how often it looks whether all is saved, after the window stayed open.
function setUp({ settled = async () => [], finish = async () => {}, unsaved = () => false, sendNow, limit = 40, every = 200 } = {}) {
  const done = [], said = [];
  const closing = createClosing({ limit, every, settled, text: t, sendNow,
    menu: { finish() { done.push('finish'); return finish(); }, unsaved, lock: on => done.push(on ? 'lock' : 'unlock') },
    answer: async ({ ticket, stay }) => { done.push(`${stay ? 'stay' : 'close'} ${ticket}`); }, say: words => said.push(words) });
  return { closing, done, said };
}

test('with nothing under way it closes: what is typed is taken over first, then nothing can be changed', async () => {
  const { closing, done, said } = setUp(), closed = closing.close(1);
  assert.deepEqual(done, ['finish', 'lock'], 'in one step: nothing can be typed in between');
  await closed;
  assert.deepEqual([done, said], [['finish', 'lock', 'close 1', 'unlock'], [null]]);
});

test('it waits for what is under way, also for what the menu saves only then', async () => {
  const save = later(), typed = later(), other = later();
  const { closing, done } = setUp({ limit: 2000, settled: () => other.promise, finish: async () => { closing.track('Nova', typed.promise); } });
  const answer = closing.track('Alex', save.promise);
  const closed = closing.close(1);
  for (const [request, value] of [[save, { id: 'a' }], [typed, { id: 'b' }], [other, []]]) {
    await new Promise(setImmediate);
    assert.deepEqual(done, ['finish', 'lock']);
    request.end(value);
  }
  await closed;
  assert.deepEqual([done.at(-2), await answer], ['close 1', { id: 'a' }]);
});

test('what waits to be sent goes at once, before anything it could have to wait for', async () => {
  const stuck = later(), sent = [];
  const { closing, done } = setUp({ sendNow: () => sent.push(done.join()) });
  closing.track('Alex', stuck.promise);
  const closed = closing.close(1);
  assert.deepEqual(sent, ['finish'], 'after what is typed was taken over');
  await closed;
  assert.equal(done.at(-2), 'stay 1');
  stuck.end({ id: 'a' });                    // (else it goes on looking whether all is saved)
});

test('what was refused keeps the window open and is said; the next time only what is new counts', async () => {
  const { closing, done, said } = setUp();
  const save = later();
  closing.track('Alex', save.promise);
  const closed = closing.close(1);
  save.end({ refused: { text: 'It could not be saved.' } });
  await closed;
  assert.deepEqual([done, said], [['finish', 'lock', 'stay 1', 'unlock'], [null, `Alex: It could not be saved.${AGAIN}`]]);
  await closing.close(2);
  assert.deepEqual([done.slice(4), said.at(-1)], [['finish', 'lock', 'close 2', 'unlock'], null]);
});

test('one refused before the window closes was said where it happened', async () => {
  const { closing, done } = setUp();
  await closing.track('Alex', Promise.resolve({ refused: { text: 'No.' } }));
  await new Promise(setImmediate);
  await closing.close(1);
  assert.equal(done.at(-2), 'close 1');
});

test('a setting the app did not take keeps it open too', async () => {
  let wrong = ['A setting could not be saved.'];
  const { closing, done, said } = setUp({ settled: async () => wrong });
  await closing.close(1);
  assert.deepEqual([done.at(-2), said.at(-1)], ['stay 1', `A setting could not be saved.${AGAIN}`]);
  wrong = [];
});

test('what would be lost with the window keeps it open and is said, first of all, also when something else takes too long', async () => {
  for (const isStuck of [false, true]) {
    let isLost = true;
    const stuck = later(), { closing, done, said } = setUp({ finish: async () => (isLost ? 'Sunset is lost.' : null), unsaved: () => isLost, settled: async () => (isLost ? ['A setting could not be saved.'] : []), every: 5 });
    if (isStuck) closing.track('Alex', stuck.promise);
    await closing.close(1);
    const first = [done.at(-2), said.at(-1)];
    // Colored on, and kept: nothing that was said is true any more.
    isLost = false;
    stuck.end({ id: 'a' });
    await new Promise(resolve => setTimeout(resolve, 40));
    assert.deepEqual(first, ['stay 1', isStuck ? `Sunset is lost. Alex: ${t('closing.notYet')}${AGAIN}` : `Sunset is lost. A setting could not be saved.${AGAIN}`]);
    assert.deepEqual([done.at(-1), said.at(-1)], ['close 1', null]);
  }
});

test('after it stayed open, the app hears once nothing is unsaved any more, and not before', async () => {
  let wrong = ['A setting could not be saved.'], typed = true;
  const save = later(), { closing, done, said } = setUp({ settled: async () => wrong, unsaved: () => typed, every: 5 });
  const some = () => new Promise(resolve => setTimeout(resolve, 40));
  const quiet = async what => { const was = done.length; await some(); assert.equal(done.length, was, what); };
  await some();
  assert.deepEqual(done, [], 'nothing before a window has stayed');
  await closing.close(1);
  const words = said.at(-1);
  await quiet('a setting');
  wrong = [];
  await quiet('a name in its field');
  closing.track('Alex', save.promise);
  typed = false;
  await quiet('a change on its way');
  save.end({ id: 'a' });
  await some();
  assert.deepEqual(done, ['finish', 'lock', 'stay 1', 'unlock', 'close 1'], 'once');
  assert.deepEqual([words, said.at(-1)], [`A setting could not be saved.${AGAIN}`, null], 'what is said is not true any more');
  await quiet('it was said');
  // The same again, with its own ticket.
  wrong = ['A setting could not be saved.'];
  await closing.close(2);
  wrong = [];
  await some();
  assert.deepEqual(done.slice(5), ['finish', 'lock', 'stay 2', 'unlock', 'close 2']);
});

test('what was refused stays said when everything else is saved, but not what was only the same thing twice', async () => {
  for (const [why, last] of [['It is gone.', `Alex: It is gone. My companion: Full.${AGAIN}`], ['Full.', null]]) {
    let wrong = ['My companion: Full.'];
    const { closing, done, said } = setUp({ settled: async () => wrong, every: 5 }), save = later();
    closing.track(last ? 'Alex' : 'My companion', save.promise);
    const closed = closing.close(1);
    save.end({ refused: { text: why } });
    await closed;
    wrong = [];
    await new Promise(resolve => setTimeout(resolve, 40));
    assert.deepEqual([done.slice(2), said.at(-1)], [['stay 1', 'unlock', 'close 1'], last]);
  }
});

test('what takes too long is named; once it is through, that is taken back or says what became of it', async () => {
  for (const [value, last] of [[{ id: 'a' }, null], [{ refused: { text: 'It is gone.' } }, `Alex: It is gone.${AGAIN}`],
    [{ id: 'a', onScreen: true, unsaved: true }, `Alex: ${t('made.no.on-not-saved')}${AGAIN}`]]) {
    const { closing, done, said } = setUp();
    const save = later();
    closing.track('Alex', save.promise);
    await closing.close(1);
    assert.equal(done.at(-2), 'stay 1');
    assert.match(said.at(-1), /^Alex: .+ Close the window again to close it anyway\.$/);
    save.end(value);
    await new Promise(resolve => setTimeout(resolve, 10));
    assert.equal(said.at(-1), last);
  }
});

test('asked again meanwhile, it answers once, for the latest', async () => {
  const save = later(), { closing, done } = setUp({ limit: 2000 });
  closing.track('Alex', save.promise);
  const both = [closing.close(1), closing.close(2)];
  save.end({ id: 'a' });
  await Promise.all(both);
  assert.deepEqual(done, ['finish', 'lock', 'close 2', 'unlock']);
});
