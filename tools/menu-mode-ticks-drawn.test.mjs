// What a companion somebody made could do and isn't picked in its file, in the rows of the modes (ui/menu/mode-ticks.js): a switch that is off in
// every mode, and a press that picks it there and ticks it in one step. Over both hosts' own stores, with the menu's real list of animations.
//   node --test tools/menu-mode-ticks-drawn.test.mjs
import { KEY, MODES, add, offIn, open, play } from './lib/drawn-modes.mjs';      // (first: it sets up a page without a browser)
import { quietly } from './lib/skin-hosts.mjs';
import { settle } from './lib/skin-windows.mjs';
import { ID, ROWS, small } from './lib/drawn-skins.mjs';
import { playId } from './lib/made-plays.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import { randomFrom } from '../preview/gallery/random.js';
const { press, tickOfRow } = await import('../ui/menu/mode-ticks.js');
const { withOwn } = await import('../ui/menu/pages/moves-own.js'), { movesOf } = await import('../ui/menu/pages/moves-list.js'), { t: words } = await import('../ui/strings.js');

for (const host of ['preview', 'app']) {
  test(`${host}: what isn’t picked is a switch that is off; switched on it is picked and ticked in one step, and the other modes stay`, async t => {
    const source = ['idle', 'dance', 'travel', 'fight'].reduce((all, as, i) => add(all, as, i + 1), small()), names = [...[1, 2, 3, 4].map(play), 'idle:camouflage', 'travel:teleport'];
    const it = await open(t, host, source, { saved: { [KEY]: offIn(...names) } });
    for (const name of names) {
      assert.equal(it.has(name), false, `${name} isn’t in what it does`);
      const before = [it.file(), it.saved()];
      for (const mode of MODES) assert.deepEqual([it.row(name, mode).kind, it.row(name, mode).on], ['switch', false], `${name} ${mode}`);
      assert.equal(await it.press(name), true, name);
      assert.deepEqual([it.has(name), it.on(name)], [true, ['lively']], name);
      assert.ok(Object.values(it.file().picks).flat().includes(name.slice(name.indexOf(':') + 1)), name);
      const after = [it.file(), it.saved()];
      assert.ok(await it.undo(), name);
      assert.deepEqual([it.file(), it.saved(), it.on(name)], [...before, []], `${name}: one Undo for both`);
      assert.ok(await it.redo(), name);
      assert.deepEqual([it.file(), it.saved(), it.on(name)], [...after, ['lively']], `${name}: one Redo for both`);
      // Off in the last mode where it was on: it stays picked, and can go on again without the file.
      assert.equal(await it.press(name, false), true);
      assert.deepEqual([it.file(), it.on(name), it.row(name).kind], [after[0], [], 'switch'], name);
      assert.equal(await it.press(name), true);
      assert.deepEqual([it.file(), it.saved()], after, name);
    }
    assert.deepEqual([it.said, it.page.words()], [[], []]);
  });

  test(`${host}: a tick that waits in another mode counts once it is picked, and where it was ticked already only the file changes`, async t => {
    const it = await open(t, host, add(small(), 'idle', 1), { saved: { [KEY]: JSON.stringify({ ambient: { [play(1)]: true }, relaxed: { [play(1)]: false }, lively: { [play(1)]: true }, wild: { [play(1)]: false } }) } });
    const before = [it.file(), it.saved()];
    assert.deepEqual([it.on(play(1)), it.row(play(1)).mark], [[], true]);
    assert.equal(await it.press(play(1)), true);
    assert.deepEqual([it.on(play(1)), it.saved()], [['ambient', 'lively'], before[1]]);
    assert.ok(await it.undo());
    assert.deepEqual([it.file(), it.saved(), await it.undo()], [...before, null]);
  });

  test(`${host}: twelve are on, or it has no room: refused with the words for that, and nothing is another`, async t => {
    const full = Array.from({ length: 13 }, (_, i) => i + 1).reduce((all, n) => add(all, 'idle', n, { pick: n < 13 }), small());
    for (const [source, name, says] of [[{ ...full, picks: { ...full.picks, idle: Array.from({ length: 12 }, (_, i) => playId(i + 1)) } }, play(13), 'editor.twelve'],
      [add(small(), 'idle', 1, { rows: ROWS.map(row => row.slice(1)) }), play(1), 'editor.own.no.size']]) {
      const it = await open(t, host, source), before = [it.file(), it.saved()];
      assert.deepEqual([it.row(name).kind, it.row(name).on], ['switch', false], says);
      assert.equal(await it.press(name), false, says);
      assert.deepEqual([it.file(), it.saved(), it.on(name), it.row(name).kind], [...before, [], 'switch'], says);
      assert.ok(it.page.words().some(text => text.includes(words(says, { name: it.page.all[ID].design.name }))), `${says}: ${it.page.words()}`);
      assert.equal(await it.undo(), null, says);
    }
  });

  test(`${host}: only one of the two can be saved: neither is, and it is said`, async t => {
    const it = await open(t, host, add(small(), 'dance', 1), { saved: { [KEY]: offIn(play(1)) } }), before = [it.file(), it.saved()];
    it.app.plans.push('full');
    assert.equal(await it.press(play(1)), false);
    assert.deepEqual([it.file(), it.saved(), it.on(play(1)), it.said.splice(0), await it.undo()], [...before, [], [words('made.no.failed')], null]);
    // And an Undo that only half of it takes: both stay for another try.
    assert.equal(await it.press(play(1)), true);
    const after = [it.file(), it.saved()];
    it.app.plans.push('full');
    assert.equal(await it.undo(), false);
    assert.deepEqual([it.file(), it.saved()], after);
    assert.ok(await it.undo());
    assert.deepEqual([it.file(), it.saved()], before);
    it.disk.refuse.add('made.save');
    await quietly(async () => assert.equal(await it.press(play(1)), false));
    assert.deepEqual([it.file(), it.saved(), it.on(play(1))], [...before, []]);
    it.disk.refuse.delete('made.save');
    assert.equal(await it.press(play(1)), true);
  });

  test(`${host}: a few presses in any order, quickly one after the other: all undone is what was there, all redone what came of it`, async t => {
    for (let seed = 1; seed <= 6; seed++) {
      const random = randomFrom(seed * 2654435761 >>> 0), one = list => list[Math.floor(random() * list.length)], names = [play(1), play(2), play(3), 'idle:camouflage', 'does:text'];
      const it = await open(t, host, add(add(add(small(), 'idle', 1), 'dance', 2), 'idle', 3, { pick: true }), { saved: { [KEY]: offIn(play(1), play(2)) } }), before = [it.file(), it.saved()], expected = new Map();
      await Promise.all(Array.from({ length: 10 }, () => { const name = one(names), mode = one(MODES), to = random() < 0.7; expected.set(`${mode} ${name}`, to); return press(it.does, ID, mode, { name }, to); }));
      await settle();
      for (const [key, to] of expected) { const [mode, name] = key.split(' '); assert.equal(it.runtime.inspect.tickOf(ID, name, mode)?.on ?? false, to, `case ${seed}: ${key}`); }
      const after = [it.file(), it.saved()];
      let steps = 0;
      while (await it.undo()) steps++;
      assert.deepEqual([it.file(), it.saved()], before, `case ${seed}: undone`);
      for (; steps; steps--) assert.ok(await it.redo(), `case ${seed}`);
      assert.deepEqual([it.file(), it.saved()], after, `case ${seed}: redone`);
    }
  });
}

test('every row of a companion somebody made that has a switch has a name, also what isn’t picked', async t => {
  const it = await open(t, 'app', ['idle', 'dance', 'travel', 'fight'].reduce((all, as, i) => add(all, as, i + 1), small())), { does, all, place } = it.page, me = all[ID];
  const rows = withOwn({ does, place, me, byMode: true }, movesOf(does.runtime, me, [], { byMode: true })).groups.flatMap(group => group.rows), names = rows.map(row => tickOfRow(me.design, row));
  for (const name of [...[1, 2, 3, 4].map(play), 'idle:camouflage', 'travel:teleport']) assert.equal(names.filter(one => one === name).length, 1, name);
  rows.forEach((row, i) => { if (names[i] && (row.own || row.ready)) assert.equal(it.row(names[i]).kind, 'switch', `${row.id} ${names[i]}`); });
  assert.deepEqual(rows.filter((row, i) => row.ready && ['idle', 'travel'].includes(row.as) && !names[i]).map(row => row.ready.id), [], 'the general ways are on rows of their own');
});
