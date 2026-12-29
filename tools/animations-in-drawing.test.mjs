import { world, stopAt, quietly } from './lib/skin-hosts.mjs';
import { A, C, ID, NAME, ROWS, LETTERS, small, put, sourceIn, designOf } from './lib/drawn-skins.mjs';
import { crossing, settle } from './lib/skin-windows.mjs';
import { flat } from './lib/made-plays.mjs';
import { filesIn, thingAt } from './old-drawings/fixtures.mjs';
import { readDraft } from '../engine/made-file.js';
import { begun, changeColor, paint, pickMove, removePlay, renamePlay, setPart, shownColors } from '../maker/source.js';
import assert from 'node:assert/strict';
import test from 'node:test';

const out = (source, id, name = 'Nap', as = 'sleep') => ({ play: flat(as, [ROWS], { name, id }), name, colors: source.colors, follows: {} });
const add = async (window, as) => {
  const { id } = await window.animations.open(ID, { as });
  return out(window.made.drawing(ID).source, id, 'Nap', as);
};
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

  test(host + ' two windows editing the same animation keep both', async t => {
    const { disk, win } = await start(t, host), data = await add(win);
    assert.equal((await use(win, data)).on, true);
    const other = await disk.open(), animation = data.play.id;
    for (const w of [win, other]) assert.equal((await w.animations.open(ID, { animation })).from, 'kept');
    const one = await use(win, { ...data, name: 'One' }), two = await use(other, { ...data, name: 'Two' });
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

  test(host + ' matching pictures alone never retire a draft, and a later choice is guarded', async t => {
    const { disk, win } = await start(t, host), data = await add(win);
    const animation = data.play.id;
    assert.equal((await use(win, data)).on, true);
    await win.animations.open(ID, { animation });
    await keep(win, data);
    const next = await restart(disk);
    assert.equal((await next.animations.open(ID, { animation })).from, 'draft');
    await next.animations.pick(ID, 'sleep', null);
    const copy = await use(next, { ...data, name: 'Other' });
    assert.equal(copy.on, false);
    assert.ok(copy.text);
    assert.deepEqual(sourceIn(disk).plays.map(p => p.name), ['Nap', 'Other']);
    assert.equal(sourceIn(disk).picks.sleep, undefined);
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

  test(host + ' a changed companion during removal has to prove the whole result again', async t => {
    for (const change of [true, false]) {
      const { disk, win } = await start(t, host), data = await add(win);
      const other = await disk.open();
      await other.animations.ready;
      await crossing(win, () => use(win, data), 'drafts.remove', () => change
        ? other.animations.rename(ID, data.play.id, 'Somebody else')
        : other.made.changeActs(ID, s => ({ source: { ...s, firm: true } })));
      assert.equal(disk.drafts().size, change ? 1 : 0);
      assert.equal(sourceIn(disk).plays[0].name, change ? 'Somebody else' : 'Nap');
    }
  });

  test(host + ' a nameless body letter gives no lasting connection to a new picture', async t => {
    const { disk, win } = await start(t, host, small()), data = await add(win);
    assert.equal((await use(win, data)).on, true);
    const next = sourceIn(disk), letter = next.plays[0].pictures[0].art[3][3];
    assert.notEqual(letter, C);
    assert.equal(next.follows?.[letter], undefined);
    assert.equal(changeColor(next, C, '#ab1234').colors[letter], data.colors[C]);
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
