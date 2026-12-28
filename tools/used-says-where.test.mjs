// Whenever the app's page takes away an unfinished drawing, skin or animation because it was used, it tells the app where everything of it is by
// now (`into`) and which number that file had (`intoRev`), so the app can look whether that is still so (draft_delete, desktop/app/made-host.js).
// Every way in which one goes like that is here. Only one goes without: a skin or an animation in which nothing is left after an Undo.
//   node --test tools/used-says-where.test.mjs
import { designOf, ID, NAME, put, small, tinted, withTinted } from './lib/drawn-skins.mjs';   // (first: it brings what the engine needs of a page while it loads)
import test, { mock } from 'node:test';
import assert from 'node:assert/strict';
import { paint } from '../maker/source.js';
import { leaningOf } from './lib/our-plays.mjs';
import { colored } from './lib/skin-windows.mjs';
import { quietly, world } from './lib/skin-hosts.mjs';
import { keeps, makes, ok, ONE, settle, uses } from './lib/skins-outside.mjs';
import { design } from './live-runtime.mjs';

mock.timers.enable({ apis: ['setTimeout'] });                  // (nothing is sent or tried again by itself)
const START = withTinted(small(), [ONE, 11]), dot = x => paint(START, 'front', [[x, 0]], '#ff5fa2');

// refusing: "Use it" can't take the draft away, so it's still there afterwards.
const refusing = async (w, job) => { w.refuse.add('drafts.remove'); const answer = await job(); w.refuse.clear(); return answer; };
const skinFor = async (window, n) => { const { id } = ok(await window.skins.open('bit')); return { id, use: () => window.skins.use('bit', id, { skin: colored(n, id), name: 'Sunset' }) }; };
// Each does one thing, and says in which file that is then.
const WAYS = {
  async 'a drawing is used the first time'(w, window) { await put(window, START, { isNew: true }); return ok(await uses(window, dot(1))).id; },
  async 'its companion is changed'(w, window) { await put(window, START); await window.drafts.open(ID); return ok(await uses(window, dot(1))).id; },
  async 'it becomes a companion of its own'(w, window) {
    await put(window, START);
    await window.drafts.open(ID);
    ok(await window.made.changeDrawn(ID, { source: dot(5), design: designOf(dot(5)) }, () => true));
    const { id, became } = ok(await uses(window, dot(1)));
    assert.equal(became, 'as-new');
    return id;
  },
  async 'the one it was goes only with the next stroke of the new one'(w, window) {
    await put(window, START);
    await window.drafts.open(ID);
    await keeps(window, dot(1));
    ok(await window.made.changeDrawn(ID, { source: dot(5), design: designOf(dot(5)) }, () => true));
    const { id } = ok(await refusing(w, () => uses(window, dot(1))));
    await keeps(window, dot(2), { id });
    return id;
  },
  async 'it was used before, and goes at the next start'(w, window) { await put(window, START); await window.drafts.open(ID); ok(await refusing(w, () => uses(window, dot(1)))); await w.restart(); return ID; },
  async 'it was used before, and goes when somebody opens it'(w, window) { await put(window, START); await window.drafts.open(ID); ok(await refusing(w, () => uses(window, dot(1)))); ok(await window.drafts.open(ID)); return ID; },
  async 'a skin of a drawing'(w, window) { await put(window, START); await makes(window, 22); return ID; },
  async 'a skin for one of ours'(w, window) { return ok(await (await skinFor(window, 1)).use()).id; },
  async 'a skin that was used before, at the next start'(w, window) { const { id } = ok(await refusing(w, (await skinFor(window, 1)).use)); await w.restart(); return id; },
  async 'an animation for one of ours'(w, window) {
    const { id } = ok(await window.animations.open('bit', { as: 'walk' })), file = leaningOf(design('bit'), 'walk');
    return ok(await window.animations.use('bit', id, { ...file, play: { ...file.play, id }, name: 'Stroll' })).id;
  },
};
for (const [name, way] of Object.entries(WAYS)) test(name, async t => {
  const w = world('app'), asked = [];
  w.app.refuses = (command, args) => { if (command === 'draft_delete') asked.push(args); return null; };
  const window = await w.open();
  t.after(() => { for (const one of [...w.windows]) one.close(); });
  const into = await quietly(() => way(w, window));
  await settle();
  assert.ok(asked.length, 'it’s taken away');
  for (const { used, into: where, intoRev } of asked) assert.deepEqual([used, where, Number.isInteger(intoRev) && intoRev > 0], [true, into, true]);
  assert.deepEqual([asked.filter(({ id }) => w.drafts().has(id)), (await w.gone()).drafts], [[], []]);
  assert.ok(w.made().has(into));
});

test('nothing is left of a skin after an Undo: that one goes without, since it’s in no file', async t => {
  const w = world('app'), asked = [], window = await w.open();
  t.after(() => window.close());
  w.app.refuses = (command, args) => { if (command === 'draft_delete') asked.push(args); return null; };
  await put(window, small());
  const { id } = ok(await window.skins.open(ID)), kept = window.skins.keep(ID, id, tinted(small(), 22, id), 'Sunset');
  await window.drafts.flush();
  ok(await kept);
  ok(await window.skins.keep(ID, id, null, 'Sunset', 'unchanged'));
  assert.deepEqual([asked.map(({ used, into }) => [used, into]), w.drafts().size, (await window.drafts.deleted()).rows], [[[true, undefined]], 0, []]);
});
