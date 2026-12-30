// What the menu does with a person's own companions when things take a while or go wrong (ui/made.js), with a page
// that is only remembered and a `made` that answers when told to. What is seen: tools/check-menu.mjs made. Files from
// somebody, and what was deleted: tools/made-files.test.mjs, with the real `made`.
// node --test tools/made-menu.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { Node, nodesIn as nodes, tick } from './lib/remembered-page.mjs';   // (first: the menu needs a page while it loads)
const { createMadeMenu } = await import('../ui/made.js'), { createUndo } = await import('../ui/undo.js'), { STRINGS } = await import('../ui/strings.js');
const { answersOn } = await import('./lib/menu-on.mjs');
const { createHistory } = await import('../ui/menu/history.js');

const words = (key, vars) => STRINGS[key]?.replace(/\{(\w+)\}/g, (_, name) => vars[name]);
const file = (name = 'skin.png') => new File([Uint8Array.of(0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A)], name);

// `made`: what differs from one with which everything works. on(id, name): it's there and on screen. rename(id, name): it has that name
// from now on; gives what `change` answers for it, with what was there and what it wrote.
function start(t, made = {}, more = {}) {
  let drawn = 0;
  const all = Object.create(null), companions = [], shown = [], container = new Node('div'), listeners = [];
  const undo = createUndo({ container, redraw() {} });
  const tell = change => { for (const fn of listeners) fn(change); };
  const menu = createMadeMenu({
    // (Nobody is asked here before a file is opened: that is in made-trust.test.mjs.)
    runtime: { inspect: { all }, getOptions: () => ({ companions, alive: true }), getPreference: () => 'false', on: (type, fn) => { listeners.push(fn); return () => {}; } },
    made: { on: () => () => {}, maxBytes: 9, maxFile: 40, isMade: () => true, get: () => ({ source: null, notes: null, locked: false }),
      addSkin: async () => ({ refused: { code: 'size', text: 'No.' } }), change: async id => ({ id }), useFile: async id => ({ id }), remove: async id => { gone(id); return { id }; }, ...made },
    container, undo, redraw() { drawn++; }, focus() {}, goTo() {}, leavePage() {}, hold() {}, seesCard: () => true, show: id => shown.push(id), showMake: () => shown.push('make'), ...more,
  });
  t.after(() => { menu.destroy(); undo.destroy(); });
  function on(id, name = id, plan = 'player') { all[id] = { design: { id, name, group: 'Yours', ...(plan && { plan }) } }; companions.push(id); tell({ type: 'designs', id }); return { id, onScreen: true }; }
  function rename(id, name) {
    const was = { design: { name: all[id].design.name } };
    all[id].design.name = name;
    tell({ type: 'designs', id });
    return { id, was, now: { design: { name } } };
  }
  function gone(id) { delete all[id]; if (companions.includes(id)) companions.splice(companions.indexOf(id), 1); tell({ type: 'designs', id }); }
  const find = (root, key) => [...nodes(root)].find(node => node.attributes?.['data-focus'] === key);
  return {
    menu, shown, drawn: () => drawn, on, gone, rename, companions, tell, of: id => all[id],
    said: () => container.children[0].textContent,
    offer: (from, what) => undo.offer(from, what, () => true), beside: undo.beside, nextChange: undo.clear,
    control: (id, key) => [menu.card(all[id]), menu.eyes(all[id])].map(root => root && find(root, key)).find(Boolean),
    remove(id) { find(menu.card(all[id]), 'made:delete').dispatchEvent(new Event('click')); return tick(); },
    rows: () => menu.deletedRows().map(({ id, failed }) => (failed ? [id, failed] : id)),
    undo(id) { menu.deletedRows().find(row => row.id === id).button.dispatchEvent(new Event('click')); return tick(); },
    openOther(id) { find(menu.card(all[id]), 'made:other').dispatchEvent(new Event('click')); },
    choose(...files) {
      const input = container.children.find(node => node.attributes['data-files'] === 'other');
      input.files = files;
      input.dispatchEvent(new Event('change'));
    },
    chooseOther(id, ...files) { this.openOther(id); this.choose(...files); },
    page: () => answersOn(menu.files()).textContent,
  };
}

// ---------- files ----------
test('what stands there while files are held over the menu is the same in front of the editor’s first question', async t => {
  const { createAround } = await import('../ui/around.js'), container = new Node('div'), undo = createUndo({ container, redraw() {} });
  const around = createAround({ runtime: { inspect: { all: {}, cast: [] }, getOptions: () => ({ companions: [], alive: true }), on: () => () => {} }, container, main: container, undo, focus: { lost() {}, goTo() {} }, redraw() {}, hold() {},
    made: { on: () => () => {}, isMade: () => true }, drawing: { menu: () => ({ takesPicture: () => true, destroy() {} }) }, frame: {} });
  t.after(() => { around.destroy(); undo.destroy(); });
  assert.deepEqual(around.dropWords(), [words('made.dropNow'), words('made.dropNowSub')]);
});

// (Which page Back leads to is the editor's: whenKept in tools/drawing-menu.test.mjs.)
test('Back from what was changed of an app’s icon leads to that app again where the menu has a way back of its own, else to the page that lists it', async t => {
  const { createAround } = await import('../ui/around.js');
  const whenKept = frame => {
    const container = new Node('div'), undo = createUndo({ container, redraw() {} }), asked = [];
    let ways = null;
    const around = createAround({ runtime: { inspect: { all: {}, cast: [] }, getOptions: () => ({ companions: [], alive: true }), on: () => () => {} }, container, main: container, undo, focus: { lost() {}, goTo() {} }, redraw() {}, hold() {},
      made: { on: () => () => {}, isMade: () => true }, drawing: { menu: () => ({ openNew: (...all) => asked.push(all), openPicture: (...all) => asked.push(all), destroy() {} }) },
      apps: {}, appIcons: { read: null, menu: ctx => { ways = ctx; return { left() {} }; } }, frame });
    t.after(() => { around.destroy(); undo.destroy(); });
    ways.change('what it became');
    ways.usePicture('a picture');
    return asked;
  };
  const openMake = () => {}, leaveApps = () => {};
  assert.deepEqual(whenKept({ openMake, leaveApps }), [['what it became', 'apps:change', null], ['a picture', 'apps:picture', null]]);
  assert.deepEqual(whenKept({ openMake }), [['what it became', 'apps:change', openMake], ['a picture', 'apps:picture', openMake]]);
});

test('one of several files is deleted again before the last is open: the others count, and the last one\'s page opens', async t => {
  const third = Promise.withResolvers();
  let n = 0;
  const m = start(t, { addSkin: async () => { if (++n === 3) await third.promise; return m.on(`c${n}`, `Kim ${n}`); } });
  const done = m.menu.takeFiles([file(), file(), file()]);
  while (n < 3) await tick();
  m.gone('c1');
  third.resolve();
  await done;
  assert.deepEqual(m.shown, ['c3']);
  assert.equal(m.said(), words('made.addedMany', { names: 'Kim 2, Kim 3' }));
  await m.menu.takeFiles([file()]);
  assert.deepEqual(m.shown, ['c3', 'c4']);
});

test('its page opens where there is something to look at: at its eyes, beside its skins, when they weren’t found for sure, at its card when it was there already, else as it is', async t => {
  let eyes = 'found', same = false;
  const pages = [], m = start(t, { addSkin: async () => ({ ...m.on('a', 'Kim'), ...(same && { same }) }), get: () => ({ source: null, notes: { eyes }, locked: false }) }, { show: (...to) => pages.push(to) });
  await m.menu.takeFiles([file()]);
  eyes = 'unsure';
  await m.menu.takeFiles([file()]);
  eyes = 'found'; same = true;
  await m.menu.takeFiles([file()]);
  assert.deepEqual(pages, [['a', undefined], ['a', 'skin'], ['a', 'made']]);
});

test('when none of them is left, no page opens', async t => {
  const m = start(t, { addSkin: async () => { m.on('a'); m.gone('a'); return { id: 'a', onScreen: true }; } });
  await m.menu.takeFiles([file()]);
  assert.deepEqual(m.shown, []);
  assert.equal(m.said(), '');
});

test('one that goes while another file\'s question is open leaves the page', async t => {
  let n = 0;
  const m = start(t, { addSkin: async () => (++n === 1 ? m.on('a', 'Kim') : { unsure: true }) });
  await m.menu.takeFiles([file(), file('drawing.png')]);
  assert.ok(m.page().includes(words('made.added', { name: 'Kim' })) && m.page().includes('drawing.png'));
  m.gone('a');
  assert.ok(!m.page().includes('Kim') && m.page().includes('drawing.png'));
});

test('on screen but not saved, or not on screen: said as it is, and under the switch until it changes', async t => {
  const under = id => m.menu.aboutScreen({ design: { id } })?.text;
  let answer = { onScreen: true, unsaved: true };
  const m = start(t, { addSkin: async () => ({ ...m.on('a', 'Kim'), ...answer }) });
  await m.menu.takeFiles([file()]);
  assert.equal(m.said(), words('made.addedUnsaved', { name: 'Kim' }));
  assert.equal(under('a'), STRINGS['made.no.on-not-saved']);
  m.tell({ type: 'onScreen', id: 'a', on: true });
  assert.equal(under('a'), STRINGS['made.no.on-not-saved'], 'the screen says what is known already');
  m.tell({ type: 'onScreen', id: 'a', on: false });
  assert.equal(under('a'), undefined);
  m.companions.length = 0;
  m.gone('a');
  answer = { onScreen: false };
  const { on } = m;
  m.on = (...args) => { on(...args); m.companions.length = 0; return { id: args[0] }; };
  await m.menu.takeFiles([file()]);
  assert.equal(m.said(), words('made.addedOff', { name: 'Kim' }));
  assert.equal(under('a'), STRINGS['made.no.not-on-screen']);
});

test('that one could not be put on screen is drawn also when it comes late, with its page open by then', async t => {
  const m = start(t);
  m.on('a');
  m.companions.length = 0;
  const before = m.drawn();
  m.menu.tellScreen('a', { onScreen: false });
  assert.deepEqual([m.drawn(), m.menu.aboutScreen(m.of('a')).text], [before + 1, STRINGS['made.no.not-on-screen']]);
  m.on('b');
  m.menu.tellScreen('b', { onScreen: true });
  assert.equal(m.drawn(), before + 1, 'nothing to say, nothing to draw');
});

test('a warning that is settled while other files are still opening does not come back', async t => {
  const second = Promise.withResolvers();
  let n = 0;
  const m = start(t, { addSkin: async () => { if (++n === 2) await second.promise; return { ...m.on(`c${n}`, `Kim ${n}`), unsaved: n === 1 }; }, setOnScreen: async id => ({ id, onScreen: true }) });
  const done = m.menu.takeFiles([file(), file()]), under = () => m.menu.aboutScreen({ design: { id: 'c1' } })?.text;
  while (n < 2) await tick();
  assert.equal(under(), STRINGS['made.no.on-not-saved'], 'said before the others are open');
  await m.menu.putOnScreen('c1', true);
  assert.equal(under(), undefined);
  second.resolve();
  await done;
  assert.equal(under(), undefined);
  assert.equal(m.said(), words('made.addedMany', { names: 'Kim 1, Kim 2' }));
});

// ---------- one made of an app's icon ----------
const BARROW = { design: {}, source: {}, name: 'Barrow' };
test('it is kept under an id of its own, its page opens and it is said; pressed "Use it" and gone elsewhere, it is only said', async t => {
  for (const isHere of [true, false]) {
    const wait = Promise.withResolvers(), asked = [];
    const m = start(t, { addDrawn: async (id, what) => { asked.push([id, what]); await wait.promise; return m.on(id, what.name, null); } });
    const done = m.menu.addMade(BARROW, () => isHere);
    assert.equal(m.menu.unsaved(), true, 'a window that closes waits for it');
    wait.resolve();
    const [[id, what]] = asked;
    assert.deepEqual([await done, what], [{ id }, { ...BARROW, begins: true }], 'its colors get names');
    assert.match(id, /^my-[0-9a-z]{12}$/);
    assert.deepEqual([m.shown, m.said(), m.menu.notices([])], [isHere ? [id] : [], words('made.added', { name: 'Barrow' }), []]);
  }
});

test('it could not be made: the answer says why, and when nobody is there any more it stands above the menu until it is closed', async t => {
  let refused = { code: 'too-many', text: 'Too many.' };
  const m = start(t, { addDrawn: async () => { if (!refused) throw new Error('no'); return { refused }; } }), says = () => m.menu.notices([]).map(({ text }) => text);
  assert.deepEqual(await m.menu.addMade(BARROW, () => true), { refused });
  assert.deepEqual([says(), m.shown], [[], []]);
  await m.menu.addMade(BARROW, () => false);
  assert.deepEqual([says(), m.menu.notices([{ text: 'Barrow: Too many. Close again.' }])], [['Barrow: Too many.'], []], 'once, also when the host says it');
  refused = { code: 'not-shown', text: 'Try another skin file.' };
  assert.deepEqual(await m.menu.addMade(BARROW, () => true), { refused: { code: 'not-shown', text: STRINGS['apps.no.not-shown'] } }, 'no word of a skin');
  await m.menu.addMade(BARROW, () => false);
  m.menu.notices([])[0].close();
  assert.deepEqual(says(), [`Barrow: ${STRINGS['apps.no.not-shown']}`]);
  refused = null;
  t.mock.method(console, 'error', () => {});
  assert.deepEqual(await m.menu.addMade(BARROW, () => true), { refused: { code: 'failed', text: STRINGS['made.no.failed'] } });
});

// ---------- several deletes ----------
test('Undo restores the companion but leaves the new page and its focus alone', async t => {
  const slow = Promise.withResolvers(), focused = [];
  const m = start(t, { restore: async id => { await slow.promise; return m.on(id); } }, { focus: (...keys) => focused.push(keys) });
  m.on('a');
  await m.remove('a');
  await m.undo('a');
  m.menu.left();
  focused.length = 0;
  slow.resolve();
  await tick();
  assert.deepEqual([m.companions, m.shown, focused], [['a'], [], []]);
});

test('Undo leaves the focus on another control of the same page, also when refused', async t => {
  for (const refused of [false, true]) {
    const slow = Promise.withResolvers(), focused = [];
    let at = 'undo';
    const m = start(t, { restore: async id => { await slow.promise; return refused ? { refused: { code: 'gone', text: 'Gone.' } } : m.on(id); } },
      { focus: (...keys) => focused.push(keys), held() { const was = at; return () => at === was; } });
    m.on('a');
    await m.remove('a');
    await m.undo('a');
    focused.length = 0;
    at = 'other';
    slow.resolve();
    await m.menu.finish();
    assert.deepEqual([!!m.of('a'), m.shown, focused], [!refused, [], []]);
  }
});

test('each deleted one has its own Undo in its place, and one that fails leaves the others alone', async t => {
  const waits = { a: Promise.withResolvers(), b: Promise.withResolvers() }, no = { refused: { code: 'not-restored', text: 'No.' } };
  const m = start(t, { restore: async id => { const { promise } = waits[id] ?? {}; return (await promise) ?? m.on(id); } });
  const places = m.menu.inOrder([m.on('a'), m.on('b'), m.on('c'), m.on('d')].map(({ id }) => ({ design: { id, name: id, group: 'Yours' } })));
  assert.equal(places.length, 4);
  for (const id of ['c', 'a', 'b']) await m.remove(id);
  assert.deepEqual(m.rows(), ['a', 'b', 'c'], 'in the order they stood');
  assert.deepEqual(m.menu.deletedRows().map(row => row.before({ design: { id: 'd' } })), [true, true, true]);
  await m.undo('a');
  await m.undo('b');
  assert.deepEqual(m.rows(), ['c'], 'two are on their way back');
  waits.b.resolve(no);
  await tick();
  waits.a.resolve(no);
  await tick();
  assert.deepEqual(m.rows(), [['a', 'No.'], ['b', 'No.'], 'c']);
  delete waits.b;
  await m.undo('b');
  assert.deepEqual([m.rows(), m.shown], [[['a', 'No.'], 'c'], ['b']]);
  await m.undo('c');
  assert.deepEqual([m.rows(), m.shown], [[['a', 'No.']], ['b', 'c']]);
});

test('an Undo brings back what its own delete took away, also when it is tried again', async t => {
  const asked = [], numbers = { a: 7, b: 9 };
  const m = start(t, {
    remove: async id => { m.gone(id); return { id, rev: numbers[id] }; },
    restore: async (id, rev) => { asked.push([id, rev]); return asked.length === 1 ? { refused: { code: 'not-restored', text: 'No.' } } : m.on(id); },
  });
  for (const id of ['a', 'b']) { m.on(id); await m.remove(id); }
  for (const id of ['a', 'a', 'b']) await m.undo(id);
  assert.deepEqual(asked, [['a', 7], ['a', 7], ['b', 9]]);
  // Deleted once more, it is another deletion.
  numbers.a = 12;
  await m.remove('a');
  await m.undo('a');
  assert.deepEqual(asked.at(-1), ['a', 12]);
});

test('no room for Undo: Cancel keeps the companion and a confirmed deletion offers no way back', async t => {
  const id = 'my-000000000001', questions = [], history = createHistory();
  globalThis.confirm = question => questions.push(question) === 2;
  t.after(() => { delete globalThis.confirm; });
  const m = start(t, { remove: async () => ({ refused: { code: 'not-deleted', text: 'No.' },
    forGood: async () => { m.gone(id); return { id, permanent: true }; } }) }, { did: history.add, sees: () => true });
  m.on(id, 'Nova');
  await m.remove(id);
  assert.deepEqual(questions, [words('made.skin.forGood.ask', { name: 'Nova' })]);
  assert.ok(m.of(id));
  await m.menu.theirs().rows[0].does.remove();
  assert.equal(questions.length, 2);
  assert.equal(m.of(id), undefined);
  assert.equal(m.menu.theirs().rows[0].gone.undo, null);
  assert.equal(await history.undo(), null);
});

test('a menu whose Undo has a list hears of a deletion, and takes it back there, each time its own; Redo never deletes it again', async t => {
  const history = createHistory(), asked = [];
  let rev = 0;
  const m = start(t, { remove: async id => { m.gone(id); return { id, rev: ++rev }; }, restore: async (id, its) => { asked.push(its); return m.on(id, 'Nova'); } }, { did: history.add });
  m.on('a', 'Nova');
  await m.remove('a');
  assert.equal(await history.undo(), words('frame.delete', { name: 'Nova' }));
  assert.deepEqual([!!m.of('a'), m.rows()], [true, []]);
  assert.deepEqual([await history.redo(), !!m.of('a'), m.rows()], [null, true, []], 'whoever wants it gone presses Delete again');
  await m.remove('a');
  assert.deepEqual([!!m.of('a'), m.rows()], [false, ['a']]);
  await history.undo();
  assert.deepEqual([!!m.of('a'), asked], [true, [1, 2]], 'each time its own deletion');
  // Taken back beside its row, or by somebody else, there is nothing left of it to undo.
  await m.remove('a');
  await m.undo('a');
  assert.equal(await history.undo(), null);
});

test('after a Delete with the keyboard that takes its time the focus goes to its Undo, unless somebody has moved it on meanwhile', async t => {
  for (const isMoved of [false, true]) {
    const slow = Promise.withResolvers(), went = [], asked = [];
    let isStill = true;
    const m = start(t, { remove: async id => { await slow.promise; m.gone(id); return { id, rev: 1 }; } }, { goTo: key => went.push(key), held() { asked.push('held'); return () => isStill; } });
    m.on('a');
    m.control('a', 'made:delete').dispatchEvent(Object.assign(new Event('click'), { detail: 0 }));
    assert.deepEqual([asked, went], [['held'], []], 'where it is counts from the press on');
    isStill = !isMoved;
    slow.resolve();
    await tick();
    assert.deepEqual([m.rows(), went], [['a'], isMoved ? [] : ['undo:a']]);
  }
});

test('Redo leaves one that came back where it is, whatever became of it since, and still has what was changed before and after its deletion', async t => {
  const beside = { id: 'b', from: 'a', text: 'Beside it.' };
  for (const what of ['nothing', 'changed', 'renamed', 'beside']) {
    const history = createHistory(), has = { rev: 1 }, asked = [], size = name => ({ name, untouched: () => true, back: () => true, again: () => true });
    const m = start(t, { get: () => ({ source: null, notes: null, locked: false, rev: has.rev }), remove: async id => { asked.push(id); m.gone(id); return { id }; },
      restore: async id => { m.on(id); has.rev++; return { id, onScreen: true, ...(what === 'beside' && { beside }) }; } }, { did: history.add });
    m.on('a');
    history.add(size('Size'));
    await m.remove('a');
    history.add(size('Snow'));
    assert.deepEqual([await history.undo(), await history.undo(), await history.undo()], ['Snow', words('frame.delete', { name: 'a' }), 'Size']);
    if (what === 'changed') has.rev++; else if (what === 'renamed') m.rename('a', 'Vega');
    assert.deepEqual([await history.redo(), await history.redo(), await history.redo(), !!m.of('a'), asked], ['Size', 'Snow', null, true, ['a']], what);
  }
});

test('a deletion that can not be taken back any more does not stand in the way of what was changed before it', async t => {
  const history = createHistory(), before = { name: 'Size', untouched: () => true, back: () => true, again: () => true };
  let text = { code: 'not-restored', text: 'No.' };
  const m = start(t, { restore: async () => ({ refused: text }) }, { did: history.add });
  m.on('a', 'Nova');
  history.add(before);
  await m.remove('a');
  assert.equal(await history.undo(), false, 'it can be tried again');
  text = { code: 'gone', text: 'Gone.' };
  assert.equal(await history.undo(), 'Size', 'it was asked again, and then the one before it was taken');
  assert.deepEqual(m.rows(), [['a', 'Gone.']]);
});

test('one that can not be brought back says so in its row, without an Undo that can not work', async t => {
  const m = start(t, { restore: async () => ({ refused: { code: 'gone', text: 'Gone.' } }) });
  m.on('a', 'Nova');
  await m.remove('a');
  await m.undo('a');
  const [row] = m.menu.deletedRows();
  assert.deepEqual([m.rows(), row.button.tag, m.said()], [[['a', 'Gone.']], 'span', 'Gone.']);
});

test('one that comes back without its unfinished drawing says so, and that can be tried again until it works', async t => {
  const away = { code: 'write-failed', text: 'No.' }, asked = [];
  let draft = away;
  const m = start(t, { restore: async id => { asked.push(id); return { ...(m.companions.includes(id) ? { id, onScreen: true } : m.on(id, 'Nova')), ...(draft && { draft }) }; } });
  const said = () => m.menu.card(m.of('a')).textContent.includes(words('made.draft.notBack'));
  const again = () => { m.control('a', 'made:draftBack').dispatchEvent(new Event('click')); return tick(); };
  m.on('a', 'Nova');
  assert.equal(said(), false);
  await m.remove('a');
  await m.undo('a');
  assert.deepEqual([m.rows(), m.shown, said(), m.said()], [[], ['a'], true, words('made.draft.notBack')], 'not "Undone"');
  m.menu.left();
  await again();
  assert.deepEqual([asked, said(), m.said()], [['a', 'a'], true, words('made.draft.notBack')], 'also when its page was left meanwhile');
  draft = null;
  await again();
  assert.deepEqual([asked.length, said(), m.control('a', 'made:draftBack'), m.said()], [3, false, undefined, words('undone')]);
});

test('Undo warns about unfinished changes beyond the list and keeps Try again until the list is clear', async t => {
  const { createChanges } = await import('../ui/menu/changes.js'), history = createHistory(), said = [];
  const changes = createChanges({ runtime: { inspect: { all: {} } }, history, say: text => said.push(text), redraw() {} });
  let more = true;
  const m = start(t, { restore: async id => ({ ...(m.of(id) ? { id } : m.on(id)), ...(more && { draft: { code: 'more' } }) }) }, { did: changes.did });
  m.on('a');
  await m.remove('a');
  await changes.undo();
  assert.deepEqual(said, [words('made.draft.more')]);
  const again = () => m.control('a', 'made:draftBack');
  again().dispatchEvent(new Event('click'));
  await tick();
  assert.ok(m.menu.card(m.of('a')).textContent.includes(words('made.draft.more')));
  more = false;
  again().dispatchEvent(new Event('click'));
  await tick();
  assert.equal(again(), undefined);
});

test('one that could not be deleted, and lost its unfinished drawing with that, says both', async t => {
  const m = start(t, { remove: async () => ({ refused: { code: 'not-deleted', text: 'No.' }, draft: { code: 'write-failed', text: 'No.' } }), restore: async id => ({ id, onScreen: true }) });
  m.on('a', 'Nova');
  await m.remove('a');
  const card = () => m.menu.card(m.of('a')).textContent;
  assert.ok(card().includes('No.') && card().includes(words('made.draft.notBack')));
  assert.equal(m.said(), 'No.');
  m.control('a', 'made:draftBack').dispatchEvent(new Event('click'));
  await tick();
  assert.ok(!card().includes(words('made.draft.notBack')));
});

test('an Undo of something else and one of a delete leave each other alone; each goes with its time', async t => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const m = start(t);
  m.on('a');
  m.offer('allOff', 'All off');
  await m.remove('a');
  assert.deepEqual([!!m.beside('allOff'), m.rows()], [true, ['a']]);
  m.offer('allOn', 'All on');
  assert.deepEqual([!!m.beside('allOff'), !!m.beside('allOn'), m.rows()], [false, true, ['a']]);
  m.nextChange();
  assert.deepEqual([!!m.beside('allOn'), m.rows()], [false, ['a']]);
  t.mock.timers.tick(10000);
  assert.deepEqual(m.rows(), []);
});

test('one that somebody else brought back has no row with an Undo', async t => {
  const m = start(t);
  m.on('a', 'Nova');
  await m.remove('a');
  assert.deepEqual(m.rows(), ['a']);
  m.on('a', 'Nova');
  assert.deepEqual(m.rows(), []);
});

// ---------- its name ----------
// A person types in the name's field and presses Enter (or another key, or none).
function type(field, text, key = 'Enter') {
  field.value = text;
  field.dispatchEvent(new Event('input'));
  if (key) field.dispatchEvent(Object.assign(new Event('keydown'), { key }));
}

test('a name that is changed back while the first one is still being saved is saved too', async t => {
  const waits = [], sent = [];
  const m = start(t, { change: async (id, { name }) => {
    sent.push(name);
    await new Promise(done => waits.push(done));
    m.rename(id, name);
    return { id };
  } });
  m.on('a', 'Nova');
  const field = m.control('a', 'made:name');
  type(field, 'Ada');
  type(field, 'Ada');
  assert.deepEqual(sent, ['Ada'], 'the same one is on its way already');
  type(field, 'Nova');
  assert.deepEqual(sent, ['Ada', 'Nova']);
  assert.ok(m.menu.unsaved());
  waits[0]();
  await tick();
  m.control('a', 'made:name');                                 // (drawn again, with the first name)
  assert.equal(field.value, 'Nova', 'the older one does not come back into the field');
  type(field, 'x', 'Escape');
  assert.equal(field.value, 'Nova', 'Escape goes back to the one that was sent last');
  waits[1]();
  await tick();
  assert.deepEqual([field.value, m.control('a', 'made:name') === field, m.menu.unsaved()], ['Nova', true, false]);
  m.rename('a', 'Kim');                                        // (in another window)
  m.control('a', 'made:name');
  assert.equal(field.value, 'Kim');
});

test('a name that was refused stays in the field, and can be sent again', async t => {
  let works = false;
  const sent = [], m = start(t, { change: async (id, { name }) => {
    sent.push(name);
    if (!works) return { refused: { code: 'not-saved', text: 'No.' } };
    m.rename(id, name);
    return { id };
  } });
  m.on('a', 'Nova');
  const field = m.control('a', 'made:name');
  type(field, 'Ada');
  await tick();
  m.control('a', 'made:name');
  assert.equal(field.value, 'Ada');
  assert.ok(m.menu.unsaved());
  works = true;
  field.dispatchEvent(new Event('blur'));
  await new Promise(done => setTimeout(done, 5));
  assert.deepEqual(sent, ['Ada'], 'not again by itself: the person was just told that it was not saved');
  field.dispatchEvent(Object.assign(new Event('keydown'), { key: 'Enter' }));
  await tick();
  m.control('a', 'made:name');
  assert.deepEqual([sent, field.value, m.menu.unsaved()], [['Ada', 'Ada'], 'Ada', false]);
  works = false;
  type(field, 'Bea');
  await tick();
  field.dispatchEvent(Object.assign(new Event('keydown'), { key: 'Escape' }));
  assert.deepEqual([field.value, m.menu.unsaved()], ['Ada', false], 'Escape gives it up');
});

test('a name that was refused after its page was left stands above the menu, once and until it is closed; nothing of it is in its card', async t => {
  let sees = true;
  const m = start(t, { change: async () => { await tick(); return { refused: { code: 'write-failed', text: 'No room.' } }; } }, { seesCard: () => sees });
  const says = () => m.menu.notices([]).map(({ text }) => text), card = () => m.menu.card(m.of('a')).textContent;
  m.on('a', 'Nova');
  // Another page is opened right after typing, or another kind of its looks.
  for (const leaves of [() => m.menu.left(), () => m.menu.moved()]) {
    for (let i = 0; i < 2; i++) {
      sees = true;
      const field = m.control('a', 'made:name');
      type(field, `Ada ${i}`);
      leaves();
      sees = false;
      await m.menu.finish();
      assert.deepEqual([says(), card().includes('No room.')], [['Nova: No room.'], false]);
    }
    m.menu.notices([])[0].close();
    assert.deepEqual(says(), []);
  }
  // Still there it's in its card, and nowhere else.
  sees = true;
  type(m.control('a', 'made:name'), 'Ida');
  await m.menu.finish();
  assert.deepEqual([says(), m.said(), card().includes('No room.')], [[], 'No room.', true]);
});

// ---------- another skin file ----------
test('"Save as a file" waits for the name that is typed or on its way; when that is not kept there is no file, and it stays said', async t => {
  let answer;
  const files = [], m = start(t, { canSave: () => true, change: () => (answer = Promise.withResolvers()).promise, saveFile: async id => { files.push(m.of(id).design.name); return { id, saved: true }; } });
  m.on('a', 'Nova');
  const field = m.control('a', 'made:name'), save = async () => { m.control('a', 'made:save').dispatchEvent(new Event('click')); await tick(); };
  const no = async () => { answer.resolve({ refused: { code: 'not-saved', text: 'No.' } }); await tick(); }, yes = async () => { m.rename('a', field.value); answer.resolve({ id: 'a' }); await tick(); };
  const card = () => m.menu.card(m.of('a')).textContent;
  // Typed, and sent by the button itself.
  field.value = 'Ada';
  field.dispatchEvent(new Event('input'));
  await save();
  assert.deepEqual(files, [], 'its name is on its way');
  await no();
  assert.deepEqual([files, m.said(), card().includes('No.'), field.value, m.menu.unsaved()], [[], 'No.', true, 'Ada', true]);
  // On its way already.
  type(field, 'Bea');
  await tick();
  await save();
  await no();
  assert.deepEqual([files, m.said(), field.value], [[], 'No.', 'Bea']);
  // It's tried again, and works.
  await save();
  await yes();
  assert.deepEqual([files, m.said(), card().includes('No.')], [['Bea'], words('made.fileSaved'), false]);
  // Two after one another: the newest counts.
  type(field, 'Cleo');
  const first = answer;
  await save();
  field.value = 'Dan';
  field.dispatchEvent(new Event('input'));
  field.dispatchEvent(Object.assign(new Event('keydown'), { key: 'Enter' }));
  first.resolve({ id: 'a' });
  await tick();
  assert.equal(files.length, 1);
  await yes();
  assert.deepEqual(files, ['Bea', 'Dan']);
});

test('another file is for the picture that was there when they set out to choose it, through the question too', async t => {
  let now = { source: { skin: 'one' }, notes: null, locked: false, rev: 3 }, answer = { unsure: true };
  const asked = [], m = start(t, { get: () => now, useFile: async (id, bytes, options) => { asked.push([id, options]); return answer; } });
  const seen = { source: now.source, rev: 3 };
  m.on('a', 'Nova');
  m.openOther('a');
  now = { ...now, source: { skin: 'two' }, rev: 4 };           // somebody else, while the browser's window is open
  m.tell({ type: 'designs', id: 'a' });
  m.choose(file());
  await tick();
  now = { ...now, source: { skin: 'three' }, rev: 5 };
  m.tell({ type: 'designs', id: 'a' });
  answer = { refused: { code: 'changed', text: 'Try again.' } };
  m.control('a', 'made:yes').dispatchEvent(new Event('click'));
  await tick();
  assert.deepEqual(asked, [['a', { confirmed: false, on: seen, history: true }], ['a', { confirmed: true, on: seen, history: true }]]);
  assert.ok(m.menu.card(m.of('a')).textContent.includes('Try again.'));
  // The next try is for what is there now.
  m.chooseOther('a', file());
  await tick();
  assert.deepEqual(asked[2], ['a', { confirmed: false, on: { source: { skin: 'three' }, rev: 5 }, history: true }]);
});

test('a change that made a companion of its own opens that one', async t => {
  const id = 'my-000000000001', other = 'my-000000000002';
  const m = start(t, { useFile: async () => m.on(other, 'Nova 2') }, { sees: one => one === id });
  m.on(id, 'Nova');
  m.chooseOther(id, file());
  await m.menu.finish();
  assert.deepEqual(m.shown, [other]);
  assert.equal(m.said(), words('made.added', { name: 'Nova 2' }));
});

test('what they typed or picked before that belongs to what they saw', async t => {
  let now = { source: { skin: 'one', arms: 'auto' }, notes: null, locked: false, rev: 3 };
  const wait = Promise.withResolvers(), asked = [];
  const m = start(t, { get: () => now, change: async id => { await wait.promise; now = { ...now, source: { skin: 'one', arms: 'slim' }, rev: 4 }; return { id }; },
    useFile: async (id, bytes, { on }) => { asked.push(on); return { id }; } });
  m.on('a', 'Nova');
  const field = m.control('a', 'made:name');
  field.value = 'Ada';
  field.dispatchEvent(new Event('input'));
  m.chooseOther('a', file());
  await tick();
  assert.deepEqual(asked, [], 'their own change goes first');
  wait.resolve();
  await m.menu.finish();
  assert.deepEqual(asked, [{ source: { skin: 'one', arms: 'slim' }, rev: 4 }]);
});

// ---------- what couldn't be read ----------
test('a file that can not be read is refused by `made`, so whoever waits for its answers hears of it', async t => {
  const asked = [], no = { refused: { code: 'unreadable', text: 'Not this one.' } };
  const m = start(t, { addSkin: async bytes => { asked.push(bytes); return no; }, useFile: async (id, bytes) => { asked.push(bytes); return no; } });
  const gone = { name: 'gone.png', slice: () => ({ arrayBuffer: async () => { throw new DOMException('It is gone.', 'NotFoundError'); } }) };
  await m.menu.takeFiles([gone]);
  m.on('a', 'Nova');
  m.chooseOther('a', gone);
  await tick();
  assert.deepEqual(asked, [null, null]);
  assert.ok(m.page().includes('Not this one.'));
});

test('one entry without a name stands for the whole folder', async t => {
  const m = start(t, { problems: () => [{ problem: 'unreadable' }] });
  assert.ok(m.page().includes(STRINGS['made.problemList']));
});

test('a file skipped for lack of room or held elsewhere has no permanent delete', t => {
  const id = 'my-000000000001', file = id + '.json';
  for (const problem of ['too-many', 'too-much', 'unreadable']) {
    const m = start(t, { problems: () => [{ id, file, problem }], problemEntry: () => ({ file, stamp: 'same' }) });
    assert.deepEqual(m.menu.files().problems[0].buttons, [], problem);
  }
});

test('a double click and held Enter cannot answer the new file question', async t => {
  const id = 'my-000000000001', file = id + '.json';
  let count = 0, time = 5000;
  t.mock.method(Date, 'now', () => time);
  const m = start(t, { problems: () => [{ id, file, problem: 'damaged' }],
    problemEntry: () => ({ file, stamp: 1, async remove() { count++; return true; } }) });
  m.menu.files().problems[0].buttons[0].does();
  const button = [...nodes(answersOn(m.menu.files()))].find(node => node.attributes?.['data-focus']?.endsWith(':first'));
  const click = () => button.dispatchEvent(Object.assign(new Event('click', { cancelable: true }), { detail: 1 }));
  time += 2;
  click();
  await tick();
  assert.equal(count, 0);
  time += 500;
  const repeat = Object.assign(new Event('keydown', { cancelable: true }), { key: 'Enter', repeat: true });
  button.dispatchEvent(repeat);
  assert.ok(repeat.defaultPrevented);
  click();
  await tick();
  assert.equal(count, 1);
});

test('a problem names the visible companion, draft or recovery copy in both steps', t => {
  const id = 'my-000000000001', file = id + '.json', aside = id + '.damaged.json';
  let active = { id, rev: 3, problem: 'newer' };
  const m = start(t, { problems: () => [active, { id, file: aside, name: 'Old', problem: 'damaged' }],
    problemEntry: one => ({ file: one.file ?? file, stamp: 1 }) });
  m.on(id, 'Tin');
  const coloring = { problems: () => [{ id, name: 'Draft', isDraft: true, problem: 'newer' }], problemEntry: () => ({ file, stamp: 2 }) };
  const rows = () => m.menu.files(coloring).problems;
  assert.equal(rows()[0].file, 'Tin');
  active = { id, file, problem: 'newer' };
  for (const [i, name] of ['Tin', 'Old', 'Draft'].entries()) {
    assert.equal(rows()[i].file, name);
    rows()[i].buttons[0].does();
    assert.equal(rows()[i].asked, `Delete ${name} for good? It can’t be brought back.`);
    rows()[i].cancel();
  }
});

test('a problem asks in its own row and only confirms the entry first shown', async t => {
  const id = 'my-000000000001', file = id + '.json', pressed = [], focus = [];
  let stamp = 1;
  const m = start(t, { problems: () => [{ id, file, problem: 'newer' }, { problem: 'unreadable' }],
    problemEntry: () => ({ file, stamp, async remove() { pressed.push(stamp); return true; } }) }, { goTo: at => focus.push(at) });
  const rows = () => m.menu.files().problems, press = n => rows()[0].buttons[n].does();
  assert.equal(rows()[1].buttons.length, 0);
  assert.equal(rows()[0].buttons[0].text, 'Delete');
  press(0);
  assert.ok(m.page().includes(STRINGS['made.problemNewer']));
  assert.deepEqual(rows()[0].buttons.map(one => one.text), ['Delete for good', 'Cancel']);
  assert.equal(focus.at(-1), rows()[0].buttons[0].focus);
  const row = [...nodes(answersOn(m.menu.files()))].find(node => node.attributes?.role === 'group');
  row.dispatchEvent(Object.assign(new Event('keydown'), { key: 'Escape' }));
  assert.equal(focus.at(-1), rows()[0].buttons[0].focus);
  assert.equal(rows()[0].buttons.length, 1);
  press(0);
  press(1);
  press(0);
  const old = rows()[0].buttons[0];
  stamp++;
  assert.equal(rows()[0].buttons.length, 1);
  await old.does();
  assert.deepEqual(pressed, []);
  press(0);
  await press(0);
  assert.deepEqual(pressed, [2]);
});

// ---------- before it's closed ----------
test('finish takes over a typed name before it returns and waits for all that is under way; it never rejects', async t => {
  const wait = {}, sent = [];
  const slow = name => async (...args) => { sent.push([name, ...args]); await (wait[name] = Promise.withResolvers()).promise; return { id: 'a' }; };
  const m = start(t, { change: slow('change'), useFile: slow('useFile'), addSkin: slow('addSkin') });
  m.on('a', 'Nova');
  let done = false;
  const finish = () => { done = false; return m.menu.finish().then(() => { done = true; }); };
  await finish();
  assert.deepEqual([done, sent], [true, []], 'nothing waits');

  const field = m.control('a', 'made:name');
  field.value = 'Ada';
  field.dispatchEvent(new Event('input'));
  const named = finish();
  assert.deepEqual(sent, [['change', 'a', { name: 'Ada' }, { history: true }]], 'at once');
  await tick();
  assert.equal(done, false);
  wait.change.resolve();
  await named;
  await finish();
  assert.equal(sent.length, 1, 'only once');

  m.chooseOther('a', file());
  const other = finish();
  while (!wait.useFile) await tick();
  assert.equal(done, false);
  m.menu.takeFiles([file()]);                                  // and another one is dropped meanwhile
  wait.useFile.resolve();
  while (!wait.addSkin) await tick();
  assert.equal(done, false);
  wait.addSkin.reject(new Error('no'));
  const { error } = console;
  console.error = () => {};
  try { await other; } finally { console.error = error; }
  assert.equal(done, true);
});

test('one that was drawn has no skin: its page offers its name and Delete, nothing for a skin', t => {
  const source = { plan: 'free', kind: 'legs' }, m = start(t, { get: () => ({ source, notes: null, locked: false }) });
  m.on('drawn', 'Pebble', null);
  m.on('skin');
  const offers = id => ['made:name', 'made:arms', 'made:eyes', 'made:other', 'made:delete'].filter(key => m.control(id, key));
  assert.deepEqual(offers('drawn'), ['made:name', 'made:delete']);
  assert.ok(offers('skin').includes('made:other') && offers('skin').includes('made:eyes'));
});

// ---------- on the page with everything somebody made ----------
// What that page is given (`theirs`), with the menu's own Undo and Redo; `at`: which page somebody sees.
function onYours(t, made = {}) {
  const at = { page: 'make' }, told = [], history = createHistory();
  const m = start(t, made, { sees: page => page === at.page, tell: text => told.push(text), did: history.add });
  return Object.assign(m, { at, told, history, theirs: () => m.menu.theirs(null).rows, row: id => m.theirs().find(row => row.id === id), names: () => m.theirs().map(row => row.gone?.text ?? row.name) });
}

test('Looks and Yours keep the saved name, arms and eyes one step each, before going back to size', async t => {
  const id = 'my-000000000001', source = { arms: 'auto', eyes: 'auto' };
  const m = onYours(t, { get: () => ({ source }), change: async (who, what) => {
    if (what.name) return m.rename(who, what.name.trim());
    const was = { source: { ...source } };
    Object.assign(source, what);
    return { id: who, was, now: { source: { ...source } } };
  } });
  m.on(id, 'Nova');
  m.of(id).design.body = { art: [], palette: {} };
  t.mock.method(document, 'createElement', tag => Object.assign(new Node(tag), { getContext: () => ({}) }));
  let size = 4;
  m.history.change('Size', { read: () => size, write: to => { size = to; } }, () => { size = 5; });
  type(m.control(id, 'made:name'), ' Ada ');
  await m.menu.finish();
  m.menu.left();
  await m.row(id).does.rename('Pip');
  m.control(id, 'made:arms:wide').click();
  await m.menu.finish();
  m.control(id, 'made:eyes').click();
  const face = m.control(id, 'made:face');
  for (const key of ['ArrowDown', 'ArrowUp']) face.dispatchEvent(Object.assign(new Event('keydown'), { key }));
  await m.menu.finish();
  const now = () => [size, m.of(id).design.name, source.arms, source.eyes];
  assert.deepEqual(now(), [5, 'Pip', 'wide', { c: 1, r: 3, w: 2, h: 1 }]);
  await m.history.undo();
  assert.deepEqual(now(), [5, 'Pip', 'wide', 'auto']);
  await m.history.undo();
  assert.deepEqual(now(), [5, 'Pip', 'auto', 'auto']);
  await m.history.undo();
  assert.deepEqual(now(), [5, 'Ada', 'auto', 'auto']);
  await m.history.undo();
  assert.deepEqual(now(), [5, 'Nova', 'auto', 'auto']);
  assert.equal(await m.history.undo(), 'Size');
  for (let i = 0; i < 5; i++) await m.history.redo();
  assert.deepEqual(now(), [5, 'Pip', 'wide', { c: 1, r: 3, w: 2, h: 1 }]);
});

test('Undo waits for the name on Looks and takes back just the last of two quick names', async t => {
  const id = 'my-000000000001', first = Promise.withResolvers(), second = Promise.withResolvers(), answers = [first, second];
  const m = onYours(t, { change: async (who, { name }) => {
    await answers.shift()?.promise;
    return m.rename(who, name.trim());
  } });
  m.on(id, 'Nova');
  const field = m.control(id, 'made:name');
  type(field, ' Ada ');
  type(field, 'Pip');
  const back = m.history.undo();
  first.resolve();
  await tick();
  second.resolve();
  await m.menu.finish();
  await back;
  assert.deepEqual(m.names(), ['Ada']);
  await m.history.undo();
  assert.deepEqual(m.names(), ['Nova']);
});

test('another name on “Yours”: kept at once and taken back with Undo; none, the same or one that is refused changes nothing, and that is said', async t => {
  const sent = [], m = onYours(t, { change: async (id, { name }) => { sent.push(name); if (name === 'No') return { refused: { code: 'failed', text: 'That didn’t work.' } }; return m.rename(id, name.trim()); } });
  m.on('my-000000000001', 'Nova');
  const rename = async name => { m.row('my-000000000001').does.rename(name); await tick(); return m.names(); };
  assert.deepEqual([await rename('  '), await rename(' Nova '), sent], [['Nova'], ['Nova'], []]);
  assert.deepEqual([await rename('Ada'), sent], [['Ada'], ['Ada']]);
  await m.history.undo();
  assert.deepEqual(m.names(), ['Nova']);
  await m.history.redo();
  assert.deepEqual(m.names(), ['Ada']);
  assert.deepEqual([await rename('No'), m.told], [['Ada'], ['Ada: That didn’t work.']]);
  m.rename('my-000000000001', 'Zoe');                          // (by somebody else)
  await m.history.undo();
  assert.deepEqual(m.names(), ['Zoe'], 'the name another window gave it stays');
});

test('deleted in another window while it gets another name, or is saved as a file: why that didn’t work is said, with the name it had', async t => {
  const no = { refused: { code: 'gone', text: 'It isn’t there any more.' } };
  for (const does of ['rename', 'save']) {
    const answer = Promise.withResolvers(), m = onYours(t, { canSave: () => true, change: () => answer.promise, saveFile: () => answer.promise });
    m.on('my-000000000001', 'Nova');
    const done = m.row('my-000000000001').does[does](does === 'rename' ? 'Ada' : () => assert.fail('it was saved'));
    await tick();
    m.gone('my-000000000001');
    answer.resolve(no);
    await done;
    assert.deepEqual([m.told, m.names()], [['Nova: It isn’t there any more.'], []], does);
  }
});

test('one from a newer version can only be saved and deleted there, and one from an app’s icon says why it has no file', t => {
  const m = onYours(t, { get: id => ({ source: null, notes: null, locked: id === 'my-000000000001' }), canSave: id => id !== 'my-000000000002', isFromIcon: id => id === 'my-000000000002' });
  m.on('my-000000000001', 'Nova'); m.on('my-000000000002', 'Icon');
  const [nova, icon] = m.theirs();
  assert.deepEqual([Object.keys(nova.does), nova.locked, nova.noFile], [['save', 'remove'], words('made.no.newer'), null]);
  assert.deepEqual([Object.keys(icon.does), icon.locked, icon.noFile], [['rename', 'save', 'remove'], null, words('made.saveIcon')]);
});

test('a companion on “Yours” knows that its file goes without something: of itself, or of one of its skins', t => {
  const ids = ['my-000000000001', 'my-000000000002', 'my-000000000003'], coloring = { list: () => ({ changed: new Set([ids[0]]) }), way: () => null, theirs: () => ({ rows: [], lines: [] }) };
  const m = start(t, {}, { partFor: kind => (kind === 'companion-skin' ? { hasUnfinished: id => id === ids[1] } : null) });
  for (const id of ids) m.on(id);
  const says = () => m.menu.theirs(coloring).rows.map(({ id, isUnfinished, goesWithout }) => [id, isUnfinished, goesWithout]);
  assert.deepEqual(says(), [[ids[0], false, true], [ids[1], false, true], [ids[2], false, false]]);
});

test('deleted on “Yours”, its Undo stands there and not in the list beside it, unless somebody went on to another page', async t => {
  const m = onYours(t, { restore: async id => { m.on(id, 'Nova'); return { id, onScreen: true }; }, remove: async id => { m.gone(id); return { id, rev: 3, wasOn: true }; } });
  m.on('my-000000000001', 'Nova'); m.on('my-000000000002', 'Ada');
  m.row('my-000000000001').does.remove(false); await tick();
  assert.deepEqual([m.names(), m.rows()], [['Ada', words('made.deleted', { name: 'Nova' })], []]);
  m.at.page = 'my-000000000002';
  assert.deepEqual(m.rows(), ['my-000000000001']);
  m.at.page = 'make';
  m.row('my-000000000001').gone.undo.does(); await tick();
  assert.deepEqual([m.names(), m.shown], [['Nova', 'Ada'], []], 'in its place again, and nobody is led away');
});

test('when it can’t be deleted there, or brought back, that is said and nothing else happens', async t => {
  const no = { refused: { code: 'failed', text: 'That didn’t work.' } }, answers = { remove: no, restore: no };
  const m = onYours(t, { remove: async id => { if (!answers.remove.refused) m.gone(id); return answers.remove; }, restore: async () => answers.restore });
  m.on('my-000000000001', 'Nova');
  m.row('my-000000000001').does.remove(false); await tick();
  assert.deepEqual([m.names(), m.told], [['Nova'], ['Nova: That didn’t work.']]);
  answers.remove = { id: 'my-000000000001', rev: 3, wasOn: true };
  m.row('my-000000000001').does.remove(false); await tick();
  m.row('my-000000000001').gone.undo.does(); await tick();
  assert.deepEqual([m.names(), !!m.row('my-000000000001').gone.undo], [['That didn’t work.'], true], 'it can be tried again');
});
