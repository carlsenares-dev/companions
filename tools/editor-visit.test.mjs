// Drawing an animation from the companion's editor, there and back (maker/editor/play-visit.js), with the whole editor of animations
// on a page without a browser: what the bar says of a draft, and what somebody is told who goes back. What the host is told and
// what stays is asked by itself in tools/editor-own-moves.test.mjs. And with the companion's whole editor on that page: a source that begins.
//   node --test tools/editor-visit.test.mjs
import { click, openPage, press, send, type, until } from './lib/pretend-page.mjs';   // (first: it sets up a page without a browser)
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { forAll } from '../engine/activity.js';
import { EVERYONE } from '../engine/made-file.js';
import { MADE_MOVES } from '../engine/made-moves.js';
import { textsWith } from '../maker/editor/kit.js';
import { createPlayDraft } from '../maker/editor/play-draft.js';
import { createPlayWork } from '../maker/editor/play-work.js';
import { createWork } from '../maker/editor/work.js';
import { build } from '../maker/plans/free.js';
import { cleanSource, keepPlay } from '../maker/source.js';
import { same } from '../engine/made-source.js';
import { animated, flat, heaviest, playId } from './lib/made-plays.mjs';
import { world } from './lib/skin-hosts.mjs';
import { settle } from './lib/skin-windows.mjs';
import { createVisits as menuVisits } from '../ui/visits.js';
import { randomFrom } from '../preview/gallery/random.js';

class Watcher { observe() {} unobserve() {} disconnect() {} }
Object.assign(globalThis, { devicePixelRatio: 2, IntersectionObserver: Watcher, ResizeObserver: Watcher, location: { origin: 'https://app.test' }, getComputedStyle: () => ({ colorScheme: 'light' }),
  matchMedia: () => ({ matches: false, addEventListener() {}, removeEventListener() {} }), addEventListener() {}, removeEventListener() {} });
const { createEditor } = await import('../maker/editor/editor.js'), { createVisits } = await import('../maker/editor/play-visit.js');
const { createPlayEditor } = await import('../maker/editor/play-editor.js');
const { createHatEditor } = await import('../maker/editor/hat-editor.js');

const words = textsWith(), id = playId(1), bit = { ...cleanSource(JSON.parse(readFileSync(new URL('./maker/bit.json', import.meta.url), 'utf8'))), picks: {} };
const TWELVE = Object.keys(MADE_MOVES).filter(one => MADE_MOVES[one].as.includes('idle')).slice(0, 12), sleeps = source => keepPlay(source, animated(source, 'sleep', 1), { pick: true }).source;

// Somebody is there, with the one that has that id or to make a new one. answer: what the host says of a draft.
function visit(t, source, which, answer = async () => {}) {
  const page = openPage(), element = document.createElement('div'), told = [], back = [];
  page.body.append(element);
  const visits = createVisits({ t: words, check: async design => ({ design, notes: [] }), others: () => [], clipboard: { piece: null }, element, leave: () => ({ source, name: 'Bo' }), built: about => build(about.source, { name: about.name }),
    tell(about) { told.push(about.source); return answer(told.length); }, hide() {}, back: got => back.push(got) });
  visits.open(which, 'sleep', 'own:make');
  t.after(() => visits.destroy());
  const at = name => page.find(`[data-focus="${name}"]`), paper = () => page.find('.ed-paper');
  return { visits, told, back, at, isFor: () => page.find('.ed-for b').textContent, moment(as) { click(at('when:change')); click(at(`when:${as}`)); }, says: () => page.find('.ed-state').textContent,
    add: () => click(at('row:add')), ways: [() => click(at('back')), () => press(paper(), 'Escape')],
    // All that is on the grid is selected and goes, with the keys: a picture there is nothing to see in can't be shown.
    empty() { click(at('tool:select')); for (const key of ['Enter', 'Enter', ...Array(48).fill('ArrowRight'), ...Array(48).fill('ArrowDown'), 'Enter', 'Delete']) press(paper(), key); } };
}

test('“Draft kept” is only said of what the host has', async t => {
  const full = 'There is no more space.', { visits, told, says, add, empty } = visit(t, sleeps(bit), id, async n => { if (n !== 2) throw new Error(full); });
  add(); await until(() => says());
  assert.deepEqual([says(), told.length], [`${words('notKept')}: ${full}`, 1]);
  // It has kept that one after all, but there is a newer one it wasn't told of yet.
  add(); visits.kept(true);
  assert.deepEqual([says(), told.length], ['', 1]);
  await until(() => says()); assert.deepEqual([says(), told.length], [words('kept'), 2]);
  visits.kept(false); assert.equal(says(), words('notKept')); visits.kept(true); assert.equal(says(), words('kept'), 'of the newest it is');
  // The host can keep an erased picture, even while it can't play.
  add(); await until(() => told.length === 3 && says());
  empty(); await until(() => told.length === 4 && says());
  assert.equal(says(), `${words('notKept')}: ${full}`);
  assert.ok(told.at(-1).plays[0].pictures.some(({ art }) => /^\.+$/.test(art.join(''))));
  visits.kept(true);
  assert.deepEqual([says(), told.length], [words('kept'), 4]);
});

test('one that was on and is for now and then now, where twelve are on: whoever goes back is told that it’s off', async t => {
  const source = sleeps({ ...bit, picks: { idle: TWELVE } });
  assert.equal(source.picks.sleep, id);
  for (const i of [0, 1]) {
    const { visits, back, moment, ways } = visit(t, source, id), work = createWork({ source, name: 'Bo' }, { kept() {} });
    moment('idle'); ways[i]();
    assert.deepEqual([visits.isOpen(), back.map(({ says, source: { picks, plays } }) => [says, picks, plays.map(({ as }) => as)])], [false, [['twelve', { idle: TWELVE }, ['idle']]]]);
    work.tab('moves'); work.visited(back[0]);
    assert.deepEqual([work.state().message, work.state().moment, work.plays()], [{ at: 'moves', key: 'twelve' }, 'idle', null], 'in the row it’s in now');
  }
  // Nothing is said of one that wasn't on, or still is.
  const off = visit(t, { ...source, picks: { idle: TWELVE } }, id); off.moment('idle'); off.ways[0]();
  const on = visit(t, source, id); on.add(); on.ways[0]();
  assert.deepEqual([off, on].map(({ back: [{ says, source: { picks } }] }) => [says, picks.sleep]), [[null, undefined], [null, id]]);
});

test('a dance that is opened and changed comes back as one, and on; what becomes a dance where twelve are on is told to be off', async t => {
  const dances = keepPlay(bit, animated(bit, 'dance', 1), { pick: true }).source;
  assert.deepEqual([dances.picks, dances.plays[0].as], [{ dance: [id] }, 'dance']);
  for (const i of [0, 1]) {
    const { back, add, isFor, ways } = visit(t, dances, id);
    assert.equal(isFor(), words('when.dance'));
    add(); ways[i]();
    const [{ says, source: { picks, plays: [play] } }] = back;
    assert.deepEqual([says, picks, play.as, Object.hasOwn(play, 'times'), play.pictures.length], [null, { dance: [id] }, 'dance', false, dances.plays[0].pictures.length + 1]);
  }
  const many = Array.from({ length: 12 }, (_, i) => flat('dance', [bit.front.art], { n: i + 2 })), start = sleeps(bit), source = { ...start, plays: [...start.plays, ...many], picks: { ...start.picks, dance: many.map(one => one.id) } };
  const { back, moment, ways } = visit(t, source, id), work = createWork({ source, name: 'Bo' }, { kept() {} });
  moment('dance'); ways[0]();
  assert.deepEqual([back[0].says, back[0].source.picks], ['twelve', { dance: many.map(one => one.id) }]);
  work.tab('moves'); work.visited(back[0]);
  assert.deepEqual([work.state().message, work.state().moment], [{ at: 'moves', key: 'twelve' }, 'dance'], 'in the row it’s in now');
});

test('too large for the file, and then one that can’t be shown: whoever wants to go back can read what keeps them there', async t => {
  const { visits, back, at, says, empty, ways } = visit(t, heaviest().source, null, async () => { throw new Error('too large'); }), why = `${words('notKept')}: ${words('own.file')}`;
  click(at('begin:still')); click(at('row:add')); await until(() => says() === why);
  empty();
  // (The first Escape only gives up what is selected.)
  for (const leave of [...ways, ways[1]]) { leave(); await until(() => says()); assert.deepEqual([says(), visits.isOpen(), back.length], [why, true, 0]); }
});

test('whoever is back says whether all of its pictures were made in there, and the companion\'s step knows it', async t => {
  // A new one with a step of its own.
  const fresh = visit(t, bit, null); click(fresh.at('begin:still')); fresh.add(); await until(() => fresh.told.length);
  fresh.ways[0](); assert.deepEqual([fresh.back.length, !!fresh.at('begin:still')], [0, true], 'one screen back is where they were chosen'); fresh.ways[0]();
  // One that only got another picture, and one nobody touched.
  const more = visit(t, sleeps(bit), id); more.add(); more.ways[0]();
  const same = visit(t, sleeps(bit), id); same.ways[0]();
  assert.deepEqual([fresh, more, same].map(({ back: [{ begun }] }) => begun), [true, false, false]);
  for (const [{ back: [got] }, from] of [[fresh, bit], [more, sleeps(bit)]]) {
    const kept = [], work = createWork({ source: from, name: 'Bo' }, { kept: about => kept.push(about) });
    work.visited(got); work.removeOwn(got.id);
    assert.deepEqual(kept.map(({ begun }) => begun), [got.begun ? got.id : undefined, undefined], 'of that step only');
  }
});

test('its pictures made anew: known as long as that step is, and of the draft that stays', async () => {
  const design = build(bit, { name: 'Bo' }).design, { play, colors, follows } = animated(bit, 'sleep', 1), inIt = { design, colors, follows, reserved: Object.keys(colors), as: 'sleep', name: 'Nap', id };
  const work = createPlayWork({ ...inIt, play }), says = () => work.result().begun;
  assert.equal(says(), false);
  work.add(); assert.equal(says(), false);
  work.anew(); work.begin(work.ways()[0].id); assert.equal(says(), true);
  work.add(); assert.equal(says(), true, 'and whatever is done after that');
  work.undo(); work.undo(); assert.equal(says(), false);
  work.redo(); assert.equal(says(), true);
  // What can't be shown isn't what stays.
  const start = sleeps(bit), draft = createPlayDraft({ source: start, name: 'Bo', id, tell() {} }), [edited, anew] = [3, 4].map(squares => animated(bit, 'sleep', 1, { squares })), its = () => [draft.back().begun, draft.used().begun];
  assert.deepEqual(its(), [false, false]);
  draft.take(edited, null, false); assert.deepEqual(its(), [false, false]);
  draft.take(anew, null, true); assert.deepEqual(its(), [true, true]);
  draft.take(edited, null, false);
  await assert.rejects(draft.take(null, 'empty', true), { problem: 'empty' });
  assert.deepEqual(its(), [false, false]);
});

test('inside a companion a quiet template goes back without a write, and can still be used', async t => {
  const quiet = visit(t, bit, null);
  click(quiet.at('begin:still'));
  quiet.ways[0]();
  quiet.ways[0]();
  assert.equal(quiet.back[0].source, bit);
  assert.deepEqual(quiet.told, []);
  const parent = createWork({ source: bit, name: 'Bo' });
  parent.visited(quiet.back[0]);
  assert.equal(parent.can().undo, false);

  const edited = visit(t, bit, null);
  click(edited.at('begin:still')); edited.add(); edited.visits.now();
  click(edited.at('undo')); edited.visits.now();
  assert.deepEqual(edited.told.map(source => source.plays?.length ?? 0), [1, 0]);
  assert.equal(edited.told.at(-1), bit);
  await until(() => edited.at('use').getAttribute('aria-disabled') !== 'true');
  click(edited.at('use'));
  await until(() => edited.back.length);
  assert.deepEqual(edited.back.map(({ source, begun, used }) => [source.plays[0].pictures.length, begun, used]), [[1, true, true]]);
});

async function outside(t, window, animation = null, hat = false) {
  const page = openPage(), { drafts, runtime } = window, things = hat ? window.hats : window.animations, list = hat ? EVERYONE : 'bit';
  const visits = menuVisits({ drafts, runtime, undo: { say() {} }, redraw() {}, opened: el => page.body.append(el), closed: el => el.remove() });
  t.after(() => visits.leave({ destroying: true }));
  const opened = await things.open('bit', hat ? { hat: animation } : animation ? { animation } : { as: 'idle' });
  assert.ok(opened.editor, opened.refused?.text);
  const { id, editor } = opened, mine = visits.add({
    what: hat ? 'hat' : 'out', unsent: things.unsent, isAbout: (v, one) => v.id === one.id,
    open(v, options) {
      const { onDone, ...rest } = options, check = async design => ({ design });
      if (hat) return createHatEditor(v.el, { ...editor, design: runtime.inspect.all.bit.design, check, ...options });
      return createPlayEditor(v.el, { ...editor, check, ...rest, onDone({ name, ...out }, current) { return onDone({ name, out }, current); } });
    },
    keep: (v, ...step) => things.keep(list, v.id, ...step),
    use: (v, value) => things.use(list, v.id, hat ? value : { ...value.out, name: value.name }),
    nameOf: () => 'Mine', companion: () => 'bit', back() {}, used() {}, lost: (v, no) => no.refused?.text,
  });
  const v = mine.begin({ id, label: 'Mine' }), at = name => page.find(`[data-focus="${name}"]`), tap = name => click(at(name));
  return { id, visits, v, at, tap, close: async () => { await visits.finish(); visits.leave(); window.close(); } };
}

for (const host of ['preview', 'app']) {
  test(`a name and edits survive a replacement until it is changed or used (${host})`, async t => {
    const disk = world(host);
    t.after(() => { for (const window of [...disk.windows]) window.close(); });
    let me = await outside(t, await disk.open());
    me.tap('begin:hop');
    await me.close();
    assert.equal(disk.drafts().size, 0);

    me = await outside(t, await disk.open());
    type(me.at('name'), 'Boing');
    await me.visits.finish();
    assert.equal(disk.drafts().size, 0, 'a name without pictures');
    me.tap('begin:hop');
    await me.visits.finish();
    const [before] = disk.drafts().values();
    assert.equal(JSON.parse(before).name, 'Boing');
    me.tap('play:anew'); me.tap('begin:still');
    assert.equal(me.v.editor.now().out.play.pictures.length, 1);
    await me.close();
    assert.deepEqual([...disk.drafts().values()], [before]);

    me = await outside(t, await disk.open(), me.id);
    me.tap('row:add'); await me.visits.finish();
    const [edited] = disk.drafts().values();
    me.tap('play:anew'); me.tap('begin:still');
    me.tap('row:add'); await me.visits.finish();
    assert.equal(JSON.parse([...disk.drafts().values()][0]).source.play.pictures.length, 2);
    me.tap('undo'); await me.visits.finish();
    assert.deepEqual([...disk.drafts().values()], [edited]);
    await until(() => me.at('use').getAttribute('aria-disabled') !== 'true');
    me.tap('use'); await me.visits.finish();
    assert.equal(me.visits.isOpen, false);
    assert.equal(disk.made().size, 1);
    assert.equal(disk.drafts().size, 0);
    const kept = [...disk.made()];
    me = await outside(t, await disk.open(), me.id);
    me.tap('row:add'); await me.visits.finish();
    assert.equal(disk.drafts().size, 1);
    me.tap('undo'); await me.close();
    assert.equal(disk.drafts().size, 0);
    assert.deepEqual([...disk.made()], kept);
  });

  test(`undo while the first save is in flight, then close, with and without immediate Redo (${host})`, async t => {
    for (const redo of [false, true]) {
      let save, remove;
      const disk = world(host), window = await disk.open(), me = await outside(t, window);
      t.after(() => { for (const tab of [...disk.windows]) tab.close(); });
      window.hook = (go, what) => {
        if (what === 'drafts.save' && !save) return new Promise(resolve => { save = () => resolve(go()); });
        if (!redo && what === 'drafts.remove') return new Promise(resolve => { remove = () => resolve(go()); });
        return go();
      };
      me.tap('begin:hop'); me.tap('row:add');
      const first = me.visits.finish();
      await until(() => save, 'first draft write');
      me.tap('undo');
      me.v.editor.now();
      if (redo) me.tap('redo');
      let written;
      const flushed = window.drafts.flush().then(() => { written = disk.drafts().size; });
      const closed = me.close();
      save();
      let hadToWait;
      if (!redo) {
        await until(() => remove, 'draft removal');
        await settle();
        hadToWait = written === undefined;
        remove();
      }
      await Promise.all([first, closed]);
      await flushed;
      if (!redo) assert.deepEqual([hadToWait, written], [true, 0]);
      await disk.restart();
      assert.equal(disk.drafts().size, Number(redo));
      assert.deepEqual(await disk.gone(), { made: [], drafts: [] });
    }
  });

  test(`undo restores the exact earlier draft and leaves a newer revision alone (${host})`, async t => {
    const disk = world(host), initial = await disk.open();
    t.after(() => { for (const window of [...disk.windows]) window.close(); });
    let me = await outside(t, initial);
    me.tap('begin:hop'); me.tap('row:add'); await me.close();
    const [draftId, before] = [...disk.drafts()][0], exact = JSON.stringify(JSON.parse(before), null, 2);
    async function writeFromAnotherWindow(text) {
      const { host: { drafts } } = await disk.open();
      const { rev } = (await drafts.list()).files.find(file => file.id === draftId);
      await drafts.save(draftId, text, rev);
    }
    await writeFromAnotherWindow(exact);
    const animation = me.id;
    me = await outside(t, await disk.open(), animation);
    me.tap('row:add'); await me.visits.finish();
    me.tap('undo'); await me.visits.finish();
    assert.equal(disk.drafts().get(draftId), exact);
    me.tap('redo'); await me.visits.finish();
    const newer = JSON.stringify({ ...JSON.parse(exact), name: 'Another window' });
    await writeFromAnotherWindow(newer);
    me.tap('undo'); await me.close();
    assert.deepEqual([...disk.drafts().values()], [newer]);
    assert.deepEqual(await disk.gone(), { made: [], drafts: [] });
  });

  test(`refused Undo restores both unsent and saved opening drafts when there is room (${host})`, async t => {
    for (const saved of [false, true]) {
      const disk = world(host), window = await disk.open();
      t.after(() => window.close());
      if (!saved) disk.refuse.add('drafts.save');
      let me = await outside(t, window);
      me.tap('begin:hop'); me.tap('row:add');
      await me.visits.finish(); me.visits.leave();
      const before = [...disk.drafts().values()][0];
      me = await outside(t, window, me.id);
      me.tap('row:add'); await me.visits.finish();
      if (saved) {
        assert.equal(JSON.parse([...disk.drafts().values()][0]).source.play.pictures.length, 8);
        disk.refuse.add('drafts.save');
      }
      me.tap('undo'); await me.visits.finish();
      assert.equal(me.v.editor.now().out.play.pictures.length, 7);
      assert.match(me.v.el.querySelector('.ed-state').textContent, /Not kept/);
      assert.equal(window.drafts.unsent().length, 1);
      assert.ok(window.animations.list('bit').drafts.some(one => one.id === me.id));
      me.visits.leave();
      disk.refuse.clear(); await window.drafts.flush();
      assert.equal(window.drafts.unsent().length, 0);
      const [after] = disk.drafts().values();
      if (saved) assert.equal(after, before);
      else assert.equal(JSON.parse(after).source.play.pictures.length, 7);
    }
  });

  test(`a refused replacement leaves the earlier draft through Back or Undo (${host})`, async t => {
    for (const hat of [false, true]) {
      const disk = world(host), window = await disk.open();
      t.after(() => window.close());
      let me = await outside(t, window, null, hat);
      if (hat) { me.tap('start:cap'); type(me.at('name'), 'Sunny'); }
      else { me.tap('begin:hop'); me.tap('row:add'); }
      await me.visits.finish(); me.visits.leave();
      const before = [...disk.drafts().values()];
      me = await outside(t, window, me.id, hat);
      if (hat) me.tap('start:wizard'); else { me.tap('play:anew'); me.tap('begin:still'); }
      disk.refuse.add('made.save');
      await until(() => me.at('use').getAttribute('aria-disabled') !== 'true');
      me.tap('use'); await me.visits.finish();
      assert.equal(me.visits.isOpen, true);
      assert.deepEqual([...disk.drafts().values()], before);
      if (!hat) me.tap('undo');
      await me.close();
      assert.deepEqual([...disk.drafts().values()], before);
      assert.equal(disk.made().size, 0);
      assert.deepEqual(await disk.gone(), { made: [], drafts: [] });
    }
  });

  test(`reopening a draft cancels its refused silent removal (${host})`, async t => {
    for (const use of [false, true]) {
      const disk = world(host), window = await disk.open(), me = await outside(t, window);
      t.after(() => window.close());
      me.tap('begin:hop'); me.tap('row:add'); await me.visits.finish();
      const before = [...disk.drafts().values()];
      disk.refuse.add('drafts.remove');
      if (use) {
        me.tap('play:anew'); me.tap('begin:still');
        await until(() => me.at('use').getAttribute('aria-disabled') !== 'true');
        me.tap('use');
      } else me.tap('undo');
      await me.visits.finish();
      me.visits.leave();
      assert.deepEqual([...disk.drafts().values()], before);
      assert.equal(window.drafts.unsent().length, 1);
      assert.equal(disk.made().size, Number(use));
      assert.ok((await window.animations.open('bit', { animation: me.id })).editor);
      assert.equal(window.drafts.unsent().length, 0);
      disk.refuse.clear(); await window.drafts.flush();
      assert.equal(window.drafts.unsent().length, 0);
      assert.deepEqual([...disk.drafts().values()], before);
      assert.deepEqual(await disk.gone(), { made: [], drafts: [] });
    }
  });

  test(`drafts after a fixed sequence of edits, refused writes and visits (${host})`, async t => {
    const random = randomFrom(219), pick = choices => choices[Math.floor(random() * choices.length)];
    for (const hat of [false, true]) {
      const disk = world(host);
      t.after(() => { for (const window of [...disk.windows]) window.close(); });
      let window = await disk.open(), me = await outside(t, window, null, hat);
      me.tap(hat ? 'start:cap' : 'begin:hop');
      if (!hat) me.tap('row:add');
      type(me.at('name'), 'First');
      await me.close();
      const animation = me.id;
      let expected = { pictures: hat ? 'cap' : 7, name: 'First' };
      for (let visit = 0; visit < 3; visit++) {
        window = await disk.open(); me = await outside(t, window, animation, hat);
        const states = [{ screen: expected, disk: expected }];
        let at = 0;
        const push = (screen, durable) => { states.splice(++at, states.length, { screen, disk: durable }); };
        for (let step = 0; step < 9; step++) {
          const action = pick(['template', 'name', 'undo', 'redo', 'hide', 'use']), { screen, disk: durable } = states[at];
          if (pick([false, true])) disk.refuse.add('drafts.save'); else disk.refuse.delete('drafts.save');
          if (action === 'template') {
            const pictures = hat ? screen.pictures === 'cap' ? 'wizard' : 'cap' : screen.pictures === 1 ? 6 : 1;
            if (hat) me.tap(`start:${pictures}`); else { me.tap('play:anew'); me.tap(pictures === 1 ? 'begin:still' : 'begin:hop'); }
            push({ ...screen, pictures }, durable);
          } else if (action === 'name') {
            const name = `Name ${visit} ${step}`;
            type(me.at('name'), name); me.v.editor.now();
            const changed = { ...screen, name };
            push(changed, changed);
          } else if (action === 'undo' && at > 0) { me.tap('undo'); at--; }
          else if (action === 'redo' && at < states.length - 1) { me.tap('redo'); at++; }
          else if (action === 'hide') {
            document.hidden = true;
            send(document, 'visibilitychange');
            document.hidden = false;
          } else if (action === 'use') {
            disk.refuse.add('made.save');
            await until(() => me.at('use').getAttribute('aria-disabled') !== 'true');
            me.tap('use'); await me.visits.finish();
            assert.equal(me.visits.isOpen, true);
            disk.refuse.delete('made.save');
          }
          const current = me.v.editor.now(), model = states[at].screen;
          assert.deepEqual({ pictures: hat ? current.hat.start : current.out.play.pictures.length, name: current.name }, model, `${visit} ${step} ${action}`);
        }
        expected = states[at].disk;
        disk.refuse.clear();
        if (visit % 2) await me.close();
        else {
          me.tap('back');
          if (me.visits.isOpen) me.tap('back');
          await window.drafts.flush();
          window.close();
        }
        const [text] = disk.drafts().values(), { source, name } = JSON.parse(text);
        assert.deepEqual({ pictures: hat ? source.start : source.play.pictures.length, name }, expected, `after visit ${visit}`);
      }
    }
  });

  test(`a name typed before a hat takes its shape stays with it after Back (${host})`, async t => {
    const disk = world(host), window = await disk.open(), me = await outside(t, window, null, true);
    t.after(() => window.close());
    type(me.at('name'), 'Sunny'); me.tap('start:cap');
    me.tap('back');
    assert.equal(me.at('name').value, 'Sunny');
    await me.close();
    assert.deepEqual([...disk.drafts().values()].map(text => {
      const { name, source } = JSON.parse(text);
      return [name, source.start];
    }), [['Sunny', 'cap']]);
  });

  test(`using the original template again updates the companion draft (${host})`, async t => {
    const disk = world(host), window = await disk.open(), page = openPage();
    const editor = createEditor(page.body, { source: bit, name: 'Bo', check: async design => ({ design }), onChange: (source, name) => window.drafts.keep(id, source, name) });
    t.after(() => { editor.destroy(); window.close(); });
    const at = name => page.find(`[data-focus="${name}"]`), tap = name => click(at(name));
    const use = async () => {
      await until(() => at('use').getAttribute('aria-disabled') !== 'true');
      tap('use'); await editor.using();
      await until(() => !page.find('.ed-play'));
      await window.drafts.flush();
    };
    tap('tab:moves'); await until(() => at('own:make').getAttribute('aria-disabled') !== 'true');
    tap('own:make'); tap('begin:hop'); await use();
    const first = editor.now().source, [play] = first.plays, pictures = () => JSON.parse(disk.drafts().get(id)).source.plays[0].pictures.length;
    tap(`own:change:${play.id}`); tap('row:add'); editor.now(); await window.drafts.flush();
    assert.equal(pictures(), 7);
    tap('play:anew'); tap('begin:hop'); await use();
    assert.equal(editor.now().source, first);
    assert.equal(pictures(), 6);
  });

  test(`a ready hat only stays after an edit or explicit use (${host})`, async t => {
    const disk = world(host);
    t.after(() => { for (const window of [...disk.windows]) window.close(); });
    let me = await outside(t, await disk.open(), null, true);
    me.tap('start:cap'); await me.close();
    assert.equal(disk.drafts().size, 0);
    me = await outside(t, await disk.open(), null, true);
    me.tap('start:cap'); type(me.at('name'), 'Sunny');
    await me.visits.finish();
    assert.equal(disk.drafts().size, 1);
    me.tap('undo'); await me.visits.finish();
    assert.equal(disk.drafts().size, 0);
    assert.deepEqual(await disk.gone(), { made: [], drafts: [] });
    type(me.at('name'), 'Sunny'); await me.close();
    const [edited] = disk.drafts().values();
    me = await outside(t, await disk.open(), me.id, true);
    me.tap('start:wizard'); await me.visits.finish();
    assert.equal(me.v.editor.now().hat.start, 'wizard');
    assert.deepEqual([...disk.drafts().values()], [edited]);
    await until(() => me.at('use').getAttribute('aria-disabled') !== 'true');
    me.tap('use'); await me.visits.finish();
    assert.equal(me.visits.isOpen, false);
    assert.equal(disk.made().size, 1);
  });

  test(`the editor puts a suggested side and its first stroke in the draft together (${host})`, async t => {
    const disk = world(host), window = await disk.open(), page = openPage(), sources = [];
    const editor = createEditor(page.body, { source: bit, name: 'Bo', check: async design => ({ design }), onChange(source, name) {
      sources.push(source);
      return window.drafts.keep(id, source, name);
    } });
    t.after(() => { editor.destroy(); window.close(); });
    const at = name => page.find(`[data-focus="${name}"]`), paper = at('grid');
    click(at('view:side'));
    assert.ok(page.find('.ed-made'));
    assert.match(page.find('.ed-top').textContent, /This is a suggestion/);
    assert.ok(at('do:side-empty') && at('tip:1'));
    assert.notEqual(at('tool:pencil').getAttribute('aria-disabled'), 'true');
    assert.equal(editor.now().source, bit);
    click(page.find('[data-color="#e5484d"]'));
    paper.focus();
    press(paper, 'ArrowRight'); press(paper, 'Enter');
    assert.deepEqual(sources.map(source => source.side.from), ['drawn']);
    assert.equal(page.find('.ed-made'), null);
    await window.drafts.flush();
    const [changed] = disk.drafts().values();
    assert.equal(JSON.parse(changed).source.side.from, 'drawn');
    click(at('undo'));
    await window.drafts.flush();
    assert.equal(editor.now().source, bit);
    assert.deepEqual(sources.map(source => source.side.from), ['drawn', 'front']);
    assert.ok(page.find('.ed-made'));
    click(at('redo')); await window.drafts.flush();
    assert.deepEqual([...disk.drafts().values()], [changed]);
    click(at('undo')); click(at('do:side-empty'));
    assert.ok(editor.now().source.side.art.every(row => /^\.+$/.test(row)));
  });
}

test('a host may close all of it while it’s told the last step, once the companion is back', async () => {
  for (const way of ['use', 'back']) {
    const page = openPage(), told = [], at = name => page.find(`[data-focus="${name}"]`), can = name => at(name) && at(name).getAttribute('aria-disabled') !== 'true';
    const editor = createEditor(page.body, { source: bit, name: 'Bo', check: async design => ({ design, notes: [] }), onChange(source) { told.push(source); if (page.find('.ed-play')) return; editor.destroy(); return Promise.reject(new Error('not kept')); } });
    click(at('tab:moves')); await until(() => can('own:make'), 'the way there');
    click(at('own:make')); click(at('begin:still')); if (way === 'back') click(at('row:add'));
    await until(() => can(way), way);
    // (Its last answer says no. Nobody is there to read that, so it isn't an error either that the page would report. The first Back leads to
    // where the pictures were chosen.)
    if (way === 'back') click(at(way));
    click(at(way)); await editor.using();                      // (null for Back: there is nothing to wait for)
    await new Promise(done => setTimeout(done));
    assert.deepEqual([told.at(-1).plays.length, told.at(-1).picks.idle?.length ?? 0, page.body.children.length], [1, way === 'use' ? 4 : 0, 0], way);
  }
});

test('back at the first question, and on with what is there, by its button or with Undo: the next time the question is as it was left', async t => {
  const page = openPage(), editor = createEditor(page.body, { name: 'Bo', check: async design => ({ design, notes: [] }) }), at = name => page.find(`[data-focus="${name}"]`);
  t.after(() => editor.destroy());
  click(at('start:templates')); await until(() => page.find('[data-shape="blob"]'), 'the templates');
  click(at('start:shape:blob'));
  assert.equal(editor.back(), true);
  click(at('start:size:24'));
  for (const on of ['start:goOn', 'undo']) {
    click(at(on));
    assert.equal(at('start:goOn'), null, on);
    assert.equal(editor.back(), true);
    assert.deepEqual([at('start:templates').getAttribute('aria-expanded'), page.find('.ed-sizes .on').textContent], ['true', '24'], on);
  }
});

test('the four arrows that move everything are one sign, turned', t => {
  const page = openPage(), editor = createEditor(page.body, { source: bit, name: 'Bo', check: async design => ({ design, notes: [] }) }), at = name => page.find(`[data-focus="${name}"]`);
  t.after(() => editor.destroy());
  click(at('tool:size'));
  // The squares of a sign, and the same a quarter turn on, to the right.
  const squares = way => [...at(`do:${way}`).querySelector('path').getAttribute('d').matchAll(/M(\d+) (\d+)h(\d+)/g)].flatMap(([, x, y, wide]) => Array.from({ length: +wide }, (_, i) => [+x + i, +y]));
  const turned = its => its.map(([x, y]) => [7 - y, x]), sorted = its => its.map(String).sort();
  for (const [way, next] of [['up', 'right'], ['right', 'down'], ['down', 'left'], ['left', 'up']]) assert.deepEqual(sorted(squares(next)), sorted(turned(squares(way))), `${way}, then ${next}`);
});

test('with its pointer play off a companion does nothing with the pointer, and the row’s head says so, whatever is picked', async t => {
  const own = keepPlay(bit, animated(bit, 'pointer', 1), { pick: true }).source, ready = { ...bit, picks: { pointer: 'nekochase' } };
  for (const [source, on, says] of [[own, true, own.plays[0].name], [own, false, 'Nothing'], [ready, true, 'Chases pointer'], [ready, false, 'Nothing']]) {
    const page = openPage(), editor = createEditor(page.body, { source, name: 'Bo', check: async design => ({ design, notes: [] }), isOn: () => on }), head = () => page.find('[data-focus="moment:pointer"] small')?.textContent;
    t.after(() => editor.destroy());
    click(page.find('[data-focus="tab:moves"]')); await until(() => head() === says, `“${says}” in the head, not “${head()}”`);
  }
  forAll.events = { pointer: false };
  t.after(() => { forAll.events = {}; });
  const page = openPage(), editor = createEditor(page.body, { source: own, name: 'Bo', check: async design => ({ design, notes: [] }), isOn: () => true });
  t.after(() => editor.destroy());
  click(page.find('[data-focus="tab:moves"]')); await until(() => page.find('[data-focus="moment:pointer"] small')?.textContent === 'Nothing', 'off for everyone is off, too');
});

test('that pointer play goes on again with “Use it” is told with the step, and holds when it’s opened again with that', async t => {
  const own = keepPlay(bit, animated(bit, 'pointer', 1), { pick: true }).source, wish = { enablePointer: true }, steps = [], used = [];
  const open = more => {
    const page = openPage(), editor = createEditor(page.body, { source: own, name: 'Bo', check: async design => ({ design, notes: [] }), isOn: () => false, ...more,
      onChange(...step) { steps.push(step); }, onDone({ source, enablePointer }) { used.push([source, enablePointer]); } });
    t.after(() => editor.destroy());
    const at = key => page.find(`[data-focus="${key}"]`);
    click(at('tab:moves'));
    return { at, editor, head: () => at('moment:pointer').querySelector('small').textContent, async uses() { const n = used.length; await until(() => at('use').getAttribute('aria-disabled') !== 'true', 'the preview'); click(at('use')); await until(() => used.length > n, 'it’s used'); return used.at(-1); } };
  };
  const first = open(), { name } = own.plays[0];
  await until(() => first.head() === 'Nothing', 'it’s off');
  click(first.at('moment:pointer')); click(first.at(`own:${id}`));
  assert.deepEqual(steps.map(([source, , more]) => [source === own || same(source, own), more]), [[true, wish]]);
  await until(() => first.head() === name, 'and will be on');
  first.editor.destroy();
  const again = open(wish);
  await until(() => again.head() === name, 'opened again it still will');
  assert.deepEqual(await again.uses(), [own, true]);
  assert.deepEqual(await open().uses(), [own, undefined], 'without that it stays off');
});

// (A copy of one of ours opens like that, and the copy can be the very same one twice.)
test('a source that begins gets a name for each of its colors, others each time, and one that goes on is the very same', t => {
  const page = openPage(), opened = own => { const editor = createEditor(page.body, { source: bit, name: 'Bo', check: async design => ({ design, notes: [] }), ...own }); t.after(() => editor.destroy()); return editor.now().source; };
  const [one, other] = [opened({ begins: true }), opened({ begins: true })], letters = Object.keys(bit.colors).sort();
  assert.deepEqual([one, other].map(({ names }) => Object.keys(names ?? {}).sort()), [letters, letters]);
  assert.ok(letters.every(ch => one.names[ch] !== other.names[ch]));
  assert.deepEqual([one, other].map(({ names, ...rest }) => rest), [bit, bit]);
  const again = opened({ source: one, begins: true });
  assert.ok(letters.every(ch => again.names[ch] !== one.names[ch]), 'also from one that has names');
  assert.deepEqual([opened(), opened({ source: one })].map((source, i) => source === [bit, one][i]), [true, true]);
});
