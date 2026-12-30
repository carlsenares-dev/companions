import { skinWindows, settle } from './lib/skin-windows.mjs';
import { earlierApp } from './lib/earlier-app.mjs';
import { keptApp } from './lib/kept-app.mjs';
import { design } from './live-runtime.mjs';
import assert from 'node:assert/strict';
import './lib/files-from-others.mjs';
import nodeTest from 'node:test';
import { readDraft, readKept, writeDraft } from '../engine/made-file.js';
import { writeSkin } from '../engine/own-file.js';
import { openColoring } from '../maker/coloring.js';
import { createSkins } from '../maker/own-skins.js';
import { emptySource, paint } from '../maker/source.js';
import { build } from '../maker/plans/free.js';
import { bindMade } from '../runtime/made.js';

const bit = 'bit', medusa = 'medusa', original = 'original';
const idFor = n => `my-${String(n).padStart(12, '0')}`;
const firstId = idFor(1), secondId = idFor(2);
const copper = '#b56132', blue = '#3674a9', pink = '#b63e76';
const sorted = ids => [...ids].sort();
const hasId = /^my-[a-z0-9]{12}$/;
const time = 'the app is still answering';

function test(name, options, run) {
  return nodeTest(name, options, async t => {
    try { await run(t); } catch (error) {
      if (typeof error.stack === 'string') {
        error.stack = error.stack.replaceAll(new URL('../', import.meta.url).href, '');
      }
      throw error;
    }
  });
}

function accepted(answer, id = answer?.id) {
  assert.equal(answer?.refused, undefined, 'the request should succeed');
  assert.match(answer?.id ?? '', hasId);
  assert.equal(answer.id, id);
  return answer;
}

function words(text) {
  assert.equal(typeof text, 'string', 'the answer should explain what happened');
  assert.match(text.trim(), /\p{L}.*\s+.*\p{L}/u, 'the notice should use words a person can read');
  return text;
}

function refused(answer, code) {
  assert.equal(typeof answer?.refused?.code, 'string', 'the answer should explain the refusal');
  if (code) assert.equal(answer.refused.code, code);
  return words(answer.refused.text);
}

// A drawing that is used under the id of a skin's draft (no menu does it) is kept beside it, under an id of its own.
function keptBeside(answer, id, made, says) {
  assert.equal(answer.became, 'as-new');
  words(answer.text);
  assert.ok(answer.id !== id && made.has(answer.id) && made.size === 1);
  assert.ok(says, 'the unfinished skin stays as it was');
}

function observed(promise) {
  const state = { done: false };
  Promise.resolve(promise).then(
    value => Object.assign(state, { done: true, value }),
    () => Object.assign(state, { done: true, threw: true }),
  );
  return state;
}

function scenario(name, run) {
  test(name, { timeout: 15_000 }, async t => {
    t.mock.timers.enable({ apis: ['setTimeout'] });
    const tick = async (ms = 850) => { await settle(); t.mock.timers.tick(ms); await settle(); };
    const finish = async (promise, notice = time) => {
      const state = observed(promise);
      for (let turn = 0; turn < 8 && !state.done; turn++) await tick();
      assert.equal(state.done, true, notice);
      assert.equal(state.threw, undefined, 'the call should answer without throwing');
      return state.value;
    };
    const world = options => {
      const app = skinWindows(options);
      t.after(() => app.windows.filter(window => !window.closed).forEach(window => window.close()));
      return app;
    };
    await run({ finish, skip: why => t.skip(why), tick, world });
  });
}

function gate(window, command, mode = 'late') {
  let resume;
  const released = new Promise(resolve => { resume = resolve; });
  let calls = 0;
  window.hook = async (go, what) => {
    if (what !== command) return go();
    calls++;
    if (mode === 'refused') throw { code: 'write-failed', message: 'The app could not write the change.' };
    if (mode === 'never') return new Promise(() => {});
    await released;
    return go();
  };
  return {
    get calls() { return calls; },
    release() { window.hook = null; resume(); },
  };
}

function painted(opened, color, name = opened.editor.name) {
  const { design: bare, ...options } = opened.editor;
  const coloring = openColoring(bare, { ...options, name });
  coloring.choose(['B'], color);
  const skin = coloring.result();
  assert.equal(skin?.colors?.B, color, 'the editor should color Bit');
  return { skin, name };
}

function sample(id, color, name, companion = bit) {
  const coloring = openColoring(design(companion), { id, name });
  coloring.choose(['B'], color);
  const skin = coloring.result();
  assert.equal(skin?.colors?.B, color, 'the editor should provide a colored skin');
  return skin;
}

const fileFor = (id, color, name, owner = bit) => writeSkin({ for: owner, skin: sample(id, color, name) });
const stored = (app, id) => readKept(app.files.made.get(id) ?? '').skin;
const row = (window, id, owner = bit) => window.skins.list(owner).skins.find(skin => skin.id === id);
const draftRow = (window, id, owner = bit) => window.skins.list(owner).drafts.find(draft => draft.id === id);

function wearing(app, window, chosen, worn = chosen, owner = bit) {
  assert.equal(app.chosen(owner), chosen, 'the app should remember the choice');
  assert.equal(window.chosen(owner), chosen, 'the window should remember the choice');
  assert.deepEqual(window.skins.list(owner).skins.filter(skin => skin.worn).map(skin => skin.id),
    worn === original ? [] : [worn], 'only the skin in use should be marked as worn');
}

async function edit(finish, window, color = copper, name = 'Sunset', id) {
  const opened = accepted(await finish(window.skins.open(bit, { skin: id })), id);
  const work = painted(opened, color, name);
  accepted(await finish(window.skins.keep(bit, opened.id, work.skin, work.name)), opened.id);
  return { id: opened.id, work };
}

async function importSkin(finish, window, id = firstId, color = copper, name = 'Sunset') {
  return accepted(await finish(window.made.takeIn(fileFor(id, color, name))), id);
}

async function pair(finish, window) {
  await importSkin(finish, window);
  const taken = accepted(await finish(window.made.takeIn(fileFor(firstId, blue, 'Rain'), { how: 'both', like: firstId })));
  assert.notEqual(taken.id, firstId);
  accepted(await finish(window.skins.wear(bit, firstId)), firstId);
  return taken;
}

const use = (window, { id, work }) => window.skins.use(bit, id, work);

scenario('Bit’s draft comes back after the window closes and the finished colors survive changing, renaming, deleting and Undo.', async ({ finish, world }) => {
  const app = world();
  let window = await app.start();
  const opened = accepted(await finish(window.skins.open(bit)));
  const { id } = opened;
  assert.equal(opened.from, 'new');
  const check = (name, draft, chosen, worn, kept, color) => {
    assert.deepEqual(window.skins.list(bit).skins.map(item => [item.id, item.name, item.draft]), kept ? [[id, name, draft]] : []);
    assert.deepEqual(window.skins.list(bit).drafts.map(item => [item.id, item.name]), !kept && draft ? [[id, name]] : []);
    assert.deepEqual([...app.files.made.keys()], kept ? [id] : []);
    assert.equal(app.files.drafts.size, Number(draft));
    if (kept) assert.equal(stored(app, id)?.colors.B, color);
    wearing(app, window, chosen, worn);
  };
  check(null, false, original, original, false);
  const { design: bare, ...options } = opened.editor;
  let coloring = openColoring(bare, { ...options, name: 'Sunset' });
  for (const color of [copper, blue]) {
    coloring.choose(['B'], color);
    accepted(await finish(window.skins.keep(bit, id, coloring.result(), 'Sunset')), id);
    assert.equal(app.draftOf(id)?.source.skin.colors.B, color);
    check('Sunset', true, original, original, false);
  }
  window.close();
  window = await app.start();
  check('Sunset', true, original, original, false);
  const reopened = accepted(await finish(window.skins.open(bit, { skin: id })), id);
  assert.equal(reopened.from, 'draft');
  assert.equal(reopened.editor.skin.colors.B, blue);
  coloring = openColoring(reopened.editor.design, reopened.editor);
  coloring.choose(['B'], pink);
  accepted(await finish(window.skins.keep(bit, id, coloring.result(), 'Sunset')), id);
  assert.equal(app.draftOf(id)?.source.skin.colors.B, pink);
  check('Sunset', true, original, original, false);
  accepted(await finish(window.skins.use(bit, id, { skin: coloring.result(), name: 'Sunset' })), id);
  check('Sunset', false, id, id, true, pink);
  const takenOff = await finish(window.skins.wear(bit, null));
  assert.equal(takenOff?.refused, undefined);
  assert.ok(Object.hasOwn(takenOff, 'id'));
  check('Sunset', false, original, original, true, pink);
  accepted(await finish(window.skins.wear(bit, id)), id);
  check('Sunset', false, id, id, true, pink);
  const changed = await edit(finish, window, blue, 'Sunset', id);
  check('Sunset', true, id, id, true, pink);
  accepted(await finish(use(window, changed)), id);
  check('Sunset', false, id, id, true, blue);
  accepted(await finish(window.skins.rename(bit, id, 'Blue hour')), id);
  check('Blue hour', false, id, id, true, blue);
  const exact = app.files.made.get(id);
  const removed = accepted(await finish(window.skins.remove(bit, id)), id);
  check('Blue hour', false, id, original, false);
  assert.deepEqual(window.skins.list(bit).missing, { id, name: 'Blue hour', why: 'gone' });
  accepted(await finish(window.skins.restore(bit, id, removed.rev)), id);
  check('Blue hour', false, id, id, true, blue);
  assert.equal(app.files.made.get(id), exact);
});

scenario('The skin editor is available for Bit and Medusa and refuses to open for a companion that is absent.', async ({ finish, world }) => {
  const app = world({ designs: { bit: design(bit), medusa: design(medusa) } }), window = await app.start();
  assert.equal(window.skins.canHave(bit), true);
  assert.equal(window.skins.canHave(medusa), true);
  assert.equal(window.skins.canHave('away'), false);
  refused(await finish(window.skins.open('away')));
  const opened = accepted(await finish(window.skins.open(medusa)));
  assert.equal(opened.editor.design.id, medusa);
  assert.deepEqual(window.skins.list(medusa).skins, []);
  assert.equal(app.files.drafts.size, 0);
});

scenario('A blank skin leaves no file and a window can report a stroke that has yet to reach the app.', async ({ finish, world }) => {
  const app = world(), window = await app.start();
  const opened = accepted(await finish(window.skins.open(bit)));
  accepted(await finish(window.skins.keep(bit, opened.id, null, '')), opened.id);
  assert.equal(app.files.drafts.size, 0);
  const events = [];
  const stop = window.skins.on((...args) => events.push(args));
  const work = painted(opened, copper, 'Copper coat');
  const pending = window.skins.keep(bit, opened.id, work.skin, work.name);
  await settle();
  assert.ok(window.skins.unsent().some(item => item.for === bit && item.id === opened.id));
  await finish(window.skins.flush());
  accepted(await finish(pending), opened.id);
  assert.deepEqual(window.skins.unsent(), []);
  assert.ok(events.some(([owner]) => owner === bit));
  stop();
});

const useSteps = [
  { command: 'made.save', label: 'saving the skin file', kept: false, worn: false },
  { command: 'settings.save', label: 'saving the choice', kept: true, worn: false },
  { command: 'drafts.remove', label: 'ending the draft', kept: true, worn: true },
];

for (const step of useSteps) {
  for (const mode of ['refused', 'late', 'never']) {
    const title = {
      refused: step.kept && step.worn ? 'A draft that can’t go after Use it says nothing new, bothers nobody and goes at the next start.' : `Use it preserves the colors and explains the refusal when the app refuses ${step.label}.`,
      late: `Use it keeps the draft while the app delays ${step.label} and finishes when the answer comes.`,
      never: `The colors are still recoverable when the app never answers about ${step.label} during Use it.`,
    }[mode];
    scenario(title, async ({ finish, tick, world }) => {
      const app = world(), window = await app.start();
      const entry = await edit(finish, window);
      const barrier = gate(window, step.command, mode);
      const pending = use(window, entry);
      const state = observed(pending);
      await tick();
      assert.ok(barrier.calls, `Use it should ask about ${step.label}`);
      assert.equal(app.draftOf(entry.id)?.source.skin.colors.B, copper, 'the pressed colors should still be in the draft');
      assert.equal(draftRow(window, entry.id)?.name ?? row(window, entry.id)?.name, 'Sunset');
      assert.equal(stored(app, entry.id)?.colors.B, step.kept ? copper : undefined);
      assert.equal(app.chosen(bit), step.worn ? entry.id : original);
      if (mode === 'never') {
        window.close();
        const reopened = await app.start();
        const result = accepted(await finish(reopened.skins.open(bit, { skin: entry.id })), entry.id);
        // (Once the skin is saved its draft says nothing new.)
        assert.equal(result.from, step.kept ? 'kept' : 'draft');
        assert.equal(result.editor.skin.colors.B, copper);
        if (state.done) refused(state.value);
      } else if (mode === 'refused' && step.command === 'drafts.remove') {
        // Everything a person wanted is done, and what is left says nothing new: it goes at the next start.
        accepted(await finish(pending), entry.id);
        wearing(app, window, entry.id);
        assert.equal(row(window, entry.id).draft, false);
        window.close();
        await finish((await app.start()).skins.ready);
        assert.equal(app.draftOf(entry.id), null);
      } else if (mode === 'refused') {
        const answer = await finish(pending);
        assert.match(refused(answer), /draft|still|again|kept|saved|try|remain/i);
        if (step.kept) assert.equal(answer.id, entry.id, 'the answer should identify the skin already saved');
        wearing(app, window, step.worn ? entry.id : original);
        assert.equal(app.draftOf(entry.id)?.source.skin.colors.B, copper);
      } else {
        assert.equal(state.done, false, 'Use it should wait for this step');
        barrier.release();
        accepted(await finish(pending), entry.id);
        assert.equal(app.draftOf(entry.id), null);
        assert.equal(stored(app, entry.id)?.colors.B, copper);
        wearing(app, window, entry.id);
      }
    });
  }
}

scenario('Coloring while Use it is saving leaves the new stroke in the draft and wears the colors that were submitted.', async ({ finish, tick, world }) => {
  const app = world(), window = await app.start();
  const entry = await edit(finish, window);
  const barrier = gate(window, 'made.save');
  const pending = use(window, entry);
  await tick();
  assert.ok(barrier.calls, 'Use it should have reached the file');
  const newer = { ...entry.work.skin, colors: { ...entry.work.skin.colors, B: pink } };
  const stillColoring = window.skins.keep(bit, entry.id, newer, entry.work.name);
  await tick();
  barrier.release();
  accepted(await finish(pending), entry.id);
  accepted(await finish(stillColoring), entry.id);
  assert.equal(stored(app, entry.id)?.colors.B, copper);
  assert.equal(app.draftOf(entry.id)?.source.skin.colors.B, pink);
  assert.equal(row(window, entry.id)?.draft, true);
  wearing(app, window, entry.id);
});

scenario('A missing or non-fitting replacement leaves the original skin and its choice where they were.', async ({ finish, world }) => {
  const app = world(), window = await app.start();
  await importSkin(finish, window);
  accepted(await finish(window.skins.wear(bit, firstId)), firstId);
  const text = app.files.made.get(firstId);
  const foreign = writeSkin({ for: bit, skin: { id: secondId, name: 'Different figure',
    palette: { Z: '#123456' }, colors: { Z: blue }, inks: {}, drawings: { front: { on: ['ZZ', 'ZZ'], plain: true } } } });
  refused(await finish(window.skins.replace(bit, firstId, secondId)));
  accepted(await finish(window.made.takeIn(foreign)), secondId);
  assert.equal(row(window, secondId)?.look?.what, 'another');
  refused(await finish(window.skins.replace(bit, firstId, secondId)));
  assert.equal(app.files.made.get(firstId), text);
  assert.equal(app.files.made.get(secondId), foreign);
  wearing(app, window, firstId);
});

for (const step of [
  { command: 'settings.save', label: 'the new choice', chosen: false },
  { command: 'made.remove', label: 'the old file’s deletion', chosen: true },
]) {
  for (const mode of ['refused', 'late', 'never']) {
    const title = {
      refused: `Replace keeps both files and explains what stayed when the app refuses ${step.label}.`,
      late: `Replace keeps both files while the app delays ${step.label} and finishes when the answer comes.`,
      never: `Both files can still be found when the app never answers about ${step.label} during Replace.`,
    }[mode];
    scenario(title, async ({ finish, tick, world }) => {
      const app = world(), window = await app.start(), taken = await pair(finish, window);
      const originals = new Map(app.files.made);
      const barrier = gate(window, step.command, mode);
      const pending = window.skins.replace(bit, firstId, taken.id);
      const state = observed(pending);
      await tick();
      assert.ok(barrier.calls, `Replace should ask about ${step.label}`);
      assert.deepEqual(app.files.made, originals);
      const choice = step.chosen ? taken.id : firstId;
      assert.equal(app.chosen(bit), choice);
      if (mode === 'never') {
        window.close();
        const reopened = await app.start();
        wearing(app, reopened, choice);
        assert.deepEqual(sorted(reopened.skins.list(bit).skins.map(item => item.id)), sorted(originals.keys()));
        if (state.done) refused(state.value);
      } else if (mode === 'refused') {
        assert.match(refused(await finish(pending)), /still|both|remain|kept|left/i);
        wearing(app, window, choice);
      } else {
        assert.equal(state.done, false, 'Replace should wait for this step');
        barrier.release();
        const answer = accepted(await finish(pending), taken.id);
        assert.deepEqual([...app.files.made], [[taken.id, originals.get(taken.id)]]);
        wearing(app, window, taken.id);
        accepted(await finish(window.skins.restore(bit, firstId, answer.rev)), firstId);
        assert.deepEqual(app.files.made, originals);
        wearing(app, window, firstId);
      }
    });
  }
}

for (const mode of ['refused', 'late', 'never']) {
  scenario({
    refused: 'When Undo cannot restore the file it explains the refusal and the old skin is still available to restore.',
    late: 'Undo leaves the replacement on while the old file’s return is delayed and restores the former choice when it returns.',
    never: 'When Undo never hears back about the file the replacement and the deleted original are still recoverable.',
  }[mode], async ({ finish, tick, world }) => {
    const app = world(), window = await app.start(), taken = await pair(finish, window);
    const old = app.files.made.get(firstId);
    const replaced = accepted(await finish(window.skins.replace(bit, firstId, taken.id)), taken.id);
    const barrier = gate(window, 'made.restore', mode);
    const pending = window.skins.restore(bit, firstId, replaced.rev);
    const state = observed(pending);
    await tick();
    assert.ok(barrier.calls, 'Undo should ask the app for the deleted file');
    assert.equal(app.files.made.has(firstId), false);
    assert.equal((await window.host.deleted()).all.find(item => item.id === firstId)?.text, old);
    wearing(app, window, taken.id);
    if (mode === 'refused') refused(await finish(pending));
    if (mode === 'late') {
      assert.equal(state.done, false);
      barrier.release();
      accepted(await finish(pending), firstId);
      assert.equal(app.files.made.get(firstId), old);
      wearing(app, window, firstId);
    } else {
      window.close();
      const reopened = await app.start();
      accepted(await finish(reopened.skins.restore(bit, firstId, replaced.rev)), firstId);
      assert.equal(app.files.made.get(firstId), old);
    }
  });
}

for (const mode of ['refused', 'late', 'never']) {
  scenario({
    refused: 'If Undo brings the file back but cannot save the old choice it explains that the file is back.',
    late: 'The old file is back while Undo waits for the choice and the choice is saved when the answer comes.',
    never: 'The old file stays back even if Undo never hears whether its choice could be saved.',
  }[mode], async ({ finish, tick, world }) => {
    const app = world(), window = await app.start(), taken = await pair(finish, window);
    const old = app.files.made.get(firstId);
    const replaced = accepted(await finish(window.skins.replace(bit, firstId, taken.id)), taken.id);
    const barrier = gate(window, 'settings.save', mode);
    const pending = window.skins.restore(bit, firstId, replaced.rev);
    const state = observed(pending);
    await tick();
    assert.ok(barrier.calls, 'Undo should ask the app to save the previous choice');
    assert.equal(app.files.made.get(firstId), old);
    assert.equal(stored(app, taken.id)?.colors.B, blue);
    assert.equal(app.chosen(bit), taken.id);
    if (mode === 'refused') {
      assert.match(refused(await finish(pending)), /back|restored|still|kept/i);
      wearing(app, window, taken.id);
    } else if (mode === 'late') {
      assert.equal(state.done, false);
      barrier.release();
      accepted(await finish(pending), firstId);
      wearing(app, window, firstId);
    } else {
      window.close();
      const reopened = await app.start();
      wearing(app, reopened, taken.id);
      assert.equal(row(reopened, firstId)?.name, 'Sunset');
    }
  });
}

scenario('Undo puts an old file back beside its replacement and leaves a later choice in use.', async ({ finish, world }) => {
  const app = world(), window = await app.start(), taken = await pair(finish, window);
  await importSkin(finish, window, secondId, pink, 'Rose');
  const replaced = accepted(await finish(window.skins.replace(bit, firstId, taken.id)), taken.id);
  accepted(await finish(window.skins.wear(bit, secondId)), secondId);
  accepted(await finish(window.skins.restore(bit, firstId, replaced.rev)), firstId);
  assert.deepEqual(sorted(app.files.made.keys()), sorted([firstId, secondId, taken.id]));
  wearing(app, window, secondId);
});

for (const action of ['delete', 'use', 'rename', 'import']) {
  scenario({
    delete: 'When someone deletes a skin in another window, Use it keeps the open work separately and Undo can still bring the original back.',
    use: 'When two windows color the same skin, each set of colors survives Use it.',
    rename: 'A skin renamed in another window stays one skin, with the colors and the name of who used it last.',
    import: 'A file taken in beside an open skin keeps its own colors after the open skin is changed.',
  }[action], async ({ finish, world }) => {
    const app = world(), one = await app.start(), two = await app.start();
    await importSkin(finish, one);
    const draft = await edit(finish, one, pink, 'Rose', firstId);
    let alongside, deleted;
    if (action === 'delete') deleted = accepted(await finish(two.skins.remove(bit, firstId)), firstId);
    if (action === 'use') accepted(await finish(use(two, await edit(finish, two, blue, 'Rain', firstId))), firstId);
    if (action === 'rename') accepted(await finish(two.skins.rename(bit, firstId, 'Evening')), firstId);
    if (action === 'import') alongside = accepted(await finish(two.made.takeIn(fileFor(firstId, blue, 'Rain'), { how: 'both' }))).id;
    const before = new Map(app.files.made);
    const answer = accepted(await finish(use(one, draft)));
    if (action === 'delete' || action === 'use') {
      assert.equal(answer.became, 'as-new');
      assert.notEqual(answer.id, firstId);
      words(answer.text);
    }
    const refreshed = stored(app, answer.id);
    assert.equal(refreshed?.colors.B, pink);
    for (const [id, text] of before) {
      if (id !== answer.id) assert.equal(app.files.made.get(id), text, 'the other window’s file should stay as it was');
    }
    if (action === 'rename') assert.deepEqual([answer.id, stored(app, firstId)?.name, app.files.made.size], [firstId, 'Rose', 1]);
    if (action === 'import') assert.equal(stored(app, alongside)?.colors.B, blue);
    if (deleted) {
      accepted(await finish(two.skins.restore(bit, firstId, deleted.rev)), firstId);
      assert.equal(stored(app, firstId)?.colors.B, copper);
    }
    await settle();
    assert.deepEqual(one.skins.list(bit), two.skins.list(bit));
    wearing(app, one, answer.id);
    wearing(app, two, answer.id);
  });
}

scenario('A late Use it from the same window saves its colors without changing the later choice.', async ({ finish, tick, world }) => {
  const app = world(), window = await app.start();
  await importSkin(finish, window);
  const entry = await edit(finish, window, blue);
  const barrier = gate(window, 'made.save');
  const pending = use(window, entry);
  await tick();
  assert.ok(barrier.calls, 'the earlier Use it should still be saving the file');
  const later = window.skins.wear(bit, firstId);
  await tick();
  barrier.release();
  accepted(await finish(pending), entry.id);
  accepted(await finish(later), firstId);
  assert.equal(stored(app, entry.id)?.colors.B, blue);
  wearing(app, window, firstId);
});

scenario('A choice from another window stays on when an earlier Use it finally saves its file.', async ({ finish, tick, world }) => {
  const app = world(), one = await app.start(), two = await app.start();
  await importSkin(finish, one);
  const entry = await edit(finish, one, blue);
  const barrier = gate(one, 'made.save');
  const pending = use(one, entry);
  await tick();
  assert.ok(barrier.calls, 'the earlier Use it should still be saving the file');
  accepted(await finish(two.skins.wear(bit, firstId)), firstId);
  barrier.release();
  accepted(await finish(pending), entry.id);
  assert.equal(stored(app, entry.id)?.colors.B, blue);
  wearing(app, one, firstId);
  wearing(app, two, firstId);
});

scenario('Delayed notices of earlier choices leave both windows showing the last choice the app saved.', async ({ finish, world }) => {
  const held = [];
  let delay = false;
  const app = world({ tells(give, window, type) {
    if (delay && type === 'settings') held.push(give); else give();
  } });
  const one = await app.start(), two = await app.start();
  await importSkin(finish, one);
  await importSkin(finish, one, secondId, blue, 'Rain');
  delay = true;
  accepted(await finish(one.skins.wear(bit, firstId)), firstId);
  accepted(await finish(one.skins.wear(bit, secondId)), secondId);
  held.reverse().forEach(give => give());
  wearing(app, one, secondId);
  wearing(app, two, secondId);
});

scenario('A saved choice that does not fit remains named while Bit wears its own colors and returns when the matching file arrives.', async ({ finish, world }) => {
  const app = world(), window = await app.start();
  await importSkin(finish, window);
  const sound = app.files.made.get(firstId);
  accepted(await finish(window.skins.wear(bit, firstId)), firstId);
  const different = writeSkin({ for: bit, skin: { id: firstId, name: 'Sunset',
    palette: { Z: '#123456' }, colors: { Z: blue }, inks: {}, drawings: { front: { on: ['ZZ', 'ZZ'], plain: true } } } });
  const rev = bindMade(window.runtime, window.host).rev(firstId);
  const changed = await finish(window.host.save(firstId, different, rev));
  assert.equal(row(window, firstId)?.look?.what, 'another');
  assert.deepEqual(window.skins.list(bit).missing, { id: firstId, name: 'Sunset', why: 'another' });
  wearing(app, window, firstId, original);
  await finish(window.host.save(firstId, sound, changed.rev));
  assert.equal(window.skins.list(bit).missing, null);
  wearing(app, window, firstId);
});

scenario('Choosing a skin while Bit is off screen keeps the choice and gives both windows its colors without replacing Bit.', async ({ finish, world }) => {
  const app = world(), one = await app.start(), two = await app.start();
  const figures = [one, two].map(window => window.runtime.inspect.all[bit]);
  const replacements = [];
  for (const window of [one, two]) {
    const replace = window.runtime.replaceDesign;
    window.runtime.replaceDesign = (...args) => { replacements.push(args[0]); return replace(...args); };
  }
  await importSkin(finish, one);
  accepted(await finish(one.skins.wear(bit, firstId)), firstId);
  for (const [index, window] of [one, two].entries()) {
    assert.equal(window.runtime.inspect.all[bit], figures[index]);
    assert.deepEqual(window.runtime.getOptions().companions, []);
    assert.deepEqual(window.runtime.own.get(bit)?.map(skin => skin.id), [firstId]);
    wearing(app, window, firstId);
  }
  assert.deepEqual(replacements, []);
  const fresh = await app.start();
  assert.deepEqual(fresh.runtime.own.get(bit)?.map(skin => skin.id), [firstId]);
  wearing(app, fresh, firstId);
});

function drawing(number = 1) {
  const name = `Pebble ${number}`;
  const source = paint(emptySource('floats', 8, 8), 'front',
    [[2, 2], [3, 2], [4, 2], [5, 2], [2, 3], [3, 3], [4, 3], [5, 3], [2, 4], [3, 4], [4, 4], [5, 4]],
    '#527b90');
  return { name, source, design: build(source, { name }).design };
}

scenario('A draft uses its own file and stays out of the list and actions for unfinished companions.', async ({ finish, world }) => {
  const app = world(), window = await app.start();
  const entry = await edit(finish, window);
  const draft = app.draftOf(entry.id);
  assert.match(draft.id, hasId);
  assert.notEqual(draft.id, entry.id);
  assert.deepEqual([draft.source.plan, draft.source.by, draft.source.for, draft.source.id, draft.was],
    ['skin', 1, bit, entry.id, null]);
  assert.deepEqual(window.drafts.all(), []);
  assert.ok(window.skins.unfinished().some(item => item.kind === 'companion-skin' && item.id === entry.id && !item.locked));
  const exact = app.files.drafts.get(draft.id);
  refused(await finish(window.drafts.open(draft.id)));
  const used = await finish(window.drafts.use(draft.id, drawing()));
  keptBeside(used, draft.id, app.files.made, app.files.drafts.get(draft.id) === exact);
  const discarded = await finish(window.drafts.discard(draft.id));
  refused(discarded);
  assert.equal(app.files.drafts.get(draft.id), exact);
});

scenario('The fiftieth unfinished project fills the room shared by drawings and skins and the next skin can be saved after a drawing goes.', async ({ finish, world }) => {
  const app = world(), window = await app.start();
  const entry = await edit(finish, window);
  for (let number = 1; number < 50; number++) {
    const { name, source } = drawing(number);
    await finish(window.host.drafts.save(idFor(number), writeDraft({ name, source, was: null }), 0));
  }
  assert.equal(app.files.drafts.size, 50);
  assert.equal(window.skins.unfinished().filter(item => item.kind === 'companion').length, 49);
  assert.equal(window.skins.unfinished().filter(item => item.kind === 'companion-skin').length, 1);
  const opened = accepted(await finish(window.skins.open(bit)));
  const work = painted(opened, blue, 'Rain');
  const answer = await finish(window.skins.keep(bit, opened.id, work.skin, work.name));
  refused(answer, 'too-many');
  assert.match(answer.refused.text, /50|unfinished|room|draft/i);
  assert.equal(app.files.drafts.size, 50);
  assert.equal(app.draftOf(entry.id)?.source.skin.colors.B, copper);
  accepted(await finish(window.drafts.discard(firstId)), firstId);
  accepted(await finish(window.skins.keep(bit, opened.id, work.skin, work.name)), opened.id);
  assert.equal(app.draftOf(opened.id)?.source.skin.colors.B, blue);
});

scenario('A skin draft waits for its companion to return and opens with all its colors again.', async ({ finish, world }) => {
  const app = world(), first = await app.start(), entry = await edit(finish, first);
  const files = new Map(app.files.drafts);
  first.close();
  const withoutBit = await app.start({ here: ['ghost'] });
  assert.equal(withoutBit.skins.canHave(bit), false);
  assert.deepEqual(withoutBit.drafts.all(), []);
  refused(await finish(withoutBit.skins.open(bit, { skin: entry.id })));
  assert.deepEqual(app.files.drafts, files);
  withoutBit.close();
  const back = await app.start();
  const opened = accepted(await finish(back.skins.open(bit, { skin: entry.id })), entry.id);
  assert.equal(opened.from, 'draft');
  assert.equal(opened.editor.skin.colors.B, copper);
});

scenario('Discard takes only the unfinished colors away and Undo reopens those colors beside the unchanged kept file.', async ({ finish, world }) => {
  const app = world(), window = await app.start();
  await importSkin(finish, window);
  const entry = await edit(finish, window, blue, 'Rain', firstId);
  const exact = app.files.made.get(firstId);
  const draft = app.draftOf(firstId);
  accepted(await finish(window.skins.discard(bit, firstId)), firstId);
  assert.equal(app.draftOf(firstId), null);
  assert.equal(row(window, firstId)?.draft, false);
  accepted(await finish(window.skins.undoDiscard(bit, firstId)), firstId);
  assert.equal(app.files.made.get(firstId), exact);
  assert.deepEqual(app.draftOf(firstId)?.source.skin, draft.source.skin);
  const reopened = accepted(await finish(window.skins.open(bit, { skin: entry.id })), entry.id);
  assert.equal(reopened.editor.skin.colors.B, blue);
});

// EARLIER=<a commit from before somebody's own skins, with drafts>: which version that is. Without it this is left out.
async function legacyModules() {
  const app = process.env.EARLIER ? await earlierApp(process.env.EARLIER, ['engine/made-file.js', 'maker/drafts.js']) : null;
  return app && { reader: await app.load('engine/made-file.js'), drafts: await app.load('maker/drafts.js'), close: app.close };
}

scenario('An older app leaves a skin draft locked and cannot open, use or write over it as a drawing.', async ({ finish, skip, world }) => {
  const app = world(), window = await app.start(), entry = await edit(finish, window);
  const { id } = app.draftOf(entry.id);
  const text = app.files.drafts.get(id);
  const older = await legacyModules();
  if (!older) return skip('name an earlier version with EARLIER');
  try {
    assert.equal(older.reader.readDraft(text).locked, true);
    assert.equal(older.reader.readDraft(text).source, null);
    const oldDrafts = older.drafts.createDrafts({ host: window.host, made: window.made });
    try {
      await finish(oldDrafts.ready);
      assert.ok(oldDrafts.all().every(item => item.id !== id || item.locked));
      const replacement = drawing();
      refused(await finish(oldDrafts.open(id)));
      const used = await finish(oldDrafts.use(id, replacement));
      keptBeside(used, id, app.files.made, app.files.drafts.get(id) === text);
      const kept = await finish(oldDrafts.keep(id, replacement.source, replacement.name));
      assert.ok(kept.refused || kept.id !== id || kept.became !== 'kept');
      assert.equal(app.files.drafts.get(id), text);
    } finally { oldDrafts.stop(); }
  } finally { await older.close(); }
});

scenario('A damaged or newer skin file is refused in words and does not change Bit’s saved colors.', async ({ finish, world }) => {
  const app = world(), window = await app.start();
  await importSkin(finish, window);
  const kept = new Map(app.files.made), incoming = fileFor(secondId, blue, 'Rain');
  for (const [text, problem] of [[incoming.slice(0, -1), 'damaged'], [incoming.replace('"version":1', '"version":99'), 'newer']]) {
    assert.equal(readKept(text).problem, problem);
    refused(await finish(window.made.takeIn(text)), problem);
    assert.deepEqual(app.files.made, kept);
  }
});

scenario('An unreadable change on disk leaves the last readable colors showing and cannot be overwritten by Rename.', async ({ finish, world }) => {
  const app = world(), window = await app.start();
  await importSkin(finish, window);
  accepted(await finish(window.skins.wear(bit, firstId)), firstId);
  const rev = bindMade(window.runtime, window.host).rev(firstId);
  await finish(window.host.save(firstId, '{"format":"companion-skin","version":99}', rev));
  const text = app.files.made.get(firstId);
  assert.equal(row(window, firstId)?.locked, true);
  wearing(app, window, firstId);
  refused(await finish(window.skins.rename(bit, firstId, 'Another name')));
  assert.equal(app.files.made.get(firstId), text);
});

scenario('A file for a companion that is away stays in storage and does not become a skin for Bit.', async ({ finish, world }) => {
  const app = world(), window = await app.start({ here: [bit] });
  const incoming = fileFor(firstId, blue, 'Away', 'away');
  accepted(await finish(window.made.takeIn(incoming)), firstId);
  assert.equal(app.files.made.get(firstId), incoming);
  assert.deepEqual(window.skins.list(bit).skins, []);
  assert.equal(window.runtime.own.has(bit), false);
  refused(await finish(window.skins.open('away', { skin: firstId })));
});

scenario('Taking in two files with the same id offers Keep both and keeps each file’s colors under a different id.', async ({ finish, world }) => {
  const app = world(), window = await app.start();
  await importSkin(finish, window);
  const originalText = app.files.made.get(firstId);
  accepted(await finish(window.made.takeIn(originalText)), firstId);
  const incoming = fileFor(firstId, blue, 'Rain');
  const question = await finish(window.made.takeIn(incoming));
  assert.equal(question.ask, 'both');
  assert.equal(question.was.name, 'Sunset');
  assert.deepEqual([...app.files.made], [[firstId, originalText]]);
  const kept = accepted(await finish(window.made.takeIn(incoming, { how: 'both' })));
  assert.notEqual(kept.id, firstId);
  assert.equal(app.files.made.get(firstId), originalText);
  assert.equal(app.files.made.get(kept.id), fileFor(kept.id, blue, 'Rain'));
  assert.deepEqual(window.skins.list(bit).skins.map(item => item.id), sorted([firstId, kept.id]));
});

scenario('Recently deleted brings back a skin and its unfinished colors after an app restart, with one click.', async ({ finish }) => {
  const app = keptApp();
  const open = async () => {
    const window = await app.open();
    window.runtime.inspect.all[bit] = { design: design(bit) };
    const skins = createSkins(window);
    await finish(skins.ready);
    return { ...window, skins };
  };
  try {
    const window = await open();
    await importSkin(finish, window);
    await edit(finish, window, blue, 'Rain', firstId);
    const madeText = app.made.files.get(firstId);
    const drafts = new Map(app.drafts.files);
    accepted(await finish(window.skins.remove(bit, firstId)), firstId);
    assert.equal(app.made.files.size, 0);
    assert.equal(app.drafts.files.size, 0);
    app.restart();
    const restarted = await open();
    const deleted = (await finish(restarted.host.deleted())).all.find(item => item.id === firstId);
    assert.equal(deleted?.rev, 0);
    assert.equal(deleted.text, madeText);
    const rows = (await finish(restarted.drafts.deleted())).rows.filter(item => item.kind === 'companion-skin' && item.id === firstId);
    assert.equal(rows.length, 1);
    accepted(await finish(restarted.drafts.restoreDeleted(rows[0])), firstId);
    assert.equal(app.made.files.get(firstId), madeText);
    assert.deepEqual(sorted(app.drafts.files.keys()), sorted(drafts.keys()), 'Undo should restore the unfinished draft file too');
    for (const [id, text] of drafts) assert.deepEqual(readDraft(app.drafts.files.get(id)).source, readDraft(text).source, 'Undo should restore the exact unfinished colors');
  } finally { app.restart(); }
});

function randomOrder(seed) {
  let state = seed;
  return values => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return values[Math.floor(state / 0x100000000 * values.length)];
  };
}

test('Two windows keep every submitted design and agree on the last choice after shuffled actions, late answers and refusals.', { timeout: 180_000 }, async t => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const count = Number(process.env.OWN_SKINS_OUTSIDE ?? 400);
  assert.ok(Number.isSafeInteger(count) && count > 0, 'OWN_SKINS_OUTSIDE should be a positive number of orders');
  const finish = async promise => {
    const state = observed(promise);
    for (let turn = 0; turn < 8 && !state.done; turn++) {
      await settle(4);
      t.mock.timers.tick(850);
      await settle(4);
    }
    assert.equal(state.done, true, time);
    assert.equal(state.threw, undefined, 'the call should answer without throwing');
    return state.value;
  };
  const faults = ['made.save', 'settings.save', 'drafts.remove', 'none'];
  const failures = new Map(), covered = new Set();
  for (let number = 1; number <= count; number++) {
    const pick = randomOrder(Math.imul(number, 0x9e3779b9) >>> 0);
    const lateNotice = [];
    let hold = false;
    const app = skinWindows({ tells(give, window, kind) {
      if (hold && pick([true, false]) && kind !== 'drafts') lateNotice.push(give); else give();
    } });
    const trace = [];
    try {
      const windows = [await app.start(), await app.start()];
      const author = pick(windows), reader = windows.find(window => window !== author);
      const old = fileFor(firstId, copper, 'Copper coat'), rival = fileFor(secondId, blue, 'Rain');
      accepted(await finish(author.made.takeIn(old)), firstId);
      accepted(await finish(reader.made.takeIn(rival)), secondId);
      const entry = await edit(finish, author, pink, 'Rose coat');
      const draftText = app.files.drafts.get(app.draftOf(entry.id)?.id);
      assert.ok(draftText, 'the new work should have a draft file before Use it');

      const fault = pick(faults), timing = pick(['before answer', 'after answer']);
      const move = pick(['rename', 'delete and undo', 'keep both']);
      const chosen = pick([firstId, secondId]);
      trace.push(fault, timing, move, chosen === firstId ? 'Copper coat' : 'Rain');
      covered.add(fault);
      if (timing === 'before answer') covered.add('late');

      const expected = new Map([[firstId, old], [secondId, rival]]);
      const other = async () => {
        if (move === 'rename') {
          accepted(await finish(reader.skins.rename(bit, secondId, 'After rain')), secondId);
          expected.set(secondId, fileFor(secondId, blue, 'After rain'));
        } else if (move === 'delete and undo') {
          const removed = accepted(await finish(reader.skins.remove(bit, secondId)), secondId);
          assert.equal((await finish(reader.host.deleted())).all.find(row => row.id === secondId)?.text, rival);
          assert.equal(app.files.made.has(secondId), false);
          accepted(await finish(reader.skins.restore(bit, secondId, removed.rev)), secondId);
        } else {
          const incoming = fileFor(secondId, pink, 'Dusk');
          const beside = accepted(await finish(reader.made.takeIn(incoming, { how: 'both' }))).id;
          assert.ok(!expected.has(beside));
          expected.set(beside, fileFor(beside, pink, 'Dusk'));
        }
      };

      let resume;
      const wait = new Promise(resolve => { resume = resolve; });
      let received = false;
      let faultReached = false;
      author.hook = async (go, command) => {
        if (timing === 'before answer' && command === 'made.save') {
          received = true;
          await wait;
        }
        if (command === fault) {
          faultReached = true;
          throw { code: 'write-failed', message: 'The app could not write the change.' };
        }
        return go();
      };

      const pending = use(author, entry);
      observed(pending);
      await settle();
      t.mock.timers.tick(850);
      await settle();
      if (timing === 'before answer') {
        assert.equal(received, true, 'the Use it file request should be waiting');
        await other();
        hold = true;
        accepted(await finish(reader.skins.wear(bit, chosen)), chosen);
        hold = false;
        while (lateNotice.length) lateNotice.splice(pick(lateNotice.map((_, index) => index)), 1)[0]();
      }
      resume();
      const answer = await finish(pending);
      if (timing === 'after answer') {
        await other();
        accepted(await finish(reader.skins.wear(bit, chosen)), chosen);
      }

      if (fault !== 'made.save') expected.set(entry.id, writeSkin({ for: bit, skin: entry.work.skin }));
      assert.deepEqual(app.files.made, expected, 'every imported or used set of colors should survive under its intended id');
      if (faultReached && fault !== 'drafts.remove') {
        refused(answer);
        assert.equal(app.draftOf(entry.id)?.source.skin.colors.B, pink, 'the failed Use it should leave the submitted colors in its draft');
      } else {
        accepted(answer, entry.id);
        const remaining = app.draftOf(entry.id);
        if (remaining) assert.equal(remaining.source.skin.colors.B, pink);
      }
      for (const window of windows) {
        assert.deepEqual(window.skins.list(bit), reader.skins.list(bit));
        assert.deepEqual(window.skins.list(bit).skins.map(item => item.id), sorted(expected.keys()));
        const remaining = [...app.files.drafts.values()].map(text => readDraft(text).source?.id).filter(Boolean);
        assert.deepEqual(window.skins.list(bit).drafts.map(item => item.id), remaining.filter(id => !expected.has(id)));
        for (const id of remaining.filter(id => expected.has(id))) {
          assert.equal(row(window, id)?.draft, false, 'a draft that says what is kept already is no unfinished change');
        }
        wearing(app, window, chosen);
      }
    } catch (error) {
      const reason = error.message.split('\n').filter(Boolean).slice(0, 4).join(' ').slice(0, 260);
      if (!failures.has(reason)) failures.set(reason, `order ${number} (${trace.join(', ')}): ${reason}`);
    } finally { app.windows.forEach(window => window.close()); }
  }
  assert.equal(failures.size, 0, [...failures.values()].join('\n'));
  if (count >= 40) assert.deepEqual(sorted(covered), sorted([...faults, 'late']));
});
