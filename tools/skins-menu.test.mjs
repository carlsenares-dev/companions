// A person's own skins on a companion's page (ui/skins-menu.js, ui/menu/pages/looks.js): what stands in the row "Skin", every way into the editor
// and out of it, every answer to "Use it", and what is deleted, discarded and brought back. With skins that answer what they're told,
// then with real ones on both hosts. What is seen: tools/check-menu.mjs skins.   node --test tools/skins-menu.test.mjs
import { A, B, C, NEW, pretendSkins, settle, skinsPage } from './lib/skins-page.mjs';   // (first: it sets up a page without a browser)
import { press } from './lib/pretend-page.mjs';
import { colored, inSkin, skinWindows, which } from './lib/skin-windows.mjs';
import { ID, put, skinsIn, small, tinted, withTinted } from './lib/drawn-skins.mjs';
import test, { mock } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { design } from './live-runtime.mjs';
import { isTaken } from '../engine/made-file.js';
import { MOST_OF } from '../runtime/made.js';
import { writeSkin } from '../engine/own-file.js';
import { STRINGS } from '../ui/strings.js';
import { quietly, refusal, world } from './lib/skin-hosts.mjs';

mock.timers.enable({ apis: ['setTimeout'] });
const words = (key, vars = {}) => STRINGS[key].replace(/\{(\w+)\}/g, (_, name) => vars[name]);
const kept = (id, name, more = {}) => ({ id, name, worn: false, look: null, draft: false, locked: false, ...more }), begun = (id, name, more = {}) => ({ id, name, locked: false, skin: null, ...more });
const no = (code, text = `${code}.`, more = {}) => ({ refused: { code, text }, ...more });
const SKIN = { id: NEW, name: 'Sunset' }, BIT = 'bit';
// A page of pretend skins. more: what there is; design: what Bit has besides.
function start(t, more = {}, { worn = null, own = {}, ...how } = {}) {
  const p = pretendSkins({ designs: { bit: { ...design('bit'), skins: { ...design('bit').skins, candy: { label: 'Candy', colors: {} }, ...Object.fromEntries((more.skins ?? []).filter(one => one.look?.what !== 'another').map(({ id, name }) => [id, { label: name, colors: { B: '#e5484d' } }])), ...own } }, clawd: design('clawd') }, ...how });
  Object.assign(p.is, more);
  if (worn) p.wears(BIT, worn);
  const page = skinsPage(t, p);
  return { ...p, page, did: () => { page.did(); return p.did(); } };
}
const opened = async (m, key = 'skins:make') => { await m.page.click(key); m.did(); };

// ---------- the row ----------
test('without the host’s part the row is as it was: one’s own are among the companion’s, and there is no way to a new one', async t => {
  const m = start(t, { skins: [kept(A, 'Fern')] }, { worn: A });
  const card = m.page.without(), own = `skin:${A}`;
  assert.equal(card.querySelector(`[data-focus="${own}"]`).getAttribute('aria-pressed'), 'true');
  assert.equal(card.querySelector('[data-focus="skins:make"]'), null);
  assert.ok(m.page.find('skin:candy'));
  assert.deepEqual([m.page.tiles(), m.page.find(own)], [['Fern (on)'], null]);
});

test('with none there is only the way to a new one, where one’s own would be; and nothing at all for a companion that can have none', t => {
  const m = start(t);
  assert.deepEqual([m.page.tiles(), m.page.lines(), m.page.make()], [[], [], { off: false, why: '' }]);
  const button = m.page.find('skins:make');
  assert.deepEqual([button.getAttribute('aria-label'), button.parentNode.getAttribute('aria-label')], [STRINGS['made.skin.make'], STRINGS['looks.yours']]);
  m.is.can = () => false;
  assert.equal(m.page.menu.about(m.page.all[BIT]), null);
});

test('every kind of tile and line, with its buttons', t => {
  const all = { skins: [kept(A, 'Fern', { draft: true }), kept(B, 'Moss'), kept(C, 'Stone', { look: { what: 'another', keys: [], plain: [] } })], drafts: [begun('my-000000000004', 'Half'), begun('my-000000000005', null), begun('my-000000000006', 'Later', { locked: true })] };
  const m = start(t, all, { worn: A });
  assert.deepEqual(m.page.tiles(), ['Fern (unfinished) (on)', 'Moss']);
  assert.deepEqual(m.page.lines(), [
    { text: `Fern | ${STRINGS['made.unfinishedChanges']}`, buttons: ['Change', 'Discard', 'Delete'] },
    { text: `Stone | ${words('made.skin.no.another', { name: 'Bit' })}`, buttons: ['Change', 'Delete'] },
    { text: 'Half | Unfinished', buttons: ['Continue', 'Discard'] }, { text: 'My skin | Unfinished', buttons: ['Continue', 'Discard'] },
    { text: `Later | ${STRINGS['made.draft.no.locked']}`, buttons: [] }]);
  assert.equal(m.page.label(), 'Fern');
  const label = key => m.page.find(key).getAttribute('aria-label');
  assert.deepEqual([`skin:change:bit:${A}`, `skin:delete:bit:${A}`, `skin:discard:bit:${A}`, 'skin:continue:bit:my-000000000004'].map(label), ['Change “Fern”', 'Delete “Fern”', 'Discard Fern', 'Continue Half']);
  assert.equal(m.page.find(`own:${A}`).querySelector('.stillmark').getAttribute('title'), STRINGS['made.unfinishedChanges']);
});

test('one that a newer version wrote can be worn and deleted, not changed; the one that was chosen and isn’t there is nowhere, and not in the label', t => {
  const m = start(t, { skins: [kept(A, 'Fern', { locked: true })] }, { worn: A });
  assert.deepEqual([m.page.tiles(), m.page.lines()], [['Fern (on)'], [{ text: `Fern | ${STRINGS['made.draft.no.locked']}`, buttons: ['Delete'] }]]);
  const gone = start(t, { missing: { id: A, name: 'Fern', why: 'gone' } }, { worn: A });
  assert.deepEqual([gone.page.tiles(), gone.page.lines(), gone.page.label()], [[], [], 'Original']);
  // Its unfinished work has no name of its own when it was deleted in another window.
  const named = start(t, { missing: { id: A, name: 'Fern', why: 'gone' }, drafts: [begun(A, null)] }, { worn: A });
  assert.equal(named.page.lines()[0].text, 'Fern | Unfinished');
});

test('there are as many as there can be: the button is off, the reason stands beside it, and nothing opens', async t => {
  const m = start(t, { noMore: { code: 'too-many', text: 'You have 100.' } });
  assert.deepEqual([m.page.make(), m.page.find('skins:make').title ?? m.page.find('skins:make').getAttribute('title')], [{ off: true, why: 'You have 100.' }, 'You have 100.']);
  await m.page.click('skins:make');
  assert.deepEqual([m.did(), m.page.isOpen()], [[], false]);
  // The frame says why on a click (tools/webkit/menu-skins.js).
});

test('a companion from a newer version of the app: its skins can be worn, and nothing else', t => {
  const m = start(t, { skins: [kept(A, 'Fern', { draft: true, locked: true }), kept(B, 'Moss')], drafts: [begun(C, 'Half')] }, { worn: A, locked: [BIT] });
  assert.deepEqual([m.page.tiles(), m.page.lines(), m.page.make()], [['Fern (unfinished) (on)', 'Moss'], [{ text: 'Half | Unfinished', buttons: ['Discard'] }], { off: true, why: STRINGS['made.no.newer'] }]);
});

// ---------- putting one on ----------
test('a click on a tile puts it on; refused, that is said above the menu; twice is once', async t => {
  const m = start(t, { skins: [kept(A, 'Fern'), kept(B, 'Moss')] });
  await m.page.click(`own:${A}`);
  assert.deepEqual([m.did(), m.page.words(), m.page.focus()], [[`wear bit ${A}`], [], `own:${A}`]);
  m.does.wear = no('not-saved', 'It couldn’t be saved.');
  await m.page.click(`own:${B}`);
  assert.deepEqual([m.did(), m.page.words()], [[`wear bit ${B}`], ['Moss: It couldn’t be saved.']]);
  // While one is on its way: the same again is nothing, another one and back is what was clicked.
  const slow = [];
  m.does.wear = () => new Promise(done => slow.push(done));
  for (const id of [A, A, B, A]) await m.page.click(`own:${id}`);
  assert.deepEqual(m.did(), [A, B, A].map(id => `wear bit ${id}`));
  // Something else was chosen since, and the same one once more.
  m.wears(BIT, 'gold'); m.tell(BIT);
  await m.page.click(`own:${A}`);
  assert.deepEqual(m.did(), [`wear bit ${A}`]);
  for (const done of slow) done({ id: A });
});

// ---------- opening one ----------
test('a new one asks nothing: from the design’s own skin that is on, else from the plain colors', async t => {
  for (const [worn, asked] of [[null, 'open bit'], ['candy', 'open bit {"from":"candy"}'], ['gold', 'open bit'], [A, 'open bit']]) {
    const m = start(t, { skins: [kept(A, 'Fern')] }, { worn });
    await m.page.click('skins:make');
    assert.deepEqual([m.did(), m.page.isOpen(), m.page.place.getAttribute('aria-label'), m.page.editor.given.id], [[asked], true, 'A skin for Bit', NEW], String(worn));
    assert.equal(typeof m.page.editor.given.others, 'function');
  }
});

test('Change and Continue go on with that one, and its place has its name', async t => {
  for (const key of [`skin:change:bit:${A}`, `skin:continue:bit:${B}`]) {
    const m = start(t, { skins: [kept(A, 'Fern')], drafts: [begun(B, 'Half')] }, { worn: A });
    await m.page.click(key);
    assert.deepEqual([m.did(), m.page.place.getAttribute('aria-label')], [[`open bit {"skin":"${key.slice(-15)}"}`], 'Coloring Sunset']);
  }
});

test('of two openings the slower first one doesn’t come, a second press on the same button asks for nothing, and what is refused is said', async t => {
  const m = start(t, { skins: [kept(A, 'Fern')], drafts: [begun(B, 'Half')] }, { worn: A }), slow = Promise.withResolvers();
  const usual = (id, { skin }) => ({ id: skin, editor: { id: skin, name: skin } });
  m.does.open = (id, how) => (how?.skin === A ? slow.promise : usual(id, how));
  await m.page.click(`skin:change:bit:${A}`); await m.page.click(`skin:change:bit:${A}`);
  assert.deepEqual(m.did(), [`open bit {"skin":"${A}"}`]);
  await m.page.click(`skin:continue:bit:${B}`);
  slow.resolve(usual(BIT, { skin: A }));
  await settle();
  assert.deepEqual([m.page.editor.given.id, m.page.isOpen()], [B, true]);
  // Somebody went to another page meanwhile, came back and presses once more: that one counts.
  const next = start(t, { skins: [kept(A, 'Fern')] }, { worn: A });
  next.does.open = () => new Promise(() => {});
  await next.page.click(`skin:change:bit:${A}`);
  next.page.visits.leave();
  await next.page.click(`skin:change:bit:${A}`);
  assert.equal(next.did().length, 2);
  const bad = start(t);
  bad.does.open = no('gone', 'It’s not there any more.');
  await bad.page.click('skins:make');
  assert.deepEqual([bad.page.isOpen(), bad.page.words()], [false, ['Bit: It’s not there any more.']]);
});

test('names that are typed are kept before it opens', async t => {
  const m = start(t), typed = Promise.withResolvers();
  m.page.settled = typed.promise;
  await m.page.click('skins:make');
  assert.deepEqual(m.did(), []);
  typed.resolve();
  await settle();
  assert.deepEqual([m.asked, m.page.isOpen()], [['open bit'], true]);
});

// ---------- the ways out ----------
test('Back and Escape: the last step is told, the editor goes, all is sent, and the keyboard is on what opened it', async t => {
  for (const way of ['back', 'escape']) {
    const m = start(t);
    await opened(m);
    m.page.editor.hold(SKIN, 'Sunset');
    m.is.drafts = [begun(NEW, 'Sunset')];
    await (way === 'back' ? m.page.editor.goBack() : m.page.escape());
    await settle();
    assert.deepEqual([m.page.did(), m.asked, m.page.focus(), m.page.isOpen(), m.page.lines().map(({ text }) => text)], [['now', 'destroy', 'closed'], [`keep bit ${NEW}: [object Object]`, 'flush'], 'skins:make', false, ['Sunset | Unfinished']], way);
  }
});

test('what opened it is gone: its tile, else its line, else the way to a new one', async t => {
  for (const [after, focus] of [[{ skins: [kept(B, 'Half')], drafts: [] }, `own:${B}`], [{ drafts: [], skins: [kept(B, 'Half', { look: { what: 'another' } })] }, `skin:change:bit:${B}`], [{ drafts: [] }, 'skins:make']]) {
    const m = start(t, { drafts: [begun(B, 'Half')] });
    await opened(m, `skin:continue:bit:${B}`);
    Object.assign(m.is, after);
    m.page.editor.goBack();
    await settle();
    assert.equal(m.page.focus(), focus);
  }
});

test('another page, a hidden one and a window that closes: the last stroke is kept, and the editor stays where it should', async t => {
  const m = start(t);
  await opened(m);
  m.page.editor.hold(SKIN, 'Sunset');
  document.hidden = true; document.dispatchEvent(new CustomEvent('visibilitychange')); document.hidden = false;
  assert.deepEqual([m.did(), m.page.isOpen()], [[`keep bit ${NEW}: [object Object]`, 'flush'], true]);
  m.page.editor.hold(SKIN, 'Dawn');
  const done = m.page.visits.finish();
  assert.deepEqual(m.did(), [`keep bit ${NEW}: [object Object]`, 'flush'], 'before it returns');
  assert.equal(await done, null);
  assert.equal(m.page.isOpen(), true);
  m.did();
  m.page.editor.hold(SKIN, 'Dusk');
  m.page.visits.leave();
  assert.deepEqual([m.did(), m.page.isOpen(), m.page.focus()], [[`keep bit ${NEW}: [object Object]`, 'flush'], false, null]);
});

test('a window that closes waits for “Use it”, also while that is still being checked', async t => {
  const m = start(t), checked = Promise.withResolvers(), used = Promise.withResolvers();
  await opened(m);
  m.does.use = () => used.promise;
  m.page.editor.checking(checked.promise.then(() => { m.page.editor.use({ skin: SKIN, name: 'Sunset' }); }));
  let isOver = false;
  m.page.visits.finish().then(() => { isOver = true; });
  await settle();
  assert.deepEqual([isOver, m.page.visits.unsaved()], [false, true]);
  checked.resolve();
  await settle();
  assert.equal(isOver, false);
  used.resolve({ id: NEW, became: 'kept', worn: true });
  await settle();
  assert.deepEqual([isOver, m.page.isOpen()], [true, false]);
});

// ---------- the answers of "Use it" ----------
// Opens a new one, colors it and presses "Use it", with this answer.
async function used(t, answer, { more = {}, then = {} } = {}) {
  const m = start(t, more);
  await opened(m);
  m.page.editor.color(SKIN, 'Sunset');
  m.did();
  m.does.use = () => { Object.assign(m.is, { skins: [kept(answer.id ?? NEW, 'Sunset')], ...then }); return answer; };
  await m.page.editor.use();
  await settle();
  return m;
}
test('worn: its page, with the keyboard on that skin, and that is heard', async t => {
  const m = await used(t, { id: NEW, became: 'kept', worn: true });
  assert.deepEqual([m.page.isOpen(), m.asked, m.page.focus(), m.page.heard(), m.page.words()], [false, [`use bit ${NEW}: [object Object]`, 'flush'], `own:${NEW}`, 'Bit wears “Sunset” now.', []]);
  assert.ok(m.page.did().includes('page of bit'));
});
test('not worn, and nothing refused: the same page, and it says that it’s saved', async t => {
  const m = await used(t, { id: NEW, became: 'kept', worn: false });
  assert.deepEqual([m.page.isOpen(), m.page.focus(), m.page.heard()], [false, `own:${NEW}`, '“Sunset” is saved.']);
  // It doesn't fit any more, or its companion is gone.
  const another = await used(t, { id: NEW, became: 'kept', worn: false }, { then: { skins: [kept(NEW, 'Sunset', { look: { what: 'another' } })] } });
  assert.equal(another.page.focus(), `skin:change:bit:${NEW}`);
  const gone = await used(t, { id: NEW, became: 'kept', worn: false }, { then: { skins: [] } });
  assert.equal(gone.page.focus(), 'skins:make');
});
test('refused: the editor stays with the words above the menu, and pressed again it tries again', async t => {
  for (const answer of [no('write-failed', 'No room.', { id: NEW, became: 'refused' }), no('not-worn', 'It couldn’t be put on.', { id: NEW, became: 'kept', worn: false }), no('gone', 'It’s gone.')]) {
    const m = await used(t, answer);
    assert.deepEqual([m.page.isOpen(), m.page.words()], [true, [answer.refused.text]]);
    m.does.use = { id: NEW, became: 'kept', worn: true };
    m.did();
    await m.page.editor.use();
    await settle();
    assert.deepEqual([m.page.isOpen(), m.page.words(), m.asked[0]], [false, [], `use bit ${NEW}: [object Object]`]);
  }
});
test('as a new one: its words stay until they’re closed, and everything goes on under the new id', async t => {
  const m = await used(t, { id: B, became: 'as-new', from: NEW, text: 'One of its own.', worn: true });
  assert.deepEqual([m.page.isOpen(), m.page.words(), m.page.focus()], [false, ['One of its own.'], `own:${B}`]);
  m.page.visits.notices()[0].close();
  assert.deepEqual(m.page.words(), []);
});
test('colored since the press: that is told once more, the editor stays and says where it is', async t => {
  for (const [worn, companions, key] of [[true, [BIT], 'made.sinceOn'], [true, [], 'made.sinceOff'], [false, [BIT], 'made.sinceOff']]) {
    const m = start(t, {}, { companions }), answer = Promise.withResolvers();
    await opened(m);
    m.does.use = () => answer.promise;
    m.page.editor.color('first', 'Sunset');
    const over = m.page.editor.use();
    m.page.editor.color('second', 'Sunset');
    answer.resolve({ id: B, became: 'as-new', from: NEW, text: 'One of its own.', worn });
    await over;
    assert.deepEqual([m.did(), m.page.isOpen(), m.page.words()], [[`keep bit ${NEW}: first`, `use bit ${NEW}: first`, `keep bit ${NEW}: second`], true, [STRINGS[key], 'One of its own.']]);
    m.page.editor.color('third', 'Sunset');
    assert.deepEqual(m.did(), [`keep bit ${B}: third`]);
  }
});
test('left meanwhile: no page opens and no focus moves; only what failed or went on as a new one is said, with its name', async t => {
  for (const [answer, says] of [[{ id: NEW, became: 'kept', worn: true }, []], [no('write-failed', 'No room.', { id: NEW, became: 'refused' }), ['Sunset: No room.']], [{ id: B, became: 'as-new', from: NEW, text: 'One of its own.', worn: true }, ['Sunset: One of its own.']]]) {
    const m = start(t), ends = Promise.withResolvers();
    await opened(m);
    m.page.editor.color(SKIN, 'Sunset');
    m.does.use = () => ends.promise;
    const over = m.page.editor.use();
    m.page.editor.goBack();
    await settle();
    m.did();
    m.page.find('skin:gold').focus();
    ends.resolve(answer);
    await over; await settle();
    assert.deepEqual([m.page.did().filter(what => what.startsWith('page')), m.page.focus(), m.page.words()], [[], 'skin:gold', says]);
  }
});

// ---------- steps that aren't kept ----------
test('a step that is refused reads “not kept” in the bar, and why stands above the menu for as long as it’s tried', async t => {
  const m = start(t);
  await opened(m);
  const text = 'No room.';
  m.does.keep = () => { m.is.unsent = [{ for: BIT, id: NEW, name: 'Sunset', text }]; return no('write-failed', text, { id: NEW, became: 'refused' }); };
  assert.deepEqual([await m.page.editor.color(SKIN, 'Sunset'), m.page.words()], [false, [text]]);
  m.page.editor.goBack();
  await settle();
  assert.deepEqual(m.page.words(), [`Sunset: ${text}`]);
  m.is.unsent = [];
  assert.deepEqual(m.page.words(), []);
});

test('more than 64 colors: who leaves reads what isn’t kept, once, and what was kept before stays', async t => {
  const says = [words('made.skin.lostColors', { skin: 'Sunset' })];
  for (const go of [m => m.page.editor.goBack(), m => m.page.escape(), m => m.page.visits.leave()]) {
    const m = start(t);
    await opened(m);
    m.page.editor.color(SKIN, 'Sunset');
    m.does.keep = { id: NEW, became: 'empty' };
    m.page.editor.color(null, 'Sunset', 'colors');
    await settle();
    assert.deepEqual(m.page.words(), [], 'the editor’s bar says it while it’s open');
    await go(m);
    await settle();
    assert.deepEqual(m.page.words(), says);
  }
  const m = start(t);
  await opened(m);
  m.page.editor.color(null, 'Sunset', 'colors');
  await settle();
  assert.deepEqual([m.page.visits.unsaved(), await m.page.visits.finish()], [true, says[0]]);
  // Everything undone loses nothing.
  m.page.editor.color(null, 'Sunset', 'unchanged');
  await settle();
  assert.deepEqual([m.page.visits.unsaved(), await m.page.visits.finish()], [false, null]);
});

test('its companion is gone: the bar and the words say so, and the editor stays; who leaves asks once more, and reads that it’s lost', async t => {
  const GONE = no('gone', 'It’s not there any more.'), m = start(t);
  await opened(m);
  m.does.keep = GONE;
  assert.equal(await m.page.editor.color(SKIN, 'Sunset'), false);
  await settle();
  assert.deepEqual([m.page.isOpen(), m.page.words()], [true, ['It’s not there any more.']]);
  delete m.runtime.inspect.all.bit;
  m.did();
  m.page.editor.goBack();
  await settle();
  assert.deepEqual([m.asked, m.page.words()], [[`keep bit ${NEW}: [object Object]`, 'flush'], [words('made.skin.lost', { name: 'Bit', skin: 'Sunset' })]]);
});
test('and when it’s back by then, that step is kept, and nothing is said', async t => {
  for (const way of ['leave', 'finish']) {
    const m = start(t);
    await opened(m);
    m.does.keep = no('gone', 'It’s not there any more.');
    m.page.editor.color(SKIN, 'Sunset');
    await settle();
    m.did();
    m.does.keep = (id, skin) => { const answer = { id: skin, became: 'kept' }; m.tell(id, answer); return answer; };
    const lost = way === 'leave' ? (m.page.visits.leave(), null) : await m.page.visits.finish();
    await settle();
    assert.deepEqual([m.asked.filter(one => one.startsWith('keep')), lost, m.page.words()], [[`keep bit ${NEW}: [object Object]`], null, []], way);
    if (way === 'finish') assert.deepEqual([m.page.isOpen(), m.page.did().filter(one => one.startsWith('bar'))], [true, ['bar true']], 'and the bar hears of it');
  }
  // A window that closes while it's still gone hears that it would be lost.
  const m = start(t);
  await opened(m);
  m.does.keep = no('gone', 'It’s not there any more.');
  m.page.editor.color(SKIN, 'Sunset');
  await settle();
  assert.equal(await m.page.visits.finish(), words('made.skin.lost', { name: 'Bit', skin: 'Sunset' }));
});

test('refused, used, and colored once more: the older step isn’t sent again after the newer one is kept, whatever became of “Use it”', async t => {
  const m = start(t), used = Promise.withResolvers();
  await opened(m);
  m.does.keep = no('gone', 'It’s not there any more.');
  m.page.editor.color('older', 'Sunset');
  await settle();
  m.does.use = () => used.promise;
  m.page.editor.use();
  await settle();
  m.does.keep = null;
  m.page.editor.color('newer', 'Sunset');
  await settle();
  used.resolve(no('gone', 'It’s not there any more.'));
  await settle();
  assert.deepEqual(m.did(), [`keep bit ${NEW}: older`, `use bit ${NEW}: older`, `keep bit ${NEW}: newer`]);
  m.page.editor.goBack();
  await settle();
  assert.deepEqual([m.asked, m.page.words()], [['flush'], []]);
});

test('over 64 colors while its companion was gone, and that is back: who leaves reads why it isn’t kept', async t => {
  for (const [answer, key] of [[{ id: NEW, became: 'empty' }, 'made.skin.lostColors'], [no('gone'), 'made.skin.lost']]) {
    const m = start(t);
    await opened(m);
    m.does.keep = no('gone', 'It’s not there any more.');
    m.page.editor.color(SKIN, 'Sunset');
    m.page.editor.color(null, 'Sunset', 'colors');
    await settle();
    m.did();
    m.does.keep = answer;
    m.page.editor.goBack();
    await settle();
    assert.deepEqual([m.asked, m.page.words()], [[`keep bit ${NEW}: colors`, 'flush'], [words(key, { name: 'Bit', skin: 'Sunset' })]], key);
  }
});

test('brought back from the list: on to its companion’s page, or only the words when somebody is elsewhere by then', async t => {
  for (const isHere of [true, false]) for (const half of [false, true]) {
    const m = start(t, { skins: [kept(A, 'Fern')] }, { worn: A }), says = words('made.isBack', { name: 'Fern' }), notBack = `Fern: ${STRINGS['made.draft.notBack']}`;
    m.page.chosen = 'clawd';
    m.page.redraw();
    await settle();
    m.page.find('skins:make').focus();
    m.page.did();
    m.page.menu.isBack({ for: BIT, id: A, name: 'Fern', rev: 1 }, { id: A, ...(half && { draft: { code: 'not-restored', text: '-' } }) }, isHere);
    await settle();
    assert.deepEqual([m.page.did(), m.page.chosen, m.page.words()], [isHere ? ['page of bit'] : [], isHere ? BIT : 'clawd', half ? [notBack] : isHere ? [] : [says]], JSON.stringify({ isHere, half }));
    if (isHere && !half) assert.equal(m.page.heard(), says);
  }
});

test('its companion goes while one is changed or gone on with: the words have that companion’s name', async t => {
  for (const key of [`skin:change:bit:${A}`, `skin:continue:bit:${B}`]) {
    const m = start(t, { skins: [kept(A, 'Fern')], drafts: [begun(B, 'Half')] }, { worn: A });
    await m.page.click(key);
    delete m.runtime.inspect.all.bit;
    m.does.keep = no('gone', 'It’s not there any more.');
    m.page.editor.color(SKIN, 'Sunset');
    m.page.editor.goBack();
    await settle();
    assert.deepEqual(m.page.words(), [words('made.skin.lost', { name: 'Bit', skin: 'Sunset' })], key);
  }
});

test('deleted halfway, then its unfinished changes are brought back from the list: its line says no more that they couldn’t be', async t => {
  for (const isBack of [true, false]) {
    const m = start(t, { skins: [kept(A, 'Fern', { draft: true })] }, { worn: A }), half = { draft: { code: 'not-restored', text: '-' } };
    m.does.remove = () => { m.is.skins = [kept(A, 'Fern')]; return no('not-deleted', 'Not now.', half); };
    await m.page.click(`skin:delete:bit:${A}`);
    if (isBack) m.is.skins = [kept(A, 'Fern', { draft: true })];
    m.page.menu.isBack({ for: BIT, id: A, name: 'Fern', rev: null }, { id: A, ...(!isBack && half) });
    await settle();
    assert.deepEqual(m.page.lines(), [isBack ? { text: `Fern | ${STRINGS['made.unfinishedChanges']}`, buttons: ['Change', 'Discard', 'Delete'] } : { text: `Fern | Not now. ${STRINGS['made.draft.notBack']}`, buttons: ['Try again', 'Change', 'Delete'] }]);
  }
});

test('changed in another window: the step goes on as a new one, said once, and the steps after it are that one’s', async t => {
  const m = start(t);
  await opened(m);
  const answer = { id: B, from: NEW, became: 'as-new', text: 'One of its own.' };
  m.does.keep = id => { m.tell(id, answer); return answer; };
  await m.page.editor.color('first', 'Sunset');
  m.does.keep = null;
  m.tell('clawd', { ...answer, id: C });                       // (the same skin's id, of another companion)
  await m.page.editor.color('second', 'Sunset');
  assert.deepEqual([m.did(), m.page.words(), m.page.isOpen()], [[`keep bit ${NEW}: first`, `keep bit ${B}: second`], ['One of its own.', 'My skin: One of its own.'], true]);
});

// ---------- deleting ----------
test('Delete goes at once: its line says so with an Undo, and Undo brings it back', async t => {
  for (const press of ['click', 'key']) {
    const m = start(t, { skins: [kept(A, 'Fern')] }, { worn: A });
    m.does.remove = () => { m.is.skins = []; return { id: A, rev: 7 }; };
    await m.page[press](`skin:delete:bit:${A}`);
    assert.deepEqual([m.did(), m.page.lines(), m.page.focus(), m.page.heard()], [[`remove bit ${A}`], [{ text: 'Fern was deleted', buttons: ['Undo'] }], press === 'key' ? `skin:undo:bit:${A}` : 'skins:make', words('undoReady', { what: 'Fern was deleted' })]);
    let rev = null;
    m.does.restore = (id, skin, its) => { rev = its; m.is.skins = [kept(A, 'Fern')]; return { id: A }; };
    await m.page.click(`skin:undo:bit:${A}`);
    assert.deepEqual([rev, m.page.tiles(), m.page.lines()[0].buttons, m.page.focus()], [7, ['Fern (on)'], ['Change', 'Delete'], `own:${A}`]);
  }
});
test('after ten seconds the Undo goes', async t => {
  const m = start(t, { skins: [kept(A, 'Fern')] }, { worn: A });
  m.does.remove = () => { m.is.skins = []; return { id: A, rev: 7 }; };
  await m.page.click(`skin:delete:bit:${A}`);
  mock.timers.tick(10000); await settle();
  assert.deepEqual(m.page.lines(), []);
});
test('an Undo that is refused is offered again with the reason, unless it’s gone', async t => {
  const m = start(t, { skins: [kept(A, 'Fern')] }, { worn: A });
  m.does.remove = () => { m.is.skins = []; return { id: A, rev: 7 }; };
  await m.page.click(`skin:delete:bit:${A}`);
  m.does.restore = no('too-many', 'Bit has 12.');
  await m.page.click(`skin:undo:bit:${A}`);
  assert.deepEqual([m.page.lines(), m.page.focus()], [[{ text: 'Bit has 12.', buttons: ['Undo'] }], `skin:undo:bit:${A}`]);
  m.does.restore = no('gone', 'It’s not there any more.');
  await m.page.click(`skin:undo:bit:${A}`);
  assert.deepEqual([m.page.lines(), m.page.words()], [[], ['Fern: It’s not there any more.']]);
});
test('an Undo for one that is gone: the keyboard goes to the way to a new one', async t => {
  for (const what of ['delete', 'discard']) {
    const m = start(t, what === 'delete' ? { skins: [kept(A, 'Fern')] } : { drafts: [begun(A, 'Fern')] }, { worn: what === 'delete' ? A : null });
    m.does.remove = m.does.discard = () => { Object.assign(m.is, { skins: [], drafts: [] }); return { id: A, rev: 7 }; };
    await m.page.key(`skin:${what}:bit:${A}`);
    m.does.restore = m.does.undoDiscard = no('gone', 'It’s not there any more.');
    await m.page.key(`skin:undo:bit:${A}`);
    assert.deepEqual([m.page.lines(), m.page.focus()], [[], 'skins:make'], what);
  }
});
test('what doesn’t come back as it was is said above the menu', async t => {
  for (const [more, says] of [[{ draft: { code: 'not-restored', text: '-' } }, STRINGS['made.draft.notBack']], [{ beside: { id: B, from: A, text: 'Beside it.' } }, 'Beside it.']]) {
    const m = start(t, { skins: [kept(A, 'Fern')] }, { worn: A });
    m.does.remove = () => { m.is.skins = []; return { id: A, rev: 7 }; };
    await m.page.click(`skin:delete:bit:${A}`);
    m.does.restore = () => { m.is.skins = [kept(A, 'Fern')]; return { id: A, ...more }; };
    await m.page.click(`skin:undo:bit:${A}`);
    assert.deepEqual(m.page.words(), [`Fern: ${says}`]);
  }
});
test('a refused Delete says why in its line, which stays; one that is gone already goes', async t => {
  for (const code of ['not-deleted', 'newer']) {
    const m = start(t, { skins: [kept(A, 'Fern')] }, { worn: A });
    m.does.remove = no(code, 'Not now.');
    await m.page.click(`skin:delete:bit:${A}`);
    assert.deepEqual([m.page.lines(), m.page.heard(), m.page.words()], [[{ text: 'Fern | Not now.', buttons: ['Change', 'Delete'] }], 'Not now.', []]);
    m.does.remove = () => { m.is.skins = []; return { id: A, rev: 1 }; };
    await m.page.click(`skin:delete:bit:${A}`);
    assert.deepEqual(m.page.lines().map(({ text }) => text), ['Fern was deleted']);
  }
  const m = start(t, { skins: [kept(A, 'Fern')] }, { worn: A });
  m.does.remove = () => { m.is.skins = []; return no('gone', 'It’s not there any more.'); };
  await m.page.click(`skin:delete:bit:${A}`);
  assert.deepEqual([m.page.lines(), m.page.focus()], [[{ text: 'Fern: It’s not there any more.', buttons: [] }], 'skins:make']);
  // Another one was put on while that was asked for: it has no line any more.
  const late = start(t, { skins: [kept(A, 'Fern'), kept(B, 'Moss')] }, { worn: A }), answer = Promise.withResolvers();
  late.does.remove = () => answer.promise;
  await late.page.click(`skin:delete:bit:${A}`);
  await late.page.click(`skin:delete:bit:${A}`);
  assert.deepEqual(late.did(), [`remove bit ${A}`], 'a second press asks for nothing');
  late.wears(BIT, B);
  answer.resolve(no('not-deleted', 'Not now.'));
  await settle();
  assert.deepEqual(late.page.words(), ['Fern: Not now.']);
});
test('refused while somebody is elsewhere: why stands above the menu with its name, and nothing waits in a line', async t => {
  const CASES = [['delete', 'remove', 'not-deleted'], ['delete', 'remove', 'no-undo'], ['delete', 'remove', 'gone'], ['forgood', 'removeForGood', 'not-deleted'], ['forgood', 'removeForGood', 'changed'], ['forgood', 'removeForGood', 'gone'],
    ['discard', 'discard', 'changed'], ['discard', 'discard', 'gone', 'new'], ['undo', 'restore', 'too-many']];
  for (const where of ['another page', 'an editor']) for (const [press, does, code, isNew] of CASES) {
    const m = start(t, isNew ? { drafts: [begun(A, 'Fern')] } : { skins: [kept(A, 'Fern', { draft: press === 'discard' })] }, { worn: isNew ? null : A }), answer = Promise.withResolvers(), at = `${press}, ${code}, ${where}`;
    if (press === 'forgood') m.does.remove = no('no-undo', 'There’s no room.');
    if (press === 'undo') m.does.remove = () => { m.is.skins = []; return { id: A, rev: 7 }; };
    if (['forgood', 'undo'].includes(press)) await m.page.click(`skin:delete:bit:${A}`);
    m.does[does] = () => answer.promise;
    await m.page[press === 'forgood' ? 'key' : 'click'](`skin:${press}:bit:${A}`);
    if (where === 'an editor') await m.page.click('skins:make'); else { m.page.chosen = 'clawd'; m.page.redraw(); }
    m.page.menu.left();
    await settle();
    assert.deepEqual([m.page.isOpen(), m.page.words()], [where === 'an editor', []], at);
    if (code === 'gone') Object.assign(m.is, { skins: [], drafts: [] });
    answer.resolve(no(code, 'Not now.'));
    await settle();
    assert.deepEqual(m.page.words(), ['Fern: Not now.'], at);
    if (where === 'an editor') m.page.editor.goBack(); else { m.page.chosen = BIT; m.page.redraw(); }
    await settle();
    if (code !== 'gone' && press !== 'undo') assert.deepEqual(m.page.lines().map(({ text, buttons }) => [/Not now|for good/.test(text), buttons.at(-1)]), [[false, 'Delete']], at);
  }
});
test('deleted halfway: its line says that the unfinished changes aren’t back, and tries again', async t => {
  const m = start(t, { skins: [kept(A, 'Fern', { draft: true })] }, { worn: A });
  m.does.remove = () => { m.is.skins = [kept(A, 'Fern')]; return no('not-deleted', 'Not now.', { draft: { code: 'not-restored', text: '-' } }); };
  await m.page.click(`skin:delete:bit:${A}`);
  assert.deepEqual(m.page.lines(), [{ text: `Fern | Not now. ${STRINGS['made.draft.notBack']}`, buttons: ['Try again', 'Change', 'Delete'] }]);
  m.does.restore = no('not-restored', 'Still not.');
  m.did();
  await m.page.click(`skin:again:bit:${A}`);
  assert.deepEqual([m.did(), m.page.lines()[0].text, m.page.focus()], [[`restore bit ${A}`], 'Fern | Still not.', `skin:again:bit:${A}`]);
  m.does.restore = () => { m.is.skins = [kept(A, 'Fern', { draft: true })]; return { id: A }; };
  await m.page.click(`skin:again:bit:${A}`);
  assert.deepEqual(m.page.lines(), [{ text: `Fern | ${STRINGS['made.unfinishedChanges']}`, buttons: ['Change', 'Discard', 'Delete'] }]);
});
test('deleted halfway, whatever the reason: that the unfinished changes aren’t back is said until they are, also after the next refused Delete', async t => {
  const half = { draft: { code: 'not-restored', text: '-' } }, notBack = STRINGS['made.draft.notBack'];
  const begins = () => { const m = start(t, { skins: [kept(A, 'Fern', { draft: true })] }, { worn: A }); m.does.remove = () => { m.is.skins = [kept(A, 'Fern')]; return no('not-deleted', 'Not now.', half); }; return m; };
  // Deleted once more, that is refused, and the answer says nothing of the changes.
  let m = begins();
  await m.page.click(`skin:delete:bit:${A}`);
  m.does.remove = no('not-deleted', 'Still not.');
  await m.page.click(`skin:delete:bit:${A}`);
  assert.deepEqual(m.page.lines(), [{ text: `Fern | Still not. ${notBack}`, buttons: ['Try again', 'Change', 'Delete'] }]);
  // No room to keep it: after the question it says so. Asked for good, that is refused, too.
  for (const before of [false, true]) for (const answer of [before ? no('no-undo', 'There’s no room.') : no('no-undo', 'There’s no room.', half)]) {
    m = begins();
    if (before) await m.page.click(`skin:delete:bit:${A}`);
    m.does.remove = () => { m.is.skins = [kept(A, 'Fern')]; return answer; };
    await m.page.click(`skin:delete:bit:${A}`);
    assert.deepEqual(m.page.lines()[0].buttons, ['Delete for good', 'Cancel']);
    await m.page.key(`skin:cancel:bit:${A}`);
    assert.deepEqual(m.page.lines(), [{ text: `Fern | ${notBack}`, buttons: ['Try again', 'Change', 'Delete'] }]);
    await m.page.click(`skin:delete:bit:${A}`);
    m.does.removeForGood = no('not-deleted', 'Not now.');
    await m.page.key(`skin:forgood:bit:${A}`);
    assert.deepEqual(m.page.lines(), [{ text: `Fern | Not now. ${notBack}`, buttons: ['Try again', 'Change', 'Delete'] }]);
    m.does.restore = () => { m.is.skins = [kept(A, 'Fern', { draft: true })]; return { id: A }; };
    await m.page.click(`skin:again:bit:${A}`);
    assert.deepEqual(m.page.lines(), [{ text: `Fern | ${STRINGS['made.unfinishedChanges']}`, buttons: ['Change', 'Discard', 'Delete'] }]);
  }
  // “For good” itself loses them, and what is gone altogether.
  m = start(t, { skins: [kept(A, 'Fern', { draft: true })] }, { worn: A });
  m.does.remove = no('no-undo', 'There’s no room.');
  await m.page.click(`skin:delete:bit:${A}`);
  m.does.removeForGood = () => { m.is.skins = [kept(A, 'Fern')]; return no('not-deleted', 'Not now.', half); };
  await m.page.key(`skin:forgood:bit:${A}`);
  assert.deepEqual(m.page.lines(), [{ text: `Fern | Not now. ${notBack}`, buttons: ['Try again', 'Change', 'Delete'] }]);
  for (const way of ['delete', 'forgood']) {
    m = start(t, { skins: [kept(A, 'Fern', { draft: true })] }, { worn: A });
    const gone = () => { m.is.skins = []; return no('gone', 'It’s not there any more.', half); };
    m.does.remove = way === 'delete' ? gone : no('no-undo', 'There’s no room.');
    m.does.removeForGood = gone;
    await m.page.click(`skin:delete:bit:${A}`);
    if (way === 'forgood') await m.page.key(`skin:forgood:bit:${A}`);
    assert.deepEqual(m.page.lines(), [{ text: `Fern: It’s not there any more. ${notBack}`, buttons: [] }], way);
  }
});
test('no room to keep a deleted one: its line asks, and only a yes deletes it for good', async t => {
  const m = start(t, { skins: [kept(A, 'Fern')] }, { worn: A });
  m.does.remove = no('no-undo', 'There’s no room.');
  await m.page.click(`skin:delete:bit:${A}`);
  const asks = { text: words('made.skin.forGood.ask', { name: 'Fern' }), buttons: ['Delete for good', 'Cancel'] };
  assert.deepEqual([m.page.lines(), m.page.focus()], [[asks], `skin:cancel:bit:${A}`]);
  await m.page.key(`skin:cancel:bit:${A}`);
  assert.deepEqual([m.page.lines()[0].buttons, m.page.focus()], [['Change', 'Delete'], `skin:delete:bit:${A}`]);
  await m.page.click(`skin:delete:bit:${A}`);
  m.does.removeForGood = no('not-deleted', 'Not now.');
  await m.page.key(`skin:forgood:bit:${A}`);
  assert.deepEqual(m.page.lines(), [{ text: 'Fern | Not now.', buttons: ['Change', 'Delete'] }]);
  await m.page.click(`skin:delete:bit:${A}`);
  m.does.removeForGood = () => { m.is.skins = []; return { id: A }; };
  m.did();
  await m.page.key(`skin:forgood:bit:${A}`);
  assert.deepEqual([m.did(), m.page.lines(), m.page.focus()], [[`removeForGood bit ${A}`], [{ text: 'Fern was deleted', buttons: [] }], 'skins:make']);
});

test('the first click and a held Enter cannot confirm the new skin question', async t => {
  const m = start(t, { skins: [kept(A, 'Fern')] }, { worn: A });
  let count = 0, time = 5000;
  t.mock.method(Date, 'now', () => time);
  m.does.remove = no('no-undo');
  m.does.removeForGood = () => { count++; return no('not-deleted'); };
  await m.page.click(`skin:delete:bit:${A}`);
  const confirm = `skin:forgood:bit:${A}`;
  time += 2;
  await m.page.click(confirm);
  assert.equal(count, 0);
  time += 500;
  assert.ok(press(m.page.find(confirm), 'Enter', { repeat: true }).defaultPrevented);
  await m.page.click(confirm);
  assert.equal(count, 1);
});

test('asked whether it may go for good, and it’s another one by then: nothing goes, and it asks again, about what is there now', async t => {
  const m = start(t, { skins: [kept(A, 'Fern')] }, { worn: A }), was = [], asks = { text: words('made.skin.forGood.ask', { name: 'Fern' }), buttons: ['Delete for good', 'Cancel'] };
  m.does.remove = no('no-undo', 'There’s no room.');
  m.does.removeForGood = (id, skin, its) => { was.push(its); return its === m.is.skins[0] ? (m.is.skins = [], { id: A }) : no('changed', 'It was changed.'); };
  await m.page.click(`skin:delete:bit:${A}`);
  const first = m.is.skins[0], next = m.is.skins[0] = kept(A, 'Moss', { draft: true });
  await m.page.key(`skin:forgood:bit:${A}`);
  const again = { ...asks, text: `It was changed. ${words('made.skin.forGood.ask', { name: 'Moss' })}` };
  assert.deepEqual([m.page.lines(), m.page.heard(), m.page.words()], [[again], again.text, []]);
  await m.page.key(`skin:cancel:bit:${A}`);
  assert.deepEqual(m.page.lines(), [{ text: `Moss | ${STRINGS['made.unfinishedChanges']}`, buttons: ['Change', 'Discard', 'Delete'] }], 'nothing is left of the question');
  await m.page.click(`skin:delete:bit:${A}`);
  await m.page.key(`skin:forgood:bit:${A}`);
  assert.deepEqual([was[0] === first, was[1] === next, m.page.lines()], [true, true, [{ text: 'Moss was deleted', buttons: [] }]]);
});
for (const kind of ['preview', 'app']) test(`one of a companion somebody made is changed in another window while it’s asked whether it may go for good: it stays (${kind})`, async t => {
  const w = world(kind), window = await w.open(), other = await w.open(), ask = name => words('made.skin.forGood.ask', { name });
  t.after(() => { for (const one of [...w.windows]) one.close(); });
  await put(window, withTinted(small(), [A, 11]));
  window.runtime.setCompanion(ID, { skin: A });
  await settle();
  const page = skinsPage(t, window, { chosen: ID });
  window.hook = (go, what, [, text]) => { if (what === 'made.save' && isTaken(text)) throw refusal('too-many'); return go(); };
  await quietly(async () => {
    await page.click(`skin:delete:${ID}:${A}`);
    assert.deepEqual(page.lines().map(({ text }) => text), [ask('Skin 11')]);
    assert.equal((await other.skins.rename(ID, A, 'Moss')).refused, undefined);
    await settle();
    await page.key(`skin:forgood:${ID}:${A}`);
    assert.deepEqual([page.lines().map(({ text }) => text), skinsIn(w)], [[`${STRINGS['made.no.changed']} ${ask('Moss')}`], ['1 11']]);
    await page.key(`skin:forgood:${ID}:${A}`);
    assert.deepEqual([page.lines(), skinsIn(w)], [[{ text: 'Moss was deleted', buttons: [] }], []]);
  });
});

// ---------- discarding ----------
test('Discard: a new one is gone, of a kept one only the changes, each with an Undo', async t => {
  for (const isNew of [true, false]) {
    const there = isNew ? { drafts: [begun(A, 'Fern')] } : { skins: [kept(A, 'Fern', { draft: true })] }, m = start(t, there, { worn: isNew ? null : A });
    m.does.discard = () => { Object.assign(m.is, isNew ? { drafts: [] } : { skins: [kept(A, 'Fern')] }); return { id: A }; };
    await m.page.key(`skin:discard:bit:${A}`);
    const says = { text: isNew ? 'Fern was discarded' : STRINGS['made.changesDiscarded'], buttons: ['Undo'] };
    assert.deepEqual([m.page.lines(), m.page.focus()], [isNew ? [says] : [{ text: 'Fern', buttons: ['Change', 'Delete'] }, says], `skin:undo:bit:${A}`]);
    m.does.undoDiscard = () => { Object.assign(m.is, there); return { id: A }; };
    m.did();
    await m.page.click(`skin:undo:bit:${A}`);
    assert.deepEqual([m.did(), m.page.lines().length, m.page.focus()], [[`undoDiscard bit ${A}`], 1, isNew ? `skin:continue:bit:${A}` : `own:${A}`]);
  }
});
test('a refused Discard says why in its line; opened again, there is no Undo for what was discarded', async t => {
  const m = start(t, { skins: [kept(A, 'Fern', { draft: true })] }, { worn: A });
  m.does.discard = no('changed', 'It was changed.');
  await m.page.click(`skin:discard:bit:${A}`);
  assert.deepEqual(m.page.lines()[0].text, `Fern | ${STRINGS['made.unfinishedChanges']} | It was changed.`);
  m.does.discard = () => { m.is.skins = [kept(A, 'Fern')]; return { id: A }; };
  await m.page.click(`skin:discard:bit:${A}`);
  assert.equal(m.page.lines().length, 2);
  await m.page.click(`skin:change:bit:${A}`);
  m.page.editor.goBack();
  await settle();
  assert.deepEqual([m.page.lines().length, m.page.focus()], [1, `skin:change:bit:${A}`]);
});

// ---------- when it's drawn again ----------
test('a change redraws the list even when the companion is gone, but steps in the editor leave it alone', async t => {
  const m = start(t);
  await settle();
  const count = does => { const was = m.page.redraws; does(); return m.page.redraws - was; };
  assert.deepEqual([count(() => m.tell(BIT)), count(() => m.tell(BIT, { id: A, became: 'kept' }))], [1, 1]);
  // An unfinished skin can still be in Yours, and the last one can go away.
  let left = [begun(B, 'Fern')];
  m.skins.whose = () => [];
  m.skins.unfinished = () => left.map(() => ({ kind: 'companion-skin', for: A }));
  m.skins.draftsOf = id => id === A ? left : [];
  assert.equal(count(() => m.tell(A)), 1);
  assert.equal(m.page.menu.theirs()[0].rows[0].name, 'Fern');
  left = [];
  assert.equal(count(() => m.tell(A)), 1);
  assert.deepEqual(m.page.menu.theirs(), []);
  await opened(m);
  assert.deepEqual([count(() => m.tell(BIT, { id: NEW, became: 'kept' })), count(() => m.tell(BIT))], [0, 0]);
});

// ---------- with real files ----------
// A window of real skins, with its page. Bit is there, and not on the screen.
const pageOf = (t, window) => skinsPage(t, window);
async function colorsOne(page, n, name, key = 'skins:make') {
  await page.click(key);
  const { id } = page.editor.given;
  page.editor.color(colored(n, id, name), name);
  await settle();
  return id;
}
for (const kind of ['preview', 'app']) test(`colored, used, changed, taken off, deleted and brought back, for a companion that isn’t on the screen (${kind})`, async t => {
  const w = world(kind), window = await w.open(), page = pageOf(t, window), { skins } = window;
  t.after(() => { for (const one of [...w.windows]) one.close(); });
  const id = await colorsOne(page, 1, 'Sunset');
  mock.timers.tick(800); await settle();
  assert.equal(w.drafts().size, 1);
  await page.editor.use(); await settle();
  assert.deepEqual([page.isOpen(), page.tiles(), page.label(), page.focus(), window.chosen(BIT), inSkin(w.made().get(id)), w.drafts().size], [false, ['Sunset (on)'], 'Sunset', `own:${id}`, id, 1, 0]);
  assert.deepEqual([window.runtime.getOptions().companions, page.heard()], [[], 'Bit wears “Sunset” now.'], 'nobody is brought on the screen');
  // Changed, and left with Back: unfinished changes, which Change goes on with.
  await page.click(`skin:change:bit:${id}`);
  assert.equal(which(page.editor.given.skin), 1);
  page.editor.color(colored(2, id, 'Dusk'), 'Dusk');
  page.editor.goBack(); await settle();
  assert.deepEqual([page.tiles(), page.lines()[0].buttons, inSkin(w.made().get(id))], [['Sunset (unfinished) (on)'], ['Change', 'Discard', 'Delete'], 1]);
  await page.click(`skin:change:bit:${id}`);
  assert.deepEqual([which(page.editor.given.skin), page.editor.given.name], [2, 'Dusk']);
  await page.editor.use(); await settle();
  assert.deepEqual([page.tiles(), inSkin(w.made().get(id))], [['Dusk (on)'], 2], 'its new name, too');
  // Off, and on again.
  await page.click('skin:gold');
  assert.deepEqual([page.tiles(), page.lines()], [['Dusk'], []]);
  await page.click(`own:${id}`);
  assert.deepEqual([page.tiles(), window.chosen(BIT)], [['Dusk (on)'], id]);
  // Deleted: it stays the chosen one, and the companion has its plain colors on until it's back.
  await page.click(`skin:delete:bit:${id}`);
  assert.deepEqual([page.tiles(), page.label(), window.chosen(BIT), w.made().has(id)], [[], 'Original', id, false]);
  await page.click(`skin:undo:bit:${id}`);
  assert.deepEqual([page.tiles(), page.label(), inSkin(w.made().get(id))], [['Dusk (on)'], 'Dusk', 2]);
  assert.deepEqual([skins.unsent(), page.words()], [[], []]);
});

for (const kind of ['preview', 'app']) test(`the file of a companion somebody made goes without what isn’t finished of its skins, and it’s known here that there is some (${kind})`, async t => {
  const w = world(kind), window = await w.open(), says = () => [page.menu.hasUnfinished(ID), skinsIn(w).map(one => one.split(' ')[1])];
  t.after(() => { for (const one of [...w.windows]) one.close(); });
  await put(window, withTinted(small(), [A, 11]));
  window.runtime.setCompanion(ID, { skin: A });
  await settle();
  const page = skinsPage(t, window, { chosen: ID });
  assert.deepEqual(says(), [false, ['11']]);
  await page.click(`skin:change:${ID}:${A}`);
  page.editor.color(tinted(small(), 2, A), 'Moss');
  page.editor.goBack(); await settle();
  assert.deepEqual(says(), [true, ['11']], 'changed');
  await page.click(`skin:discard:${ID}:${A}`);
  assert.deepEqual(says(), [false, ['11']], 'discarded');
  await page.click('skins:make');
  const { id } = page.editor.given;
  page.editor.color(tinted(small(), 3, id), 'Sunset');
  page.editor.goBack(); await settle();
  assert.deepEqual(says(), [true, ['11']], 'a new one that was never used');
  await page.click(`skin:continue:${ID}:${id}`);
  await page.editor.use(); await settle();
  assert.deepEqual(says(), [false, ['11', '3']], 'used');
});

for (const kind of ['preview', 'app']) test(`a skin that was colored in one window and deleted in the other: “Use it” makes one of its own (${kind})`, async t => {
  const w = world(kind), window = await w.open(), other = await w.open();
  t.after(() => { for (const one of [...w.windows]) one.close(); });
  const page = pageOf(t, window), id = await colorsOne(page, 1, 'Sunset');
  await page.editor.use(); await settle();
  await page.click(`skin:change:bit:${id}`);
  page.editor.color(colored(2, id), 'Sunset');
  mock.timers.tick(800); await settle();
  assert.equal((await other.skins.remove(BIT, id)).id, id);
  await settle();
  assert.deepEqual([page.isOpen(), page.words()], [true, []], 'nothing moves while somebody colors');
  await page.editor.use(); await settle();
  assert.deepEqual([page.isOpen(), page.words(), page.tiles()], [false, [STRINGS['made.skin.usedAsNew']], ['Sunset (on)']]);
  assert.notEqual(window.chosen(BIT), id);
  assert.deepEqual([...w.made().values()].map(inSkin), [2]);
});

for (const kind of ['preview', 'app']) test(`the last strokes wait for a companion deleted in another window (${kind})`, async t => {
  for (const way of ['Back', 'closing']) {
    const w = world(kind), window = await w.open(), other = await w.open();
    t.after(() => { for (const one of [...w.windows]) one.close(); });
    await put(window, small());
    const page = skinsPage(t, window, { chosen: ID });
    await page.click('skins:make');
    const { id } = page.editor.given, last = tinted(small(), 2, id, { does: it => it.paint('front', [[2, 1], [3, 1]], '#ffd700') });
    page.editor.color(tinted(small(), 1, id), 'Sunset');
    await settle();
    const { rev } = await other.drafts.remove(ID); await settle();
    assert.equal(window.skins.canHave(ID), false);
    const kept = page.editor.color(last, 'Sunset');
    if (way === 'closing') assert.equal(await page.visits.finish(), null);
    else { page.editor.goBack(); await settle(); }
    assert.deepEqual([await kept, w.drafts().size, page.words(), page.visits.unsaved()], [true, 1, [], false], way);
    await other.drafts.restore(ID, rev); await settle();
    const later = await w.restart(), { from, editor } = await later.skins.open(ID, { skin: id });
    assert.deepEqual([from, editor.skin.colors, editor.skin.inks, editor.skin.drawings.front.ink], ['draft', last.colors, last.inks, last.drawings.front.ink], way);
  }
});

for (const kind of ['preview', 'app']) test(`Delete is refused twice and the unfinished changes can’t be brought back: “Try again” stays until they are (${kind})`, async t => {
  const w = world(kind), window = await w.open(), page = pageOf(t, window);
  t.after(() => { for (const one of [...w.windows]) one.close(); });
  const id = await colorsOne(page, 1, 'Sunset');
  await page.editor.use(); await settle();
  await page.click(`skin:change:bit:${id}`);
  page.editor.color(colored(2, id), 'Sunset');
  page.editor.goBack(); await settle();
  assert.equal(w.drafts().size, 1);
  await quietly(async () => {
    for (const what of ['made.remove', 'drafts.restore']) w.refuse.add(what);
    for (const time of ['once', 'twice']) {
      await page.click(`skin:delete:bit:${id}`);
      assert.deepEqual([page.lines(), w.made().has(id), w.drafts().size], [[{ text: `Sunset | ${STRINGS['made.no.not-deleted']} ${STRINGS['made.draft.notBack']}`, buttons: ['Try again', 'Change', 'Delete'] }], true, 0], time);
    }
  });
  w.refuse.clear();
  await page.click(`skin:again:bit:${id}`);
  assert.deepEqual([page.lines()[0].buttons, w.drafts().size], [['Change', 'Discard', 'Delete'], 1]);
});

test('no room for a draft: the words say whose it is once somebody has left, and go when it’s kept', async t => {
  const w = world('app'), window = await w.open(), page = pageOf(t, window);
  t.after(() => { for (const one of [...w.windows]) one.close(); });
  await quietly(async () => {
    w.refuse.add('drafts.save');
    await colorsOne(page, 1, 'Sunset');
    page.editor.goBack(); await settle();
    assert.deepEqual([page.words(), page.lines().map(({ text }) => text)], [[`Sunset: ${STRINGS['made.draft.no.write-failed']}`], ['Sunset | Unfinished']]);
    w.refuse.clear();
    await window.drafts.flush(); await settle();
    assert.deepEqual([page.words(), w.drafts().size], [[], 1]);
  });
});

test('a choice that isn’t saved: the skin is kept, the editor stays, and pressed again it’s put on', async t => {
  const world = skinWindows(), window = await world.start(), page = pageOf(t, window);
  window.hook = (go, what) => { if (what === 'settings.save') throw refusal('write-failed'); return go(); };
  const id = await colorsOne(page, 1, 'Sunset');
  await quietly(() => page.editor.use()); await settle();
  assert.deepEqual([page.isOpen(), page.words(), world.files.made.has(id), window.chosen(BIT)], [true, [STRINGS['made.skin.no.not-worn']], true, 'original']);
  window.hook = null;
  await page.editor.use(); await settle();
  assert.deepEqual([page.isOpen(), page.words(), window.chosen(BIT), page.focus()], [false, [], id, `own:${id}`]);
});

test('100 skins: nobody begins one that would have no room, and one that goes makes room', async t => {
  const world = skinWindows(), idOf = n => `my-a${String(n).padStart(11, '0')}`;
  for (let n = 1; n <= MOST_OF['companion-skin']; n++) await world.disk.save(idOf(n), writeSkin({ for: BIT, skin: colored(n, idOf(n), `Skin ${n}`) }), 0);
  const window = await world.start(), page = pageOf(t, window);
  await settle();
  assert.deepEqual([page.tiles().length, page.make()], [100, { off: true, why: STRINGS['made.take.no.too-many-skins'] }]);
  await page.click('skins:make');
  assert.equal(page.isOpen(), false);
  await page.click(`own:${idOf(1)}`);
  await page.click(`skin:delete:bit:${idOf(1)}`);
  assert.deepEqual(page.make(), { off: false, why: '' });
});

test('a companion’s editor and a skin’s after one another: there is one visit, and what the first had is kept', async t => {
  const m = start(t), opens = m.page.drawing.visits.add({ what: 'source', open: () => ({ now: () => { m.asked.push('its last step'); return {}; }, using: () => null, kept() {}, focus() {}, destroy() {} }), keep: async () => ({}), use: async () => ({}), unsent: () => [], isAbout: () => false, nameOf: () => '', companion: () => BIT, since: () => '', used() {}, back() {} });
  opens.begin({ id: 'my-1', from: 'x', label: 'x' });
  m.page.menu.isBack({ for: 'nobody', id: A, rev: 1 }, { id: A });   // (nothing of it opens anything)
  await m.page.click('skins:make');
  assert.deepEqual([m.asked, m.page.editor.given.id, opens.open], [['open bit', 'its last step', 'flush'], NEW, null]);
});

test('only hosts bring this part and the visits are the menu’s one', () => {
  const read = name => readFileSync(new URL(`../ui/${name}`, import.meta.url), 'utf8'), files = readdirSync(new URL('../ui/', import.meta.url)).filter(name => name.endsWith('.js')), importing = what => files.filter(name => new RegExp(`(from|import\\() ?'\\./${what}'`).test(read(name)));
  assert.deepEqual([importing('skins-menu\\.js'), importing('visits\\.js'), importing('drawing\\.js')], [[], ['drawing.js'], []]);
  assert.ok(!/from '\.\.\/maker/.test(read('skins-menu.js')));
});
