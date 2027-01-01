// The objects a person made for their animations to use, a bench or a candle: kept, unfinished, renamed, deleted and brought back. No page in
// here. There is one list of them, for everybody, as of the hats (own-hats.js): so one is named by EVERYONE and its id. Nobody wears one, and none is
// switched on or off. What the answers say, and what holds whatever happens: kept-things.js.
//
//   const objects = createObjects({ runtime, made, drafts, host });      // as createSkins (own-skins.js). For the same runtime it's the same one again
//   const { id, visit, editor } = await objects.open({ object });        // the one to go on with; without it a new one begins
//   const answer = await objects.keep(EVERYONE, visit, object, name, why);    // after every step: the draft
//   const answer = await objects.use(EVERYONE, visit, { object, name });
//
// An object is as in its file (engine/scene-file.js): { id, name, colors, pictures, places }. An animation has a copy of it: nothing that becomes of one here
// changes an animation. While somebody works on one, it needn't have a name, and there can be pictures with nothing on them. "Use it" keeps no such one.
// One without a name gets one then ("My object 2"), and a name that was given is kept as it was given.
// As long as they are shut (engine/scene-gate.js) none can be saved as a file.
import { EVERYONE, KINDS, objectWork } from '../engine/made-file.js';
import { hasEmpty, writeObject } from '../engine/scene-file.js';
import { bindMade } from '../runtime/made.js';
import { t } from '../ui/strings.js';
import { keepThings, ourPlace, refuseWith, say } from './kept-things.js';

const WORDS = { 'too-many': 'made.take.no.no-room', 'too-much': 'made.take.no.no-room', 'too-big': 'made.draft.no.too-big' }, refuse = refuseWith(WORDS);
const OBJECT = {
  format: 'companion-object', draft: 'object', words: WORDS, texts: 'made.object.', unnamed: 'made.myObject', nothing: 'none', onlyBegun: true, hears: [],
  idOf: object => object.id,
  nameOf: object => object.name,
  called: (object, its) => ({ ...object, ...its }),
  work: (_, object) => objectWork({ object }),
  inWork: source => source.object,
  // (What it's called is what is beside it, and only that: see made-file.js.)
  given: ({ name: inside, ...object }, name) => ({ thing: object, name: name ?? null }),
  whenUsed: () => [], refuses: () => null, inPlaceOf: () => [],
};
const isReadable = object => !!object && !!KINDS[OBJECT.format].workIn(objectWork({ object }));

const known = new WeakMap();                                   // runtime -> { host, objects }: asked again, the same one

export function createObjects({ runtime, made, drafts, host }) {
  const before = known.get(runtime);
  if (before?.host === host) return before.objects;
  const files = bindMade(runtime, host), canHave = whose => whose === EVERYONE;
  const place = ourPlace(runtime, files, { format: OBJECT.format, idOf: OBJECT.idOf, thingIn: file => file.object, write: (_, object) => writeObject({ object }), needsRoom: true,
    others: { isFor: canHave, canHave, nameOf: () => t('made.object'), async prepare() {}, bare: () => runtime.inspect.all } });   // (it's drawn on nobody's design)
  const kept = keepThings({ runtime, made, drafts, host, places: [place], kind: { ...OBJECT, canHave,
    editor: (_, __, { id, thing, name }) => ({ id, name, object: thing ?? null }),
  } }), { ready, get, answering } = kept;

  const open = answering(({ object = null } = {}) => kept.open(EVERYONE, object));
  // Nothing takes the place of the last good state that couldn't be opened again. (name, why: as in own-scenes.js.)
  const keep = answering((whose, one, object, name, why) => (object && !isReadable(object) ? refuse('failed') : kept.keep(whose, one, object, name, why)));
  const use = answering(async (whose, one, { object, name, draft } = {}) => {
    if (!isReadable(object)) return refuse('failed');
    if (!hasEmpty(object)) return (await kept.use(whose, one, object, name, whose, draft)).answer;
    const saved = await kept.keep(whose, one, object, name);
    return saved.refused ? saved : say('empty', 'editor.own.no.empty');
  });
  // ---------- for the list ----------
  //   objects  [{ id, name, draft, locked, object }] in the order of their ids. draft: there are unfinished changes. locked: its draft can't be opened here. object: the
  //            kept one, for a picture, the same object for as long as the file is the same
  //   drafts   [{ id, name, locked, object }], those that were never used, or whose file is gone. name null: none yet. object null: a locked one that can't be shown
  function list() {
    const its = kept.unfinishedOf(EVERYONE);
    const objects = place.all(EVERYONE).map(({ thing, locked }) => {
      const { id, name } = thing, draft = its.get(id);
      its.delete(id);
      return { id, name, draft: !!draft, locked: locked || !!draft?.locked, object: thing };
    });
    return { objects: objects.sort(byId), drafts: [...its].map(([id, { name, locked, source }]) => ({ id, name: name ?? kept.nameOf(EVERYONE, id), locked, object: source?.object ?? null })).sort(byId) };
  }

  const { rename, remove, removeForGood, restore, discard, undoDiscard, unfinished, unsent, flush, on, canSave, saveFile, asItIs } = kept;
  const objects = {
    ready, open, keep, use, list,
    get: id => get(EVERYONE, id)?.thing ?? null,
    // Why there can't be one more, { code, text }, or null.
    noMore: place.noMore,
    rename, remove, removeForGood, restore, discard, undoDiscard, unfinished, unsent, flush, on, canSave, saveFile, asItIs,
  };
  known.set(runtime, { host, objects });
  return objects;
}
const byId = (a, b) => (a.id < b.id ? -1 : 1);
