// Somebody picks an animation for the pointer in a drawing, and "Use it" is to switch Pointer play on with it. That wish counts until the
// switch is on, whatever other windows do with the companion meanwhile. And whatever a drawing says that its companion doesn't, also when it's
// only that wish or another name, is among the deleted ones once it was discarded.
//   node --test tools/pointer-wish.test.mjs
import { designOf, ID, NAME, put, sourceIn, small, shade } from './lib/drawn-skins.mjs';   // (first: it brings what the engine needs of a page while it loads)
import test, { mock } from 'node:test';
import assert from 'node:assert/strict';
import { readDraft } from '../engine/made-file.js';
import { createDrafts } from '../maker/drafts.js';
import { createWork } from '../maker/editor/work.js';
import { paint, removePlay } from '../maker/source.js';
import { createDrawingMenu } from '../ui/drawing.js';
import { quietly, refusal, world } from './lib/skin-hosts.mjs';
import { HOSTS, makes, ok, settle, withAnimation } from './lib/skins-outside.mjs';

mock.timers.enable({ apis: ['setTimeout'] });                  // (nothing is sent or tried again by itself)
const PLAYS = withAnimation(small(), 'pointer', 4), WISH = { enablePointer: true };

const turnsOff = async window => { window.runtime.setCompanion(ID, { does: { pointer: false } }); await window.runtime.isSaved(ID); return window; };
// Another window, with the same switch off. (A window of these tests doesn't take that along by itself.)
const joins = async w => turnsOff(await w.open());

// A companion that has such an animation, and whose switch is off.
function each(name, run) {
  for (const kind of HOSTS) test(`${name} (${kind})`, async t => {
    const w = world(kind), window = await w.open();
    t.after(() => { for (const one of [...w.windows]) one.close(); });
    await put(window, PLAYS);
    await turnsOff(window);
    await quietly(() => run(w, window));
  });
}
const isOn = window => window.made.isPointerOn(ID);
const wishes = (window, source = PLAYS, name = NAME) => window.drafts.use(ID, { source, name, design: designOf(source, name), ...WISH });
const keeps = async (window, name, wish) => { const asked = window.drafts.keep(ID, PLAYS, name, wish); await window.drafts.flush(); return ok(await asked); };
const rows = async window => (await window.drafts.deleted()).rows;
// Once, right after this window has saved the companion: does(), of which everybody has heard by then.
const meanwhile = (window, does) => { let n = 0; window.hook = async (go, what) => { const answer = await go(); if (what === 'made.save' && !n++) { await does(); await settle(); } return answer; }; };

each('another window finishes a skin of it, or gives it another name, before the switch is asked for: it’s on, and the draft stays, in no list, until it’s opened', async (w, window) => {
  const other = await joins(w);
  for (const [does, name] of [[() => makes(other, 33), NAME], [() => other.made.change(ID, { name: 'Moss' }), 'Moss']]) {
    ok(await window.drafts.open(ID));
    meanwhile(window, does);
    assert.equal(ok(await wishes(window)).became, 'kept');
    assert.deepEqual([isOn(window), w.drafts().size, await rows(window), window.made.drawing(ID).name], [true, 1, [], name]);
    // (Nothing in it is its own: the name it had was the companion's.)
    assert.deepEqual(window.drafts.all(), []);
    const { from, name: called } = ok(await window.drafts.open(ID));
    assert.deepEqual([from, called, w.drafts().size, await rows(window)], ['companion', name, 0, []]);
    await turnsOff(window);
  }
  assert.deepEqual(sourceIn(w).skins.map(shade), [33]);
});

each('the switch can’t be saved, and another window finishes a skin: it’s still an unfinished one, also for the next page, until the switch is on', async (w, window) => {
  const other = await joins(w);
  let last = null;
  window.host.drafts.subscribe(change => { if (change.id === ID) last = change; });
  ok(await window.drafts.open(ID));
  meanwhile(window, () => makes(other, 33));
  const { hook } = window;
  window.hook = (go, what, args) => { if (what === 'settings.save') throw refusal('write-failed'); return hook(go, what, args); };
  assert.equal((await wishes(window)).refused.code, 'not-picked');
  window.hook = null;
  assert.deepEqual([isOn(window), window.drafts.all().map(({ id }) => id)], [false, [ID]]);
  window.drafts.stop();
  const list = async () => ({ files: [last], rev: last.rev, problems: [] });   // (what is on the disk by now)
  const drafts = createDrafts({ host: { ...window.host, drafts: { ...window.host.drafts, list } }, made: window.made }), next = { ...window, drafts };
  await drafts.ready;
  assert.deepEqual(drafts.all().map(({ id }) => id), [ID]);
  const { source, enablePointer } = ok(await drafts.open(ID));
  assert.equal(enablePointer, true);
  assert.equal(ok(await wishes(next, source)).became, 'kept');
  assert.deepEqual([isOn(window), drafts.all(), await rows(next)], [true, [], []]);
  drafts.stop();
});

each('another window takes that animation away before the switch is asked for: it stays off, and the drawing goes on as another companion with it', async (w, window) => {
  const other = await joins(w), without = removePlay(PLAYS, PLAYS.plays[0].id), next = paint(PLAYS, 'front', [[2, 0]], '#ff5fa2');
  ok(await window.drafts.open(ID));
  meanwhile(window, async () => ok(await other.made.changeDrawn(ID, { source: without, design: designOf(without) }, () => true)));
  const { id, became } = ok(await wishes(window, next));
  assert.deepEqual([became, isOn(window), sourceIn(w).plays, sourceIn(w, id).plays], ['as-new', false, undefined, PLAYS.plays]);
});

// ---------- discarded ----------
each('only another name, or only that wish, is something: discarded, each is in the list and comes back with it. What says nothing new isn’t', async (w, window) => {
  // (In the app the one from before is still there. The preview has one deleted drawing for a companion.)
  let n = 0;
  for (const [name, wish] of [['Moss', undefined], [NAME, WISH]]) {
    n = w.kind === 'app' ? n + 1 : 1;
    ok(await window.drafts.open(ID));
    await keeps(window, name, wish);
    ok(await window.drafts.discard(ID));
    const next = await w.restart();
    await turnsOff(next);
    const [row, ...more] = await rows(next);
    assert.deepEqual([row?.id, row?.name, more.length], [ID, name, n - 1]);
    ok(await next.drafts.restoreDeleted(row));
    const { from, name: is, enablePointer } = ok(await next.drafts.open(ID));
    assert.deepEqual([from, is, enablePointer], ['draft', name, wish?.enablePointer]);
    ok(await next.drafts.discard(ID));
    next.close();
    window = await joins(w);
  }
  ok(await window.drafts.open(ID));
  await keeps(window, NAME);
  ok(await window.drafts.discard(ID));
  assert.equal((await rows(window)).length, w.kind === 'app' ? 2 : 0);
});

// ---------- in the menu ----------
each('the animation is clicked while “Use it” is still being checked: the wish isn’t lost with the step that was pressed', async (w, window) => {
  const { document } = globalThis, element = () => Object.assign(new EventTarget(), { ownerDocument: globalThis.document, setAttribute() {}, getRootNode: () => globalThis.document, contains: () => false });
  globalThis.document = Object.assign(new EventTarget(), { defaultView: new EventTarget(), createElement: element });
  try {
    let on = null, work = null;
    const nothing = () => {};
    const menu = createDrawingMenu({ ...window, undo: { drop: nothing, say: nothing }, settled: nothing, opened: nothing, closed: nothing, tellScreen: nothing, show: nothing, focus: nothing, redraw: nothing,
      open(el, options) {
        on = options;
        work = createWork(options, { kept: step => on.onChange(step.source, step.name, work.pointer(step) ? WISH : undefined) });
        return { now: work.now, focus: nothing, using: nothing, kept: nothing, destroy: nothing };
      } });
    await menu.openDraft(ID);
    const pressed = work.now();
    work.animateOwn(PLAYS.plays[0].id);
    assert.deepEqual([work.pointer(), work.now().source], [true, pressed.source]);
    await window.drafts.flush();
    assert.equal(readDraft(w.drafts().get(ID)).enablePointer, true);
    await on.onDone({ ...pressed, design: designOf(pressed.source) });
    await window.drafts.flush();
    await settle();
    assert.ok(isOn(window) || readDraft(w.drafts().get(ID)).enablePointer, 'it’s on, or still an unfinished one that asks for it');
  } finally { globalThis.document = document; }
});
