import { browser, good, idOf, windowOf, deep, settled } from './lib/broken-files.mjs';
import { flat } from './lib/made-plays.mjs';
import { ROWS, COLORS } from './lib/drawn-skins.mjs';
import { readDraft, writeDraft } from '../engine/made-file.js';
import { createDrawingMenu } from '../ui/drawing.js';
import { createMadeHost } from '../desktop/app/made-host.js';
import { readFileSync } from 'node:fs';
import assert from 'node:assert/strict';
import test from 'node:test';

const owner = idOf(1), draft = idOf(2), id = idOf(3);
const animation = { plan: 'animation', by: 2, for: owner, id, start: null, choices: {}, pointer: false,
  colors: COLORS, names: {}, follows: {}, limbs: {}, play: flat('sleep', [ROWS], { name: 'Nap', id }) };
const marked = { name: 'Tin', body: 'b', acts: 'a', touched: false, source: JSON.parse(good('drawing draft', owner, 'Tin')).source };
const deleted = { ...animation, start: 'a', named: 'Nap', deleted: true };

// A repeated source field lets the raw text reach any depth while its value
// as read is still exactly what the editor wrote.
for (const spec of [marked, { source: animation }, { source: deleted }]) test('the draft header and depth of ' + (spec.body ? 'a drawing' : spec.source.deleted ? 'a deleted animation' : 'an animation'), async () => {
  const text = writeDraft(spec);
  for (const levels of [12, 63, 64, 65, 3000]) {
    const padded = text.replace('"source":', '"source":' + deep(levels - 1) + ',"source":');
    const read = readDraft(padded);
    if (levels <= 64) {
      assert.equal(read.locked, undefined);
      assert.deepEqual(read.source, spec.source);
    } else assert.equal(read.problem, 'damaged');
    const b = browser();
    b.write('made.' + owner, '1 ' + good('companion', owner, 'Tin'));
    const store = b.tab().kept.drafts;
    for (const future of [padded.replace('"version":2', '"version":3'), padded.replace(/"by":[12]/, '"by":3')]) {
      assert.equal(readDraft(future).locked, true);
      await assert.rejects(store.save(draft, future, 0), { code: 'newer' });
    }
    if (levels <= 64) {
      await store.save(draft, padded, 0);
      assert.equal((await b.tab().kept.drafts.list()).files[0].text, padded);
    } else await assert.rejects(store.save(draft, padded, 0), { code: 'not-a-draft' });
  }
});

test('removing a broken companion leaves its drawing, separate animation and deleted animation alone', async t => {
  const b = browser(), gone = idOf(4);
  b.write('made.' + owner, '1 {');
  b.write('draft.' + owner, '2 ' + writeDraft(marked));
  b.write('draft.' + draft, '3 ' + writeDraft({ source: animation }));
  b.write('draft.' + gone, '-4 123 ' + writeDraft({ source: deleted }));
  const before = new Map(b.values);
  before.delete('made.' + owner);
  const win = await windowOf(t, b.tab());
  assert.equal(await win.made.problemEntry(win.made.problems()[0]).remove(), true);
  await settled();
  assert.deepEqual(b.values, before);
  const next = await windowOf(t, b.tab());
  assert.equal(next.made.isMade(owner), false);
  assert.deepEqual((await next.drafts.deleted()).rows.map(row => [row.name, row.waits]), [['Nap', 'first']], 'its companion is still there as an unfinished one');
  const menu = createDrawingMenu({ drafts: next.drafts, made: next.made, runtime: next.runtime, undo: next.menu.undo, redraw() {}, focus() {} });
  t.after(() => menu.destroy());
  const rows = () => menu.theirs().rows;
  assert.ok(rows().some(row => row.name === 'Tin' && row.does.open && row.does.discard));
  const nap = rows().find(row => row.kind === 'animation');
  assert.equal(nap?.name, 'Nap');
  assert.equal(nap.says, 'Its companion isn’t here.');
  assert.ok(nap.locked && !nap.does.open);
  await nap.does.discard(false);
  assert.deepEqual((await next.kept.drafts.list()).files.map(file => file.id), [owner]);
  assert.equal(b.values.get('draft.' + gone), before.get('draft.' + gone));
  rows().find(row => row.kind === 'animation').gone.undo.does();
  await settled();
  assert.equal(rows().find(row => row.kind === 'animation').name, 'Nap');
  assert.equal((await next.kept.drafts.list()).files.find(file => file.id === draft).text, writeDraft({ source: animation }));
  assert.equal(b.values.has('made.' + owner), false);
});

test('an animation that cannot be opened can be named and deleted on its own', async t => {
  const b = browser();
  b.write('made.' + owner, '1 ' + good('companion', owner, 'Tin'));
  const text = writeDraft({ source: animation });
  for (const [file, name] of [
    [text.replace('"choices":{}', '"choices":false'), 'Nap'],
    [writeDraft({ source: { ...deleted, play: null } }), 'Nap'],
    [text.replace('"version":2', '"version":3').replace('"Nap"', 'null'), 'Tin'],
    [text.replace('"name":null', '"name":"Dream"').replace('"source":{', '"source":{"extra":' + deep(65) + ','), 'Dream'],
  ]) {
    b.write('draft.' + draft, '3 ' + file);
    const page = await windowOf(t, b.tab());
    assert.deepEqual(page.drafts.all(), [], 'the animation is not also an unnamed drawing');
    const [line] = page.lines();
    assert.ok(line.text.includes(name), line.text);
    await page.press(line, 'Delete');
    const [asked] = page.lines();
    assert.ok(asked.text.includes('Delete ' + name + ' for good?'), asked.text);
    await page.press(asked, 'Delete for good');
    await settled();
    assert.equal(page.lines().length, 0);
    assert.ok(page.made.isMade(owner));
    page.tab.close();
  }
});

test('a late subscriber sees recovered drafts and the latest problems', async () => {
  const host = createMadeHost({ drafts: { rev: 1, files: [] }, draftProblems: [{ id: draft, problem: 'newer' }] });
  const file = { id: draft, rev: 2, text: writeDraft({ source: animation }) };
  host.hear({ type: 'draftSaved', ...file });
  host.hear({ type: 'fileProblems', draft: true, rev: 3, problems: [] });
  assert.deepEqual(await host.drafts.list(), { rev: 1, files: [file], problems: [] });
});

test('both desktop confirmations lock made before drafts and never lock the same store twice', () => {
  function body(kind) {
    const file = kind === 'draft' ? 'drafts.rs' : 'made.rs';
    const source = readFileSync(new URL('../desktop/src-tauri/src/' + file, import.meta.url), 'utf8');
    return source.split('pub async fn ' + kind + '_delete(')[1].split('\n}')[0];
  }
  assert.match(body('made'), /made\.hold\(\)[^]*drafts\.hold\(\)[^]*\.erase_problem\([^]*drafts\.has_work\([^]*\.delete_held\(/);
  assert.match(body('draft'), /made\.hold\(\)[^]*drafts\.0\.erase_problem\(/);
});
