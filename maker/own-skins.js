// A person's own skins for a companion, for a menu: colored, kept, put on, renamed, deleted and brought back. No page in here.
// Everything that keeps and wears one is there already (below); this is where a menu asks for it.
//
//   const skins = createSkins({ runtime, made, drafts, host });      // made: createMade's, drafts: createDrafts's (or with more
//                                                                    // around them). For the same runtime it's the same one again
//   const { id, editor } = await skins.open('bit', { skin });        // createSkinEditor(root, { ...editor, … })
//   const answer = await skins.keep('bit', id, colored, name, why);  // after every step (onChange): the draft
//   const answer = await skins.use('bit', id, { skin: colored, name });      // "Use it" (onDone): it's kept, and put on
//
// A skin is named by its companion and its id, in every call. The id alone isn't enough: a copied companion can have the same.
// Nobody outside asks where the skins of a companion are; canHave(companion) says whether it can have any.
//
// When there is no room to keep a deleted one, remove is refused with "no-undo", and nothing has changed. removeForGood(companion, skin)
// deletes it all the same, without a way back: a menu asks before (made.skin.forGood…  in ui/strings.js).
//
// Every call answers { id, … } or { refused: { code, text } }, with what is wrong and what to do now in words, and never throws.
// keep and use answer as maker/drafts.js does, with the skin's id: { id, became }, and with "as-new" it goes on as a skin of its
// own, under that id, with from (the one it had) and text (why). use says worn, too: whether it's on now (not when the companion
// is another character by now: then it's kept and chosen). When it's kept but couldn't be put on, the answer has both, the id and
// refused. remove and restore answer as there, too: draft { code, text } says why unfinished changes couldn't come back, and
// beside { id, from, text } that they are a skin of their own now, under that id (several of them: others [{ id, from }] has the
// rest, and the text names them all).
//
// Where everything is:
//   a skin             in its place: for one of ours a file of its own (ourPlace below; writeSkin in engine/own-file.js), for one
//                      that somebody made its drawing (theirPlace in skins-in-drawing.js). The runtime gets it from there by
//                      itself (runtime/made.js)
//   what is unfinished in a draft (engine/made-file.js) with an id of its own, by the rules of maker/drafts.js: `side` below is
//                      what stands there in the place of the companions. targets says which skin each draft is about
//   which one is worn  among the companion's settings (engine/settings.js). A chosen one that isn't here, or doesn't fit any
//                      more, stays chosen, and is worn as soon as it's there again
//
// What holds whatever happens:
//   - Nothing is written over that somebody else has made of the same skin meanwhile: the work goes on as a skin of its own.
//   - What is worn is what a person chose last. "Use it" is such a choice, and counts from the moment it was pressed: whatever is
//     chosen while it's still being saved stays. A choice that couldn't be saved is taken back, so what is seen is what is kept.
//   - "Use it" takes a draft away only when its skin is kept and the choice is saved, and only the very state that was used. One
//     that says nothing its skin doesn't say goes at the next start, or when it's opened, whatever is worn.
// Known limits:
//   - Of two windows that choose at the same moment, the one whose request arrives last wins. That window hears of the other choice
//     after its own, and can show it until something is chosen again.
//   - An app that never answers holds up every later choice of that companion.
//   - A skin that is brought back from the list of the deleted ones isn't put on by itself. It's worn again only if it's still
//     the chosen one, or with the Undo of what took its place.
//   - Of two windows that color the same skin, with a save refused in one of them, the list can say that there are unfinished
//     changes while the first `open` after that still gives the skin as it is kept.
//   - While its companion is away, deleted in another window, or a drawing that was never used and is too small to be built, nothing is
//     kept of what somebody does to an open skin: `keep` answers "gone". The next step after it's back is kept, with all of it.
//   - A deleted skin's row in the list can answer with unfinished changes (beside) that another window has discarded again
//     meanwhile. Those can still be brought back there, or by their own row.
import { cleanName, isMadeId, newMadeId, readKept, skinWork } from '../engine/made-file.js';
import { same } from '../engine/made-source.js';
import { writeSkin } from '../engine/own-file.js';
import { fitSkin } from '../engine/own-skin.js';
import { isOwnSkin } from '../engine/settings.js';
import { bindMade, MOST_OF } from '../runtime/made.js';
import { t } from '../ui/strings.js';
import { refuse as refuseIn } from './companions.js';
import { theirPlace } from './skins-in-drawing.js';

const SKIN = 'companion-skin', ORIGINAL = 'original';
const codeOf = error => error?.code;
// What didn't work, in words for a skin: these, or else those for any companion (made.no.…).
const WORDS = { 'too-many': 'made.take.no.no-room', 'too-much': 'made.take.no.no-room', 'too-big': 'made.draft.no.too-big', 'not-worn': 'made.skin.no.not-worn' };
const say = (code, key, vars) => ({ refused: { code, text: t(key, vars) } });
const refuse = (code, otherwise = 'failed') => (Object.hasOwn(WORDS, code ?? '') ? say(code, WORDS[code]) : refuseIn(code, otherwise));
const isOfBody = key => /^(front|side|left)([.@]|$)/.test(key);

// ---------- where the skins of a companion are ----------
// The place for ours: a file for each skin, as takeIn in maker/companions.js keeps the ones from somebody. A place has
//   isFor(companion)            whether it's the one for it, here or not
//   whose()                     the companions that can have some here
//   canHave(companion)          whether that one can have skins here and now
//   nameOf(companion), bare(companion)      what it's called, and its design without the skins somebody made for it. bare is null when
//                               it isn't known yet: prepare(companion) resolves when it is
//   all(companion), get(companion, id)      { skin, locked, on }: on says which change it is, for change and remove. locked: a
//                               newer version wrote it, so it's only shown
//   noMore(companion)           why there can't be one more, { code, text }, or null. `add` is refused with just that
//   asKept(companion, skin)     that skin as `change` would keep it now, when that can be another (maker/skins-in-drawing.js)
//   isFree(id)                  nothing has this id and nothing had it
//   isThere(id)                 something is kept with this id, also when this version can't read it
//   add, change                 promises for the skin as it's kept then; its letters can be others (nothing: just as it was given)
//   remove, restore             promises; the first is for the number of the deletion, for the second one. removeForGood: when a
//                               place can be without room for what it deletes. All of these reject as a host does (the codes:
//                               runtime/README.md); with `refused` the error has words of its own
//   revOf(companion, skin)      the number of its last change or deletion
//   on(fn)                      fn(companion) hears whose skins have changed
function ourPlace({ all }, files) {
  const adding = new Set();
  const of = ({ skin, locked }) => ({ skin, locked, on: files.rev(skin.id) });   // (a damaged one is made whole again by the next change)
  const noMore = () => (new Set([...files.all(SKIN), ...adding]).size < MOST_OF[SKIN] ? null : say('too-many', 'made.take.no.too-many-skins').refused);
  // Only what can be read again is kept.
  function textOf(id, skin) {
    const text = writeSkin({ for: id, skin }), { problem, locked } = readKept(text, { id: skin.id });
    if (problem || locked) throw Object.assign(new Error(`The file of ${skin.id} can't be read back: ${problem ?? 'something in it is unknown'}`), { code: problem === 'too-big' ? problem : 'failed' });
    return text;
  }
  return {
    ready: files.ready,
    isFor: id => !isMadeId(id),
    whose: () => [...new Set(files.all(SKIN).map(skin => files.file(skin).for))],
    canHave: id => !!all[id],
    nameOf: id => all[id].design.name,
    async prepare() {},
    // Its design as we made it.
    bare(id) {
      const { design } = all[id];
      return design.skins ? { ...design, skins: Object.fromEntries(Object.entries(design.skins).filter(([key]) => !isOwnSkin(key))) } : design;
    },
    on: files.on,
    noMore,
    all: id => files.of(id).skins.map(of),
    get(id, skin) { const file = files.file(skin); return file?.kind === SKIN && file.for === id ? of(file) : null; },
    isFree: skin => !files.rev(skin),
    isThere: skin => (files.now(skin)?.text ?? null) !== null,
    revOf: (id, skin) => files.rev(skin),
    async add(id, skin) {
      const refused = noMore();
      if (refused) throw Object.assign(new Error('There are as many skins as there may be.'), { code: refused.code, refused });
      adding.add(skin.id);
      try { await files.save(skin.id, textOf(id, skin), 0); } finally { adding.delete(skin.id); }
    },
    change: async (id, skin, on) => { await files.save(skin.id, textOf(id, skin), on); },
    remove: (id, skin, on) => files.remove(skin, on),
    restore: (id, skin, rev, which) => files.restore(skin, rev, which),
  };
}

const known = new WeakMap();                                   // runtime -> { host, skins }: asked again, the same one

export function createSkins({ runtime, made, drafts, host }) {
  const before = known.get(runtime);
  if (before?.host === host) return before.skins;
  const files = bindMade(runtime, host), { all } = runtime.inspect, places = [ourPlace(runtime.inspect, files), theirPlace({ drafts, files, host })];
  const placeOf = id => places.find(place => place.isFor(id)) ?? null;
  const canHave = id => !!placeOf(id)?.canHave(id);
  const get = (id, skin) => placeOf(id)?.get(id, skin) ?? null;
  const keyOf = (id, skin) => `${id} ${skin}`;

  const listeners = new Set();
  function tell(id, answer) {
    for (const fn of [...listeners]) try { fn(id, answer); } catch (error) { console.error(error); }
  }
  // Whatever goes wrong unexpectedly is an answer, too.
  const answering = job => async (...args) => { try { return await job(...args); } catch (error) { console.error(error); return refuse('failed'); } };
  // One thing after the other for each key.
  const lines = new Map();
  function inLine(key, job) {
    const turn = (lines.get(key) ?? Promise.resolve()).then(job), quiet = turn.catch(() => {});
    lines.set(key, quiet);
    quiet.then(() => { if (lines.get(key) === quiet) lines.delete(key); });
    return turn;
  }

  // ---------- which one is worn ----------
  // companion -> { now, sure, pressed, done }. now: the skin that is chosen, as this page left or found it. sure: the last one
  // that is saved. Each choice has a number, from when it was pressed; done: that of the one that counts now. (Whatever others
  // choose, in another window or in the list of its colors, has one too, from when it's heard of.)
  const choices = new Map();
  function choiceOf(id) {
    const { skin } = runtime.getCompanion(id);
    if (!choices.has(id)) choices.set(id, { now: skin, sure: skin, pressed: 0, done: 0 });
    const choice = choices.get(id);
    if (choice.now !== skin) Object.assign(choice, { now: skin, sure: skin, done: ++choice.pressed });
    return choice;
  }
  // (A drawing that was never used is nowhere on screen, and has nothing chosen yet.)
  const press = id => (all[id] ? ++choiceOf(id).pressed : 0);
  const isSaved = async id => { try { return await runtime.isSaved(id); } catch (error) { console.error(error); return false; } };
  // Chooses this skin for it, and this color for its parachute, each only if it's given (what: they, or a function that says them
  // when it's its turn). pressed: its number; null: it only takes the place of what is chosen, and has the number of that. Resolves
  // to "worn" once that is saved, to "later" when somebody has chosen something else since it was pressed, to "refused": then
  // it's as it was before, or to null when there is nothing to choose.
  // (A color for the parachute has no number: another one that is there by then was chosen since, and stays.)
  const choose = (id, pressed, what) => inLine(`choice ${id}`, async () => {
    if (!all[id]) return null;
    const choice = choiceOf(id), { done } = choice, colorOf = () => runtime.getCompanion(id).parachute.color, color = colorOf(), number = pressed ?? done;
    const { skin, chute } = typeof what === 'function' ? what() : what;
    if (!skin && !chute) return null;
    if (skin && pressed !== null && number < done) return 'later';   // (the same: a use whose skin was deleted right after puts on the one that takes its place)
    const set = (one, its) => { if (one) choice.now = one; runtime.setCompanion(id, { ...(one && { skin: one }), ...(its && { parachute: { color: its } }) }); };
    if (skin) choice.done = number;
    set(skin, chute);
    const saved = await isSaved(id);
    if (skin && choiceOf(id).done !== number) return 'later';
    if (!saved) {                                              // (one that was pressed before this and comes only now still counts)
      if (skin) choice.done = done;
      const its = chute && colorOf() === chute ? color : null;
      if (skin || its) set(skin && choice.sure, its);
      return 'refused';
    }
    if (skin) choice.sure = skin;
    return 'worn';
  });

  // ---------- how a skin fits today ----------
  // What fitSkin says of it, kept as long as it's the same skin and the same drawing. (Skins that come and go don't change that one.)
  const fits = new WeakMap();                                  // a design's body -> a skin -> what fitSkin gave
  function fitOf(id, skin) {
    const design = placeOf(id).bare(id), body = design?.body;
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

  // ---------- the skin of a draft ----------
  // a draft's id -> { for, id }: the skin it's about. One that was set apart has besides of, the skin it was about, and isTold:
  // whether whoever goes on with it has heard that
  const targets = new Map();
  const opened = new Map();                                    // a skin, by an id an editor here has for it -> the draft its work is in, until it's opened again
  const freed = new Map();                                     // a draft's id -> { from, text }: it has become a skin of its own, and nobody was told yet
  const removed = new Map();                                   // a skin -> { rev, skin }: deleted here, for its undo
  const discarded = new Map();                                 // a skin -> its draft that was discarded here
  const naming = new Map();                                    // a skin -> the name it's being saved with
  const names = new Map();                                     // a skin -> what it's called, also when it isn't here any more (remember)
  let work = null;                                             // the drafts (forSkins)

  const isUsed = id => places.some(place => !place.isFree(id)) || targets.has(id) || drafts.isHere?.(id) || [...targets.values()].some(one => one.id === id);
  function freeId() { for (;;) { const id = newMadeId(); if (!isUsed(id)) return id; } }
  function begin(id, skin) {
    const draft = freeId();
    targets.set(draft, { for: id, id: skin });
    return draft;
  }
  // A skin itself is asked for by an id that stands for it and never is one of its drafts: a draft can become a skin of its own
  // while something is done for the one it was about (setApart).
  const standIns = new Map();                                  // a skin -> that id
  function standIn(id, skin) {
    const key = keyOf(id, skin);
    if (!standIns.has(key)) standIns.set(key, begin(id, skin));
    return standIns.get(key);
  }
  // Two that are about the same skin, because two windows have begun one each, or a discarded one came back beside a newer one:
  // this one is a skin of its own from here on, a new one with the name it had. Returns whether it is.
  function setApart(draft) {
    const { for: id, id: skin } = targets.get(draft), isTwice = [...targets].some(([other, one]) => other !== draft && one.for === id && one.id === skin && work.isKept(other));
    if (isTwice) {
      targets.set(draft, { for: id, id: freeId(), of: skin });
      work.anew(draft);
    }
    return isTwice;
  }
  // The ids of drafts of a skin, whatever became of them: of two (each window can have begun one) the one that is open here first.
  function draftsOf(id, skin) {
    const its = [...targets].filter(([, one]) => one.for === id && one.id === skin).map(([draft]) => draft), mine = work.nowIn(opened.get(keyOf(id, skin)));
    if (its.includes(mine)) its.unshift(mine);
    return its;
  }
  // The one that is there, or null: what begins then has an id of its own, always. So whatever was taken away can come back.
  const draftOf = (id, skin) => draftsOf(id, skin).find(work.isKept) ?? null;
  const works = new WeakMap();                                 // a kept skin -> what a draft of it has for a source
  function workOf(id, skin) {
    if (!works.has(skin)) works.set(skin, skinWork({ for: id, skin }));
    return works.get(skin);
  }
  // "My skin", then "My skin 2" …
  function freeName(id) {
    const name = t('made.mySkin'), taken = new Set([...placeOf(id).all(id).map(({ skin }) => skin.name), ...[...naming].filter(([key]) => key.startsWith(`${id} `)).map(([, one]) => one)]);
    if (!taken.has(name)) return name;
    let n = 2;
    while (taken.has(`${name} ${n}`)) n++;
    return `${name} ${n}`;
  }

  // What stands in the place of the companions for drafts of skins (forSkins in maker/drafts.js). A skin is asked for by the id of
  // its draft. inFile: one thing after the other for each skin, and what goes wrong is an answer, also for whoever pressed.
  const inFile = (draft, job, pressed) => {
    const { for: id, id: skin } = targets.get(draft), key = keyOf(id, skin);
    return inLine(key, async () => {
      let answer;
      try { answer = await job(placeOf(id), id, skin, key); } catch (error) {
        if (codeOf(error) !== 'changed') console.error(error);
        answer = error.refused ? { refused: error.refused } : refuse(codeOf(error), 'not-saved');
      }
      if (pressed) pressed.refused = answer.refused ?? null;
      return answer;
    });
  };
  // onScreen: false in the answer: the draft stays.
  // its: the skin as it's kept now, when that isn't just as it was given.
  async function putOn(draft, id, skin, pressed, its) {
    pressed.how = await choose(id, pressed.number, { skin });
    return { id: draft, ...(its && { source: workOf(id, its) }), ...(pressed.how === 'refused' && { onScreen: false }) };
  }
  const side = {
    ready: Promise.all(places.map(place => place.ready)),
    drawing(draft) {
      const { for: id, id: skin } = targets.get(draft) ?? {}, now = id ? get(id, skin) : null;
      return now && { name: now.skin.name, source: workOf(id, now.skin), locked: now.locked };
    },
    addDrawn: (draft, { source, name, pressed }) => inFile(draft, async (place, id, skin, key) => {
      if (place.get(id, skin)) return refuse('changed');
      const given = cleanName(name ?? ''), called = given && given !== t('made.mySkin') ? given : freeName(id);
      naming.set(key, called);
      let its;
      try { its = await place.add(id, { ...source.skin, id: skin, name: called }); } finally { naming.delete(key); }
      return putOn(draft, id, skin, pressed, its);
    }, pressed),
    changeDrawn: (draft, { source, name, pressed }, isIt) => inFile(draft, async (place, id, skin) => {
      const { refused, its } = await change(place, id, skin, now => (isIt(workOf(id, now), side.asKept(draft, source)) ? { ...source.skin, id: skin, name: cleanName(name ?? '') || now.name } : null));
      return refused ? { refused } : putOn(draft, id, skin, pressed, its);
    }, pressed),
    // What it would be as a kept skin now: a place can give it other letters.
    asKept(draft, source) {
      const { for: id, id: skin } = targets.get(draft), its = placeOf(id).asKept?.(id, source.skin) ?? source.skin;
      return its === source.skin ? source : skinWork({ for: id, skin: { ...its, id: skin } });
    },
    remove: draft => inFile(draft, async (place, id, skin, key) => {
      const now = place.get(id, skin);
      if (!now) return refuse('gone');
      let rev;
      if (forGood.has(key) && place.removeForGood) {
        try { await place.removeForGood(id, skin); } catch (error) { console.error(error); if (place.get(id, skin)) return refuse('not-deleted'); }
        removed.delete(key);
        return { id: draft };
      }
      try { rev = await place.remove(id, skin, now.on); } catch (error) {
        if (codeOf(error) === 'no-undo') return { refused: error.refused };
        console.error(error);
        if (place.get(id, skin)) return refuse('not-deleted');
        rev = place.revOf(id, skin);                           // (somebody else has deleted it already)
      }
      removed.set(key, { rev, skin: now.skin });
      return { id: draft, rev };
    }),
    // rev: the number of the deletion; which: for one of the host's list, as that has it. When something else is there under its
    // id by now, that stays, and this one is gone.
    restore: (draft, rev, which) => inFile(draft, async (place, id, skin, key) => {
      const last = removed.get(key), was = rev === undefined || last?.rev === rev ? last : null, now = () => place.get(id, skin);
      const isAnother = () => !!was && !same(now().skin, was.skin);
      if (now() ? isAnother() : rev === undefined && !was) return refuse('gone');
      const isUnread = () => !now() && place.isThere(skin);    // (the companion of such a one isn't known, either)
      if (!now()) try { await place.restore(id, skin, rev ?? was.rev, which); } catch (error) {
        console.error(error);
        if (error.refused && !now()) return { refused: error.refused };
        if (!now() && !isUnread()) return ['too-many', 'too-much'].includes(codeOf(error)) ? refuse(codeOf(error)) : refuse({ 'not-found': 'gone', changed: 'gone' }[codeOf(error)] ?? 'not-restored');
        if (now() && isAnother()) return refuse('gone');
      }
      if (isUnread()) return say('not-shown', 'made.bin.no.not-shown');
      if (!now()) return refuse('gone');                       // (deleted again already)
      removed.delete(key);
      return { id: draft };
    }),
    learn(draft, { for: id, id: skin }) {
      const had = targets.get(draft);
      if (had?.for === id && (had.of ?? had.id) === skin) return;
      targets.set(draft, { for: id, id: skin });
    },
    under(draft, source) {
      const one = targets.get(draft);
      return !one || one.id === source.id ? source : skinWork({ for: one.for, skin: { ...source.skin, id: one.id } });
    },
    another: draft => begin(targets.get(draft).for, freeId()),
    again: draft => begin(targets.get(draft).for, targets.get(draft).id),
    ownerOf(draft) { const one = targets.get(draft); return one ? keyOf(one.for, one.id) : null; },
    standIn: ({ for: id, id: skin }) => standIn(id, skin),
    // (The list can have set it apart already: whoever heard that the draft is back may have asked for that.)
    apart(draft, owner) {
      if (!setApart(draft) && targets.get(draft).of) work.anew(draft);
      const { for: id, id: skin, of } = targets.get(draft);
      return keyOf(id, skin) === owner ? null : of ?? null;
    },
    // (Until it's saved again the file of one that was set apart has the skin it was about, and no name when that was its name, too.)
    asNow(draft, file) {
      const one = targets.get(draft);
      return one?.of && file.source?.id === one.of ? { ...file, was: null, name: file.name ?? names.get(keyOf(one.for, one.of)) ?? null } : null;
    },
    named: answer => named(answer),
  };
  // Writes what `make` gives for the skin that is there now; once more when somebody was faster. Resolves to { its }, the skin as it's
  // kept then, or to why not.
  async function change(place, id, skin, make) {
    for (let retried = false; ; retried = true) {
      const now = place.get(id, skin);
      if (!now) return refuse('gone');
      if (now.locked) return refuse('newer');
      const next = make(now.skin);
      if (!next) return refuse('changed');
      try { return { its: await place.change(id, next, now.on) }; } catch (error) { if (codeOf(error) !== 'changed' || retried) throw error; }
    }
  }
  work = drafts.forSkins(side);
  const ready = work.ready.then(() => { for (const id of places.flatMap(place => place.whose())) remember(id); });

  // An answer about a draft, with the skins' ids in it. The same one always gives the same.
  const skinOf = one => targets.get(one)?.id ?? one;           // (what `apart` says it was about is a skin's already)
  const ofSkin = ({ id, from }) => ({ id: skinOf(id), from: skinOf(from) });
  const answers = new WeakMap();
  function named(answer) {
    if (!targets.has(answer?.id) && !answer?.beside) return answer;
    if (!answers.has(answer)) {
      const { id: draft, from, beside, ...rest } = answer, first = freed.get(draft);
      const its = { ...(draft && { id: skinOf(draft) }), ...rest, ...(from && { from: skinOf(from) }), ...(beside && { beside: { ...beside, ...ofSkin(beside), ...(beside.others && { others: beside.others.map(ofSkin) }) } }) };
      if (first && ['kept', 'as-new'].includes(rest.became)) { Object.assign(its, { became: 'as-new', ...first }); freed.delete(draft); }
      answers.set(answer, its);
    }
    return answers.get(answer);
  }
  // A refusal because there are too many unfinished ones says which there are, so that a person can choose what goes.
  const withThem = answer => (answer.refused?.code === 'too-many' ? { ...answer, refused: { ...answer.refused, unfinished: unfinished() } } : answer);

  // ---------- coloring one ----------
  // What an editor needs (createSkinEditor), { id, from, editor: { design, skin, from, id, name } }. from: where it comes from,
  // "draft", "kept" or "new". skin: the one to go on with; without it a new one begins, which has its id from here on and of
  // which nothing is kept before the first keep. from: the key of the companion's own skin to start that one from.
  const open = answering(async (id, { skin = null, from } = {}) => {
    if (!canHave(id)) return refuse('gone');
    await ready;
    await placeOf(id).prepare(id);
    const design = placeOf(id).bare(id);
    if (!design) return refuse('gone');
    if (skin === null) {
      const its = freeId();
      opened.set(keyOf(id, its), begin(id, its));
      return { id: its, from: 'new', editor: { design, ...(from !== undefined && !isOwnSkin(from) && { from }), id: its, name: '' } };
    }
    if (!get(id, skin) && !work.isHere(draftOf(id, skin))) return refuse('gone');
    const draft = draftOf(id, skin) ?? begin(id, skin), found = await work.open(draft);
    if (found.refused) return found;
    opened.set(keyOf(id, skin), draft);
    const { id: its } = targets.get(draft), { name } = found;
    return { id: its, from: found.from === 'draft' ? 'draft' : 'kept', editor: { design, skin: { ...found.source.skin, id: its, ...(name && { name }) }, id: its, name: name ?? '' } };
  });

  // The draft that is worked on under this name, with what an editor gave as the skin: { draft, source, name }, or null when
  // nobody has opened it. An editor stays with the draft it began in, whatever other drafts there are about the same skin, and
  // goes on with the ids it knows, also when the work goes on under another one by now. But one it brings itself means that the
  // companion has become another character: from here on it's a new skin, and the one that is kept stays.
  function workedOn(id, skin, value, name) {
    const isIn = (draft, one) => opened.has(keyOf(id, one)) && work.nowIn(opened.get(keyOf(id, one))) === draft;
    // (By the id it went on under it's still the same work, also when there is no draft of it at the moment.)
    let draft = opened.has(keyOf(id, skin)) ? work.nowIn(opened.get(keyOf(id, skin))) : draftOf(id, skin) ?? draftsOf(id, skin).find(work.isHere) ?? (get(id, skin) ? begin(id, skin) : null);
    if (!draft) return null;
    // (It was discarded or deleted here, and somebody goes on in it: that is a new one, or it would come in the place of what is there now.)
    if (!work.isHere(draft) && work.wasHere(draft)) {
      draft = begin(id, freeId());
      freed.set(draft, { from: skin, text: t('made.skin.usedAsNew') });
    }
    let { id: its } = targets.get(draft);
    if (value.id !== skin && value.id !== its && !isIn(draft, value.id)) {
      const from = its;
      its = isMadeId(value.id) && !isUsed(value.id) ? value.id : freeId();
      targets.set(draft, { for: id, id: its });
      work.anew(draft);
      freed.set(draft, { from, text: t('made.skin.anew', { name: placeOf(id).nameOf(id) }) });
      opened.set(keyOf(id, value.id), draft);
    }
    opened.set(keyOf(id, skin), draft);
    const one = targets.get(draft);
    if (one.of && !one.isTold) { freed.set(draft, { from: one.of, text: t('made.skin.apart') }); one.isTold = true; }
    // (A skin without a name can't be read again as it was: engine/own-file.js.)
    return { draft, source: skinWork({ for: id, skin: { ...value, id: its, name: cleanName(value.name) || t('made.mySkin') } }), name: name ?? value.name ?? null };
  }
  // colored: the skin as an editor gives it, null while there is none to keep. name: "" as long as it has none. Resolves once the
  // host has it, 0.8 seconds later at the latest, or has refused it: then this page still has it, and it's tried again. "gone" is another
  // answer: its companion isn't there now, and this step is kept nowhere but in the editor (Known limits).
  // why: what an editor says with null. "unchanged": everything is undone, so what was kept of this work goes (the skin itself
  // stays, when there is one), and the next step is kept as before. Any other null changes nothing.
  const keep = answering(async (id, skin, colored, name, why) => {
    if (!canHave(id)) return refuse('gone');
    if (!colored) {
      const draft = why === 'unchanged' ? work.nowIn(opened.get(keyOf(id, skin))) : null;
      return draft && work.isHere(draft) ? named(await work.undone(draft)) : { id: skin, became: 'empty' };
    }
    const its = workedOn(id, skin, colored, name);
    return its ? withThem(named(await work.keep(its.draft, its.source, its.name))) : refuse('gone');
  });
  // In this order: the draft is kept as it is now, the skin is saved, it's put on, and then that draft goes (use in
  // maker/drafts.js). Whatever fails, it stays.
  const use = answering(async (id, skin, { skin: colored, name } = {}) => {
    if (!canHave(id)) return refuse('gone');
    if (!colored) return say('unchanged', 'editor.skin.no.unchanged');
    const pressed = { number: press(id), how: null, refused: null }, its = workedOn(id, skin, colored, name);
    if (!its) return refuse('gone');
    const first = freed.get(its.draft), { onScreen, unsaved, ...answer } = named(await work.use(its.draft, { source: its.source, name: its.name, pressed }));
    if (answer.refused) return pressed.refused ? { ...answer, refused: pressed.refused } : withThem(answer);
    if (!first && answer.id === its.source.id) { answer.became = 'kept'; delete answer.from; delete answer.text; }   // (only the draft has another id: `again`)
    const isOther = answer.became === 'as-new' && answer.text === t('made.draft.usedAsNew'), is = get(id, answer.id);
    return { ...answer, ...(answer.became === 'kept' && first && { became: 'as-new', ...first }), ...(isOther && { text: t('made.skin.usedAsNew') }), worn: pressed.how === 'worn' && !!is && !!fitOf(id, is.skin).skin, ...(pressed.how === 'refused' && refuse('not-worn')) };
  });

  // ---------- the ones that are kept ----------
  const another = id => say('another', isMadeId(id) ? 'made.skin.no.anotherOfTheirs' : 'made.skin.no.another', { name: placeOf(id).nameOf(id) });
  // skin: null takes off what somebody made: its own colors. Refused, nothing has changed. worn: false when something else was
  // chosen while this was being saved.
  const wear = answering(async (id, skin) => {
    if (!canHave(id)) return refuse('gone');
    const number = press(id);
    await ready;
    const now = skin === null ? null : get(id, skin);
    if ((skin !== null && !now) || !all[id]) return refuse('gone');
    if (now && !fitOf(id, now.skin).skin) return another(id);
    const how = await choose(id, number, { skin: skin ?? ORIGINAL });
    return how === 'refused' ? refuse('not-saved') : { id: skin ?? ORIGINAL, worn: how === 'worn' };
  });
  // Another name, also for one that was never used. (A name nothing is left of changes nothing.) The one that was typed last
  // counts, so unfinished changes that have a name of their own get it too, after the skin. When only that can't be saved the
  // answer has both, the id and refused, and it's tried again like any step.
  const rename = answering(async (id, skin, text) => {
    await ready;
    const name = cleanName(text ?? ''), draft = draftOf(id, skin);
    const before = work.isHere(draft) ? await work.open(draft) : refuse('gone');   // (after what was asked for it so far: a "Use it" gives the skin its name)
    if (!get(id, skin) && before.refused) return before;
    if (get(id, skin) && name && name !== get(id, skin).skin.name) {
      const { refused } = await inLine(keyOf(id, skin), async () => {
        try { return await change(placeOf(id), id, skin, now => ({ ...now, name })); } catch (error) { console.error(error); return error.refused ? { refused: error.refused } : refuse(codeOf(error), 'not-saved'); }
      });
      if (refused) return { refused };
    }
    const its = work.all({ every: true }).find(one => one.id === draft);
    if (!name || !its || its.name === name) return { id: skin };
    const found = await work.open(draft);
    if (found.refused) return { ...(get(id, skin) && { id: skin }), ...found };
    const kept = work.keep(draft, found.source, name);
    work.flush();
    const answer = named(await kept);
    return get(id, skin) ? { id: skin, ...(answer.refused && { refused: answer.refused }) } : answer;
  });
  // It goes with its unfinished changes, as a companion does. Which one is worn stays as it is chosen: the companion has its own
  // colors on until the skin is back. rev: the number of the deletion, for its Undo.
  const takeAway = async (id, skin) => (get(id, skin) ? named(await work.remove(draftOf(id, skin) ?? standIn(id, skin))) : refuse('gone'));
  const remove = answering(async (id, skin) => {
    await ready;
    const gone = await takeAway(id, skin);
    if (gone.id) swaps.delete(keyOf(id, skin));
    return gone;
  });
  // (The same way, but for the last step. What was unfinished of it is among the deleted ones all the same.)
  const forGood = new Set();
  const removeForGood = answering(async (id, skin) => {
    await ready;
    const key = keyOf(id, skin);
    forGood.add(key);
    try { return await takeAway(id, skin); } finally { forGood.delete(key); swaps.delete(key); }
  });
  const restore = answering(async (id, skin, rev) => {
    if (!placeOf(id)) return refuse('gone');
    await ready;
    const key = keyOf(id, skin), swap = swaps.get(key), wasReplaced = !!swap && swap.on === placeOf(id).revOf(id, skin) && (rev === undefined || rev === swap.rev);
    const back = await work.restore(standIn(id, skin), rev);
    if (back.refused || !wasReplaced) return named(back);
    // It was replaced: it's worn again where what that put on still is.
    const how = await choose(id, null, () => {
      const { skin: now, parachute } = runtime.getCompanion(id);
      return { ...(swap.skin && now === swap.skin.by && choiceOf(id).done === swap.skin.number && { skin }), ...(swap.chute && parachute.color === swap.chute && { chute: skin }) };
    });
    if (how === 'refused') swaps.set(key, { ...swap, on: placeOf(id).revOf(id, skin) }); else swaps.delete(key);   // (asked again, it tries that again)
    return { ...named(back), ...(how === 'refused' && refuse('not-worn')) };
  });
  // Another skin takes the place of this one: a file from somebody, taken in beside it (takeIn in maker/companions.js). The new one
  // is there and fits, then the companion wears it if it wore the old one, and only when that is saved the old one is deleted.
  // Where it stops everything before that stays, and the answer says so: { id, rev } of the new one, rev for `restore` of the old.
  //
  // What such ones took off, for that: the old one -> { skin: { by, number }, chute, rev, on }. by and chute: what came in its
  // place, as the skin (number: of that choice) and as the parachute's color, each only where the old one was worn. It's there
  // from the moment that is saved. rev: the number of the deletion, once there was one. on: that of the last change of the old
  // one this has made. With another one it came back some other way since, or was deleted again, and nothing here is about that.
  const swaps = new Map();
  const replace = answering(async (id, old, by) => {
    if (!canHave(id)) return refuse('gone');
    await ready;
    const place = placeOf(id), key = keyOf(id, old), was = get(id, old), is = get(id, by);
    if (!was || !is || old === by) return refuse('gone');
    if (!fitOf(id, is.skin).skin) return another(id);
    // (After a deletion that was refused this goes on with what is swapped already.)
    let swap = swaps.get(key);
    if (swap && swap.on !== undefined && swap.on !== place.revOf(id, old)) swap = null;
    for (let tries = 1, how; how !== null; tries++) {          // (until the old one isn't worn: somebody can choose it again meanwhile)
      let its;
      how = tries > 4 ? 'refused' : await choose(id, null, () => {
        const { skin, parachute } = runtime.getCompanion(id);
        its = { ...(skin === old && { skin: by }), ...(parachute.color === old && { chute: by }) };
        return its;
      });
      if (how === 'refused') return { id: by, ...say('not-worn', 'made.skin.no.not-replaced', { name: was.skin.name }) };
      // ("later": somebody has chosen another skin since. The parachute's color is still from here.)
      if (how) swaps.set(key, swap = { ...swap, ...(how === 'worn' && its.skin && { skin: { by, number: choiceOf(id).done } }), ...(its.chute && { chute: by }) });
    }
    if (!get(id, by)) return refuse('gone');                   // (somebody has deleted the new one meanwhile: the old one stays)
    const gone = await takeAway(id, old);
    if (gone.refused && get(id, old)) return { id: by, refused: { code: gone.refused.code, text: `${t('made.take.notReplaced', { name: was.skin.name })} ${gone.refused.text}` } };
    const rev = gone.rev ?? place.revOf(id, old);                  // (somebody else has deleted it already)
    if (swap) swaps.set(key, { ...swap, rev, on: rev });
    return { id: by, rev };
  });

  // ---------- the unfinished ones ----------
  // Takes away what is unfinished of it: all of a new one, only the changes of one that is kept.
  const discard = answering(async (id, skin) => {
    await ready;
    const draft = draftOf(id, skin);
    if (!work.isHere(draft)) return refuse('gone');
    const answer = await work.discard(draft);
    if (answer.id) discarded.set(keyOf(id, skin), draft);
    return named(answer);
  });
  const undoDiscard = answering(async (id, skin) => {
    const key = keyOf(id, skin), draft = discarded.get(key);
    if (!draft) return refuse('gone');
    const answer = await work.undoDiscard(draft);
    if (!answer.refused) discarded.delete(key);
    return named(answer);
  });
  // All of them, companions and skins for any companion: they share the room for 50. A companion: { kind: "companion", id, name,
  // locked }, discarded with maker/drafts.js; a skin: { kind: "companion-skin", for, id, name, locked }, with `discard`. One that
  // can't be read here has no id for that: null.
  const unfinished = () => [...drafts.all().map(({ id, name, locked }) => ({ kind: 'companion', id, name, locked })),
    ...work.all().map(({ id, name, locked }) => ({ kind: SKIN, for: targets.get(id)?.for ?? null, id: targets.get(id)?.id ?? null, name, locked }))];
  // What isn't kept yet, [{ for, id, name, text }]; text: why, when it was refused.
  const unsent = () => work.unsent().map(({ id: draft, text }) => { const { for: whose, id } = targets.get(draft); return { for: whose, id, name: work.all().find(one => one.id === draft)?.name ?? null, text }; });

  // ---------- for the list ----------
  function remember(id) { for (const { skin } of placeOf(id)?.all(id) ?? []) names.set(keyOf(id, skin.id), skin.name); }
  // For one that is chosen and isn't here: the host is asked, too, whether it was deleted.
  const asked = new Set();
  function nameOf(id, skin) {
    const key = keyOf(id, skin);
    if (!names.has(key) && !asked.has(key)) {
      asked.add(key);
      Promise.resolve().then(() => made.deleted?.()).then(list => {
        const row = list?.rows.find(one => one.kind === SKIN && one.for === id && one.id === skin && one.name);
        if (row && !names.has(key)) { names.set(key, row.name); tell(id); }
      }).catch(error => console.error(error));
    }
    return names.get(key) ?? null;
  }
  // The skins somebody made for this companion:
  //   skins     [{ id, name, worn, look, draft, locked }] in the order of their ids, or as they stand in its drawing. worn: it has it on. look: see lookOf. draft:
  //             there are unfinished changes. locked: a newer version wrote it or its draft, so it can't be opened here
  //   drafts    [{ id, name, locked, skin }], those that were never used. name null: none yet. skin: for a picture, null when a
  //             locked one can't be shown
  //   missing   { id, name, why }: the one that was chosen and can't be worn, or null. name null: not known. why: "gone" or
  //             "another" (it's in the list, and doesn't fit any more)
  function list(id) {
    if (!canHave(id)) return { skins: [], drafts: [], missing: null };
    const { skin: chosen } = all[id] ? runtime.getCompanion(id) : { skin: ORIGINAL }, its = new Map();
    for (const draft of work.all()) if (targets.get(draft.id)?.for === id) {
      const { id: skin } = targets.get(draft.id), other = its.get(skin);
      // (Two about the same skin: the one that is open here stays with it.)
      if (other && setApart(draftOf(id, skin) === draft.id ? other.id : draft.id)) its.set(targets.get(other.id).id, other);
      its.set(targets.get(draft.id).id, draft);
    }
    const skins = placeOf(id).all(id).map(({ skin, locked }) => {
      const look = lookOf(id, skin), draft = its.get(skin.id);
      its.delete(skin.id);
      return { id: skin.id, name: skin.name, worn: chosen === skin.id && look?.what !== 'another', look, draft: !!draft, locked: locked || !!draft?.locked };
    });
    const isThere = skins.find(one => one.id === chosen), unused = [...its].map(([skin, { name, locked, source }]) => ({ id: skin, name, locked, skin: source?.skin ?? null }));
    return { skins, drafts: unused.sort((a, b) => (a.id < b.id ? -1 : 1)),
      missing: !isOwnSkin(chosen) || isThere?.worn || (!isThere && all[id].design.skins?.[chosen]) ? null : { id: chosen, name: isThere?.name ?? its.get(chosen)?.name ?? nameOf(id, chosen), why: isThere ? 'another' : 'gone' } };
  }

  const ends = [
    ...places.map(place => place.on(id => { remember(id); tell(id); })),
    work.on((draft, answer) => { const one = targets.get(draft); if (one) tell(one.for, answer && withThem(named(answer))); }),
    runtime.on('change', ({ type, id }) => {
      if (type === 'companion' && choices.has(id)) choiceOf(id);
      if (type === 'companion' || type === 'own') tell(id);
    }),
  ];
  const skins = {
    ready, canHave,
    // Why "Use it" would have no room for one more skin of this companion, { code, text }, or null: for a menu, before somebody colors one.
    // (Another window can take the last place meanwhile. Then that is what `use` answers.)
    noMore: id => (canHave(id) ? placeOf(id).noMore(id) : null),
    list, open, keep, use, wear, rename, remove, removeForGood, restore, replace, discard, undoDiscard, unfinished, unsent,
    // Sends all that isn't kept yet now, as in maker/drafts.js (whose own flush does it too).
    flush: async options => { await work.flush(options); return unsent(); },
    // fn(companion, answer) hears of every change of its skins, its drafts and what it wears. answer: as from keep, when it's about a draft this page has sent.
    on(fn) { listeners.add(fn); return () => listeners.delete(fn); },
  };
  known.set(runtime, { host, skins });
  runtime.on('destroy', () => { for (const end of ends) end?.(); });
  return skins;
}
