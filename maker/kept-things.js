// What somebody makes besides companions, a skin, an animation or a hat: its files, its unfinished changes, its names and every
// Undo. The part that is the same for all. own-skins.js, own-animations.js and own-hats.js are what a menu asks; each says what only its kind
// knows (kind, below) and adds what is its own: whether one fits, what its list says, what "Use it" and a choice answer. No page in here.
//
//   const kept = keepThings({ runtime, made, drafts, host, kind, places });
//
// An editor passes the visit returned by open so it stays with its work even when its id changes. visit.id is the one it has now, for
// whoever has to name it; nothing else in it is for anybody outside.
// Callers passing an id instead get the last visit opened or answered under that id for that companion.
// The id alone isn't enough: a copied companion can have the same. A hat is in
// one list for everybody: in the place of its companion EVERYONE stands, here and wherever it says "companion" below.
//
// Every call answers { id, … } or { refused: { code, text } }, with what is wrong and what to do now in words, and never throws.
// keep and use answer as maker/drafts.js does, with the things' ids: { id, became }, and with "as-new" it goes on as one of its
// own, under that id, with from (the one it had) and text (why). When it's kept but couldn't be chosen, the answer has both, the id and
// refused. remove and restore answer as there, too: draft { code, text } says why unfinished changes couldn't come back, and
// beside { id, from, text } that they are one of their own now, under that id (several of them: others [{ id, from }] has the
// rest, and the text names them all).
//
// Where everything is:
//   a thing            in its place (below)
//   what is unfinished in a draft (engine/made-file.js) with an id of its own, by the rules of maker/drafts.js: `side` below is
//                      what stands there in the place of the companions. targets says which thing each draft is about
//   which one is on    among the companion's settings, and choices.js knows it. A chosen one that isn't here stays chosen, and counts
//                      as soon as it's there again
//
// What holds whatever happens:
//   - Nothing is written over that somebody else has made of the same thing meanwhile: the work goes on as one of its own.
//   - What counts is what a person chose last. "Use it" is such a choice, and counts from the moment it was pressed.
//   - "Use it" takes a draft away only when the thing is kept and the choice is saved, and only the very state that was used. One
//     that says nothing its thing doesn't say goes at the next start, or when it's opened, whatever is chosen.
// Known limits:
//   - If the app quits after "Use it" saves a new copy but before it clears the old draft, the same work can be both in use
//     and unfinished at the next start.
//   - A companion's own drawing still goes by id. After it moves, a call with the old id can change a drawing reopened there
//     or make another copy. The menu doesn't make those calls.
//   - One that is brought back from the list of the deleted ones isn't chosen by itself. It counts again only if it's still the
//     chosen one, or with the Undo of what took its place.
//   - Of two windows that change the same one, with a save refused in one of them, the list can say that there are unfinished
//     changes while the first `open` after that still gives it as it is kept.
//   - A deleted one's row in the list can answer with unfinished changes (beside) that another window has discarded again
//     meanwhile. Those can still be brought back there, or by their own row.
//   - Several clicks within the moment in which a file is being saved (one is used, picked, deleted, or takes another one's place before the
//     click before that is answered): what is chosen in the end can be another one than what was clicked last, also one that is gone. Nothing
//     somebody made is lost by it, the list shows what is chosen, and one more click puts it right.
//   - When "Use it" has kept one and the choice was refused, its draft stays until the next start and takes one of the 50 places. It says nothing
//     new, so it isn't among the unfinished ones a refusal for want of room names.
//
// ---------- a kind ----------
//   format, draft            "companion-skin" and "skin": what its files and its drafts are called (KINDS and readDraft in engine/made-file.js)
//   canHave(companion)       whether that one can have any. False: no. (Null: its design isn't loaded, so nobody can say yet)
//   idOf(thing), nameOf(thing), called(thing, { id, name })      the last one gives the same with another id or name, whichever is given
//   work(companion, thing), inWork(source)                       what a draft of it has for a source, and the thing in there
//   given(value, name)       what an editor gave: { thing, name }, with a name in it that can be read again, and the one its draft gets
//   editor(companion, design, { id, thing, name }, options)      what its editor needs. thing null: a new one. Else the one that is kept, and
//                            design is the companion's of this very moment: what of the thing counts on that is for the kind to say
//   nothing                  the word of its editor for "there is nothing any more": what was kept of the work so far goes
//   onlyBegun                (if so) but not a draft that was there before that editor was opened: nothing was begun in it then
//   asUsed(companion, thing) (if there is one) the thing as "Use it" keeps it, when that isn't just as it was given
//   whenUsed(companion, thing, id, isNew)   what "Use it" of this one chooses, as choices.js takes it. Asked when it's its turn. companion: the
//                            one it's chosen for (use). isNew: it wasn't kept before
//   whenBack(companion, id)  (if there is one) a promise: does what is left to do once this one is back, and gives what the answer says of it
//   stays(thing)             (if there is one) what of the kept one is none of the work on it, and stays as it is at the moment that is written over
//   refuses(companion, by, old)      why this one can't take the other one's place, or null
//   inPlaceOf(companion, old, by, since)      what has to be chosen for that now, [] when nothing is left to do. since: the number (choices.js)
//                            of the moment when that was asked for
//   words, texts, notChosen  keys of ui/strings.js by code; how the others of its texts begin ("made.skin."); the code of a refused choice
//   unnamed                  the key of the name of one without any. nameOfNew(thing): what else one is called that was never used and has none (may be missing)
//   hears                    the runtime's changes after which its list can be another one
//
// ---------- a place ----------
// Where the things of a companion are: ourPlace below, theirPlace in skins-in-drawing.js. That one says one thing more, which
// only skins ask for (`counts`, own-skins.js), and ourPlace another one: fileOf(companion, id), the text of its file to the letter, or null
// when this version can't read what the host has by now. A place has
//   isFor(companion)            whether it's the one for it, here or not
//   whose()                     the companions that can have some here
//   canHave(companion)          whether that one can have any here and now
//   nameOf(companion), bare(companion)      what it's called, and its design without what somebody made for it. bare is null when
//                               it isn't known yet: prepare(companion) resolves when it is
//   all(companion), get(companion, id)      { thing, locked, on, kept }: on says which change it is, for change and remove. locked: a
//                               newer version wrote it, so it's only shown. kept: { into, rev }, the file it's in and the number of that
//   noMore(companion)           why there can't be one more, { code, text }, or null. `add` is refused with just that
//   isFree(id)                  nothing has this id and nothing had it
//   isThere(id)                 something is kept with this id, also when this version can't read it
//   add, change                 promises for { its, kept }: the thing as it's kept then (none: just as it was given), and { into, rev }, the file it
//                               was written to and the number that has got (none: not known)
//   remove, restore             promises; the first is for the number of the deletion, for the second one. removeForGood(companion, id, thing):
//                               when a place can be without room for what it deletes. Only that very thing goes: with another one
//                               there by then, it rejects with "changed". All of these reject as a host does (the codes:
//                               runtime/README.md); with `refused` the error has words of its own
//   revOf(companion, id)        the number of its last change or deletion
//   noWayBack()                 why nothing could come back now, { code, text }, or null (may be missing): asked before anything is brought back
//   on(fn)                      fn(companion) hears whose things have changed
import { cleanName, isMadeId, KINDS, listOf, listOfWork, newMadeId, readKept } from '../engine/made-file.js';
import { same } from '../engine/made-source.js';
import { isShut } from '../engine/scene-gate.js';
import { MOST_OF } from '../runtime/made.js';
import { wordsFor } from '../ui/made-words.js';
import { sentences, t } from '../ui/strings.js';
import { choicesOf, inLines } from './choices.js';
import { refuse as refuseIn, saveAs } from './companions.js';
import { fileNameFor } from './file-name.js';

const codeOf = error => error?.code;
export const say = (code, key, vars) => ({ refused: { code, text: t(key, vars) } });
// What didn't work, in a kind's own words, or else in those for any companion (made.no.…).
export const refuseWith = words => (code, otherwise = 'failed', at) => (Object.hasOwn(words, code ?? '') ? say(code, words[code]) : refuseIn(code, otherwise, at));

// The place for companions of ours, and for everybody: a file for each thing, as takeIn in maker/companions.js keeps the ones from somebody.
//   format           of those files
//   thingIn(file)    the thing in a file as `files` has it, the same object for the same file
//   idOf(thing), write(companion, thing)      its id, and its file's text
//   needsRoom        whether one that comes back needs room among them, like a new one
//   others           what this place has another way than one for companions of ours
export function ourPlace(runtime, files, { format, thingIn, idOf, write, needsRoom = false, others = {} }) {
  const { all } = runtime.inspect;
  const adding = new Set();
  const of = file => { const thing = thingIn(file); return { thing, locked: file.locked, on: files.rev(idOf(thing)), kept: { into: idOf(thing), rev: file.rev } }; };   // (a damaged one is made whole again by the next change)
  const noMore = () => (new Set([...files.all(format), ...adding]).size < MOST_OF[format] ? null : say('too-many', wordsFor(format).tooMany).refused);
  // Only what can be read again is kept.
  function textOf(companion, thing) {
    const id = idOf(thing), text = write(companion, thing), { problem, locked } = readKept(text, { id });
    if (problem || locked) throw Object.assign(new Error(`The file of ${id} can't be read back: ${problem ?? 'something in it is unknown'}`), { code: problem === 'too-big' ? problem : 'failed' });
    return text;
  }
  // (noWayBack is asked before what is unfinished of it is brought back, and this right before the thing itself.)
  async function bringBack(one, ...how) {
    const refused = noMore();
    if (refused) throw Object.assign(new Error('There are as many of them as there may be.'), { code: refused.code, refused });
    return files.restore(one, ...how);
  }
  const written = async (companion, thing, on) => { const into = idOf(thing); return { kept: { into, rev: await files.save(into, textOf(companion, thing), on) } }; };
  const isIn = (companion, file) => file?.kind === format && listOf(format, file.for) === companion;
  return {
    ready: files.ready,
    isFor: id => !isMadeId(id),
    whose: () => [...new Set(files.all(format).map(one => listOf(format, files.file(one).for)))],
    canHave: id => !!all[id],
    nameOf: id => all[id].design.name,
    // (Not every page has all designs from the start.)
    async prepare(id) { if (!all[id] && runtime.getCompanions().includes(id)) await runtime.ready([id], { moves: false }); },
    // Its design as we made it: what it wears and does here can have skins and animations of somebody's own laid in.
    bare: id => runtime.baseOf(id),
    on: files.on,
    noMore,
    all: id => Object.values(files.of(id)).flat().filter(file => isIn(id, file)).map(of),
    get(id, one) { const file = files.file(one); return isIn(id, file) ? of(file) : null; },
    fileOf(id, one) { const { text, problem } = files.now(one) ?? {}; return isIn(id, files.file(one)) && !problem ? text ?? null : null; },
    isFree: one => !files.rev(one),
    isThere: one => (files.now(one)?.text ?? null) !== null,
    revOf: (id, one) => files.rev(one),
    async add(id, thing) {
      const one = idOf(thing), refused = noMore();
      if (refused) throw Object.assign(new Error('There are as many of them as there may be.'), { code: refused.code, refused });
      adding.add(one);
      try { return await written(id, thing, 0); } finally { adding.delete(one); }
    },
    change: written,
    remove: (id, one, on) => files.remove(one, on),
    restore: (id, one, rev, which) => (needsRoom ? bringBack : files.restore)(one, rev, which),
    ...(needsRoom && { noWayBack: noMore }),
    ...others,
  };
}

export function keepThings({ runtime, made, drafts, host, kind, places }) {
  const { all } = runtime.inspect, choices = choicesOf(runtime), { idOf, nameOf: nameIn, called, canHave } = kind;
  const { isApart = false } = KINDS[kind.format];             // (each is a file of its own, also for a companion somebody made)
  const refuse = refuseWith(kind.words), text = (key, vars) => t(kind.texts + key, vars), notChosen = () => say(kind.notChosen, `${kind.texts}no.${kind.notChosen}`);
  const placeOf = id => places.find(place => place.isFor(id)) ?? null;
  const get = (id, one) => placeOf(id)?.get(id, one) ?? null;
  const keyOf = (id, one) => `${id} ${one}`;

  const listeners = new Set();
  function tell(id, answer, visit) {
    for (const fn of [...listeners]) try { fn(id, answer, visit); } catch (error) { console.error(error); }
  }
  // Whatever goes wrong unexpectedly is an answer, too.
  const answering = job => async (...args) => { try { return await job(...args); } catch (error) { console.error(error); return refuse('failed'); } };
  const inLine = inLines();                                    // (one for each thing)
  const isRefused = how => !!how && Object.values(how).includes('refused');

  // ---------- what a draft is about ----------
  // a draft's id -> { for, id }: the thing it's about. One that was set apart has besides of, the thing it was about, and isTold:
  // whether whoever goes on with it has heard that
  const targets = new Map();
  // Only until the first step does the editor need a draft id. After that
  // the same work moves with every save. Opening it again takes it over.
  const opened = new Map(), owners = new WeakMap(), visits = new WeakSet();
  const ownerOfDraft = draft => owners.get(work.holding(draft));
  const visitOf = (id, one) => visits.has(one) ? (one.for === id ? one : null) : opened.get(keyOf(id, one));
  const draftIn = visit => visit?.w ? (owners.get(visit.w) === visit ? work.idOf(visit.w) : null) : visit?.draft;
  const openDraft = (id, one) => draftIn(visitOf(id, one));
  const currentId = (id, one) => targets.get(openDraft(id, one))?.id ?? (visits.has(one) ? one.id : one);
  function index(visit, one) {
    visit.ids.add(one);
    opened.set(keyOf(visit.for, one), visit);
  }
  function hold(visit) {
    visit.w ??= work.holding(visit.draft);
    if (visit.w) owners.set(visit.w, visit);
  }
  function opening(id, one, draft) {
    const visit = { for: id, id: one, draft, w: null, ids: new Set(), owes: null };
    visits.add(visit);
    index(visit, one);
    hold(visit);
    return visit;
  }
  const removed = new Map();                                   // a thing -> { rev, thing }: deleted here, for its undo
  const discarded = new Map();                                 // a thing -> { draft } for its latest discard here
  const naming = new Map();                                    // a thing -> the name it's being saved with
  const names = new Map();                                     // a thing -> what it's called, also when it isn't here any more (remember)
  let work = null;                                             // the drafts (forKind)

  const isUsed = id => places.some(place => !place.isFree(id)) || targets.has(id) || drafts.isHere?.(id) || [...targets.values()].some(one => one.id === id);
  function freeId() { for (;;) { const id = newMadeId(); if (!isUsed(id)) return id; } }
  function begin(id, one) {
    const draft = freeId();
    targets.set(draft, { for: id, id: one });
    return draft;
  }
  // A thing itself is asked for by an id that stands for it and never is one of its drafts: a draft can become one of its own
  // while something is done for the one it was about (setApart).
  const standIns = new Map();                                  // a thing -> that id
  function standIn(id, one) {
    const key = keyOf(id, one);
    if (!standIns.has(key)) standIns.set(key, begin(id, one));
    return standIns.get(key);
  }
  // Two that are about the same thing, because two windows have begun one each, or a discarded one came back beside a newer one:
  // this one is one of its own from here on, a new one with the name it had. Returns whether it is.
  function setApart(draft) {
    const { for: id, id: its } = targets.get(draft), isTwice = [...targets].some(([other, one]) => other !== draft && one.for === id && one.id === its && work.isKept(other));
    if (isTwice) {
      targets.set(draft, { for: id, id: freeId(), of: its });
      work.anew(draft);
    }
    return isTwice;
  }
  // The ids of drafts of a thing, whatever became of them: of two (each window can have begun one) the one that is open here first.
  function draftsOf(id, one) {
    const its = [...targets].filter(([, about]) => about.for === id && about.id === one).map(([draft]) => draft), mine = openDraft(id, one);
    if (its.includes(mine)) its.unshift(mine);
    return its;
  }
  // The one that is there, or null: what begins then has an id of its own, always. So whatever was taken away can come back.
  const draftOf = (id, one) => draftsOf(id, one).find(work.isKept) ?? null;
  const works = new WeakMap();                                 // a kept thing -> what a draft of it has for a source
  function workOf(id, thing) {
    if (!works.has(thing)) works.set(thing, kind.work(id, thing));
    return works.get(thing);
  }
  // "My skin", then "My skin 2" … thing: what its kind calls one that nobody has named (nameOfNew).
  function freeName(id, thing) {
    const name = kind.nameOfNew?.(thing) ?? t(kind.unnamed), taken = new Set([...placeOf(id).all(id).map(({ thing }) => nameIn(thing)), ...[...naming].filter(([key]) => key.startsWith(`${id} `)).map(([, one]) => one)]);
    if (!taken.has(name)) return name;
    let n = 2;
    while (taken.has(`${name} ${n}`)) n++;
    return `${name} ${n}`;
  }

  // What stands in the place of the companions for drafts of these things (forKind in maker/drafts.js). A thing is asked for by the id of
  // its draft. inFile: one thing after the other for each of them, and what goes wrong is an answer, also for whoever pressed.
  const inFile = (draft, job, pressed) => {
    const { for: id, id: one } = targets.get(draft), key = keyOf(id, one);
    return inLine(key, async () => {
      let answer;
      try { answer = await job(placeOf(id), id, one, key); } catch (error) {
        if (codeOf(error) !== 'changed') console.error(error);
        // (A press on “Use it” leaves the editor open, and says so.)
        const isUnsaved = pressed && (error.refused ?? error).code === 'write-failed';
        answer = error.refused && !isUnsaved ? { refused: error.refused } : refuse(codeOf(error), 'not-saved', isUnsaved ? 'made.draft.use.' : undefined);
      }
      if (pressed) pressed.refused = answer.refused ?? null;
      return answer;
    });
  };
  // onScreen: false in the answer: the draft stays.
  // thing: what was kept. its: how it's kept, when that isn't just as it was given. kept: as from add and change; the answer has it as usedIn.
  async function choose(draft, id, one, pressed, thing, { its, kept }, isNew = false) {
    pressed.how = await choices.choose(pressed.whose, pressed.number, () => kind.whenUsed(pressed.whose, thing, one, isNew));
    return { id: draft, ...(its && { source: workOf(id, its) }), ...(kept && { usedIn: kept }), ...(isRefused(pressed.how) && { onScreen: false }) };
  }
  const asUsed = (id, thing) => kind.asUsed?.(id, thing) ?? thing;
  // (How it's kept goes by the companion's design. Where that isn't loaded yet, it's loaded before anything is written.)
  const willUse = async (place, id, thing) => { if (kind.asUsed) await place.prepare(id); return asUsed(id, thing); };
  const goneBeforeUse = id => (kind.draft === 'scene' && canHave(id) === false ? refuse('gone') : null);
  const side = {
    unnamed: () => t(kind.unnamed),
    proof: source => placeOf(source.for)?.proof?.(source),
    publish: (source, pressed, record) => placeOf(source.for).publish(source, pressed, record),
    published(draft, { visit }) {
      const { start } = visit;
      if (start.id !== targets.get(draft).id) {
        targets.set(draft, { for: start.for, id: start.id });
        index(visit, start.id);
      }
      return start;
    },
    about(draft) { const { for: id = null, id: one = null } = targets.get(draft) ?? {}; return { for: id, id: one }; },
    ready: Promise.all(places.map(place => place.ready)),
    drawing(draft) {
      const { for: id, id: one } = targets.get(draft) ?? {}, now = id ? get(id, one) : null;
      return now && { name: nameIn(now.thing), source: workOf(id, now.thing), locked: now.locked, kept: now.kept };
    },
    addDrawn: (draft, { source, name, pressed }) => inFile(draft, async (place, id, one, key) => {
      if (place.get(id, one)) return refuse('changed');
      const was = kind.inWork(source), thing = await willUse(place, id, was), given = cleanName(name ?? ''), its = given && (isApart || given !== t(kind.unnamed)) ? given : freeName(id, was);
      const gone = goneBeforeUse(id);
      if (gone) return gone;
      naming.set(key, its);
      let added;
      try { added = await place.add(id, called(thing, { id: one, name: its })); } finally { naming.delete(key); }
      return choose(draft, id, one, pressed, thing, { its: thing === was ? undefined : thing, ...added }, true);
    }, pressed),
    changeDrawn: (draft, { source, name, pressed }, isIt) => inFile(draft, async (place, id, one) => {
      const was = kind.inWork(source), thing = await willUse(place, id, was);
      const { refused, ...changed } = await change(place, id, one, now => (isIt(workOf(id, now), side.asUsed(draft, source)) ? called(thing, { id: one, name: cleanName(name ?? '') || nameIn(now), ...kind.stays?.(now) }) : null), { beforeWrite: goneBeforeUse });
      return refused ? { refused } : choose(draft, id, one, pressed, thing, { its: thing === was ? undefined : thing, ...changed });
    }, pressed),
    // What it would be once it's used: a kind can keep it as another one then.
    asUsed(draft, source) {
      const { for: id } = targets.get(draft), was = kind.inWork(source), its = asUsed(id, was);
      return its === was ? source : workOf(id, its);
    },
    forDeletion(draft) {
      const { for: id, id: one } = targets.get(draft), place = placeOf(id), now = place.get(id, one);
      if (!now) return null;
      return place.removeForGood ? { without: () => place.removeForGood(id, one, now.thing) } : made.forDeletion(one, kind.format);
    },
    remove: draft => inFile(draft, async (place, id, one, key) => {
      const now = place.get(id, one), taker = takers.get(key), its = taker && place.get(id, taker.by);
      if (!now) return refuse('gone');
      // (It goes because another one takes its place. It can have changed since that was asked for, so that this one can't any more.)
      if (its && (taker.no = kind.refuses(id, its.thing, now.thing))) return taker.no;
      if (forGood.has(key) && !same(now.thing, forGood.get(key))) return refuse('changed');
      let rev;
      if (forGood.has(key) && place.removeForGood) {
        try { await place.removeForGood(id, one, now.thing); } catch (error) {
          if (codeOf(error) === 'changed') return refuse('changed');
          console.error(error);
          if (place.get(id, one)) return refuse('not-deleted');
        }
        removed.delete(key);
        return { id: draft };
      }
      try { rev = await place.remove(id, one, now.on); } catch (error) {
        if (error?.noRoom) return { ...refuse('not-deleted'), noRoom: true };
        if (codeOf(error) === 'no-undo') return { refused: error.refused };
        console.error(error);
        if (place.get(id, one)) return refuse('not-deleted');
        rev = place.revOf(id, one);                            // (somebody else has deleted it already)
      }
      removed.set(key, { rev, thing: now.thing });
      return { id: draft, rev };
    }),
    // rev: the number of the deletion; which: for one of the host's list, as that has it. When something else is there under its
    // id by now, that stays, and this one is gone.
    restore: (draft, rev, which) => inFile(draft, async (place, id, one, key) => {
      const last = removed.get(key), was = rev === undefined || last?.rev === rev ? last : null, now = () => place.get(id, one);
      const isAnother = () => !!was && !same(now().thing, was.thing);
      if (now() ? isAnother() : rev === undefined && !was) return refuse('gone');
      const isUnread = () => !now() && place.isThere(one);     // (the companion of such a one isn't known, either)
      if (!now()) try { await place.restore(id, one, rev ?? was.rev, which); } catch (error) {
        console.error(error);
        if (error.refused && !now()) return { refused: error.refused };
        if (!now() && !isUnread()) return ['too-many', 'too-much'].includes(codeOf(error)) ? refuse(codeOf(error)) : refuse({ 'not-found': 'gone', changed: 'gone' }[codeOf(error)] ?? 'not-restored');
        if (now() && isAnother()) return refuse('gone');
      }
      if (isUnread()) return say('not-shown', 'made.bin.no.not-shown');
      if (!now()) return refuse('gone');                       // (deleted again already)
      removed.delete(key);
      return { id: draft, ...await kind.whenBack?.(id, one) };
    }),
    // (What is there needs no room: only what was unfinished of it is to come back.)
    noWayBack(draft) {
      const { for: id, id: one } = targets.get(draft), place = placeOf(id);
      return (!place.get(id, one) && place.noWayBack?.()) || null;
    },
    learn(draft, source) {
      const id = listOfWork(source), { id: one } = source, had = targets.get(draft);
      if (had?.for === id && (had.of ?? had.id) === one) return;
      targets.set(draft, { for: id, id: one });
    },
    under(draft, source) {
      const one = targets.get(draft);
      if (source.by === 2 && source.plan === 'animation' && one && one.id !== source.id) return { ...source, id: one.id, play: { ...source.play, id: one.id } };
      return !one || one.id === source.id ? source : kind.work(one.for, called(kind.inWork(source), { id: one.id }));
    },
    another: draft => begin(targets.get(draft).for, freeId()),
    again: draft => begin(targets.get(draft).for, targets.get(draft).id),
    ownerOf(draft) { const one = targets.get(draft); return one ? keyOf(one.for, one.id) : null; },
    standIn: ({ for: id, id: one }) => standIn(id, one),
    // (The list can have set it apart already: whoever heard that the draft is back may have asked for that.)
    apart(draft, owner) {
      if (!setApart(draft) && targets.get(draft).of) work.anew(draft);
      const { for: id, id: one, of } = targets.get(draft);
      return keyOf(id, one) === owner ? null : of ?? null;
    },
    // (Until it's saved again the file of one that was set apart has the thing it was about, and no name when that was its name, too.)
    asNow(draft, file) {
      const one = targets.get(draft);
      return one?.of && file.source?.id === one.of ? { ...file, was: null, name: file.name ?? names.get(keyOf(one.for, one.of)) ?? null } : null;
    },
    named: answer => named(answer),
  };
  // Writes what `make` gives for the thing that is there now; once more when somebody was faster (unless it may only be tried `once`). Resolves to
  // what the place's change gives, or to why not.
  async function change(place, id, one, make, { once = false, beforeWrite } = {}) {
    for (let retried = once; ; retried = true) {
      const now = place.get(id, one);
      if (!now) return refuse('gone');
      if (now.locked) return refuse('newer');
      const next = make(now.thing);
      if (!next) return refuse('changed');
      const stopped = beforeWrite?.(id);
      if (stopped) return stopped;
      try { return await place.change(id, next, now.on); } catch (error) { if (codeOf(error) !== 'changed' || retried) throw error; }
    }
  }
  work = drafts.forKind(kind.draft, side);
  const ready = work.ready.then(() => { for (const id of places.flatMap(place => place.whose())) remember(id); });

  // An answer about a draft, with the things' ids in it. The same one always gives the same.
  const thingOf = one => targets.get(one)?.id ?? one;          // (what `apart` says it was about is a thing's already)
  const ofThing = ({ id, from }) => ({ id: thingOf(id), from: thingOf(from) });
  const answers = new WeakMap();
  function named(answer) {
    if (!targets.has(answer?.id) && !answer?.beside) return answer;
    if (!answers.has(answer)) {
      const { id: draft, from, beside, ...rest } = answer, visit = ownerOfDraft(draft);
      const its = { ...(draft && { id: thingOf(draft) }), ...rest, ...(from && { from: thingOf(from) }), ...(beside && { beside: { ...beside, ...ofThing(beside), ...(beside.others && { others: beside.others.map(ofThing) }) } }) };
      if (visit && ['kept', 'as-new'].includes(rest.became)) {
        if (visit.owes) { Object.assign(its, { became: 'as-new', ...visit.owes }); visit.owes = null; }
        visit.id = its.id;
        index(visit, its.id);
      }
      answers.set(answer, its);
    }
    return answers.get(answer);
  }
  // A refusal because there are too many unfinished ones says which there are, so that a person can choose what goes.
  const withThem = answer => (answer.refused?.code === 'too-many' ? { ...answer, refused: { ...answer.refused, unfinished: drafts.unfinished() } } : answer);

  // ---------- working on one ----------
  // What an editor needs, { id, visit, from, editor }. from: where it comes from, "draft", "kept" or "new". one: the one to go on with; null: a
  // new one begins, which has its id from here on and of which nothing is kept before the first keep. options: the kind's own.
  const open = answering(async (id, one, options) => {
    if (canHave(id) === false) return refuse('gone');
    await ready;
    await placeOf(id).prepare(id);
    const design = placeOf(id).bare(id);
    if (!design || !canHave(id)) return refuse('gone');
    if (one === null) {
      const its = freeId();
      const visit = opening(id, its, begin(id, its));
      return { id: its, visit, from: 'new', editor: kind.editor(id, design, { id: its, thing: null, name: '', visit }, options) };
    }
    if (!get(id, one) && !work.isHere(draftOf(id, one))) return refuse('gone');
    // Even just after Use, when the draft is gone, its editor can still be open.
    const mine = openDraft(id, one);
    const draft = draftOf(id, one) ?? (targets.get(mine)?.id === one ? mine : begin(id, one)), found = await work.open(draft);
    if (found.refused) return found;
    // (The companion can have been changed while the draft was waited for. What the editor gets of both is of the same moment.)
    const { id: its } = targets.get(draft), { name } = found, today = placeOf(id).bare(id);
    if (!today) return refuse('gone');
    const visit = opening(id, its, draft);
    index(visit, one);
    return { id: its, visit, from: found.from === 'draft' ? 'draft' : 'kept', editor: kind.editor(id, today, { id: its, visit, thing: called(kind.inWork(found.source), { id: its, ...(name && { name }) }), name: name ?? '' }, options) };
  });

  // The draft that is worked on under this name, with what an editor gave: { draft, source, name }, or null when
  // nobody has opened it. An editor stays with the draft it began in, whatever other drafts there are about the same thing, and
  // goes on with the ids it knows, also when the work goes on under another one by now. But one it brings itself means that the
  // companion has become another character: from here on it's a new one, and the one that is kept stays.
  function workedOn(id, one, value, name) {
    const its = idOf(value);
    let visit = visitOf(id, one), draft = draftIn(visit);
    if (!visit) {
      if (typeof one !== 'string') return null;
      draft = draftOf(id, one) ?? draftsOf(id, one).find(work.isHere) ?? (get(id, one) ? begin(id, one) : null);
      if (!draft) return null;
      visit = opening(id, one, draft);
    } else if (!draft) {
      // Discarded, deleted, or taken over by another editor here.
      if (owners.get(visit.w) === visit) owners.delete(visit.w);
      visit.w = null;
      visit.draft = draft = begin(id, freeId());
      visit.owes ??= { from: visit.id, text: text('usedAsNew') };
    }
    let { id: now } = targets.get(draft);
    if (its !== now && !visit.ids.has(its)) {
      const from = now;
      now = isMadeId(its) && !isUsed(its) ? its : freeId();
      targets.set(draft, { for: id, id: now });
      work.anew(draft);
      visit.owes ??= { from, text: text('anew', { name: placeOf(id).nameOf(id) }) };
      visit.ids.add(its);
    }
    const about = targets.get(draft), given = kind.given(value, name);
    if (about.of && !about.isTold) { visit.owes ??= { from: about.of, text: text('apart') }; about.isTold = true; }
    const place = placeOf(id), thing = called(given.thing, { id: now });
    return { draft, visit, source: place.step ? place.step(id, thing, visit) : kind.work(id, thing), name: given.name };
  }
  // value: the thing as an editor gives it, null while there is none to keep. name: "" as long as it has none. Resolves once the
  // host has it, 0.8 seconds later at the latest, or has refused it: then this page still has it, and it's tried again.
  // An open skin keeps its draft even while the drawing is gone.
  // why: what an editor says with null. The kind's word for nothing: everything is undone, so what was kept of this work goes (the thing itself
  // stays, when there is one), and the next step is kept as before. (With kind.onlyBegun not a draft that was there when it was opened.)
  // 'opening' restores the draft from when the editor opened, or clears it if there was none.
  // Any other null changes nothing. With a value it says only why that can't be shown now, and the value is kept.
  const keep = answering(async (id, one, value, name, why) => {
    if (canHave(id) === false && !(isMadeId(id) && visitOf(id, one))) return refuse('gone');
    if (!value) {
      const opening = why === 'opening';
      const draft = opening || why === kind.nothing ? openDraft(id, one) : null;
      return draft && work.isHere(draft) && (opening || !(kind.onlyBegun && work.isEarlier(draft))) ? withThem(named(await work.undone(draft, opening))) : { id: visits.has(one) ? one.id : one, became: 'empty' };
    }
    const its = workedOn(id, one, value, name);
    if (!its) return refuse('gone');
    const saving = work.keep(its.draft, its.source, its.name);
    hold(its.visit);
    return withThem(named(await saving));
  });
  // In this order: the draft is kept as it is now, the thing is saved, it's chosen, and then that draft goes (use in
  // maker/drafts.js). Whatever fails, it stays. Resolves to { answer, how }: how is what became of the choice, null when it didn't come to
  // that. What the answer says of that is the kind's. whose: the companion it's chosen for, when that isn't the one it's named by.
  async function use(id, one, value, name, whose = id, draft) {
    const pressed = { whose, number: choices.press(whose), how: null, refused: null }, its = workedOn(id, one, value, name);
    if (!its) return { answer: refuse('gone'), how: null };
    pressed.visit = its.visit;
    const first = its.visit.owes, saving = work.use(its.draft, { source: its.source, name: its.name, pressed }, draft);
    hold(its.visit);
    const { onScreen, unsaved, ...answer } = named(await saving);
    if (answer.refused) return { answer: pressed.refused ? { ...answer, refused: pressed.refused } : withThem(answer), how: null };
    if (answer.destination) {
      const { destination, ...rest } = answer;
      return { answer: { ...rest, id: destination, ...(first && { became: 'as-new', ...first }) }, how: null };
    }
    if (!first && answer.id === its.source.id) { answer.became = 'kept'; delete answer.from; delete answer.text; }   // (only the draft has another id: `again`)
    const isOther = answer.became === 'as-new' && answer.text === t('made.draft.usedAsNew');
    return { answer: { ...answer, ...(answer.became === 'kept' && first && { became: 'as-new', ...first }), ...(isOther && { text: text('usedAsNew') }), ...(isRefused(pressed.how) && notChosen()) }, how: pressed.how };
  }

  // ---------- the ones that are kept ----------
  // Another name, also for one that was never used. (A name nothing is left of changes nothing.) The one that was typed last
  // counts, so unfinished changes that have a name of their own get it too, after the thing. When only that can't be saved the
  // answer has both, the id and refused, and it's tried again like any step.
  const rename = answering(async (id, one, typed, { history = false, undo } = {}) => {
    await ready;
    const name = cleanName(typed ?? ''), draft = draftOf(id, one);
    const before = work.isHere(draft) ? await work.read(draft) : refuse('gone');   // (after what was asked for it so far: a "Use it" gives the thing its name)
    if (!get(id, one) && before.refused) return before;
    const keptName = () => get(id, one) && nameIn(get(id, one).thing);
    const unfinished = () => work.all({ every: true }).find(other => other.id === draft);
    const was = keptName(), begun = unfinished()?.name;
    const to = undo ? (undo.kept?.from === was ? undo.kept?.to : was) : name;
    const next = undo ? (undo.draft === draft && undo.begun?.from === begun ? undo.begun?.to : begun) : name;
    if (to && was && to !== was) {
      const { refused } = await inLine(keyOf(id, one), async () => {
        try { return await change(placeOf(id), id, one, now => undo && nameIn(now) !== was ? null : called(now, { name: to })); } catch (error) { console.error(error); return error.refused ? { refused: error.refused } : refuse(codeOf(error), 'not-saved'); }
      });
      if (refused) return { refused };
    }
    // A draft without a name of its own follows the finished one, even one begun after the rename.
    const back = { draft };
    if (to && was && to !== was) back.kept = { from: to, to: was };
    if (begun !== undefined && next !== begun) back.begun = { from: next, to: begun };
    const result = answer => !history || answer.refused ? answer : { ...answer, reverse: {
      undo: back,
      untouched: () => (back.kept && keptName() === back.kept.from) || (back.begun && draftOf(id, one) === draft && unfinished()?.name === back.begun.from),
    } };
    const its = unfinished();
    if (!its || next === undefined || its.name === next || (!undo && !name)) return result({ id: one });
    const found = await work.read(draft);
    if (found.refused) return { ...(get(id, one) && { id: one }), ...found };
    if (undo && (found.from !== 'draft' || (found.name !== begun && found.name !== to))) return result({ id: one });
    const kept = work.rename(draft, found, next ?? '');
    work.flush();
    const answer = named(await kept);
    return result(get(id, one) ? { id: one, ...(answer.refused && { refused: answer.refused }) } : answer);
  });
  // A press that changes something on the one that is kept, as it is when it's its turn: make(thing, on) gives the next one, the same one when there is
  // nothing to do, or null when it isn't the one any more that was pressed on. When somebody else is faster, nothing is written over that.
  const press = answering(async (id, one, make) => {
    await ready;
    return inLine(keyOf(id, one), async () => {
      const now = get(id, one), next = now && !now.locked && make(now.thing, now.on);
      if (next && next === now.thing) return { id: one };
      try {
        const { refused } = await change(placeOf(id), id, one, () => next, { once: true });
        return refused ? { refused } : { id: one };
      } catch (error) {
        if (codeOf(error) !== 'changed') console.error(error);
        return error.refused ? { refused: error.refused } : refuse(codeOf(error), 'not-saved');
      }
    });
  });
  // It goes with its unfinished changes, as a companion does. What is chosen stays as it is: the companion does without it
  // until it's back. rev: the number of the deletion, for its Undo.
  const takeAway = async (id, one) => (get(id, one) ? named(await work.remove(draftOf(id, one) ?? standIn(id, one))) : refuse('gone'));
  // Changes in a drawing queue with the page's other presses. The host
  // has no file for the animation itself, so its Undo needs the page edit.
  function removeAnimation(id, one, shown, permanent = false) {
    if (shown !== undefined && (!shown || typeof shown !== 'object')) return refuse('changed');
    const place = placeOf(id);
    const setAside = host.drafts.deleted && ((source, draft) => work.setAside(source, draft, permanent));
    return place.change(id, { action: 'remove', one, setAside, permanent }, shown);
  }
  const remove = answering(async (id, one, shown) => {
    if (placeOf(id)?.publish) {
      const seen = made.drawing(id)?.source;
      const answer = await removeAnimation(id, one, shown);
      if (answer.refused?.code === 'no-undo') answer.forGood = () => removeForGood(id, one, { seen, ...shown });
      return answer;
    }
    await ready;
    const gone = await takeAway(id, one);
    if (gone.id) swaps.delete(keyOf(id, one));
    return gone;
  });
  // (The same way, but for the last step. What was unfinished of it is among the deleted ones all the same.) was: what there was of it when somebody
  // was asked (asItIs), without it what there is now. With anything else there by now, or by the time it's written, nothing is deleted: "changed".
  const forGood = new Map();                                   // a thing that is being deleted for good -> what it is
  const removeForGood = answering(async (id, one, was) => {
    if (placeOf(id)?.publish) {
      if (was?.thing && !same(asItIs(id, one), was)) return refuse('changed');
      return removeAnimation(id, one, was, true);
    }
    await ready;
    const key = keyOf(id, one), now = asItIs(id, one);
    if (!now?.thing) return refuse('gone');
    if (was && !same(now, was)) return refuse('changed');
    forGood.set(key, now.thing);
    try { return await takeAway(id, one); } finally { forGood.delete(key); swaps.delete(key); }
  });
  const restore = answering(async (id, one, rev) => {
    if (!placeOf(id)) return refuse('gone');
    if (placeOf(id).publish) return placeOf(id).change(id, { action: 'restore', undo: rev ?? one, hasDraft: item => unfinishedOf(id).has(item) });
    await ready;
    const key = keyOf(id, one), swap = swaps.get(key), wasReplaced = !!swap && swap.on === placeOf(id).revOf(id, one) && (rev === undefined || rev === swap.rev);
    const back = await work.restore(standIn(id, one), rev);
    if (back.refused || !wasReplaced) return named(back);
    // It was replaced: it's chosen again where what that put in its place still is.
    const how = await choices.choose(id, null, () => [...swap.slots].filter(([slot, { by, number }]) => choices.valueOf(id, slot) === by && (number === null || choices.numberOf(id, slot) === number)).map(([slot]) => [slot, one]));
    const isNot = isRefused(how) && !Object.values(how).includes('later');
    if (isNot) swaps.set(key, { ...swap, on: placeOf(id).revOf(id, one) }); else swaps.delete(key);   // (asked again, it tries that again)
    return { ...named(back), ...(isNot && notChosen()) };
  });
  // Another one takes the place of this one: a file from somebody, taken in beside it (takeIn in maker/companions.js). First comes whatever
  // was asked for the old one before, such as a "Use it" that is still being saved. The new one is there and fits, then it's chosen wherever
  // the old one was, and only when that is saved the old one is deleted. The old one can be chosen until it's gone, so then the new one is
  // chosen there, too. When the old one was used for something else meanwhile, in which the new one can't take its place, it stays.
  // Where it stops everything before that stays, and the answer says so: { id, rev } of the new one, rev for `restore` of the old.
  //
  // What such ones have taken over, for that: the old one -> { slots, rev, on }. slots: a slot (choices.js) in which the old one was -> { by,
  // number }: what came in its place, and the number of that choice (null: the slot has none). It's there from the moment that is saved. rev: the number of the deletion,
  // once there was one. on: that of the last change of the old one this has made. With another one it came back some other way since, or was
  // deleted again, and nothing here is about that.
  const swaps = new Map();
  const takers = new Map();                                    // a thing that is being deleted for another one -> { by, no }: that one, and why it can't take the place any more
  const replace = answering(async (id, old, by, pressed = null) => {
    if (canHave(id) === false) return refuse('gone');
    const since = pressed ?? choices.press(id);
    await ready;
    await work.settled(draftOf(id, old) ?? standIn(id, old));
    const place = placeOf(id), key = keyOf(id, old), was = get(id, old), is = get(id, by);
    if (!was || !is || old === by) return refuse('gone');
    const no = kind.refuses(id, is.thing, was.thing);
    if (no) return no;
    // (After a deletion that was refused this goes on with what is swapped already.)
    let swap = swaps.get(key);
    if (swap && swap.on !== undefined && swap.on !== place.revOf(id, old)) swap = null;
    // Wherever the old one is chosen now, the new one is from here on. Resolves to what became of that, null when there was nothing to do.
    async function takeOver(isAsked = () => true) {
      let asked = [];
      const how = await choices.choose(id, null, () => (asked = isAsked() ? kind.inPlaceOf(id, old, by, since) : []));
      const taken = asked.filter(([slot, value]) => value === by && how?.[slot] === 'saved').map(([slot]) => [slot, { by, number: choices.numberOf(id, slot) }]);
      if (taken.length) swaps.set(key, swap = { ...swap, slots: new Map([...swap?.slots ?? [], ...taken]) });
      return how;
    }
    // ("later": somebody has chosen something else since. What became of the other slots still counts.)
    const isNot = how => isRefused(how) && !Object.values(how).includes('later');
    for (let tries = 1, how; how !== null; tries++) {          // (until the old one is chosen nowhere: somebody can choose it again meanwhile)
      how = tries > 4 ? { any: 'refused' } : await takeOver();
      if (isNot(how)) return { id: by, ...say(kind.notChosen, `${kind.texts}no.not-replaced`, { name: nameIn(was.thing) }) };
    }
    if (!get(id, by)) return refuse('gone');                   // (somebody has deleted the new one meanwhile: the old one stays)
    const taker = { by, no: null };
    takers.set(key, taker);
    let gone;
    try { gone = await takeAway(id, old); } finally { if (takers.get(key) === taker) takers.delete(key); }
    if (taker.no) return { id: by, ...taker.no };
    if (gone.refused && get(id, old)) return { id: by, refused: { code: gone.refused.code, text: sentences(t('made.take.notReplaced', { name: nameIn(was.thing) }), gone.refused.text) } };
    const rev = gone.rev ?? place.revOf(id, old);              // (somebody else has deleted it already)
    if (swap) swaps.set(key, { ...swap, rev, on: rev });
    swap = { ...swap, rev, on: rev };
    // (Once more: whoever chose the old one while it was being deleted comes before this in the line, and from now on nobody can. When that can't be
    // saved, the new one is only kept, and the old one still chosen.)
    const isLost = isNot(await takeOver(() => !get(id, old) && !!get(id, by)));
    return { id: by, rev, ...(isLost && notChosen()) };
  });

  // ---------- the unfinished ones ----------
  // Takes away what is unfinished of it: all of a new one, only the changes of one that is kept.
  const discard = answering(async (id, one) => {
    await ready;
    const draft = draftOf(id, one);
    if (!work.isHere(draft)) return refuse('gone');
    const answer = await work.discard(draft);
    if (answer.id) discarded.set(keyOf(id, one), { draft });
    return named(answer);
  });
  const undoDiscard = answering(async (id, one) => {
    const key = keyOf(id, one), draft = discarded.get(key)?.draft;
    if (!draft) return refuse('gone');
    const answer = await work.undoDiscard(draft);
    if (!answer.refused) discarded.delete(key);
    return named(answer);
  });
  // What isn't kept yet, [{ for, id, name, text }]; text: why, when it was refused.
  const unsent = () => work.unsent().map(({ id: draft, text: why }) => { const { for: whose, id } = targets.get(draft); return { for: whose, id, name: work.all().find(one => one.id === draft)?.name ?? null, text: why }; });

  // ---------- for a list ----------
  function remember(id) { for (const { thing } of placeOf(id)?.all(id) ?? []) names.set(keyOf(id, idOf(thing)), nameIn(thing)); }
  // For one that is chosen and isn't here: the host is asked, too, whether it was deleted.
  const asked = new Set();
  function nameOf(id, one) {
    const key = keyOf(id, one);
    if (!names.has(key) && !asked.has(key)) {
      asked.add(key);
      Promise.resolve().then(() => made.deleted?.()).then(list => {
        const row = list?.rows.find(other => other.kind === kind.format && other.for === id && other.id === one && other.name);
        if (row && !names.has(key)) { names.set(key, row.name); tell(id); }
      }).catch(error => console.error(error));
    }
    return names.get(key) ?? null;
  }
  // The unfinished ones of a companion by the ids they have as things: a Map id -> { name, locked, source }.
  function unfinishedOf(id) {
    const its = new Map();
    for (const draft of work.all()) if (targets.get(draft.id)?.for === id) {
      const { id: one } = targets.get(draft.id), other = its.get(one);
      // (Two about the same thing: the one that is open here stays with it.)
      if (other && setApart(draftOf(id, one) === draft.id ? other.id : draft.id)) its.set(targets.get(other.id).id, other);
      its.set(targets.get(draft.id).id, draft);
    }
    return its;
  }

  // What there is of one now, the thing and what is unfinished of it, with their names, or null when it isn't here: for whoever has to know later
  // whether it's still just that.
  function asItIs(id, one) {
    if (visits.has(one)) one = currentId(id, one);
    const thing = get(id, one)?.thing ?? null, its = unfinishedOf(id).get(one);
    return thing || its ? { thing, unfinished: its ? { name: its.name, source: its.source } : null } : null;
  }

  // The companions that have something in their list (list: a kind's, whose parts are lists, or one thing or null): what is kept, what is only
  // begun, and what is chosen and isn't here. isChosen(companion): whether something is chosen that somebody made. In no order.
  const whose = (list, isChosen) => [...new Set([...places.flatMap(place => place.whose()), ...work.all().map(({ id }) => targets.get(id)?.for), ...Object.keys(all).filter(isChosen)])]
    .filter(id => id && Object.values(list(id)).some(part => (Array.isArray(part) ? part.length : part)));

  // ---------- as a file ----------
  // Why this one can't be saved as a file of its own, or null. Those of a companion somebody made are in that one's file, and nobody is asked for
  // one by the id they have in there: it can be the id of another file (a companion that came from somebody brings its own).
  function noFile(id, one) {
    if (isShut(kind.format)) return refuseIn('newer', 'newer', 'made.save.no.');
    // (A drawing that was never used can have some, too, that came with it.)
    const theirs = isMadeId(id) && !isApart ? drafts.holding(id) ?? drafts.all({ every: true }).find(its => its.id === id) : null, unfinished = name => say('unfinished', `${kind.texts}no.unfinished`, { name });
    if ([...theirs?.source?.skins ?? [], ...theirs?.source?.plays ?? []].some(its => its.id === one)) {
      if (theirs.source.icon || made.isFromIcon(id)) return refuseIn('icon', 'icon', 'made.save.no.');
      return theirs.new ? unfinished(theirs.name ?? t('made.myDrawing')) : say('in-companion', 'made.save.no.in-companion', { name: theirs.name });
    }
    if (canHave(id) === false && !isApart) return refuse('gone');
    if (get(id, one)) return placeOf(id).fileOf(id, one) === null ? refuseIn('newer', 'newer', 'made.save.no.') : null;
    const draft = unfinishedOf(id).get(one);
    return draft ? unfinished(draft.name ?? t(kind.unnamed)) : refuse('gone');
  }
  const canSave = (id, one) => !noFile(id, one);
  // As saveFile in maker/companions.js: exactly what is kept, without what is unfinished of it, and after what was asked for it before.
  const saveFile = answering(async (id, one) => {
    await ready;
    const draft = draftOf(id, one) ?? (get(id, one) ? standIn(id, one) : null);
    if (draft) await work.settled(draft);
    return saveAs(host, await inLine(keyOf(id, one), () => noFile(id, one) ?? { id: one, text: placeOf(id).fileOf(id, one), file: fileNameFor(kind.format, nameIn(get(id, one).thing)) }));
  });

  const ends = [
    ...places.map(place => place.on(id => { remember(id); tell(id); })),
    work.on((draft, answer) => {
      const one = targets.get(draft);
      if (one) tell(one.for, answer && withThem(named(answer)), answer && ownerOfDraft(draft));
    }),
    runtime.on('change', ({ type, id, ids = [id] }) => { if (kind.hears.includes(type)) for (const one of ids) tell(one); }),
  ];
  runtime.on('destroy', () => { for (const end of ends) end?.(); });

  return {
    ready, placeOf, get, visitOf, currentId, answering, refuse, notChosen, choices,
    open, keep, use, press, rename, remove, removeForGood, restore, replace, discard, undoDiscard, unfinished: () => drafts.unfinished(), unsent, nameOf, unfinishedOf, asItIs,
    whose, canSave, saveFile, discarded: (id, one) => discarded.get(keyOf(id, one)),
    // Sends all that isn't kept yet now, as in maker/drafts.js (whose own flush does it too).
    flush: async options => { await work.flush(options); return unsent(); },
    // fn(companion, answer, visit) hears of every change. A step brings its answer and the visit that sent it.
    on(fn) { listeners.add(fn); return () => listeners.delete(fn); },
  };
}
