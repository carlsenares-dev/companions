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
// Everything asked for one companion happens one after the other, in the order it was asked for. So nothing is
// saved for one after its delete, until it's brought back. Somebody else (another window or tab) may change the same
// one meanwhile: then the host refuses, and the person's change is made again on what is kept by then.
import { bindMade } from '../runtime/made.js';
import { MOST_MADE, cleanName, newMadeId, readMade, writeMade } from '../engine/made-file.js';
import { STRINGS, t } from '../ui/strings.js';
import { MAX_BYTES } from './skin/file.js';
import { openSkin, skinBytes } from './skin/index.js';

const GROUP = 'Yours';
const isDrawn = design => design.plan === undefined;           // not made from a player skin (engine/made-file.js)

// What didn't work, in words for a person (ui/strings.js: made.no.<code>); one that has no words of its own: "failed".
const known = code => Object.hasOwn(STRINGS, `made.no.${code}`);
const refuse = (code, otherwise = 'failed') => { const c = known(code) ? code : otherwise; return { refused: { code: c, text: t(`made.no.${c}`) } }; };
const codeOf = error => error?.code;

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
  const coming = new Map();                                    // id -> name: being added, so they count already
  const deleted = new Map();                                   // id -> whether it was on screen, for an undo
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
  // A new one, { design, source, notes }: kept, and put on screen.
  async function add(id, name, opened) {
    try {
      if (new Set([...files.all(), ...coming.keys()]).size >= MOST_MADE) return refuse('too-many');
      coming.set(id, name);
      const { text, design } = textOf(id, name, opened);
      if (!await files.put(id, design).catch(error => { console.error(error); return false; })) return refuse('not-shown');
      seen.set(id, { text, notes: opened.notes });
      try { await files.save(id, text, 0); } catch (error) {
        console.error(error);
        if (!files.kept(id)) await files.put(id, null);
        return refuse(codeOf(error), 'not-saved');
      }
      if (!files.kept(id)) return refuse('gone');              // deleted elsewhere already
      if (!files.shown(id)) return refuse('not-shown');
      return { id, ...await tryOnScreen(id) };
    } finally { coming.delete(id); }
  }
  // "My skin", then "My skin 2" …
  function freeName(name) {
    const taken = new Set([...files.all().map(id => files.kept(id).design.name), ...coming.values()]);
    if (!taken.has(name)) return name;
    let n = 2;
    while (taken.has(`${name} ${n}`)) n++;
    return `${name} ${n}`;
  }

  // Makes one anew: `remake` gets its file as it's kept and gives { name, design, source, notes }, or an answer. With
  // sure: true the host confirms it also when nothing is new.
  // Kept first, then shown. When it can't be shown, the file it had is kept again, unless somebody has changed it
  // since. One that an error took off the screen gets another try.
  function again(id, remake) {
    return inTurn(id, async () => {
      for (let retried = false; ; retried = true) {
        const was = files.kept(id);
        if (!was) return refuse('gone');
        if (was.locked) return refuse('newer');
        const next = await remake(was);
        if (!next.design) return next;
        const { text } = textOf(id, next.name, next), saw = seen.get(id);
        seen.set(id, { text, notes: next.notes ?? saw?.notes ?? null });
        if (text === was.text && !was.problem && !next.sure) return { id };   // (a damaged file is written again: runtime/made.js)
        let failed = false, rev;
        const off = runtime.on('change', change => { if (change.type === 'failed' && change.id === id && files.kept(id)?.text === text) failed = true; });
        try { rev = await files.save(id, text, was.rev); } catch (error) {
          seen.set(id, saw);
          if (codeOf(error) === 'changed' && !retried) continue;   // somebody was faster: once more, on what is kept now
          console.error(error);
          return refuse(codeOf(error), 'not-saved');
        } finally { off(); }
        let works = files.kept(id)?.rev !== rev || (files.shown(id) && !failed);
        if (!works) {                                          // its old file again, unless somebody has changed it since
          try { await files.save(id, was.text, rev); seen.set(id, saw); } catch (error) {
            if (codeOf(error) !== 'changed') { console.error(error); return { ...refuse('half'), kept: 'new' }; }
            works = true;
          }
        }
        if (!files.kept(id)) return refuse('gone');
        if (belongsOnScreen(id) && !isOnScreen(id)) await tryOnScreen(id);
        return works ? { id } : refuse('not-shown');
      }
    });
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
  function useFile(id, bytes, { confirmed = false } = {}) {
    return again(id, async ({ design }) => {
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

  // (When it's refused, what is kept says how it is: somebody else may have done it already.) rev: the number of the
  // deletion, for its Undo.
  function remove(id) {
    return inTurn(id, async () => {
      if (!files.kept(id)) return refuse('gone');
      const wasOn = belongsOnScreen(id);
      let rev;
      try { rev = await files.remove(id); } catch (error) {
        console.error(error);
        if (files.kept(id)) return refuse('not-deleted');
        rev = files.rev(id);
      }
      deleted.set(id, wasOn);
      return { id, rev };
    });
  }
  // As it was when it was deleted, on screen too if it was. (Its look and its switches are the runtime's settings,
  // which stay.) rev: the one `remove` gave.
  function restore(id, rev) {
    return inTurn(id, async () => {
      if (!files.kept(id)) {
        if (!deleted.has(id)) return refuse('gone');
        try { await files.restore(id, rev); } catch (error) {
          console.error(error);
          // (not-found: somebody else had deleted it already, and only there it can be brought back; changed: somebody
          // else brought it back and deleted it again)
          if (!files.kept(id)) return refuse({ 'too-many': 'too-many', 'not-found': 'gone', changed: 'gone' }[codeOf(error)] ?? 'not-restored');
        }
        if (!files.kept(id)) return refuse('gone');            // (deleted again already)
        if (!files.shown(id)) return refuse('not-shown');
      }
      const wasOn = deleted.get(id);
      deleted.delete(id);
      return { id, ...(wasOn ? await tryOnScreen(id) : { onScreen: isOnScreen(id) }) };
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

  // { source, notes, locked } of one, or null when it isn't one of these. source: what it's made from (openSkin; a
  // drawing: engine/made-source.js), null when the file has none that can be used. locked: its file says more than
  // this version knows, so nothing is written over it. notes: what openSkin found; null for a drawing, and until its
  // picture was looked at again (after a start), then on() hears of it.
  function get(id) {
    const now = files.kept(id);
    if (!now) return null;
    if (isDrawn(now.design)) return { source: now.source, notes: null, locked: now.locked };
    if (now.source && seen.get(id)?.text !== now.text) {
      const looked = { text: now.text, notes: null }, { eyes, arms } = now.source;
      seen.set(id, looked);
      openSkin(skinBytes(now.source), { eyes, arms, confirmed: true }).then(({ notes = null }) => {
        looked.notes = notes;
        if (notes && seen.get(id) === looked) for (const fn of [...listeners]) try { fn(id); } catch (error) { console.error(error); }
      }, error => console.error(error));
    }
    return { source: now.source, notes: now.source ? seen.get(id).notes : null, locked: now.locked };
  }

  return {
    ready: files.ready, addSkin, change, useFile, remove, restore, setOnScreen, get,
    addDrawn, changeDrawn, drawing,
    isMade: id => files.kept(id) !== null,
    problems: files.problems,
    on(fn) { listeners.add(fn); return () => listeners.delete(fn); },
    maxBytes: MAX_BYTES,                                       // a skin's file is never bigger: more needn't be read
  };
}
