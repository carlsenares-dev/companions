import { click, openPage } from './lib/pretend-page.mjs';   // (first: it sets up a page without a browser)
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { readKept, writeDraft } from '../engine/made-file.js';
import { writeAnimation } from '../engine/own-file.js';
import { playToOpen } from '../maker/source.js';
import { createPlayDraft } from '../maker/editor/play-draft.js';
import { createPlayWork } from '../maker/editor/play-work.js';
import { createVisits } from '../maker/editor/play-visit.js';
import { createWork } from '../maker/editor/work.js';
import { textsWith } from '../maker/editor/kit.js';
import { build } from '../maker/plans/free.js';
import { drawing, marked } from './lib/drawn-sources.mjs';
import { assertOpened, companions, filesIn, fixture } from './old-drawings/fixtures.mjs';

const ID = 'my-000000000001', COLOR = '#28aa83';
const json = value => JSON.stringify(value);
const load = name => JSON.parse(readFileSync(new URL(`../companions/${name}/design.json`, import.meta.url)));
const saved = work => {
  const { out, draft, problem } = work.result();
  assert.ok(out ?? draft, problem);
  return json(out ?? draft);
};
const open = (design, fields = {}, hooks) => createPlayWork({ id: ID, design, ...fields }, hooks);
const press = (work, [c, r], grip) => { work.down([c + 0.5, r + 0.5], grip); work.up(); };
const paint = (work, square) => {
  work.tool('pencil');
  if (work.state().mirror) work.mirror();
  work.choose(COLOR);
  press(work, square);
};
const resizeRows = (art, [w, h], [left, top]) => Array.from({ length: h }, (_, r) => {
  let row = '';
  for (let c = 0; c < w; c++) row += art[r - top]?.[c - left] ?? '.';
  return row;
});

function random() {
  let seed = 854381;
  return n => { seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0; return seed % n; };
}

test('a companion has one room step per press, with every mark translated', () => {
  const art = Array(14).fill('..............');
  for (let r = 3; r <= 10; r++) art[r] = '...AAAAAAAA...';
  const front = { art, eyes: marked([4, 4, 4, 4], [9, 4, 9, 4]), arms: { ...marked([3, 5, 3, 7]), turn: [[7, 11]] },
    legs: marked([5, 9, 5, 10]), hanging: marked([9, 9, 10, 10]), mouth: [6, 6, 7, 6], head: { cols: [3, 10], top: 1 } };
  const work = createWork({ source: { ...drawing(art), front }, name: 'Paper' });
  const before = writeDraft(work.now()), built = json(build(work.now().source).design);
  assert.deepEqual(work.room(), { more: null, less: null });
  work.more();
  const after = writeDraft(work.now()), moved = work.now().source.front;
  assert.deepEqual(work.size(), [18, 18]);
  assert.deepEqual(moved.art, resizeRows(art, [18, 18], [2, 2]));
  for (const part of ['eyes', 'arms', 'legs', 'hanging']) assert.deepEqual(moved[part].boxes, front[part].boxes.map(box => box.map(n => n + 2)));
  assert.deepEqual(moved.arms.turn, [[11, 15]]);
  assert.deepEqual(moved.mouth, [8, 8, 9, 8]);
  assert.deepEqual(moved.head, { cols: [5, 12], top: 3 });
  work.undo();
  assert.equal(writeDraft(work.now()), before);
  assert.equal(work.can().undo, false);
  work.redo();
  assert.equal(writeDraft(work.now()), after);
  work.less();
  assert.equal(writeDraft(work.now()), before);
  work.less();
  assert.deepEqual(work.size(), [10, 11], 'the hat protects the second top row');
  assert.equal(json(build(work.now().source).design), built);
});

test('companion room uses the front for a suggestion and stops at both limits', () => {
  for (const name of companions) {
    const { source } = readKept(fixture(name), { source: true });
    if (!source.front) continue;
    const work = createWork({ source });
    const before = writeDraft(work.now()), built = json(build(source).design);
    work.less();
    assert.equal(json(build(work.now().source).design), built, name);
    if (work.can().undo) work.undo();
    assert.equal(writeDraft(work.now()), before, name);
  }
  const art = Array(12).fill('....AAAA....'), source = drawing(art);
  const work = createWork({ source });
  work.look('side');
  assert.ok(work.suggestion());
  work.more();
  assert.deepEqual([work.now().source.front.art.length, work.size()], [16, [16, 16]]);
  assert.equal(work.now().source.side, source.side);
  work.undo();
  assert.ok(work.suggestion());
  assert.deepEqual(work.size(), [12, 12]);
  work.redo();
  work.side('drawn');
  const oldFront = work.now().source.front;
  work.more();
  assert.equal(work.now().source.front, oldFront);
  assert.deepEqual(work.size(), [20, 20]);

  const big = createWork({ source: drawing(Array(47).fill('.'.repeat(46))) });
  big.more();
  assert.deepEqual(big.size(), [48, 48]);
  assert.equal(big.room().more, 'most');
  const small = createWork({ source: drawing(Array(7).fill('.'.repeat(9))) });
  small.less();
  assert.deepEqual(small.size(), [8, 7]);
  assert.equal(small.room().less, 'least');
  const full = createWork({ source: drawing(Array(12).fill('A'.repeat(12))) });
  assert.equal(full.room().less, 'drawn');
  full.less();
  assert.equal(full.can().undo, false);
});

test('room steps follow a bottom-middle model and leave the animation file alone', () => {
  const next = random();
  const catalog = JSON.parse(readFileSync(new URL('../companions/index.json', import.meta.url)));
  const names = ['bit', 'medusa', 'ghost', 'jellyfish', ...Array.from({ length: 8 }, () => catalog[next(catalog.length)])];
  for (const name of new Set(names)) {
    const work = open(load(name));
    assert.deepEqual(work.room(), { more: 'begins', less: 'begins' });
    if (!work.ways().length) continue;
    work.begin('still');
    const payload = saved(work), before = work.now(), base = [JSON.parse(payload).play.pictures[0].art[0].length, JSON.parse(payload).play.pictures[0].art.length];
    const paper = work.row().pictures.map(({ art }) => art), [w, h] = work.size();
    let size = [w, h];
    const steps = [];
    for (let i = 0; i < 32; i++) {
      const grow = i < 8 || next(7) < 3, sign = grow ? 1 : -1;
      const dx = Math.min(2, Math.floor((grow ? 48 - size[0] : size[0] - base[0]) / 2));
      const dy = Math.min(2, grow ? 48 - size[1] : size[1] - base[1]);
      work[grow ? 'more' : 'less']();
      if (dx || dy) steps.push(work.now());
      size = [size[0] + 2 * sign * dx, size[1] + sign * dy];
      assert.deepEqual(work.size(), size, name);
      assert.deepEqual(work.row().pictures.map(({ art }) => art), paper.map(art => resizeRows(art, size, [(size[0] - w) / 2, size[1] - h])), name);
      assert.equal(saved(work), payload, name);
      assert.equal(work.toKeep(work.now()), work.opening, name);
    }
    for (let i = steps.length - 1; i >= 0; i--) {
      assert.equal(work.now(), steps[i], name);
      work.undo();
    }
    assert.equal(work.now(), before, name);
    for (const step of steps) { work.redo(); assert.equal(work.now(), step, name); }
  }
  const flying = open(load('jellyfish'), { as: 'fly' });
  flying.begin('still');
  const before = flying.now();
  assert.deepEqual(flying.room(), { more: 'fly', less: 'fly' });
  flying.more(); flying.less();
  assert.equal(flying.now(), before);
});

test('a saved frame keeps its blank edges and expands for pixels and a placed hat', () => {
  const { source, design } = readKept(fixture('roomy'), { source: true }), play = source.plays.find(one => one.as === 'fight');
  const work = createPlayWork(playToOpen(source, design, play.id)), before = saved(work), [w, h] = work.size(), { art } = play.pictures[0];
  assert.deepEqual(JSON.parse(before).play, play);
  work.more(); work.less();
  assert.equal(saved(work), before);
  assert.equal(work.toKeep(work.now()), work.opening);
  const r = art.findIndex(row => /[^.]/.test(row)), c = art[r].search(/[^.]/);
  paint(work, [c + (work.size()[0] - art[0].length) / 2, r + work.size()[1] - art.length]);
  const changed = saved(work);
  assert.notEqual(changed, before);
  assert.equal(JSON.parse(changed).play.pictures[0].art.length, art.length);
  assert.equal(JSON.parse(changed).play.pictures[0].art[0].length, art[0].length);
  work.more();
  assert.equal(saved(work), changed);
  assert.notEqual(work.toKeep(work.now()), work.opening);
  const { out, problem, begun } = work.result();
  const used = createPlayDraft({ source, name: design.name, id: play.id }).used(out, { problem, begun });
  assert.equal(used.problem, null);
  assert.deepEqual(used.source.plays.find(one => one.id === play.id).pictures, out.play.pictures);
  assert.deepEqual(used.source.plays.filter(one => one.id !== play.id), source.plays.filter(one => one.id !== play.id));
  work.hat(true);
  work.hold('head');
  work.nudge([0, -48]);
  work.end();
  const onTop = saved(work);
  assert.equal(JSON.parse(onTop).play.pictures[0].head.top, 0);
  assert.equal(JSON.parse(onTop).play.pictures[0].art.length, work.size()[1]);
  work.less();
  assert.equal(saved(work), onTop);
  assert.equal(work.size()[1], JSON.parse(onTop).play.pictures[0].art.length);
  assert.ok(w >= art[0].length && h >= art.length);
});

test('flying puts back the edited paper and the hat remembered beyond its edge', () => {
  const work = open(load('jellyfish'));
  work.begin('still');
  work.more();
  work.hat(true);
  work.hold('head');
  work.nudge([-48, 0]);
  work.end();
  const paper = work.now(), payload = saved(work), size = work.size();
  work.moment('fly');
  const flying = work.now();
  assert.equal(flying.as, 'fly');
  assert.deepEqual(flying.size, size);
  assert.ok(flying.pictures[0].cut);
  work.moment('idle');
  assert.deepEqual(work.size(), size);
  assert.equal(saved(work), payload);
  work.undo();
  assert.equal(work.now(), flying);
  work.undo();
  assert.equal(work.now(), paper);
  work.redo(); work.redo();
  assert.equal(saved(work), payload);

  // Drawing below the resting figure in flight can put the old hat position
  // beyond the top of the paper on return. Room moves the visible line with it.
  const { design } = build(drawing(Array(6).fill('AAAAAA'), { kind: 'floats', height: 4 }));
  const { body } = design, blank = '.'.repeat(body.art[0].length);
  const lifted = open({ ...design, body: { ...body, art: [...body.art, blank, blank] }, moves: { ...design.moves, travel: ['waft'] } }, { floats: true });
  lifted.begin('still');
  lifted.hat(true);
  lifted.hold('head');
  lifted.nudge([0, -48]);
  lifted.end();
  lifted.moment('fly');
  assert.equal(lifted.now().as, 'fly');
  paint(lifted, [2, lifted.size()[1] - 1]);
  lifted.moment('idle');
  assert.equal(lifted.now().rise, 2);
  assert.ok(lifted.now().pictures[0].cut.at.top < 0);
  const before = saved(lifted);
  lifted.more();
  assert.equal(saved(lifted), before);
});

test('a room press puts down a held piece, then drops its selection', () => {
  const work = open(load('bit'));
  work.begin('hop');
  const before = saved(work);
  work.tool('select');
  const [w, h] = work.size();
  work.down([0.5, 0.5]); work.move([[w - 0.5, h - 0.5]]); work.up();
  work.nudge([0, -1]);
  assert.ok(work.isOpen());
  work.more();
  assert.equal(work.isOpen(), false);
  assert.equal(work.selected(), null);
  const moved = saved(work);
  assert.notEqual(moved, before);
  work.undo();
  assert.deepEqual(work.size(), [w, h]);
  assert.equal(saved(work), moved);
  work.undo();
  assert.equal(saved(work), before);
  work.redo(); work.redo();
  assert.equal(saved(work), moved);

  const companion = createWork({ source: drawing(Array(12).fill('....AAAA....')) });
  companion.tool('select');
  companion.down([4.5, 0.5]); companion.move([[5.5, 1.5]]); companion.up();
  companion.nudge([0, 1]);
  assert.ok(companion.isOpen());
  companion.more();
  assert.equal(companion.isOpen(), false);
  assert.equal(companion.selected(), null);
  companion.undo();
  assert.deepEqual(companion.size(), [12, 12]);
  assert.equal(companion.now().source.front.art[0], '......AA....');
  companion.undo();
  assert.equal(companion.now().source.front.art[0], '....AAAA....');
});

test('visits with only paper changes create no draft or companion Undo on either host', async t => {
  class Observer { observe() {} unobserve() {} disconnect() {} }
  Object.assign(globalThis, { devicePixelRatio: 2, ResizeObserver: Observer, location: { origin: 'https://app.test' },
    getComputedStyle: () => ({ colorScheme: 'light', direction: 'ltr' }),
    matchMedia: () => ({ matches: false, addEventListener() {}, removeEventListener() {} }), addEventListener() {}, removeEventListener() {} });
  for (const host of ['preview', 'app']) {
    const text = fixture('roomy'), { design, source } = readKept(text, { source: true });
    const { disk, window } = await filesIn(t, host, { kept: ['roomy'] });
    const parent = createWork(assertOpened(await window.drafts.open(design.id)));
    const page = openPage(), element = document.createElement('div'), saved = [];
    page.body.append(element);
    const visit = createVisits({ t: textsWith(), check: async design => ({ design, notes: [] }), others: () => [], clipboard: { piece: null },
      element, leave: parent.now, built: ({ source, name }) => build(source, { name }),
      tell({ source }) { saved.push(source); return window.drafts.keep(design.id, source); },
      hide() {}, back: parent.visited });
    t.after(() => visit.destroy());
    for (const id of [source.plays[0].id, null]) {
      visit.open(id, id ? source.plays[0].as : 'idle', id ? 'own:change' : 'own:new');
      if (!id) click(page.find('[data-focus="begin:still"]'));
      click(page.find('[data-focus="do:more"]'));
      click(page.find('[data-focus="more:top"]'));
      click(page.find('[data-focus="more:sides"]'));
      visit.goBack();
      if (!id) visit.goBack();
      assert.equal(visit.isOpen(), false, host);
    }
    assert.equal(parent.can().undo, false, host);
    assert.deepEqual(saved, [], host);
    assert.deepEqual(await window.drafts.flush(), [], host);
    assert.equal(disk.drafts().size, 0, host);
    assert.equal(disk.made().get(design.id), text, host);
  }
});

test('template capacity at the largest sheet uses its playback frame', t => {
  for (const name of ['bit', 'jellyfish', 'medusa']) {
    const design = load(name);
    for (const { as, why } of open(design).moments()) {
      if (why) continue;
      const offered = open(design, { as });
      for (const view of offered.views()) for (const { id } of (offered.look(view), offered.ways())) {
        const work = open(design, { as });
        work.begin(id, view);
        const before = saved(work);
        while (work.room().more === null) work.more();
        const out = work.result().out;
        assert.ok(out, `${name} ${as} ${view} ${id}`);
        assert.equal(saved(work), before);
        const old = open(design, { ...out, play: { ...out.play, pictures: work.row().pictures.map(({ art, ms }) => ({ art, ms })) } });
        const had = old.pictureRoom(), now = work.pictureRoom();
        assert.ok(now >= had, `${name} ${as} ${view} ${id}`);
        if (as === 'idle' && view === 'front') t.diagnostic(`${name} ${id} · ${had} → ${now} more pictures`);
        assert.equal(writeAnimation({ for: design.id, ...out }), writeAnimation({ for: design.id, ...JSON.parse(before) }));
      }
    }
  }
  const bit = load('bit'), sleep = open(bit, { as: 'sleep', id: 'my-000000000002' });
  sleep.begin('still');
  while (sleep.room().more === null) sleep.more();
  const { out } = sleep.result(), art = sleep.picture().art;
  const sibling = { ...out.play, pictures: Array.from({ length: 24 }, (_, i) => ({ art, ms: 100, head: { cols: [18, 24], top: i } })) };
  const others = { plays: [sibling], colors: out.colors, follows: out.follows };
  const compact = open(bit, { others });
  compact.begin('still');
  while (compact.room().more === null) compact.more();
  const payload = compact.result().out, padded = open(bit, { ...payload, others, play: { ...payload.play, pictures: [{ art: compact.picture().art, ms: payload.play.pictures[0].ms }] } });
  assert.deepEqual(compact.result().design.plays.map(({ id }) => id), [sibling.id, ID]);
  assert.ok(compact.pictureRoom() > padded.pictureRoom());
  t.diagnostic(`bit beside a large sleep animation · ${padded.pictureRoom()} → ${compact.pictureRoom()} more pictures`);
});
