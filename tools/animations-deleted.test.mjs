// The last kept animation and its unfinished changes have independent lives.
import { quietly, stopAt, world } from './lib/skin-hosts.mjs';
import { crossing, settle } from './lib/skin-windows.mjs';
import { C, ID, LETTERS, NAME, ROWS, put, small, sourceIn, tinted } from './lib/drawn-skins.mjs';
import { flat, given, playId } from './lib/made-plays.mjs';
import { begun, changeColor, keepPlay, paint } from '../maker/source.js';
import { drawingMarks } from '../maker/drawing-marks.js';
import { readDraft, skinWork, writeDraft } from '../engine/made-file.js';
import assert from 'node:assert/strict';
import test from 'node:test';

const nap = playId(1), spin = playId(2);
const data = (id = nap, name = 'Nap', as = 'sleep', art = ROWS) =>
  ({ play: flat(as, [art], { name, id }), name, colors: small().colors, follows: {} });
const work = data(nap, 'Later', 'sleep', [...ROWS].reverse());
const base = begun(given(small(), data(), data(spin, 'Spin', 'dance')));
const plays = disk => sourceIn(disk).plays ?? [];
const names = disk => plays(disk).map(p => p.name);
const remove = (win, id = nap) => win.animations.remove(ID, id, win.animations.list(ID));
const undo = (win, gone) => win.animations.restore(ID, gone.undo);
const rows = async win => (await win.drafts.deleted()).rows;
const bring = (win, row) => win.drafts.restoreDeleted(row);
const ok = answer => { assert.ok(answer.id && !answer.refused, JSON.stringify(answer)); return answer; };
const save = (win, value) => win.animations.keep(ID, value.play.id, value, value.name);
const use = (win, value) => win.animations.use(ID, value.play.id, value);
async function keep(win, value) {
  const saved = save(win, value);
  await win.drafts.flush();
  ok(await saved);
}
async function start(t, host, initial = base) {
  const disk = world(host), win = await disk.open();
  t.after(() => { for (const w of [...disk.windows]) w.close(); });
  await put(win, initial);
  await win.animations.ready;
  return { disk, win };
}
async function restart(disk) {
  const win = await disk.restart();
  await win.animations.ready;
  await settle();
  return win;
}
async function stopped(win, at, run) {
  const asked = stopAt(win, at, 'lost');
  void run();
  await settle(35);
  assert.equal(asked.length, at + 1, JSON.stringify(asked));
  return asked[at];
}
async function check(disk, win, here, changes) {
  const list = await rows(win), copies = list.filter(r => r.source?.deleted);
  assert.equal(copies.length, here ? 0 : 1);
  assert.deepEqual(names(disk).sort(), here ? ['Nap', 'Spin'] : ['Spin']);
  assert.deepEqual((here ? plays(disk).find(p => p.id === nap) : copies[0].source.play), data().play);
  assert.deepEqual(plays(disk).find(p => p.id === spin), data(spin, 'Spin', 'dance').play);
  const edits = files => files.filter(f => !f.source.deleted).map(f => f.source.play);
  assert.deepEqual(edits([...disk.drafts().values()].map(readDraft)), changes === 'live' ? [work.play] : [], 'live drafts');
  assert.deepEqual(edits(list), changes === 'deleted' ? [work.play] : [], 'Recently deleted');
  assert.ok(!win.drafts.unfinished().some(one => one.name === 'Nap'));
  if (!here) {
    const [row] = copies;
    assert.deepEqual([row.id, row.for, row.kind, row.name], [nap, ID, 'companion-animation', 'Nap']);
    assert.ok(win.animations.byItself(ID, row.source).design);
  }
}

for (const host of ['app', 'preview']) {
  const run = (name, body) => test(host + ' ' + name, body);
  const writes = {
    delete: ['drafts.save', 'drafts.remove', 'made.save', 'drafts.remove'],
    restore: ['drafts.restore', 'drafts.save', 'made.save', 'drafts.remove'],
  };
  for (const [action, steps] of Object.entries(writes)) for (const how of ['stop', 'full']) {
    run(action + (how === 'stop' ? ' stopped after' : ' with a full disk at') + ' each write', async t => {
      for (const [at, step] of steps.entries()) {
        const { win, disk } = await start(t, host);
        ok(await win.animations.open(ID, { animation: nap }));
        await keep(win, work);
        const deleting = action === 'delete';
        if (!deleting) ok(await remove(win));
        const row = (await rows(win)).find(r => r.source.deleted);
        const press = () => deleting ? remove(win) : bring(win, row);
        const here = deleting ? at < (how === 'full' ? 3 : 2) : at >= (how === 'full' ? 3 : 2);
        const changes = deleting && (how === 'full' || at < 3) ? 'live' : 'deleted';
        if (how === 'stop') assert.equal(await stopped(win, at, press), step);
        else {
          const asked = stopAt(win, at, 'refused');
          const answer = await quietly(press);
          assert.equal(asked[at], step);
          if (deleting !== here) ok(answer);
          else assert.ok(answer.refused);
          await check(disk, win, here, changes);
        }
        for (let i = 0; i < 2; i++) {
          const next = await restart(disk);
          await check(disk, next, here, changes);
          assert.ok(![...disk.drafts().values()].some(text => readDraft(text).source.deleted));
          if (!deleting && here) assert.equal(sourceIn(disk).picks.sleep, undefined);
        }
      }
    });
  }

  for (const first of ['undo', 'row']) run(first + ' first, then both buttons in both windows', async t => {
    const { win, disk } = await start(t, host), other = await disk.open();
    const gone = ok(await remove(win)), [row] = await rows(other);
    const buttons = [() => undo(win, gone), () => bring(other, row), () => undo(other, gone), () => bring(win, row)];
    const answer = ok(await buttons[first === 'undo' ? 0 : 1]());
    assert.equal(answer.id, nap);
    assert.equal(answer.on, first === 'undo');
    if (first === 'row') assert.match(answer.text, /switched off/);
    const before = disk.made().get(ID);
    for (const w of [win, other]) w.asked.length = 0;
    for (const press of buttons) assert.equal(ok(await press()).id, nap);
    for (const w of [win, other]) assert.ok(!w.asked.some(([what]) => /\.(save|remove|restore)$/.test(what)));
    assert.equal(disk.made().get(ID), before);
    if (first === 'undo') assert.deepEqual(sourceIn(disk), base);
    else assert.deepEqual(names(disk), ['Spin', 'Nap']);
    await check(disk, await restart(disk), true);
  });

  for (const first of ['undo', 'row', 'both']) run(first + ' races a second return', async t => {
    const { win, disk } = await start(t, host), other = await disk.open();
    const gone = ok(await remove(win)), [row] = await rows(win);
    const [left, right] = await crossing(win, () => first === 'undo' ? undo(win, gone) : bring(win, row),
      'made.save', () => first === 'row' ? undo(other, gone) : bring(other, row));
    assert.equal(ok(left).id, nap);
    if (first !== 'both') assert.equal(ok(right).id, nap);
    await check(disk, await restart(disk), true);
  });

  for (const first of ['undo', 'row']) run(first + ' followed by a change and another deletion', async t => {
    const { win, disk } = await start(t, host);
    const gone = ok(await remove(win)), [row] = await rows(win);
    ok(await (first === 'undo' ? undo(win, gone) : bring(win, row)));
    ok(await win.animations.rename(ID, nap, 'New'));
    ok(await remove(win));
    const expected = first === 'undo' ? ['New', 'Nap'] : ['New'];
    assert.deepEqual((await rows(win)).map(r => r.name), expected);
    assert.deepEqual((await rows(await restart(disk))).map(r => r.name), expected);
  });

  for (const first of ['undo', 'row']) run('occupied id, ' + first + ' first', async t => {
    const { win, disk } = await start(t, host), other = await disk.open();
    const gone = ok(await remove(win));
    ok(await undo(win, gone));
    ok(await win.animations.rename(ID, nap, 'New'));
    const [row] = await rows(other);
    const buttons = [() => undo(win, gone), () => bring(other, row)];
    if (first === 'row') buttons.reverse();
    const answer = ok(await buttons[0]());
    assert.notEqual(answer.id, nap);
    assert.equal(answer.on, false);
    assert.equal(ok(await buttons[1]()).id, answer.id);
    assert.deepEqual(names(disk).sort(), ['Nap', 'New', 'Spin']);
    assert.equal((await rows(await restart(disk))).length, 0);
  });

  for (const order of ['changes first', 'kept first', 'changes alone', 'choice changed']) run(order + ' from two independent rows', async t => {
    const { win, disk } = await start(t, host);
    if (order !== 'choice changed') await win.animations.pick(ID, 'sleep', null);
    ok(await win.animations.open(ID, { animation: nap }));
    const last = save(win, work);
    ok(await remove(win));
    ok(await last);
    const next = await restart(disk);
    await check(disk, next, false, 'deleted');
    const list = await rows(next), changes = list.find(r => !r.source.deleted), kept = list.find(r => r.source.deleted);
    if (order === 'kept first') ok(await bring(next, kept));
    ok(await bring(next, changes));
    if (order === 'changes first' || order === 'choice changed') ok(await bring(next, kept));
    assert.equal((await next.animations.open(ID, { animation: nap })).from, 'draft');
    assert.equal(next.animations.list(ID).animations.find(p => p.id === nap)?.draft, order === 'changes alone' ? undefined : true);
    const used = ok(await use(next, work));
    // The list brings a picture back switched off. Use chooses that same picture again.
    const joins = order !== 'changes alone';
    assert.equal(used.on, joins);
    assert.equal(used.id === nap, joins);
    assert.deepEqual(names(disk), ['Spin', 'Later']);
    assert.deepEqual(plays(disk).at(-1).pictures, work.play.pictures);
    assert.equal((await rows(next)).length, order === 'changes alone' ? 1 : 0);
  });

  const changes = {
    rename: w => w.animations.rename(ID, nap, 'New'),
    pick: w => w.animations.pick(ID, 'sleep', null),
    draw: w => keep(w, work),
    use: w => use(w, work),
    delete: w => remove(w),
  };
  for (const [action, change] of Object.entries(changes)) run('another window during deletion can ' + action, async t => {
    const { win, disk } = await start(t, host), other = await disk.open();
    ok(await other.animations.open(ID, { animation: nap }));
    const [answer, changed] = await crossing(win, () => remove(win), 'made.save', async () => {
      assert.equal(other.animations.list(ID).animations[0].draft, false);
      assert.equal(other.drafts.unfinished().length, 0);
      return change(other);
    });
    if (action === 'pick') assert.deepEqual(changed, { id: null, undo: changed.undo });
    else if (action !== 'draw') ok(changed);
    if (action === 'draw') ok(answer);
    else assert.equal(answer.refused.code, 'changed');
    const next = await restart(disk);
    if (action === 'delete' || action === 'draw') await check(disk, next, false, action === 'draw' && 'live');
    else {
      assert.deepEqual(names(disk), [({ use: 'Later', rename: 'New', pick: 'Nap' })[action], 'Spin']);
      assert.deepEqual(plays(disk)[0].pictures, (action === 'use' ? work : data()).play.pictures);
      assert.deepEqual(await rows(next), []);
    }
  });

  run('the temporary copy never opens, even while the discard is under way', async t => {
    const { win, disk } = await start(t, host), other = await disk.open();
    await other.animations.ready;
    const [answer] = await crossing(win, () => remove(win), 'drafts.remove', async () => {
      assert.equal(readDraft([...disk.drafts().values()][0]).source.deleted, true);
      assert.deepEqual(other.drafts.unfinished(), []);
      assert.equal(other.animations.asItIs(ID, nap).unfinished, null);
      assert.equal((await other.animations.open(ID, { animation: nap })).from, 'kept');
      await keep(other, work);
    });
    ok(answer);
    await check(disk, win, false, 'deleted');
    assert.deepEqual((await rows(win)).map(r => r.name).sort(), ['Later', 'Nap']);
    await keep(other, data(nap, 'Newest'));
    assert.equal(disk.drafts().size, 1);
    assert.equal(readDraft([...disk.drafts().values()][0]).source.play.name, 'Newest');
    const next = await restart(disk);
    assert.deepEqual(names(disk), ['Spin']);
    assert.deepEqual((await rows(next)).map(r => r.name).sort(), ['Later', 'Nap']);
  });

  run('the last stroke must be kept before Delete', async t => {
    const { win, disk } = await start(t, host);
    ok(await win.animations.open(ID, { animation: nap }));
    const stroke = save(win, work);
    disk.refuse.add('drafts.save');
    assert.ok((await remove(win)).refused);
    assert.ok((await stroke).refused);
    assert.equal(win.animations.unsent().length, 1);
    assert.deepEqual(sourceIn(disk), base);
    disk.refuse.clear();
    ok(await remove(win));
    await check(disk, await restart(disk), false, 'deleted');
  });

  for (const reason of ['full', 'rename']) run('unfinished changes stay live on refusal by ' + reason, async t => {
    const { win, disk } = await start(t, host), other = await disk.open();
    ok(await win.animations.open(ID, { animation: nap }));
    await keep(win, work);
    const before = new Map(disk.drafts());
    if (reason === 'full') {
      disk.refuse.add('made.save');
      assert.ok((await quietly(() => remove(win))).refused);
    } else {
      const [answer, renamed] = await crossing(win, () => remove(win), 'made.save', () => other.animations.rename(ID, nap, 'New'));
      ok(renamed);
      assert.equal(answer.refused.code, 'changed');
    }
    assert.deepEqual(disk.drafts(), before, 'live drafts');
    assert.deepEqual(await rows(await restart(disk)), []);
  });

  for (const fails of [false, true]) run('undo also returns the edits when discard fails: ' + fails, async t => {
    const { win, disk } = await start(t, host);
    ok(await win.animations.open(ID, { animation: nap }));
    await keep(win, work);
    if (fails) stopAt(win, 3, 'refused');
    const gone = ok(await remove(win));
    await check(disk, win, false, fails ? 'live' : 'deleted');
    ok(await undo(win, gone));
    await check(disk, await restart(disk), true, 'live');
  });

  run('a stale for good offer cannot delete the new animation', async t => {
    const { win, disk } = await start(t, host);
    const was = win.animations.asItIs(ID, nap);
    disk.refuse.add('drafts.save');
    const failed = await remove(win);
    assert.equal(failed.refused.code, 'no-undo');
    assert.deepEqual(sourceIn(disk), base);
    ok(await win.animations.rename(ID, nap, 'Other'));
    assert.equal((await failed.forGood()).refused.code, 'changed');
    assert.equal((await win.animations.removeForGood(ID, nap, was)).refused.code, 'changed');
    assert.equal(ok(await (await remove(win)).forGood()).permanent, true);
    assert.deepEqual(names(disk), ['Spin']);
    assert.deepEqual(await rows(win), []);
  });

  run('fifty drafts leave no room for deletion or return', async t => {
    const { win, disk } = await start(t, host);
    ok(await remove(win));
    const [row] = await rows(win);
    for (let i = 0; i < 50; i++) await win.host.drafts.save(playId(100 + i), writeDraft({ source: small() }), 0);
    const { refused } = await bring(win, row);
    assert.equal(refused.code, 'too-many');
    assert.match(refused.text, /50 unfinished.*try again/);
    const failed = await remove(win, spin);
    assert.equal(failed.refused.code, 'no-undo');
    assert.deepEqual(names(disk), ['Spin']);
    assert.equal((await rows(win))[0].id, nap);
    assert.equal(ok(await failed.forGood()).permanent, true);
    assert.deepEqual(names(disk), []);
    assert.equal(disk.drafts().size, 50);
  });

  run('no room in the companion leaves the animation in the list', async t => {
    const { win, disk } = await start(t, host);
    ok(await remove(win));
    const [row] = await rows(win);
    for (let i = 1; i < 16; i++) ok(await win.animations.copy(ID, spin, 'Dance ' + i));
    assert.ok((await bring(win, row)).refused);
    assert.equal(plays(disk).length, 16);
    assert.equal(disk.drafts().size, 0);
    assert.deepEqual((await rows(await restart(disk))).map(r => r.name), ['Nap']);
  });

  run('only the newest identical deletion is listed', async t => {
    const { win, disk } = await start(t, host);
    const first = ok(await remove(win));
    ok(await undo(win, first));
    const last = ok(await remove(win));
    const next = await restart(disk);
    const list = await rows(next);
    assert.equal(list.length, 1);
    assert.equal(list[0].draft.id, last.undo.beside);
    ok(await bring(next, list[0]));
    await check(disk, next, true);
  });

  for (const action of ['use', 'switch', 'rename', 'delete', 'use and switch before restart']) run('unnamed colors survive another animation’s ' + action, async t => {
    const [ink, extra] = LETTERS.slice(4), body = small();
    // Two adjacent squares follow C, one by a link and the other directly.
    const linked = { ...data(nap, 'Nap', 'sleep', ROWS.map(row => row.replace(C, ink))),
      colors: { ...body.colors, [ink]: body.colors[C] }, follows: { [ink]: C } };
    const dance = { ...data(spin, 'Spin', 'dance', ROWS.map(row => row.replaceAll(C, extra))),
      colors: { ...body.colors, [extra]: '#aabbcc' } };
    const { win, disk } = await start(t, host, given(body, linked, dance)), other = await disk.open();
    await other.animations.ready;
    const { editor } = ok(await win.animations.open(ID, { animation: nap }));
    const [picture] = editor.play.pictures;
    editor.play = { ...editor.play, pictures: [{ ...picture, art: picture.art.map(row => row.slice(0, -1) + '.') }] };
    await keep(win, editor);
    const mark = drawingMarks(body).body;
    const checkBody = () => assert.equal(drawingMarks(sourceIn(disk)).body, mark);
    checkBody();
    const draft = readDraft([...disk.drafts().values()][0]).source;
    if (action.startsWith('use')) {
      ok(await other.animations.open(ID, { animation: spin }));
      ok(await use(other, data(spin, 'Spin', 'dance')));
      assert.equal(sourceIn(disk).colors[extra], undefined);
      checkBody();
    }
    if (action.includes('switch')) ok(await other.animations.turn(ID, spin, false));
    if (action === 'rename') ok(await other.animations.rename(ID, spin, 'Twirl'));
    if (action === 'delete') {
      ok(await remove(other, spin));
      assert.equal(sourceIn(disk).colors[extra], undefined);
    }
    checkBody();
    const before = sourceIn(disk), page = action.endsWith('restart') ? await restart(disk) : win;
    const out = page === win ? editor : ok(await page.animations.open(ID, { animation: nap })).editor;
    assert.equal(ok(await use(page, out)).id, nap);
    const now = sourceIn(disk), row = now.plays.find(p => p.id === nap).pictures[0].art[3];
    assert.equal(row[4], C);
    assert.equal(now.follows?.[row[3]], C);
    assert.equal(changeColor(now, C, '#998877').colors[row[3]], '#998877');
    assert.deepEqual(now.plays.find(p => p.id === spin), before.plays.find(p => p.id === spin));
    assert.deepEqual(now.picks, before.picks);
    assert.equal(draft.body, mark);
    assert.equal(draft.drawing, undefined);
  });

  for (const way of ['use', 'stroke', 'restart', 'bring back']) run('direct body letters on ' + way, async t => {
    const body = small(), initial = given({ ...body, skins: [tinted(body, 123)] }, data(), data(spin, 'Spin', 'dance'));
    const { win, disk } = await start(t, host, initial);
    const expected = way === 'stroke' || way === 'restart' ? work : data();
    if (way === 'bring back') {
      ok(await remove(win));
      const next = await restart(disk);
      ok(await bring(next, (await rows(next))[0]));
    } else {
      let page = win, { editor } = ok(await page.animations.open(ID, { animation: nap }));
      if (expected === work) {
        editor.play = work.play;
        editor.name = work.name;
        await keep(win, editor);
      }
      if (way === 'restart') {
        page = await restart(disk);
        ({ editor } = ok(await page.animations.open(ID, { animation: nap })));
      }
      assert.equal(ok(await use(page, editor)).id, nap);
    }
    const before = keepPlay(initial, expected).source, now = sourceIn(disk);
    for (const play of before.plays) assert.deepEqual(now.plays.find(p => p.id === play.id), play);
    assert.deepEqual(now.colors, before.colors);
    assert.deepEqual(now.skins, before.skins);
    assert.deepEqual(now.follows, before.follows);
  });

  for (const way of ['use', 'stroke', 'restart', 'bring back', 'changed', 'changed after restart']) run('unnamed body color on ' + way, async t => {
    const [ink, sleeping] = LETTERS.slice(4);
    const art = ROWS.map(row => row.replaceAll(C, ink).replace(/^./, sleeping));
    const linked = { ...data(nap, 'Nap', 'sleep', art), colors: { ...small().colors, [ink]: small().colors[C], [sleeping]: '#ab1234' },
      follows: { [ink]: C, [sleeping]: 'legs' } };
    const initial = given(small(), linked, data(spin, 'Spin', 'dance'));
    const { win, disk } = await start(t, host, initial);
    const changed = way.startsWith('changed');
    if (way === 'bring back') {
      ok(await remove(win));
      const next = await restart(disk);
      ok(await bring(next, (await rows(next))[0]));
    } else {
      let page = win, { editor } = ok(await page.animations.open(ID, { animation: nap }));
      if (way !== 'use') {
        editor.play = { ...editor.play, pictures: [{ ...editor.play.pictures[0], art: art.map(row => row.slice(0, -1) + '.') }] };
        await keep(win, editor);
      }
      if (changed) ok(await win.made.changeActs(ID, s => ({ source: paint(s, 'front', [[0, 0]], '#223344') })));
      if (way.endsWith('restart')) {
        page = await restart(disk);
        ({ editor } = ok(await page.animations.open(ID, { animation: nap })));
      }
      assert.equal(ok(await use(page, editor)).id, nap);
    }
    const now = sourceIn(disk), picture = now.plays.find(p => p.id === nap).pictures[0].art;
    const ch = picture[3][3];
    assert.equal(now.follows?.[ch], changed ? undefined : C);
    assert.equal(changeColor(now, C, '#998877').colors[ch], changed ? initial.colors[C] : '#998877');
    assert.equal(now.follows[picture[0][0]], 'legs');
    assert.deepEqual(now.plays.find(p => p.id === spin), initial.plays[1]);
    assert.equal(now.follows[C], undefined);
  });

  for (const sameNames of [true, false]) run('a changed color with ' + (sameNames ? 'its name' : 'a new name'), async t => {
    const { win, disk } = await start(t, host);
    ok(await remove(win));
    const [row] = await rows(win);
    ok(await win.made.changeActs(ID, s => {
      const next = changeColor(s, C, '#ab1234');
      return { source: sameNames ? next : begun(next) };
    }));
    assert.equal(ok(await bring(win, row)).on, false);
    const source = sourceIn(disk), ink = source.plays[1].pictures[0].art[3][3];
    assert.equal(source.colors[ink], sameNames ? '#ab1234' : base.colors[C]);
    assert.equal(source.names[ink], base.names[C]);
    assert.deepEqual(await rows(await restart(disk)), []);
  });

  run('deletion on a host without a list only needs the companion write', async t => {
    const { win, disk } = await start(t, host);
    win.host.drafts.deleted = undefined;
    win.asked.length = 0;
    const gone = ok(await remove(win));
    assert.deepEqual(names(disk), ['Spin']);
    ok(await undo(win, gone));
    assert.deepEqual(sourceIn(disk), base);
    assert.ok(!win.asked.some(([what]) => what.startsWith('drafts.')));
  });

  run('an invalid request leaves the companion alone', async t => {
    const { win, disk } = await start(t, host);
    assert.ok((await win.animations.remove(ID, nap, null)).refused);
    assert.deepEqual(sourceIn(disk), base);
  });

  run('loss of the answer after saving the companion keeps the recovery copy', async t => {
    const { win, disk } = await start(t, host);
    win.hook = async (go, what) => {
      const answer = await go();
      if (what === 'made.save') throw new Error('No answer');
      return answer;
    };
    await quietly(() => remove(win));
    await check(disk, await restart(disk), false);
  });

  run('a live copy left by two refusals lets its companion go', async t => {
    const { win, disk } = await start(t, host);
    disk.refuse.add('drafts.remove');
    assert.ok((await quietly(() => remove(win))).refused);
    assert.equal(win.asked.filter(([what]) => what === 'drafts.remove').length, 2);
    assert.equal(disk.drafts().size, 1);
    assert.equal(readDraft([...disk.drafts().values()][0]).source.deleted, true);
    assert.deepEqual(win.drafts.unfinished(), []);
    assert.deepEqual(await rows(win), []);
    disk.refuse.clear();
    const gone = ok(await win.drafts.remove(ID));
    assert.equal(disk.drafts().size, 0);
    assert.deepEqual((await rows(win)).map(r => r.id), [ID]);
    ok(await win.drafts.restore(ID, gone.rev));
    await check(disk, await restart(disk), true);
  });

  run('a failed discard after a failed return still leaves a usable row', async t => {
    const { win, disk } = await start(t, host);
    ok(await remove(win));
    const [row] = await rows(win);
    disk.refuse.add('drafts.save');
    disk.refuse.add('drafts.remove');
    assert.ok((await bring(win, row)).refused);
    await check(disk, win, false);
    assert.deepEqual(win.drafts.unfinished(), []);
    disk.refuse.clear();
    ok(await bring(win, (await rows(win))[0]));
    await check(disk, await restart(disk), true);
  });

  for (const flag of ['wentAlong', 'withCompanion']) run('a discarded edit loses ' + flag + ' or the animation stays', async t => {
    const { win, disk } = await start(t, host);
    ok(await win.animations.open(ID, { animation: nap }));
    await keep(win, work);
    const [draft] = (await win.host.drafts.list()).files;
    await win.host.drafts.save(draft.id, writeDraft({ ...readDraft(draft.text), [flag]: true }), draft.rev);
    const other = await disk.open();
    await other.animations.ready;
    // The opening window may already have cleared withCompanion.
    const [now] = (await other.host.drafts.list()).files;
    await other.host.drafts.save(now.id, writeDraft({ ...readDraft(now.text), [flag]: true }), now.rev);
    stopAt(other, 2, 'refused');
    assert.ok((await remove(other)).refused);
    assert.deepEqual(sourceIn(disk), base);
    ok(await remove(other));
    const edit = (await rows(other)).find(r => !r.source.deleted).draft;
    assert.equal(edit.wentAlong, undefined);
    assert.equal(edit.withCompanion, undefined);
    await check(disk, await restart(disk), false, 'deleted');
  });

  run('a return still happens once after the body recolors a named ink', async t => {
    const { win, disk } = await start(t, host);
    const gone = ok(await remove(win)), [row] = await rows(win);
    ok(await win.made.changeActs(ID, s => ({ source: changeColor(s, C, '#ab1234') })));
    ok(await bring(win, row));
    assert.equal(ok(await undo(win, gone)).id, nap);
    assert.equal(ok(await bring(win, row)).id, nap);
    assert.deepEqual(names(disk), ['Spin', 'Nap']);
  });

  run('a window can miss both the write answer and its notice', async t => {
    let quiet = false;
    const disk = world(host, { tells: (give, w, kind) => { if (!quiet || kind !== 'made') give(); } });
    t.after(() => { for (const w of [...disk.windows]) w.close(); });
    const win = await disk.open();
    await put(win, base);
    quiet = true;
    win.hook = async (go, what) => {
      const answer = await go();
      if (what === 'made.save') throw new Error('No answer');
      return answer;
    };
    await quietly(() => remove(win));
    quiet = false;
    await check(disk, await restart(disk), false);
  });

  for (const reason of ['gone', 'locked']) run('a stale row while the companion is ' + reason, async t => {
    const { win, disk } = await start(t, host);
    ok(await remove(win));
    const [row] = await rows(win);
    const before = disk.made().get(ID);
    if (reason === 'gone') {
      const gone = ok(await win.drafts.remove(ID));
      assert.equal((await bring(win, row)).refused.code, 'gone');
      assert.deepEqual((await rows(win)).map(r => [r.id, r.waits]), [[ID, undefined], [nap, 'first']]);
      ok(await win.drafts.restore(ID, gone.rev));
    } else {
      const rev = win.made.get(ID).rev;
      const locked = await win.host.save(ID, JSON.stringify({ ...JSON.parse(before), extra: true }), rev);
      assert.equal((await bring(win, row)).refused.code, 'newer');
      assert.equal((await rows(win))[0].id, nap);
      await win.host.save(ID, before, locked.rev);
    }
    await check(disk, await restart(disk), false);
  });

  run('a different connection shows the older row even with the same name and pixels', async t => {
    const { win, disk } = await start(t, host);
    const gone = ok(await remove(win));
    ok(await undo(win, gone));
    ok(await win.made.changeActs(ID, s => ({ source: { ...s, follows: { [C]: 'arms' } } })));
    const [row] = await rows(win);
    assert.equal(row.name, 'Nap');
    const back = ok(await bring(win, row));
    assert.notEqual(back.id, nap);
    assert.equal(back.on, false);
    assert.equal(plays(disk).length, 3);
    assert.equal(sourceIn(disk).follows[C], 'arms');
  });

  run('a second window puts the pending return back in the list before the write', async t => {
    const { win, disk } = await start(t, host);
    ok(await remove(win));
    const [row] = await rows(win);
    win.hook = async (go, what) => {
      if (what === 'made.save') {
        const other = await disk.open();
        assert.equal((await rows(other))[0].draft.source.pending.result.play.id, nap);
        assert.equal(disk.drafts().size, 0);
      }
      return go();
    };
    ok(await bring(win, row));
    win.hook = null;
    ok(await win.animations.rename(ID, nap, 'New'));
    assert.deepEqual(await rows(await restart(disk)), []);
  });

  run('a consumed row cannot revive a previous state from cached bytes', async t => {
    const { win, disk } = await start(t, host);
    ok(await remove(win));
    const [row] = await rows(win);
    ok(await bring(win, row));
    ok(await win.animations.rename(ID, nap, 'New'));
    ok(await remove(win));
    assert.ok((await bring(win, row)).refused);
    assert.deepEqual(names(disk), ['Spin']);
    assert.deepEqual((await rows(win)).map(r => r.name), ['New']);
  });

  run('the same pixels under new color names still leave a row', async t => {
    const { win, disk } = await start(t, host);
    ok(await undo(win, ok(await remove(win))));
    ok(await win.made.changeActs(ID, s => ({ source: begun(s) })));
    const [row] = await rows(win);
    assert.equal(row.name, 'Nap');
    const back = ok(await bring(win, row));
    assert.notEqual(back.id, nap);
    assert.equal(back.on, false);
    assert.equal(plays(disk).length, 3);
    const now = sourceIn(disk);
    assert.equal(now.names[now.plays[2].pictures[0].art[3][3]], base.names[C]);
  });

  run('a changed choice during cleanup leaves the draft recoverable', async t => {
    const { win, disk } = await start(t, host), other = await disk.open();
    ok(await remove(win));
    const [row] = await rows(win);
    const [back] = await crossing(win, () => bring(win, row), 'drafts.remove', () => other.animations.pick(ID, 'sleep', nap));
    ok(back);
    assert.equal(disk.drafts().size, 0);
    const next = await restart(disk);
    await check(disk, next, true);
    assert.equal(sourceIn(disk).picks.sleep, nap);
    assert.equal((await next.host.drafts.deleted()).all.length, 1);
  });

  // The two that were deleted by themselves wait for the companion. Whatever went along with it has no row.
  function waiting([companion, ...list]) {
    assert.deepEqual([companion.id, companion.waits], [ID, undefined]);
    assert.deepEqual(list.map(r => [r.name, r.waits]).sort(), [['Nap', 'first'], ['Spin', 'first']]);
  }
  for (const returning of ['undo', 'row']) run('the whole companion by ' + returning + ', stopped at every write going and coming back', async t => {
    for (const stage of ['remove', 'restore']) for (let at = 0; at < 9; at++) {
      const { win, disk } = await start(t, host);
      ok(await remove(win));
      ok(await remove(win, spin));
      await win.drafts.open(ID);
      win.drafts.keep(ID, paint(sourceIn(disk), 'front', [[0, 0]], '#ab1234'), NAME);
      for (const name of ['One', 'Two']) {
        const { id } = ok(await win.animations.open(ID, { as: 'sleep' }));
        await keep(win, data(id, name));
      }
      const skin = tinted(base, 123);
      await win.host.drafts.save(playId(3), writeDraft({ source: skinWork({ for: ID, skin }) }), 0);
      const before = new Map(disk.drafts());
      assert.equal(before.size, 4);
      if (stage === 'remove') await stopped(win, at, () => win.drafts.remove(ID));
      else {
        const gone = ok(await win.drafts.remove(ID));
        assert.equal(disk.drafts().size, 0);
        const list = await rows(win);
        waiting(list);
        await stopped(win, at, () => returning === 'undo' ? win.drafts.restore(ID, gone.rev) : bring(win, list[0]));
      }
      const next = await restart(disk);
      if (!disk.made().has(ID)) {
        const list = await rows(next);
        waiting(list);
        ok(await bring(next, list[0]));
      }
      assert.deepEqual(disk.drafts(), before, stage + ' ' + at);
      assert.deepEqual(names(disk), []);
      assert.deepEqual((await rows(next)).map(r => r.name).sort(), ['Nap', 'Spin']);
      assert.deepEqual(next.animations.list(ID).drafts.map(r => r.name).sort(), ['One', 'Two']);
      assert.equal(next.skins.list(ID).drafts.length, 1);
      assert.equal(next.drafts.all().length, 1);
    }
  });
}
