// The drawings somebody still works on, for the menu and the pixel editor: kept while they are colored, turned into a
// companion with "Use it", discarded and brought back. No page in here. The host keeps their files (host.drafts,
// runtime/README.md), maker/companions.js the companions.
//
//   const drafts = createDrafts({ host, made });               // made: createMade's
//   const { source, name, from } = await drafts.open(id);      // from: 'draft' or 'companion'; or { refused: { code, text } }
//   const answer = await drafts.keep(id, source, name);        // after every change, right away: it waits a moment itself
//   const answer = await drafts.use(id, { design, source, name });
//
// A new one gets its id from newMadeId() (engine/made-file.js) and needs no open. Nothing is kept of it before its
// first square is colored. Every answer says what became of the drawing:
//   { id, became: 'kept' }                    the host has it (use: it's this companion now)
//   { id, became: 'as-new', from, text }      it goes on under another id, with why in words: from here on, use that id
//   { id, became: 'refused', refused: { code, text } }      it isn't kept yet. This page still has it and tries again
//   { id, became: 'empty' }                   a new one with nothing in it: there is nothing to keep
//   { id, became: 'discarded' }               it was discarded, or deleted with its companion, before it was sent
//
// Two things hold whatever happens. What was kept is never lost: a companion is saved and confirmed before its draft
// goes, and nobody's work is written over. When somebody else has changed or deleted the same one meanwhile, this
// drawing goes on as one of its own. And a companion changes by use() only.
//
// A draft has the id of its companion. `was` in its file is the mark of the companion's drawing when the work on it
// began: use() changes the companion only if that is still how it looks.
import { cleanName, isMadeId, isTooLong, markOf, newMadeId, readDraft, writeDraft } from '../engine/made-file.js';
import { follow } from '../runtime/follow.js';
import { t } from '../ui/strings.js';
import { refuse as refuseIn } from './companions.js';

const WAIT = 800;                                              // ms: a change is sent this long after it at the latest
const AGAIN = 5000;                                            // ms: and what was refused is tried again after this
const TOGETHER = 60000;                                        // ms between a companion's deletion and its drawing's, at most, when Delete took both

const marks = new WeakMap();                                   // (a source never changes: maker/source.js gives a new one)
function mark(source) {
  if (!marks.has(source)) marks.set(source, markOf(source));
  return marks.get(source);
}
const isEmpty = source => ![source.front, source.side].some(view => view?.art?.some(row => /[^.]/.test(row)));

// What didn't work, in words for a drawing: made.draft.no.… or made.draft.use.… (else those for any companion).
const refuse = (code, otherwise = 'failed', words = 'made.draft.no.') => refuseIn(code, otherwise, words);

export function createDrafts({ host, made, wait = WAIT, again = AGAIN }) {
  // id -> { rev, text, name, was, source, locked, problem }: the newest change of each, and its file, read (readDraft).
  // text null: it's gone.
  const files = new Map();
  const left = new Set();                                      // the ids of files the host has left alone: locked, and never read
  const listeners = new Set();
  const taken = new Map();                                     // id -> { by, w }: what discard or remove took away, for its undo (take)
  const returning = new Map();                                 // w -> its id: what an undo is bringing back right now (bringBack)
  const deletions = new Map();                                 // id -> the number of the last deletion of its companion here
  let problems = [], stopped = false;
  // (What goes wrong in one who listens stops neither the others nor what is kept.)
  function tell(id, answer) {
    for (const fn of [...listeners]) try { fn(id, answer); } catch (error) { console.error(error); }
  }

  const store = follow(host.drafts, ({ id, rev, text }) => {
    const read = text === null ? {} : readDraft(text);
    files.set(id, { rev, text, ...read, locked: !!(read.locked || read.problem) });
    left.delete(id);
    tell(id);
  });
  const there = id => { const file = files.get(id); return file && file.text !== null && !file.problem ? file : null; };
  const isLocked = id => left.has(id) || !!files.get(id)?.locked;
  // Whether a draft says what its companion says already: nothing is lost with it.
  function saysNothingNew(id, { source, name }) {
    const now = made.drawing(id);
    return !!(now?.source && source) && mark(now.source) === mark(source) && (name === null || name === now.name);
  }
  // Takes one away that isn't needed any more, if it's still this one. The host brings back only what went last, so a
  // drawing that was discarded before under the same id can't come back after this.
  const clear = (id, rev) => store.ask(host.drafts.remove(id, rev)).then(gone => { taken.delete(id); return gone; }, () => null);

  const ready = (async () => {
    await made.ready;
    try {
      const { problems: found = [] } = await store.ready;
      for (const { id, problem } of found) if (id && problem !== 'damaged' && !files.has(id)) left.add(id);
      problems = found.filter(({ id }) => !left.has(id));
    } catch (error) { problems = [{ id: null, problem: 'unreadable', error }]; }
    for (const id of files.keys()) if (there(id) && !isLocked(id) && saysNothingNew(id, there(id))) clear(id, there(id).rev);   // (when it can't be done, at the next start)
    for (const id of new Set([...left, ...problems.map(one => one.id)])) tell(id);   // (no change ever comes of these)
  })();

  // ---------- what this page works on ----------
  // id -> { id, state, unsent, ... }. state { source, name, base }: how the drawing is on this page (name null: none was
  // given, "": it was taken away; base: the draft it was kept as, once it was). unsent: the host hasn't confirmed that
  // yet; the page still holds it.
  //   base { rev, text }: the draft it was painted on (text null: there was none), and the number the next save builds
  //   on. Both are what this page has read or written itself, never only heard of
  //   was, called, named: for its file; the name whoever has it open knows its companion by; the name its file has
  //   when none is given
  //   from: the id it had, until it's said that it goes on as a new one (beside)
  //   sending: the save under way, one at a time, of the state `sent`; soon: another one right after it; timer: when the
  //   next one is due; first: the state "Use it" was pressed with, which goes before anything newer
  //   old: { id, rev } the draft it still has under the id it had, which goes once it's kept under its new one
  //   retry: that is only because the last one was refused; waiting: who waits for an answer
  //   tried: the texts that were sent and never confirmed; paused: nothing is sent while it's being taken away
  const work = new Map();
  const moved = new Map();                                     // id -> the one this page's drawing goes on under
  const turns = new Map();                                     // id -> the last thing asked for it (inTurn)
  const blank = id => ({ id, from: null, state: null, unsent: false, base: null, sending: null, sent: null, first: null, soon: false, timer: null, retry: false, old: null, waiting: [], tried: new Set(), refused: null, paused: false });
  function at(id) {
    while (moved.has(id)) id = moved.get(id);
    if (!work.has(id)) work.set(id, blank(id));
    return work.get(id);
  }
  // file: the draft this page has read. Without one it goes on from the companion, or it's new; a draft that is there
  // all the same is somebody else's then (its number isn't 0, so the host refuses).
  function begin(w, file = null) {
    const now = made.drawing(w.id);
    w.was = file ? file.was : now?.source ? mark(now.source) : null;
    w.called = now?.name ?? null;
    w.named = file?.name ?? null;
    w.base = file ? { rev: file.rev, text: file.text } : { rev: there(w.id) ? 0 : files.get(w.id)?.rev ?? 0, text: null };
    if (file) w.state = { source: file.source, name: file.name };
    return w;
  }
  // A new one without a colored square: there is nothing to keep. (One that was more before can be empty, and is kept.)
  const isNothing = (w, source) => !w.was && !w.from && !w.base?.text && isEmpty(source);
  function move(w, id) {
    moved.set(w.id, id);
    work.delete(w.id);
    // (What is asked for under the new id waits for what is under way under the old one.)
    if (turns.has(w.id)) turns.set(id, turns.get(w.id));
    w.id = id;
    work.set(id, w);
  }
  const nameIn = (w, name) => (name === null ? w.named : name === w.called ? null : name || null);

  // Asks the host to keep this text: { rev } when it does, else { code, now }.
  async function put(id, text, on) {
    if (isTooLong(text)) return { code: 'too-big' };
    try { return { rev: (await store.ask(host.drafts.save(id, text, on))).rev }; } catch (error) {
      if (!error?.code) console.error(error);
      return error?.now?.text === text ? { rev: error.now.rev } : { code: error?.code, now: error?.now };   // (it's there: only the answer was lost)
    }
  }
  const refused = (w, code) => ({ id: w.id, became: 'refused', ...refuse(code, 'not-saved') });
  const asNewIn = (w, from, words = 'made.draft.keptAsNew') => ({ id: w.id, became: 'as-new', from, text: t(words) });
  // The host has this text as its draft now.
  function kept(w, rev, text) {
    const { id, from } = w;
    Object.assign(w, { base: { rev, text }, from: null });
    return from ? { ...asNewIn(w, from, 'made.draft.backAsNew'), rev } : { id, became: 'kept', rev };
  }

  async function save(w, { source, name }) {
    await ready;
    if (!w.base) begin(w);
    if (isNothing(w, source)) return { id: w.id, became: 'empty' };
    if (isLocked(w.id)) return asNew(w, source, name);
    const text = writeDraft({ name: nameIn(w, name), was: w.was, source });
    for (;;) {
      if (there(w.id)?.text === text && files.get(w.id).rev === w.base.rev) return kept(w, w.base.rev, text);
      const { rev, code, now } = await put(w.id, text, w.base.rev);
      if (rev) { w.tried.clear(); return kept(w, rev, text); }
      // What is there now is what this drawing was painted on, or this page's own (an answer to it never came), or
      // there is nothing, and what went had nothing to lose: it goes on from there. Anything else is somebody's work.
      const own = now?.rev > w.base.rev && (now.text === w.base.text || w.tried.has(now.text) || (now.text === null && saysNothingNew(w.id, readDraft(w.base.text))));
      w.tried.add(text);
      if (own) w.base = { rev: now.rev, text: now.text };
      if (own && code === 'changed') continue;
      return code === 'changed' || code === 'newer' ? asNew(w, source, name) : refused(w, code);
    }
  }
  // The new id counts once the host has it. Until then everything is as before, and the next try begins again.
  async function asNew(w, source, name) {
    const id = newMadeId(), from = w.id, named = (name ?? w.named ?? w.called) || null, text = writeDraft({ name: named, was: null, source });
    const { rev, code } = await put(id, text, 0);
    if (!rev) return refused(w, code);
    move(w, id);
    Object.assign(w, { was: null, called: null, named, base: { rev, text } });
    w.tried.clear();
    return { ...asNewIn(w, from), rev };
  }

  // Sends what is newest now, and once more when that has changed by then and it was asked for again.
  function send(w) {
    clearTimeout(w.timer);
    w.timer = null;
    if (w.sending) { w.soon ||= w.state !== w.sent; return w.sending; }
    if (!w.unsent || w.paused || stopped) return Promise.resolve();
    w.sending = (async () => {
      do {
        const state = w.sent = w.first ?? w.state, asked = state === w.state ? w.waiting.splice(0) : [];
        w.first = null;
        w.soon = false;
        const answer = await save(w, state).catch(error => { console.error(error); return refused(w, 'failed'); });
        w.refused = answer.refused ?? null;
        if (!w.refused) state.base = w.base;
        if (!w.refused && w.old) { const { id, rev } = w.old; w.old = null; await clear(id, rev); }
        if (!w.refused && w.state === state) w.unsent = false;
        for (const resolve of asked) resolve(answer);
        tell(w.id, answer);
      } while (w.soon && w.unsent && !w.paused);
      w.sending = null;
      if (w.unsent && !w.timer && !w.paused) later(w, w.refused ? again : wait);
    })();
    return w.sending;
  }
  function later(w, ms) {
    clearTimeout(w.timer);
    w.retry = ms === again;
    w.timer = stopped ? null : setTimeout(send, ms, w);
  }
  function keep(id, source, name = null) {
    const w = at(id);
    w.state = { source, name: name === null ? null : cleanName(name) };
    w.unsent = true;
    if (!w.timer || w.retry) later(w, wait);
    return new Promise(resolve => w.waiting.push(resolve));
  }
  function pause(w) {
    w.paused = true;
    clearTimeout(w.timer);
    w.timer = null;
    return w.sending;
  }
  function goOn(w) {
    w.paused = false;
    if (w.unsent) later(w, wait);
  }

  // Everything else asked for one id happens one after the other, in the order it was asked for.
  function inTurn(id, job) {
    const turn = (turns.get(id) ?? ready).then(job).catch(error => { console.error(error); return { id, became: 'refused', ...refuse('failed') }; });
    turns.set(id, turn);
    turn.then(() => { if (turns.get(id) === turn) turns.delete(id); });
    return turn;
  }

  const open = id => inTurn(id, async () => {
    moved.delete(id);
    if (there(id) && !isLocked(id) && !work.get(id)?.unsent && saysNothingNew(id, there(id))) await clear(id, there(id).rev);
    const held = work.get(id), file = there(id), now = made.drawing(id);
    if (held?.unsent) return { source: held.state.source, name: held.state.name ?? held.named ?? held.called ?? null, from: 'draft' };
    if (isLocked(id)) return refuse('locked');
    if (!file) {
      if (!now) return refuse('gone');
      if (now.locked) return refuse('locked');
      if (!now.source) return refuse('no-drawing');
    }
    work.delete(id);
    if (taken.get(id)?.w === held) taken.delete(id);           // (it's back already)
    begin(at(id), file);
    return file ? { source: file.source, name: file.name ?? now?.name ?? null, from: 'draft' } : { source: now.source, name: now.name, from: 'companion' };
  });

  // ---------- Use it ----------
  // In this order: the drawing is kept as it is now, the companion is saved and looked at, a new one goes on screen,
  // and then the draft goes, if it's still the one from the beginning. Whatever fails, it stays.
  function use(id, what) {
    const w = at(id);
    keep(id, what.source, what.name);                          // (right away: whatever is colored from here on is newer)
    const state = w.first = w.state;
    return inTurn(w.id, () => useNow(id, w, state, what));
  }
  async function useNow(id, w, state, { design, source }) {
    await send(w);
    if (w.refused && !state.base) return refused(w, w.refused.code);   // (what became of a newer one is its own matter)
    const draft = w.id, { rev, text } = state.base ?? w.base ?? {};
    if (!text || work.get(draft) !== w) return refused(w, 'failed');   // (nothing was drawn, or it was discarded)
    const its = mark(source), called = nameIn(w, state.name);
    const isHere = one => { const now = made.drawing(one); return !!now?.source && mark(now.source) === its; };
    // (The same drawing: a use that was stopped before its draft went.)
    const fits = now => mark(now) === w.was || mark(now) === its;
    let into = draft, done;
    if (made.drawing(into)) done = await made.changeDrawn(into, { design, source, name: called }, fits);
    else done = w.was === null ? await made.addDrawn(into, { design, source, name: called }) : refuse('gone');
    // Somebody has changed or deleted it meanwhile, or did so right after: then it's a companion of its own.
    if (['changed', 'gone', 'newer'].includes(done.refused?.code) || (done.id && !isHere(into))) {
      into = newMadeId();
      done = await made.addDrawn(into, { design, source, name: state.name === '' ? null : called ?? w.called });
      if (done.id && !isHere(into)) done = refuse('gone');
    }
    // (It can look like this all the same, when its old look couldn't be saved again: the next try goes on from there.)
    if (isHere(draft)) w.was = its;
    if (done.refused) return { id: draft, became: 'refused', ...refuse(done.refused.code, 'failed', 'made.draft.use.') };

    await w.sending;
    w.paused = true;                                           // (what is colored from here on is a draft of the companion as it is now)
    const last = there(draft);
    let gone = null;
    if (last?.rev === rev && mark(last.source) === its && done.onScreen !== false) {
      gone = await clear(draft, rev);
    }
    if (work.get(draft) === w) {
      if (into !== draft && last && last.rev === w.base.rev && !gone) w.old = { id: draft, rev: last.rev };   // (a newer one, kept meanwhile)
      if (into !== draft) move(w, into);
      if (into !== draft || gone) w.base = { rev: gone && into === draft ? gone.rev : 0, text: null };
      // (Given the same name again, the companion keeps the one it has by now.)
      Object.assign(w, { was: its, called: state.name || made.drawing(into)?.name || null, named: null, unsent: w.state !== state });
    }
    goOn(w);
    const { onScreen, unsaved } = done;
    return { id: into, became: into === id ? 'kept' : 'as-new', ...(into !== id && { from: id, text: t('made.draft.usedAsNew') }),
      ...(onScreen !== undefined && { onScreen }), ...(unsaved && { unsaved }) };
  }

  // ---------- discarding, deleting, and undo ----------
  // What was taken away and what this page holds beyond it are two things, and w has both: w.base is the draft the host
  // took, w.state how the drawing was on this page by then, w.unsent whether that is more than the host has.

  // Takes the draft away, with what this page holds of it. Resolves to null, or to the code for why not. "discard" takes
  // the one that is open here, or with none open the one the list shows; "remove" takes any.
  async function take(id, by) {
    let w = work.get(id);
    const isOthers = () => !!there(id) && there(id).rev !== w.base?.rev;   // this page has only heard of it, not read it
    function no(why) {
      if (w) goOn(w);
      if (w && !w.unsent && isOthers()) work.delete(id);       // (nothing is open here any more: the next try takes it)
      return why;
    }
    if (w?.unsent && isOthers()) await send(w);                // (then its work goes on as new, as with any save)
    if (w) await pause(w);
    if (w && (w.id !== id || isOthers())) {
      no();
      if (by === 'discard' || work.has(id)) return 'changed';
      w = null;
    }
    const file = there(id);
    if (!file && !w?.unsent) return no('gone');
    if (file) {
      try { await store.ask(host.drafts.remove(id, by === 'discard' ? file.rev : undefined)); } catch (error) {
        // (Another program wrote over the file this page's drawing was in, so the host has it no more: it isn't kept.)
        if (by === 'remove' && error?.code === 'changed' && w?.base?.text && there(id) && mark(there(id).source) !== mark(w.state.source)) w.unsent = true;
        if (there(id)) return no(error?.code === 'newer' ? 'locked' : error?.code ?? 'failed');
      }
    }
    if (w) work.delete(id); else w = begin(blank(id), file);
    if (file) w.base = { rev: files.get(id).rev, text: file.text };
    for (const resolve of w.waiting.splice(0)) resolve({ id, became: 'discarded' });
    taken.set(id, { by, w });
    return null;
  }
  // The undo of that. The host brings the draft back, and this page goes on with it only if it's the one its work was
  // painted on. Anything else that is there by now stays as it is, also what was begun here since: then the work goes on
  // beside it as a new one. Resolves to where the drawing is, { id } or as from keep with "as-new", or to why not.
  // Until then its work counts as this page's again: a window that closes meanwhile waits for it.
  // on: the number of the deletion, for one from the host's list (restoreDeleted).
  async function bringBack(id) {
    const { w, on } = taken.get(id);
    returning.set(w, id);
    try { return await broughtBack(id, w, on); } finally { returning.delete(w); }
  }
  async function broughtBack(id, w, on) {
    if (work.has(id)) await send(work.get(id));                // (begun here since; or it's w, when an undo that failed gave it back)
    if (w.id === id) await pause(w);
    let why = null, isBack = false;
    if (w.id === id && w.base?.text && !there(id)) {
      try { await store.ask(host.drafts.restore(id, ...(on === undefined ? [] : [on]))); isBack = true; } catch (error) {
        why = error?.code;
        w.unsent ||= why === 'not-found';                      // (the host has it no more, but this page does)
      }
    }
    w.paused = false;
    const file = there(id), isIt = !!file && file.text === w.base?.text, isFree = !work.has(id) || work.get(id) === w;
    isBack ||= isIt;
    if (w.id === id && isFree && (isIt || !file)) {
      if (file) w.base = { rev: file.rev, text: file.text };
      if (file || w.unsent) { work.set(id, w); await send(w); }
      if (w.base?.text && w.id === id && !there(id)) return refuse(why, 'not-restored');   // (and can be asked for again)
    } else if (w.id === id && (w.unsent || !isBack)) await beside(w);
    taken.delete(id);
    if (isBack || w.id === id) return { id };
    return w.refused ? { refused: w.refused } : asNewIn(w, id, 'made.draft.backAsNew');
  }
  // Under an id of its own from here on, also when it can't be saved yet. The first answer after that says so.
  function beside(w) {
    Object.assign(w, { id: newMadeId(), from: w.id, was: null, named: (w.state.name ?? w.named ?? w.called) || null, called: null, base: { rev: 0, text: null }, unsent: true });
    work.set(w.id, w);
    return send(w);
  }

  const discard = id => inTurn(id, async () => {
    const why = isLocked(id) ? 'locked' : await take(id, 'discard');
    // (What the host says about it is about deleting. The words for a save would be wrong here.)
    return why ? refuse(['locked', 'gone', 'changed'].includes(why) ? why : 'not-deleted') : { id };
  });
  const undoDiscard = id => inTurn(id, async () => (taken.get(id)?.by === 'discard' ? bringBack(id) : refuse('gone')));
  // A companion and its draft, for the menu's Delete and its undo (made.remove and made.restore). The draft goes first
  // and comes first, so a stop in between leaves something that can be seen. A locked draft stays.
  // draft in an answer: why the draft couldn't come back, when the companion is there. restore tries it again.
  // rev: the number of the companion's deletion, as remove gave it; without it, that of the last one here.
  const remove = id => inTurn(id, async () => {
    const away = () => (isLocked(id) ? 'gone' : take(id, 'remove'));
    let why = await away();
    // (The host has just found another one there. That one goes too, and what this page still had goes on beside it.)
    if (why === 'changed') why = await away();
    if (why && why !== 'gone') return refuse('not-deleted');
    const answer = await made.remove(id), back = answer.refused && !why ? await bringBack(id) : null;
    if (answer.id) deletions.set(id, answer.rev);
    return back?.refused ? { ...answer, draft: back.refused } : answer;
  });
  const restore = (id, rev) => inTurn(id, async () => {
    const back = taken.get(id)?.by === 'remove' ? await bringBack(id) : null, answer = await made.restore(id, rev ?? deletions.get(id));
    return back?.refused && answer.id ? { ...answer, draft: back.refused } : answer;
  });

  // ---------- the deleted ones ----------
  // The ones that were deleted and can be brought back, for the menu: { rows, more, days } as made.deleted gives them, or
  // null when the host has no such list. A companion's row has the drawing that went with it: draft { rev, text, name,
  // was, source, at }, or null. Any other unfinished one (its companion never was, is there, or went later) has a row of
  // its own: rev and design null, and source for its picture. A list that can't be read leaves the other one as it is.
  async function deleted() {
    await ready;
    const listed = (list, whose) => Promise.resolve().then(list).catch(error => { console.error(`The deleted ${whose} can't be listed:`, error); return null; });
    const [ones, drafts] = await Promise.all([listed(() => made.deleted?.(), 'companions'), listed(() => host.drafts.deleted?.(), 'drafts')]);
    if (!ones && !drafts) return null;
    const rows = (ones?.rows ?? []).map(row => ({ ...row, draft: null }));
    function add({ id, rev, text, at: when }) {
      const read = readDraft(text), at = Number.isFinite(when) ? when : null, row = rows.find(one => one.id === id), its = row ? row.source : made.drawing(id)?.source;
      // (One that was used went the same way: its companion looks like that. So nothing would come back with it.)
      if (!isMadeId(id) || read.problem || read.locked || there(id) || isLocked(id) || work.get(id)?.unsent || (its && mark(its) === mark(read.source))) return;
      const draft = { rev, text, at, ...read };
      if (row && Math.abs(row.at - at) <= TOGETHER) Object.assign(row, { draft, at: Math.max(row.at, at) || null });
      else rows.push({ id, rev: null, at, name: draft.name ?? row?.name ?? made.drawing(id)?.name ?? null, design: null, source: draft.source, draft });
    }
    for (const one of drafts?.all ?? []) try { add(one); } catch (error) { console.error(error); }
    return { rows: rows.sort((a, b) => b.at - a.at), more: !!(ones?.more || drafts?.more), days: ones?.days ?? null };
  }
  // Brings one of these rows back: a companion with its drawing, as `restore` does, or only a drawing. Answers like
  // `restore`, or for a drawing alone like `undoDiscard`. What this page still has of the drawing itself comes back.
  const restoreDeleted = ({ id, rev, name, draft }) => inTurn(id, async () => {
    const had = taken.get(id);
    if (draft && !had?.w.unsent && had?.w.base?.rev !== draft.rev) {
      const w = begin(blank(id), draft);
      w.called ??= name;
      taken.set(id, { by: rev === null ? 'discard' : 'remove', w, on: draft.rev });
    }
    const back = draft || had?.by === 'remove' ? await bringBack(id) : null;
    if (rev === null) return back;
    const answer = await made.restore(id, rev);
    return back?.refused && answer.id ? { ...answer, draft: back.refused } : answer;
  });

  // ---------- for the list ----------
  // [{ id, name, new, locked, source }]. new: there is no companion yet. name null: it has none so far. source: for its
  // picture, also of a drawing nothing can be built of yet; null when a locked one can't be shown.
  function all() {
    const list = new Map();
    const add = (id, name, source, locked = false) => { const now = made.drawing(id); list.set(id, { id, name: name || now?.name || null, new: !now, locked, source }); };
    for (const id of left) add(id, null, null, true);
    for (const id of files.keys()) {
      const file = there(id);
      if (file && (file.locked || !saysNothingNew(id, file))) add(id, file.name, file.source, file.locked);
    }
    for (const [id, w] of work) if (w.unsent && !isLocked(id) && !isNothing(w, w.state.source)) add(id, w.state.name ?? w.named, w.state.source);
    return [...list.values()];
  }
  // What this page holds and the host hasn't confirmed: changed, waiting, under way or refused. text: why, when it was refused.
  const unsent = () => [...new Set([...work.values(), ...returning.keys()])].filter(w => w.unsent).map(w => ({ id: w.id, text: w.refused?.text ?? null }));

  return {
    ready, open, keep, use, discard, undoDiscard, remove, restore, deleted, restoreDeleted, all, unsent,
    // Sends all of that now, for a page that is hidden or closed. Resolves to what is unsent then. refused: false asks no
    // more for what was refused before (that is tried again on its own).
    async flush({ refused: also = true } = {}) {
      const undone = [...returning].filter(([w]) => w.unsent).map(([, id]) => turns.get(id));
      // (What "Use it" was pressed with went first: then the newer one too.)
      const all = async w => { await send(w); if (w.unsent && !w.refused && w.sent !== w.state) await send(w); };
      await Promise.all([...undone, ...[...work.values()].filter(w => w.unsent && (also || w.sending || !w.refused)).map(all)]);
      return unsent();
    },
    // The ones left out, [{ id, problem, file }]: "damaged" (put aside), and with id null "unreadable": there was no list.
    problems: () => [...problems, ...[...files].filter(([, { problem }]) => problem).map(([id, { problem }]) => ({ id, problem }))],
    // fn(id, answer) hears of every change of a draft; answer as from keep, when it's about one this page has sent.
    on(fn) { listeners.add(fn); return () => listeners.delete(fn); },
    // Nothing is sent or heard any more.
    stop() { stopped = true; store.stop(); for (const w of work.values()) clearTimeout(w.timer); },
  };
}
