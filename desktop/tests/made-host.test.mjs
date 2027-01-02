// The app's side of a person's own companions (app/made-host.js), with an app that answers when the test says so:
// the answer before or after the event, late, or never.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createMadeHost } from '../app/made-host.js';

const A = 'my-aaaaaaaaaaaa', B = 'my-bbbbbbbbbbbb';
const turn = () => new Promise(done => setImmediate(done));
const change = (id, rev, text) => ({ id, rev, text });
const START = { rev: 3, files: [change(A, 2, 'one')] };

// An app whose requests wait: `asked` has them in order, each with ok(answer) and fail(code, now).
// heard: the changes passed on; screens: who is on screen, each time that was said.
function setUp(options = {}) {
  const asked = [], heard = [], screens = [];
  const invoke = (command, args) => new Promise((ok, no) => asked.push({ command, args, ok, fail: (code, now) => no({ code, message: `the app says ${code}`, ...(now && { now }) }) }));
  const host = createMadeHost({ made: START, invoke, screen: companions => screens.push(companions), ...options });
  host.subscribe(one => heard.push(one));
  return { host, asked, heard, screens, cast: (rev, companions) => host.hear({ type: 'cast', rev, companions }) };
}

test('the two stores delete only the entry in the confirmation and follow the new problem list', async () => {
  const file = A + '.damaged.json', problem = { id: A, file, problem: 'damaged', stamp: 'first' };
  const { host, asked, heard } = setUp({ madeProblems: [problem], draftProblems: [problem] });
  for (const draft of [false, true]) {
    const store = draft ? host.drafts : host, command = draft ? 'draft_delete' : 'made_delete';
    const entry = store.problemEntry(store.problems()[0]);
    const old = entry.remove();
    await turn();
    const request = asked.at(-1);
    assert.deepEqual([request.command, request.args], [command, { id: A, on: 0, entry: { file, stamp: 'first' } }]);
    host.hear({ type: 'fileProblems', draft, rev: 5, problems: [{ ...problem, stamp: 'second' }] });
    request.fail('changed');
    await assert.rejects(old, { code: 'changed' });
    const done = store.problemEntry(store.problems()[0]).remove();
    await turn();
    assert.equal(asked.at(-1).args.entry.stamp, 'second');
    asked.at(-1).ok(change(A, 6, null));
    assert.equal(await done, true);
    assert.deepEqual(store.problems(), []);
    assert.deepEqual(heard, []);
    const numbered = store.problemEntry({ id: A, rev: 8 }).remove();
    await turn();
    assert.deepEqual(asked.at(-1).args, { id: A, on: 8, entry: { file: A + '.json', stamp: null } });
    asked.at(-1).ok({ refused: 'gone' });
    assert.equal(await numbered, false);
  }
});

test('a late problem list cannot bring back a repaired file or suppress a different one', () => {
  const active = { id: A, file: A + '.json', stamp: 'one', problem: 'damaged' };
  const aside = { ...active, file: A + '.damaged.json' };
  const { host } = setUp({ madeProblems: [active] });
  host.hear({ type: 'madeSaved', id: A, rev: 7, text: 'fixed' });
  host.hear({ type: 'fileProblems', rev: 6, problems: [active, aside] });
  assert.deepEqual(host.problems(), [aside]);
  host.hear({ type: 'fileProblems', rev: 8, problems: [active] });
  assert.deepEqual(host.problems(), [active]);
});

test('it lists what the app had, and asks the app for each change', async () => {
  const { host, asked } = setUp();
  assert.deepEqual(await host.list(), START);
  for (const [ask, command, args, answer, result] of [
    [() => host.save(B, 'two', 0), 'made_save', { id: B, text: 'two', on: 0 }, { id: B, rev: 4 }, change(B, 4, 'two')],   // (the app doesn't send the text back)
    [() => host.remove(A, 2), 'made_delete', { id: A, on: 2 }, change(A, 5, null), change(A, 5, null)],
    [() => host.restore(A, 5), 'made_restore', { id: A, on: 5 }, change(A, 6, 'one'), change(A, 6, 'one')],
    [() => host.setOnScreen(B, true), 'set_on_screen', { id: B, on: true }, { rev: 7, companions: [B] }, true],
  ]) {
    const answered = ask();
    await turn();
    assert.deepEqual([asked.at(-1).command, asked.at(-1).args], [command, args]);
    asked.at(-1).ok(answer);
    assert.deepEqual(await answered, result);
  }
});

test('every change the app tells of is passed on with its number, as it comes', () => {
  const { host, heard } = setUp();
  host.hear({ type: 'madeSaved', id: A, rev: 5, text: 'two' });
  host.hear({ type: 'madeRemoved', id: A, rev: 6 });
  host.hear({ type: 'madeSaved', id: B, rev: 4, text: 'late' });
  assert.deepEqual(heard, [change(A, 5, 'two'), change(A, 6, null), change(B, 4, 'late')]);
});

test('one request at a time for each companion, in order; the others go on meanwhile', async () => {
  const { host, asked } = setUp();
  const all = [host.save(A, 'two', 2), host.setOnScreen(A, true), host.setOnScreen(A, false), host.remove(A, 2), host.save(B, 'other', 0), host.setOnScreen('clippy', true)];
  await turn();
  assert.deepEqual(asked.map(a => a.command + ' ' + a.args.id), [`made_save ${A}`, `made_save ${B}`, 'set_on_screen clippy']);
  asked[0].fail('write-failed');                             // the next goes on whatever became of this one
  let done = false;
  const settled = host.settled().then(() => { done = true; });
  for (let i = 1; i < 6; i++) {
    await turn();
    assert.equal(done, false);
    asked[i].ok({ rev: 10 + i, companions: [] });
  }
  await settled;
  assert.deepEqual((await Promise.allSettled(all)).map(r => r.status), ['rejected', ...Array(5).fill('fulfilled')]);
  assert.deepEqual(asked.filter(a => a.args.id === A).map(a => [a.command, a.args.on]), [['made_save', 2], ['set_on_screen', true], ['set_on_screen', false], ['made_delete', 2]]);
});

test('what the app refuses rejects with its code and with what is kept', async () => {
  const { host, asked, heard } = setUp(), now = change(A, 9, 'newer');
  for (const ask of [() => host.save(A, 'two', 2), () => host.remove(A, 2), () => host.restore(A, 2)]) {
    const answer = assert.rejects(ask(), { code: 'changed', now });
    await turn();
    asked.at(-1).fail('changed', now);
    await answer;
  }
  assert.deepEqual(heard, []);
});

test('who is on screen is what the app said with the highest number, in whatever order it comes', async () => {
  // Turned on, then somebody deleted it: two lists, the second one the newer. One of them comes as an answer (or as
  // a refusal: on screen, but not saved) and as an event, the other as an event.
  const older = { rev: 4, companions: ['bit', A] }, newer = { rev: 6, companions: ['bit'] };
  for (const works of [true, false]) for (const order of [['answer', 'older', 'newer'], ['older', 'newer', 'answer'], ['older', 'answer', 'newer'], ['newer', 'answer', 'older'], ['answer', 'newer', 'older'], ['newer', 'older', 'answer']]) {
    const { host, asked, screens, cast } = setUp();
    const answer = host.setOnScreen(A, true).then(() => 'done', error => error.code);
    await turn();
    for (const what of order) {
      if (what !== 'answer') { const { rev, companions } = { older, newer }[what]; cast(rev, companions); continue; }
      if (works) asked[0].ok(older); else asked[0].fail('list-not-saved', older);
      assert.equal(await answer, works ? 'done' : 'list-not-saved');
      assert.notEqual(screens.length, 0, 'it is known by the time of the answer');
    }
    assert.deepEqual(screens, order.indexOf('newer') === 0 ? [['bit']] : [['bit', A], ['bit']], order.join());
  }
  // What the window started with isn't older than itself.
  const { screens, cast } = setUp();
  cast(3, ['nobody']);
  assert.deepEqual(screens, []);
});

test('the answer says whether it is on screen by the newest list, not by the one it came with', async () => {
  for (const [on, listed, later, result] of [[true, [A], ['bit'], false], [true, [A], [A, 'bit'], true], [false, [], [A], true]]) {
    const { host, asked, cast } = setUp(), answer = host.setOnScreen(A, on);
    await turn();
    cast(6, later);                                          // somebody else's change, heard before the answer
    asked[0].ok({ rev: 4, companions: listed });
    assert.equal(await answer, result);
  }
});

test('in a run that saves nothing, that is no failure of each request', async () => {
  const { host, asked, screens } = setUp({ savesList: false });
  const answer = host.setOnScreen(A, true);
  await turn();
  asked[0].fail('list-not-saved', { rev: 4, companions: [A] });
  await answer;
  assert.deepEqual(screens, [[A]]);
  const back = host.restore(A, 4);
  await turn();
  asked[1].fail('list-not-saved', change(A, 5, 'one'));
  assert.deepEqual(await back, change(A, 5, 'one'));
  const other = assert.rejects(host.setOnScreen(A, false), { code: 'not-found' });
  await turn();
  asked[2].fail('not-found');
  await other;
});

// ---------- drafts ----------
test('drafts are asked for and told of in the same way, with numbers of their own', async () => {
  const drafts = { rev: 2, files: [change(A, 2, 'a drawing')] }, draftProblems = [{ id: B, problem: 'newer', file: `${B}.json` }];
  const { host, asked, heard } = setUp({ drafts, draftProblems }), told = [];
  host.drafts.subscribe(one => told.push(one));
  assert.deepEqual(await host.drafts.list(), { ...drafts, problems: draftProblems });
  for (const [ask, command, args, answer, result] of [
    [() => host.drafts.save(A, 'two', 2), 'draft_save', { id: A, text: 'two', on: 2 }, { id: A, rev: 3 }, change(A, 3, 'two')],
    [() => host.drafts.remove(A, 3), 'draft_delete', { id: A, on: 3 }, change(A, 4, null), change(A, 4, null)],
    [() => host.drafts.restore(A), 'draft_restore', { id: A }, change(A, 5, 'two'), change(A, 5, 'two')],
    [() => host.drafts.remove(A), 'draft_delete', { id: A, on: null }, change(A, 6, null), change(A, 6, null)],
    // (Used: the app looks whether what it was used in still has that number.)
    [() => host.drafts.remove(A, 5, { into: B, rev: 4 }), 'draft_delete', { id: A, on: 5, used: true, into: B, intoRev: 4 }, change(A, 6, null), change(A, 6, null)],
    [() => host.drafts.remove(A, 5, true), 'draft_delete', { id: A, on: 5, used: true }, change(A, 6, null), change(A, 6, null)],
  ]) {
    const answered = ask();
    await turn();
    assert.deepEqual([asked.at(-1).command, asked.at(-1).args], [command, args]);
    asked.at(-1).ok(answer);
    assert.deepEqual(await answered, result);
  }
  host.hear({ type: 'draftSaved', id: A, rev: 7, text: 'three' });
  host.hear({ type: 'draftRemoved', id: A, rev: 8 });
  host.hear({ type: 'madeSaved', id: A, rev: 4, text: 'a companion' });
  assert.deepEqual([told, heard], [[change(A, 7, 'three'), change(A, 8, null)], [change(A, 4, 'a companion')]]);
  assert.deepEqual(await setUp().host.drafts.list(), { rev: 0, files: [], problems: [] }, 'an app without any has none');
});

test('a companion waits for no draft and no draft for a companion, and the closing window for both', async () => {
  const { host, asked } = setUp();
  const all = [host.drafts.save(A, 'one', 0), host.drafts.remove(A), host.save(A, 'two', 2), host.remove(A, 4)];
  await turn();
  assert.deepEqual(asked.map(a => a.command), ['draft_save', 'made_save'], 'one of each at a time');
  let done = false;
  const settled = host.settled().then(() => { done = true; });
  asked[1].ok({ id: A, rev: 4 });
  await turn();
  asked[2].ok(change(A, 5, null));
  await turn();
  assert.deepEqual([asked.map(a => a.command), done], [['draft_save', 'made_save', 'made_delete'], false]);
  asked[0].fail('write-failed');
  await turn();
  asked[3].ok(change(A, 1, null));
  await settled;
  assert.deepEqual((await Promise.allSettled(all)).map(r => r.status), ['rejected', 'fulfilled', 'fulfilled', 'fulfilled']);
});
