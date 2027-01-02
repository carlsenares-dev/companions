import { world, stopAt, quietly, refusal } from './lib/skin-hosts.mjs';
import { A, C, ID, NAME, ROWS, LETTERS, small, put, sourceIn, designOf } from './lib/drawn-skins.mjs';
import { colored, crossing, settle, which } from './lib/skin-windows.mjs';
import { moved, whichPlay } from './lib/play-windows.mjs';
import { flat } from './lib/made-plays.mjs';
import { filesIn, thingAt } from './old-drawings/fixtures.mjs';
import { EVERYONE, readDraft, readKept } from '../engine/made-file.js';
import { begun, changeColor, keepPlay, paint, pickMove, removePlay, renamePlay, setPart, shownColors } from '../maker/source.js';
import { STRINGS } from '../ui/strings.js';
import assert from 'node:assert/strict';
import test from 'node:test';

const out = (source, id, name = 'Nap', as = 'sleep') => ({ play: flat(as, [ROWS], { name, id }), name, colors: source.colors, follows: {} });
const add = async (window, as) => {
  const { id } = await window.animations.open(ID, { as });
  return out(window.made.drawing(ID).source, id, 'Nap', as);
};
const redrawn = (data, name) => ({ ...data, name, play: flat(data.play.as, [ROWS.map(row => '.' + row.slice(1))], { id: data.play.id, name }) });
async function redrawElsewhere(disk, data) {
  const other = await disk.open(), animation = data.play.id;
  await other.animations.open(ID, { animation });
  assert.equal((await use(other, redrawn(data, 'Theirs'))).id, animation);
}
const use = (win, data) => win.animations.use(ID, data.play.id, data);
async function keep(win, data) {
  const promise = win.animations.keep(ID, data.play.id, data, data.name);
  await win.drafts.flush();
  assert.equal((await promise).became, 'kept');
}
async function start(t, host, source = begun(small())) {
  const disk = world(host), win = await disk.open();
  t.after(() => { for (const w of [...disk.windows]) w.close(); });
  await put(win, source);
  await win.animations.ready;
  return { disk, win, source };
}
const restart = async disk => {
  const win = await disk.restart();
  await win.animations.ready;
  await settle();
  return win;
};
for (const host of ['app', 'preview']) {
  test(host + ' keeps the older animation draft and refuses an unused companion', async t => {
    const { window } = await filesIn(t, host, { drafts: ['unfinished-animation'] });
    const old = thingAt(window, 'animation', true);
    assert.equal((await old.open()).from, 'draft');
    await put(window, small(), { isNew: true });
    assert.equal((await window.animations.open(ID)).refused.text, 'Use the companion first.');
  });

  test(host + ' Use that can’t be saved leaves the draft and says which of the two it was, and the next one works', async t => {
    const { disk, win } = await start(t, host), data = await add(win), before = [...disk.made()];
    await keep(win, data);
    for (const [what, says] of [['drafts.save', 'made.draft.no.write-failed'], ['made.save', 'made.draft.use.write-failed'], ['made.save', 'made.draft.use.write-failed']]) {
      disk.refuse.add(what);
      const { became, refused } = await quietly(() => use(win, data));
      disk.refuse.clear();
      assert.deepEqual([became, refused], ['refused', { code: 'write-failed', text: STRINGS[says] }]);
      assert.deepEqual([...disk.made()], before);
      assert.deepEqual([...disk.drafts().values()].map(text => readDraft(text).source.play), [data.play]);
    }
    assert.equal((await use(win, data)).refused, undefined);
    assert.deepEqual([sourceIn(disk).plays.length, disk.drafts().size], [1, 0]);
  });

  test(host + ' restart at every write of Use, with and without a lost answer', async t => {
    for (const how of ['never', 'lost']) for (let at = 0; at < 4; at++) {
      const { disk, win } = await start(t, host), data = await add(win);
      await keep(win, data);
      const asked = stopAt(win, at, how);
      void use(win, data);
      await settle(30);
      const next = await restart(disk), live = sourceIn(disk);
      assert.ok(asked.includes('drafts.save'));
      if (live.plays) {
        assert.equal(live.plays.length, 1);
        assert.equal(live.picks.sleep, data.play.id);
        assert.equal(disk.drafts().size, 0);
      } else {
        const [text] = disk.drafts().values(), draft = readDraft(text);
        assert.equal(JSON.parse(text).version, 2);
        assert.deepEqual(draft.source.play, data.play);
        const again = await next.animations.open(ID, { animation: data.play.id });
        assert.equal(again.from, 'draft');
        const result = await use(next, data);
        assert.equal(result.on, true, JSON.stringify(result));
        assert.equal(sourceIn(disk).plays.length, 1);
        if (draft.source.pending) assert.notEqual(result.id, data.play.id);
      }
    }
  });

  test(host + ' a full disk leaves the last work, a later stroke survives a late answer', async t => {
    const { disk, win } = await start(t, host), data = await add(win);
    for (const what of ['drafts.save', 'made.save']) {
      disk.refuse.add(what);
      assert.ok((await quietly(() => use(win, data))).refused);
      assert.equal(sourceIn(disk).plays, undefined);
      disk.refuse.clear();
      await win.drafts.flush();
      assert.equal(disk.drafts().size, 1);
    }
    const [answer] = await crossing(win, () => use(win, data), 'made.save', () => keep(win, { ...data, name: 'Later' }));
    assert.equal(answer.on, true);
    await restart(disk);
    assert.equal(readDraft([...disk.drafts().values()][0]).source.play.name, 'Later');
  });

  test(host + ' a step during the press keeps the record but cannot be cleared by it', async t => {
    const { disk, win } = await start(t, host), data = await add(win);
    await keep(win, data);
    const later = { ...data, name: 'Another' };
    const [answer] = await crossing(win, () => use(win, data), 'drafts.save', () => keep(win, later));
    assert.equal(answer.on, true);
    const other = await restart(disk), file = readDraft([...disk.drafts().values()][0]);
    assert.equal(file.source.pending.result.play.name, 'Nap');
    assert.equal(file.source.play.name, 'Another');
    const animation = data.play.id;
    assert.equal((await other.animations.open(ID, { animation })).from, 'draft');
    assert.equal((await use(other, later)).on, true);
    assert.deepEqual(sourceIn(disk).plays.map(p => p.name), ['Another']);
  });

  test(host + ' two windows drawing different pictures of the same animation keep both', async t => {
    const { disk, win } = await start(t, host), data = await add(win);
    assert.equal((await use(win, data)).on, true);
    const other = await disk.open(), animation = data.play.id;
    for (const w of [win, other]) assert.equal((await w.animations.open(ID, { animation })).from, 'kept');
    const one = await use(win, redrawn(data, 'One')), two = await use(other, { ...data, name: 'Two' });
    assert.equal(one.on, true);
    assert.equal(two.on, false);
    assert.equal(two.became, 'as-new');
    assert.deepEqual(sourceIn(disk).plays.map(p => p.name), ['One', 'Two']);
    assert.equal(sourceIn(disk).picks.sleep, animation);
  });

  test(host + ' pending result requires the name, connections and choice, an explicit retry can choose it again', async t => {
    for (const change of ['name', 'links', 'choice', 'gone']) {
      const { disk, win } = await start(t, host), data = await add(win);
      disk.refuse.add('drafts.remove');
      await use(win, data);
      disk.refuse.clear();
      const id = data.play.id;
      await win.made.changeActs(ID, s => ({ source: change === 'name' ? renamePlay(s, id, 'Later') :
        change === 'links' ? { ...s, follows: { [A]: 'arms' } } : change === 'choice' ? pickMove(s, 'sleep', null) : removePlay(s, id) }));
      const next = await restart(disk);
      assert.equal(disk.drafts().size, 1, change);
      assert.equal((await next.animations.open(ID, { animation: id })).from, 'draft');
      const result = await use(next, data);
      assert.equal(result.on, change === 'choice' || change === 'gone', change);
      assert.equal(sourceIn(disk).plays.length, result.on ? 1 : 2);
      if (change === 'gone') assert.notEqual(result.id, id);
    }
  });

  test(host + ' colors follow names and the unfinished body stays untouched', async t => {
    const { disk, win, source } = await start(t, host), data = await add(win), other = await disk.open();
    const next = changeColor(source, C, '#ab1234');
    await other.drafts.open(ID);
    await other.drafts.use(ID, { name: NAME, source: next, design: designOf(next) });
    const body = paint(next, 'front', [[0, 0]], '#aaabbb');
    other.drafts.keep(ID, body, NAME);
    await other.drafts.flush();
    const before = disk.drafts().get(ID);
    assert.equal((await use(win, data)).on, true);
    assert.equal(disk.drafts().get(ID), before);
    assert.equal(sourceIn(disk).colors[sourceIn(disk).plays[0].pictures[0].art[3][3]], '#ab1234');
  });

  test(host + ' matching pictures alone never retire a draft, and Use chooses it again', async t => {
    const { disk, win } = await start(t, host), data = await add(win);
    const animation = data.play.id;
    assert.equal((await use(win, data)).on, true);
    await win.animations.open(ID, { animation });
    await keep(win, data);
    const next = await restart(disk);
    assert.equal((await next.animations.open(ID, { animation })).from, 'draft');
    await next.animations.pick(ID, 'sleep', null);
    const answer = await use(next, { ...data, name: 'Other' });
    assert.equal(answer.on, true);
    assert.equal(answer.id, animation);
    assert.deepEqual(sourceIn(disk).plays.map(p => p.name), ['Other']);
    assert.equal(sourceIn(disk).picks.sleep, animation);
  });

  test(host + ' a letter reused by the body cannot recolor a new picture', async t => {
    const { disk, win, source } = await start(t, host), data = await add(win);
    const other = await disk.open();
    await other.drafts.open(ID);
    const next = begun(changeColor(source, C, '#ab1234'));
    assert.equal((await other.drafts.use(ID, { name: NAME, source: next, design: designOf(next) })).became, 'kept');
    assert.equal((await use(win, data)).on, true);
    const current = sourceIn(disk);
    const letter = current.plays[0].pictures[0].art[3][3];
    assert.notEqual(letter, C);
    assert.equal(current.colors[letter], source.colors[C]);
    assert.equal(current.names[letter], source.names[C]);
    assert.equal(current.colors[C], '#ab1234');
  });

  test(host + ' a companion changed by another window before the draft goes: it stays, and goes when it’s opened only with nothing of its own', async t => {
    for (const change of [true, false]) {
      const { disk, win } = await start(t, host), data = await add(win);
      const other = await disk.open();
      await other.animations.ready;
      await crossing(win, () => use(win, data), 'drafts.remove', () => change
        ? other.animations.rename(ID, data.play.id, 'Somebody else')
        : other.made.changeActs(ID, s => ({ source: { ...s, firm: true } })));
      assert.equal(disk.drafts().size, 1);
      assert.equal(sourceIn(disk).plays[0].name, change ? 'Somebody else' : 'Nap');
      await settle();
      await win.animations.open(ID, { animation: data.play.id });
      assert.equal(disk.drafts().size, change ? 1 : 0);
    }
  });

  for (const stroke of [false, true]) for (const reopen of [false, true]) {
    test(host + ' a new animation shares unnamed body letters' + (stroke ? ' after a stroke' : ' untouched') + (reopen ? ' across restart' : ''), async t => {
      const { disk, win, source } = await start(t, host, small()), data = await add(win);
      if (stroke) data.play.pictures[0].art = ROWS.map(row => row.slice(0, -1) + '.');
      const expected = keepPlay(source, data).source;
      let page = win, picture = data;
      if (reopen) {
        await keep(win, data);
        page = await restart(disk);
        const opened = await page.animations.open(ID, { animation: data.play.id });
        assert.equal(opened.from, 'draft');
        picture = opened.editor;
      }
      assert.equal((await use(page, picture)).on, true);
      const next = sourceIn(disk);
      assert.deepEqual(next.plays, expected.plays);
      assert.deepEqual(next.colors, expected.colors);
      await page.drafts.open(ID);
      assert.equal((await useBody(page, changeColor(next, C, '#ab1234'))).id, ID);
      const after = sourceIn(disk), ch = after.plays[0].pictures[0].art[3][3];
      assert.equal(after.colors[ch], '#ab1234');
    });
  }

  test(host + ' Undo after another choice keeps the animation tied to unnamed body colors', async t => {
    const { disk, win } = await start(t, host, small()), data = await add(win);
    assert.equal((await use(win, data)).on, true);
    const gone = await win.animations.remove(ID, data.play.id, win.animations.list(ID));
    assert.ok(gone.undo);
    await win.animations.pick(ID, 'walk', 'waddle', win.animations.list(ID));
    assert.equal((await win.animations.restore(ID, gone.undo)).on, true);
    const next = sourceIn(disk);
    assert.equal(next.picks.walk, 'waddle');
    await win.drafts.open(ID);
    assert.equal((await useBody(win, changeColor(next, C, '#ab1234'))).id, ID);
    const after = sourceIn(disk);
    assert.equal(after.colors[after.plays[0].pictures[0].art[3][3]], '#ab1234');
  });

  test(host + ' new paint after reopening follows the recolored body, earlier unnamed paint stays', async t => {
    const { disk, win, source } = await start(t, host, small()), data = await add(win);
    await keep(win, data);
    await win.drafts.open(ID);
    assert.equal((await useBody(win, changeColor(source, A, '#884433'))).id, ID);
    const page = await restart(disk), { editor } = await page.animations.open(ID, { animation: data.play.id });
    const [picture] = editor.play.pictures;
    const painted = { ...picture, art: [A + picture.art[0].slice(1), ...picture.art.slice(1)] };
    const stroke = { ...editor, play: { ...editor.play, pictures: [painted, ...editor.play.pictures.slice(1)] } };
    await keep(page, stroke);
    assert.equal((await use(page, stroke)).on, true);
    await page.drafts.open(ID);
    assert.equal((await useBody(page, changeColor(sourceIn(disk), A, '#00aa88'))).id, ID);
    const after = sourceIn(disk), row = after.plays[0].pictures[0].art[0];
    assert.deepEqual([after.colors[row[0]], after.colors[row[1]]], ['#00aa88', source.colors[A]]);
  });

  test(host + ' a different body leaves a new animation in its original colors', async t => {
    const { disk, win, source } = await start(t, host, small()), data = await add(win);
    await keep(win, data);
    const other = await disk.open();
    await other.drafts.open(ID);
    assert.equal((await useBody(other, changeColor(source, A, '#884433'))).id, ID);
    const page = await restart(disk);
    const opened = await page.animations.open(ID, { animation: data.play.id });
    assert.equal(opened.from, 'draft');
    assert.equal((await use(page, opened.editor)).on, true);
    const next = sourceIn(disk), art = next.plays[0].pictures[0].art;
    assert.equal(next.colors[art[0][0]], source.colors[A]);
    assert.equal(changeColor(next, C, '#ab1234').colors[art[3][3]], source.colors[C]);
  });

  test(host + ' a picked color equal to a nameless body color keeps its own letter', async t => {
    const { disk, win } = await start(t, host, small()), data = await add(win);
    const picked = LETTERS[4];
    data.colors = { ...data.colors, [picked]: data.colors[C] };
    data.play.pictures[0].art = ROWS.map(row => row.replace(C, picked));
    assert.equal((await use(win, data)).on, true);
    const next = sourceIn(disk), row = next.plays[0].pictures[0].art[3], letter = row[3];
    assert.notEqual(letter, C);
    assert.equal(next.follows?.[letter], undefined);
    const changed = changeColor(next, C, '#ab1234');
    assert.equal(changed.colors[letter], data.colors[C]);
    assert.equal(changed.colors[row[4]], '#ab1234');
  });

  test(host + ' ready limbs follow moves and recoloring, missing and sleeping ones keep their ink', async t => {
    const letter = LETTERS[4], ink = '#773311', old = '#223344', fresh = '#554433';
    const arm = (source, row, color) => setPart(source, 'front', 'arms', color ? { how: 'added', row, color } : { how: 'none' });
    for (const [before, after, wanted] of [[old, fresh, fresh], [old, null, old], [null, fresh, ink]]) {
      const { disk, win, source } = await start(t, host, arm(begun(small()), 3, before));
      const data = await add(win), other = await disk.open();
      data.colors = { ...source.colors, [letter]: ink };
      data.play.pictures[0].art = ROWS.map(row => row.replaceAll(C, letter));
      data.follows = { [letter]: 'arms' };
      await keep(win, data);
      await other.drafts.open(ID);
      const body = arm(source, 4, after);
      assert.equal((await other.drafts.use(ID, { name: NAME, source: body, design: designOf(body) })).id, ID);
      assert.equal((await use(win, data)).on, true);
      const now = sourceIn(disk), ch = now.plays[0].pictures[0].art[3][3];
      assert.equal(shownColors(now, designOf(now))[ch], wanted);
      assert.equal(now.follows?.[ch], before && after ? 'arms' : undefined);
    }
  });

  test(host + ' Use switches the same pointer animation back on when only pointer play changed', async t => {
    const { disk, win } = await start(t, host), data = await add(win, 'pointer'), animation = data.play.id;
    assert.equal((await use(win, data)).on, true);
    await win.animations.open(ID, { animation });
    const later = redrawn(data, data.name);
    await keep(win, later);
    const list = () => win.animations.list(ID);
    assert.equal((await win.animations.pointer(ID, false, list(), animation)).refused, undefined);
    assert.equal(list().pointerSwitch, false);
    assert.equal(sourceIn(disk).picks.pointer, animation);
    assert.equal((await use(win, later)).id, animation);
    const next = sourceIn(disk);
    assert.deepEqual(next.plays, [later.play]);
    assert.deepEqual([next.picks.pointer, next.pointerOn, list().pointerSwitch], [animation, true, true]);
  });

  test(host + ' after the intent was saved a rename or another choice still protects the first drawing', async t => {
    for (const rename of [false, true]) {
      const { disk, win } = await start(t, host), data = await add(win), animation = data.play.id;
      await use(win, data);
      await win.animations.open(ID, { animation });
      const later = redrawn(data, data.name);
      await keep(win, later);
      disk.refuse.add('made.save');
      assert.ok((await quietly(() => use(win, later))).refused);
      disk.refuse.clear();
      assert.ok(draftOf(disk).pending);
      const next = await restart(disk);
      if (rename) await next.animations.rename(ID, animation, 'Other');
      else await next.animations.pick(ID, 'sleep', 'sit');
      const { editor } = await next.animations.open(ID, { animation });
      assert.equal(editor.name, data.name);
      const answer = await use(next, later);
      assert.equal(answer.became, 'as-new');
      assert.equal(answer.on, false);
      const saved = sourceIn(disk);
      assert.deepEqual(saved.plays.map(p => p.pictures), [data.play.pictures, later.play.pictures]);
      assert.equal(saved.picks.sleep, rename ? animation : 'sit');
    }
  });

  test(host + ' switching pointer play off says which switch to retry when settings cannot be saved', async t => {
    const { disk, win } = await start(t, host);
    const shown = () => win.animations.list(ID);
    assert.equal((await win.animations.pointer(ID, true, shown())).id, ID);
    assert.equal(shown().pointerSwitch, true);
    disk.refuse.add('settings.save');
    const { refused } = await win.animations.pointer(ID, false, shown());
    assert.equal(refused.code, 'not-picked');
    assert.equal(refused.text, 'This couldn’t be saved. Try the switch again.');
  });

  test(host + ' a failed pointer switch leaves a retry, with one animation', async t => {
    const { disk, win } = await start(t, host), data = await add(win, 'pointer');
    win.runtime.setCompanion(ID, { does: { pointer: false } });
    await settle();
    disk.refuse.add('settings.save');
    assert.equal((await use(win, data)).refused.code, 'not-picked');
    assert.equal(disk.drafts().size, 1);
    disk.refuse.clear();
    const next = await restart(disk);
    assert.equal((await next.animations.open(ID, { animation: data.play.id })).from, 'draft');
    assert.equal((await use(next, data)).on, true);
    assert.equal(sourceIn(disk).plays.length, 1);
    assert.equal(disk.drafts().size, 0);
  });

  test(host + ' a child saved at the last instant prevents deletion', async t => {
    const { disk, win } = await start(t, host), other = await disk.open(), data = await add(other);
    const [answer] = await quietly(() => crossing(win, () => win.drafts.remove(ID), 'made.remove', () => keep(other, data)));
    assert.ok(answer.refused);
    assert.equal(disk.made().size, 1);
    assert.equal(disk.drafts().size, 1);
    await restart(disk);
    assert.equal(disk.drafts().size, 1);
  });

  test(host + ' the companion takes its draft with it even after a stop', async t => {
    for (let at = 0; at <= 3; at++) {
      const { disk, win } = await start(t, host), data = await add(win);
      await keep(win, data);
      stopAt(win, at, 'lost');
      void win.drafts.remove(ID);
      await settle(30);
      const next = await restart(disk);
      if (!disk.made().has(ID)) {
        assert.equal(disk.drafts().size, 0);
        const [row] = (await next.drafts.deleted()).rows.filter(row => row.id === ID);
        assert.ok((await next.drafts.restoreDeleted(row)).id);
      }
      assert.equal(next.animations.list(ID).drafts[0]?.id, data.play.id, JSON.stringify([at, disk.drafts().size, next.drafts.unfinished(), next.asked.map(a => a[0])]));
    }
  });
}

const draftOf = disk => readDraft([...disk.drafts().values()][0]).source;
const call = (data, id, name) => ({ ...data, play: { ...data.play, id, name }, name });
const useBody = (win, source) => win.drafts.use(ID, { name: NAME, source, design: designOf(source) });

for (const host of ['app', 'preview']) {
  test(host + ' a separate animation keeps the same editor, including Undo to its first pictures', async t => {
    const { disk, win } = await start(t, host), data = await add(win);
    const old = data.play.id;
    await use(win, data);
    await win.animations.open(ID, { animation: old });
    await redrawElsewhere(disk, data);
    const mine = call(data, old, 'Mine'), made = await use(win, mine);
    assert.equal(made.became, 'as-new');
    const later = call(mine, made.id, 'Later');
    assert.equal((await win.animations.beforeUse(ID, mine)).id, made.id);
    const step = win.animations.keep(ID, made.id, mine, 'Later');
    await win.drafts.flush();
    assert.equal((await step).id, made.id);
    assert.deepEqual(draftOf(disk).play, later.play);
    assert.equal((await use(win, later)).id, made.id);
    await keep(win, call(data, made.id, 'Last'));
    await win.animations.keep(ID, made.id, null, '', 'opening');
    assert.deepEqual(draftOf(disk).play, call(mine, made.id, 'Mine').play);
    assert.deepEqual(sourceIn(disk).plays.map(p => p.name), ['Theirs', 'Later']);
  });

  test(host + ' a stop at each write of a separate animation and its next use preserves both', async t => {
    for (let at = 0; at < 7; at++) {
      const { disk, win } = await start(t, host), data = await add(win);
      await use(win, data);
      await redrawElsewhere(disk, data);
      const mine = call(data, data.play.id, 'Mine');
      await keep(win, mine);
      const writes = stopAt(win, at, 'lost');
      void use(win, mine).then(async answer => {
        if (!answer.id || answer.refused) return;
        const later = call(data, answer.id, 'Later');
        await keep(win, later);
        await use(win, later);
      });
      await settle(55);
      const next = await restart(disk);
      assert.ok(writes.length > at, JSON.stringify(writes));
      if (disk.drafts().size) {
        const { play } = draftOf(disk);
        await next.animations.open(ID, { animation: play.id });
        const result = await use(next, call(data, play.id, play.name));
        assert.ok(!result.refused);
        await keep(next, call(data, result.id, 'Continue'));
        assert.equal(draftOf(disk).id, result.id);
      }
      assert.deepEqual(sourceIn(disk).plays.map(p => p.name), ['Theirs', at < 3 ? 'Mine' : 'Later']);
    }
  });

  test(host + ' a retry with a fresh id accepts the grid’s old id and the new one', async t => {
    const { disk, win } = await start(t, host), data = await add(win);
    await keep(win, data);
    stopAt(win, 0, 'lost');
    void use(win, data);
    await settle(30);
    const next = await restart(disk);
    await next.animations.open(ID, { animation: data.play.id });
    const answer = await use(next, data);
    assert.notEqual(answer.id, data.play.id);
    const p = next.animations.keep(ID, answer.id, data, 'Later');
    await next.drafts.flush();
    assert.equal((await p).id, answer.id);
    assert.equal(draftOf(disk).id, answer.id);
    assert.equal((await use(next, call(data, answer.id, 'Later'))).id, answer.id);
    assert.deepEqual(sourceIn(disk).plays.map(p => p.name), ['Later']);
  });

  test(host + ' a separate body leaves an open animation with its original companion', async t => {
    const { disk, win } = await start(t, host), data = await add(win), id = data.play.id;
    await use(win, data);
    const { source } = await win.drafts.open(ID), body = paint(source, 'front', [[0, 0]], '#885511');
    const other = await disk.open();
    await other.drafts.open(ID);
    await useBody(other, paint(source, 'front', [[0, 0]], '#119944'));
    const copy = await useBody(win, body);
    assert.equal(copy.became, 'as-new');
    const later = call(data, id, 'Later');
    await keep(win, later);
    assert.equal(draftOf(disk).for, ID);
    assert.equal((await use(win, later)).id, id);
    assert.equal(sourceIn(disk, copy.id).plays[0].name, 'Nap');
    assert.equal(sourceIn(disk).plays[0].name, 'Later');
  });

  test(host + ' a stroke while a separate animation is being written belongs to that animation', async t => {
    const { disk, win } = await start(t, host), data = await add(win), id = data.play.id;
    await use(win, data);
    await redrawElsewhere(disk, data);
    const [answer] = await crossing(win, () => use(win, call(data, id, 'Mine')), 'made.save',
      () => keep(win, call(data, id, 'Later')));
    assert.equal(answer.became, 'as-new');
    await win.drafts.flush();
    const next = await restart(disk), draft = draftOf(disk);
    assert.deepEqual([draft.id, draft.play.name], [answer.id, 'Later']);
    await next.animations.open(ID, { animation: answer.id });
    assert.equal((await use(next, call(data, answer.id, 'Later'))).id, answer.id);
    assert.deepEqual(sourceIn(disk).plays.map(p => p.name), ['Theirs', 'Later']);
  });
}

async function withColor(t, host) {
  const { disk, win, source } = await start(t, host), data = await add(win);
  await win.drafts.open(ID);
  const body = paint(source, 'front', [[0, 0]], '#771188'), letter = body.front.art[0][0];
  data.colors = { ...data.colors, [letter]: '#884433' };
  data.play.pictures[0].art = ROWS.map(row => row.replaceAll(C, letter));
  return { disk, win, data, body, letter };
}

for (const host of ['app', 'preview']) {
  test(host + ' the body can take a picture letter while its editor stays open', async t => {
    const { disk, win, data, body, letter } = await withColor(t, host);
    await use(win, data);
    await keep(win, call(data, data.play.id, 'Again'));
    assert.equal((await useBody(win, body)).id, ID);
    assert.notEqual(sourceIn(disk).plays[0].pictures[0].art[3][3], letter);
    assert.equal((await use(win, call(data, data.play.id, 'Again'))).id, data.play.id);
    assert.deepEqual(sourceIn(disk).plays.map(p => p.name), ['Again']);
  });

  test(host + ' proof survives a new letter before removal and after a stop', async t => {
    for (const stop of [false, true]) {
      const { disk, win, data, body } = await withColor(t, host);
      if (stop) {
        const other = await disk.open();
        await other.drafts.open(ID);
        const writes = stopAt(win, 2, 'lost');
        void use(win, data);
        await settle(30);
        assert.equal(writes[2], 'made.save');
        assert.equal((await useBody(other, body)).id, ID);
        assert.equal(disk.drafts().size, 1);
      } else {
        await crossing(win, () => use(win, data), 'drafts.remove', async () => {
          assert.equal((await useBody(win, body)).id, ID);
        });
      }
      await restart(disk);
      assert.equal(disk.drafts().size, 0);
      assert.equal(sourceIn(disk).plays.length, 1);
    }
  });

  test(host + ' a press after a change of letter can finish the same choice without a copy', async t => {
    const { disk, win, data, body } = await withColor(t, host);
    disk.refuse.add('drafts.remove');
    await use(win, data);
    disk.refuse.clear();
    await useBody(win, body);
    await win.animations.pick(ID, 'sleep', null);
    const next = await restart(disk);
    const opened = await next.animations.open(ID, { animation: data.play.id });
    assert.equal(opened.from, 'draft');
    const answer = await use(next, { ...opened.editor, name: data.name });
    assert.equal(answer.id, data.play.id);
    assert.equal(disk.drafts().size, 0);
    assert.equal(sourceIn(disk).picks.sleep, data.play.id);
    assert.equal(sourceIn(disk).plays.length, 1);
  });
}

for (const host of ['app', 'preview']) {
  test(host + ' a list keeps its other switches and order through two uses and a stop at each write', async t => {
    for (const as of ['dance', 'idle']) for (let at = 0; at <= 3; at++) {
      const { disk, win } = await start(t, host), first = await add(win, as), second = await add(win, as), mine = await add(win, as);
      const a = first.play.id, b = second.play.id, id = mine.play.id;
      await use(win, first);
      assert.equal((await use(win, mine)).id, id);
      assert.equal((await use(win, second)).id, b);
      await win.animations.order(ID, as, [b, id, a, ...sourceIn(disk).picks[as].filter(it => ![a, b, id].includes(it))]);
      const later = call(mine, id, 'New');
      await keep(win, later);
      const writes = stopAt(win, at, 'lost');
      void use(win, later);
      await settle(35);
      const other = await disk.open();
      await other.animations.ready;
      await other.animations.turn(ID, a, false);
      const next = await restart(disk);
      if (at === 0) {
        assert.equal((await next.animations.open(ID, { animation: id })).from, 'draft');
        assert.equal((await use(next, later)).id, id);
      }
      assert.equal(writes.length, Math.min(3, at + 1));
      assert.equal(disk.drafts().size, 0);
      const now = sourceIn(disk);
      assert.deepEqual(now.picks[as].filter(it => [a, b, id].includes(it)), [b, id]);
      assert.equal(now.plays.find(p => p.id === id).name, 'New');
      assert.equal(now.plays.length, 3);
    }
  });

  test(host + ' copying and restoring beside an occupied id leave each editor with its own animation', async t => {
    const { disk, win } = await start(t, host), data = await add(win, 'dance'), id = data.play.id;
    await use(win, data);
    const copy = await win.animations.copy(ID, id, 'Copy');
    await win.animations.open(ID, { animation: copy.id });
    const removed = await win.animations.remove(ID, id);
    assert.equal((await win.animations.restore(ID, removed.undo)).id, id);
    assert.equal((await win.animations.restore(ID, removed.undo)).id, id);
    assert.equal((await use(win, call(data, id, 'Changed'))).id, id);
    const other = await win.animations.restore(ID, removed.undo);
    assert.notEqual(other.id, id);
    await win.animations.open(ID, { animation: other.id });
    for (const [one, name] of [[id, 'First'], [copy.id, 'Second'], [other.id, 'Third']]) {
      const current = call(data, one, name);
      await keep(win, current);
      assert.equal((await use(win, current)).id, one);
      assert.equal(sourceIn(disk).plays.find(p => p.id === one).name, name);
    }
    assert.equal(sourceIn(disk).plays.length, 3);
  });

  test(host + ' after the page switched this dance off, Use switches it back on', async t => {
    const { disk, win } = await start(t, host), data = await add(win, 'dance'), id = data.play.id;
    await use(win, data);
    await win.animations.turn(ID, id, false);
    const answer = await use(win, call(data, id, 'Later'));
    assert.equal(answer.became, 'kept');
    assert.equal(answer.on, true);
    assert.deepEqual(sourceIn(disk).plays.map(p => p.name), ['Later']);
    assert.deepEqual(sourceIn(disk).picks.dance, [id]);
  });
}

// Follow a pixel through the actual files. Editors keep giving the id on their grid,
// even across an answer they haven't heard yet.
const color = n => '#' + n.toString(16).padStart(6, '0');
const kinds = [
  { api: 'skins', one: 'skin', value: colored, number: file => which(file.skin) },
  { api: 'hats', one: 'hat', whose: EVERYONE,
    value: (n, id) => ({ id, for: EVERYONE, name: 'Dance', over: 'bit', start: 'cap', mirror: true, rows: ['aaaaaaaa'], colors: { a: color(n) } }),
    number: file => parseInt(file.hat.colors.a.slice(1), 16) },
  { api: 'animations', one: 'animation', value: moved, number: whichPlay },
  { api: 'animations', one: 'animation', whose: ID,
    value(n, id) {
      const ch = LETTERS[4], art = ROWS.with(0, ch + ROWS[0].slice(1));
      return { play: flat('idle', [art], { name: 'Dance', id }), colors: { ...small().colors, [ch]: color(n) }, follows: {} };
    },
    number: ({ play, colors }) => parseInt(colors[play.pictures[0].art[0][0]].slice(1), 16) },
];

async function editors(host, kind, run) {
  const { api, one, whose = 'bit', value, number } = kind;
  const disk = world(host), a = await disk.open(), b = await disk.open();
  try {
    if (whose === ID) await put(a, begun(small()));
    async function open(window, previous) {
      const things = window[api], found = await things.open(whose === ID ? ID : 'bit', previous ? { [one]: previous } : { as: 'idle' });
      assert.equal(found.refused, undefined);
      const { id, visit } = found;
      assert.ok(visit);
      async function step(n, handle = visit) {
        const asked = things.keep(whose, handle, n ? value(n, id) : null, 'Dance', n ? undefined : 'opening');
        await window.drafts.flush();
        return asked;
      }
      const press = n => things.use(whose, visit, { ...(one === 'animation' ? value(n, id) : { [one]: value(n, id) }), name: 'Dance' }, 'bit');
      return { id, visit, step, press };
    }
    // Each expected pixel has one home, under the id that editor heard. A
    // missing id means this pixel was discarded, deleted or undone.
    async function check(expected, order = '') {
      for (const phase of ['settled', 'restarted']) {
        if (phase === 'restarted') await (await disk.restart())[api].ready;
        for (const window of disk.windows) await window.drafts.flush();
        await settle();
        const all = [];
        for (const [id, text] of disk.made()) {
          if (whose !== ID) all.push([number(readKept(text)), id]);
          else {
            const { plays, colors } = sourceIn(disk);
            for (const play of plays ?? []) all.push([number({ play, colors }), play.id]);
          }
        }
        for (const text of disk.drafts().values()) {
          const { source } = readDraft(text);
          if (!source.deleted) all.push([number(source), source.id]);
        }
        for (const [n, id] of Object.entries(expected)) {
          const found = all.filter(([pixel]) => pixel === +n).map(([, home]) => home);
          assert.deepEqual(found, id ? [id] : [], order + ' ' + phase + ' pixel ' + n + ' in ' + JSON.stringify(all));
        }
      }
    }
    const first = await open(a), old = first.id;
    assert.equal((await first.press(99)).id, old);
    assert.equal((await first.step(100)).id, old);
    const second = await open(b, old);
    await run({ a, b, first, second, old, open, check, whose, api });
  } finally { for (const window of [...disk.windows]) window.close(); }
}

for (const host of ['app', 'preview']) for (const kind of kinds) {
  const name = host + ' ' + (kind.whose === ID ? 'animation in a drawing' : kind.one);
  const scenario = (title, run) => test(name + ' ' + title, () => editors(host, kind, run));

  for (const move of ['step', 'press', 'retry']) for (const here of [true, false]) {
    test(name + ' old id stays separate after ' + move + (here ? ' here' : ' elsewhere'), async () => {
      for (const action of ['rename', 'open', 'use', 'discard', 'undo discard', 'delete', 'undo delete']) {
        for (const last of ['step', 'press', 'undo']) await editors(host, kind, async ({ a, b, first, second, old, open, check, api, whose }) => {
          const by = here ? b : a, list = by[api], where = action + ' then ' + last;
          const ok = answer => { assert.equal(answer.refused, undefined, where + ' ' + answer.refused?.text); return answer; };
          if (move === 'press') ok(await first.press(101));
          else ok(await first.step(101));
          if (move === 'retry') {
            stopAt(b, 1, 'refused'); // the old revision loses, then the write under a new id is refused
            assert.ok((await second.step(105)).refused);
            b.hook = null;
          }
          const changed = ok(await second[move === 'press' ? 'press' : 'step'](102));
          assert.notEqual(changed.id, old, where);
          assert.equal(changed.became, 'as-new', where);
          if (move === 'press') ok(await first.step(104));
          const previous = move === 'press' ? 104 : 101, expected = { [previous]: old, 105: null };
          if (action === 'rename') ok(await list.rename(whose, old, 'Other'));
          if (action === 'open' || action === 'use') {
            const other = await open(by, old);
            if (action === 'use') {
              const used = ok(await other.press(106));
              assert.equal(used.id, old, where);
              expected[106] = old;
              expected[previous] = null;
            }
          }
          if (action.endsWith('discard')) {
            ok(await list.discard(whose, old));
            if (action === 'undo discard') ok(await list.undoDiscard(whose, old));
            else expected[previous] = null;
          }
          if (action.endsWith('delete')) {
            const gone = ok(await list.remove(whose, old));
            if (action === 'undo delete') ok(await list.restore(whose, gone.undo ?? old, gone.rev));
            else expected[previous] = null;
          }
          if (last === 'undo') {
            ok(await second.step(103));
            ok(await second.step(null));
            expected[103] = null;
            expected[102] = move === 'press' ? changed.id : null;
          } else {
            const next = ok(await second[last](103));
            if (last === 'step') assert.equal(next.id, changed.id, where);
            expected[103] = next.id;
          }
          await check(expected, where);
        });
      }
    });
  }

  for (const action of ['reopen', 'rename']) scenario(action + ' after the file changed elsewhere protects that change', async ({ b, first, second, open, old, check, api, whose }) => {
    await first.step(101);
    if (action === 'reopen') await open(b, old);
    else assert.equal((await b[api].rename(whose, old, 'New')).refused, undefined);
    const next = await second.step(102);
    assert.deepEqual([next.from, next.became], [old, 'as-new']);
    await check({ 101: old, 102: next.id });
  });

  scenario('reopening takes over a used one with no draft', async ({ b, second, open, old, check }) => {
    assert.equal((await second.press(101)).id, old);
    const current = await open(b, old);
    const next = await second.step(102);
    assert.deepEqual([next.from, next.became], [old, 'as-new']);
    await current.step(103);
    await check({ 102: next.id, 103: old });
  });

  scenario('the old id is opened again before the editor takes the answer', async ({ b, second, first, old, open, check, api, whose }) => {
    await first.step(101);
    let reopen;
    const stop = b[api].on((_, answer) => {
      if (answer?.from === old) reopen = open(b, old);
    });
    const saving = second.step(102);
    await settle(30);
    stop();
    const current = await reopen;
    assert.ok(current);
    const next = await second.step(103);
    assert.equal(next.id, (await saving).id);
    assert.equal((await current.step(104, old)).id, old);
    assert.equal(b[api].asItIs(whose, second.visit).unfinished.source.id, next.id);
    if (api === 'animations') assert.equal((await b[api].beforeUse(whose, second.visit, kind.value(103, old))).id, next.id);
    await check({ 103: next.id, 104: old });
  });

  scenario('the earlier editor cannot undo or use over the new one', async ({ b, second, open, old, check }) => {
    const current = await open(b, old);
    await current.step(101);
    await second.step(null);
    const next = await second.press(102);
    assert.deepEqual([next.from, next.became], [old, 'as-new']);
    await check({ 101: old, 102: next.id });
  });

  scenario('a second move before the first answer still names the id on the grid', async ({ b, second, old, check, api, whose }) => {
    assert.equal((await b[api].discard(whose, old)).id, old);
    let once = true;
    b.hook = (go, what) => {
      if (once && what === 'drafts.save') { once = false; throw refusal('changed'); }
      return go();
    };
    const next = await second.step(102);
    assert.deepEqual([next.from, next.became], [old, 'as-new']);
    await check({ 102: next.id });
  });

  if (kind.whose !== ID) scenario('rename leaves the opening alone', async ({ b, second, old, check, api, whose }) => {
    await second.step(102);
    await b[api].rename(whose, old, 'New');
    await second.step(null);
    await check({ 100: old, 102: null });
  });
}
