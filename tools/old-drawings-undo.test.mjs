import { click, openPage, press, send } from './lib/pretend-page.mjs';
import assert from 'node:assert/strict';
import test from 'node:test';
import { readDraft, readKept, writeDraft } from '../engine/made-file.js';
import { writeAnimation, writeHat, writeSkin } from '../engine/own-file.js';
import { createHatWork, drawn as hatDrawn } from '../maker/editor/hat-work.js';
import { textsWith } from '../maker/editor/kit.js';
import { createVisits as animationVisits } from '../maker/editor/play-visit.js';
import { createPlayWork } from '../maker/editor/play-work.js';
import { createSkinWork } from '../maker/editor/skin-work.js';
import { createWork } from '../maker/editor/work.js';
import { build } from '../maker/plans/free.js';
import { emptySource, playToOpen } from '../maker/source.js';
import { createDrawingMenu } from '../ui/drawing.js';
import { createHatsMenu } from '../ui/hats-menu.js';
import { createVisits } from '../ui/visits.js';
import { settle } from './lib/skin-windows.mjs';
import { assertOpened, companions, draftIds, filesIn, fixture, hooks, thingAt } from './old-drawings/fixtures.mjs';

const COLOR = '#28aa83';
class Observer { observe() {} unobserve() {} disconnect() {} }
Object.assign(globalThis, { devicePixelRatio: 2, ResizeObserver: Observer, location: { origin: 'https://app.test' },
  getComputedStyle: () => ({ colorScheme: 'light', direction: 'ltr' }),
  matchMedia: () => ({ matches: false, addEventListener() {}, removeEventListener() {} }), addEventListener() {}, removeEventListener() {} });
function stroke(work, c, r) {
  work.tool('pencil');
  if (work.state().mirror) work.mirror();
  work.choose(COLOR);
  work.down([c + 0.5, r + 0.5]);
  work.up();
}

async function roundTrip(work, before, edit, save) {
  assert.equal(await save(), before, 'at opening');
  assert.equal(work.can().undo, false);
  edit();
  assert.equal(work.can().undo, true);
  const changed = await save();
  assert.notEqual(changed, before, 'after the edit');
  work.undo();
  assert.equal(work.can().undo, false, 'one edit');
  assert.equal(await save(), before, 'after Undo');
  work.redo();
  assert.equal(await save(), changed, 'after Redo');
}

test('one stroke in a kept companion can be saved, undone and redone', async t => {
  const names = companions.filter(name => !['player', 'poses'].includes(name));
  const { disk, window } = await filesIn(t, 'preview', { kept: names });
  for (const name of names) {
    const text = fixture(name), { design: { id } } = readKept(text);
    const work = createWork(assertOpened(await window.drafts.open(id)));
    if (name === 'roomy') work.look('side');
    await roundTrip(work, text, () => stroke(work, 1, 1), async () => {
      const { source, name } = work.now();
      const { design, problem } = build(source, { name });
      assert.ok(design, problem);
      assertOpened(await window.made.changeDrawn(id, { design, source, name }, () => true));
      return disk.made().get(id);
    });
  }
  assert.deepEqual([...disk.drafts()], []);
});

test('changing the imported face can be undone and redone to the same file', async t => {
  const { disk, window } = await filesIn(t, 'preview', { kept: ['player'] });
  const text = fixture('player'), { design: { id } } = readKept(text);
  const { was, now } = assertOpened(await window.made.change(id, { eyes: 'none' }, { history: true }));
  const edited = disk.made().get(id);
  assert.ok(was && now);
  assert.notEqual(edited, text);
  assertOpened(await window.made.putLook(id, was, now));
  assert.equal(disk.made().get(id), text);
  assertOpened(await window.made.putLook(id, now, was));
  assert.equal(disk.made().get(id), edited);
});

const editable = {
  skin: {
    create: createSkinWork,
    edit(work) {
      const { figure } = work.seen(work.now(), 'front');
      const { c, r } = figure.squares.find(square => square.key === 'front');
      stroke(work, c, r);
    },
    value(work) {
      const { skin, problem } = work.workedOut();
      assert.ok(skin, problem);
      return skin;
    },
    write: (work, read, value) => writeSkin({ for: read.for, skin: value }),
  },
  animation: {
    create: createPlayWork,
    edit(work) {
      work.show(1);
      const { art } = work.picture(), r = art.findIndex(row => /[^.]/.test(row));
      stroke(work, art[r].search(/[^.]/), r);
    },
    value(work) {
      const { out, problem } = work.result();
      assert.ok(out, problem);
      return out;
    },
    write: (work, read, value) => writeAnimation({ for: read.for, ...value }),
  },
  hat: {
    create: createHatWork,
    edit(work) {
      const { art } = work.now(), r = art.findIndex(row => /[^.]/.test(row));
      stroke(work, art[r].search(/[^.]/), r);
    },
    value(work, editor) {
      return { ...hatDrawn(work.now(), work.id), for: editor.for, over: editor.on ?? editor.design?.id, start: work.now().start, mirror: work.mirrored() };
    },
    write: (work, read, { for: whose, over, start, mirror, ...hat }) => writeHat({ for: whose, hat }),
  },
};

test('a kept skin, animation and hat keep their bytes through a stroke and Undo', async t => {
  const names = Object.keys(editable);
  const { window } = await filesIn(t, 'preview', { kept: names });
  for (const name of names) {
    const { read, open } = thingAt(window, name), { editor } = assertOpened(await open());
    const { create, edit, write, value } = editable[name], work = create(editor, hooks);
    await roundTrip(work, fixture(name), () => edit(work), () => write(work, read, value(work, editor)));
  }
});

async function sendDraft(window, keep) {
  const saving = keep();
  await settle();
  assert.deepEqual(await window.drafts.flush(), []);
  assert.equal(assertOpened(await saving).became, 'kept');
}

async function openDraftHat(t, window, id) {
  const page = openPage();
  let editor;
  const ctx = {
    ...window, hats: window.hats, undo: { drop() {}, say() {} }, redraw() {}, focus() {}, settled: async () => {},
    opened: el => page.body.append(el), closed: el => el.remove(),
    open(_, options) {
      editor = options;
      return { focus() {}, now: () => ({}), destroy() {} };
    },
  };
  const visits = createVisits(ctx), hats = createHatsMenu({ ...ctx, visits });
  t.after(() => { visits.leave(); hats.destroy(); });
  await ctx.hats.ready;
  const [list] = hats.theirs(), row = list.rows.find(one => one.id === id);
  assert.ok(row);
  await row.does.open(row.focus);
  assert.ok(editor);
  assert.equal(editor.mirror, false);
  return editor;
}

test('an unfinished skin, animation and hat save the same bytes after Undo', async t => {
  const names = Object.keys(editable), drafts = names.map(name => `unfinished-${name}`);
  const { disk, window } = await filesIn(t, 'app', { drafts });
  for (const name of names) {
    const file = `unfinished-${name}`, text = fixture(file);
    const { id, list, things, open } = thingAt(window, name, true);
    const editor = name === 'hat' ? await openDraftHat(t, window, id) : assertOpened(await open()).editor;
    const { create, edit, value } = editable[name], work = create(editor, hooks);
    await roundTrip(work, text, () => edit(work), async () => {
      await sendDraft(window, () => things.keep(list, id, value(work, editor), editor.name));
      return disk.drafts().get(draftIds[file]);
    });
  }
  assert.deepEqual([...disk.made()], []);
});

test('an unfinished companion keeps its pixels and beginning through Undo', async t => {
  const drafts = ['unfinished-companion', 'unfinished-pointer'];
  const { disk, window } = await filesIn(t, 'preview', { drafts });
  for (const file of drafts) {
    const id = draftIds[file], text = fixture(file);
    const work = createWork(assertOpened(await window.drafts.open(id)));
    await roundTrip(work, text, () => stroke(work, 1, 1), async () => {
      const { source, name } = work.now();
      await sendDraft(window, () => window.drafts.keep(id, source, name, { enablePointer: work.pointer() }));
      return disk.drafts().get(id);
    });
  }
  assert.deepEqual([...disk.made()], []);
});

test('Undo crosses back from an animation and Redo restores its changed frame', async t => {
  const { disk, window } = await filesIn(t, 'app', { kept: ['roomy'] });
  const text = fixture('roomy'), { design, source } = readKept(text, { source: true }), { id, name } = design;
  const parent = createWork(assertOpened(await window.drafts.open(id)));
  const { id: move } = source.plays.find(one => one.as === 'fight');
  const page = openPage(), element = document.createElement('div'), told = [], cameBack = [];
  page.body.append(element);
  const stay = source => sendDraft(window, () => window.drafts.keep(id, source));
  const visits = animationVisits({
    t: textsWith(), check: async design => ({ design, notes: [] }), others: () => [], clipboard: { piece: null },
    element, leave: parent.now, built: ({ source, name }) => build(source, { name }),
    tell({ source }) { const sent = stay(source); told.push(sent); return sent; },
    hide() {}, back(got) { cameBack.push(got); parent.visited(got); },
  });
  t.after(() => visits.destroy());
  const play = source.plays.find(one => one.id === move);
  const open = () => visits.open(move, play.as, 'own:change');
  open();
  visits.goBack();
  assert.equal(visits.isOpen(), false);
  assert.equal(cameBack.length, 1);
  assert.equal(cameBack[0].isTold, false);
  assert.equal(told.length, 0);
  assert.equal(parent.can().undo, false, 'a quiet round trip');
  assert.equal(disk.drafts().size, 0);
  assert.equal(disk.made().get(id), text);

  open();
  click(page.find('[data-focus="picture:1"]'));
  click(page.find('[data-focus="tool:eraser"]'));
  const paper = page.find('.ed-paper'), art = play.pictures[1].art;
  const [w, h] = createPlayWork(playToOpen(source, design, move)).size();
  const top = art.findIndex(row => /[^.]/.test(row)), r = top + h - art.length, c = art[top].search(/[^.]/) + (w - art[0].length) / 2;
  press(paper, 'ArrowLeft');
  for (let i = 0; i < c; i++) press(paper, 'ArrowRight');
  for (let i = 0; i < r; i++) press(paper, 'ArrowDown');
  press(paper, 'Enter');
  visits.goBack();
  assert.equal(visits.isOpen(), false);
  assert.equal(cameBack.length, 2);
  assert.equal(cameBack[1].isTold, true);
  await Promise.all(told);
  const edited = disk.drafts().get(id);
  assert.ok(edited);
  const { source: changed } = readDraft(edited);
  const after = changed.plays.find(one => one.id === move);
  assert.deepEqual(after.pictures[0], play.pictures[0]);
  assert.notDeepEqual(after.pictures[1].art, play.pictures[1].art);
  assert.equal(after.hit, play.hit);
  assert.deepEqual(parent.now().source, changed);
  parent.undo();
  assert.equal(parent.can().undo, false);
  assert.deepEqual(parent.now().source, source);
  assertOpened(await window.made.changeDrawn(id, { design: build(source, { name }).design, ...parent.now() }, () => true));
  assert.equal(disk.made().get(id), text);
  parent.redo();
  await stay(parent.now().source);
  assert.equal(disk.drafts().get(id), edited);
  const pictureColors = ({ pictures, colors }) => pictures.map(({ art }) => art.map(row => Array.from(row, ch => colors[ch] ?? null)));
  const reopened = createPlayWork(playToOpen(parent.now().source, build(changed, { name }).design, move));
  const { out } = reopened.result();
  assert.deepEqual(pictureColors({ pictures: out.play.pictures, colors: out.colors }), pictureColors({ pictures: after.pictures, colors: changed.colors }));
});

test('one stroke keeps a side of its own and one Undo brings back the suggestion', () => {
  const { design, source } = readKept(fixture('legs'), { source: true });
  const work = createWork({ source, name: design.name });
  const text = () => writeDraft({ ...work.now() });
  const before = text();
  work.look('side');
  assert.equal(work.madeSide().art.join('\n') + '\n', fixture('side-paper', 'pixels'));
  assert.deepEqual(work.picture().art, work.madeSide(source).art);
  assert.deepEqual(JSON.parse(text()).source.side, { from: 'front' });
  const explicit = createWork({ source, name: design.name });
  explicit.look('side');
  explicit.side('drawn');
  assert.deepEqual(explicit.picture().art, work.madeSide(source).art);
  for (const editor of [explicit, work]) {
    editor.choose(source.colors.B.toLowerCase());
    editor.press([1, 1]);
  }
  const changed = text();
  assert.equal(changed, writeDraft({ ...explicit.now() }));
  assert.notEqual(changed, before);
  work.undo();
  assert.equal(text(), before);
  assert.equal(work.can().undo, false);
  work.redo();
  assert.equal(text(), changed);
});

test('growing, shrinking and cutting the paper moves the eyes, mouth and hat line', () => {
  const { design, source } = readKept(fixture('roomy'), { source: true });
  const work = createWork({ source, name: design.name });
  const states = [writeDraft(work.now())];
  const at = (col, row) => {
    const { eyes, legs, mouth, head } = work.now().source.front;
    assert.deepEqual(eyes.boxes, [[3 + col, 3 + row, 3 + col, 3 + row], [7 + col, 3 + row, 8 + col, 3 + row]]);
    assert.deepEqual(legs.boxes, [[3 + col, 7 + row, 4 + col, 8 + row], [7 + col, 7 + row, 8 + col, 8 + row]]);
    assert.deepEqual(mouth, [4 + col, 5 + row, 5 + col, 5 + row]);
    assert.deepEqual(head, { cols: [3 + col, 8 + col], top: 2 + row });
  };
  for (const [edge, way, col, row, size] of [
    ['left', 1, 1, 0, [13, 10]], ['top', 1, 1, 1, [13, 11]],
    ['left', -1, 0, 1, [12, 11]], ['left', -1, -1, 1, [11, 11]],
  ]) {
    work.edge(edge, way);
    if (col === -1) {
      assert.equal(writeDraft(work.now()), states.at(-1), 'before confirming the cut');
      work.yes();
    }
    at(col, row);
    assert.deepEqual(work.size(), size);
    states.push(writeDraft(work.now()));
  }
  assert.equal(work.now().source.front.art[5][0], '.');
  for (const expected of states.slice(0, -1).reverse()) {
    work.undo();
    assert.equal(writeDraft(work.now()), expected);
  }
  for (const expected of states.slice(1)) {
    work.redo();
    assert.equal(writeDraft(work.now()), expected);
  }
});

async function closeBeginning(t, source, name, way) {
  const { disk, window } = await filesIn(t, 'preview');
  const page = openPage(), menu = createDrawingMenu({
    ...window, undo: { drop() {}, say() {} }, redraw() {}, focus() {}, opened: el => page.body.append(el), closed: el => el.remove(),
    open() {
      const work = createWork({ source, name });
      return { now: work.now, loss() {}, using: () => false, destroy: work.close, focus() {} };
    },
  });
  t.after(() => menu.destroy());
  await menu.draw();
  const element = page.find('.companion-maker');
  assert.ok(element);
  send(element, 'companions:begun', { detail: { way } });
  assert.equal(menu.leave(), true);
  assert.deepEqual(await window.drafts.flush(), []);
  return disk;
}

// (Choosing and cutting it out was work already.)
test('a companion made from a picture stays unfinished, also before the first stroke', async t => {
  const { design, source } = readKept(fixture('picture'), { source: true });
  const disk = await closeBeginning(t, source, design.name, 'picture');
  const [draft, ...others] = [...disk.drafts().values()];
  assert.deepEqual(others, []);
  assert.deepEqual(readDraft(draft).source, source);
});

test('opening a blank sheet and closing it leaves nothing unfinished', async t => {
  const disk = await closeBeginning(t, emptySource(), '', null);
  assert.deepEqual([...disk.drafts(), ...disk.made()], []);
});
