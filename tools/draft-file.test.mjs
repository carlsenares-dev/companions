// The file of a draft (engine/made-file.js): a drawing, a skin or an animation somebody still works on.
//   node --test tools/draft-file.test.mjs
//   EARLIER=<commit> node --test tools/draft-file.test.mjs      also what the app of that commit does with an animation's
import { pretendRuntime } from './lib/pretend-runtime.mjs';   // (first: it sets up a page without a browser)
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { anySource } from './lib/drawn-sources.mjs';
import { earlierApp } from './lib/earlier-app.mjs';
import { ANIMATION, SKIN } from './lib/own-files.mjs';
import { animationWork, bareWork, isTooLong, markOf, MAX_FILE, readDraft, skinWork, writeDraft } from '../engine/made-file.js';
import { createDrafts } from '../maker/drafts.js';
import { emptySource, paint } from '../maker/source.js';
import { createKept } from '../preview/kept.js';

const bit = JSON.parse(readFileSync(new URL('./maker/bit.json', import.meta.url), 'utf8')), MARK = markOf(bit);
const changed = more => JSON.stringify({ ...JSON.parse(writeDraft({ name: 'Pebble', was: MARK, source: bit })), ...more });
const backwards = value => (Array.isArray(value) ? value.map(backwards) : value && typeof value === 'object'
  ? Object.fromEntries(Object.keys(value).reverse().map(key => [key, backwards(value[key])])) : value);

test('what was written is read again, also an empty grid and a drawing nothing can be made of yet', () => {
  const sources = [bit, emptySource('floats', 4, 48), paint(emptySource(), 'front', [[3, 3]], '#ff0000'), ...Array.from({ length: 200 }, (_, i) => anySource(i))];
  for (const source of sources) for (const [name, was] of [[null, null], ['Pebble 🐸', MARK]]) {
    const text = writeDraft({ name, was, source });
    assert.deepEqual(readDraft(text), { name, was, source });
    assert.equal(writeDraft(readDraft(text)), text);
  }
});

test('its text and the mark of its drawing depend on what it says, not on the order it was put together in', () => {
  assert.equal(writeDraft({ source: backwards(bit) }), writeDraft({ source: bit }));
  assert.equal(markOf(backwards(bit)), MARK);
  assert.equal(markOf(JSON.parse(JSON.stringify(bit))), MARK);
  // (Kept in files for as long as somebody works on a drawing: another way to work it out would make every draft a stranger to its companion.)
  assert.equal(markOf({ b: [1, 'ä'], a: null }), '3kr6ks7utq');
  const marks = new Set(Array.from({ length: 1000 }, (_, i) => markOf(anySource(i))));
  assert.equal(marks.size, new Set(Array.from({ length: 1000 }, (_, i) => writeDraft({ source: anySource(i) }))).size, 'another drawing has another one');
});

test('what a newer version wrote is locked: whatever would be lost by writing it again', () => {
  const locked = (text, source = null, name = null) => assert.deepEqual(readDraft(text), { name, was: null, source, locked: true }, text.slice(0, 200));
  locked(changed({ version: 2 }));
  locked(changed({ version: 99999999999999999999999, source: 'something else' }));
  locked(changed({ mood: 'happy' }), bit, 'Pebble');
  locked(changed({ source: { ...bit, by: 2 } }), null, 'Pebble');
  locked(changed({ source: { ...bit, plan: 'player' } }), null, 'Pebble');
  locked(changed({ source: { ...bit, tail: 'long' } }), bit, 'Pebble');
  for (const picks of [{ walk: 'moonwalk' }, { pointer: 'laserdot' }]) locked(changed({ source: { ...bit, picks } }), { ...bit, picks: {} }, 'Pebble');
  locked(changed({ source: { ...bit, front: { ...bit.front, art: ['A'] } } }), null, 'Pebble');
  for (const name of ['', ' Pebble', 'Peb\u202eble', 5, ['Pebble']]) assert.equal(readDraft(changed({ name })).locked, true, JSON.stringify(name));
  for (const was of ['', 5, 'A long and quite different way to say it', {}]) assert.equal(readDraft(changed({ was })).locked, true, JSON.stringify(was));
  // Nothing is lost of one without a name or a mark.
  assert.deepEqual(readDraft(changed({ name: undefined, was: undefined })), { name: null, was: null, source: bit });
});

// ---------- a skin's ----------
const { skin } = SKIN, MADE = 'my-000000000001', { from, ...inSource } = { ...skin, from: 'gold' }, work = skinWork({ for: 'ghost', skin });
const skinDraft = more => JSON.stringify({ ...JSON.parse(writeDraft({ name: 'Dusk', was: MARK, source: work })), ...more });

test('a draft of a skin says so, and is read again as it was written', () => {
  assert.deepEqual(work, { plan: 'skin', by: 1, for: 'ghost', id: skin.id, skin });
  for (const one of [work, skinWork({ for: 'bit', skin: { ...skin, from } }), skinWork({ for: MADE, skin: inSource })]) for (const [name, was] of [[null, null], ['Dusk', MARK]]) {
    const text = writeDraft({ name, was, source: one });
    assert.deepEqual(readDraft(text), { kind: 'skin', name, was, source: one });
    assert.equal(writeDraft(readDraft(text)), text);
  }
});

test('a draft of a skin with something this version doesn\'t know is locked, and still says that it is a skin\'s', () => {
  const locked = (more, source, name = 'Dusk') => assert.deepEqual(readDraft(skinDraft(more)), { kind: 'skin', name, was: null, source, locked: true }, JSON.stringify(more).slice(0, 200));
  locked({ mood: 'happy' }, work);
  locked({ source: { ...work, tail: 'long' } }, work);
  locked({ source: { ...work, skin: { ...skin, glow: 1 } } }, work);
  locked({ source: { ...work, by: 2 } }, null);
  locked({ source: { ...work, for: 'Not one of ours' } }, null);
  locked({ source: { ...work, id: MADE } }, null);
  locked({ source: { ...work, skin: null } }, null);
  locked({ source: { plan: 'skin' } }, null);
  locked({ name: 5 }, work, null);
  // (Only one of ours has skins to start from.)
  locked({ source: { ...work, for: MADE, skin: { ...skin, from } } }, skinWork({ for: MADE, skin }));
});

// ---------- an animation's ----------
const play = animationWork(ANIMATION), { by, plan, ...inPlay } = play, playDraft = more => JSON.stringify({ ...JSON.parse(writeDraft({ name: 'Dance', was: MARK, source: play })), ...more });

test('a draft of an animation says so, and is read again as it was written', () => {
  const { colors, follows, on, play: its } = ANIMATION;
  assert.deepEqual(play, { plan: 'animation', by: 1, for: 'nessie', id: its.id, colors, follows, on, play: its });
  for (const [name, was] of [[null, null], ['Dance', MARK]]) {
    const text = writeDraft({ name, was, source: play });
    assert.deepEqual(readDraft(text), { kind: 'animation', name, was, source: play });
    assert.equal(writeDraft(readDraft(text)), text);
  }
});

test('a drawing\'s draft can say that pointer play goes on with it, and one without that is written as ever', () => {
  const wish = writeDraft({ name: 'Pebble', was: MARK, source: bit, enablePointer: true }), without = writeDraft({ name: 'Pebble', was: MARK, source: bit });
  assert.deepEqual(readDraft(wish), { name: 'Pebble', was: MARK, source: bit, enablePointer: true });
  assert.equal(writeDraft(readDraft(wish)), wish);
  assert.deepEqual([readDraft(without), without.includes('enablePointer'), writeDraft({ ...readDraft(wish), enablePointer: false })], [{ name: 'Pebble', was: MARK, source: bit }, false, without]);
  const odd = JSON.parse(wish);
  odd.source.enablePointer = 'yes';
  assert.deepEqual(readDraft(JSON.stringify(odd)), { name: 'Pebble', was: null, source: bit, locked: true });
  assert.equal(readDraft(playDraft({ source: { ...play, enablePointer: true } })).locked, true, 'only a drawing\'s');
});

test('a draft of an animation with something this version doesn\'t know is locked, and still says what it is', () => {
  const locked = (more, source, name = 'Dance') => assert.deepEqual(readDraft(playDraft(more)), { kind: 'animation', name, was: null, source, locked: true }, JSON.stringify(more).slice(0, 200));
  locked({ mood: 'happy' }, play);
  locked({ source: { ...play, sound: 'splash' } }, play);
  locked({ source: { ...play, play: { ...play.play, glow: 1 } } }, play);
  locked({ source: { ...play, by: 2 } }, null);
  locked({ source: { ...play, id: MADE } }, null);
  locked({ source: { ...play, for: MADE } }, null);                         // (those of a companion somebody made lie in its drawing)
  locked({ source: { ...play, on: { ...play.on, view: 'side' } } }, null);
  locked({ source: { ...play, play: { ...play.play, pictures: [] } } }, null);
  locked({ source: { plan: 'animation' } }, null);
  assert.deepEqual(inPlay, { for: play.for, id: play.id, colors: play.colors, follows: play.follows, on: play.on, play: play.play });
});

for (const [kind, source] of [[undefined, bit], ['skin', work], ['animation', play]]) test(`only a whole ${kind ?? 'drawing'} draft reaches a host that accepts any text`, async t => {
  const writes = [], host = { drafts: {
    subscribe() {}, list: () => ({ files: [], rev: 0 }),
    save: (id, text) => ({ id, text, rev: writes.push(text) }),
  } };
  const drafts = createDrafts({ host, made: { drawing: () => null }, kind });
  t.after(drafts.stop);
  const keep = async value => {
    const answer = drafts.keep(MADE, value, 'Pebble');
    await drafts.flush();
    return answer;
  };
  assert.equal((await keep(source)).became, 'kept');
  assert.deepEqual((await drafts.open(MADE)).source, source);
  for (const other of [{ ...source, later: true }, { ...source, withCompanion: true }, ...(kind ? [bit] : [])]) {
    const answer = await keep(other);
    assert.deepEqual([answer.became, answer.refused?.code, drafts.unsent().length], ['refused', 'not-saved', 1]);
    assert.deepEqual(writes, [writeDraft({ source, name: 'Pebble' })]);
  }
  assert.equal((await keep(source)).became, 'kept');
  assert.deepEqual(drafts.unsent(), []);
});

test('a plan that is no text is none: locked, whatever it is, and nothing throws', () => {
  for (const plan of [{ toString: 0 }, { a: 1 }, ['animation'], ['skin'], 3, true]) for (const source of [play, work, bit]) {
    const { name, was, source: read, locked, kind, problem } = readDraft(JSON.stringify({ ...JSON.parse(playDraft({})), source: { ...source, plan } }));
    assert.deepEqual({ name, was, locked, kind, problem }, { name: 'Dance', was: null, locked: true, kind: undefined, problem: undefined }, JSON.stringify([plan, source.plan ?? 'a drawing']));
    assert.ok(read === null || read.plan === undefined, 'nothing of it is taken for a plan');
  }
});

test('another id and another name are not another skin or animation; anything else is', () => {
  const bare = source => markOf(bareWork(source)), named = { ...ANIMATION, play: { ...ANIMATION.play, id: MADE, name: 'Other' } };
  assert.equal(bareWork(bit), null);
  assert.equal(bare(work), bare(skinWork({ for: 'ghost', skin: { ...skin, id: MADE, name: 'Other' } })));
  assert.equal(bare(play), bare(animationWork(named)));
  const others = [{ colors: { ...play.colors, a: '#000000' } }, { follows: {} }, { on: { ...play.on, palette: { G: '#3f8f6b', K: '#000000' } } }, { play: { ...play.play, times: 4 } }];
  assert.equal(new Set([play, ...others.map(more => ({ ...play, ...more }))].map(bare)).size, 1 + others.length);
});

test('an app from before knows it can\'t open an animation\'s draft, and never writes over it or takes it away', async t => {
  const app = process.env.EARLIER ? await earlierApp(process.env.EARLIER, ['engine/made-file.js', 'maker/companions.js', 'maker/drafts.js']) : null;
  if (!app) return t.skip('only with EARLIER, a commit that is here');
  t.after(app.close);
  const theirs = await app.load('engine/made-file.js'), { createDrafts } = await app.load('maker/drafts.js'), { createMade } = await app.load('maker/companions.js');
  const text = playDraft({}), read = theirs.readDraft(text), asked = [], kept = createKept({ setOnScreen() {} });
  assert.deepEqual([read.locked, read.source, read.problem], [true, null, undefined]);
  await kept.drafts.save(MADE, text, 0);
  const tells = name => (...args) => { asked.push([name, args[0]]); return kept.drafts[name](...args); };
  const host = { ...kept, drafts: { ...kept.drafts, save: tells('save'), remove: tells('remove'), restore: tells('restore') } };
  const drafts = createDrafts({ host, wait: 0, made: createMade({ runtime: pretendRuntime(), host }) });
  await drafts.ready;
  assert.equal((await drafts.open(MADE)).refused.code, 'locked');
  assert.equal((await drafts.discard(MADE)).refused.code, 'locked');
  assert.equal((await drafts.keep(MADE, bit, 'Moss')).became, 'as-new');
  drafts.stop();
  assert.deepEqual([asked.length, asked.filter(([, id]) => id === MADE), (await kept.drafts.list()).files.find(({ id }) => id === MADE).text], [1, [], text]);
});

test('what is no draft is damaged', () => {
  const texts = ['', 'nonsense', '{', 'null', '[]', '3', '"text"', writeDraft({ source: bit }).slice(0, -1), changed({ format: 'companion' }), changed({ format: undefined }),
    ...[undefined, '1', 0, -1, 1.5, null].map(version => changed({ version })), ...[undefined, null, [], 'text', 3].map(source => changed({ source }))];
  for (const text of [...texts, undefined, null, 5, {}]) assert.deepEqual(readDraft(text), { problem: 'damaged' }, String(text).slice(0, 200));
});

test('its length counts in bytes, and one that is too long stays as it is', () => {
  const long = (bytes, fill) => { const text = changed({}), room = bytes - Buffer.byteLength(text); return text + fill.repeat(room / Buffer.byteLength(fill)); };
  assert.deepEqual(readDraft(long(MAX_FILE, ' ')).source, bit);
  assert.deepEqual(readDraft(long(MAX_FILE + 1, ' ')), { name: null, was: null, source: null, locked: true });
  for (const [fill, each] of [['a', 1], ['ä', 2], ['€', 3], ['🐸', 4]]) {
    const most = Math.floor(MAX_FILE / each);
    assert.deepEqual([isTooLong(fill.repeat(most)), isTooLong(fill.repeat(most + 1))], [false, true], fill);
  }
});
