// Files of every kind a person can have, whole and in every way one can be that can't be opened, and a browser's storage
// with several tabs that keep them: for tests that know only what is promised.
//
//   const b = browser();                       // b.values: what is in the storage. b.fill(): nothing more fits. b.empty(): there is room again
//   const tab = b.tab();                       // { kept, wake() }. tab({ asleep: true }): hears of other tabs only after wake()
//   const window = await windowOf(t, tab);     // a page on it: { kept, made, drafts, runtime, menu, lines(), press(line, words) }
//   good('hat', id, 'Mark 7')                  // the text of a whole file with that id and name
//   broken('newer', 'hat', id, 'Mark 7')       // the same as a newer version made it, … ('Mark 7' stands in it all the same)
//   await everything(b)                        // what a page that opens now finds: { made, drafts, lines, bin }
import { pretendRuntime } from './pretend-runtime.mjs';       // (first: it brings what the engine needs of a page while it loads)
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { answersOn, menuOn } from './menu-on.mjs';
import { nodesIn } from './remembered-page.mjs';
import { hatWork, readDraft, readKept, writeDraft } from '../../engine/made-file.js';
import { createMade } from '../../maker/companions.js';
import { createDrafts } from '../../maker/drafts.js';
import { createKept } from '../../preview/kept.js';

export const idOf = n => `my-${String(n).padStart(12, '0')}`;
export const LONGEST = 256 * 1024;                            // bytes in a file
export const HIGHEST = Number.MAX_SAFE_INTEGER;
const fixture = path => JSON.parse(readFileSync(new URL(`../${path}`, import.meta.url), 'utf8'));

// ---------- whole files ----------
const HAT = { id: idOf(1), name: 'Hat', colors: { a: '#E9C46A' }, rows: ['aaaa', '.aa.'] };
const MADE = {
  companion: [fixture('maker/saved-free-1.json'), 'design'],
  skin: [fixture('fixtures/made/builtin-skin.json'), 'skin'],
  animation: [fixture('fixtures/made/animation-hop.json'), 'play'],
  dance: [fixture('fixtures/made/animation-dance.json'), 'play'],
  hat: [{ format: 'companion-hat', version: 1, for: 'everyone', hat: HAT }, 'hat'],
  color: [{ format: 'companion-color', version: 1, for: 'everyone', color: { id: idOf(1), colors: ['#ABC001'] } }, 'color'],
  block: [fixture('blocks/stripe.json'), 'block'],
};
const DRAFTS = {
  'drawing draft': [fixture('fixtures/made/grid-own-side-draft.json')],
  'skin draft': [fixture('fixtures/made/builtin-skin-draft.json'), 'skin'],
  'dance draft': [fixture('fixtures/made/animation-dance-draft.json'), 'play'],
  'hat draft': [JSON.parse(writeDraft({ name: 'Hat', source: hatWork({ for: 'everyone', hat: HAT }) })), 'hat'],
};
export const KINDS = Object.keys(MADE), DRAFT_KINDS = Object.keys(DRAFTS);
export const isDraft = kind => kind in DRAFTS;
export const keyOf = (kind, id) => `${isDraft(kind) ? 'draft' : 'made'}.${id}`;

export function goodObject(kind, id, name) {
  const [file, thing] = structuredClone((MADE[kind] ?? DRAFTS[kind]));
  if (!isDraft(kind)) Object.assign(file[thing], { id, name });
  else Object.assign(file, { name });
  return file;
}
export const good = (kind, id, name) => JSON.stringify(goodObject(kind, id, name));
export const deep = (levels, inside = '0') => '['.repeat(levels) + inside + ']'.repeat(levels);
// The text with one more field at the front of the file.
export const withField = (text, name, value) => `{${JSON.stringify(name)}:${value},${text.slice(1)}`;

// ---------- files that can't be opened ----------
const BREAKS = {
  damaged: (kind, text, name) => withField(text, 'note', JSON.stringify(name)).slice(0, 70 + name.length),
  nested: (kind, text) => withField(text, 'later', deep(5000)),
  newer: (kind, text) => text.replace('"version":1', '"version":99'),
  long: (kind, text) => text + ' '.repeat(LONGEST + 1 - Buffer.byteLength(text)),
  'other kind': (kind, text) => text.replace(/"format":"[^"]*"/, '"format":"companion-song"'),
  refused: (kind, text, name) => JSON.stringify({ format: JSON.parse(text).format, version: 1, note: name }),
};
export const STATES = Object.keys(BREAKS), DRAFT_STATES = ['damaged', 'nested', 'newer', 'long'];
export const statesOf = kind => (isDraft(kind) ? DRAFT_STATES : STATES);
export function broken(state, kind, id, name) {
  const text = BREAKS[state](kind, good(kind, id, name), name);
  assert.ok(text.includes(name), `${state} ${kind}: it says ${name}`);
  return text;
}
export const EVERY = [...KINDS, ...DRAFT_KINDS].flatMap(kind => statesOf(kind).map(state => [state, kind]));
// (If one of these can be opened, the tests below ask nothing.)
for (const kind of KINDS) {
  assert.equal(readKept(good(kind, idOf(7), 'Mark 7'), { id: idOf(7), source: true }).problem, undefined, kind);
  for (const state of statesOf(kind)) assert.ok(readKept(broken(state, kind, idOf(7), 'Mark 7'), { id: idOf(7) }).problem, `${state} ${kind}`);
}
for (const kind of DRAFT_KINDS) {
  const whole = readDraft(good(kind, idOf(7), 'Mark 7'));
  assert.deepEqual([whole.problem, !!whole.locked], [undefined, false], kind);
}

// ---------- the storage of a browser ----------
// What an entry says without its number. (`-number time text`: deleted; a number alone: deleted, and nothing is left of it.)
export function entryOf(entry) {
  const gone = /^-(\d+) (\d+) ([\s\S]*)$/.exec(entry);
  if (gone) return { rev: Number(gone[1]), text: gone[3], isDeleted: true };
  const there = /^(\d+)(?: ([\s\S]*))?$/.exec(entry);
  return there ? { rev: Number(there[1]), text: there[2] ?? null, isDeleted: there[2] === undefined } : { rev: null, text: entry, isDeleted: false };
}
export function browser() {
  const values = new Map([['onScreen', '["bit"]'], ['companion.bit', '{"skin":"original"}'], ['theme', 'dark']]), pages = [], lines = new Map();
  const sizeOf = () => [...values].reduce((sum, [key, value]) => sum + key.length + value.length, 0);
  let room = Infinity;
  const its = { values, isBlocked: false, sizeOf, tab,
    fill(left = 0) { room = sizeOf() + left; }, empty() { room = Infinity; },
    // Written by nobody of ours: no tab hears of it. (Whoever loads it from a file, or another version of the page.)
    write(key, entry) { if (entry === null) values.delete(key); else values.set(key, entry); },
    texts: () => new Map([...values].map(([key, entry]) => [key, /^(made|draft)\./.test(key) ? entryOf(entry).text : entry]).filter(([, text]) => text !== null)) };
  const locks = { request(name, job) { const answer = (lines.get(name) ?? Promise.resolve()).then(job); lines.set(name, answer.catch(() => {})); return answer; } };
  function tab({ asleep = false, unlocked = false } = {}) {
    const page = new EventTarget(), waiting = [], me = { page, isAsleep: asleep, isClosed: false };
    const tell = event => { if (me.isClosed) return; if (me.isAsleep) waiting.push(event); else page.dispatchEvent(event()); };
    const others = (key, newValue) => { for (const one of pages) if (one !== me) one.tell(() => Object.assign(new Event('storage'), { key, newValue, storageArea: one.storage })); };
    const storage = {
      get length() { return values.size; },
      key: i => [...values.keys()][i] ?? null,
      getItem: key => values.get(key) ?? null,
      setItem(key, value) {
        value = String(value);
        if (its.isBlocked || sizeOf() + value.length - (values.has(key) ? values.get(key).length : -key.length) > room) throw new DOMException('The quota has been exceeded.', 'QuotaExceededError');
        values.set(key, value);
        others(key, value);
      },
      removeItem(key) { if (values.delete(key)) others(key, null); },
      clear() { values.clear(); others(null, null); },
    };
    Object.assign(me, { tell, storage });
    pages.push(me);
    const kept = createKept({ storage, page, locks: unlocked ? null : locks, setOnScreen() {} });
    return { kept, storage, close() { me.isClosed = true; }, sleep() { me.isAsleep = true; }, wake() { me.isAsleep = false; for (const event of waiting.splice(0)) page.dispatchEvent(event()); } };
  }
  return its;
}

// ---------- a page ----------
export async function windowOf(t, tab, host = tab.kept) {
  const runtime = pretendRuntime(), making = createMade({ runtime, host }), drafts = createDrafts({ host, made: making });
  await making.ready;
  await drafts.ready;
  t?.after(drafts.stop);
  const { remove, restore, deleted, restoreDeleted } = drafts, made = { ...making, remove, restore, deleted, restoreDeleted };
  const its = { tab, kept: host, runtime, made, drafts, stop: drafts.stop };
  if (!t) return its;
  const coloring = { problems: () => drafts.problems().map(one => ({ ...one, isDraft: true })), problemEntry: drafts.problemEntry };
  const menu = menuOn(t, { made, runtime }, coloring);
  // The lines under "Couldn't be opened": what each says, which file it is about, and its buttons.
  const lines = () => {
    const section = [...nodesIn(answersOn(menu.menu.files(coloring)))].find(node => node.attributes?.['data-section'] === 'problems');
    return (section?.children ?? []).filter(node => (node.className ?? '').split(' ').includes('answer')).map(node => {
      const all = [...nodesIn(node)], buttons = all.filter(({ tag }) => tag === 'button');
      return { node, key: node.attributes['data-focus'], text: node.textContent, buttons: buttons.map(one => one.textContent) };
    });
  };
  return Object.assign(its, { menu, lines, press: (line, words) => menu.press(line, words) });
}
export const settled = async (turns = 8) => { while (turns--) await new Promise(done => setImmediate(done)); };

// A file of ours of any kind on such a page: the row that stands for one that isn't a companion, its name, and somebody who deletes it as usual
// or brings it back from the list of the deleted ones.
export const rowOf = ({ made }, id) => made.otherFiles().find(one => one.id === id);
export const nameOn = (window, id) => window.made.nameOf(id) ?? rowOf(window, id)?.name;
export const throwAway = (window, id) => { const row = rowOf(window, id); return row ? window.made.removeFile(row) : window.made.remove(id); };
export async function bringBack(window, id) {
  const row = (await window.made.deleted()).rows.find(one => one.id === id);
  return row ? window.made.restoreDeleted(row) : { refused: { code: 'not in the list' } };
}

// An error that says which of many tries it was, and what was done until then.
export const failedAt = (what, error, done = '') => new Error(`${what}: ${String(error?.message ?? error).slice(0, 2500)}${done}`, { cause: error?.stack?.split('\n').filter(line => /^ +at /.test(line)).slice(0, 4).join('\n') });

// The lines about files that a host has: those left out of its list, and those in it that can't be opened. As a page puts them together.
export async function troubleIn(kept) {
  const { files } = await kept.list(), drafts = await kept.drafts.list();
  const found = [];
  for (const { id, rev, text } of files) { const { problem } = readKept(text, { id, source: true }); if (problem) found.push({ store: kept, key: `made.${id}`, id, rev, problem, text }); }
  for (const one of kept.problems()) found.push({ ...one, store: kept, key: one.file });
  for (const { id, rev, text } of drafts.files) { const { problem, locked } = readDraft(text); if (problem || locked) found.push({ store: kept.drafts, key: `draft.${id}`, id, rev, problem: problem ?? 'newer', text }); }
  for (const one of kept.drafts.problems()) found.push({ ...one, store: kept.drafts, key: one.file });
  return found;
}
// Presses "Delete" the second time for such a line: true only when the host says that this entry went.
export const deletes = async ({ remove }) => { try { return (await remove()) === true; } catch (error) { assert.equal(typeof error?.code, 'string', `an answer with a code, not ${error?.stack ?? error}`); return false; } };
export const entryFor = ({ store, id, rev, problem, file }) => store.problemEntry({ id, problem, ...(rev !== undefined && { rev }), ...(file !== undefined && { file }) });

export async function everything(b) {
  const tab = b.tab(), window = await windowOf(null, tab);
  try {
    const { files } = await tab.kept.list(), drafts = (await tab.kept.drafts.list()).files, trouble = await troubleIn(tab.kept);
    const bad = new Set(trouble.map(({ key }) => key));
    const bin = async store => (await store.deleted()).all.map(({ id, text }) => [id, text]).sort();
    return { made: files.filter(({ id }) => !bad.has(`made.${id}`)).map(({ id, text }) => [id, text]).sort(), drafts: drafts.filter(({ id }) => !bad.has(`draft.${id}`)).map(({ id, text }) => [id, text]).sort(),
      lines: trouble.map(({ key }) => key).sort(), bin: { made: await bin(tab.kept), drafts: await bin(tab.kept.drafts) },
      onPage: [...window.made.problems(), ...window.drafts.problems().map(one => ({ ...one, isDraft: true }))] };
  } finally { window.stop(); tab.close(); }
}
