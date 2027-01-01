import { click, openPage, press, type, until } from './lib/pretend-page.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { EVERYONE, newMadeId, readDraft, readKept } from '../engine/made-file.js';
import { cleanSource } from '../maker/source.js';
import { world, quietly } from './lib/skin-hosts.mjs';
import { settle } from './lib/skin-windows.mjs';
import { STRINGS } from '../ui/strings.js';
import { createVisits } from '../ui/visits.js';
import { randomFrom } from '../preview/gallery/random.js';

class Watcher { observe() {} unobserve() {} disconnect() {} }
Object.assign(globalThis, { devicePixelRatio: 2, IntersectionObserver: Watcher, ResizeObserver: Watcher, location: { origin: 'https://app.test' }, getComputedStyle: () => ({ colorScheme: 'light' }),
  matchMedia: () => ({ matches: false, addEventListener() {}, removeEventListener() {} }), addEventListener() {}, removeEventListener() {} });
const { createEditor } = await import('../maker/editor/editor.js');
const { createPlayEditor } = await import('../maker/editor/play-editor.js');
const { createHatEditor } = await import('../maker/editor/hat-editor.js');
const { createSkinEditor } = await import('../maker/editor/skin-editor.js');

const bit = { ...cleanSource(JSON.parse(readFileSync(new URL('./maker/bit.json', import.meta.url), 'utf8'))), picks: {} };

async function open(window, kind, id = null, check = async design => ({ design })) {
  const page = openPage(), { drafts, runtime } = window, design = runtime.inspect.all.bit.design;
  const visits = createVisits({ drafts, runtime, undo: { say() {} }, redraw() {}, opened: el => page.body.append(el), closed: el => el.remove() });
  const whose = kind === 'hat' ? EVERYONE : 'bit', store = { hat: window.hats, animation: window.animations, skin: window.skins, companion: drafts }[kind];
  const what = { hat: 'hat', animation: 'out', skin: 'skin', companion: 'source' }[kind];
  const drawing = kind === 'companion', given = drawing
    ? { id: id ?? newMadeId(), editor: id ? await drafts.open(id) : { source: bit, name: 'Beginning' } }
    : await store.open('bit', id ? { [kind]: id } : kind === 'animation' ? { as: 'idle' } : {});
  assert.ok(given.editor && !given.editor.refused, given.refused?.text ?? given.editor?.refused?.text);
  const steps = [], mine = visits.add({
    what, unsent: store.unsent, isAbout: (v, one) => v.id === one.id,
    open(v, options) {
      if (kind === 'animation') return createPlayEditor(v.el, { ...given.editor, check, ...options,
        onDone({ name, ...out }, current) { return options.onDone({ name, out }, current); } });
      const make = { hat: createHatEditor, skin: createSkinEditor, companion: createEditor }[kind];
      return make(v.el, { design, ...given.editor, check, ...options });
    },
    keep(v, ...step) {
      steps.push(step);
      return drawing ? drafts.keep(v.id, step[0], step[1], step[2] ?? undefined) : store.keep(whose, v.id, ...step);
    },
    use: (v, value) => drawing ? drafts.use(v.id, value) : store.use(whose, v.id, kind === 'animation' ? { ...value.out, name: value.name } : value, 'bit'),
    nameOf: () => 'Mine', companion: () => 'bit', back() {}, used() {}, since: () => 'Used while editing', lost: (v, no) => no.refused?.text,
  });
  const v = mine.begin({ id: given.id, label: 'Mine' }), at = name => page.find(`[data-focus="${name}"]`);
  assert.ok(v);
  const tap = name => { assert.ok(at(name), name); click(at(name)); };
  const enabled = name => !!at(name) && at(name).getAttribute('aria-disabled') !== 'true' && !at(name).disabled;
  return { v, visits, at, tap, enabled, steps,
    name(text) { type(at('name'), text); press(at('name'), 'Enter'); v.editor.now(); },
    async use() { await until(() => enabled('use')); tap('use'); },
    async leave() { await visits.finish(); visits.leave(); await drafts.flush(); },
  };
}

function gate() {
  let release, reached = false;
  const held = new Promise(resolve => { release = resolve; });
  return { release, waiting: () => until(() => reached, 'the request is held', 500), async hold() { reached = true; await held; } };
}

function holdWrite(window, method, stop) {
  const usual = window.hook;
  window.hook = async (ask, what, args) => {
    if (method === what) { window.hook = usual; await stop.hold(); }
    return usual(ask, what, args);
  };
}

for (const host of ['preview', 'app']) {
  test(`Undo to the earlier shape during Use keeps the hat behind both shapes (${host})`, async t => {
    const disk = world(host), window = await disk.open(), stop = gate();
    t.after(() => { stop.release(); for (const tab of [...disk.windows]) tab.close(); });
    let me = await open(window, 'hat');
    me.tap('start:cap'); me.name('My cap');
    await me.leave();
    const [cap] = [...disk.drafts().values()].map(readDraft);
    me = await open(window, 'hat', me.v.id);
    me.tap('start:wizard'); me.tap('start:crown');
    holdWrite(window, 'made.save', stop);
    await me.use();
    try {
      await stop.waiting();
      me.tap('undo');
      assert.equal(me.v.editor.now().hat.start, 'wizard');
    } finally { stop.release(); }
    await me.leave();
    await disk.restart();
    assert.deepEqual([...disk.drafts().values()].map(text => readDraft(text).source.hat.rows), [cap.source.hat.rows]);
  });

  test(`Use captures the draft before sending the Undo made during its check (${host})`, async t => {
    const disk = world(host), w = await disk.open(), stop = gate();
    t.after(() => { stop.release(); for (const tab of [...disk.windows]) tab.close(); });
    const id = await opening(w, 'animation', false, true);
    const me = await open(w, 'animation', id, async design => { await stop.hold(); return { design }; });
    me.tap('play:anew'); me.tap('begin:breathe');
    me.tap('play:anew'); me.tap('begin:still');
    assert.equal(me.steps.length, 0);
    await me.use();
    try { await stop.waiting(); me.tap('undo'); } finally { stop.release(); }
    await me.v.editor.using();
    await me.leave();
    assert.ok(me.steps.every(([out]) => !out || out.play.pictures.length > 1), 'Use never sent the still template as a step');
    assert.deepEqual([...disk.drafts().values()].map(text => readDraft(text).source.play.pictures.length), [6]);
  });

  test(`Undo during Use opens and updates the same animation next time (${host})`, async t => {
    const disk = world(host), w = await disk.open(), stop = gate();
    t.after(() => { stop.release(); for (const tab of [...disk.windows]) tab.close(); });
    const id = await opening(w, 'animation', false, true);
    let me = await open(w, 'animation', id);
    me.tap('row:add');
    await w.drafts.flush();
    holdWrite(w, 'made.save', stop);
    await me.use();
    try { await stop.waiting(); me.tap('undo'); } finally { stop.release(); }
    await me.v.editor.using();
    await me.leave();
    const [openingDraft] = [...disk.drafts().values()].map(readDraft);
    assert.ok(openingDraft.was, 'the draft was based on the animation now in use');
    assert.equal(openingDraft.source.play.pictures.length, 6);
    me = await open(await disk.restart(), 'animation', id);
    await me.use(); await me.leave();
    assert.deepEqual([...disk.made().values()].map(text => readKept(text).play.pictures.length), [6]);
  });

  test(`Undo of Discard restores a draft even when earlier removal was refused (${host})`, async t => {
    const disk = world(host), w = await disk.open();
    t.after(() => { for (const tab of [...disk.windows]) tab.close(); });
    const me = await open(w, 'animation');
    me.tap('begin:hop'); me.tap('row:add'); await me.visits.finish();
    disk.refuse.add('drafts.remove');
    me.tap('undo'); await me.leave();
    assert.equal(w.drafts.unsent().length, 1);
    disk.refuse.clear();
    assert.equal((await w.animations.discard('bit', me.v.id)).id, me.v.id);
    assert.equal((await w.animations.undoDiscard('bit', me.v.id)).id, me.v.id);
    await w.drafts.flush();
    await disk.restart();
    assert.deepEqual([...disk.drafts().values()].map(text => readDraft(text).source.play.pictures.length), [7]);
  });

  test(`opening waits for a silent removal already on its way (${host})`, async t => {
    const disk = world(host), w = await disk.open(), stop = gate();
    t.after(() => { stop.release(); for (const tab of [...disk.windows]) tab.close(); });
    const me = await open(w, 'animation');
    me.tap('begin:hop'); me.tap('row:add'); await me.visits.finish();
    holdWrite(w, 'drafts.remove', stop);
    me.tap('undo'); me.v.editor.now();
    await stop.waiting();
    me.visits.leave();
    let opened = false;
    const answer = w.animations.open('bit', { animation: me.v.id }).then(value => { opened = true; return value; });
    try { await settle(); assert.equal(opened, false); } finally { stop.release(); }
    assert.equal((await answer).refused.code, 'gone');
    assert.equal(disk.drafts().size, 0);
  });
}

const kinds = ['animation', 'hat', 'skin', 'companion'];
const moments = ['check', 'made.save', 'drafts.remove'];
const actions = ['undo', 'undo twice', 'redo', 'edit', 'back'];

function picture(kind, editor) {
  const { name, out, hat, skin, source } = editor.now();
  return shape(kind, name, { play: out?.play, hat, skin, source });
}
function shape(kind, name, { play, hat, skin, source }) {
  if (kind === 'animation' && play) return [name ?? play.name, play.pictures.map(one => one.art.map(row => row.replace(/[^.]/g, '#')))];
  if (kind === 'hat' && hat) return [name ?? hat.name, hat.rows];
  if (kind === 'skin' && skin) return [name ?? skin.name, { colors: skin.colors, eyes: skin.eyes, painted: skin.painted }];
  if (kind === 'companion' && source) return [name, source.front.art];
  return null;
}
async function found(disk, kind) {
  const gone = await disk.gone();
  const drafts = [...disk.drafts().values(), ...gone.drafts].map(text => {
    const { source, name } = readDraft(text);
    return shape(kind, name, kind === 'companion' ? { source } : source);
  });
  const used = [...disk.made().values(), ...gone.made].map(text => {
    const kept = readKept(text, { source: true });
    return shape(kind, kept.name ?? kept.design?.name, kept);
  });
  return [...drafts, ...used].filter(Boolean);
}
async function begin(me, kind) {
  if (kind === 'animation') me.tap('begin:hop');
  if (kind === 'hat') me.tap('start:cap');
  if (kind === 'skin') {
    me.tap('tool:pencil');
    const grid = me.at('grid');
    grid.focus();
    for (let i = 0; i < 6; i++) press(grid, 'ArrowRight');
    for (let i = 0; i < 6; i++) press(grid, 'ArrowDown');
    press(grid, ' ');
    assert.ok(me.v.editor.now().skin, 'the skin was colored');
  }
}
async function opening(window, kind, used, earlier) {
  if (!used && !earlier) return null;
  let me = await open(window, kind);
  await begin(me, kind);
  me.name('Opening');
  if (used) await me.use();
  await me.leave();
  if (used && earlier) {
    me = await open(window, kind, me.v.id);
    me.name('Earlier');
    await me.leave();
  }
  return me.v.id;
}

for (const kind of ['hat', 'skin']) test(`undo to the opening of a kept ${kind} restores its draft`, async t => {
  const disk = world('app'), window = await disk.open();
  t.after(() => window.close());
  const id = await opening(window, kind, true, false), kept = [...disk.made().values()];
  for (const earlier of [false, true]) {
    if (earlier) {
      const me = await open(window, kind, id);
      me.name('Earlier changes');
      await me.leave();
    }
    const before = [...disk.drafts()];
    assert.equal(before.length, Number(earlier));
    for (const saved of [false, true]) {
      const me = await open(window, kind, id);
      me.name('This visit');
      if (saved) {
        await window.drafts.flush();
        assert.equal(readDraft([...disk.drafts().values()][0]).name, 'This visit');
      }
      me.tap('undo');
      await me.leave();
      assert.deepEqual([...disk.drafts()], before, `earlier draft ${earlier}, saved edit ${saved}`);
      assert.deepEqual([...disk.made().values()], kept);
    }
  }
});

async function sequence(disk, kind, when, act, earlier, used, refuse) {
  const window = await disk.open(), stop = gate();
  let me;
  try {
    const id = await opening(window, kind, used, earlier);
    let checking = false;
    me = await open(window, kind, id, async design => {
      if (checking) await stop.hold();
      return { design };
    });
    if (!id) await begin(me, kind);
    const hasTemplates = kind === 'animation' || kind === 'hat';
    const behind = earlier && hasTemplates && act !== 'redo' && picture(kind, me.v.editor);
    const templates = [];
    if (behind) {
      for (const key of kind === 'animation' ? ['breathe', 'still'] : ['wizard', 'crown']) {
        if (kind === 'animation') me.tap('play:anew');
        me.tap(kind === 'animation' ? `begin:${key}` : `start:${key}`);
        templates.push(picture(kind, me.v.editor));
      }
    } else {
      me.name('During this visit');
      me.name('Ready to use');
      if (act === 'redo') me.tap('undo');
    }
    await window.drafts.flush();
    await until(() => me.enabled('use'));
    checking = when === 'check';
    const hatCheck = checking && kind === 'hat';               // Its file check resolves before the next task.
    if (!checking) holdWrite(window, when, stop);
    const using = picture(kind, me.v.editor);
    me.tap('use');
    if (!hatCheck) await stop.waiting();
    if (refuse) disk.refuse.add(refuse);
    if (act === 'undo' || act === 'undo twice') {
      me.tap('undo');
      if (act === 'undo twice') me.tap('undo');
    } else if (act === 'edit') me.name('While using');
    else if (act === 'redo') me.tap('redo');
    const leaving = picture(kind, me.v.editor);
    if (act === 'back') me.tap('back');
    stop.release();
    await me.v.editor.using();
    if (refuse) disk.refuse.clear();
    await me.leave();
    await disk.restart();
    const files = await found(disk, kind);
    const quiet = behind && templates.some(one => JSON.stringify(one) === JSON.stringify(leaving));
    const untouched = !id && hasTemplates && act === 'undo twice';
    const want = untouched ? null : quiet && (act !== 'back' || !files.some(one => JSON.stringify(one) === JSON.stringify(using))) ? behind : leaving;
    assert.ok(want === null || files.some(([name, art]) => (!want[0] || name === want[0]) && JSON.stringify(art) === JSON.stringify(want[1])), JSON.stringify({ want, files }));
  } finally {
    stop.release();
    me?.visits.leave({ destroying: true });
    for (const tab of [...disk.windows]) tab.close();
  }
}

// The disk is full, or whatever else is in the way of that write. isFull: of the unfinished one, too.
for (const host of ['preview', 'app']) for (const kind of kinds) test(`“Use it” can’t be saved: all stays open and says so, and once there’s room the same button does it (${host}, ${kind})`, async t => {
  for (const used of [false, true]) for (const isFull of [false, true]) await t.test(`${used ? 'used before' : 'a new one'}${isFull ? ', and the draft can’t be saved either' : ''}`, () => quietly(async () => {
    const disk = world(host), window = await disk.open(), id = await opening(window, kind, used, false), me = await open(window, kind, id);
    try {
      if (!id) await begin(me, kind);
      me.name('This visit');
      await window.drafts.flush();
      const onDisk = () => [disk.made(), disk.drafts()].map(files => [...files]), before = onDisk(), earlier = picture(kind, me.v.editor);
      assert.equal(before[1].length, 1);
      disk.refuse.add('made.save');
      if (isFull) disk.refuse.add('drafts.save');
      me.name('Ready to use');
      const ready = picture(kind, me.v.editor), press = async () => { await me.use(); await me.v.editor.using(); await settle(); };
      for (let n = 0; n < 2; n++) {
        await press();
        assert.deepEqual([me.visits.isOpen, picture(kind, me.v.editor), me.at('name').value], [true, ready, 'Ready to use'], 'it’s open as it was');
        assert.deepEqual(me.visits.notices().map(({ text }) => text), [STRINGS[isFull ? 'made.draft.no.write-failed' : 'made.draft.use.write-failed']]);
        assert.deepEqual(onDisk()[0], before[0], 'what is in use is as before');
        assert.deepEqual([...disk.drafts().values()].map(text => readDraft(text).name), [isFull ? 'This visit' : 'Ready to use']);
      }
      me.tap('undo'); assert.deepEqual(picture(kind, me.v.editor), earlier, 'Undo goes on from there');
      me.tap('redo'); assert.deepEqual(picture(kind, me.v.editor), ready);
      disk.refuse.clear();
      await press();
      await me.visits.finish();
      assert.deepEqual([me.visits.isOpen, me.visits.notices(), disk.made().size, disk.drafts().size], [false, [], 1, 0]);
      const [[, text]] = disk.made(), kept = readKept(text, { source: true });
      assert.equal(JSON.stringify(shape(kind, kept.name ?? kept.design?.name, kept)), JSON.stringify(ready));
    } finally { me.visits.leave({ destroying: true }); for (const tab of [...disk.windows]) tab.close(); }
  }));
});

for (const host of ['preview', 'app']) for (const kind of kinds) test(`leaving during Use preserves the drawing (${host}, ${kind})`, async t => {
  for (const when of moments) for (const action of actions) for (const earlier of [false, true]) for (const used of [false, true]) {
    await t.test(`${when}, ${action}, earlier draft ${earlier}, already used ${used}`, () => sequence(world(host), kind, when, action, earlier, used));
  }
});

for (const host of ['preview', 'app']) test(`steps during held and refused writes (${host})`, async () => {
  const random = randomFrom(219), pick = choices => choices[Math.floor(random() * choices.length)];
  for (let i = 0; i < 24; i++) await quietly(() => sequence(world(host), pick(kinds), pick(moments), pick(actions),
    pick([false, true]), pick([false, true]), pick(['drafts.save', 'made.save', 'drafts.remove'])));
});
