// How an editor's host is told of its steps (maker/editor/telling.js): the newest of several made quickly, and never none.
import test from 'node:test';
import assert from 'node:assert/strict';

const page = new EventTarget(), sheet = Object.assign(new EventTarget(), { hidden: false });
Object.assign(globalThis, { addEventListener: page.addEventListener.bind(page), removeEventListener: page.removeEventListener.bind(page), document: sheet });
const { createTelling } = await import('../maker/editor/telling.js');
const open = (answer = about => `kept ${about}`) => { const told = [], telling = createTelling(about => { told.push(about); return answer(about); }); return { told, telling }; };

test('of steps made quickly one after the other the newest is told, once', async () => {
  const { told, telling } = open(), first = telling.step(1), second = telling.step(2);
  assert.deepEqual(told, []);
  telling.now(); telling.now();
  assert.deepEqual([told, await first, await second], [[2], null, 'kept 2']);
  telling.end();
});

test('what the host says goes to that step, also when it can’t', async () => {
  const { telling } = open(() => { throw new Error('no room'); }), step = telling.step(1);
  telling.now();
  await assert.rejects(step, /no room/);
  const slow = open(async () => false), one = slow.telling.step(1);
  slow.telling.now();
  assert.equal(await one, false);
  telling.end(); slow.telling.end();
});

test('a page that is hidden or left tells what waits, and not any more once it’s over', () => {
  const { told, telling } = open();
  telling.step(1); sheet.dispatchEvent(new Event('visibilitychange')); assert.deepEqual(told, [], 'it can be seen');
  sheet.hidden = true; sheet.dispatchEvent(new Event('visibilitychange')); assert.deepEqual(told, [1]);
  telling.step(2); page.dispatchEvent(new Event('pagehide')); assert.deepEqual(told, [1, 2]);
  telling.end(); telling.step(3); page.dispatchEvent(new Event('pagehide')); assert.deepEqual(told, [1, 2]);
});

test('a step the host makes while it’s told is told by itself', () => {
  const told = [], telling = createTelling(about => { told.push(about); if (about === 1) telling.step(2); });
  telling.step(1); telling.now(); assert.deepEqual(told, [1]); telling.now(); assert.deepEqual(told, [1, 2]);
  telling.end();
});
