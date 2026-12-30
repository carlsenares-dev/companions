// The card of a companion that a person made (ui/made-card.js) and the part with its eyes (ui/made-eyes.js), for a menu that makes them anew
// only when something in them is another: their facts are others whenever they would show something else, and the same while they show the same.
//   node --test tools/made-card.test.mjs
import { openPage, type } from './lib/pretend-page.mjs';      // (first: the menu needs a page while it loads)
import test from 'node:test';
import assert from 'node:assert/strict';
import './lib/files-from-others.mjs';
const { cardFacts, madeCard } = await import('../ui/made-card.js'), { eyesFacts, madeEyes } = await import('../ui/made-eyes.js');

const ID = 'my-000000000001', art = Array.from({ length: 8 }, () => 'SSSSSSSS'), BOX = { c: 1, r: 4, w: 2, h: 1 };
// Everything the card is made from, as it is at first; `change` makes one thing in it another.
function begin(change = () => {}) {
  const has = { source: { arms: 'auto', eyes: 'auto' }, notes: { eyes: 'found', patch: BOX }, locked: false }, is = { canSave: true, isFromIcon: false, changed: new Set(), plan: 'player', name: 'Pip' };
  const state = { notes: new Map(), halfBack: new Map(), eyesOpen: new Map(), eyesBy: new Map(), draft: null, asked: null, name: null };
  change({ has, is, state });
  const nothing = () => {}, ctx = { state, made: { get: () => has, isMade: () => true, canSave: () => is.canSave, isFromIcon: () => is.isFromIcon }, offersFile: () => is.canSave, goesWithout: id => is.changed.has(id),
    change: nothing, pickEyes: nothing, useFile: nothing, remove: nothing, saveFile: nothing, draftBack: nothing, redraw: nothing, hold: nothing, focus: nothing, chooseOther: nothing };
  const me = { design: { id: ID, name: is.name, plan: is.plan, body: { art, palette: { S: '#c68642' } } } };
  return { has, is, state, facts: () => cardFacts(ctx, me), card: () => look(madeCard(ctx, me)), eyes: { facts: () => eyesFacts(ctx, me), card: () => { const node = madeEyes(ctx, me); return node && look(node); } } };
}
const look = node => (node.nodeType === 3 ? node.textContent : { tag: node.tag, has: [...node.attributes].map(([key, value]) => `${key}=${value}`).sort(), style: Object.entries(node.style).filter(([, value]) => typeof value === 'string'), value: node.value, in: node.childNodes.map(look) });
const isSame = (a, b) => a.length === b.length && a.every((fact, i) => Object.is(fact, b[i]));

const CHANGES = {
  'a newer version of the app made it': ({ has }) => { has.locked = true; },
  'the picture in its file cannot be opened': ({ has }) => { has.unreadable = 'It can’t be read.'; },
  'something didn’t work': ({ state }) => state.notes.set(ID, 'No room.'),
  'something else didn’t work': ({ state }) => state.notes.set(ID, 'It’s gone.'),
  'its unfinished changes aren’t back': ({ state }) => state.halfBack.set(ID, 'Try again.'),
  'other arms': ({ has }) => { has.source.arms = 'slim'; },
  'another file asks something': ({ state }) => { state.asked = { id: ID, bytes: new Uint8Array(4), on: 1 }; },
  'it can’t be saved as a file': ({ is }) => { is.canSave = false; },
  'it was made from an icon': ({ is }) => { is.isFromIcon = true; is.canSave = false; },
  'something of it isn’t finished': ({ is }) => is.changed.add(ID),
};
// The part with its eyes, while it's open.
const EYES = {
  'it’s closed': ({ state }) => state.eyesOpen.set(ID, false),
  'its picture can’t be opened': ({ has }) => { has.unreadable = 'It can’t be read.'; },
  'its eyes weren’t found for sure': ({ has }) => { has.notes.eyes = 'unsure'; },
  'no eyes': ({ has }) => { has.source.eyes = 'none'; },
  'its eyes somewhere else': ({ has }) => { has.source.eyes = { ...BOX, r: 3 }; },
  'they were found somewhere else': ({ has }) => { has.notes.patch = { ...BOX, r: 5 }; },
  'the other one is somewhere else': ({ has }) => { has.source.eyes = { ...BOX, other: { c: 5, r: 3, w: 2, h: 1 } }; },
  'they’re being moved with the keyboard': ({ state }) => { state.draft = { id: ID, eyes: { ...BOX, c: 0 }, by: 0 }; },
};

test('whatever the card shows is in its facts', () => {
  openPage();
  const before = begin();
  assert.deepEqual([isSame(before.facts(), before.facts()), before.card()], [true, before.card()], 'nothing changed: the same card');
  for (const [name, change, isEyes] of [...Object.entries(CHANGES), ...Object.entries(EYES).map(one => [...one, true])]) {
    const all = begin(({ state }) => state.eyesOpen.set(ID, true)), now = isEyes ? all.eyes : all, was = { facts: now.facts(), card: now.card() };
    change(all);
    const facts = now.facts();
    assert.notDeepEqual(now.card(), was.card, `${name}: this shows something else`);
    assert.ok(!isSame(was.facts, facts), `${name}: and the facts are others`);
    assert.ok(isSame(facts, now.facts()), `${name}: only once`);
  }
});

test('a different reason to try again changes the card', () => {
  openPage();
  const now = begin(({ state }) => state.halfBack.set(ID, 'No room.'));
  const card = now.card(), facts = now.facts();
  now.state.halfBack.set(ID, 'There may be more.');
  assert.notDeepEqual(now.card(), card);
  assert.ok(!isSame(facts, now.facts()));
});

test('what is about another companion makes no other card', () => {
  openPage();
  const now = begin(), was = now.facts();
  now.state.draft = { id: 'my-000000000002', box: BOX };
  now.state.asked = { id: 'my-000000000002' };
  now.is.changed.add('my-000000000002');
  now.state.notes.set('my-000000000002', 'No.');
  assert.ok(isSame(was, now.facts()));
});

test('the field with its name stays the same one, with what somebody types in it', () => {
  const page = openPage(), now = begin(), first = now.facts(), field = first.find(fact => fact?.tag === 'input');
  page.body.append(field);
  field.focus();
  type(field, 'Pippa');
  now.state.notes.set(ID, 'No room.');
  const next = now.facts().find(fact => fact?.tag === 'input');
  assert.deepEqual([next === field, field.value], [true, 'Pippa']);
});
