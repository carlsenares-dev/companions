// What a page wants of a companion for a while (forNow): a level and switches over what the person chose, never saved and
// never among its settings.   node --test tools/for-now.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { design, startLive } from './live-runtime.mjs';
import { can } from '../engine/catalog.js';
import { activityOf, ACTIVITY, keepsStill } from '../engine/activity.js';

const KEY = 'companion.bit', kept = { activity: 'calm', does: { think: false } };
async function page(run, { saved = { [KEY]: JSON.stringify(kept) }, ...options } = {}) {
  const live = await startLive({ designs: { bit: design('bit'), frog: design('frog') }, saved, options: { gatherings: 'never', companions: ['bit'], ...options } });
  try { await live.step(3); return await run(live, live.all.bit); } finally { await live.stop(); }
}
const chosen = ({ activity, does }) => ({ activity, does });

test('it goes by what the page wants, and by its own settings again afterwards; those never change', () => page(async ({ runtime, saved, step }, me) => {
  const before = saved.get(KEY), told = [];
  runtime.on('change', change => told.push(change.type));
  assert.deepEqual([activityOf(me), can(me, 'think'), can(me, 'chair')], [ACTIVITY.calm, false, true]);
  const wants = { activity: 'lively', does: { think: true, chair: false } };
  runtime.forNow('bit', wants);
  wants.does.chair = true;                                  // (its own copy)
  assert.deepEqual([activityOf(me), can(me, 'think'), can(me, 'chair')], [ACTIVITY.lively, true, false]);
  assert.deepEqual(chosen(runtime.getCompanion('bit')), kept);
  // Another one takes its place, whole. null: like everyone.
  runtime.forNow('bit', { activity: null });
  assert.deepEqual([me.activity, can(me, 'think'), can(me, 'chair')], [null, false, true]);
  runtime.forNow('bit', { does: { chair: false } });
  assert.deepEqual([activityOf(me), can(me, 'think'), can(me, 'chair')], [ACTIVITY.calm, false, false]);
  runtime.forNow('bit', null);
  assert.deepEqual([activityOf(me), can(me, 'think'), can(me, 'chair')], [ACTIVITY.calm, false, true]);
  await step(2);
  assert.deepEqual([saved.get(KEY), told], [before, []], 'nothing is saved, and no menu hears of it');
}));

test('what the person changes counts at once, and ends what the page wanted there and nowhere else', () => page(async ({ runtime, saved }, me) => {
  const wants = { activity: 'lively', does: { chair: false, lounge: false } };
  runtime.forNow('bit', wants);
  // Something else first: what the page wants stays, and isn't saved along with it.
  runtime.setCompanion('bit', { skin: 'gold' });
  assert.deepEqual([me.look.key, me.activity, can(me, 'chair'), can(me, 'lounge')], ['gold', 'lively', false, false]);
  assert.deepEqual(chosen(JSON.parse(saved.get(KEY))), kept);
  // The menu changes one switch in what getCompanion says and gives all of them back.
  runtime.setCompanion('bit', { does: { ...runtime.getCompanion('bit').does, lounge: false } });
  runtime.setCompanion('bit', { does: { think: false } });
  assert.deepEqual([me.activity, can(me, 'chair'), can(me, 'lounge')], ['lively', false, true]);
  runtime.setCompanion('bit', { activity: 'chill' });
  assert.deepEqual([me.activity, can(me, 'chair')], ['chill', false]);
  assert.deepEqual(chosen(JSON.parse(saved.get(KEY))), { activity: 'chill', does: { think: false } });
  // The page asks anew: it counts again.
  runtime.forNow('bit', wants);
  assert.deepEqual([me.activity, can(me, 'lounge')], ['lively', false]);
}));

test('Still for now: it stops at once, and lives on afterwards', () => page(async ({ runtime, step }, me) => {
  runtime.forNow('bit', { activity: 'still' });
  await step(3);
  const at = [me.x, me.y];
  assert.ok(keepsStill(me));
  await step(1200);
  assert.deepEqual([me.x, me.y, me.moving], [...at, false]);
  runtime.forNow('bit', null);
  await step(3);
  assert.ok(!keepsStill(me) && me.living === me.gen, 'its own life goes on');
}, { saved: {} }));

test('one that comes later has it from the start; one with another design keeps it, and one that was taken away does not', () => page(async ({ runtime, all, step }) => {
  runtime.forNow('frog', { activity: 'still', does: { chair: false } });
  runtime.setOnScreen('frog', true);
  await step(1);
  assert.deepEqual([all.frog.activity, can(all.frog, 'chair')], ['still', false]);
  await runtime.replaceDesign('frog', design('frog'));
  assert.deepEqual([all.frog.activity, can(all.frog, 'chair'), runtime.getCompanion('frog').activity], ['still', false, null]);
  runtime.removeDesign('frog');
  await runtime.addDesign(design('frog'));
  assert.deepEqual([all.frog.activity, can(all.frog, 'chair')], [null, true]);
}));

test('what is no level and no switch counts as nothing wanted there; a companion there is none of is an error', () => page(async ({ runtime }, me) => {
  for (const wants of [{}, { activity: 'wild' }, { activity: 'toString' }, { does: { chair: 'no', think: null } }, { does: null }, undefined]) {
    runtime.forNow('bit', wants);
    assert.deepEqual([me.activity, can(me, 'think'), can(me, 'chair')], ['calm', false, true], JSON.stringify(wants));
  }
  assert.throws(() => runtime.forNow('nobody', { activity: 'still' }), /Unknown companion: nobody/);
}));

test('the menu shows what the person chose, and a click there counts at once', () => page(async ({ runtime }, me) => {
  // (Only as much of a page as the menu's cards need: every element remembers what it is made of.)
  class Node extends EventTarget {
    constructor(tag) { super(); Object.assign(this, { tag, nodeType: 1, children: [], attributes: {} }); }
    append(...nodes) { this.children.push(...nodes); }
    setAttribute(key, value) { this.attributes[key] = value; }
    set className(names) { this.names = names.split(' '); }
    get classList() { return { add: name => this.names.push(name) }; }
    all() { return [this, ...this.children.flatMap(node => node.all?.() ?? [])]; }
  }
  const had = Object.getOwnPropertyDescriptor(globalThis, 'document');
  globalThis.document = { createElement: tag => new Node(tag), createElementNS: (_, tag) => new Node(tag), createTextNode: textContent => ({ nodeType: 3, textContent }) };
  try {
    const { actionCards, menuOf, countOn } = await import('../ui/actions.js'), menu = menuOf(me, []);
    const ctx = { columns: 2, rerender() {}, undo: () => null, setDoes: edit => { const does = { ...runtime.getCompanion('bit').does }; edit(does); runtime.setCompanion('bit', { does }); } };
    const drawn = () => actionCards(ctx, me, menu).flatMap(card => card.all()), counts = () => menu.map(group => countOn(me, group));
    const toggle = id => drawn().find(node => node.attributes['data-focus'] === `does:${id}`), isOn = id => toggle(id).attributes['aria-checked'];
    const seen = () => [isOn('think'), isOn('chair'), drawn().some(node => node.names?.includes('still-note')), counts()];
    const own = seen();
    assert.deepEqual(own.slice(0, 3), ['false', 'true', false]);
    runtime.forNow('bit', { activity: 'still', does: { think: true, chair: false } });
    assert.deepEqual([keepsStill(me), can(me, 'think'), can(me, 'chair')], [true, true, false]);
    assert.deepEqual(seen(), own);
    toggle('chair').dispatchEvent(new Event('click'));
    assert.deepEqual([isOn('chair'), can(me, 'chair'), runtime.getCompanion('bit').does], ['false', false, { think: false, chair: false }]);
    toggle('chair').dispatchEvent(new Event('click'));
    toggle('think').dispatchEvent(new Event('click'));
    assert.deepEqual([isOn('chair'), can(me, 'chair'), isOn('think'), can(me, 'think'), runtime.getCompanion('bit').does], ['true', true, 'true', true, {}]);
    // On for everyone: switched off here and on again, it has no choice of its own any more and goes by everyone's.
    const throws = () => [isOn('party.host'), runtime.getCompanion('bit').does];
    assert.deepEqual(throws(), ['false', {}]);
    runtime.setOptions({ events: { parties: true } });
    assert.deepEqual(throws(), ['true', {}]);
    toggle('party.host').dispatchEvent(new Event('click'));
    assert.deepEqual(throws(), ['false', { 'party.host': false }]);
    toggle('party.host').dispatchEvent(new Event('click'));
    assert.deepEqual(throws(), ['true', {}]);
  } finally { if (had) Object.defineProperty(globalThis, 'document', had); else delete globalThis.document; }
}));
