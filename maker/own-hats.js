// The hats a person made, for a menu: drawn, kept, put on, copied, renamed, deleted and brought back. No page in here.
// Everything that keeps and wears one is there already; this is where a menu asks for it.
//
//   const hats = createHats({ runtime, made, drafts, host });        // as createSkins (own-skins.js). For the same runtime it's the same one again
//   const { id, editor } = await hats.open('bit', { hat });          // createHatEditor(root, { ...editor, … })
//   const answer = await hats.keep(EVERYONE, id, hat, name, why);    // after every step (onChange): the draft
//   const answer = await hats.use(EVERYONE, id, { hat, name }, 'bit');       // the button at the end (onDone): it's kept, and a new one is put on Bit
//
// There is one list of them, for everybody. So a hat is named by EVERYONE and its id wherever a skin is named by its companion and its id,
// and what the answers say, and what holds whatever happens, is as in kept-things.js. Who can wear it is something of the hat itself: `for`,
// EVERYONE or the id of the one companion that it's for, whether that one is here or not.
//
// A hat, here and in the editor: { id, name, for, colors: { a: '#…' }, rows }, rows as in its file (engine/own-file.js), and in a draft these besides, which
// its file never has (made-file.js): over, the companion over whose head it's drawn, start, and mirror.
//
// What is chosen is only changed by `use` of a hat that is new, for the one companion it was made on. (When it's kept and only that couldn't be saved, the
// next `use` tries that again, until the hat is opened anew.) A change, another `for`, Delete and a copy leave it alone: a hat that is gone is off all
// heads and stays chosen, so it's on them again once it's back (engine/outfits.js).
import { EVERYONE, hatWork, newMadeId, numbered } from '../engine/made-file.js';
import { writeHat } from '../engine/own-file.js';
import { isOwnSkin as isOwn } from '../engine/settings.js';
import { bindMade } from '../runtime/made.js';
import { loadSettings } from '../runtime/storage.js';
import { t } from '../ui/strings.js';
import { rowsOfHat } from './hat-rows.js';
import { keepThings, ourPlace, refuseWith } from './kept-things.js';

const FIRST = 'clawd';                                         // over whose head one is drawn when nobody says so, or that one is gone
const WORDS = { 'too-many': 'made.take.no.no-room', 'too-much': 'made.take.no.no-room', 'too-big': 'made.draft.no.too-big', 'not-worn': 'made.hat.no.not-worn' }, refuse = refuseWith(WORDS);
const HAT = {
  format: 'companion-hat', draft: 'hat', words: WORDS, texts: 'made.hat.', notChosen: 'not-worn', unnamed: 'made.myHat', nothing: 'unchanged', hears: [],
  idOf: hat => hat.id,
  nameOf: hat => hat.name,
  nameOfNew: hat => hat.name,                                  // (what it was begun with, from the editor)
  called: (hat, its) => ({ ...hat, ...its }),
  work: (_, { for: whose, over, start, mirror, ...hat }) => hatWork({ for: whose, hat, over, start, mirror }),
  inWork: ({ hat, for: whose, over, start, mirror }) => ({ ...hat, for: whose, ...(over && { over }), ...(start && { start }), ...(mirror !== undefined && { mirror }) }),
  given: (hat, name) => ({ thing: { ...hat, name: hat.name || t('made.myHat') }, name: name ?? null }),
};
// (What only a draft says of it isn't kept.)
const bare = ({ over, start, mirror, ...hat }) => hat;

const known = new WeakMap();                                   // runtime -> { host, hats }: asked again, the same one

export function createHats({ runtime, made, drafts, host }) {
  const before = known.get(runtime);
  if (before?.host === host) return before.hats;
  const files = bindMade(runtime, host), { all } = runtime.inspect, things = new WeakMap();                  // things: a file, or a draft's source -> the hat in it, always the same object
  const once = (from, make) => { if (!things.has(from)) things.set(from, make(from)); return things.get(from); };
  const thingIn = file => once(file, () => ({ ...file.hat, for: file.for })), begunIn = source => once(source, HAT.inWork);   // (a menu keeps a picture for as long as the hat is the same)
  const place = ourPlace(runtime, files, { format: HAT.format, idOf: HAT.idOf, thingIn, write(_, given) { const { for: whose, ...hat } = bare(given); return writeHat({ for: whose, hat }); },
    others: { isFor: id => id === EVERYONE, canHave: () => true, nameOf: () => t('hat'), async prepare() {}, bare: () => all, noWayBack: () => place.noMore(), restore: (id, one, rev, which) => bringBack(one, rev, which) } });   // (it's drawn on nobody's design: `open` says over whose head)
  // (One that comes back needs room among them, like a new one. noWayBack is asked before what is unfinished of it is brought back, and this right before
  // the hat itself.)
  async function bringBack(one, ...how) {
    const refused = place.noMore();
    if (refused) throw Object.assign(new Error('There are as many of them as there may be.'), { code: refused.code, refused });
    return files.restore(one, ...how);
  }
  const wears = id => !!all[id]?.design.outfits?.includes('head');
  const mayWear = (id, { for: whose }) => wears(id) && [EVERYONE, id].includes(whose);
  const notOn = new Set();                                     // the ids of new ones that are kept and couldn't be put on yet
  const kept = keepThings({ runtime, made, drafts, host, places: [place], kind: {
    ...HAT, canHave: place.canHave,
    editor: (_, __, { id, thing, name }, { on }) => ({ id, name, hat: thing ?? null, for: thing?.for ?? EVERYONE, keptFor: get(EVERYONE, id)?.thing.for ?? null, on, isKept: !!get(EVERYONE, id) }),
    whenUsed: (companion, hat, id, isNew) => ((isNew || notOn.has(id)) && mayWear(companion, hat) ? [['hat', id]] : []),
    refuses: () => null, inPlaceOf: () => [],
  } }), { get, answering, ready } = kept;

  // ---------- over whose head ----------
  // The first of these that is here and can wear one. (Not every page has all designs from the start.)
  async function headOf(...ids) {
    for (const id of [...ids, FIRST, ...runtime.getCompanions()]) {
      if (!id || id === EVERYONE) continue;
      if (!all[id] && runtime.getCompanions().includes(id)) await runtime.ready([id], { moves: false });
      if (wears(id)) return id;
    }
    return null;
  }

  // ---------- making one ----------
  // What an editor needs (createHatEditor), { id, from, editor: { id, name, hat, for, keptFor, on, isKept } }. hat: the one to go on with; without it a new one
  // begins. keptFor: whom the kept one is for, whatever its draft says; null: none is kept.
  // on: the companion over whose head it's drawn: the one whose page it is, else where it was left, else the one it's for.
  const open = answering(async (companion, { hat = null } = {}) => {
    await ready;
    notOn.delete(hat);
    const its = hat && (kept.unfinishedOf(EVERYONE).get(hat)?.source ?? null), whose = its?.for ?? get(EVERYONE, hat)?.thing.for;
    const on = await headOf(companion, its?.over, whose);
    return on ? kept.open(EVERYONE, hat, { on }) : refuse('gone');
  });
  // companion: the one a new hat is put on. worn: whether it has it on now.
  const use = answering(async (whose, id, { hat, name, draft } = {}, companion = null) => {
    if (!hat) return refuse('failed');
    const { answer, how } = await kept.use(whose, id, hat, name, companion ?? EVERYONE, draft);
    if (answer.refused && !how) return answer;
    if (how?.hat === 'refused') notOn.add(answer.id); else notOn.delete(answer.id);
    return { ...answer, worn: how?.hat === 'saved' && !!get(whose, answer.id) };
  });
  // Beside it, under an id of its own, and nobody wears it yet. key: of one of ours, which is drawn as it's worn then and is for everybody, or the id of
  // one of theirs. name: what ours is called.
  const copy = answering(async (_, key, name = null) => {
    await ready;
    const was = isOwn(key) ? get(EVERYONE, key) : null, full = place.noMore();
    if (full) return { refused: full };
    if (isOwn(key) && !was) return refuse('gone');
    if (was?.locked) return refuse('newer');
    const drawn = was ? bare(was.thing) : { name, for: EVERYONE, ...rowsOfHat(key) }, base = drawn.name.replace(/ \d+$/, ''), taken = new Set(place.all(EVERYONE).map(({ thing }) => thing.name)), id = newMadeId();
    let called = drawn.name;
    for (let n = 2; taken.has(called); n++) called = numbered(base, n) || numbered(t('made.myHat'), n);   // (one character can take all the room a name has)
    try { await place.add(EVERYONE, { ...drawn, id, name: called }); } catch (error) {
      if (!error.refused) console.error(error);
      return error.refused ? { refused: error.refused } : refuse(error?.code, 'not-saved');
    }
    return { id, name: called };
  });

  // ---------- for the list ----------
  // The hats somebody made that this companion can wear, or all of them (EVERYONE):
  //   hats     [{ id, name, for, draft, locked }] in the order of their ids. draft: there are unfinished changes. locked: a newer version wrote it
  //            or its draft, so it can't be opened here
  //   drafts   [{ id, name, for, locked, hat }], those that were never used. name null: not known. hat: for a picture, null when a locked one can't be shown
  //   missing  { id, name }: the one that was chosen and isn't here, or isn't for it any more, or null. name null: not known
  function list(whose = EVERYONE) {
    const companion = whose === EVERYONE ? null : whose;
    const its = kept.unfinishedOf(EVERYONE), isSeen = hat => companion === null || mayWear(companion, hat), chosen = companion && all[companion] ? runtime.getCompanion(companion).outfit.head : 'none';
    const hats = place.all(EVERYONE).flatMap(({ thing, locked }) => {
      const draft = its.get(thing.id);
      its.delete(thing.id);
      return isSeen(thing) ? [{ id: thing.id, name: thing.name, for: thing.for, draft: !!draft, locked: locked || !!draft?.locked }] : [];
    });
    const unused = [...its].map(([id, { name, locked, source }]) => ({ id, name: name ?? source?.hat?.name ?? null, for: source?.for ?? null, locked, hat: source ? begunIn(source) : null }));
    return { hats, drafts: unused.filter(one => one.for === null ? companion === null : isSeen(one)).sort((a, b) => (a.id < b.id ? -1 : 1)),
      missing: !isOwn(chosen) || hats.some(({ id }) => id === chosen) ? null : { id: chosen, name: kept.nameOf(EVERYONE, chosen) } };
  }
  // Who has chosen which of them, a Map id -> companions: whoever is here, and whoever isn't loaded or not on the screen, by what is saved for them.
  // (It asks for everybody's settings: once for a whole list.)
  function wearers() {
    const saved = { get: runtime.getPreference }, worn = new Map();
    for (const one of new Set([...runtime.getCompanions(), ...Object.keys(all)])) {
      const its = (all[one] ? runtime.getCompanion(one) : loadSettings(saved, one)).outfit?.head;
      if (isOwn(its)) worn.set(its, [...worn.get(its) ?? [], one]);
    }
    return worn;
  }

  const { keep, rename, remove, removeForGood, restore, discard, undoDiscard, unfinished, unsent, flush, on, canSave, saveFile, asItIs } = kept;
  const hats = {
    ready, wears, open, keep, use, copy, list, wearers,
    get: id => get(EVERYONE, id)?.thing ?? null,
    // Why there can't be one more, { code, text }, or null.
    noMore: place.noMore,
    rename, remove, removeForGood, restore, discard, undoDiscard, unfinished, unsent, flush, on, canSave, saveFile, asItIs,
  };
  known.set(runtime, { host, hats });
  return hats;
}
