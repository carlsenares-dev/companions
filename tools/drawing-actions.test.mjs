import { world, stopAt, quietly, refusal } from './lib/skin-hosts.mjs';
import { A, C, ID, NAME, ROWS, small, put, sourceIn, designOf, withTinted, tinted, shade } from './lib/drawn-skins.mjs';
import { crossing, settle } from './lib/skin-windows.mjs';
import { flat, playId } from './lib/made-plays.mjs';
import { filesIn, draftIds } from './old-drawings/fixtures.mjs';
import { markOf, readDraft, skinWork, writeDraft, writeMade } from '../engine/made-file.js';
import { STRINGS } from '../ui/strings.js';
import { begun, changeColor, keepPlay, paint, pickMove, renamePlay } from '../maker/source.js';
import { drawingMarks } from '../maker/drawing-marks.js';
import assert from 'node:assert/strict';
import test from 'node:test';

const [walk, sleep, two, three] = [1, 2, 3, 4].map(playId);
const play = (as, id, name) => flat(as, as === 'walk' ? [ROWS, ROWS] : [ROWS], { name, id });
function sample() {
  let s = begun(small());
  for (const p of [play('walk', walk, 'Walk'), play('sleep', sleep, 'Sleep'), play('dance', two, 'Spin'), play('dance', three, 'Twirl')]) {
    s = keepPlay(s, { play: p, colors: s.colors }).source;
  }
  return s;
}
async function start(t, host, source = sample()) {
  const disk = world(host), win = await disk.open();
  t.after(() => { for (const w of [...disk.windows]) w.close(); });
  await put(win, source);
  await win.animations.ready;
  return { disk, win, source, page: win.animations };
}
const use = (win, source, id = ID) => win.drafts.use(id, { source, design: designOf(source), name: NAME });
async function keep(win, source) {
  const answer = win.drafts.keep(ID, source, NAME);
  await win.drafts.flush();
  assert.equal((await answer).became, 'kept');
}
const stroke = s => paint(s, 'front', [[0, 0]], '#cc1234');
const saved = disk => readDraft(disk.drafts().get(ID));

for (const host of ['app', 'preview']) {
  test(host + ' presses queue on their own changes, never on a change the person did not see', async t => {
    const { page, disk } = await start(t, host), other = await disk.open(), seen = page.list(ID);
    await other.animations.ready;
    await other.animations.rename(ID, sleep, 'Nap');
    const answers = await Promise.all([page.rename(ID, walk, 'Step', seen), page.rename(ID, walk, 'Run', seen),
      page.rename(ID, sleep, 'Snooze', seen), page.turn(ID, two, false, seen), page.turn(ID, three, false, seen)]);
    assert.deepEqual(answers.map(one => one.refused?.code ?? one.id), [walk, walk, 'changed', two, three]);
    assert.deepEqual(sourceIn(disk).plays.map(p => p.name), ['Run', 'Nap', 'Spin', 'Twirl']);
    assert.deepEqual(sourceIn(disk).picks.dance, []);
    const empty = page.list(ID);
    await page.pick(ID, 'dance', null);
    assert.ok(!Object.hasOwn(sourceIn(disk).picks, 'dance'));
    assert.equal((await page.turn(ID, two, true, empty)).refused.code, 'changed');
    await Promise.all([page.turn(ID, two, true), page.turn(ID, three, true)]);
    await page.order(ID, 'dance', [three, two]);
    assert.deepEqual(sourceIn(disk).picks.dance, [three, two]);
    const copy = await page.copy(ID, walk, 'More');
    assert.equal(copy.on, false);
    await page.pick(ID, 'walk', copy.id);
    assert.equal(sourceIn(disk).picks.walk, copy.id);
  });

  test(host + ' bad page requests and absent companions leave the files alone', async t => {
    const { disk, page } = await start(t, host), before = disk.made().get(ID);
    for (const owner of [playId(77), undefined, null, {}, 'constructor']) {
      for (const [action, ...args] of [['copy', walk], ['pointer', true], ['order', 'dance', [three, two]],
        ['rename', sleep, 'Nap'], ['remove', sleep], ['restore', {}], ['pick', 'sleep', sleep], ['turn', two, false]]) {
        assert.ok((await page[action](owner, ...args)).refused, action);
      }
    }
    for (const [action, ...args] of [['pointer', {}], ['copy', sleep, {}], ['turn', two, null], ['pick', 'unknown', null],
      ['restore', { for: ID }], ['order', 'dance', 'wrong'], ['rename', sleep, {}], ['remove', sleep, null]]) {
      assert.ok((await page[action](ID, ...args)).refused, action);
    }
    const broken = { play: { id: walk, pictures: [null] }, colors: {}, limbs: {} };
    assert.equal(page.byItself(ID, broken).why, 'gone');
    assert.equal(disk.made().get(ID), before);
  });

  test(host + ' a ready move has its place among the choices', async t => {
    const { disk, page } = await start(t, host);
    const press = await page.turn(ID, 'peekaboo', false, { as: 'idle', ...page.list(ID) });
    assert.equal(press.on, false);
    assert.deepEqual(sourceIn(disk).picks.idle, ['topple', 'colorcycle']);
    assert.equal((await page.pick(ID, 'sleep', 'liedown')).id, 'liedown');
    assert.equal(sourceIn(disk).picks.sleep, 'liedown');
    assert.equal((await page.order(ID, 'idle', ['colorcycle', 'topple'])).id, ID);
    assert.deepEqual(sourceIn(disk).picks.idle, ['colorcycle', 'topple']);
  });

  test(host + ' deletion checks every choice and returns the colors, connections and position', async t => {
    const s = sample(), ch = 'Z';
    const extra = play('sleep', sleep, 'Sleep');
    extra.pictures[0].art = ROWS.map(row => row.replaceAll(A, ch));
    const withColor = keepPlay(s, { play: extra, colors: { ...s.colors, [ch]: '#123456' }, follows: { [ch]: 'arms' } }).source;
    const source = { ...withColor, picks: { ...s.picks, walk: sleep } };
    const { disk, page } = await start(t, host, source), seen = page.list(ID);
    const removed = await page.remove(ID, sleep, seen);
    assert.equal(sourceIn(disk).picks.walk, undefined);
    assert.equal(sourceIn(disk).picks.sleep, undefined);
    assert.equal((await page.restore(ID, removed.undo)).id, sleep);
    assert.deepEqual(sourceIn(disk), source);
    await page.pick(ID, 'walk', walk);
    assert.equal((await page.remove(ID, sleep, seen)).refused.code, 'changed');
    const { undo } = await page.remove(ID, sleep);
    const other = await page.copy(ID, walk, 'New');
    await page.pick(ID, 'walk', other.id);
    const back = await page.restore(ID, undo);
    assert.equal(back.id, sleep);
    assert.equal((await page.restore(ID, undo)).id, sleep);
    await page.rename(ID, sleep, 'Rest');
    const beside = await page.restore(ID, undo);
    assert.notEqual(beside.id, sleep);
    assert.equal(beside.on, false);
    assert.ok(beside.text);
    assert.equal(sourceIn(disk).picks.walk, other.id);
  });

  test(host + ' changed list brings a deleted animation back switched off', async t => {
    const { disk, page } = await start(t, host);
    const { undo } = await page.remove(ID, two);
    await page.turn(ID, three, false);
    const answer = await page.restore(ID, undo);
    assert.ok(answer.text);
    assert.equal(answer.on, false);
    assert.deepEqual(sourceIn(disk).picks.dance, []);
  });

  test(host + ' a body uses the page again after another stroke, even across a restart', async t => {
    const { disk, win, page, source } = await start(t, host);
    await win.drafts.open(ID);
    const first = stroke(source);
    await page.rename(ID, sleep, 'Nap');
    await keep(win, first);
    assert.equal(JSON.parse(disk.drafts().get(ID)).version, 2);
    assert.equal(saved(disk).touched, false);
    assert.equal((await use(win, first)).became, 'kept');
    assert.equal(sourceIn(disk).plays[1].name, 'Nap');
    assert.equal(disk.drafts().size, 0);
    const second = changeColor(first, C, '#ff1122');
    await keep(win, second);
    assert.equal(saved(disk).acts, drawingMarks(source).acts);
    assert.equal(saved(disk).body, drawingMarks(sourceIn(disk)).body);
    assert.equal((await use(win, second)).became, 'kept');
    assert.equal(sourceIn(disk).plays[1].name, 'Nap');
    await keep(win, first);
    const again = await disk.restart(), opened = await again.drafts.open(ID);
    assert.equal((await use(again, opened.source)).became, 'kept');
    assert.equal(sourceIn(disk).plays[1].name, 'Nap');
    assert.equal(sourceIn(disk).colors[C], source.colors[C]);
  });

  test(host + ' the tab changes Walk and the page Sleep, even Undo leaves the word', async t => {
    for (const undo of [false, true]) {
      const { disk, win, page, source } = await start(t, host);
      await win.drafts.open(ID);
      const body = stroke(source), tab = renamePlay(body, walk, 'Run');
      win.drafts.keep(ID, tab, NAME);
      await keep(win, undo ? body : tab);
      assert.equal(saved(disk).touched, true);
      await page.rename(ID, sleep, 'Nap');
      const next = await disk.restart(), opened = await next.drafts.open(ID);
      const answer = await use(next, opened.source);
      assert.equal(answer.became, 'as-new');
      assert.equal(answer.text, STRINGS['made.draft.bothChanged']);
      assert.equal(sourceIn(disk).plays[1].name, 'Nap');
      assert.deepEqual(sourceIn(disk, answer.id), undo ? body : tab);
    }
  });

  test(host + ' unchanged page takes the exact drawing and clears touched', async t => {
    const { disk, win, source } = await start(t, host);
    await win.drafts.open(ID);
    const tab = pickMove(source, 'walk', null);
    assert.equal((await use(win, tab)).became, 'kept');
    const design = { ...designOf(tab), id: ID };
    assert.equal(disk.made().get(ID), writeMade({ design, source: tab, built: true }));
    await keep(win, stroke(tab));
    assert.equal(saved(disk).touched, false);
    assert.equal(saved(disk).acts, drawingMarks(tab).acts);
  });

  test(host + ' a body and an animation used together both survive a retry', async t => {
    for (const bodyFirst of [true, false]) {
      const { disk, win, source } = await start(t, host), other = await disk.open();
      await win.drafts.open(ID);
      await other.animations.open(ID, { animation: sleep });
      const body = () => use(win, stroke(source));
      const animation = () => other.animations.use(ID, sleep, { play: source.plays[1], colors: source.colors, follows: {}, name: 'Nap' });
      const answers = await crossing(bodyFirst ? win : other, bodyFirst ? body : animation, 'made.save', bodyFirst ? animation : body);
      assert.deepEqual(answers.map(a => a.became), ['kept', 'kept']);
      assert.equal(sourceIn(disk).plays[1].name, 'Nap');
      assert.deepEqual(sourceIn(disk).front, stroke(source).front);
      assert.equal(disk.drafts().size, 0);
    }
  });

  test(host + ' full disk and each interrupted write while joining', async t => {
    for (const how of ['never', 'lost', 'refused']) for (let at = 0; at < 3; at++) {
      const { disk, win, page, source } = await start(t, host);
      await win.drafts.open(ID);
      await keep(win, stroke(source));
      await page.remove(ID, sleep);
      const next = changeColor(stroke(source), C, '#123456');
      stopAt(win, at, how);
      await quietly(async () => { void use(win, next); await settle(30); });
      await disk.restart();
      await settle(20);
      const current = sourceIn(disk);
      assert.ok(!current.plays.some(one => one.id === sleep));
      assert.ok(current.colors[C] === '#123456' || saved(disk).source.front.art[0] === next.front.art[0]);
      if (current.colors[C] === '#123456') assert.equal(disk.drafts().size, 0);
    }
  });

  test(host + ' a join keeps the current skins even if a skin changed during the write', async t => {
    const { disk, win, source, page } = await start(t, host), other = await disk.open();
    await win.drafts.open(ID);
    await page.rename(ID, sleep, 'Nap');
    const skin = playId(14);
    const [result, added] = await crossing(win, () => use(win, stroke(source)), 'made.save',
      () => other.made.changeSkins(ID, s => withTinted(s, [skin, 112233])));
    assert.equal(added.id, ID);
    assert.equal(result.became, 'kept');
    assert.equal(sourceIn(disk).skins[0].id, skin);
    assert.equal(sourceIn(disk).plays[1].name, 'Nap');
    await other.made.changeSkins(ID, s => { const { skins, ...rest } = s; return rest; });
    assert.equal((await use(win, source)).became, 'kept');
    assert.equal(sourceIn(disk).skins, undefined);
    assert.equal(sourceIn(disk).plays[1].name, 'Nap');
  });

  test(host + ' a later stroke gets the new body mark and the original animation mark', async t => {
    const { disk, win, page, source } = await start(t, host);
    await win.drafts.open(ID);
    await page.remove(ID, sleep);
    const first = stroke(source), after = changeColor(first, C, '#345678');
    const [answer] = await crossing(win, () => use(win, first), 'made.save', () => keep(win, after));
    assert.equal(answer.id, ID);
    await win.drafts.flush();
    assert.equal(saved(disk).body, drawingMarks(first).body);
    assert.equal(saved(disk).acts, drawingMarks(source).acts);
    const next = await disk.restart();
    const opened = await next.drafts.open(ID);
    assert.equal((await use(next, opened.source)).became, 'kept');
    assert.equal(sourceIn(disk).colors[C], '#345678');
    assert.ok(!sourceIn(disk).plays.some(p => p.id === sleep));
  });

  test(host + ' the only copy of a skin color is in the draft: that stays with “Use it”, through a late stroke and a start, and becomes a drawing of its own', async t => {
    for (const change of [false, true]) {
      const base = sample(), skin = playId(17), mine = withTinted(base, [skin, 12]);
      const { disk, win } = await start(t, host, withTinted(base, [skin, 11]));
      await win.host.drafts.save(ID, writeDraft({ name: NAME, source: mine }), 0);
      const next = await disk.restart(), opened = await next.drafts.open(ID), other = await disk.open();
      await other.animations.ready;
      const asked = [];
      next.hook = (go, what) => { asked.push(what); return go(); };
      assert.equal((await use(next, opened.source)).became, 'kept');
      const colors = () => [shade(saved(disk).source.skins[0]), shade(sourceIn(disk).skins[0])];
      assert.deepEqual([colors(), asked.includes('drafts.remove')], [[12, 11], false]);
      // Used again, and drawn on while that goes on.
      const using = use(next, opened.source);
      next.drafts.keep(ID, stroke(mine), NAME);
      assert.equal((await using).became, 'kept');
      if (change) await other.animations.rename(ID, sleep, 'Nap');
      await next.drafts.flush();
      assert.deepEqual([colors(), saved(disk).source.colors[saved(disk).source.front.art[0][0]]], [[12, 11], '#cc1234']);
      const last = await disk.restart();
      assert.deepEqual(last.drafts.all().map(({ id }) => id), [ID]);
      const left = await last.drafts.open(ID);
      const own = await use(last, left.source);
      assert.equal(own.became, 'as-new');
      assert.equal(shade(sourceIn(disk, own.id).skins[0]), 12);
      assert.equal(shade(sourceIn(disk).skins[0]), 11);
      if (change) assert.equal(sourceIn(disk).plays[1].name, 'Nap');
    }
  });

  test(host + ' a first use with animations remembers the drawing that now owns the skins', async t => {
    const disk = world(host), win = await disk.open(), source = sample(), skin = playId(17);
    t.after(() => win.close());
    await put(win, withTinted(source, [skin, 11]), { isNew: true });
    disk.refuse.add('drafts.remove');
    assert.equal((await use(win, source)).became, 'kept');
    disk.refuse.clear();
    await win.made.changeSkins(ID, () => withTinted(source, [skin, 12]));
    await keep(win, stroke(source));
    assert.equal(saved(disk).was, markOf(source));
    assert.equal(shade(saved(disk).source.skins[0]), 12);
    assert.equal((await use(win, stroke(source))).became, 'kept');
  });

  test(host + ' a joined write that could neither be shown nor rolled back is the next starting point', async t => {
    const { disk, win, source, page } = await start(t, host);
    await win.drafts.open(ID);
    await page.rename(ID, sleep, 'Nap');
    const first = stroke(source);
    let writes = 0;
    win.runtime.refuses.add('Moss');
    win.hook = (go, name) => {
      if (name === 'made.save' && ++writes > 1) throw refusal('write-failed');
      return go();
    };
    const half = await quietly(() => win.drafts.use(ID, { name: 'Moss', source: first, design: designOf(first, 'Moss') }));
    assert.equal(half.refused?.code, 'half');
    win.runtime.refuses.clear();
    win.hook = null;
    assert.equal((await use(win, changeColor(first, C, '#123456'))).id, ID);
    assert.equal(disk.made().size, 1);
    assert.equal(sourceIn(disk).plays[1].name, 'Nap');
  });

  test(host + ' a later stroke follows the separate drawing after both places changed', async t => {
    const { disk, win, page, source } = await start(t, host);
    await win.drafts.open(ID);
    await page.rename(ID, sleep, 'Nap');
    const mine = renamePlay(source, walk, 'Jog');
    const [answer] = await crossing(win, () => use(win, mine), 'made.save', () => keep(win, stroke(mine)));
    await win.drafts.flush();
    assert.equal(answer.became, 'as-new');
    assert.deepEqual([...disk.drafts().keys()], [answer.id]);
    assert.equal(readDraft(disk.drafts().get(answer.id)).source.plays[0].name, 'Jog');
  });

  test(host + ' a rename after the joined write wins while its answer is pending, and the draft with the other name stays in the list', async t => {
    const { disk, win, page, source } = await start(t, host), other = await disk.open();
    await win.drafts.open(ID);
    await page.rename(ID, sleep, 'Nap');
    win.hook = async (go, what) => {
      const answer = await go();
      if (what === 'made.save') await other.made.change(ID, { name: 'Stone' });
      return answer;
    };
    const body = stroke(source);
    await win.drafts.use(ID, { name: 'River', source: body, design: designOf(body, 'River') });
    assert.equal(win.made.drawing(ID).name, 'Stone');
    assert.equal(sourceIn(disk).plays[1].name, 'Nap');
    for (const isLater of [false, true]) {
      const window = isLater ? await disk.restart() : win;
      assert.deepEqual([window.drafts.all().map(({ id, name }) => [id, name]), window.made.drawing(ID).name], [[[ID, 'River']], 'Stone']);
    }
  });

  test(host + ' a skin can be painted while its companion and animation draft are away', async t => {
    const { disk, win, source } = await start(t, host), skin = playId(17), file = playId(18);
    await win.host.drafts.save(file, writeDraft({ name: 'Sun', source: skinWork({ for: ID, skin: tinted(source, 1, skin) }) }), 0);
    await win.skins.open(ID, { skin });
    await win.animations.open(ID, { animation: sleep });
    win.animations.keep(ID, sleep, { play: source.plays[1], colors: source.colors, follows: {} }, 'Nap');
    await win.drafts.flush();
    const other = await disk.open(), gone = await other.drafts.remove(ID);
    const kept = win.skins.keep(ID, skin, tinted(source, 2, skin), 'Sun');
    await win.drafts.flush();
    assert.equal((await kept).became, 'kept');
    await other.drafts.restore(ID, gone.rev);
    assert.equal(shade(readDraft(disk.drafts().get(file)).source.skin), 2);
    assert.equal(disk.drafts().size, 2);
  });

  test(host + ' Undo to the opening leaves no file, but the next stroke remembers the tab', async t => {
    const { disk, win, source } = await start(t, host);
    await win.drafts.open(ID);
    win.drafts.keep(ID, renamePlay(source, walk, 'Jog'), NAME);
    await keep(win, source);
    const other = await disk.open();
    assert.equal((await other.drafts.open(ID)).from, 'companion');
    assert.equal(disk.drafts().size, 0);
    await keep(win, stroke(source));
    assert.ok(saved(disk).touched);
    await other.animations.rename(ID, sleep, 'Nap');
    assert.equal((await use(win, stroke(source))).became, 'as-new');
    assert.equal(sourceIn(disk).plays[1].name, 'Nap');
  });

  test(host + ' the pointer wish and switch follow the last press', async t => {
    const { disk, win, page } = await start(t, host);
    const answers = await Promise.all([page.pointer(ID, true), page.pointer(ID, false)]);
    assert.deepEqual(answers.map(a => a.id), [ID, ID]);
    assert.equal(sourceIn(disk).pointerOn, undefined);
    assert.equal(win.runtime.getCompanion(ID).does.pointer, false);
    const seen = page.list(ID);
    win.runtime.setCompanion(ID, { does: { pointer: true } });
    await settle();
    assert.equal((await page.pointer(ID, false, seen)).refused.code, 'changed');
  });

  test(host + ' design-only work blocks a rebuild', async t => {
    const { disk, win, page, source } = await start(t, host);
    const text = writeMade({ design: { ...designOf(source), id: ID }, source: small() });
    await win.host.save(ID, text, win.made.drawing(ID).kept.rev);
    await settle();
    assert.equal((await page.pointer(ID, true)).refused.code, 'only-there');
    assert.equal(disk.made().get(ID), text);
  });

  test(host + ' a legacy drawing gets no guessed marks', async t => {
    const name = 'unfinished-with-companion', id = draftIds[name];
    const { window, disk } = await filesIn(t, host, { kept: ['legs'], drafts: [name] });
    const opened = await window.drafts.open(id);
    assert.equal(opened.from, 'draft');
    const next = stroke(opened.source);
    window.drafts.keep(id, next, NAME);
    await window.drafts.flush();
    assert.equal(readDraft(disk.drafts().get(id)).body, undefined);
    await window.made.changeActs(id, s => ({ source: { ...s, pointerOn: true } }));
    assert.equal((await use(window, next, id)).became, 'as-new');
  });
}
