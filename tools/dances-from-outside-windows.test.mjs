// Somebody makes dances for Bit, for a jellyfish and for Clawd in the menu (maker/own-animations.js), on both hosts: the preview's and the app's. Only
// what the calls answer, what is on the disk and what the app has as chosen is looked at. Written from what is promised.
//   node --test tools/dances-from-outside-windows.test.mjs
//   node tools/dances-from-outside-windows.test.mjs 200 1000       so many days by chance on each host, from that number on (else 8, from 0)
import { BIT, JELLY, accepted, drawn, fileOf, idFor, inEditor, inFile, isSwitched, later, listOf, numberOf, refused, restsOf, rowOf, settle } from './lib/animation-windows.mjs';   // (first: it brings what the engine needs of a page while it loads)
import { CLAWD, fileOut, hostWorld, onBoth } from './lib/own-hosts-outside.mjs';
import assert from 'node:assert/strict';
import './lib/files-from-others.mjs';
import { readDraft, readKept } from '../engine/made-file.js';
import { byChance } from './lib/dances-outside.mjs';

const [, , MANY, FIRST] = process.argv, DAYS = Number(process.env.DANCE_DAYS ?? MANY) || 8, START = Number(process.env.DANCE_START ?? FIRST) || 0, STEPS = 60;
const both = (name, run, how) => onBoth(import.meta.url, name, run, how), [one, two, three] = [1, 2, 3].map(idFor);
const take = async (finish, window, n, { id = idFor(n), as = 'dance', name = `Move ${n}`, companion = BIT } = {}) => accepted(await finish(window.made.takeIn(fileOf(n, { id, as, name, companion })))).id;
const use = (window, { id, out, name, companion = BIT }) => window.animations.use(companion, id, { ...out, name });
const openedAs = async (finish, window, id, n, as, companion = BIT) => { const opened = accepted(await finish(window.animations.open(companion, { animation: id })), id); return { id, companion, name: opened.editor.name, out: later(drawn(1, { companion, as, id }), n) }; };
const onIn = (window, companion = BIT) => listOf(window, companion).animations.filter(({ on }) => on).map(({ id }) => id).sort();
const offIn = (w, companion = BIT) => Object.entries(w.chosen(companion).does).filter(([, on]) => on === false).map(([name]) => name);

both('A dance in the menu from the first step to a deleted one that is back: it is in the list, is on, has a switch and can’t be picked.', async ({ finish, w }) => {
  let window = await finish(w.open());
  const { id } = accepted(await finish(window.animations.open(BIT, { as: 'dance' }))), out = drawn(5, { as: 'dance', id });
  accepted(await finish(window.animations.keep(BIT, id, out, 'Sway')), id);
  assert.deepEqual([w.made().size, listOf(window, BIT).drafts.map(row => [row.id, row.name])], [0, [[id, 'Sway']]]);
  window = await finish(w.restart());
  const again = accepted(await finish(window.animations.open(BIT, { animation: id })), id);
  assert.deepEqual([again.from, numberOf(inEditor(again)), again.editor.play.as], ['draft', 5, 'dance']);
  const used = accepted(await finish(use(window, { id, out, name: 'Sway' })), id);
  assert.deepEqual([used.on, used.why, used.pushed, w.drafts().size], [true, null, [], 0]);
  const check = (name, on) => {
    const { animations, drafts, missing } = listOf(window, BIT);
    assert.deepEqual([animations.map(row => [row.id, row.name, row.as, row.on, restsOf(row), row.locked]), drafts, missing], [[[id, name, 'dance', on, null, false]], [], []]);
    assert.deepEqual([w.chosen(BIT).plays, offIn(w)], [{}, on ? [] : [`${BIT}.${id}`]]);
    const file = inFile(w.made().get(id));
    assert.deepEqual([file.as, file.number, file.name, 'times' in file.play], ['dance', 5, name, false]);
  };
  check('Sway', true);
  const text = w.made().get(id);
  for (const as of ['dance', 'idle', 'walk', 'sleep', 'attack', 'fly', 'party', undefined]) refused(await finish(window.animations.pick(BIT, as, id)));
  assert.equal(w.made().get(id), text);
  check('Sway', true);
  accepted(await finish(window.animations.turn(BIT, id, false)), id);
  check('Sway', false);
  accepted(await finish(window.animations.rename(BIT, id, 'Bounce')), id);
  check('Bounce', false);
  const { text: outside } = await finish(fileOut(w, window, 'animations', BIT, id));
  assert.equal(outside, w.made().get(id));
  const { rev } = accepted(await finish(window.animations.remove(BIT, id)), id);
  assert.deepEqual([w.made().size, listOf(window, BIT).animations], [0, []]);
  accepted(await finish(window.animations.restore(BIT, id, rev)), id);
  check('Bounce', false);
  window = await finish(w.restart());
  check('Bounce', false);
  accepted(await finish(window.animations.turn(BIT, id, true)), id);
  check('Bounce', true);
  // Somebody else gets the file.
  const there = hostWorld(w.app ? 'preview' : 'app');
  try {
    const other = await finish(there.open());
    accepted(await finish(other.made.takeIn(outside)), id);
    assert.equal(there.made().get(id), outside);
    assert.deepEqual(listOf(other, BIT).animations.map(row => [row.id, row.name, row.as, row.on]), [[id, 'Bounce', 'dance', true]]);
  } finally { for (const open of [...there.windows]) open.close(); there.app?.restart(); }
});

for (const was of ['walk', 'sleep', 'attack', 'idle']) both(`From “${was}” to a dance and back with “Use it”: the work is one and the same, it is on where it is for, and nothing is left where it was.`, async ({ finish, w }) => {
  const window = await finish(w.open()), slot = as => (isSwitched(as) ? undefined : w.chosen(BIT).plays[as] ?? null);
  await take(finish, window, 1, { as: was });
  await take(finish, window, 2, { as: 'dance' });
  if (!isSwitched(was)) accepted(await finish(window.animations.pick(BIT, was, one)), one);
  for (const [n, as] of [[8, 'dance'], [9, was], [10, 'dance']]) {
    // (It was switched off meanwhile: “Use it” puts it on.)
    if (isSwitched(rowOf(window, BIT, one).as)) accepted(await finish(window.animations.turn(BIT, one, false)), one);
    const answer = accepted(await finish(use(window, await openedAs(finish, window, one, n, as))), one), row = rowOf(window, BIT, one), file = inFile(w.made().get(one));
    assert.deepEqual([answer.on, row.on, row.as, file.as, file.number, file.name], [true, true, as, as, n, 'Move 1']);
    if (!isSwitched(was)) assert.equal(slot(was), as === 'dance' ? null : one);
    assert.deepEqual([window.playing(BIT, as).includes(one), onIn(window), listOf(window, BIT).missing, w.drafts().size, w.chosen(BIT).plays.dance], [true, [one, two], [], 0, undefined]);
    if (isSwitched(as)) assert.deepEqual(offIn(w), []);
  }
});

both('What takes the place of a dance has to be one, is on or off as that was, and the old one can come back.', async ({ finish, w }) => {
  const window = await finish(w.open());
  for (const [n, as] of [[1, 'dance'], [2, 'idle'], [3, 'dance'], [4, 'dance']]) await take(finish, window, n, { as });
  accepted(await finish(window.animations.turn(BIT, one, false)), one);
  const files = [...w.made()];
  refused(await finish(window.animations.replace(BIT, one, two)));
  refused(await finish(window.animations.replace(BIT, two, one)));
  assert.deepEqual([...w.made()].sort(), files.sort(), 'nothing is another one');
  const { rev } = accepted(await finish(window.animations.replace(BIT, one, three)), three);
  assert.deepEqual([rowOf(window, BIT, one), rowOf(window, BIT, three).on, rowOf(window, BIT, two).on], [undefined, false, true]);
  accepted(await finish(window.animations.restore(BIT, one, rev)), one);
  assert.equal(w.made().get(one), new Map(files).get(one));
});

both('Thirteen dances for Bit and seventeen animations: all are kept and listed, each that waits says so, and it dances once another one is off.', async ({ finish, w }) => {
  const window = await finish(w.open());
  for (let n = 1; n <= 13; n++) await take(finish, window, n);
  for (let n = 14; n <= 17; n++) await take(finish, window, n, { as: 'idle' });
  const waiting = () => listOf(window, BIT).animations.filter(row => restsOf(row) === 'room').map(({ id }) => id), all = Array.from({ length: 17 }, (_, i) => idFor(i + 1));
  assert.deepEqual([listOf(window, BIT).animations.map(({ id }) => id), onIn(window), [...w.made().keys()].sort()], [all, all, all]);
  assert.deepEqual([window.playing(BIT, 'dance').length <= 12, window.playing(BIT, 'idle').length, waiting()], [true, 4, all.filter(id => ![...window.playing(BIT, 'dance'), ...window.playing(BIT, 'idle')].includes(id))]);
  assert.ok(waiting().includes(idFor(13)));
  const before = waiting()[0], answer = accepted(await finish(window.animations.turn(BIT, one, false)), one);
  assert.equal(answer.on, false);
  assert.ok(!waiting().includes(before) && window.playing(BIT, 'dance').includes(before), 'the next one has its room');
  // One more, the first by its id, says whom it pushes out: a dance.
  const id = idFor(0), out = drawn(18, { as: 'dance', id }), were = waiting(), said = await finish(window.animations.beforeUse(BIT, { ...out, name: 'First' }));
  assert.equal(await take(finish, window, 18, { id, name: 'First' }), id);
  assert.deepEqual(said.pushed.map(row => row.id).sort(), waiting().filter(other => !were.includes(other)), 'those it names wait then, and nobody else');
  const used = accepted(await finish(use(window, { id, out, name: 'First' })), id);
  assert.deepEqual([used.on, used.why, said.why], [true, null, null]);
  assert.ok(said.pushed.length && said.pushed.every(({ id: pushed }) => rowOf(window, BIT, pushed).as === 'dance'));
  assert.ok(window.playing(BIT, 'dance').includes(id));
  assert.equal(w.made().size, 18);
});

both('A file of a dance with something in it that nobody here knows is shown, locked and handed out to the letter, and can still be switched.', async ({ finish, w }) => {
  const window = await finish(w.open()), file = JSON.parse(fileOf(3, { id: one, as: 'dance' })), text = JSON.stringify({ ...file, play: { ...file.play, times: 2, beats: 8 } });
  await finish(window.host.save(one, text, 0));
  await settle();
  const row = rowOf(window, BIT, one);
  assert.deepEqual([row.as, row.on, row.locked], ['dance', true, true]);
  refused(await finish(window.animations.open(BIT, { animation: one })));
  refused(await finish(window.animations.rename(BIT, one, 'Mine')));
  assert.equal(accepted(await finish(window.animations.turn(BIT, one, false)), one).on, false);
  assert.equal((await finish(fileOut(w, window, 'animations', BIT, one))).text, text);
  assert.equal(w.made().get(one), text);
});

// ---------- the disk is full ----------
for (const what of ['made.save', 'settings.save', 'drafts.save', 'drafts.remove']) both(`A walk becomes a dance while “${what}” is refused: what was there or what is new is on the disk, whole, and the next try does it.`, async ({ finish, tick, w }) => {
  const window = await finish(w.open());
  await take(finish, window, 1, { as: 'walk' });
  accepted(await finish(window.animations.pick(BIT, 'walk', one)), one);
  const entry = await openedAs(finish, window, one, 9, 'dance'), text = w.made().get(one);
  w.refuse.add(what);
  const kept = window.animations.keep(BIT, one, entry.out, entry.name), answer = await finish(use(window, entry));
  await finish(kept);
  if (answer.refused) refused(answer);
  const now = inFile(w.made().get(one));
  assert.deepEqual([now.as, now.number], w.made().get(one) === text ? ['walk', 1] : ['dance', 9]);
  if (!answer.refused) assert.deepEqual([now.as, rowOf(window, BIT, one).on], ['dance', true]);
  if (now.as === 'walk') assert.equal(w.chosen(BIT).plays.walk, one, 'it walks as before');
  w.refuse.clear();
  await finish(window.animations.flush());
  await tick(6000);
  assert.ok([...w.drafts().values()].some(its => numberOf(readDraft(its).source) === 9) || inFile(w.made().get(one)).number === 9, 'the work is somewhere');
  assert.equal(accepted(await finish(use(window, entry)), one).on, true);
  const file = inFile(w.made().get(one));
  assert.deepEqual([file.as, file.number, w.chosen(BIT).plays, onIn(window)], ['dance', 9, {}, [one]]);
  const next = await finish(w.restart());
  assert.deepEqual([listOf(next, BIT).animations.map(row => [row.id, row.as, row.on, row.draft]), listOf(next, BIT).drafts, listOf(next, BIT).missing], [[[one, 'dance', true, false]], [], []]);
});

// ---------- days by chance ----------
// One person, one thing after the other, with a book of what there has to be: each animation's file, what is unfinished of it, and whether it is on.
// Now and then the disk refuses something: then each thing is as it was before or as it was asked for, never gone and never something else, and once
// there is room again the work is there.
const NAMES = ['Sway', 'Bounce', 'dance.bounce', 'Moss', '東京'], WHO = [BIT, BIT, BIT, JELLY, CLAWD], REFUSED = ['made.save', 'settings.save', 'drafts.save', 'made.remove', 'made.restore'];
async function aDay(seed, { finish, tick, w }) {
  const { whole, one: pick, chance } = byChance(`days ${seed}`), book = new Map(), plays = { [BIT]: {}, [JELLY]: {}, [CLAWD]: {} }, offs = new Set(), trail = [], did = {}, gone = [];
  let window = await finish(w.open()), n = 1, ids = 1;
  const momentsFor = companion => [companion === JELLY ? 'fly' : 'walk', 'sleep', 'attack', 'idle', 'idle', 'dance', 'dance', 'dance'];
  const isOn = (id, { companion, as }) => (isSwitched(as) ? !offs.has(id) : plays[companion][as] === id), kept = () => [...book].filter(([, { file }]) => file);
  const putOn = (id, companion, as) => { for (const [at, it] of Object.entries(plays[companion])) if (it === id && at !== as) delete plays[companion][at]; if (isSwitched(as)) offs.delete(id); else plays[companion][as] = id; };
  // (Used, and then something was refused: what was unfinished can still be on the disk, and is what the file has. That is nothing unfinished.)
  const isSame = ({ file, draft }) => !!file && !!draft && file.number === draft.number && file.as === draft.as;
  // What there is, as the disk, the settings and the list say it.
  function check(about) {
    for (const [id, { companion, file, draft }] of book) {
      const has = w.made().get(id) ?? null, its = inFile(has);
      assert.deepEqual(its && { number: its.number, as: its.as, name: its.name, for: its.for }, file && { ...file, for: companion }, `${about}: the file ${id}`);
      if (has) assert.ok(!readKept(has).problem && !readKept(has).locked, `${about}: ${id} is a good file`);
      const drafts = [...w.drafts().values()].map(text => readDraft(text)).filter(({ source }) => source?.id === id && source.for === companion);
      if (!isSame({ file, draft }) || drafts.length) assert.deepEqual(drafts.map(({ source }) => [numberOf(source), source.play.as]), draft ? [[draft.number, draft.as]] : [], `${about}: what is unfinished of ${id}`);
    }
    assert.equal(w.made().size, kept().length, `${about}: as many files`);
    for (const companion of [BIT, JELLY, CLAWD]) {
      const { animations, drafts } = listOf(window, companion), its = kept().filter(([, one]) => one.companion === companion);
      assert.deepEqual(animations.map(row => [row.id, row.name, row.as, row.on, row.draft && !isSame(book.get(row.id) ?? {})]), its.map(([id, { file, draft }]) => [id, draft?.name ?? file.name, file.as, isOn(id, { companion, as: file.as }), !!draft && !isSame({ file, draft })]).sort(([a], [b]) => (a < b ? -1 : 1)), `${about}: the list of ${companion}`);
      assert.deepEqual(drafts.map(row => row.id).sort(), [...book].filter(([, it]) => it.companion === companion && !it.file && it.draft).map(([id]) => id).sort(), `${about}: those of ${companion} that were never used`);
      for (const as of ['idle', 'dance']) {
        const on = its.filter(([id, { file }]) => file.as === as && isOn(id, { companion, as })).map(([id]) => id).sort(), waits = animations.filter(row => restsOf(row)).map(({ id }) => id);
        assert.deepEqual(window.playing(companion, as).sort(), on.filter(id => !waits.includes(id)), `${about}: what ${companion} does (${as})`);
        assert.ok(waits.every(id => restsOf(rowOf(window, companion, id)) === 'room'), about);
      }
      assert.equal(w.chosen(companion).plays.dance, undefined);
    }
  }
  const after = (id, change) => book.set(id, { ...book.get(id), ...change });
  const ways = {
    async take() {
      const companion = pick(WHO), as = pick(momentsFor(companion)), taken = chance(0.2) && kept().length ? pick(kept())[0] : null, id = taken ?? idFor(ids++), number = n++, name = pick(NAMES), text = fileOf(number, { id, as, name, companion });
      return [`takes one in for ${companion} (${as})`, async () => {
        const answer = await finish(taken ? window.made.takeIn(text, { how: 'both' }) : window.made.takeIn(text));
        if (answer.id) { book.set(answer.id, { companion, file: { number, as, name }, draft: null }); assert.equal(answer.id === id, !taken, 'it never takes the place of another one'); }
        return answer;
      }];
    },
    async make() {
      const companion = pick(WHO), as = pick(momentsFor(companion)), number = n++, name = pick(NAMES), isUsed = chance(0.7);
      return [`makes one for ${companion} (${as})${isUsed ? '' : ', and leaves it'}`, async () => {
        const { id } = accepted(await finish(window.animations.open(companion, { as }))), out = drawn(number, { companion, as, id }), answer = await finish(isUsed ? use(window, { id, companion, out, name }) : window.animations.keep(companion, id, out, name));
        book.set(id, { companion, file: null, draft: null });
        if (answer.refused) return { ...answer, about: { id, new: { number, as, name }, isUsed } };
        after(id, isUsed ? { file: { number, as, name } } : { draft: { number, as, name } });
        if (isUsed) putOn(id, companion, as);
        return answer;
      }];
    },
    async change() {
      const its = [...book].filter(([, it]) => it.file || it.draft);
      if (!its.length) return null;
      const [id, { companion, file, draft }] = pick(its), was = draft ?? file, as = chance(0.5) ? was.as : pick(momentsFor(companion)), number = n++, isUsed = chance(0.6);
      return [`changes ${id.slice(-2)} (${was.as} to ${as})${isUsed ? '' : ', and leaves it'}`, async () => {
        const opened = accepted(await finish(window.animations.open(companion, { animation: id })), id);
        assert.deepEqual([numberOf(inEditor(opened)), opened.editor.name, inEditor(opened).play.as], [was.number, was.name, was.as], 'the editor has the last of it');
        const out = drawn(number, { companion, as, id }), its = { number, as, name: was.name }, answer = await finish(isUsed ? use(window, { id, companion, out, name: was.name }) : window.animations.keep(companion, id, out, was.name));
        if (answer.refused) return { ...answer, about: { id, new: its, isUsed } };
        assert.equal(answer.id, id);
        after(id, isUsed ? { file: its, draft: null } : { draft: its });
        if (isUsed) putOn(id, companion, as);
        return answer;
      }, id];
    },
    async turn() {
      const its = kept().filter(([, { file }]) => isSwitched(file.as));
      if (!its.length) return null;
      const [id, { companion }] = pick(its), on = chance(0.5);
      return [`switches ${id.slice(-2)} ${on ? 'on' : 'off'}`, async () => { const answer = await finish(window.animations.turn(companion, id, on)); if (!answer.refused) { if (on) offs.delete(id); else offs.add(id); } return answer; }];
    },
    async pick() {
      const its = kept();
      if (!its.length) return null;
      const [id, { companion, file: { as } }] = pick(its), none = chance(0.3), at = isSwitched(as) ? 'dance' : as;
      return [`picks ${none ? 'none' : id.slice(-2)} (${at})`, async () => {
        const answer = await finish(window.animations.pick(companion, at, none && at !== 'dance' ? null : id));
        if (at === 'dance') { refused(answer); return {}; }
        if (!answer.refused) { if (none) delete plays[companion][as]; else plays[companion][as] = id; }
        return answer;
      }];
    },
    async rename() {
      const its = kept();
      if (!its.length) return null;
      const [id, { companion, file, draft }] = pick(its), name = `${pick(NAMES)} ${n++}`.slice(0, 20);
      return [`calls ${id.slice(-2)} ${name}`, async () => { const answer = await finish(window.animations.rename(companion, id, name)); if (answer.refused) return { ...answer, about: { id, name } }; after(id, { file: { ...file, name }, draft: draft && { ...draft, name } }); return answer; }, id];
    },
    async remove() {
      const its = kept();
      if (!its.length) return null;
      const [id, { companion }] = pick(its);
      return [`deletes ${id.slice(-2)}`, async () => { const answer = await finish(window.animations.remove(companion, id)); if (answer.refused) return { ...answer, about: { id, isGone: true } }; gone.push([id, answer.rev, book.get(id)]); book.delete(id); return answer; }, id];
    },
    async restore() {
      if (!gone.length) return null;
      const at = whole(0, gone.length - 1), [id, rev, was] = gone[at];
      if (book.has(id)) return null;
      return [`brings back ${id.slice(-2)}`, async () => { const answer = await finish(window.animations.restore(was.companion, id, rev)); if (answer.refused) return { ...answer, about: { id, back: was, at } }; gone.splice(at, 1); book.set(id, was); return answer; }, id];
    },
    async file() {
      const its = kept();
      if (!its.length) return null;
      const [id, { companion }] = pick(its);
      return [`saves ${id.slice(-2)} as a file`, async () => { assert.equal((await finish(fileOut(w, window, 'animations', companion, id))).text, w.made().get(id)); return {}; }];
    },
    async start() { return ['starts anew', async () => { window = await finish(w.restart()); gone.length = 0; return {}; }]; },
  };
  try {
    for (let step = 0; step < STEPS; step++) {
      const way = pick(['take', 'make', 'make', ...Object.keys(ways), 'change', 'change', 'turn', 'turn', 'remove', 'restore']), made = kept().length > 24 && ['take', 'make'].includes(way) ? null : await ways[way]();
      if (!made) continue;
      const [says, run, target] = made, isOpen = !['start', 'file'].includes(way) && !(way === 'restore' && gone.some(([, , { draft }]) => draft)), no = isOpen && chance(0.3) ? pick(REFUSED) : null;   // (what is unfinished of a deleted one can stay away, and the answer says so)
      trail.push(`${says}${no ? ` (${no} refused)` : ''}`);
      if (no) w.refuse.add(no);
      const texts = new Map(w.made()), answer = await run();
      w.refuse.clear();
      if (answer.refused) assert.ok(no, `refused without a reason: ${JSON.stringify(answer.refused)}`);
      did[way] = (did[way] ?? 0) + 1;
      if (no) {
        // Whatever it said: each other file is to the letter as it was, and this one is as it was or as it was to be.
        await finish(window.animations.flush());
        await tick(6000);
        const { about } = answer, id = about?.id;
        for (const [other, text] of texts) if (other !== target) assert.equal(w.made().get(other), text, `${says}: ${other} is another file`);
        if (about) {
          did.refused = (did.refused ?? 0) + 1;
          const text = w.made().get(id) ?? null, now = inFile(text), was = texts.get(id) ?? null, drafts = [...w.drafts().values()].map(it => readDraft(it).source).filter(source => source?.id === id);
          const file = now && { number: now.number, as: now.as, name: now.name }, draft = drafts[0] ? { number: numberOf(drafts[0]), as: drafts[0].play.as } : null, before = book.get(id) ?? about.back ?? null;
          assert.ok(drafts.length <= 1, `${says}: one draft at most`);
          if (about.new) {
            assert.ok(text === was || (about.isUsed && file.number === about.new.number && file.as === about.new.as), `${says}: the file is the one before or the new one`);
            assert.ok(file?.number === about.new.number || draft?.number === about.new.number, `${says}: once there is room again the work is there`);
          } else if (about.name) assert.ok(file && file.number === before.file.number && file.as === before.file.as && [before.file.name, about.name].includes(file.name), `${says}: only its name can be another one`);
          else if (about.isGone) assert.ok(text === was && (draft?.number === before.draft?.number || isSame(before)), `${says}: refused, it is still there with what was unfinished`);
          else assert.ok(!file || (file.number === about.back.file.number && file.as === about.back.file.as), `${says}: it is back whole or not at all`);
          // From here on the book goes by what is there.
          const companion = before?.companion ?? book.get(id)?.companion;
          if (!file && !draft) book.delete(id); else {
            const names = Object.fromEntries([...listOf(window, companion).animations, ...listOf(window, companion).drafts].map(row => [row.id, row.name]));
            book.set(id, { companion, file, draft: draft && { ...draft, name: names[id] } });
          }
          if (about.back && file) gone.splice(about.at, 1);
        }
        if (answer.refused) for (const companion of [BIT, JELLY, CLAWD]) {
          const { plays: picked, does } = w.chosen(companion), was = plays[companion];
          for (const as of ['walk', 'fly', 'sleep', 'attack']) if ((picked[as] ?? null) !== (was[as] ?? null)) assert.ok(as in was && was[as] === target && !picked[as], `${says}: ${companion}'s ${as} is ${picked[as]}, and nobody chose it`);
          plays[companion] = { ...picked };
          for (const [other, its] of book) if (its.companion === companion) {
            const isOff = does[`${companion}.${other}`] === false;
            if (isOff !== offs.has(other)) assert.ok(other === target && !isOff, `${says}: the switch of ${other} is another one`);
            if (isOff) offs.add(other); else offs.delete(other);
          }
        }
      }
      check(`${step}, ${says}`);
    }
    window = await finish(w.restart());
    check('after another start');
  } catch (error) { throw new Error(`day ${seed} (node tools/dances-from-outside-windows.test.mjs 1 ${seed}): ${trail.join('; ')}: ${error.message}`, { cause: error }); }
  for (const open of [...w.windows]) open.close();
  return did;
}
both(`${DAYS} days by chance, from number ${START}: dances and other animations for three companions, made, taken in, moved to another moment, switched, renamed, deleted and brought back, with a disk that now and then refuses.`, async ({ finish, tick, w: first, kind, t }) => {
  const did = {}, wrong = [];
  for (let seed = START; seed < START + DAYS && wrong.length < 3; seed++) {
    const w = seed === START ? first : hostWorld(kind);
    try { for (const [way, count] of Object.entries(await aDay(seed, { finish, tick, w }))) did[way] = (did[way] ?? 0) + count; } catch (error) { wrong.push(error.message); } finally { for (const open of [...w.windows]) open.close(); w.app?.restart(); }
  }
  t.diagnostic(JSON.stringify(did));
  assert.deepEqual(wrong, []);
  if (DAYS >= 8) for (const way of ['take', 'make', 'change', 'turn', 'pick', 'rename', 'remove', 'restore', 'file', 'start', 'refused']) assert.ok(did[way] > 2, `${way}: ${did[way]}`);
}, { timeout: 540000 });
