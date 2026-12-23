// A person's own companions, for the menu: made from a skin's file, changed, deleted and brought back. No page
// in here. The host keeps their files, the runtime shows them (runtime/made.js has both sides).
//
//   const made = createMade({ runtime, host });
//   const answer = await made.addSkin(bytes, 'nova.png');
//   if (answer.id) ...                 // it's kept and here. onScreen: whether it's on screen now; unsaved: it is, but
//                                      // that couldn't be saved, so it may be gone after a restart
//   else if (answer.unsure) ...        // ask, then addSkin(bytes, fileName, { confirmed: true })
//   else answer.refused.text           // { code, text }: what is wrong and what to do now
//                                      // (bytes null: the file couldn't be read)
//
// One that somebody colored comes here through maker/drafts.js, which keeps the drawing until it's used: addDrawn and
// changeDrawn are for that.
//
// A companion, a skin or an animation that somebody hands on as a file comes in with takeIn(text), below. Nothing that is
// here gives way to it unless the person says so.
//
// Everything asked for one companion happens one after the other, in the order it was asked for. So nothing is
// saved for one after its delete, until it's brought back. Somebody else (another window or tab) may change the same
// one meanwhile: then the host refuses, and the person's change is made again on what is kept by then.
import { bindMade, MOST_OF } from '../runtime/made.js';
import { cleanName, newMadeId, readKept, readMade, THING, withId, writeMade } from '../engine/made-file.js';
import { same } from '../engine/made-source.js';
import { STRINGS, t } from '../ui/strings.js';
import { MAX_BYTES } from './skin/file.js';
import { openSkin, skinBytes } from './skin/index.js';

const GROUP = 'Yours';
const isDrawn = design => design.plan === undefined;           // not made from a player skin (engine/made-file.js)

// What didn't work, in words for a person: those for where it happened (ui/strings.js: `words` and the code), or else
// those for any companion (made.no.<code>). One that has neither: `otherwise`.
export function refuse(code, otherwise = 'failed', words = 'made.no.') {
  const at = one => [words + one, `made.no.${one}`].find(key => Object.hasOwn(STRINGS, key)), c = at(code) ? code : otherwise;
  return { refused: { code: c, text: t(at(c)) } };
}
const codeOf = error => error?.code;
// The same about a file from somebody. (The host has room for so many files of every kind together, and for so much.)
const refuseFile = (code, otherwise) => (code === 'too-many' || code === 'too-much' ? { refused: { code, text: t('made.take.no.no-room') } } : refuse(code, otherwise, 'made.take.no.'));
const TOO_MANY = { companion: 'made.no.too-many', 'companion-skin': 'made.take.no.too-many-skins', 'companion-animation': 'made.take.no.too-many-animations' };

// ---------- a name from a file's ----------
// Words that say nothing about who it is, and codes: "skin (2).png", "download.png", "8f3a…c1.png".
const PLAIN = /^((my|new|old|minecraft|player|skins?|textures?|downloads?|downloaded|images?|img|pictures?|photos?|pics?|png|files?|untitled|unnamed|copy)\d*|\d+(x\d+)?)$/iu;
const isCode = word => /^(?=.*\d)[0-9a-f]{8,}$/i.test(word) || /^[0-9a-f]{16,}$/i.test(word)
  || (word.length >= 16 && /^[\w+=]+$/.test(word) && (word.match(/\d(?=[a-z])|[a-z](?=\d)/gi) || []).length >= 3);
// "" when the file's name isn't one for a companion.
export function nameFromFile(fileName) {
  const text = String(fileName ?? '').normalize('NFC').replace(/(\.(png|jpe?g|gif|webp))+$/i, '').replace(/\s*\(\d+\)\s*$/, '');
  const name = cleanName(text.replace(/[_-]+/g, ' ')), words = name.split(' ');
  const oneCode = !/[\s_]/.test(text) && isCode(text.replaceAll('-', ''));   // (a UUID has dashes)
  return oneCode || !/[\p{L}\p{N}\p{S}]/u.test(name) || words.every(word => PLAIN.test(word) || isCode(word)) ? '' : name;
}

export function createMade({ runtime, host }) {
  const files = bindMade(runtime, host), { all } = runtime.inspect;
  const coming = new Map();                                    // id -> { kind, name }: being added, so they count already
  const deleted = new Map();                                   // id -> { text, wasOn }: what it was, and whether it was on screen, for an undo
  const seen = new Map();                                      // id -> { text, notes }: what its picture said (openSkin), for that file
  const listeners = new Set(), turns = new Map();

  // One thing after the other for each companion. Whatever goes wrong unexpectedly is an answer too.
  function inTurn(id, job) {
    const turn = (turns.get(id) ?? files.ready).then(job).catch(error => { console.error(error); return refuse('failed'); });
    turns.set(id, turn);
    turn.then(() => { if (turns.get(id) === turn) turns.delete(id); });
    return turn;
  }
  const isOnScreen = id => runtime.getOptions().companions.includes(id);
  // A person put it on screen: also when an error took it off since (runtime/README.md: When one fails).
  function belongsOnScreen(id) {
    try { return isOnScreen(id) || !!JSON.parse(runtime.getPreference('onScreen', 'null'))?.includes(id); } catch { return false; }
  }
  // Resolves to whether it's on screen then: as asked, unless the host answers that somebody else has changed it since.
  // Rejects when it isn't kept, or when the runtime doesn't do it (one that stopped too often stays off).
  async function putOnScreen(id, on) {
    const answer = await host.setOnScreen(id, on), now = typeof answer === 'boolean' ? answer : on;
    if (isOnScreen(id) !== now) await runtime.setOnScreen(id, now);   // (an error may have taken it off: a person's choice brings it back)
    if (isOnScreen(id) !== now) throw Object.assign(new Error(`${id} isn't ${now ? 'on' : 'off'} the screen`), { code: 'not-shown' });
    return now;
  }
  // Resolves to what is so then, { onScreen, unsaved }: a host that can't save it may have put it there all the same.
  const tryOnScreen = id => putOnScreen(id, true).then(onScreen => ({ onScreen }), error => {
    console.error(error);
    return isOnScreen(id) ? { onScreen: true, unsaved: true } : { onScreen: false };
  });

  // The file's text for an opened skin, read back: only what can be read again is kept.
  function textOf(id, name, { design, source }) {
    const text = writeMade({ design: { ...design, id, name, group: GROUP }, source });
    const read = readMade(text, { id, source: true });
    if (read.problem || read.locked || (source && !read.source)) throw new Error(`The file of ${id} can't be read back: ${read.problem ?? 'its source'}`);
    return { text, design: read.design };
  }

  async function addSkin(bytes, fileName, { confirmed = false } = {}) {
    await files.ready;
    if (!bytes) return refuse('unreadable');
    try {
      const opened = await openSkin(bytes, { confirmed });
      if (opened.unsure) return opened;
      if (opened.refused) return refuse(opened.refused.code);
      return await add(newMadeId(), nameFromFile(fileName) || freeName(t('made.mySkin')), opened);
    } catch (error) {
      console.error(error);
      return refuse('failed');
    }
  }
  // How many of a kind there are, as far as this page knows.
  const count = kind => new Set([...files.all(kind), ...[...coming].filter(([, one]) => one.kind === kind).map(([id]) => id)]).size;
  // A new one, { design, source, notes }: kept, and put on screen.
  async function add(id, name, opened) {
    try {
      if (count('companion') >= MOST_OF.companion) return refuse('too-many');
      coming.set(id, { kind: 'companion', name });
      const { text, design } = textOf(id, name, opened);
      seen.set(id, { text, notes: opened.notes });
      try { return await bring(id, design, text, 0); } catch (error) {
        console.error(error);
        return refuse(codeOf(error), 'not-saved');
      }
    } finally { coming.delete(id); }
  }
  // Keeps this text under an id that no companion has, saved on the change `on`. With a design it is a companion: that
  // is shown first, then kept, and then on screen. Rejects as the host does: then nothing is there that wasn't.
  async function bring(id, design, text, on) {
    if (design && !await files.put(id, design).catch(error => { console.error(error); return false; })) return refuse('not-shown');
    try { await files.save(id, text, on); } catch (error) {
      if (design && !files.kept(id)) await files.put(id, null);
      throw error;
    }
    if (design ? !files.kept(id) : files.now(id).text === null) return refuse('gone');   // deleted elsewhere already
    if (!design) return { id };
    return files.shown(id) ? { id, ...await tryOnScreen(id) } : refuse('not-shown');
  }
  // "My skin", then "My skin 2" …
  function freeName(name) {
    const taken = new Set([...files.all().map(id => files.kept(id).design.name), ...[...coming.values()].filter(({ kind }) => kind === 'companion').map(one => one.name)]);
    if (!taken.has(name)) return name;
    let n = 2;
    while (taken.has(`${name} ${n}`)) n++;
    return `${name} ${n}`;
  }

  // Makes one anew: `remake` gets its file as it's kept and gives { name, design, source, notes }, or an answer. With
  // sure: true the host confirms it also when nothing is new.
  function again(id, remake) {
    return inTurn(id, async () => {
      for (let retried = false; ; retried = true) {
        const was = files.kept(id);
        if (!was) return refuse('gone');
        if (was.locked) return refuse('newer');
        const { rev: on, problem } = files.now(id);            // (a damaged file is written again, from the one before it: runtime/made.js)
        const next = await remake(was);
        if (!next.design) return next;
        const { text } = textOf(id, next.name, next), saw = seen.get(id);
        seen.set(id, { text, notes: next.notes ?? saw?.notes ?? null });
        if (text === was.text && !problem && !next.sure) return { id };
        try {
          const answer = await instead(id, was, text, on);
          if (answer.refused && !answer.kept) seen.set(id, saw);
          return answer;
        } catch (error) {
          seen.set(id, saw);
          if (codeOf(error) === 'changed' && !retried) continue;   // somebody was faster: once more, on what is kept now
          console.error(error);
          return refuse(codeOf(error), 'not-saved');
        }
      }
    });
  }
  // Keeps this text in the place of the companion that `was` there, saved on the change `on`; then it's shown. When it
  // can't be shown, the file it had is kept again, unless somebody has changed it since; kept: 'new' in the answer when
  // that didn't work either. One that an error took off the screen gets another try. Rejects as the host does: then
  // nothing was changed.
  async function instead(id, was, text, on) {
    let failed = false, rev;
    const off = runtime.on('change', change => { if (change.type === 'failed' && change.id === id && files.kept(id)?.text === text) failed = true; });
    try { rev = await files.save(id, text, on); } finally { off(); }
    let works = files.rev(id) !== rev || (files.shown(id) && !failed);
    if (!works) {
      try { await files.save(id, was.text, rev); } catch (error) {
        if (codeOf(error) !== 'changed') { console.error(error); return { ...refuse('half'), kept: 'new' }; }
        works = true;
      }
    }
    if (!files.kept(id)) return refuse('gone');
    if (belongsOnScreen(id) && !isOnScreen(id)) await tryOnScreen(id);
    return works ? { id } : refuse('not-shown');
  }
  // what: { name, eyes, arms }, each only when it changes (eyes and arms as in openSkin). A name nothing is left
  // of (cleanName) changes nothing.
  function change(id, what) {
    return again(id, async ({ design, source }) => {
      const name = cleanName(what.name ?? '') || design.name;
      if (what.eyes === undefined && what.arms === undefined) return { name, design, source };
      if (isDrawn(design)) return refuse('failed');            // (there is no skin to look at)
      if (!source) return refuse('no-picture');
      const opened = await openSkin(skinBytes(source), { eyes: what.eyes ?? source.eyes, arms: what.arms ?? source.arms, confirmed: true });
      return opened.design ? { name, ...opened } : refuse('no-picture');
    });
  }
  // Another file for the same companion. Where the eyes were and how wide the arms belonged to the old picture.
  // on: the { source, rev } the person had before them when they chose the file (get), by default what is kept now. It
  // takes the place of that picture and of no other one: refused with "changed" when another is kept by then.
  function useFile(id, bytes, { confirmed = false, on = files.kept(id) } = {}) {
    return again(id, async ({ design, source, rev }) => {
      if (!on || !(on.source ? source && same(source, on.source) : rev === on.rev)) return refuse('changed');
      if (isDrawn(design)) return refuse('failed');            // (a skin would take the place of the whole drawing)
      if (!bytes) return refuse('unreadable');
      const opened = await openSkin(bytes, { confirmed });
      return opened.design ? { name: design.name, ...opened } : opened.unsure ? opened : refuse(opened.refused.code);
    });
  }

  // ---------- drawings (engine/made-source.js, with the design maker/plans/free.js built of it) ----------
  // As a new companion with this id. Refused with "changed" when there is one with it by now.
  const addDrawn = (id, { design, source, name = null }) => inTurn(id, () => (files.kept(id) ? refuse('changed')
    : add(id, cleanName(name ?? '') || freeName(t('made.myDrawing')), { design, source, notes: null })));
  // For one that is a drawing already, if what is kept `fits` (it gets that source); else refused with "changed".
  // name null: the one it has.
  const changeDrawn = (id, { design, source, name = null }, fits) => again(id, now => (isDrawn(now.design) && now.source && fits(now.source)
    ? { name: cleanName(name ?? '') || now.design.name, design, source, sure: true } : refuse('changed')));
  // { name, source, locked } of any of them, or null when it isn't one; source null: it's no drawing, or none that can be used.
  function drawing(id) {
    const now = files.kept(id);
    return now && { name: now.design.name, source: isDrawn(now.design) ? now.source : null, locked: now.locked };
  }

  // ---------- files from somebody ----------
  // text: a companion's, a skin's or an animation's (readKept in engine/made-file.js). It's kept to the letter, under the
  // id in it. Resolves to one of these:
  //   { id, kind }                             it's kept; a companion is on screen too, as addSkin answers: { onScreen, unsaved }
  //   { id, kind, same: true }                 it's there already, with the very same text
  //   { ask, id, kind, name, was, on }         something else has its id, and nothing was done. ask: "replace" (that, or
  //                                            keep both), or "both" (only that: what is there has something in it that
  //                                            this version can't see). kind, name: of what is in the file. was: the
  //                                            { kind, name } of what is there, null when that isn't known
  //   { refused: { code, text } }              it can't be used, or couldn't be kept
  // Once the person has answered, takeIn(text, { how, on }) with the same text:
  //   how: 'replace', on (from the question)   in the place of what they were asked about; "changed" when that isn't the newest any more
  //   how: 'both'                              under a new id, and otherwise as it is
  // Skins and animations are only kept: nobody puts them on or plays them because of this.
  async function takeIn(text, { how, on } = {}) {
    const { kind, problem, ...file } = readKept(text);
    if (problem) return problem === 'newer' ? { refused: { code: problem, text: t('made.problemNewer') } } : refuseFile(problem);
    const { id } = file[THING[kind]];
    if (how !== 'both') return inTurn(id, () => takeOne(id, text, { how, on }));
    const own = newMadeId();
    return inTurn(own, () => takeOne(own, withId(text, own), { how }));
  }
  async function takeOne(id, text, { how, on }) {
    const file = readKept(text, { id }), { kind, design } = file, { name } = file[THING[kind]];
    for (let tries = 1; ; tries++) {
      // What the host has under this id, and what of it can be used here (runtime/made.js).
      const now = files.now(id), there = files.file(id), rev = files.rev(id);
      const was = design && files.kept(id), isClosed = there?.locked || (!!now?.problem && now.problem !== 'damaged');
      const question = ask => ({ ask, id, kind, name, was: there && { kind: there.kind, name: there[THING[there.kind]].name }, on: rev });
      if (how === 'replace' && rev !== on) return refuse('changed');
      if (now?.text === text) return { id, kind, same: true };
      if (how === 'replace' && isClosed) return refuse('newer');
      if (how !== 'replace' && now && now.text !== null) return question(isClosed ? 'both' : 'replace');
      if (there?.kind !== kind && count(kind) >= MOST_OF[kind]) return { refused: { code: 'too-many', text: t(TOO_MANY[kind]) } };
      coming.set(id, { kind, name });
      try {
        const answer = await (was ? instead(id, was, text, rev) : bring(id, design, text, rev));
        return answer.refused ? refuseFile(answer.refused.code) : { ...answer, kind, ...(was && await tryOnScreen(id)) };
      } catch (error) {
        // Something is there that this page hadn't heard of: then the person is asked about that.
        if (!how && codeOf(error) === 'newer') return question('both');
        if (!how && codeOf(error) === 'changed' && tries < 3) continue;
        console.error(error);
        return refuseFile(codeOf(error), 'not-saved');
      } finally { coming.delete(id); }
    }
  }

  // (When it's refused, what is kept says how it is: somebody else may have done it already, or something else has its
  // place, which isn't deleted.) rev: the number of the deletion, for its Undo.
  function remove(id) {
    return inTurn(id, async () => {
      if (!files.kept(id)) return refuse('gone');
      const wasOn = belongsOnScreen(id), { text } = files.now(id);
      let rev;
      try { rev = await files.remove(id); } catch (error) {
        console.error(error);
        if (files.kept(id)) return refuse('not-deleted');
        if (files.now(id).text !== null) return refuse('gone');
        rev = files.rev(id);
      }
      deleted.set(id, { text, wasOn });
      return { id, rev };
    });
  }
  // As it was when it was deleted, on screen too if it was. (Its look and its switches are the runtime's settings,
  // which stay.) rev: the one `remove` gave. When something else has its id by now, it's gone, and that stays as it is.
  // When somebody else has brought it back already, that is what was asked for.
  function restore(id, rev) {
    return inTurn(id, async () => {
      // (One that is here and wasn't deleted here, or is back since: that is it.)
      const was = deleted.get(id), isAnother = () => !!was && files.kept(id).text !== was.text;
      if (files.kept(id) ? isAnother() : !was) return refuse('gone');
      if (!files.kept(id)) {
        try { await files.restore(id, rev); } catch (error) {
          console.error(error);
          // (not-found: somebody else had deleted it already, and only there it can be brought back; changed: somebody
          // else brought it back and deleted it again)
          if (!files.kept(id)) return refuse({ 'too-many': 'too-many', 'not-found': 'gone', changed: 'gone' }[codeOf(error)] ?? 'not-restored');
          if (isAnother()) return refuse('gone');
        }
        if (!files.kept(id)) return refuse('gone');            // (deleted again already)
        if (!files.shown(id)) return refuse('not-shown');
      }
      deleted.delete(id);
      return { id, ...(was?.wasOn ? await tryOnScreen(id) : { onScreen: isOnScreen(id) }) };
    });
  }
  function setOnScreen(id, on) {
    return inTurn(id, async () => {
      try { return { id, onScreen: await putOnScreen(id, on) }; } catch (error) {
        console.error(error);
        return refuse(on && isOnScreen(id) ? 'on-not-saved' : 'not-on-screen');
      }
    });
  }

  // { source, notes, locked, rev } of one, or null when it isn't one of these. source: what it's made from (openSkin; a
  // drawing: engine/made-source.js), null when the file has none that can be used. locked: its file says more than
  // this version knows, so nothing is written over it. notes: what openSkin found; null for a drawing, and until its
  // picture was looked at again (after a start), then on() hears of it. rev: the number of its file, for useFile.
  function get(id) {
    const now = files.kept(id);
    if (!now) return null;
    if (isDrawn(now.design)) return { source: now.source, notes: null, locked: now.locked, rev: now.rev };
    if (now.source && seen.get(id)?.text !== now.text) {
      const looked = { text: now.text, notes: null }, { eyes, arms } = now.source;
      seen.set(id, looked);
      openSkin(skinBytes(now.source), { eyes, arms, confirmed: true }).then(({ notes = null }) => {
        looked.notes = notes;
        if (notes && seen.get(id) === looked) for (const fn of [...listeners]) try { fn(id); } catch (error) { console.error(error); }
      }, error => console.error(error));
    }
    return { source: now.source, notes: now.source ? seen.get(id).notes : null, locked: now.locked, rev: now.rev };
  }

  return {
    ready: files.ready, addSkin, takeIn, change, useFile, remove, restore, setOnScreen, get,
    addDrawn, changeDrawn, drawing,
    isMade: id => files.kept(id) !== null,
    problems: files.problems,
    on(fn) { listeners.add(fn); return () => listeners.delete(fn); },
    maxBytes: MAX_BYTES,                                       // a skin's file is never bigger: more needn't be read
  };
}
