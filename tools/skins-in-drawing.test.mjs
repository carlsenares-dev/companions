// A person's own skins for a companion they made themselves (maker/skins-in-drawing.js): deleted and brought back, and what is there
// when it stops after any step of that. On the rules of both hosts.
//   node --test tools/skins-in-drawing.test.mjs
import { settle } from './lib/skin-windows.mjs';              // (first: it brings what the engine needs of a page while it loads)
import test, { mock } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { isTaken, isTooLong, MAX_FILE, readDraft, readKept, writeDraft, writeTaken } from '../engine/made-file.js';
import { isPaint } from '../engine/own-file.js';
import { openColoring } from '../maker/coloring.js';
import { build } from '../maker/plans/free.js';
import { addSkin, changeColor, cleanSource, keepPlay, mergeColors, MOST, move, paint, removeSkin, replaceSkin } from '../maker/source.js';
import { STRINGS, t as say } from '../ui/strings.js';
import { A, C, COLORS, designOf, ID, leftIn, listed, NAME, put, rowsOf, shade, skinsIn, small, sourceIn, tinted, twoColoredEyes, withTinted } from './lib/drawn-skins.mjs';
import { flat } from './lib/made-plays.mjs';
import { filler, skinId } from './lib/made-skins.mjs';
import { quietly, refusal, stopAt, world } from './lib/skin-hosts.mjs';
import { seenIn } from './lib/skins-outside.mjs';

mock.timers.enable({ apis: ['setTimeout'] });                  // (nothing is tried again by itself)
const [ONE, TWO, THREE] = [1, 2, 3].map(skinId), PLAIN = small(), THREE_SKINS = withTinted(PLAIN, [ONE, 11], [TWO, 22], [THREE, 33]);
const ALL = ['1 11', '2 22', '3 33'], LEFT = ['1 11', '3 33'];

// In both hosts.
function each(name, run, { source = THREE_SKINS, isNew = false } = {}) {
  for (const kind of ['preview', 'app']) test(`${name} (${kind})`, async t => {
    const w = world(kind);
    t.after(() => { for (const window of [...w.windows]) window.close(); });
    await quietly(async () => {
      const window = await w.open();
      await put(window, source, { isNew });
      await run(w, window);
    });
  });
}
const names = window => window.skins.list(ID).skins.map(({ id }) => Number(id.slice(3)));

each('a skin is deleted and brought back, by its Undo, by its row, and by its row after a restart', async (w, window) => {
  assert.deepEqual(names(window), [1, 2, 3]);
  const drawn = JSON.stringify({ ...sourceIn(w), skins: null }), gone = await window.skins.remove(ID, TWO);
  assert.deepEqual([gone.id, gone.rev > 0, skinsIn(w), names(window)], [TWO, true, LEFT, [1, 3]]);
  assert.deepEqual([await listed(window), leftIn(w)], [['2 22'], []]);
  assert.deepEqual(await window.skins.restore(ID, TWO, gone.rev), { id: TWO });
  assert.deepEqual([skinsIn(w), names(window), await listed(window)], [ALL, [1, 2, 3], []], 'in the place it had');
  await window.skins.remove(ID, TWO);
  const [row] = await rowsOf(window);
  assert.deepEqual([row.kind, row.for, row.id, row.name, row.design, row.draft], ['companion-skin', ID, TWO, 'Skin 22', null, null]);
  assert.deepEqual(await window.drafts.restoreDeleted(row), { id: TWO });
  assert.deepEqual(skinsIn(w), ALL);
  await window.skins.remove(ID, TWO);
  const next = await w.restart();
  assert.deepEqual([skinsIn(w), await listed(next)], [LEFT, ['2 22']]);
  assert.deepEqual(await next.drafts.restoreDeleted((await rowsOf(next))[0]), { id: TWO });
  assert.deepEqual([skinsIn(w), await listed(next), JSON.stringify({ ...sourceIn(w), skins: null })], [ALL, [], drawn]);
});

each('“Use it” of a skin whose companion can’t be saved: the unfinished one stays and it says so, and the next press works', async (w, window) => {
  const { id } = await window.skins.open(ID), before = [...w.made()], press = () => window.skins.use(ID, id, { skin: tinted(PLAIN, 44, id), name: 'Skin 44' });
  w.refuse.add('made.save');
  for (let n = 0; n < 2; n++) {
    const { became, refused } = await press();
    assert.deepEqual([became, refused], ['refused', { code: 'write-failed', text: STRINGS['made.draft.use.write-failed'] }]);
    assert.deepEqual([[...w.made()], [...w.drafts().values()].map(text => shade(readDraft(text).source.skin))], [before, [44]]);
  }
  w.refuse.clear();
  assert.equal((await press()).became, 'kept');
  assert.deepEqual([names(window).length, w.drafts().size], [4, 0]);
});

// The build step gives the halves of an eye in two colors letters that no drawing can have, and a skin says something about those, too.
each('a drawing with eyes in two colors can always be read again, whatever is painted on it once it has a skin', async (w, first) => {
  // The white of its eyes gets another color, and something new the white. That stays a drawing that is open.
  const { source } = await first.drafts.open(ID);
  first.drafts.keep(ID, paint(changeColor(source, C, '#ffe000'), 'front', [[2, 0], [3, 0], [4, 0]], COLORS[C]), NAME);
  await first.drafts.flush();
  const second = await w.restart(), { id, editor } = await second.skins.open(ID), it = openColoring(editor.design, { id, name: 'Red' });
  it.choose(A, '#ff0000');
  assert.equal((await second.skins.use(ID, id, { skin: it.result(), name: 'Red' })).became, 'kept');
  const third = await w.restart(), open = await third.drafts.open(ID), now = paint(open.source, 'front', [[0, 0]], '#123456');
  assert.deepEqual(cleanSource(open.source), open.source);
  const answer = third.drafts.keep(ID, now, NAME);
  await third.drafts.flush();
  assert.equal((await answer).became, 'kept');
  const { problem = null, locked = false, source: kept } = readDraft(w.drafts().get(ID)), looks = ({ colors, front }) => front.art.map(row => [...row].map(ch => colors[ch] ?? ch).join(' '));
  assert.deepEqual([problem, locked, looks(kept)], [null, false, looks(now)]);
  assert.equal((await third.drafts.use(ID, { source: now, design: designOf(now), name: NAME })).became, 'kept');
  const last = await (await w.restart()).drafts.open(ID);
  assert.deepEqual([last.refused, looks(last.source)], [undefined, looks(now)]);
}, { source: twoColoredEyes() });

each('what a skin says about one half of the eyes is there after its save, also when the eyes got another color and another place just before', async (w, first) => {
  const kinds = async (name, does) => {
    const { id, editor } = await first.skins.open(ID), it = openColoring(editor.design, { id, name });
    does(it, editor.design.body.palette);
    const skin = it.result();
    assert.equal((await first.skins.use(ID, id, { skin, name })).became, 'kept');
    return [skin.colors, sourceIn(w).skins.find(one => one.id === id).colors];
  };
  await kinds('One', it => it.choose(A, '#00aa00'));
  const { source } = await first.drafts.open(ID), now = move(changeColor(source, C, '#ffe000'), 'front', [1, 2, 6, 3], 0, 1);
  assert.equal((await first.drafts.use(ID, { source: now, design: designOf(now), name: NAME })).became, 'kept');
  const [chosen, kept] = await kinds('Two', (it, palette) => it.choose(Object.keys(palette).filter(ch => !isPaint(ch) && palette[ch] === '#ffe000'), '#ff0000'));
  assert.ok(Object.values(chosen).includes('#ff0000'));
  assert.deepEqual(kept, chosen);
}, { source: twoColoredEyes() });

// ---------- every stop ----------
// refused: the host says no. lost: it's done, and no answer comes any more. never: neither. After the last two the window is closed.
const STOPS = [
  { at: 0, refused: [ALL, []], lost: [ALL, []], never: [ALL, []] },
  { at: 1, refused: [ALL, []], lost: [ALL, []], never: [ALL, []] },
  { at: 2, refused: [ALL, []], lost: [LEFT, ['2 22']], never: [ALL, []] },
];
for (const { at, ...what } of STOPS) for (const [how, [skins, rows]] of Object.entries(what)) {
  each(`deleting stops at write ${at + 1} (${how}): nothing is lost, and nothing is there twice`, async (w, window) => {
    const asked = stopAt(window, at, how), answer = window.skins.remove(ID, TWO);
    if (how === 'refused') {
      assert.deepEqual((await answer).refused, { code: 'not-deleted', text: STRINGS['made.no.not-deleted'] });
      window.hook = null;
      assert.deepEqual([skinsIn(w), names(window), await listed(window), leftIn(w).length], [skins, [1, 2, 3], rows, at === 1 ? 1 : 0]);
    }
    await settle(40);
    assert.deepEqual(asked.slice(0, at + 1), ['made.save', 'made.remove', 'made.save'].slice(0, at + 1));
    const next = await w.restart();
    await settle(20);
    assert.deepEqual([skinsIn(w), names(next), await listed(next), leftIn(w)], [skins, skins.map(one => Number(one[0])), rows, []]);
    // Whatever was there: it can be deleted, and it comes back once.
    if (skins === ALL) assert.equal((await next.skins.remove(ID, TWO)).id, TWO);
    assert.deepEqual([skinsIn(w), await listed(next)], [LEFT, ['2 22']]);
    assert.deepEqual(await next.drafts.restoreDeleted((await rowsOf(next))[0]), { id: TWO });
    assert.deepEqual([skinsIn(w), await listed(next)], [ALL, []]);
  });
}
for (const [how, skins, rows] of [['refused', LEFT, ['2 22']], ['lost', ALL, []], ['never', LEFT, ['2 22']]]) {
  each(`bringing back stops at its one write (${how})`, async (w, window) => {
    const { rev } = await window.skins.remove(ID, TWO);
    const asked = stopAt(window, 0, how), answer = window.skins.restore(ID, TWO, rev);
    if (how === 'refused') assert.equal((await answer).refused.text, STRINGS['made.no.write-failed']);
    await settle(20);
    assert.deepEqual(asked, ['made.save'], 'nothing else is written');
    const next = await w.restart();
    assert.deepEqual([skinsIn(w), await listed(next)], [skins, rows]);
  });
}

// ---------- the second step is refused ----------
each('the file is deleted already when the second step is refused, by another window: it goes on', async (w, window) => {
  window.hook = async (go, name) => { if (name !== 'made.remove') return go(); await go(); throw refusal('changed'); };
  assert.equal((await window.skins.remove(ID, TWO)).id, TWO);
  assert.deepEqual([skinsIn(w), await listed(window)], [LEFT, ['2 22']]);
});
each('it is gone from the folder and isn’t among the deleted ones: nothing is deleted', async (w, window) => {
  window.hook = async (go, name) => {
    if (name === 'made.deleted') return { all: [], more: false };
    if (name !== 'made.remove') return go();
    await go();
    throw refusal('not-found');
  };
  assert.equal((await window.skins.remove(ID, TWO)).refused.code, 'not-deleted');
  assert.deepEqual(skinsIn(w), ALL);
});

each('another window colors it anew while it is being deleted: it’s deleted as it is then, and both are in the list', async (w, window) => {
  const other = await w.open();
  let n = 0;
  window.hook = async (go, name) => {
    if (name === 'made.save' && ++n === 2) await other.drafts.changeSkins(ID, source => replaceSkin(source, tinted(PLAIN, 44, TWO)));
    return go();
  };
  const { rev } = await window.skins.remove(ID, TWO);
  assert.deepEqual([skinsIn(w), (await listed(window)).sort(), leftIn(w)], [LEFT, ['2 22', '2 44'], []]);
  assert.deepEqual(await window.skins.restore(ID, TWO, rev), { id: TWO });
  assert.deepEqual(skinsIn(w), ['1 11', '2 44', '3 33']);
});
const LARGE = addSkin(addSkin(PLAIN, filler(100000, skinId(71))), filler(100000, skinId(72))), textOf = source => writeDraft({ name: NAME, source });
each('a skin that has no room in the companion’s file isn’t written', async (w, window) => {
  const next = addSkin(LARGE, filler(MAX_FILE - textOf(LARGE).length - 60, skinId(70)));
  assert.ok(next !== LARGE && !isTooLong(textOf(next)), 'the draft has room for it');
  const { refused } = await window.drafts.changeSkins(ID, () => next);
  assert.deepEqual(refused, { code: 'too-big', text: STRINGS['made.draft.no.too-big'] });
  assert.equal(skinsIn(w).length, 2);
}, { source: LARGE });

// ---------- the start ----------
each('a start deletes only files of the very form that a deletion leaves behind', async (w, window) => {
  const kept = readKept(w.made().get(ID) ?? '', { source: true }).source?.skins[0] ?? tinted(PLAIN, 11, ONE), form = writeTaken({ for: ID, skin: kept, after: [], colors: COLORS }), { after, ...other } = JSON.parse(form);
  const files = { [skinId(901)]: form, [skinId(902)]: JSON.stringify(other), [skinId(903)]: JSON.stringify({ ...JSON.parse(form), for: 'bit' }), [skinId(904)]: JSON.stringify({ ...JSON.parse(form), format: 'companion-animation' }) };
  for (const [id, text] of Object.entries(files)) await window.host.save(id, text, 0);
  await settle();
  // (An app writes every problem down at its start, and the menu names them. This one is none.)
  const problems = async () => { const { bindMade } = await import('../runtime/made.js'); return bindMade(window.runtime, window.host).problems().map(({ id }) => id).filter(id => files[id]); };
  assert.deepEqual(await problems(), [902, 903, 904].map(skinId));
  const next = await w.restart();
  await settle(20);
  assert.deepEqual([...w.made().keys()].filter(id => files[id]).sort(), [902, 903, 904].map(skinId));
  assert.deepEqual([skinsIn(w), names(next)], [ALL, [1, 2, 3]]);
});

// Such a file from a later version, or with a skin nobody here can read, is somebody's skin all the same: it can't be listed yet.
each('a start leaves the file of a deleted skin that can’t be read whole, and a menu hears of it as of any other', async (w, window) => {
  const form = JSON.parse(writeTaken({ for: ID, skin: tinted(PLAIN, 11, ONE), after: [], colors: COLORS }));
  const before = Array.from({ length: MOST.skins - 1 }, (_, i) => skinId(i + 2));
  const wrong = [{ version: 2 }, { skin: { ...form.skin, colors: 'all of them' } }, { colors: null }, { later: true },
    { after: [ONE] }, { after: [TWO, TWO] }, { after: [...before, skinId(500)] }, { colors: { AA: '#123456' } }, { colors: { A: 'red' } }];
  const texts = wrong.map((more, i) => [skinId(911 + i), JSON.stringify({ ...form, ...more })]);
  await window.host.save(skinId(910), writeTaken({ ...form, after: before }), 0);
  for (const [id, text] of texts) await window.host.save(id, text, 0);
  await settle();
  const next = await w.restart(), { bindMade } = await import('../runtime/made.js');
  await settle(20);
  assert.equal(w.made().has(skinId(910)), false, 'an older record with colors and all its predecessors is recognized');
  assert.deepEqual(texts.map(([id]) => w.made().get(id)), texts.map(([, text]) => text));
  const ids = texts.map(([id]) => id);
  assert.deepEqual(bindMade(next.runtime, next.host).problems().map(({ id }) => id).filter(id => ids.includes(id)).sort(), ids);
  assert.deepEqual([skinsIn(w), names(next)], [ALL, [1, 2, 3]]);
});

// ---------- no room to keep it ----------
for (const code of ['too-many', 'too-much', 'too-big']) each(`no room to keep a deleted one (${code}): nothing has changed, and deleting it for good is a call of its own`, async (w, window) => {
  window.hook = (go, name, [, text]) => { if (name === 'made.save' && isTaken(text)) throw refusal(code); return go(); };
  assert.deepEqual((await window.skins.remove(ID, TWO)).refused, { code: 'no-undo', text: say('made.skin.no.no-undo', { name: 'Skin 22' }) });
  assert.deepEqual([skinsIn(w), leftIn(w)], [ALL, []]);
  assert.deepEqual(await window.skins.removeForGood(ID, TWO), { id: TWO });
  assert.deepEqual([skinsIn(w), names(window), await listed(window)], [LEFT, [1, 3], []]);
  assert.equal((await window.skins.restore(ID, TWO)).refused.code, 'gone');
});

each('for good goes only what somebody was asked about: changed since, or at the very moment when it’s written, it stays', async (w, window) => {
  const other = await w.open(), was = window.skins.asItIs(ID, TWO), CHANGED = { code: 'changed', text: STRINGS['made.no.changed'] };
  const renames = async name => { assert.equal((await other.skins.rename(ID, TWO, name)).refused, undefined); await settle(); };
  await renames('Other');
  assert.deepEqual([(await window.skins.removeForGood(ID, TWO, was)).refused, skinsIn(w)], [CHANGED, ALL]);
  // The other window is faster than the first write here.
  const { hook } = window, now = window.skins.asItIs(ID, TWO);
  let isFirst = true;
  window.hook = async (go, what, args) => { if (what === 'made.save' && isFirst) { isFirst = false; await renames('Third'); } return hook(go, what, args); };
  assert.deepEqual([(await window.skins.removeForGood(ID, TWO, now)).refused, isFirst, skinsIn(w)], [CHANGED, false, ALL]);
  window.hook = hook;
  const last = window.skins.asItIs(ID, TWO);
  assert.equal(last.thing.name, 'Third');
  assert.deepEqual([await window.skins.removeForGood(ID, TWO, last), skinsIn(w)], [{ id: TWO }, LEFT]);
});

each('for good, and the drawing can’t be written: the skin is still there, and so is what isn’t finished of it, also after a start', async (w, window) => {
  assert.equal((await window.skins.open(ID, { skin: TWO })).refused, undefined);
  const kept = window.skins.keep(ID, TWO, tinted(PLAIN, 44, TWO), 'Skin 44');
  await window.drafts.flush();
  assert.equal((await kept).became, 'kept');
  const before = [...w.drafts().values()];
  assert.equal(before.length, 1);
  window.hook = (go, what) => { if (what === 'made.save') throw refusal('write-failed'); return go(); };
  assert.equal((await window.skins.removeForGood(ID, TWO)).refused.code, 'not-deleted');
  assert.deepEqual([skinsIn(w), [...w.drafts().values()]], [ALL, before]);
  const next = await w.restart(), { from, editor } = await next.skins.open(ID, { skin: TWO });
  assert.deepEqual([skinsIn(w), from, shade(editor.skin)], [ALL, 'draft', 44]);
});

// ---------- a drawing that was never used ----------
each('a discarded drawing comes back while another one has its id: each has its own skins', async (w, window) => {
  for (const own of [[], [skinId(4), 44]]) {
    await put(window, THREE_SKINS, { isNew: true });
    assert.equal((await window.drafts.discard(ID)).id, ID);
    const other = paint(own.length ? withTinted(PLAIN, own) : PLAIN, 'front', [[0, 0]], '#ff5fa2');
    window.drafts.keep(ID, other, 'Other');
    await window.drafts.flush();
    const { id, became } = await window.drafts.undoDiscard(ID);
    assert.equal(became, 'as-new');
    assert.deepEqual([skinsIn(w, id), skinsIn(w)], [ALL, own.length ? ['4 44'] : []]);
    for (const one of [id, ID]) await window.drafts.discard(one);
  }
}, { isNew: true });

// ---------- another character meanwhile ----------
each('a skin is used after its companion has become another character: it’s kept and chosen, and nobody says that it’s on', async (w, window) => {
  const drawn = async source => { await window.drafts.open(ID); assert.equal((await window.drafts.use(ID, { source, design: designOf(source), name: NAME })).became, 'kept'); };
  const LAMP = cleanSource(JSON.parse(readFileSync(new URL('./maker/lamp.json', import.meta.url), 'utf8')));
  const { id, editor } = await window.skins.open(ID);
  await drawn(LAMP);
  const answer = await window.skins.use(ID, id, { skin: tinted(PLAIN, 55, id), name: editor.name });
  assert.deepEqual([answer.id, answer.became, answer.worn], [id, 'kept', false]);
  const { worn, look } = window.skins.list(ID).skins.find(skin => skin.id === id);
  assert.deepEqual([worn, look.what, window.runtime.getCompanion(ID).skin], [false, 'another', id]);
  await drawn(PLAIN);
  assert.equal(window.skins.list(ID).skins.find(skin => skin.id === id).worn, true, 'and it’s on as soon as it fits again');
}, { source: PLAIN });

// ---------- the list ----------
each('the list: the skin as it was then and as it was last, but the same one only once', async (w, window) => {
  const recolor = async n => { await window.skins.open(ID, { skin: TWO }); const answer = await window.skins.use(ID, TWO, { skin: tinted(PLAIN, n, TWO), name: 'Skin 22' }); assert.equal(answer.became, 'kept', JSON.stringify(answer)); };
  await window.skins.remove(ID, TWO);
  await window.drafts.restoreDeleted((await rowsOf(window))[0]);
  await window.skins.remove(ID, TWO);
  assert.deepEqual(await listed(window), ['2 22'], 'twice the same');
  await window.drafts.restoreDeleted((await rowsOf(window))[0]);
  await recolor(44);
  if (w.app) w.app.now += 5;
  await window.skins.remove(ID, TWO);
  assert.deepEqual(await listed(window), ['2 44', '2 22']);
  const old = (await rowsOf(window))[1];
  assert.deepEqual(await window.drafts.restoreDeleted(old), { id: TWO });
  assert.deepEqual([skinsIn(w), await listed(window)], [ALL, []]);
  await window.skins.remove(ID, TWO);
  assert.deepEqual((await listed(window)).sort(), ['2 22', '2 44'], 'the newer one is listed again as soon as its place is free');
});
each('a skin whose companion is deleted too is listed all the same, and waits until that one is back', async (w, window) => {
  const waits = async () => (await rowsOf(window)).map(row => row.waits ?? null);
  await window.skins.remove(ID, TWO);
  const { rev } = await window.drafts.remove(ID);
  assert.deepEqual([await listed(window), await waits()], [['2 22'], ['first']]);
  await window.drafts.restore(ID, rev);
  await settle();
  assert.deepEqual([skinsIn(w), await listed(window), await waits()], [LEFT, ['2 22'], [null]]);
});

// ---------- a copy has skins with the same ids ----------
const COPY = 'my-000000008888';
for (const order of [[ID, COPY], [COPY, ID]]) each(`the same skin of a copy, deleted ${order[0] === ID ? 'after' : 'before'} it: each comes back into its own`, async (w, window) => {
  await put(window, removeSkin(THREE_SKINS, THREE), { id: COPY, name: 'Copy' });
  for (const id of order) assert.equal((await window.skins.remove(id, TWO)).id, TWO);
  assert.deepEqual([skinsIn(w), skinsIn(w, COPY)], [LEFT, ['1 11']]);
  const next = await w.restart();
  assert.deepEqual([await listed(next), await listed(next, COPY)], [['2 22'], ['2 22']]);
  await next.drafts.restoreDeleted((await rowsOf(next)).find(one => one.for === COPY));
  assert.deepEqual([skinsIn(w), skinsIn(w, COPY), await listed(next), await listed(next, COPY)], [LEFT, ['1 11', '2 22'], ['2 22'], []]);
  await next.drafts.restoreDeleted((await rowsOf(next))[0]);
  assert.deepEqual([skinsIn(w), skinsIn(w, COPY)], [ALL, ['1 11', '2 22']]);
});

// ---------- it can't come back ----------
each('no room among its skins: it says so, and the row stays', async (w, window) => {
  const { rev } = await window.skins.remove(ID, TWO);
  await window.drafts.changeSkins(ID, source => Array.from({ length: 10 }, (_, i) => i).reduce((now, i) => addSkin(now, tinted(PLAIN, 50 + i, skinId(50 + i))), source));
  const { refused } = await window.skins.restore(ID, TWO, rev);
  assert.deepEqual(refused, { code: 'too-many', text: say('made.skin.no.too-many', { name: NAME, n: 12 }) });
  assert.deepEqual([skinsIn(w).length, await listed(window)], [12, ['2 22']]);
});
each('no more: with 12 it says so before anybody colors one, in the words “Use it” has for it', async (w, window) => {
  const { skins } = window, full = { code: 'too-many', text: say('made.skin.no.too-many', { name: NAME, n: 12 }) };
  const { id, refused } = await skins.open(ID);
  assert.deepEqual([refused, skins.noMore(ID)], [undefined, null]);
  await window.drafts.changeSkins(ID, source => Array.from({ length: 9 }, (_, i) => i).reduce((now, i) => addSkin(now, tinted(PLAIN, 50 + i, skinId(50 + i))), source));
  assert.deepEqual([skins.noMore(ID), skins.noMore('bit')], [full, null], 'the others have room of their own');
  const answer = await skins.use(ID, id, { skin: tinted(PLAIN, 99, id), name: 'Late' });
  assert.deepEqual({ code: answer.refused.code, text: answer.refused.text }, full);
  await skins.remove(ID, TWO);
  assert.equal(skins.noMore(ID), null);
});
each('something else has its id by then: it’s gone, and that stays', async (w, window) => {
  const { rev } = await window.skins.remove(ID, TWO), other = tinted(PLAIN, 99, TWO, { name: 'Other' });
  await window.drafts.changeSkins(ID, source => addSkin(source, other));
  assert.equal((await window.skins.restore(ID, TWO, rev)).refused.code, 'gone');
  assert.deepEqual(skinsIn(w), ['1 11', '3 33', '2 99']);
});

// ---------- a letter that went to something else meanwhile ----------
// Its belly got the color of the body, and what came then has the belly's letter: a new color, or an animation.
const TOP = [[0, 0], [1, 0], [2, 0]], PINK = '#ff5fa2', GOLD = '#ffe08a';
const belly = tinted(PLAIN, 22, TWO, { name: 'Belly', does: it => it.choose(C, GOLD) });
const without = mergeColors(PLAIN, C, Object.keys(COLORS)[0]), PLAY = flat('sleep', [without.front.art.map((row, r) => (r ? row : C.repeat(3) + row.slice(3)))]);
const TAKEN = { 'a new color': paint(without, 'front', TOP, PINK), 'an animation': keepPlay(without, { play: PLAY, colors: { ...without.colors, [C]: PINK }, follows: {} }).source };
for (const [what, drawn] of Object.entries(TAKEN)) each(`${what} has a letter of the skin when it comes back: what was chosen for the old one waits in the skin until that is back, and colors nothing else`, async (w, window) => {
  assert.equal(drawn.colors[C], PINK);
  const draws = async source => assert.equal((await window.drafts.use(ID, { source, design: designOf(source), name: NAME })).became, 'kept');
  const { rev } = await window.skins.remove(ID, TWO);
  await window.drafts.open(ID);
  await draws(drawn);
  assert.deepEqual(await window.skins.restore(ID, TWO, rev), { id: TWO });
  const { skins: [skin], ...rest } = sourceIn(w);
  assert.deepEqual(rest, drawn, 'the drawing is as it was');
  assert.deepEqual(skin, belly, 'and so is the skin');
  const { design, skins: [note] } = build(sourceIn(w), { name: NAME }), all = seenIn(design, TWO);
  assert.ok(!JSON.stringify(all).includes(GOLD) && JSON.stringify(all).includes(PINK), 'what is new has its own color');
  assert.deepEqual(note.colors, [C], 'and it is said that a color waits');
  await draws(PLAIN);
  assert.deepEqual([sourceIn(w).skins, seenIn(designOf(sourceIn(w)), TWO).front[3].split(' ')[3]], [[belly], GOLD], 'the belly is back, and has its color');
}, { source: addSkin(PLAIN, belly) });
// ---------- colored on after it was deleted ----------
for (const [what, does] of Object.entries({
  'nothing kept yet': async () => {},
  'something that isn’t saved yet': async window => { window.skins.keep(ID, TWO, tinted(PLAIN, 12, TWO), 'Mine'); },
  'something unfinished': async window => { const kept = window.skins.keep(ID, TWO, tinted(PLAIN, 12, TWO), 'Mine'); await window.skins.flush(); await kept; },
})) for (const call of ['remove', 'removeForGood']) each(`a skin is open in the editor with ${what}, and is deleted there (${call}): what is colored after that is a new one`, async (w, window) => {
  await window.skins.open(ID, { skin: TWO });
  await does(window);
  assert.equal((await window.skins[call](ID, TWO)).id, TWO);
  const { id, became } = await window.skins.use(ID, TWO, { skin: tinted(PLAIN, 13, TWO), name: 'Mine' });
  assert.deepEqual([became, id === TWO, skinsIn(w).map(one => one.split(' ')[1])], ['as-new', false, ['11', '33', '13']]);
});

each('a deleted skin whose color is gone from the drawing: the picture of it in the list says nothing about what has that letter now', async (w, window) => {
  await window.skins.remove(ID, ONE);
  // The belly goes, and something new is painted, which gets the letter that is free.
  const now = sourceIn(w), belly = now.front.art.flatMap((row, r) => [...row].flatMap((ch, c) => (ch === C ? [[c, r]] : [])));
  const next = paint(paint(now, 'front', belly, COLORS[A]), 'front', [[0, 0], [1, 0]], '#8e4585');
  assert.equal(next.colors[C], '#8e4585', 'the same letter for another thing');
  assert.equal((await window.made.changeDrawn(ID, { design: designOf(next), source: next, name: NAME }, () => true)).refused, undefined);
  await settle();
  const [{ source: { skin } }] = await rowsOf(window), seen = window.skins.counts(ID, skin);
  assert.deepEqual([skin.colors[C], seen.colors[C], shade(seen)], ['#e01b24', undefined, 11]);
}, { source: addSkin(PLAIN, tinted(PLAIN, 11, ONE, { name: 'Skin 11', does: it => it.choose(C, '#e01b24') })) });

each('one that begins (an app\'s icon gave it): its colors get names, and no two such ones share one. Any other keeps what it has', async (w, window) => {
  const [first, second, plain] = ['my-000000008881', 'my-000000008882', 'my-000000008883'], source = { ...small(), icon: true };
  const add = (id, more) => window.made.addDrawn(id, { design: designOf(source), source, name: NAME, ...more });
  await add(first, { begins: true }); await add(second, { begins: true }); await add(plain);
  const [one, other, none] = [first, second, plain].map(id => sourceIn(w, id).names);
  assert.deepEqual([Object.keys(one), Object.keys(other), none], [Object.keys(COLORS), Object.keys(COLORS), undefined]);
  assert.equal(new Set([one, other].flatMap(Object.values)).size, 8);
});
