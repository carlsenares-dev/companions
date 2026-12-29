// Files that can't be opened between ones that can, in a browser's storage, with whatever comes to somebody's mind in several tabs: saved, deleted,
// brought back, broken by something else, deleted for good from a line that was listed long ago, with a full storage and loaded again. After each
// step a small list of its own says what has to be there.
//   node --test tools/delete-chance-outside.test.mjs      DELETE_RUNS=2000 tries more, DELETE_SEED=17 only that one, DELETE_SAY=1 says each step
import { broken, browser, deletes, DRAFT_KINDS, entryFor, entryOf, failedAt, good, HIGHEST, idOf, isDraft, keyOf, KINDS, settled, statesOf, troubleIn } from './lib/broken-files.mjs';   // (first: it brings what the engine needs of a page)
import assert from 'node:assert/strict';
import test from 'node:test';

const RUNS = Number(process.env.DELETE_RUNS) || 200, STEPS = 40, SEEDS = process.env.DELETE_SEED ? [Number(process.env.DELETE_SEED)] : Array.from({ length: RUNS }, (_, n) => n + 1);
function random(seed) {
  let state = (seed * 2_654_435_761) >>> 0;
  const pick = length => { state = (Math.imul(state, 1664525) + 1013904223) >>> 0; return Math.floor(state / 0x100000000 * length); };
  return { pick, of: list => list[pick(list.length)] };
}
const ALL = [...KINDS, ...DRAFT_KINDS], IDS = [1, 2, 3].map(idOf), LINE = HIGHEST - 1e6;
const HIGH = [LINE - 3, LINE - 2, LINE - 1, LINE, LINE + 1, HIGHEST - 2, HIGHEST - 1, HIGHEST, '9007199254740993', '9'.repeat(30)];

// near: whether numbers near the highest are among them. isTight: whether the storage is full at times. unlocked: a browser without locks.
async function plays(seed, { near, isTight, unlocked }) {
  const { pick, of } = random(seed), b = browser(), steps = [], say = what => { steps.push(what); if (process.env.DELETE_SAY) console.log(steps.length, what); };
  // What has to be there: by its place, the file in it (or the one that was deleted last from it), and the copies of drawings that were put aside.
  // A file: { mark, text, kind, state (none: it's whole), isGone }.
  const places = new Map(), aside = new Set(), taken = new Set();
  // Deleted ones whose text isn't in the storage any more, since something else took their place. A tab that knew them can still bring them back.
  const former = new Map();                                    // text -> the file
  const drop = key => { const file = places.get(key); if (file?.isGone) former.set(file.text, file); places.delete(key); };
  let marks = 0, isFull = false;
  const newMark = () => `Mark ${seed}-${++marks}.`;
  const marksIn = () => [...new Set([...b.values.values()].join('\n').match(/Mark \d+-\d+\./g))].sort();
  const found = file => [...b.values].filter(([, entry]) => entry.includes(file.mark));
  const isAside = file => file.state && isDraft(file.kind) && ['damaged', 'nested'].includes(file.state);   // (a page puts it aside when it reads it)
  // What is in the storage is what has to be there, and nothing of what was deleted for good or replaced.
  function look() {
    // (With a full storage what was deleted can go to make room for something else.)
    if (isFull) for (const [key, file] of places) if (file.isGone && !found(file).length) drop(key);
    const wanted = new Set([...[...places.values()].map(({ mark }) => mark), ...[...aside].map(({ mark }) => mark)]), seen = marksIn();
    assert.deepEqual(seen, [...wanted].sort(), 'the files that are in the storage');
    for (const [key, file] of places) if (!isAside(file)) assert.deepEqual([entryOf(b.values.get(key)).text, entryOf(b.values.get(key)).isDeleted], [file.text, !!file.isGone], `${key}: its text`);
    for (const [key] of places) if (isAside(places.get(key)) && !b.values.get(key)?.includes(places.get(key).mark)) { aside.add(places.get(key)); places.delete(key); }
  }
  // What a page finds of all that.
  async function finds(tab, who) {
    const { files } = await tab.kept.list(), drafts = (await tab.kept.drafts.list()).files, trouble = await troubleIn(tab.kept);
    look();
    const isBad = file => !!file.state && !file.isGone, texts = [...files.map(({ id, text }) => [`made.${id}`, text]), ...drafts.map(({ id, text }) => [`draft.${id}`, text])].filter(([key]) => !trouble.some(one => one.key === key));
    assert.deepEqual(new Map(texts.sort()), new Map([...places].filter(([, file]) => !file.state && !file.isGone).map(([key, { text }]) => [key, text]).sort()), `${who}: what can be opened`);
    // (What was put aside in this storage by another page has no line here before the next start.)
    const lines = trouble.map(({ key }) => b.values.get(key)?.match(/Mark \d+-\d+\./)?.[0] ?? `nothing at ${key}`).sort(), bad = [...places.values()].filter(isBad).map(({ mark }) => mark), all = [...bad, ...[...aside].map(({ mark }) => mark)].sort();
    if (who === 'a new page') assert.deepEqual(lines, all, `${who}: its lines`);
    else assert.deepEqual([lines.filter(mark => !all.includes(mark)), bad.filter(mark => !lines.includes(mark))], [[], []], `${who}: its lines`);
    const bin = [...(await tab.kept.deleted()).all.map(({ id, text }) => [`made.${id}`, text]), ...(await tab.kept.drafts.deleted()).all.map(({ id, text }) => [`draft.${id}`, text])];
    assert.deepEqual(new Map(bin.filter(([, text]) => who === 'a new page' || !former.has(text)).sort()), new Map([...places].filter(([, file]) => file.isGone && (!file.state || file.state === 'refused')).map(([key, { text }]) => [key, text]).sort()), `${who}: what can be brought back`);   // (one that can't be read at all stands in no list)
    return trouble;
  }
  const open = () => b.tab({ unlocked }), tabs = [open(), open()], pressed = [];
  const storeOf = (tab, kind) => (isDraft(kind) ? tab.kept.drafts : tab.kept);
  // What a tab knows of the number there. (One that sleeps finds out when it asks.)
  const revIn = async (tab, kind, id) => (await storeOf(tab, kind).list()).files.find(one => one.id === id)?.rev ?? 0;

  const DOES = {
    async write() {                                            // something else writes there: a whole file, or one that can't be opened
      const kind = of(ALL), id = of(IDS), key = keyOf(kind, id), state = pick(4) ? of(statesOf(kind)) : null, mark = newMark();
      const text = state ? broken(state, kind, id, mark) : good(kind, id, mark), number = near && pick(2) ? of(HIGH) : 1 + pick(30);
      if (isFull && text.length > 50_000) return;
      say(`written: ${state ?? 'whole'} ${kind} at ${key} with ${number}, ${mark}`);
      drop(key);
      b.write(key, `${number} ${text}`);
      places.set(key, { mark, text, kind, state });
    },
    async save() {
      const kind = of(ALL), id = of(IDS), key = keyOf(kind, id), mark = newMark(), text = good(kind, id, mark), tab = of(tabs), rev = await revIn(tab, kind, id);
      look();
      const there = places.get(key), store = storeOf(tab, kind);
      let code = await store.save(id, text, rev).then(() => null, error => error);
      // (It has no number for a deleted one until it's told.)
      if (code?.code === 'changed' && code.now?.text === null) code = await store.save(id, text, code.now.rev).then(() => null, error => error);
      say(`saved: ${kind} at ${key} on ${rev}, ${mark}: ${code?.code ?? 'kept'}`);
      // (Over a file it goes whatever that says, as ever; only a drawing of a newer version is kept from it.)
      const mayNot = there && !there.isGone && isDraft(kind) && ['newer', 'long'].includes(there.state);
      if (mayNot) assert.equal(code?.code, 'newer', 'a usual save doesn’t go over it');
      else if (!isFull) assert.equal(code, null);
      if (!code) { drop(key); places.set(key, { mark, text, kind, state: null }); }
    },
    async remove() {
      const [key, file] = of([...places]) ?? [];
      if (!key || file.isGone) return;
      const tab = of(tabs), id = key.slice(key.indexOf('.') + 1), store = storeOf(tab, file.kind), rev = await revIn(tab, file.kind, id);
      look();
      if (!places.has(key)) return;
      const code = await store.remove(id, rev).then(() => null, ({ code }) => code);
      say(`deleted as usual: ${file.state ?? 'whole'} ${key} on ${rev}: ${code ?? 'gone'}`);
      if (file.state === 'long' || isDraft(file.kind) && file.state === 'newer') assert.equal(code, 'newer', 'a usual delete doesn’t take it');
      else if (!isFull) assert.equal(code, null);
      if (!code) places.set(key, { ...file, isGone: true });
    },
    async restore() {
      const tab = of(tabs), store = of([tab.kept, tab.kept.drafts]), row = of((await store.deleted()).all);
      if (!row) return;
      const key = `${store === tab.kept ? 'made' : 'draft'}.${row.id}`, code = await store.restore(row.id, row.rev).then(() => null, ({ code }) => code);
      say(`brought back: ${key} on ${row.rev}: ${code ?? 'there'}`);
      if (!isFull) assert.equal(code, null);
      if (!code) places.set(key, { ...(places.get(key)?.text === row.text ? places.get(key) : former.get(row.text)), isGone: false });
    },
    async lines() {                                            // somebody presses Delete on some lines, and thinks about it
      const tab = of(tabs), trouble = await troubleIn(tab.kept);
      look();
      for (const line of trouble) if (pick(2)) pressed.push({ entry: entryFor(line), key: line.key, rev: line.rev, was: b.values.get(line.key), mark: b.values.get(line.key)?.match(/Mark \d+-\d+\./)?.[0] });
      say(`asked for ${trouble.length} lines, ${pressed.length} are open`);
    },
    async press() {
      if (!pressed.length) return;
      const { entry, key, rev, was, mark } = pressed.splice(pick(pressed.length), 1)[0], now = b.values.get(key), before = marksIn();
      const isIt = now === was && (rev === undefined || entryOf(now).rev === rev);
      const went = await deletes(entry);
      say(`deleted for good: ${key}, ${mark}: ${went}`);
      if (isIt) assert.equal(went, true, 'it was as it was listed');
      if (now === undefined || !now.includes(mark)) assert.equal(went, false, 'it was another one by now');
      // (Only its number was another one: then it can stay, and it can be asked for again.)
      if (!went) { assert.deepEqual(marksIn(), before, 'then nothing went'); return; }
      for (const [one, file] of places) if (file.mark === mark) places.delete(one);
      for (const file of aside) if (file.mark === mark) aside.delete(file);
      taken.add(mark);
      assert.deepEqual(marksIn(), before.filter(one => one !== mark), 'that one, and nothing else');
    },
    async sleep() { const n = pick(tabs.length); say(`tab ${n} hears nothing`); tabs[n].sleep(); },
    async wake() { say('all hear again'); for (const tab of tabs) tab.wake(); await settled(2); },
    async reload() { const n = pick(tabs.length); say(`tab ${n} is loaded again`); tabs[n].close(); tabs[n] = open(); },
    async full() { if (!isTight) return; isFull = !isFull; say(isFull ? 'full' : 'there is room again'); if (isFull) b.fill(pick(3) * 40); else b.empty(); },
  };
  const LOT = Object.entries({ write: 5, save: 5, remove: 2, restore: 2, lines: 4, press: 6, sleep: 1, wake: 2, reload: 2, full: 2 }).flatMap(([what, times]) => Array(times).fill(what));
  try {
    for (let n = 0; n < STEPS; n++) {
      await DOES[of(LOT)]();
      look();
      if (pick(3) === 0) { const tab = open(); await finds(tab, 'a new page'); tab.close(); }
      if (pick(4) === 0) { const tab = of(tabs); tab.wake(); await finds(tab, 'a page that was open'); }
    }
    // At the end every line that is left can be deleted, and all that can be opened is still there.
    b.empty(); isFull = false;
    const tab = open();
    for (const { key } of await finds(tab, 'a new page')) {
      const { text } = entryOf(b.values.get(key)), mark = text.match(/Mark \d+-\d+\./)[0];
      let went = false;
      // (Another tab that remembers a higher number for this place can give it a new one right after it was listed. Then it's asked for once more.)
      for (let n = 0; n < 2 && !went; n++) {
        const line = (await troubleIn(tab.kept)).find(one => one.key === key), entry = line && entryFor(line);
        assert.ok(entry, `at the end: ${key} has a line and a Delete`);
        went = await deletes(entry);
        if (went) break;
        const now = entryOf(b.values.get(key));
        assert.equal(now.text, text, `at the end: ${key} is the same file`);
        assert.ok(line.rev !== undefined && now.rev !== line.rev, `at the end: ${key} stays, and nobody changed it`);
      }
      assert.equal(went, true, `at the end: ${key}, asked once more`);
      for (const [one, file] of places) if (file.mark === mark) places.delete(one);
      for (const file of aside) if (file.mark === mark) aside.delete(file);
    }
    const last = open();
    assert.deepEqual(await finds(last, 'a new page'), []);
    await finds(tab, 'a page that was open');
  } catch (error) {
    throw failedAt(`DELETE_SEED=${seed}, after ${steps.length} steps`, error, `\n${steps.map((step, n) => `  ${n + 1}. ${step}`).join('\n')}`);
  }
  return { taken: taken.size, steps: steps.length };
}

for (const [name, how] of Object.entries({
  'with numbers as they usually are': {}, 'with numbers near the highest': { near: true }, 'with a storage that is full at times': { isTight: true },
  'with a storage that is full at times, and numbers near the highest': { isTight: true, near: true }, 'where the browser has no locks': { unlocked: true, near: true },
})) test(`whatever is done in two tabs ${name}: only what somebody deleted goes, and the rest can be read by every page`, async t => {
  t.mock.method(console, 'error', () => {});                   // (what couldn't be written is said there)
  let taken = 0;
  for (const seed of SEEDS) taken += (await plays(seed, how)).taken;
  if (SEEDS.length > 100) assert.ok(taken > SEEDS.length, `some went for good: ${taken}`);
});
