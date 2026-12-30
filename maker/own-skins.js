// A person's own skins for a companion, for a menu: colored, kept, put on, renamed, deleted and brought back. No page in here.
// Everything that keeps and wears one is there already (below); this is where a menu asks for it.
//
//   const skins = createSkins({ runtime, made, drafts, host });      // made: createMade's, drafts: createDrafts's (or with more
//                                                                    // around them). For the same runtime it's the same one again
//   const { id, editor } = await skins.open('bit', { skin });        // createSkinEditor(root, { ...editor, … })
//   const answer = await skins.keep('bit', id, colored, name, why);  // after every step (onChange): the draft
//   const answer = await skins.use('bit', id, { skin: colored, name });      // "Use it" (onDone): it's kept, and put on
//
// A skin is named by its companion and its id, in every call. Nobody outside asks where the skins of a companion are; canHave(companion)
// says whether it can have any. What the answers say, and what holds whatever happens: kept-things.js, which does all of this for skins
// and animations alike. In here is what only a skin has: how it fits, what is worn, and the list.
//
// When there is no room to keep a deleted one, remove is refused with "no-undo", and nothing has changed. removeForGood(companion, skin, was)
// deletes it all the same, without a way back: a menu asks before (made.skin.forGood…  in ui/strings.js). was: what there was of it
// when it asked, as asItIs(companion, skin) gave it. When that has changed since, nothing is deleted, and the answer is "changed".
//
// use says worn, too: whether it's on now (not when the companion is another character by now: then it's kept and chosen). When it's
// kept but couldn't be put on, the answer has both, the id and refused.
//
// Where they are: one of ours has a file for each (ourPlace in kept-things.js; writeSkin in engine/own-file.js), and those of one that somebody
// drew are in its file, in the drawing (theirPlace in skins-in-drawing.js). The runtime gets them from there by itself (runtime/made.js). A chosen one that
// isn't here, or doesn't fit any more, stays chosen, and is worn as soon as it's there again. A choice that couldn't be saved is taken
// back, so what is seen is what is kept (choices.js, with what isn't solved there).
//
// What a skin says of something that isn't in the drawing now waits in it (source.js). So the place of those has one call more than others:
//   counts(companion, skin, source)   that skin as it counts on the companion now, or on one with this source. It's for looking at and for
//                             coloring: fitOf, the editor, and the pictures of the unfinished and the deleted ones. all, get, and everything
//                             that is written, compared or renamed go by the skin that is kept, and what comes back from the editor is that
//                             one again (given)
//
// As a file: canSave(companion, skin) and saveFile(companion, skin), which answers as made.saveFile does (maker/companions.js). Only one that is
// kept, and only of a companion of ours. One that comes in from somebody: takeIn there.
import { cleanName, isMadeId, skinWork } from '../engine/made-file.js';
import { writeSkin } from '../engine/own-file.js';
import { fitSkin } from '../engine/own-skin.js';
import { isOwnSkin } from '../engine/settings.js';
import { bindMade } from '../runtime/made.js';
import { t } from '../ui/strings.js';
import { keepThings, ourPlace, refuseWith, say } from './kept-things.js';
import { theirPlace } from './skins-in-drawing.js';
import { uncounted } from './source.js';

const ORIGINAL = 'original';
const isOfBody = key => /^(front|side|left)([.@]|$)/.test(key);

// What didn't work, in words for a skin.
const WORDS = { 'too-many': 'made.take.no.no-room', 'too-much': 'made.take.no.no-room', 'too-big': 'made.draft.no.too-big', 'not-worn': 'made.skin.no.not-worn' };
const refuse = refuseWith(WORDS);
const SKIN = {
  format: 'companion-skin', draft: 'skin', words: WORDS, texts: 'made.skin.', notChosen: 'not-worn', unnamed: 'made.mySkin', nothing: 'unchanged', hears: ['companion', 'own'],
  idOf: skin => skin.id,
  nameOf: skin => skin.name,
  called: (skin, its) => ({ ...skin, ...its }),
  work: (companion, skin) => skinWork({ for: companion, skin }),
  inWork: source => source.skin,
  // (As it was, when nothing was changed in what `editor` gave. A skin without a name can't be read again as it was: engine/own-file.js.)
  given: (skin, name) => ({ thing: { ...uncounted(skin), name: cleanName(skin.name) || t('made.mySkin') }, name: name ?? skin.name ?? null }),
  whenUsed: (companion, skin, id) => [['skin', id]],
};
const FILES = { format: SKIN.format, idOf: SKIN.idOf, thingIn: file => file.skin, write: (companion, skin) => writeSkin({ for: companion, skin }) };

const known = new WeakMap();                                   // runtime -> { host, skins }: asked again, the same one

export function createSkins({ runtime, made, drafts, host }) {
  const before = known.get(runtime);
  if (before?.host === host) return before.skins;
  const files = bindMade(runtime, host), { all } = runtime.inspect, places = [ourPlace(runtime, files, FILES), theirPlace({ drafts, files, host })];
  const canHave = id => !!places.find(place => place.isFor(id))?.canHave(id);
  const another = id => say('another', isMadeId(id) ? 'made.skin.no.anotherOfTheirs' : 'made.skin.no.another', { name: placeOf(id).nameOf(id) });
  const kept = keepThings({ runtime, made, drafts, host, places, kind: {
    ...SKIN, canHave,
    // (createSkinEditor. from: the key of the companion's own skin to start a new one from.)
    editor: (id, design, { id: its, thing, name }, { from } = {}) => ({ design, ...(thing ? { skin: countsIn(id, thing) } : from !== undefined && !isOwnSkin(from) && { from }), id: its, name }),
    refuses: (id, by) => (fitOf(id, by).skin ? null : another(id)),
    // (The color of its parachute can be a skin's, too.)
    inPlaceOf(id, old, by) { const { skin, parachute } = runtime.getCompanion(id); return [...(skin === old ? [['skin', by]] : []), ...(parachute.color === old ? [['chute', by]] : [])]; },
  } }), { ready, placeOf, get, answering, choices } = kept;

  // ---------- how a skin fits today ----------
  const countsIn = (id, skin, source) => placeOf(id).counts?.(id, skin, source) ?? skin;
  // What fitSkin says of it, kept as long as it's the same skin and the same drawing. (Skins that come and go don't change that one.)
  const fits = new WeakMap();                                  // a design's body -> a skin -> what fitSkin gave
  function fitOf(id, one) {
    const skin = countsIn(id, one), design = placeOf(id).bare(id), body = design?.body;
    if (!body) return { skin, again: [] };                     // (nobody can say yet)
    if (!fits.has(body)) fits.set(body, new WeakMap());
    const its = fits.get(body);
    if (!its.has(skin)) {
      let fit;
      try { fit = fitSkin(skin, design); } catch (error) { console.error(error); fit = { skin: null, again: [] }; }
      its.set(skin, fit);
    }
    return its.get(skin);
  }
  // What the person should look at, or null. "another": the companion has become another character and the skin can't be worn.
  // "again": it's worn, and we have changed or added these drawings since it was colored (keys as in a skin's file; "from": the
  // skin it was started from is gone). plain: those of them it has only its plain colors in, though it's painted.
  function lookOf(id, skin) {
    const { skin: fitted, again } = fitOf(id, skin);
    if (!fitted) return { what: 'another', keys: [], plain: [] };
    const isPainted = Object.values(skin.drawings).some(({ ink }) => ink?.some(row => /[^.]/.test(row)));
    return again.length ? { what: 'again', keys: again, plain: again.filter(key => isPainted && isOfBody(key) && !skin.drawings[key]?.plain && !fitted.ink?.drawings[key]) } : null;
  }

  // ---------- coloring and wearing one ----------
  // What an editor needs (createSkinEditor), { id, from, editor: { design, skin, from, id, name } }. skin: the one to go on with;
  // without it a new one begins. from: the key of the companion's own skin to start that one from.
  const open = (id, { skin = null, from } = {}) => kept.open(id, skin, { from });
  const use = answering(async (id, skin, { skin: colored, name } = {}) => {
    if (!canHave(id)) return refuse('gone');
    if (!colored) return say('unchanged', 'editor.skin.no.unchanged');
    const { answer, how } = await kept.use(id, skin, colored, name);
    if (answer.refused && !how) return answer;
    const is = get(id, answer.id);
    return { ...answer, worn: how?.skin === 'saved' && !!is && !!fitOf(id, is.thing).skin };
  });
  // skin: null takes off what somebody made: its own colors. Refused, nothing has changed. worn: false when something else was
  // chosen while this was being saved.
  const wear = answering(async (id, skin) => {
    if (!canHave(id)) return refuse('gone');
    const number = choices.press(id);
    await ready;
    const now = skin === null ? null : get(id, skin);
    if ((skin !== null && !now) || !all[id]) return refuse('gone');
    if (now && !fitOf(id, now.thing).skin) return another(id);
    const how = await choices.choose(id, number, [['skin', skin ?? ORIGINAL]]);
    return how?.skin === 'refused' ? refuse('not-saved') : { id: skin ?? ORIGINAL, worn: how?.skin === 'saved' };
  });

  // ---------- for the list ----------
  // The skins somebody made for this companion:
  //   skins     [{ id, name, worn, look, draft, locked }] in the order of their ids, or as they stand in its drawing. worn: it has it on. look: see lookOf. draft:
  //             there are unfinished changes. locked: a newer version wrote it or its draft, so it can't be opened here
  //   drafts    [{ id, name, locked, skin }], those that were never used. name null: none yet. skin: for a picture, null when a
  //             locked one can't be shown
  //   missing   { id, name, why }: the one that was chosen and can't be worn, or null. name null: not known. why: "gone" or
  //             "another" (it's in the list, and doesn't fit any more)
  function list(id) {
    if (!canHave(id)) return { skins: [], drafts: [], missing: null };
    const { skin: chosen } = all[id] ? runtime.getCompanion(id) : { skin: ORIGINAL }, its = kept.unfinishedOf(id);
    const skins = placeOf(id).all(id).map(({ thing: skin, locked }) => {
      const look = lookOf(id, skin), draft = its.get(skin.id);
      its.delete(skin.id);
      return { id: skin.id, name: skin.name, worn: chosen === skin.id && look?.what !== 'another', look, draft: !!draft, locked: locked || !!draft?.locked };
    });
    const isThere = skins.find(one => one.id === chosen), unused = [...its].map(([skin, { name, locked, source }]) => ({ id: skin, name, locked, skin: source ? countsIn(id, source.skin) : null }));
    return { skins, drafts: unused.sort((a, b) => (a.id < b.id ? -1 : 1)),
      missing: !isOwnSkin(chosen) || isThere?.worn || (!isThere && all[id].design.skins?.[chosen]) ? null : { id: chosen, name: isThere?.name ?? its.get(chosen)?.name ?? kept.nameOf(id, chosen), why: isThere ? 'another' : 'gone' } };
  }

  const { keep, rename, remove, removeForGood, restore, replace, discard, undoDiscard, unfinished, unsent, flush, on, canSave, saveFile, asItIs } = kept;
  const skins = {
    ready, canHave,
    // A companion can be gone while its unfinished skins are still here.
    draftsOf: id => [...kept.unfinishedOf(id)].map(([one, { name, locked, source }]) => ({ id: one, name: name ?? source?.skin.name, locked })),
    // The companions for which `list` has something: for a menu that shows all of them.
    whose: () => kept.whose(list, id => isOwnSkin(runtime.getCompanion(id).skin)),
    // Why "Use it" would have no room for one more skin of this companion, { code, text }, or null: for a menu, before somebody colors one.
    // (Another window can take the last place meanwhile. Then that is what `use` answers.)
    noMore: id => (canHave(id) ? placeOf(id).noMore(id) : null),
    // (skin as it counts on that companion's drawing of today, to be looked at: maker/source.js, counted. Never to be kept.)
    counts: countsIn,
    list, open, keep, use, wear, rename, remove, removeForGood, restore, replace, discard, undoDiscard, unfinished, unsent, flush, on, canSave, saveFile, asItIs,
  };
  known.set(runtime, { host, skins });
  return skins;
}
