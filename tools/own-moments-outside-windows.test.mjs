import { MOMENTS, accepted, drawn, gate, idFor, inFile, isSwitched, listOf, rowOf, scenario } from './lib/animation-windows.mjs';
import { byChance } from './lib/dances-outside.mjs';
import { fileOut, hostWorld, onBoth } from './lib/own-hosts-outside.mjs';
import assert from 'node:assert/strict';
import './lib/files-from-others.mjs';

const BIT = 'bit', JELLY = 'jellyfish', CLAWD = 'clawd';
const action = (companion, id) => `${companion}.${id}`;
const use = (window, companion, id, as, number, name) =>
  window.animations.use(companion, id, { ...drawn(number, { companion, as, id }), name });

scenario(import.meta.url, 'The pointer selection and switch cross windows together through Use it, selection, restoration, Undo and Redo', async ({ finish, world }) => {
  const disk = world(), left = await finish(disk.start()), right = await finish(disk.start());
  const { id } = accepted(await finish(left.animations.open(BIT, { as: 'pointer' })));
  const fields = value => [value.plays.pointer ?? null, value.does.pointer ?? null];
  const expect = (pick, on, about) => {
    for (const window of [left, right]) assert.deepEqual(fields(window.valueOf(BIT)), [pick, on], about);
  };
  const step = async (does, pick, on, about) => {
    const before = disk.saves.length;
    const result = await finish(does());
    await finish(left.runtime.isSaved(BIT));
    await finish(right.runtime.isSaved(BIT));
    assert.equal(result.refused, undefined, about);
    expect(pick, on, about);
    assert.deepEqual(disk.saves.slice(before).map(({ value }) => fields(value)), [[pick, on]], about);
    return result;
  };
  const pick = (window, id, pointerSwitch) => window.animations.pick(BIT, 'pointer', id, { evenGone: true, pointerSwitch });
  expect(null, null, 'initial selection');
  await step(() => use(left, BIT, id, 'pointer', 1, 'Hello'), id, true, 'Use it');
  await step(() => pick(left, null, null), null, null, 'Undo restores inheritance');
  await step(() => pick(right, id, true), id, true, 'Redo selects it and enables pointer play');
  await step(() => right.animations.pick(BIT, 'pointer', null), null, true, 'Taking off keeps the switch');
  await step(() => pick(right, null, false), null, false, 'Undo can explicitly switch it off');
  await step(() => left.animations.pick(BIT, 'pointer', id), id, true, 'Selecting a tile turns it on');
  const { rev } = accepted(await finish(right.animations.remove(BIT, id)), id);
  for (const window of [left, right]) {
    assert.equal(window.valueOf(BIT).does.pointer, true, 'Deleting keeps the switch');
    assert.equal(rowOf(window, BIT, id), undefined);
  }
  await step(() => pick(left, id, false), id, false, 'Undo can select a missing file');
  const before = disk.saves.length;
  accepted(await finish(right.animations.restore(BIT, id, rev)), id);
  expect(id, false, 'Bringing the file back keeps the switch off');
  assert.equal(disk.saves.length, before);
  left.close();
  right.close();
  const reopened = await finish(disk.start());
  assert.deepEqual(fields(reopened.valueOf(BIT)), [id, false]);
  assert.equal(rowOf(reopened, BIT, id).name, 'Hello');
});

scenario(import.meta.url, 'A delayed pointer save keeps a whole pair and both windows read it on restart', async ({ finish, world, tick }) => {
  const disk = world(), left = await finish(disk.start()), right = await finish(disk.start());
  const { id: first } = accepted(await finish(left.animations.open(BIT, { as: 'pointer' })));
  const { id: second } = accepted(await finish(right.animations.open(BIT, { as: 'pointer' })));
  accepted(await finish(use(left, BIT, first, 'pointer', 1, 'First')), first);
  accepted(await finish(use(right, BIT, second, 'pointer', 2, 'Second')), second);
  const before = disk.saves.length;
  const pause = gate(left, 'settings.save', 'late', ([, value]) => value.plays.pointer === first);
  const pending = left.animations.pick(BIT, 'pointer', first, { evenGone: true, pointerSwitch: false });
  try {
    await tick();
    assert.ok(pause.calls, 'the first window has a save waiting');
    const later = await finish(right.animations.pick(BIT, 'pointer', null, { evenGone: true, pointerSwitch: null }));
    assert.equal(later.refused, undefined);
  } finally {
    pause.release();
  }
  assert.equal((await finish(pending)).refused, undefined);
  await finish(left.runtime.isSaved(BIT));
  await finish(right.runtime.isSaved(BIT));
  const pair = value => [value.plays.pointer ?? null, value.does.pointer ?? null];
  assert.deepEqual(disk.saves.slice(before).map(({ value }) => pair(value)), [[null, null], [first, false]]);
  const saved = pair(disk.settings.get(BIT));
  assert.deepEqual(saved, [first, false], 'the last save has one whole pair');
  // Two windows that edit during one save can temporarily show different settings.
  left.close();
  right.close();
  for (let i = 0; i < 2; i++) {
    const reopened = await finish(disk.start());
    assert.deepEqual(pair(reopened.valueOf(BIT)), saved);
  }
});

scenario(import.meta.url, 'Travel is a separate action and its off switch stays when its file goes', async ({ finish, world }) => {
  const disk = world(), window = await finish(disk.start());
  const { id } = accepted(await finish(window.animations.open(BIT, { as: 'travel' })));
  accepted(await finish(use(window, BIT, id, 'travel', 2, 'drip')), id);
  const design = () => window.runtime.inspect.all[BIT].design;
  const name = action(BIT, id);
  assert.ok(design().moves.travel.includes(name));
  assert.ok(design().moves.travel.includes('drip'));
  assert.equal(window.valueOf(BIT).does[name] !== false, true);
  accepted(await finish(window.animations.turn(BIT, id, false)), id);
  const text = disk.files.made.get(id);
  const { rev } = accepted(await finish(window.animations.remove(BIT, id)), id);
  assert.equal(window.valueOf(BIT).does[name], false);
  assert.ok(!design().moves.travel.includes(name));
  accepted(await finish(window.animations.restore(BIT, id, rev)), id);
  assert.equal(disk.files.made.get(id), text);
  assert.equal(window.valueOf(BIT).does[name], false);
});

// Each day covers all the operation families, in a different order. The book contains only the
// bytes a person agreed to save. File checks run after every operation, in both open windows.
// Keep the same seed for the moments that came first here.
const first = ['hop', 'travel', 'pointer', 'win', 'lose'];
const days = [...first, ...MOMENTS.filter(as => !first.includes(as))];
onBoth(import.meta.url, 'Seeded days preserve files through edits, refusals, reloads and transfers', async ({ w, kind, finish, tick, t }) => {
  const failed = [];
  for (const [seed, as] of days.entries()) {
    const random = byChance(`${kind} ${seed}`), companion = as === 'fly' ? JELLY : BIT;
    let left = await finish(w.restart()), right = kind === 'preview' ? await finish(w.open()) : left;
    const id = idFor(seed + 12), trail = [];
    try {
      const fixture = drawn(seed + 1, { companion, as, id });
      accepted(await finish(left.made.takeIn(JSON.stringify({
        ...fixture,
        format: 'companion-animation', version: 1, for: companion,
        play: { ...fixture.play, name: 'First' },
      }))), id);
      let text = w.made().get(id), name = 'First';
      const deck = [
        ['renames it', async window => {
          name = 'Second';
          accepted(await finish(window.animations.rename(companion, id, name)), id);
          const before = JSON.parse(text), after = JSON.parse(w.made().get(id));
          assert.deepEqual(after, { ...before, play: { ...before.play, name } });
          text = w.made().get(id);
        }],
        ['turns it on and off', async window => {
          for (const on of [true, false]) {
            const answer = isSwitched(as)
              ? window.animations.turn(companion, id, on)
              : window.animations.pick(companion, as, on ? id : null);
            assert.equal((await finish(answer)).refused, undefined);
          }
        }],
        ['deletes it and takes it back in the other window', async window => {
          const { rev } = accepted(await finish(window.animations.remove(companion, id)), id);
          assert.equal(w.made().has(id), false);
          accepted(await finish((window === left ? right : left).animations.restore(companion, id, rev)), id);
        }],
        ['moves it to another moment and back', async window => {
          const other = as === 'sleep' ? 'idle' : 'sleep';
          for (const moment of [other, as]) {
            const number = random.whole(200, 300);
            accepted(await finish(window.animations.open(companion, { animation: id })), id);
            accepted(await finish(use(window, companion, id, moment, number, name)), id);
            text = w.made().get(id);
            const saved = inFile(text);
            assert.deepEqual([saved.as, saved.number, saved.name], [moment, number, name]);
          }
        }],
        ['exports and imports it for another companion', async window => {
          const outside = await finish(fileOut(w, window, 'animations', companion, id));
          assert.equal(outside.text, text);
          // A person opening it for another companion brings the same pixels with the new target.
          const target = as === 'fly' ? 'spark' : CLAWD;
          const transfer = { ...JSON.parse(outside.text), for: target };
          const answer = accepted(await finish(window.made.takeIn(JSON.stringify(transfer), { how: 'both' })));
          assert.notEqual(answer.id, id);
          const transferred = JSON.parse(w.made().get(answer.id));
          assert.deepEqual(transferred, { ...transfer, play: { ...transfer.play, id: answer.id } });
          assert.equal(rowOf(window, target, answer.id)?.name, name, 'the destination lists the transferred file');
        }],
        ['tries to save an edit with full storage', async window => {
          const before = window.valueOf(companion);
          accepted(await finish(window.animations.open(companion, { animation: id })), id);
          w.refuse.add('made.save');
          try {
            const answer = await finish(use(window, companion, id, as, 333, 'Pending'));
            assert.ok(answer.refused, 'the unsaved edit is reported');
            assert.equal(w.made().get(id), text);
            assert.deepEqual(window.valueOf(companion), before, 'a rejected file changes neither the pick nor its switch');
          } finally {
            w.refuse.delete('made.save');
          }
        }],
        ['closes and opens the windows', async () => {
          left = await finish(w.restart());
          right = kind === 'preview' ? await finish(w.open()) : left;
        }],
      ];
      while (deck.length) {
        const [operation, run] = deck.splice(random.whole(0, deck.length - 1), 1)[0];
        trail.push(operation);
        await run(random.one([left, right]));
        await tick();
        assert.equal(w.made().get(id), text);
        for (const window of [left, right]) {
          assert.equal(listOf(window, companion).animations.filter(row => row.id === id).length, 1);
        }
      }
    } catch (error) {
      failed.push(`${kind} seed ${seed} (${as}), ${trail.join(', then ')}: ${error.message}`);
    }
  }
  t.diagnostic(`${MOMENTS.length} seeds per host, seven operations per seed`);
  assert.deepEqual(failed, []);
}, { here: [BIT, CLAWD, JELLY, 'spark'] });
