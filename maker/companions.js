// A person's own companions, for the menu: made from a skin's file, changed, deleted and brought back. No page
// in here. The host keeps their files, the runtime shows them (runtime/made.js has both sides).
//
//   const made = createMade({ runtime, host });
//   const answer = await made.addSkin(bytes, 'nova.png');
//   if (answer.id) ...                 // it's kept and here. onScreen: whether it's on screen now; unsaved: it is, but
//                                      // that couldn't be saved, so it may be gone after a restart; canFlash: true when
//                                      // it's one hard pattern all over, which flashes when it moves (flashes.js)
//   else if (answer.unsure) ...        // ask, then addSkin(bytes, fileName, { confirmed: true })
//   else answer.refused.text           // { code, text }: what is wrong and what to do now
//                                      // (bytes null: the file couldn't be read)
//
// One that somebody colored comes here through maker/drafts.js, which keeps the drawing until it's used: addDrawn and
// changeDrawn are for that.
//
// A companion, a skin or an animation that somebody hands on as a file comes in with takeIn(text), below. It never takes
// the place of anything. The other way, a companion is saved as such a file with saveFile(id): any but one that was made
// from an app's icon (isFromIcon). The menu doesn't offer it for a player skin that nobody changed (isOnlySkin).
//
// Everything asked for one companion happens one after the other, in the order it was asked for. So nothing is
// saved for one after its delete, until it's brought back. Somebody else (another window or tab) may change the same
// one meanwhile: then the host refuses, and the person's change is made again on what is kept by then.
import { bindMade, MOST_OF } from '../runtime/made.js';
import { canByDefault } from '../engine/catalog.js';
import { cleanName, isMadeId, isTaken, isTooLong, KINDS, kindOf, listOf, MAX_FILE, newMadeId, numbered, problemName, readKept, readMade, readTaken, skinWork, THING, withId, writeMade } from '../engine/made-file.js';
import { same } from '../engine/made-source.js';
import { hatHere } from '../engine/outfits.js';
import { bounds, sprite } from '../engine/pixels.js';
import { applyPlan } from '../engine/plans.js';
import { withPlays } from '../engine/plays.js';
import { isShut } from '../engine/scene-gate.js';
import { SKINS, skinsFor } from '../engine/skins.js';
import { wordsFor } from '../ui/made-words.js';
import { STRINGS, t } from '../ui/strings.js';
import { fileNameFor } from './file-name.js';
import { flashesALot, isHardPattern } from './flashes.js';
import { MAX_BYTES } from './skin/file.js';
import { openSkin, reopenSkin, SKIN_MACOS } from './skin/index.js';
import { drawingMarks } from './drawing-marks.js';
import { choicesOf } from './choices.js';
import { begun, lettersByName, withSkins } from './source.js';
import { createOpened } from './opened.js';

const GROUP = 'Yours';
const LIST_WAITS = 2000;                                       // ms for the host to say what was deleted, while a file waits for it
const OFTEN = 10;                                             // times: until nobody is faster any more
const ADDED = ['painted', 'colors', 'plays', 'picks'];          // what a person can add to a player skin (addedTo in engine/made-file.js)
// What a design has that its source hasn't, in words. Null: nothing.
export function onlyIn({ design, source }) {
  const lost = (its = [], own = []) => its.filter(([id]) => !own.some(one => one.id === id)).map(([id, { label }]) => label ?? id);
  const skins = lost(Object.entries(design.skins ?? {}), source.skins), plays = lost(design.plays?.map(play => [play.id, play]), source.plays), n = skins.length + plays.length;
  const kind = !plays.length ? 'skin' : !skins.length ? 'play' : 'both', named = kind === 'both' ? [skins[0], plays[0]] : [...skins, ...plays].slice(0, 1);
  return n ? t(`made.draft.only.${kind}`, { name: design.name, n, which: [...named, ...(n > named.length ? ['…'] : [])].join(', ') }) : null;
}

const isDrawn = design => design.plan === undefined;           // not made from a player skin (engine/made-file.js)
// What a file says of how it looks and what that is made from, for a step of Undo.
const lookOf = ({ design, source, built }) => ({ design, source, built });

// What didn't work, in words for a person: those for where it happened (ui/strings.js: `words` and the code), or else
// those for any companion (made.no.<code>). One that has neither: `otherwise`.
export function refuse(code, otherwise = 'failed', words = 'made.no.') {
  const at = one => [words + one, `made.no.${one}`].find(key => Object.hasOwn(STRINGS, key)), c = at(code) ? code : otherwise;
  const text = t(at(c));
  return { refused: { code: c, text: c === 'too-old' ? `${text} (${SKIN_MACOS})` : text } };
}
const codeOf = error => error?.code;
const NOT_SAVED_AS = ['gone', 'newer', 'no-space', 'no-rights', 'place-gone', 'bad-place'];   // why one isn't saved as a file, as far as it has words of its own
// What is kept goes out as a file, a companion's (saveFile below) or that of a skin or an animation (kept-things.js). what: { id, text, file } or
// { refused }. Resolves to { id, saved } where the host saves files itself (saved: false when the person closed its window), else to what
// it was given, for the page to save under that name. (The host's window can stay open for long. Nothing waits for it.)
export async function saveAs(host, what) {
  if (what.refused || !host.saveFile) return what;
  try { return { id: what.id, saved: await host.saveFile(what.id) === 'saved' }; } catch (error) {
    console.error(error);
    const code = codeOf(error) === 'not-found' ? 'gone' : codeOf(error);
    return refuse(NOT_SAVED_AS.includes(code) ? code : 'not-saved', 'not-saved', 'made.save.no.');
  }
}
// The same about a file from somebody. (The host has room for so many files of every kind together, and for so much.)
const refuseFile = (code, otherwise) => (code === 'too-many' || code === 'too-much' ? { refused: { code, text: t('made.take.no.no-room') } } : refuse(code, otherwise, 'made.take.no.'));

// ---------- one of the deleted ones ----------
// What a host's list of them has about one (runtime/README.md), read like any kept file before anything of it is shown:
// { id, rev, which, at, name, design, source }, or null when nobody can bring it back. which: the host's own word for this one,
// when it keeps more than one of an id. design: for its picture, with what its plan adds. One that can't be used here has no
// design, and the name its text says it has. One that isn't a companion says so, with kind ("companion-skin", …): it has no
// design, for: whose list it's in (listOf), and its source is that of a draft (`work` in KINDS). The skin of a companion somebody made has a file only
// among the deleted ones (maker/skins-in-drawing.js): then id is the skin's, which is that file's, and isInDrawing is true.
function deletedOne({ id, rev, which, text, at }) {
  if (!isMadeId(id)) return null;
  const taken = isTaken(text) && readTaken(text);
  if (taken === null) return null;                             // (not whole: it couldn't come back as it was)
  if (taken) return { id: taken.skin.id, rev, which: id, at: Number.isFinite(at) ? at : null, name: taken.skin.name, design: null, source: skinWork(taken), kind: 'companion-skin', for: taken.for, isInDrawing: true };
  const one = { id, rev, which, at: Number.isFinite(at) ? at : null, name: null, design: null, source: null }, { kind = kindOf(text), design, source, ...file } = readKept(text, { id, source: true });
  if (kind && !Object.hasOwn(THING, kind)) return null;
  const isOther = kind && kind !== 'companion', thing = THING[kind ?? 'companion'];
  try { one.name = cleanName((design ?? file[thing] ?? JSON.parse(text)[thing]).name) || null; } catch { /* (it says none) */ }
  if (isOther) return { ...one, kind, ...(file.block && { block: file.block }), for: listOf(kind, file.for), source: file[thing] ? KINDS[kind].work?.(file) ?? null : null, ...(KINDS[kind].sameAs && { value: file[thing] && KINDS[kind].sameAs(file) }) };
  try { return design ? { ...one, design: withPlays(applyPlan(design)), source } : one; } catch (error) { console.error(error); return one; }
}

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
  const deleted = new Map();                                   // id -> { rev, text, wasOn }: what it was, and whether it was on screen, for an undo; rev: of the deletion
  const seen = new WeakMap();                                  // a kept player's file -> what its picture said
  const listeners = new Set(), turns = new Map(), opened = createOpened(runtime);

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
  // Resolves to what is so then, { onScreen, unsaved }: a host that can't save it may have done it all the same.
  const tryOnScreen = id => putOnScreen(id, true).then(onScreen => ({ onScreen }), error => {
    console.error(error);
    return isOnScreen(id) ? { onScreen: true, unsaved: true } : { onScreen: false };
  });

  // The file's text for an opened skin, read back: only what can be read again is kept. (Or an answer: a drawing with many
  // skins of its own can be too large.) built: true for a design that was built just now of this source; one that was kept goes on
  // with what its file says (engine/made-file.js).
  function textOf(id, name, { design, source, built }) {
    const text = writeMade({ design: { ...design, id, name, group: GROUP }, source, built });
    if (isTooLong(text)) return refuse('too-big', 'failed', 'made.draft.no.');
    const read = readMade(text, { id, source: true });
    if (read.problem || read.locked || (source && !read.source)) throw new Error(`The file of ${id} can't be read back: ${read.problem ?? 'its source'}`);
    return { text, ...lookOf(read) };
  }

  async function addSkin(bytes, fileName, { confirmed = false } = {}) {
    await files.ready;
    if (!bytes) return refuse('unreadable');
    try {
      const opened = await openSkin(bytes, { confirmed });
      if (opened.unsure) return opened;
      if (opened.refused) return refuse(opened.refused.code);
      const answer = await add(newMadeId(), nameFromFile(fileName) || freeName(t('made.mySkin')), opened);
      return answer.id && isSo(() => isHardPattern(opened.design)) ? { ...answer, canFlash: true } : answer;
    } catch (error) {
      console.error(error);
      return refuse('failed');
    }
  }
  // (Something is said of a file that is here already. Whatever goes wrong with that, it's here.)
  function isSo(ask) { try { return ask(); } catch (error) { console.error(error); return false; } }
  // How many of a kind there are, as far as this page knows.
  const count = kind => new Set([...files.all(kind), ...[...coming].filter(([, one]) => one.kind === kind).map(([id]) => id)]).size;
  // A new one, { design, source, notes }: kept, and put on screen.
  async function add(id, name, opened) {
    try {
      if (count('companion') >= MOST_OF.companion) return refuse('too-many');
      coming.set(id, { kind: 'companion', name });
      const { text, design, refused } = textOf(id, name, { ...opened, built: true });
      if (refused) return { refused };
      try {
        const answer = await bring(id, design, text, { smaller: opened.smaller });
        remember(id, text, opened.notes);
        return answer;
      } catch (error) {
        console.error(error);
        return refuse(codeOf(error), 'not-saved');
      }
    } finally { coming.delete(id); }
  }
  // Keeps this text under an id that nothing has. With a design it is a companion: that is shown first, then kept, and
  // then on screen. With the id `like` of another one it is as that one was set, and on screen only if that one belongs
  // there. Rejects as the host does: then nothing is there that wasn't.
  async function bring(id, design, text, { like = null, smaller = false } = {}) {
    if (design && !await files.put(id, design).catch(error => { console.error(error); return false; })) return refuse('not-shown');
    try { await files.save(id, text, 0); } catch (error) {
      if (design && !files.kept(id)) await files.put(id, null);
      throw error;
    }
    if (design ? !files.kept(id) : files.now(id).text === null) return refuse('gone');   // deleted elsewhere already
    if (!design) return { id };
    if (!files.shown(id)) return refuse('not-shown');
    // Choose Size once, before it goes on screen. Any choice already kept for this id wins.
    if (smaller && runtime.getPreference('companion.' + id) === null) {
      runtime.setCompanion(id, { size: -1 });
      await runtime.isSaved(id);                               // let the desktop receive the setting before it shows the companion
    }
    if (files.kept(like) && (!all[like] || !await setLike(id, like))) return { id, settingsFailed: true };
    if (!files.kept(id)) return refuse('gone');
    return all[like] && !belongsOnScreen(like) ? { id } : { id, ...await tryOnScreen(id) };
  }
  // What a person chose for one is chosen for the other too, but for a skin that one doesn't have and a hat it can't wear, and for which of their own
  // animations plays when: those are for the first one only. (The runtime leaves out the clothes and the actions it doesn't have.)
  async function setLike(id, like) {
    try {
      const { worn, skin, outfit, parachute, plays, ...rest } = runtime.getCompanion(like), skins = skinsFor(all[id].design), has = key => skins.includes(key);
      runtime.setCompanion(id, { ...rest, outfit: { ...outfit, head: hatHere(all[id].design, outfit.head) === 'none' ? 'none' : outfit.head }, skin: has(skin) ? skin : 'original', parachute: { ...parachute, color: has(parachute.color) ? parachute.color : 'match' } });
      return await runtime.isSaved(id);
    } catch (error) { console.error(error); return false; }
  }
  // "My skin", then "My skin 2" … A name that no other companion of the person's has, for any text, and one that is kept as it is:
  // a long one is cut before the number. Where nothing of the text can be used, it's "My companion".
  function freeName(text) {
    const taken = new Set([...files.all().map(id => files.kept(id).design.name), ...[...coming.values()].filter(({ kind }) => kind === 'companion').map(one => one.name)]);
    const own = cleanName(t('made.myDrawing')), name = cleanName(text) || own;
    if (!taken.has(name)) return name;
    const nth = n => numbered(name, n) || numbered(own, n);
    let n = 2;
    while (taken.has(nth(n))) n++;
    return nth(n);
  }

  // Makes one anew: `remake` gets its file as it's kept and gives { name, design, source, built, notes }, or an answer. With
  // sure: true the host confirms it also when nothing is new. When somebody was faster it's asked again, on what is kept by then,
  // up to `most` times in all.
  // history: true, for a step of Undo: when anything of it is new, the answer also has what this wrote, `now`, and what that took the
  // place of, `was` (lookOf). By the time the answer is here, what is kept can be somebody else's.
  function again(id, remake, { most = 2, history = false } = {}) {
    return inTurn(id, async () => {
      for (let tries = 1; ; tries++) {
        const was = files.kept(id);
        if (!was) return refuse('gone');
        if (was.locked) return refuse('newer');
        const { rev: on, problem } = files.now(id);            // (a damaged file is written again, from the one before it: runtime/made.js)
        const next = await remake(was);
        if (!next.design) return next;
        const { text, refused, ...now } = textOf(id, next.name, next);
        if (refused) return { refused };
        if (text === was.text && !problem && !next.sure) return { id };
        try {
          const answer = await instead(id, was, text, on);
          remember(id, text, next.notes);
          return history && answer.id && !same([now.design, now.source], [was.design, was.source]) ? { ...answer, was: lookOf(was), now } : answer;
        } catch (error) {
          if (codeOf(error) === 'changed' && tries < most) continue;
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
  // What we just made from a picture needs no second look. Otherwise the controls and the change share one look.
  function remember(id, text, notes) {
    const file = files.kept(id);
    if (notes && file?.text === text) {
      const read = seen.get(file) ?? {};
      seen.set(file, Object.assign(read, { notes, matches: true }));
    }
  }
  function picture(file) {
    if (seen.has(file)) return seen.get(file);
    const { design: { id, body }, source, built } = file, result = { notes: null };
    seen.set(file, result);
    result.ready = reopenSkin(source).catch(error => { console.error(error); return {}; }).then(({ design, notes, refused }) => {
      Object.assign(result, { notes: notes ?? null, refused });
      result.matches = !!design && (built === true || same(design.body, body));
      if (files.kept(id) === file && seen.get(file) === result) for (const fn of [...listeners]) try { fn(id); } catch (error) { console.error(error); }
    });
    return result;
  }
  const fromPicture = (read, name, opened) => read && !read.matches ? add(newMadeId(), freeName(name), opened) : { name, ...opened, built: true };
  // (An old browser can't unpack it, and that says so: the picture is all right.)
  const cannotRead = ({ refused }) => refuse(refused?.code === 'too-old' ? 'too-old' : 'no-picture');
  // what: { name, eyes, arms }, each only when it changes (eyes and arms as in openSkin). A name nothing is left
  // of (cleanName) changes nothing. from: what these have to be by then, else it's refused with "changed" (for Undo).
  function change(id, what, { history, from = {} } = {}) {
    return again(id, async file => {
      const { design, source, built } = file;
      if (Object.entries(from).some(([part, value]) => !same(part === 'name' ? design.name : source?.[part], value))) return refuse('changed');
      const name = cleanName(what.name ?? '') || design.name;
      if (what.eyes === undefined && what.arms === undefined) return { name, design, source, built };
      if (isDrawn(design)) return refuse('failed');            // (there is no skin to look at)
      if (!source) return refuse('no-picture');
      const read = picture(file);
      await read.ready;
      if (!read.notes) return cannotRead(read);
      const opened = await reopenSkin(source, { eyes: what.eyes ?? source.eyes, arms: what.arms ?? source.arms });
      return opened.design ? fromPicture(read, name, opened) : cannotRead(opened);
    }, { history });
  }
  // Another file for the same companion. Where the eyes were and how wide the arms belonged to the old picture.
  // on: the { source, rev } the person had before them when they chose the file (get), by default what is kept now. It
  // takes the place of that picture and of no other one: refused with "changed" when another is kept by then.
  function useFile(id, bytes, { confirmed = false, on = files.kept(id), history } = {}) {
    return again(id, async file => {
      const { design, source, rev } = file;
      if (!on || !(on.source ? source && same(source, on.source) : rev === on.rev)) return refuse('changed');
      if (isDrawn(design)) return refuse('failed');            // (a skin would take the place of the whole drawing)
      if (!bytes) return refuse('unreadable');
      // Every picture gives the same grids of parts. Paint in the design alone can't be laid on them again.
      if (design.body.ink && !source) return refuse('not-saved');
      const { painted, colors, follows, plays, picks } = source ?? {};
      const opened = await openSkin(bytes, { confirmed, painted, colors, follows, plays, picks });
      if (!opened.design) return opened.unsure ? opened : refuse(opened.refused.code);
      const read = source && picture(file);
      await read?.ready;
      return fromPicture(read, design.name, opened);
    }, { history });
  }

  // Whether it's as in this look (lookOf), whatever its name is by now. putLook puts one there again, with the name it has by then.
  // Refused with "changed" when it isn't as `from` any more.
  function hasLook(id, { design, source }) {
    const now = files.kept(id);
    return !!now && same(now.source, source) && same({ ...now.design, name: design.name }, design);
  }
  const putLook = (id, to, from) => again(id, ({ design: { name } }) => (hasLook(id, from) ? { name, ...to } : refuse('changed')));

  // ---------- drawings (engine/made-source.js, with the design maker/plans/free.js built of it) ----------
  // As a new companion with this id. Refused with "changed" when there is one with it by now. begins: it was never in the editor (an
  // app's icon gave it), so its colors get their names here. Without them, a piece that is put into it later could be taken for something
  // its skins colored once.
  const addDrawn = (id, { design, source, name = null, begins = false, fromPicture = false }) => inTurn(id, () => (files.kept(id) ? refuse('changed')
    : add(id, cleanName(name ?? '') || freeName(t('made.myDrawing')), { design, source: begins ? begun(source) : source, notes: null, smaller: fromPicture && largeFigure(source) })));
  // Count the painted figure, including its limbs, without empty rows or columns around it.
  function largeFigure({ front, colors }) {
    const { c0, c1, r0, r1 } = bounds(sprite(front.art.join('\n'), colors));
    return Math.max(c1 - c0 + 1, r1 - r0 + 1) > 28;
  }
  // For one that is a drawing already, if what is kept `fits`, a function of the source that is there and the one that would take its
  // place; else refused with "changed". name null: the one it has. A drawing never brings skins: it gets those that are in the file at
  // that moment (maker/skins-in-drawing.js). `source` in the answer is what was kept. What its drawing can't give again stays, and the
  // change goes on as a new one. "only-there" says so, and names a skin or an animation that would be lost. When nothing else is new in
  // it, it gets the name and stays as it is.
  async function changeDrawn(id, { design, source, name = null, enablePointer }, fits, record) {
    let before, next = null, picked = false, joined = false;
    const choices = isMadeId(source.picks?.pointer) && choicesOf(runtime);
    const number = choices && choices.press(id);
    const done = await again(id, async now => {
      if (!isDrawn(now.design) || !now.source) return refuse('changed');
      const { canRebuild, drawnWith } = await import('./plans/with-skins.js');
      before = now.source;
      next = drawnWith({ design, source }, before.skins);
      const called = cleanName(name ?? '') || now.design.name, only = onlyIn(now);
      joined = false;
      if (record) {
        const { body, acts } = drawingMarks(before);
        if (body !== record.body) return refuse('changed');
        if (acts !== record.acts) {
          const apart = why => ({ refused: { code: 'only-there', text: t(why) } });
          if (record.touched) return apart('made.draft.bothChanged');
          const { joinPlays } = await import('./join-plays.js');
          const result = joinPlays(next.source, before, called);
          if (result.problem) return apart('made.draft.cannotJoin');
          const { build } = await import('./plans/free.js');
          next = { source: result.source, design: build(result.source, { name: called }).design };
          if (!next.design) return apart('made.draft.cannotJoin');
          joined = true;
        }
      } else if (!fits(now.source, next.source)) return refuse('changed');
      const pointer = next.source.picks.pointer;
      picked = !joined && isMadeId(pointer) && (enablePointer ?? pointer !== now.source.picks.pointer);
      if (!only && canRebuild(now)) return { ...next, built: true, name: called, sure: true };
      if (!same(now.source, next.source)) return { refused: { code: 'only-there', text: only ?? t('made.draft.only.look', { name: now.design.name }) } };
      next = now;
      return { name: called, design: now.design, source: now.source, built: now.built };
    }, { most: OFTEN });
    // (Somebody can have changed it again by now. Another skin is nothing to its colors, and the switch is only about the animation that was
    // picked for the pointer: as long as that one is, the wish counts until the switch is on, or somebody has chosen something else since.)
    const now = () => files.kept(id)?.source ?? {}, isPicked = () => now().picks?.pointer === next.source.picks.pointer;
    if (done.id && same(withSkins(now(), []), withSkins(next.source, []))) followColors(id, before, next.source);
    if (done.id && picked) {
      const how = await choices.choose(id, number, () => isPicked() ? [['does:pointer', true]] : []);
      if (isPicked() && !['saved', 'later'].includes(how?.['does:pointer'])) return { ...done, source: next.source, ...refuse('not-picked', 'failed', 'made.play.no.') };
    }
    return done.id || done.kept === 'new' ? { ...done, source: next.source, ...(joined && { joined }) } : done;
  }
  // Whether its own switch for that is on.
  const isPointerOn = id => !!all[id] && (runtime.getCompanion(id).does.pointer ?? canByDefault(all[id].design, 'pointer'));
  // A letter can go to another color. One without a name is the first that had that letter.
  function followColors(id, before, after) {
    const { paint } = runtime.getCompanion(id);
    if (!Object.keys(paint).length) return;
    const letters = lettersByName(after), next = {};
    for (const [ch, choice] of Object.entries(paint)) {
      if (!Object.hasOwn(before.colors, ch)) {
        if (!Object.hasOwn(after.colors, ch)) next[ch] = choice;   // (a limb, for example)
        continue;
      }
      const letter = letters.get(before.names?.[ch] ?? ch);
      if (letter) next[letter] = choice;
    }
    if (!same(paint, next)) runtime.setCompanion(id, { paint: next });
  }
  // Only the skins of one that is a drawing: `make` gets its source and gives it with others, or an answer.
  // (Whoever changes something else of it at the same moment changes nothing about that, so it's asked often.)
  const changeSkins = (id, make) => again(id, async file => {
    const { design, source, built } = file;
    if (!isDrawn(design) || !source) return refuse('gone');
    const { canRebuild, reskinned } = await import('./plans/with-skins.js'), next = await make(source);
    return next.refused ? next : { name: design.name, design: reskinned(file, next), source: next, built: canRebuild(file) || built, sure: true };
  }, { most: OFTEN });
  // Prepare one edit on each attempt, including the draft's description of
  // what will be written. A skin that only the design has must survive too.
  function changeActs(id, edit) {
    return again(id, async file => {
      if (!isDrawn(file.design) || !file.source) return refuse('gone');
      const { canRebuild } = await import('./plans/with-skins.js'), only = onlyIn(file);
      if (only || !canRebuild(file)) return { refused: { code: 'only-there', text: t('made.play.no.only-there') } };
      const { name } = file.design, result = await edit(file.source, name);
      if (result.refused) return result;
      if (result.already && result.source === file.source) return { id };
      const { build } = await import('./plans/free.js'), { hasRoom } = await import('./room.js');
      const { source } = result, { design } = build(source, { name });
      if (!design || !hasRoom(source, name)) return refuse('too-big', 'failed', 'made.draft.no.');
      const failure = await result.beforeWrite?.();
      return failure ?? { source, design, name, built: true, sure: true };
    });
  }
  // { name, source, locked, kept } of any of them, or null when it isn't one; source null: it's no drawing, or none that can be used.
  // kept: { into, rev }, the file all of this is in, and the number that one has. (A host can say whether it still has it: runtime/README.md.)
  function drawing(id) {
    const now = files.kept(id);
    return now && { name: now.design.name, source: isDrawn(now.design) ? now.source : null, locked: now.locked, kept: { into: id, rev: now.rev } };
  }

  // ---------- files from somebody ----------
  // text: a companion's, a skin's or an animation's (readKept in engine/made-file.js). It's kept to the letter, under the
  // id in it when nothing has that and nothing had it: a host keeps one deleted file for an id, and that one couldn't
  // come back any more. Nothing is ever written over. Resolves to one of these:
  //   { id, kind }                     it's kept; a companion is on screen too, as addSkin answers: { onScreen, unsaved }.
  //                                    With another id than the file's, that one was deleted here. flashes: true when
  //                                    something in it does so a lot by itself (flashes.js)
  //   { id, kind, same: true }         it's there already, with the very same text
  //   { ask, id, kind, name, was }     something else has its id, and nothing was done. kind, name: of what is in the
  //                                    file. was: the { kind, name } of what is there, null when that isn't known.
  //                                    ask: "replace" (a companion: it can be deleted once the file is here), "both" (a
  //                                    skin or an animation) or "newer" (this version can't read all of it)
  //   { refused: { code, text } }      it can't be used, or couldn't be kept
  // how: 'both' keeps it under a new id, beside whatever is there. like: the id of a companion whose place it takes for
  // the person: it's set like that one, and on screen only if that one belongs there. settingsFailed: both must stay.
  // A skin, or an animation for one of the moments that have one each, is only kept: nobody puts it on or plays it because of this. One for now and
  // then or a dance plays from here on, since its switch is on at the start.
  // A plain color has one place in the list, whatever id it arrived under. Serialize admission within
  // a window, including imports and restores. A richer file never compares equal to a plain one.
  const sameOne = (kind, value) => value && files.all(kind).find(id => KINDS[kind].sameAs(files.file(id)) === value);
  // In the chooser the dot must be there for this companion. An opened file is for everyone.
  async function presetFor(value, design) {
    const key = Object.keys(SKINS).find(k => !SKINS[k].fx && SKINS[k].color === value);
    if (!key) return null;
    if (design) return design.skins?.[key]?.off ? null : key;
    const ids = runtime.getCompanions(), missing = ids.filter(id => !all[id]);
    if (missing.length) {
      try { await runtime.ready(missing, { moves: false }); }
      catch { return null; } // Keep the file when we can't tell.
    }
    return ids.every(id => all[id] && !all[id].design.skins?.[key]?.off) ? key : null;
  }
  async function takeIn(text, { how, like, forMenu, design } = {}) {
    // (Of a kind that is held back, one that is right is for a newer version. One that is broken is broken there, too.)
    const read = readKept(text), { kind, problem, ...file } = !read.problem && isShut(read.kind) ? { problem: 'newer' } : read;
    if (problem) return problem === 'newer' ? { refused: { code: problem, text: t('made.problemNewer') } } : refuseFile(problem);
    const { id, name } = file[THING[kind]], isFree = () => (files.now(id)?.text ?? null) === null;
    const asNew = () => { const own = newMadeId(); return inTurn(own, () => keepFile(own, withId(text, own), like)); };
    if (KINDS[kind].immutable) return inTurn(kind, async () => {
      if (!KINDS[kind].sameAs) return admit();
      const value = KINDS[kind].sameAs(file), existing = sameOne(kind, value);
      if (existing) return { kind, id: existing, same: true };
      const preset = value && await presetFor(value, design);
      // Done can recover the exact file. The other companions still have its id in their settings.
      if (design && value) {
        const list = await deletedWhileWaiting();
        for (const one of list.all) {
          if (files.now(one.id)?.text || kindOf(one.text) !== kind) continue;
          const row = deletedOne(one);
          if (row?.value === value) {
            const answer = await restoreUnique(row);
            return answer.refused ? answer : { ...answer, restored: true };
          }
        }
        if (!preset) return admit(list);
      }
      return preset ? { kind, id: preset, preset: name, same: true } : admit();
    });
    return admit();
    function admit(list) {
      return how === 'both' ? asNew() : inTurn(id, () => take(list));
    }
    async function take(list) {
      for (let tries = 1; ; tries++) {
        const deleted = isFree() && (list ?? await deletedWhileWaiting());
        list = null;
        const isListed = deleted && (deleted.more || deleted.all.some(one => one.id === id)), now = files.now(id);
        const question = forced => {
          const { ask, was, on } = replacement(id, kind) ?? { ask: 'newer', was: null };
          return { ask: forced ?? ask, id, kind, name, was, ...(forMenu && ask === 'replace' && { on }) };
        };
        if (now?.text === text) return { id, kind, same: true };
        if (!isFree()) return question();
        if (isListed || files.rev(id)) return asNew();
        const answer = await keepFile(id, text), code = answer.refused?.code;
        // Something is there that this page hadn't heard of, or was.
        if (code === 'newer') return question('newer');
        if (code !== 'changed' || tries === 3) return answer;
      }
    }
  }
  // A partial or unavailable list can't rule out a previous file under the incoming id.
  async function deletedWhileWaiting() {
    if (!host.deleted) return { all: [] };
    let timer;
    const late = new Promise((_, no) => { timer = setTimeout(no, LIST_WAITS, new Error('The host doesn\'t say what was deleted.')); });
    try { const { all, more } = await Promise.race([host.deleted(), late]); return { all: [...all], more }; } catch (error) {
      console.error(error);
      return { all: [], more: true };
    } finally { clearTimeout(timer); }
  }
  async function keepFile(id, text, like) {
    const file = readKept(text, { id, source: true }), { kind } = file;
    if (file.problem) return refuseFile(file.problem);
    if (count(kind) >= MOST_OF[kind]) return { refused: { code: 'too-many', text: t(wordsFor(kind).tooMany) } };
    coming.set(id, { kind, name: file[THING[kind]].name });
    const takeBack = opened.add(file);                         // (first: nothing of it plays before that is known)
    try {
      await runtime.isSaved(id);                               // (and that is kept before the file is: the app can be closed at any moment)
      const answer = await bring(id, file.design, text, { like });
      return answer.refused ? refuseFile(answer.refused.code) : { ...answer, kind, ...(isSo(() => flashesALot(file, all[file.for]?.design)) && { flashes: true }) };
    } catch (error) {
      if (!['changed', 'newer'].includes(codeOf(error))) console.error(error);   // (takeIn looks again)
      return refuseFile(codeOf(error), 'not-saved');
    } finally {
      coming.delete(id);
      if (files.now(id)?.text === text) opened.add(file); else takeBack();   // (again: another window can have looked meanwhile who is gone for good)
    }
  }

  // ---------- as a file ----------
  // Whether it was made from an app's icon ("icon" in engine/made-source.js). The kept text says it, not the source that was read
  // from it: there is none of one that a newer version wrote. And any such mark counts, also one this version doesn't know.
  function isFromIcon(id) {
    const { source } = JSON.parse(files.kept(id)?.text ?? '{}');
    return typeof source === 'object' && source !== null && Object.hasOwn(source, 'icon');
  }
  // Whether it can be saved as a file: what the host has of it can be read here, and it isn't somebody else's picture.
  const canSave = id => !!files.kept(id) && !files.now(id).problem && !isFromIcon(id);
  // Whether it's a player skin and nothing else: nobody painted on it, chose its eyes or its arms, or made an animation for it. A file of
  // it would hold no more than the skin's own file, so the menu doesn't offer one.
  function isOnlySkin(id) {
    const now = files.kept(id), { source } = now ?? {};
    return !!source && !isDrawn(now.design) && source.eyes === 'auto' && source.arms === 'auto' && ADDED.every(key => !Object.keys(source[key] ?? {}).length);
  }
  // A file can be here even where its companion or its editor isn't. Only act on the version the row showed.
  const isOther = id => !!files.file(id) && !files.kept(id);
  const otherFiles = () => Object.keys(KINDS).filter(kind => !KINDS[kind].onScreen).flatMap(kind => files.all(kind).map(id => {
    const file = files.file(id);
    return { id, kind, for: listOf(kind, file.for), rev: file.rev, name: file[THING[kind]].name, ...(KINDS[kind].sameAs && { value: KINDS[kind].sameAs(file) }) };
  }));
  const stillHere = ({ id, kind, rev }) => isOther(id) && files.file(id).kind === kind && files.rev(id) === rev && !files.now(id).problem;
  const removeFile = row => inTurn(row.id, async () => {
    if (!stillHere(row)) return refuse('changed');
    try { return { id: row.id, rev: await files.remove(row.id, row.rev, true) }; } catch (error) {
      if (!error?.noRoom || !host.removeForGood) return refuse(codeOf(error), 'not-deleted');
      // (As with a companion: without room for its way back it goes only when somebody says so.)
      return { ...refuse('not-deleted'), forGood: () => inTurn(row.id, async () => {
        if (!stillHere(row)) return refuse('changed');
        try { await host.removeForGood([], { id: row.id, rev: row.rev }, () => stillHere(row)); } catch (error) { return refuse(codeOf(error), 'not-deleted'); }
        await files.settled(row.id);
        return { id: row.id, permanent: true };
      }) };
    }
  });
  // Resolves to { id, saved } or { id, text, file } (saveAs above): exactly what is kept. An unfinished drawing isn't in it.
  async function saveFile(id, row) {
    return saveAs(host, await inTurn(id, () => {
      if (row) {
        if (row.id !== id || !stillHere(row)) return refuse('changed');
        if (isShut(row.kind)) return refuse('newer', 'not-saved', 'made.save.no.');
        return { id, text: files.file(id).text, file: fileNameFor(row.kind, row.name) };
      }
      if (isFromIcon(id)) return refuse('icon', 'icon', 'made.save.no.');
      if (!canSave(id)) return refuse(files.kept(id) ? 'newer' : 'gone');
      const { text, kind, design } = files.kept(id);
      return { id, text, file: fileNameFor(kind, design.name) };
    }));
  }

  // Which version the menu is asking to replace, including its unfinished drawing.
  let draftOf = () => null;
  function replacement(id, incoming) {
    const file = files.file(id);
    if (!file) return null;
    const { kind } = file, was = { kind, name: file[THING[kind]].name };
    const ask = file.locked || files.now(id).problem ? 'newer' : kind === 'companion' && incoming === 'companion' ? 'replace' : 'both';
    return { ask, was, on: { rev: file.rev, draft: draftOf(id) } };
  }

  // (When it's refused, what is kept says how it is: somebody else may have done it already, or something else has its
  // place, which isn't deleted.) rev: the number of the deletion, for its Undo.
  function remove(id, on) {
    return inTurn(id, async () => {
      if (on && (files.rev(id) !== on.rev || draftOf(id) !== on.draft)) return refuse('changed');
      if (!files.kept(id)) return refuse('gone');
      const wasOn = belongsOnScreen(id), { text } = files.now(id);
      let rev;
      try { rev = await files.remove(id, on?.rev, on?.together); } catch (error) {
        if (on && codeOf(error) === 'changed') return refuse('changed');
        if (error?.noRoom) return { ...refuse('not-deleted'), noRoom: true };
        console.error(error);
        if (files.kept(id)) return refuse('not-deleted');
        if (files.now(id).text !== null) return refuse('gone');
        rev = files.rev(id);
      }
      deleted.set(id, { rev, text, wasOn });
      return { id, rev };
    });
  }
  // As it was when it was deleted, on screen too if it was. (Its look and its switches are the runtime's settings,
  // which stay.) rev: the one `remove` gave. When something else has its id by now, it's gone, and that stays as it is.
  // When somebody else has brought it back already, that is what was asked for.
  // One that wasn't deleted since this page came has the number `deleted` gives, and the host says whether it's there. It
  // also puts it on screen itself then, if it knows that it was.
  // which: for one of the host's list, as that has it.
  // A skin or an animation comes back too, with that number, and there is nothing to put on screen: { id, kind }. kind: which
  // of them was asked for (a row of `deleted` says it), so that one that is back already isn't taken for something else.
  function restore(id, rev, which, kind, value) {
    if (!KINDS[kind]?.immutable) return bringBack(id, rev, which, kind);
    return inTurn(kind, () => restoreUnique({ id, rev, which, kind, value }));
  }
  // Already in this kind's turn, whether through Done or Recently deleted.
  function restoreUnique({ id, rev, which, kind, value }) {
    if (!files.file(id)) {
      const existing = KINDS[kind].sameAs && sameOne(kind, value);
      if (existing) return { refused: { code: 'same', text: t('made.take.here', { name: files.file(existing)[THING[kind]].name }) } };
      if (count(kind) >= MOST_OF[kind]) return { refused: { code: 'too-many', text: t(wordsFor(kind).tooMany) } };
    }
    return bringBack(id, rev, which, kind);
  }
  function bringBack(id, rev, which, kind) {
    return inTurn(id, async () => {
      // (One that is here and wasn't deleted here, or is back since: that is it. And what was deleted here says nothing
      // about another deletion, one somebody else did later.)
      const last = deleted.get(id), was = rev === undefined || last?.rev === rev ? last : null, isAnother = () => !!was && files.kept(id).text !== was.text;
      if (files.kept(id) ? isAnother() : !was && rev === undefined) return refuse('gone');
      const isBack = () => !!kind && files.file(id)?.kind === kind;
      if (isBack()) return { id, kind };
      if (kind && files.kept(id)) return refuse('gone');
      if (!files.kept(id)) {
        // (What is a file of its own for whoever it's for needs room among its kind, like a new one.)
        const its = kind ?? kindOf(was?.text ?? '');
        if (KINDS[its]?.isApart && count(its) >= MOST_OF[its]) return { refused: { code: 'too-many', text: t(wordsFor(its).tooMany) } };
        try { await files.restore(id, rev, which); } catch (error) {
          console.error(error);
          // (not-found: somebody else had deleted it already, and only there it can be brought back; changed: somebody
          // else brought it back and deleted it again)
          if (isBack()) return { id, kind };
          if (!files.kept(id)) return refuse({ 'too-many': 'too-many', 'not-found': 'gone', changed: 'gone' }[codeOf(error)] ?? 'not-restored');
          if (isAnother()) return refuse('gone');
        }
        if (!files.kept(id) && !files.now(id)?.text) return refuse('gone');   // (deleted again already)
        if (isOther(id)) return { id, kind: files.file(id).kind };
        if (!files.kept(id) || !files.shown(id)) return refuse('not-shown', 'failed', 'made.bin.no.');
      }
      deleted.delete(id);
      return { id, ...(was?.wasOn ? await tryOnScreen(id) : { onScreen: isOnScreen(id) }) };
    });
  }
  // The ones that were deleted and can be brought back, newest first, for the menu: { rows, more, days }, or null when the
  // host has no such list. A row: { id, rev, at, name, design, source } (deletedOne), another one's with its kind, and it comes back with
  // restoreDeleted(row). more: the host has older ones too. days: how long it keeps them, null when it doesn't say.
  async function listDeleted() {
    if (!host.deleted) return null;
    await files.ready;
    const isThere = id => coming.has(id) || !!files.now(id)?.text, away = opened.all().filter(id => !isThere(id));
    const { all: found, more } = await host.deleted(), rows = [];
    if (!more) opened.forget(away.filter(id => !isThere(id) && !found.some(one => one.id === id)));   // (deleted for good)
    const isBack = ({ id, rev }) => !!files.now(id)?.text && files.rev(id) >= rev;
    for (const one of found) try { if (!isBack(one)) rows.push(deletedOne(one)); } catch (error) { console.error(error); }
    return { rows: rows.filter(Boolean), more: !!more, days: host.keepsDeleted ?? null };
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
  // picture was looked at again ({ picture: true } on its card), then on() hears of it. rev: the number of its file, for useFile.
  // unreadable: only there when that picture can't be read, and why, in words.
  function get(id, { picture: look = false } = {}) {
    const now = files.kept(id);
    if (!now) return null;
    const { source, locked, rev } = now, read = look && source && !locked && !isDrawn(now.design) ? picture(now) : seen.get(now);
    return { source, notes: read?.notes ?? null, locked, rev, ...(read?.matches === false && !read.notes && { unreadable: cannotRead(read).refused.text }) };
  }

  return {
    replacement, setLike, watchDrafts(read) { draftOf = read; },
    ready: files.ready, addSkin, takeIn, change, useFile, hasLook, putLook, remove, restore, deleted: listDeleted, restoreDeleted: ({ id, rev, which, kind, value }) => restore(id, rev, which, kind, value), setOnScreen, get,
    addDrawn, changeDrawn, isPointerOn, changeSkins, changeActs, drawing, freeName, isFromIcon, isOnlySkin, canSave, saveFile, otherFiles, removeFile, onFiles: files.on,
    forDeletion: (id, kind = 'companion') => files.file(id)?.kind === kind && { id, rev: files.rev(id), settled: () => files.settled(id) },
    isMade: id => files.kept(id) !== null,
    hasDrawings: () => files.all().some(id => isDrawn(files.kept(id).design)),
    nameOf: id => { const file = files.file(id); return file && file[THING[file.kind]].name; },   // of a skin or an animation too; null when it isn't here
    problems: () => [...host.problems?.() ?? [], ...files.problems()],
    problemEntry(one) {
      const entry = host.problemEntry?.(one);
      if (!entry || one.file) return entry;
      const file = files.file(one.id);
      const name = file?.[THING[file.kind]]?.name ?? entry.name ?? problemName(files.now(one.id)?.text);
      return { ...entry, name };
    },
    onProblems: files.onProblems,
    on(fn) { listeners.add(fn); return () => listeners.delete(fn); },
    maxBytes: MAX_BYTES,                                       // a skin's file is never bigger: more needn't be read
    maxFile: MAX_FILE,                                         // the same for a companion's, a skin's or an animation's (takeIn)
  };
}
