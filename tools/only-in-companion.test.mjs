// A skin or an animation that only the finished companion has: it's in the design of its file, and its drawing knows nothing of it
// (somebody changed the file, or an older version made it). "Use it" never writes over that (changeDrawn in maker/companions.js).
//   node --test tools/only-in-companion.test.mjs
import { settle } from './lib/skin-windows.mjs';              // (first: it brings what the engine needs of a page while it loads)
import test from 'node:test';
import assert from 'node:assert/strict';
import { readDraft, readKept, writeMade } from '../engine/made-file.js';
import { addSkin, keepPlay, paint, replaceSkin } from '../maker/source.js';
import { STRINGS } from '../ui/strings.js';
import { designOf, ID, NAME, skinsIn, small, sourceIn, tinted, withTinted } from './lib/drawn-skins.mjs';
import { once } from './lib/drawn-sources.mjs';
import { animated } from './lib/made-plays.mjs';
import { skinId } from './lib/made-skins.mjs';
import { quietly, world } from './lib/skin-hosts.mjs';

const [ONE, TWO, THREE] = [1, 2, 3].map(skinId), PLAIN = small(), SKINNED = withTinted(PLAIN, [ONE, 11]), PINK = '#ff5fa2';
const drawnOn = once(source => once(n => paint(source, 'front', Array.from({ length: n }, (_, i) => [i, 0]), PINK))), drawn = (n, source = SKINNED) => drawnOn(source)(n);
const use = (window, source, name = NAME) => window.drafts.use(ID, { source, design: designOf(source), name });
const [WALK, IDLE] = [animated(PLAIN, 'walk', 1, { name: 'Hop' }), animated(PLAIN, 'idle', 2, { name: 'Wave' })];
const SKINS = [[TWO, 'Glitter'], [THREE, 'Rust']], glitter = (source, ...which) => which.reduce((now, [id, name], i) => addSkin(now, { ...tinted(PLAIN, 40 + i, id), name }), source);
const moving = (source, ...plays) => plays.reduce((now, play) => keepPlay(now, play).source, source);
// The design of `all`, over the drawing `source`.
const fileOf = (source, all) => writeMade({ design: { id: ID, ...designOf(all) }, source });
const CASES = {
  'a skin': [source => glitter(source, SKINS[0]), 'Pebble has a skin that would be lost with this change (Glitter), so Pebble stays as it is. What you colored is a new companion.'],
  'two skins': [source => glitter(source, ...SKINS), 'Pebble has skins that would be lost with this change (Glitter, …), so Pebble stays as it is. What you colored is a new companion.'],
  'an animation': [source => moving(source, WALK), 'Pebble has an animation that would be lost with this change (Hop), so Pebble stays as it is. What you colored is a new companion.'],
  'two animations': [source => moving(source, WALK, IDLE), 'Pebble has animations that would be lost with this change (Hop, …), so Pebble stays as it is. What you colored is a new companion.'],
  'one of each': [source => moving(glitter(source, SKINS[0]), WALK), 'Pebble has skins and animations that would be lost with this change (Glitter, Hop), so Pebble stays as it is. What you colored is a new companion.'],
  'two and one': [source => moving(glitter(source, ...SKINS), WALK), 'Pebble has skins and animations that would be lost with this change (Glitter, Hop, …), so Pebble stays as it is. What you colored is a new companion.'],
};

function each(name, run, { cases = Object.keys(CASES) } = {}) {
  for (const what of cases) for (const kind of ['preview', 'app']) test(`${name} (${what}, ${kind})`, async t => {
    const w = world(kind), [more, sentence] = CASES[what], text = fileOf(SKINNED, more(SKINNED));
    t.after(() => { for (const window of [...w.windows]) window.close(); });
    const file = readKept(text, { source: true });
    assert.deepEqual([!!file.locked, file.problem, file.source], [false, undefined, SKINNED]);
    await quietly(async () => {
      const window = await w.open();
      await window.host.save(ID, text, 0);
      await settle();
      await run(w, window, { text, sentence });
    });
  });
}

each('what was colored is a companion of its own, and this one stays to the letter', async (w, window, { text, sentence }) => {
  const { source, name, from, ...more } = await window.drafts.open(ID);
  assert.deepEqual([source, name, from, more], [SKINNED, NAME, 'companion', {}]);
  window.drafts.keep(ID, drawn(2), name);
  await window.drafts.flush();
  const answer = await use(window, drawn(2)), { id } = answer;
  assert.deepEqual([answer.became, answer.from, answer.text], ['as-new', ID, sentence]);
  assert.deepEqual([w.made().get(ID), w.drafts().size, sourceIn(w, id), window.drafts.all()], [text, 0, drawn(2), []]);
  // "Use it" once more is a change of the new one.
  const again = await window.drafts.use(id, { source: drawn(4), design: designOf(drawn(4)), name: NAME });
  assert.deepEqual([again.id, again.became, w.made().size, sourceIn(w, id), w.made().get(ID)], [id, 'kept', 2, drawn(4), text]);
});

each('without anything colored nothing changes, and another name is only that', async (w, window, { text }) => {
  await window.drafts.open(ID);
  assert.deepEqual([(await use(window, SKINNED)).became, w.made().get(ID), w.drafts().size], ['kept', text, 0]);
  const { became, id } = await use(window, SKINNED, 'Boulder'), file = readKept(w.made().get(ID), { source: true }), was = readKept(text, { source: true });
  assert.deepEqual([became, id, file.design, file.source, w.made().size, w.drafts().size], ['kept', ID, { ...was.design, name: 'Boulder' }, was.source, 1, 0]);
}, { cases: ['a skin', 'one of each'] });

each('no room for another companion: what was colored stays unfinished, and this one stays as it is', async (w, window, { text }) => {
  await window.drafts.open(ID);
  for (let i = 1; w.made().size < 50; i++) assert.ok((await window.made.addDrawn(`my-0000000100${String(i).padStart(2, '0')}`, { source: PLAIN, design: designOf(PLAIN), name: `N${i}` })).id);
  const { became, refused } = await use(window, drawn(2));
  assert.deepEqual([became, refused], ['refused', { code: 'too-many', text: STRINGS['made.no.too-many'] }]);
  assert.deepEqual([w.made().get(ID), readDraft(w.drafts().get(ID)).source, w.made().size], [text, drawn(2), 50]);
  // With room again the next try is as it would have been.
  await window.made.remove('my-000000010001');
  assert.equal((await use(window, drawn(2))).became, 'as-new');
  assert.deepEqual([w.made().get(ID), w.drafts().size], [text, 0]);
}, { cases: ['a skin', 'an animation'] });
each('the host has no room on the disk: the same', async (w, window, { text }) => {
  await window.drafts.open(ID);
  w.refuse.add('made.save');
  assert.deepEqual((await use(window, drawn(2))).refused.code, 'write-failed');
  assert.deepEqual([w.made().get(ID), readDraft(w.drafts().get(ID)).source, w.made().size], [text, drawn(2), 1]);
}, { cases: ['a skin'] });

each('a file that somebody changes after the drawing was opened counts as it is when "Use it" is pressed', async (w, window, { text, sentence }) => {
  await window.drafts.open(ID);
  window.drafts.keep(ID, drawn(2), NAME);
  await window.drafts.flush();
  const other = fileOf(SKINNED, SKINNED);
  await window.host.save(ID, other, window.made.get(ID).rev);
  await window.host.save(ID, text, window.made.get(ID).rev);
  await settle();
  assert.equal((await use(window, drawn(2))).text, sentence);
  assert.equal(w.made().get(ID), text);
}, { cases: ['a skin', 'an animation'] });

each('its other skins can still be made, changed and deleted, and what only the companion has stays', async (w, window, { text }) => {
  const extra = readKept(text).design, { id } = await window.skins.open(ID);
  assert.equal((await window.skins.use(ID, id, { skin: tinted(PLAIN, 33, id), name: 'New' })).became, 'kept');
  await window.skins.remove(ID, ONE);
  const { design } = readKept(w.made().get(ID));
  assert.deepEqual([skinsIn(w).map(one => one.split(' ')[1]), Object.keys(design.skins).filter(one => one !== id)], [['33'], Object.keys(extra.skins).filter(one => one !== ONE)]);
  assert.deepEqual(design.plays, extra.plays);
  for (const [one, its] of Object.entries(extra.skins)) if (one !== ONE) assert.deepEqual(design.skins[one], its);
});

for (const [what, otherwise] of [['the body', drawn(3)], ['a skin with the same id', replaceSkin(SKINNED, tinted(PLAIN, 99, ONE))]]) test(`when ${what} looks otherwise in the drawing, the change gets a companion of its own`, async t => {
  const w = world('preview'), text = fileOf(SKINNED, otherwise);
  t.after(() => { for (const window of [...w.windows]) window.close(); });
  const window = await w.open();
  await window.host.save(ID, text, 0);
  await settle();
  await window.drafts.open(ID);
  const answer = await use(window, drawn(1));
  assert.deepEqual([answer.from, answer.became, w.made().get(ID), sourceIn(w, answer.id)], [ID, 'as-new', text, drawn(1)]);
  assert.equal(answer.text, 'Pebble is different from its drawing, and that would be lost with this change, so Pebble stays as it is. What you colored is a new companion.');
  // The same id and the same drawing, with the right design this time.
  await window.host.save(ID, fileOf(SKINNED, SKINNED), window.made.get(ID).rev);
  await settle();
  await window.drafts.open(ID);
  assert.equal((await use(window, drawn(2))).became, 'kept');
});
test('skins and animations that are in the drawing are nothing to say anything about: the companion changes in place', async t => {
  const w = world('preview'), source = moving(glitter(SKINNED, SKINS[0]), WALK, IDLE), window = await w.open();
  t.after(() => { for (const window of [...w.windows]) window.close(); });
  await window.host.save(ID, fileOf(source, source), 0);
  await settle();
  await window.drafts.open(ID);
  const { became } = await use(window, drawn(2, source)), { design, source: kept } = readKept(w.made().get(ID), { source: true });
  assert.deepEqual([became, kept, Object.keys(design.skins), design.plays.map(({ label }) => label), w.made().size], ['kept', drawn(2, source), [ONE, TWO], ['Hop', 'Wave'], 1]);
});
