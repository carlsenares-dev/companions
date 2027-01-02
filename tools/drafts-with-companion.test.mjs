// A companion and its unfinished skins, also after a stop between any two writes.
import { skinsPage, settle } from './lib/skins-page.mjs';
import test, { mock } from 'node:test';
import assert from 'node:assert/strict';
import { skinWork, writeDraft } from '../engine/made-file.js';
import { paint } from '../maker/source.js';
import { createKept } from '../preview/kept.js';
import { STRINGS } from '../ui/strings.js';
import { ID, put, small, tinted } from './lib/drawn-skins.mjs';
import { skinId } from './lib/made-skins.mjs';
import { quietly, stopAt, world } from './lib/skin-hosts.mjs';
import { skinWindows } from './lib/skin-windows.mjs';

mock.timers.enable({ apis: ['setTimeout'] });
const source = small(), copy = skinId(90);
async function begin(t, kind, n) {
  const w = world(kind), window = await w.open();
  t.after(() => { for (const one of [...w.windows]) one.close(); });
  await put(window, source);
  for (let i = 1; i <= n; i++) await skin(window, i);
  return { w, window };
}
async function skin(window, n, whose = ID) {
  const name = `Sun ${n}`, skin = tinted(source, n, skinId(n), { name });
  await window.host.drafts.save(skinId(n + 100), writeDraft({ name, source: skinWork({ for: whose, skin }) }), 0);
}
const row = async window => (await window.drafts.deleted()).rows.find(one => one.id === ID && one.rev !== null);
function limitList(window, limit) {
  const { deleted } = window.host.drafts;
  window.host.drafts.deleted = async () => {
    const { all, more } = await deleted();
    return { all: all.slice(0, limit), more: more || all.length > limit };
  };
  return () => { window.host.drafts.deleted = deleted; };
}

for (const kind of ['preview', 'app']) {
  for (const action of ['delete', 'discard']) test(`a locked animation can go by ${action} (${kind})`, async t => {
    const app = kind === 'app' && world(kind), tabs = browser(t, () => false);
    if (app) t.after(() => { for (const win of [...app.windows]) win.close(); });
    const open = () => app ? app.restart() : tabs.open();
    const first = await open(), id = skinId(42);
    await put(first, source);
    const text = writeDraft({ name: 'Sun', source: { plan: 'animation', by: 2, for: ID, id, play: null, extra: ['later'] } });
    if (app) app.drafts().set(copy, text);
    else tabs.entries.set('draft.' + copy, '2 ' + text);
    let win = await open();
    await win.animations.ready;
    if (action === 'delete') {
      const gone = await win.drafts.remove(ID);
      assert.equal(gone.id, ID, JSON.stringify(gone));
      assert.deepEqual((await win.host.drafts.list()).files, []);
      win = await open();
      assert.equal((await win.drafts.restoreDeleted(await row(win))).id, ID);
      await win.animations.ready;
    } else {
      const gone = await win.animations.discard(ID, id);
      assert.equal(gone.id, id, JSON.stringify(gone));
      assert.deepEqual((await win.host.drafts.list()).files, []);
      assert.equal((await win.animations.undoDiscard(ID, id)).id, id);
    }
    assert.equal((await win.host.drafts.list()).files[0].text, text);
    assert.deepEqual(win.drafts.unfinished(), [{ kind: 'companion-animation', for: ID, id, name: 'Sun', locked: true }]);
    assert.equal(win.animations.list(ID).drafts[0].canDiscard, true);
    assert.equal((await win.animations.open(ID, { animation: id })).refused.code, 'locked');
  });

  for (const n of [1, 50]) test(`all ${n} unfinished skins go and come back with one Undo or one row after a restart (${kind})`, async t => {
    const { w, window } = await begin(t, kind, n), before = new Map(w.drafts());
    const gone = await window.drafts.remove(ID);
    assert.equal(gone.id, ID);
    assert.equal(w.drafts().size, 0);
    assert.equal((await w.gone()).drafts.length, n);
    assert.equal((await window.drafts.restore(ID, gone.rev)).id, ID);
    assert.deepEqual(w.drafts(), before);
    await window.drafts.remove(ID);
    const next = await w.restart();
    assert.equal((await next.drafts.deleted()).rows.length, 1);
    assert.equal((await next.drafts.restoreDeleted(await row(next))).id, ID);
    assert.deepEqual(w.drafts(), before);
    assert.equal(next.skins.list(ID).drafts.length, n);
  });

  test(`an open skin goes on after its companion comes back, also when the next stroke came first (${kind})`, async t => {
    for (const early of [false, true]) {
      const { w, window } = await begin(t, kind, 1), other = await w.open();
      const { id } = await window.skins.open(ID, { skin: skinId(1) });
      const { rev } = await other.drafts.remove(ID);
      if (early) await other.drafts.restore(ID, rev);
      const kept = window.skins.keep(ID, id, tinted(source, 2, id), 'Sun');
      await window.drafts.flush();
      assert.equal((await kept).became, 'kept');
      if (!early) await other.drafts.restore(ID, rev);
      assert.deepEqual([...w.drafts().keys()], [skinId(101)]);
      assert.equal((await window.skins.discard(ID, id)).id, id);
      await w.restart();
      assert.equal(w.drafts().size, 0);
    }
  });

  test(`Replace leaves all of them alone when another window has kept the drawing right after what was waited for here (${kind})`, async t => {
    const { w, window } = await begin(t, kind, 1), other = await w.open(), { drafts } = window.host, { save } = drafts, red = n => paint(source, 'front', [[0, 0]], `#${n}00000`);
    await window.drafts.open(ID);
    window.drafts.keep(ID, red(7), 'Seven');
    const { on } = window.made.replacement(ID, 'companion'), nine = writeDraft({ source: red(9), name: 'Nine' });
    drafts.save = async (...args) => {
      drafts.save = save;
      const answer = await save(...args);
      await other.host.drafts.save(ID, nine, answer.rev);
      return answer;
    };
    assert.equal((await window.drafts.remove(ID, on)).refused?.code, 'changed');
    assert.deepEqual([w.made().has(ID), w.drafts().get(ID), w.drafts().size], [true, nine, 2]);
  });

  test(`a full list can hide all its drafts, then show one at a time (${kind})`, async t => {
    const { w, window } = await begin(t, kind, 3), before = new Map(w.drafts());
    await put(window, source, { id: copy });
    await skin(window, 4, copy);
    await window.drafts.remove(ID);
    await window.drafts.remove(copy);
    const lift = limitList(window, 1);
    const back = await window.drafts.restoreDeleted(await row(window));
    assert.deepEqual([back.id, back.draft?.code, w.drafts().size], [ID, 'more', 0]);
    lift();
    limitList(window, 2);
    assert.equal((await window.drafts.restore(ID)).draft, undefined);
    assert.deepEqual(w.drafts(), before);
    assert.equal((await window.host.drafts.deleted()).all[0].id, skinId(104));
  });

  test(`a refused draft doesn't stop the next batch (${kind})`, async t => quietly(async () => {
    const { w, window } = await begin(t, kind, 3);
    const gone = await window.drafts.remove(ID);
    limitList(window, 2);
    const [first] = (await window.host.drafts.deleted()).all;
    window.hook = (go, what, [id]) => {
      if (what === 'drafts.restore' && id === first.id) throw new Error('Full');
      return go();
    };
    assert.ok((await window.drafts.restore(ID, gone.rev)).draft);
    assert.equal(w.drafts().size, 2);
  }));

  test(`only its own drafts go, and a separate discard in the same moment stays discarded (${kind})`, async t => {
    const { w, window } = await begin(t, kind, 2);
    await put(window, source, { id: copy });
    await skin(window, 3, copy);
    await window.skins.discard(ID, skinId(2));
    await window.host.drafts.save(ID, writeDraft({ source: paint(source, 'front', [[0, 0]], '#ff5fa2') }), 0);
    const before = new Map(w.drafts());
    await window.drafts.remove(ID);
    assert.deepEqual([...w.drafts().keys()], [skinId(103)]);
    const next = await w.restart();
    await next.drafts.restoreDeleted(await row(next));
    assert.deepEqual(w.drafts(), before);
    assert.equal(next.drafts.all()[0].id, ID);
  });

  test(`refusing a draft write, also while putting one back, leaves a way back after restart (${kind})`, async t => quietly(async () => {
    const { w, window } = await begin(t, kind, 2), before = new Map(w.drafts());
    stopAt(window, 3, 'refused');
    assert.ok((await window.drafts.remove(ID)).refused);
    assert.deepEqual(w.drafts(), before);
    const next = await w.restart();
    const { rev } = await next.drafts.remove(ID);
    w.refuse.add('drafts.restore');
    assert.ok((await next.drafts.restore(ID, rev)).draft);
    w.refuse.clear();
    await w.restart();
    assert.deepEqual(w.drafts(), before);
  }));

  test(`a refused last stroke stops Delete until the skin can be saved (${kind})`, async t => {
    const { w, window } = await begin(t, kind, 0), { id } = await window.skins.open(ID);
    w.refuse.add('drafts.save');
    const kept = window.skins.keep(ID, id, tinted(source, 1, id), 'Sun');
    assert.ok((await window.drafts.remove(ID)).refused);
    assert.equal((await kept).became, 'refused');
    assert.ok(w.made().has(ID));
    w.refuse.clear();
    const { rev } = await window.drafts.remove(ID);
    assert.ok(rev);
    await window.drafts.restore(ID, rev);
    assert.equal(window.skins.list(ID).drafts[0].name, 'Sun');
    assert.equal((await window.skins.discard(ID, id)).id, id);
    assert.equal(w.drafts().size, 0);
  });

  for (const back of [false, true]) test(`closing after each write of ${back ? 'Bring back' : 'Delete'} (${kind})`, async t => {
    // Two drafts: mark and take each, then the companion. Back: companion, both drafts, both marks.
    for (let at = 0; at < 5; at++) {
      const { w, window } = await begin(t, kind, 2), before = new Map(w.drafts());
      const gone = back && await window.drafts.remove(ID), asked = stopAt(window, at, 'lost');
      if (back) window.drafts.restore(ID, gone.rev); else window.drafts.remove(ID);
      await settle();
      assert.equal(asked.length, at + 1);
      const next = await w.restart();
      assert.equal(w.made().has(ID), back || at < 4);
      if (!w.made().has(ID)) {
        assert.equal(w.drafts().size, 0);
        await next.drafts.restoreDeleted(await row(next));
      }
      assert.deepEqual(w.drafts(), before);
    }
  });
}

// A browser's storage, and the windows that open one after the other. isFull(at, text): whether there's no room for that.
function browser(t, isFull) {
  const entries = new Map(), storage = {
    get length() { return entries.size; }, key: i => [...entries.keys()][i], getItem: at => entries.get(at) ?? null,
    setItem(at, text) {
      if (isFull(at, text, entries)) throw new DOMException('Full', 'QuotaExceededError');
      entries.set(at, text);
    },
  };
  const open = async () => {
    const window = await skinWindows({ disk: createKept({ storage, setOnScreen() {} }) }).start();
    t.after(window.close);
    return window;
  };
  return { entries, open };
}
test('no room for the deleted companion leaves the companion and every draft here', async t => quietly(async () => {
  const { open } = browser(t, (at, text) => at === `made.${ID}` && text.startsWith('-')), window = await open();
  await put(window, source);
  await skin(window, 1);
  assert.ok((await window.drafts.remove(ID)).refused);
  const next = await open();
  assert.ok(next.made.isMade(ID));
  assert.equal(next.skins.list(ID).drafts[0].name, 'Sun 1');
}));

// So much room for all of it, once `most` is set.
function almostFull(t) {
  const size = entries => [...entries].reduce((sum, [at, text]) => sum + at.length + text.length, 0), room = { most: Infinity };
  const { entries, open } = browser(t, (at, text, all) => size(all) - (all.get(at)?.length ?? 0) + text.length > room.most);
  const texts = at => [...entries].filter(([key, text]) => /^-\d+ [1-9]/.test(text) && at.some(one => key.endsWith(one))).length;
  return { entries, open, room, texts, fill: (more = 0) => { room.most = size(entries) + more; } };
}
const pink = paint(source, 'front', [[0, 0]], '#ff5fa2'), third = skinId(95);
for (const [what, begins, left] of [
  ['its unfinished skins', async (window, id, n) => { await skin(window, n, id); await skin(window, n + 1, id); }, n => [skinId(n + 100), skinId(n + 101)]],
  ['its unfinished drawing', (window, id) => window.host.drafts.save(id, writeDraft({ source: pink }), 0), () => []],
  ['both', async (window, id, n) => { await skin(window, n, id); await window.host.drafts.save(id, writeDraft({ source: pink }), 0); }, n => [skinId(n + 100)]],
]) test(`a full storage gives up a deleted companion and ${what} together, the one that was deleted longest ago`, async t => {
  t.mock.timers.enable({ apis: ['Date'], now: 1000 });
  const { entries, open, texts, fill } = almostFull(t), window = await open();
  const first = [ID, ...left(1)], second = [copy, ...left(3)];
  for (const [id, n] of [[ID, 1], [copy, 3]]) { await put(window, source, { id }); await begins(window, id, n); }
  const before = new Map([...entries].filter(([, text]) => /^\d+ /.test(text)).map(([at, text]) => [at, text.replace(/^\d+ /, '').replace(',"withCompanion":true', '')]));
  assert.equal((await window.drafts.remove(ID)).id, ID);
  t.mock.timers.setTime(500000);
  assert.equal((await window.drafts.remove(copy)).id, copy);
  const [many, others] = [texts(first), texts(second)];
  assert.deepEqual([many, others], [many, many]);
  assert.ok(many > 1);
  // One small thing more: a single one of these texts would be room enough.
  fill();
  await window.host.save(third, 'x', 0);
  assert.deepEqual([texts(first), texts(second)], [0, others]);
  const next = await open(), { rows } = await next.drafts.deleted();
  assert.deepEqual(rows.map(({ id }) => id), [copy]);
  assert.equal((await next.drafts.restoreDeleted(rows[0])).draft, undefined);
  for (const [at, text] of before) if (second.some(id => at.endsWith(id))) assert.equal(entries.get(at).replace(/^\d+ /, '').replace(',"wentAlong":true', ''), text, at);
});

test('a full storage never gives up what is marked while its companion is there: the next start brings it back', async t => {
  t.mock.timers.enable({ apis: ['Date'], now: 1000 });
  const { open, fill, texts } = almostFull(t), window = await open();
  await put(window, source);
  for (const n of [1, 2]) await skin(window, n);
  await put(window, source, { id: copy });
  // It stops when the first one is away: the companion is still there.
  const asked = stopAt(window, 1, 'lost');
  window.drafts.remove(ID);
  await settle();
  assert.deepEqual([asked, texts([skinId(101)])], [['drafts.save', 'drafts.remove'], 1]);
  t.mock.timers.setTime(500000);
  await window.host.remove(copy, (await window.host.list()).files.find(({ id }) => id === copy).rev);
  fill();
  await window.host.save(third, 'x', 0);
  assert.deepEqual([texts([copy]), texts([skinId(101)])], [0, 1], 'the other one goes, though it was deleted later');
  fill(200);                                                   // (the marks are written anew)
  const next = await open();
  assert.deepEqual([next.made.isMade(ID), next.skins.list(ID).drafts.map(({ name }) => name).sort()], [true, ['Sun 1', 'Sun 2']]);
});

test('Yours can discard each stranded skin after its companion has expired', async t => {
  const { w, window } = await begin(t, 'app', 50);
  await window.made.remove(ID);                               // as in an earlier version
  w.app.made.deleted.clear();
  const next = await w.restart(), { menu } = skinsPage(t, next);
  const rows = menu.theirs().flatMap(one => one.rows);
  assert.equal(rows.length, 50);
  assert.equal(rows.find(one => one.id === skinId(1)).name, 'Sun 1');
  for (const one of rows) {
    assert.equal(one.says, STRINGS['made.no.companion']);
    assert.equal(one.does.open, undefined);
    await one.does.discard();
  }
  assert.equal(w.drafts().size, 0);
});
