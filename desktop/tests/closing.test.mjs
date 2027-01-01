// The settings window before it closes (app/closing.js), with a menu and requests that end when the test says so.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createClosing } from '../app/closing.js';
import { t } from '../../ui/strings.js';

const AGAIN = ' Close the window again to close it anyway.', QUIT_AGAIN = ' Quit again to quit anyway, or close only this window.';
const SAVED = 'Everything is saved now. Quit again to close the app.';
const later = () => { let end; const promise = new Promise(resolve => { end = resolve; }); return { promise, end }; };

// limit: how long the app gives it for its answer, when a test doesn't say. every: how often it looks whether all is saved, after the window stayed
// open. held(ticket): what the window that stays held, as the app says it to the answer. read: from when on what was said counts as read.
function setUp({ settled = async () => {}, notSaved = () => [], finish = async () => {}, unsaved = () => false, sendNow, limit = 40, every = 200, held = () => 'closing', read = 0 } = {}) {
  const done = [], said = [];
  const { track, close } = createClosing({ every, read, settled, notSaved, text: t, sendNow,
    menu: { finish() { done.push('finish'); return finish(); }, unsaved, lock: on => done.push(on ? 'lock' : 'unlock') },
    answer: async ({ ticket, stay }) => { done.push(`${stay ? 'stay' : 'close'} ${ticket}`); return stay ? held(ticket) : null; }, say: words => said.push(words) });
  return { closing: { track, close: (ticket, wait = limit) => close(ticket, wait) }, done, said };
}
const some = (ms = 40) => new Promise(resolve => setTimeout(resolve, ms));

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
  let wrong = [{ why: 'A setting could not be saved.' }];
  const { closing, done, said } = setUp({ notSaved: () => wrong });
  await closing.close(1);
  assert.deepEqual([done.at(-2), said.at(-1)], ['stay 1', `A setting could not be saved.${AGAIN}`]);
  wrong = [];
});

test('what would be lost with the window keeps it open and is said, first of all, also when something else takes too long', async () => {
  for (const isStuck of [false, true]) {
    let isLost = true;
    const stuck = later(), { closing, done, said } = setUp({ finish: async () => (isLost ? 'Sunset is lost.' : null), unsaved: () => isLost, notSaved: () => (isLost ? [{ why: 'A setting could not be saved.' }] : []), every: 5 });
    if (isStuck) closing.track('Alex', stuck.promise);
    await closing.close(1);
    const first = [done.at(-2), said.at(-1)];
    // Colored on, and kept: nothing that was said is true any more.
    isLost = false;
    stuck.end({ id: 'a' });
    await new Promise(resolve => setTimeout(resolve, 40));
    assert.deepEqual(first, ['stay 1', isStuck ? `Sunset is lost. Alex: ${t('closing.notYet')} A setting could not be saved.${AGAIN}` : `Sunset is lost. A setting could not be saved.${AGAIN}`]);
    assert.deepEqual([done.at(-1), said.at(-1)], ['close 1', null]);
  }
});

test('after it stayed open, the app hears once nothing is unsaved any more, and not before', async () => {
  let wrong = [{ why: 'A setting could not be saved.' }], typed = true;
  const save = later(), { closing, done, said } = setUp({ notSaved: () => wrong, unsaved: () => typed, every: 5 });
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
  wrong = [{ why: 'A setting could not be saved.' }];
  await closing.close(2);
  wrong = [];
  await some();
  assert.deepEqual(done.slice(5), ['finish', 'lock', 'stay 2', 'unlock', 'close 2']);
});

test('what was refused stays said when everything else is saved, but not what was only the same thing twice', async () => {
  for (const [why, last] of [['It is gone.', `Alex: It is gone. My companion: Full.${AGAIN}`], ['Full.', null]]) {
    let wrong = [{ about: 'My companion', why: 'Full.' }];
    const { closing, done, said } = setUp({ notSaved: () => wrong, every: 5, limit: 5000 }), save = later();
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

test('when the time is over it says everything that is not saved, not only what is under way, and what is through by then goes from it', async () => {
  const NOT_YET = t('closing.notYet'), save = later(), app = later();
  let left = [{ about: 'Sunset', why: null, of: 'bit 1' }, { about: 'Waves', why: 'Full.', of: 'bit 2' }];
  const { closing, done, said } = setUp({ settled: () => app.promise, notSaved: () => left, every: 5 });
  closing.track('Alex', save.promise, 'alex');
  await closing.close(1);
  assert.deepEqual([done.at(-2), said.at(-1)], ['stay 1', `Alex: ${NOT_YET} Sunset: ${NOT_YET} Waves: Full.${AGAIN}`]);
  // The app answers after all. One is still refused.
  left = [left[1]];
  save.end({ id: 'alex' });
  app.end();
  await new Promise(resolve => setTimeout(resolve, 40));
  assert.deepEqual([done.at(-1), said.at(-1)], ['unlock', `Waves: Full.${AGAIN}`]);
  left = [];
  await new Promise(resolve => setTimeout(resolve, 40));
  assert.deepEqual([done.at(-1), said.at(-1)], ['close 1', null], 'and then that is saved, too');
});

test('what is under way and unfinished at the same time is said once, with why when that is known; two of the same name are two', async () => {
  const NOT_YET = t('closing.notYet');
  for (const [left, says] of [
    [[{ about: 'Plum', why: null, of: 'bit 1' }], `Plum: ${NOT_YET}`],
    [[{ about: 'Damson', why: null, of: 'bit 1' }], `Damson: ${NOT_YET}`],
    [[{ about: 'Damson', why: 'Full.', of: 'bit 1' }], 'Damson: Full.'],
    [[{ about: 'Plum', why: 'Full.', of: 'clawd 1' }], `Plum: ${NOT_YET} Plum: Full.`],
  ]) {
    let now = left;
    const { closing, said } = setUp({ notSaved: () => now, every: 5 }), stuck = later();
    closing.track('Plum', stuck.promise, 'bit 1');
    await closing.close(1);
    assert.equal(said.at(-1), says + AGAIN);
    now = [];
    stuck.end({ id: 'a' });                  // (else it goes on looking whether all is saved)
  }
});

test('only when nothing better can be said it says that the last changes are not saved', async () => {
  const app = later(), { closing, done, said } = setUp({ settled: () => app.promise, every: 5 });
  await closing.close(1);
  assert.deepEqual([done.at(-2), said.at(-1)], ['stay 1', t('closing.settings') + AGAIN]);
  app.end();
  await new Promise(resolve => setTimeout(resolve, 40));
  assert.deepEqual([done.at(-1), said.at(-1)], ['close 1', null]);
});

test('asked again meanwhile, it answers once, for the latest', async () => {
  const save = later(), { closing, done } = setUp({ limit: 2000 });
  closing.track('Alex', save.promise);
  const both = [closing.close(1), closing.close(2)];
  save.end({ id: 'a' });
  await Promise.all(both);
  assert.deepEqual(done, ['finish', 'lock', 'close 2', 'unlock']);
});

// ---------- Quit ----------
test('after Quit it says how to quit anyway and how to close only the window, after closing how to do that', async () => {
  for (const [held, last] of [['quit', QUIT_AGAIN], ['closing', AGAIN], [null, AGAIN]]) {
    let wrong = [{ why: 'A setting could not be saved.' }];
    const { closing, said } = setUp({ notSaved: () => wrong, held: () => held, every: 5 });
    await closing.close(1);
    assert.equal(said.at(-1), `A setting could not be saved.${last}`);
    wrong = [];
    await some();
  }
});

test('the words stay those of Quit when they are said anew later', async () => {
  const save = later(), other = later();
  const { closing, done, said } = setUp({ held: () => 'quit', every: 5 });
  closing.track('Alex', save.promise);
  closing.track('Nova', other.promise);
  await closing.close(1);
  assert.equal(said.at(-1), `Alex: ${t('closing.notYet')} Nova: ${t('closing.notYet')}${QUIT_AGAIN}`);
  save.end({ refused: { text: 'It is gone.' } });
  other.end({ id: 'b' });
  await some();
  assert.deepEqual([done.at(-1), said.at(-1)], ['close 1', `Alex: It is gone.${QUIT_AGAIN}`]);
});

test('once everything is saved after Quit it says so, and only then', async () => {
  for (const isSlow of [false, true]) {
    let wrong = [{ why: 'A setting could not be saved.' }], typed = true;
    const save = later(), { closing, done, said } = setUp({ notSaved: () => wrong, unsaved: () => typed, held: () => 'quit', every: 5 });
    if (isSlow) closing.track('Alex', save.promise);
    await closing.close(1);
    const words = `${isSlow ? `Alex: ${t('closing.notYet')} ` : ''}A setting could not be saved.${QUIT_AGAIN}`;
    assert.equal(said.at(-1), words);
    wrong = [];
    save.end({ id: 'a' });
    await some();
    assert.equal(said.at(-1), words, 'a name is still in its field');
    typed = false;
    await some();
    assert.deepEqual([done.at(-1), said.slice(2)], ['close 1', [SAVED]], 'once');
    // Quit again.
    await closing.close(2);
    assert.deepEqual([done.at(-2), said.at(-1)], ['close 2', null]);
  }
});

test('the app says how long it may wait, and it waits longer when Quit comes while the window closes', async () => {
  const save = later(), { closing, done, said } = setUp({ held: () => 'quit', every: 5 });
  closing.track('Alex', save.promise);
  const both = [closing.close(1, 60), closing.close(2, 2000)];
  await some(150);
  assert.deepEqual(done, ['finish', 'lock'], 'the time of the first is over');
  save.end({ id: 'a' });
  await Promise.all(both);
  assert.deepEqual([done, said], [['finish', 'lock', 'close 2', 'unlock'], [null]], 'slow is not unsaved');
});

test('Quit that comes while the window already hears its answer is answered too, with what was not said yet', async () => {
  const save = later(), app = later();
  const { closing, done, said } = setUp({ held: ticket => (ticket === 1 ? app.promise : 'quit') });
  closing.track('Alex', save.promise);
  const closed = closing.close(1);
  save.end({ refused: { text: 'It could not be saved.' } });
  await some(10);
  assert.equal(done.at(-1), 'stay 1');
  const quit = closing.close(2);
  app.end(null);                             // (the first ticket counts for nothing any more)
  await Promise.all([closed, quit]);
  assert.deepEqual([done.slice(3), said], [['unlock', 'finish', 'lock', 'stay 2', 'unlock'], [null, null, `Alex: It could not be saved.${QUIT_AGAIN}`]]);
});

test('held once more while the app still hears that all was saved, it goes on looking', async () => {
  const heard = later(), slow = later(), second = later(), done = [];
  const { track, close } = createClosing({ every: 10, read: 0, settled: async () => {}, notSaved: () => [], text: t, say() {},
    menu: { finish: async () => {}, unsaved: () => false, lock() {} },
    answer: ({ ticket, stay }) => { done.push(`${stay ? 'stay' : 'close'} ${ticket}`); return stay ? Promise.resolve('quit') : ticket === 1 ? heard.promise : Promise.resolve(null); } });
  track('Alex', slow.promise);
  await close(1, 30);
  slow.end({ id: 'a' });
  await some(60);
  assert.deepEqual(done, ['stay 1', 'close 1'], 'the app has not answered that yet');
  track('Nova', second.promise);
  await close(2, 30);
  heard.end(null);
  await some(60);
  assert.deepEqual(done, ['stay 1', 'close 1', 'stay 2'], 'still unsaved');
  second.end({ id: 'b' });
  await some(60);
  assert.deepEqual(done, ['stay 1', 'close 1', 'stay 2', 'close 2'], 'and the app hears of it once');
});

test('it counts as read from when the page answered, as the app counts, however long that takes to come back', async () => {
  const { closing, done } = setUp({ read: 250, held: async () => { await some(200); return 'quit'; } }), save = later();
  closing.track('Alex', save.promise);
  const closed = closing.close(1);
  save.end({ refused: { text: 'No.' } });
  await closed;
  await some(100);                           // (300 since the answer, 100 since it came back)
  await closing.close(2);
  assert.equal(done.at(-2), 'close 2');
});

test('what nobody can have read yet is said again, and not when it was read', async () => {
  const { closing, done, said } = setUp({ held: ticket => (ticket === 1 ? 'closing' : 'quit'), read: 100 }), save = later();
  closing.track('Alex', save.promise);
  const closed = closing.close(1);
  save.end({ refused: { text: 'It could not be saved.' } });
  await closed;
  assert.equal(said.at(-1), `Alex: It could not be saved.${AGAIN}`);
  await closing.close(2);
  assert.deepEqual([done.at(-2), said.at(-1)], ['stay 2', `Alex: It could not be saved.${QUIT_AGAIN}`]);
  await some(150);
  await closing.close(3);
  assert.deepEqual([done.at(-2), said.at(-1)], ['close 3', null]);
});
