// Drawings, skins and animations as earlier versions of the app kept them (tools/fixtures/made/): each is read, opened in its editor, changed by one
// stroke, taken back, saved and read again, and nothing of it is lost or moved. Those files are never made anew: one that has to be changed here is
// one somebody has at home and can't open any more. A new kind, or a new version of one, gets new files beside them.
//   node --test tools/old-drawings.test.mjs
// Whether an app from before refuses what today's writes, with a commit of that time each:
//   BEFORE_MOMENTS=<before there was the moment "hop"> BEFORE_SKINS=<the first with drawings> node --test tools/old-drawings.test.mjs
import './live-runtime.mjs';                                   // (first: it sets up a page without a browser)
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import test from 'node:test';
import { LIMITS } from '../engine/design-check.js';
import { withoutPlays } from '../engine/lay-plays.js';
import { animationWork, readDraft, readKept, skinWork, writeDraft, writeMade } from '../engine/made-file.js';
import { writeAnimation, writeSkin } from '../engine/own-file.js';
import { MOMENTS } from '../engine/play-moments.js';
import { createDrafts } from '../maker/drafts.js';
import { createPlayWork } from '../maker/editor/play-work.js';
import { createSkinWork } from '../maker/editor/skin-work.js';
import { createWork } from '../maker/editor/work.js';
import { build } from '../maker/plans/free.js';
import { decodePng, reopenSkin } from '../maker/skin/index.js';
import { counted, createHistory, replaceSkin, uncounted } from '../maker/source.js';
import { createKept } from '../preview/kept.js';
import { earlierApp } from './lib/earlier-app.mjs';

const directory = new URL('./fixtures/made/', import.meta.url);
const files = readdirSync(directory).filter(name => name.endsWith('.json')).sort();
const fixture = name => readFileSync(new URL(name + '.json', directory), 'utf8');
const builtin = id => JSON.parse(readFileSync(new URL(`../companions/${id}/design.json`, import.meta.url), 'utf8'));
const COLOR = '#da08bc', DRAFT_ID = 'my-000000000003';
const hooks = { kept() {}, changed() {}, release() {} };
const cells = (art, palette) => art.map(row => Array.from(row, ch => ch === '.' ? null : palette[ch]));
const drawingCells = source => [source.front, source.side].filter(view => view.art).map(view => cells(view.art, source.colors));

function stroke(work, [c, r]) {
  if (work.state().mirror) work.mirror();
  work.tool('pencil');
  work.choose(COLOR);
  work.down([c + 0.5, r + 0.5]);
  work.up();
}

function oneSquare(before, after, [c, r]) {
  const expected = structuredClone(before);
  assert.notEqual(expected[r][c], COLOR);
  expected[r][c] = COLOR;
  assert.deepEqual(after, expected, `only square ${c},${r} changed`);
}

function openDrawing({ source, name, enablePointer }, kept) {
  const work = createWork({ source, name: name ?? '', enablePointer });
  const ownSide = source.side.from === 'drawn';
  if (ownSide) work.look('side');
  const view = ownSide ? 1 : 0;
  return {
    work,
    snapshot: () => drawingCells(work.now().source),
    original: drawingCells(source),
    edit(before) {
      const at = [0, 0];
      stroke(work, at);
      const after = drawingCells(work.now().source);
      oneSquare(before[view], after[view], at);
      if (ownSide) assert.deepEqual(after[0], before[0]);
    },
    output: () => work.now().source,
    wrap(next, changed) {
      if (!kept) return next;
      if (!changed) return { ...kept, source: next };
      const { design, problem } = build(next, { name });
      assert.ok(design, problem);
      return { source: next, design: { ...design, id: kept.design.id, name }, built: kept.built === undefined ? undefined : true };
    },
  };
}

function openAnimation({ for: who, ...given }) {
  const work = createPlayWork({ ...given, design: builtin(who) });
  const snapshot = () => {
    const { pictures, colors } = work.row();
    return pictures.map(({ art }) => cells(art, colors));
  };
  return {
    work, snapshot,
    original: given.play.pictures.map(({ art }) => cells(art, given.colors)),
    edit(before) {
      const i = before.length - 1;
      work.show(i);
      const r = before[i].findIndex(row => row.some(Boolean)), c = before[i][r].findIndex(Boolean);
      stroke(work, [c, r]);
      const after = snapshot();
      oneSquare(before[i], after[i], [c, r]);
      assert.deepEqual(after.slice(0, i), before.slice(0, i), 'other frames');
    },
    output() {
      const { out, problem } = work.result();
      assert.ok(out, problem);
      return { ...out, for: who };
    },
    wrap(out, changed, draft) { return draft ? animationWork(out) : out; },
  };
}

function openSkin({ for: who, skin }, container) {
  const { design, source } = container ?? { design: builtin(who) };
  const shown = source ? counted(skin, source) : skin;
  const { skins, ...bare } = withoutPlays(design);
  const work = createSkinWork({ design: source ? { ...bare, names: source.names } : design, skin: shown }, hooks);
  const snapshot = () => work.picture().colors;
  const front = () => work.seen(work.now(), 'front');
  return {
    work, snapshot,
    checkOpening() {
      const { figure, colors } = front(), ink = skin.drawings.front?.ink ?? [];
      for (const [r, row] of ink.entries()) for (const [c, mark] of [...row].entries()) {
        if (mark === '.') continue;
        const i = figure.squares.findIndex(q => q.key === 'front' && q.col === c && q.row === r);
        assert.ok(i >= 0, `painted square ${c},${r} is visible`);
        assert.equal(colors[i], skin.inks[mark], `painted square ${c},${r}`);
      }
    },
    edit(before) {
      const { ink } = skin.drawings.front ?? {};
      const { figure } = front();
      const { c, r } = figure.squares.find(q => q.key === 'front' && (!ink?.[q.row]?.[q.col] || ink[q.row][q.col] === '.'));
      stroke(work, [c, r]);
      oneSquare(before, snapshot(), [c, r]);
    },
    output() {
      const { skin: out, problem } = work.workedOut();
      assert.ok(out, problem);
      return uncounted(out);
    },
    wrap(out, changed, draft) {
      if (draft) return skinWork({ for: who, skin: out });
      if (!container) return { for: who, skin: out };
      const next = replaceSkin(source, out);
      assert.deepEqual(next.skins, [out]);
      if (!changed) return { ...container, source: next };
      const { design: rebuilt, problem } = build(next, { name: design.name });
      assert.ok(rebuilt, problem);
      return { source: next, design: { ...rebuilt, id: design.id, name: design.name }, built: true };
    },
  };
}

function readable(text, draft) {
  const read = draft ? readDraft(text) : readKept(text, { source: true });
  assert.equal(read.problem, undefined);
  assert.ok(!read.locked, 'the current reader can open the entire file');
  return read;
}

function editor(read, container) {
  const { source } = read;
  if (read.kind === 'animation' || read.kind === 'companion-animation') return openAnimation(source ?? read);
  if (read.kind === 'skin' || read.kind === 'companion-skin') return openSkin(source ?? read, container);
  if (container) return openSkin({ for: read.design.id, skin: source.skins[0] }, read);
  return openDrawing({ ...read, name: read.name ?? read.design?.name }, read.design && read);
}

const write = { companion: writeMade, 'companion-animation': writeAnimation, 'companion-skin': writeSkin };

// Keep the bytes from the fixture in the host, so the draft code sees a file
// that was already there when the editor opened.
async function draftHost(t, text, kind) {
  const host = createKept({ setOnScreen() {} }), made = { drawing: () => null };
  await host.drafts.save(DRAFT_ID, text, 0);
  function start() {
    const drafts = createDrafts({ host, made, wait: 0 });
    t.after(() => drafts.stop());
    return kind ? drafts.forKind(kind, made) : drafts;
  }
  const stored = async () => {
    const { files } = await host.drafts.list();
    assert.deepEqual(files.map(({ id }) => id), [DRAFT_ID]);
    assert.deepEqual((await host.list()).files, [], 'no companion was made from the draft');
    return files[0].text;
  };
  return { start, stored };
}

for (const filename of files.filter(name => name !== 'player-skin-with-paint.json')) test(filename, async t => {
  const text = readFileSync(new URL(filename, directory), 'utf8'), disk = JSON.parse(text);
  const isDraft = disk.format === 'companion-draft', read = readable(text, isDraft);
  const base = filename.replace(/(?:-draft)?\.json$/, '');
  const container = base.startsWith('made-companion-skin') ? readable(fixture(base), false) : undefined;
  const host = isDraft && await draftHost(t, text, read.kind), drafts = host && host.start();
  const opened = drafts ? await drafts.open(DRAFT_ID) : read;
  if (drafts) assert.equal(opened.from, 'draft');
  const page = editor({ ...read, ...opened }, container);
  const save = async changed => {
    const out = page.wrap(page.output(), changed, isDraft);
    if (!drafts) return write[disk.format](out);
    assert.equal((await drafts.keep(DRAFT_ID, out, read.name, { enablePointer: read.enablePointer })).became, 'kept');
    return host.stored();
  };
  const before = page.snapshot();
  page.checkOpening?.();
  if (page.original) assert.deepEqual(before, page.original);
  // Compare to the historical file as written, independently of today's reader.
  if (read.source?.plan === 'free') assert.deepEqual(drawingCells(read.source), drawingCells(disk.source));
  if (read.play || read.source?.play) {
    const original = disk.source ?? disk;
    assert.deepEqual(before, original.play.pictures.map(({ art }) => cells(art, original.colors)));
  }
  const unchanged = await save(false);
  assert.equal(page.work.can().undo, false, 'opening is not a stroke');
  page.work.undo();
  assert.deepEqual(page.snapshot(), before);
  page.edit(before);
  assert.equal(page.work.can().undo, true);
  const edited = await save(true);
  assert.equal(JSON.parse(edited).format, disk.format);
  assert.deepEqual(editor(readable(edited, isDraft), container).snapshot(), page.snapshot(), 'the saved stroke opens in place');
  page.work.undo();
  assert.deepEqual(page.snapshot(), before, 'Undo reaches the opened drawing');
  assert.equal(page.work.can().undo, false, 'one stroke is one step');
  const saved = await save(false);
  const reopened = readable(saved, isDraft);
  if (host) assert.equal((await host.start().open(DRAFT_ID)).from, 'draft', 'a new editor still opens a draft');
  assert.deepEqual(editor(reopened, container).snapshot(), before);
  assert.deepEqual(JSON.parse(unchanged), disk, 'saving before painting preserves the historical file');
  assert.deepEqual(JSON.parse(saved), disk, 'saving after Undo preserves the historical file');
});

test('historical fixtures have their draft pairs, all animation moments and both frame boundaries', () => {
  for (const name of files.filter(name => !name.endsWith('-draft.json') && name !== 'player-skin-with-paint.json')) {
    assert.ok(files.includes(name.replace('.json', '-draft.json')), name);
  }
  const animation = name => JSON.parse(fixture('animation-' + name)).play;
  assert.deepEqual(new Set(MOMENTS.map(as => animation(as).as)), new Set(MOMENTS));
  assert.equal(animation('oldest-one-picture').pictures.length, 1);
  assert.equal(animation('maximum-pictures').pictures.length, LIMITS.pictures);
  const cramped = animation('before-room').pictures[0].art, roomy = animation('with-room').pictures[0].art;
  assert.ok(roomy.length > cramped.length && roomy[0].length > cramped[0].length);
});

// A source with its picture as pixels: how small a PNG gets differs from one computer to another.
const inPixels = async source => ({ ...source, skin: await decodePng(Buffer.from(source.skin, 'base64')) });
const fileInPixels = async file => ({ ...file, source: await inPixels(file.source) });

test('the painted player import keeps the source paint through reopen and Undo', async () => {
  const text = fixture('player-skin-with-paint'), disk = JSON.parse(text), read = readable(text, false);
  const { source, design } = read, { id, name } = design;
  const originalPng = await decodePng(Buffer.from(disk.source.skin, 'base64'));
  const steps = createHistory(source);
  const save = async () => {
    const opened = await reopenSkin(steps.now());
    assert.ok(opened.design, opened.refused?.code);
    return writeMade({ source: opened.source, design: { ...opened.design, id, name } });
  };
  assert.deepEqual(source, disk.source);
  assert.deepEqual(await fileInPixels(JSON.parse(await save())), await fileInPixels(disk));
  const edited = structuredClone(steps.now()), head = edited.painted.front.head;
  head[0] = head[0].slice(0, 1) + 'b' + head[0].slice(2);
  steps.push(edited);
  const result = readable(await save(), false);
  assert.deepEqual(await inPixels(result.source), await inPixels(edited));
  assert.notDeepEqual(result.design.body.ink, design.body.ink);
  assert.deepEqual(await decodePng(Buffer.from(result.source.skin, 'base64')), originalPng);
  steps.undo();
  assert.deepEqual(await fileInPixels(JSON.parse(await save())), await fileInPixels(disk));
});

test('the reader from before new moments refuses a current animation and locks its draft', async t => {
  const old = process.env.BEFORE_MOMENTS ? await earlierApp(process.env.BEFORE_MOMENTS, ['engine/made-file.js', 'maker/companions.js', 'maker/drafts.js']) : null;
  if (!old) return t.skip('no version from before is given, or it isn’t here');
  t.after(old.close);
  const files = await old.load('engine/made-file.js'), { refuse } = await old.load('maker/companions.js');
  const { createDrafts: oldDrafts } = await old.load('maker/drafts.js');
  const current = readable(fixture('animation-hop'), false), page = openAnimation(current);
  page.edit(page.snapshot());
  const output = page.output(), text = writeAnimation(output), draft = writeDraft({ source: animationWork(output) });
  readable(text, false);
  readable(draft, true);
  // An animation and draft of a moment the old reader knows are controls.
  assert.equal(files.readKept(fixture('animation-oldest-draft-format')).locked, false);
  assert.equal(files.readDraft(fixture('animation-oldest-draft-format-draft')).locked, undefined);
  const failure = files.readKept(text);
  assert.deepEqual(failure, { problem: 'refused' });
  const refusal = refuse(failure.problem, 'failed', 'made.take.no.').refused;
  assert.equal(refusal.code, 'refused');
  assert.match(refusal.text, /\S+\s+\S+/);
  assert.deepEqual(files.readDraft(draft).source, null);
  assert.equal(files.readDraft(draft).locked, true);
  const host = createKept({ setOnScreen() {} });
  await host.drafts.save(DRAFT_ID, draft, 0);
  const made = { drawing: () => null }, drafts = oldDrafts({ host, made, wait: 0 });
  t.after(() => drafts.stop());
  const answer = await drafts.forKind('animation', made).open(DRAFT_ID);
  assert.equal(answer.refused.code, 'locked');
  assert.match(answer.refused.text, /\S+\s+\S+/);
  assert.equal((await host.drafts.list()).files[0].text, draft);
});

test('the first drawing and player readers leave later companion files intact', async t => {
  const old = process.env.BEFORE_SKINS ? await earlierApp(process.env.BEFORE_SKINS, ['engine/made-file.js']) : null;
  if (!old) return t.skip('no version from before is given, or it isn’t here');
  t.after(old.close);
  const { readMade } = await old.load('engine/made-file.js');
  const read = text => readMade(text, { source: true });
  assert.ok(read(fixture('grid-oldest')).source, 'an early drawing is supported');
  for (const name of ['made-companion-skin', 'player-skin-with-paint']) {
    const text = writeMade(readable(fixture(name), false));
    const result = read(text);
    assert.ok(result.locked || ['refused', 'newer'].includes(result.problem), name);
  }
});
