// Coloring a companion in the menu (panel.js, with the host's `drawing`): how the editor is opened for one, what becomes of
// what is colored there, and everything the list and the pages show of those that aren't finished. The host brings the
// editor and the drafts (maker/editor/, maker/drafts.js); nothing here imports from maker/.
//
// The editor's place over the list and the page, and what holds from opening it until it's left, whichever way, is in
// visits.js, for whatever else is colored in the menu too. Here is what is so for a companion only (mine).
import { can } from '../engine/catalog.js';
import { newMadeId } from '../engine/made-name.js';
import { makeCompanion } from '../engine/companion.js';
import { asChosen } from '../engine/settings.js';
import { t } from './strings.js';
import { afterPaint, buttonOf, h, icon, noteOf } from './dom.js';
import { lazyPicture } from './portrait.js';
import { companionName } from './content.js';
import { createVisits } from './visits.js';

const NEW = { design: { body: {} } };        // one that is no companion yet, so its switches are as they are at first

// ctx: { drafts (maker/drafts.js), open(root, options) (createEditor), check (maker/stage-check.js), build (maker/plans/free.js),
//   copy: { of(design) (maker/copy.js: copyOf), offered(id) (whether it gives something for that one) } or nothing: then none is offered,
//   made, runtime, undo (undo.js), redraw(), focus(key, …) as in made.js, show(id) opens a companion's page,
//   opened(el) and closed(el, hadFocus): the panel puts the editor's place over the menu and takes it away again,
//   settled() resolves once the names that are typed are kept, tellScreen(id, answer) and deletedChanged() (made.js),
//   did(change): something was discarded here, as in made.js }.
export function createDrawingMenu(ctx) {
  const { drafts, made, runtime, undo, redraw } = ctx;
  const visits = createVisits(ctx), { during, tell } = visits;
  let copying = null;                        // { id, stop() }: one of ours that a copy is being made of
  const clipboard = { piece: null };         // what was copied in the editor: for the next drawing too
  const gone = new Map();                    // id -> { id, name, new, source }: discarded, while there is an Undo or something to say
  const failed = new Map();                  // id -> why it couldn't be discarded
  const places = new Map();                  // id -> its place in the lists: the order they came in
  const unnamed = () => t('made.myDrawing');

  // ---------- which ones there are ----------
  function all() {
    const list = drafts.all();
    for (const { id } of list) if (!places.has(id)) places.set(id, places.size);
    return list.sort((a, b) => places.get(a.id) - places.get(b.id));
  }
  const find = id => all().find(one => one.id === id) ?? null;
  const nameOf = id => find(id)?.name ?? made.drawing(id)?.name ?? unnamed();

  // ---------- the visit ----------
  // Its own: canChoose, nothing is there yet, so somebody may take a ready shape in it (leaving). way: which page of the first question
  // it began from then, if any. opensWith: { source, name, begins (as in createEditor) }. whenKept: see openNew. (used: what it is as a
  // companion now, whether it's opened from there or with what isn't finished.)
  const mine = visits.add({
    what: 'source',
    open: (v, on) => {
      const { source, begins, name } = v.opensWith, editor = ctx.open(v.el, { source, begins, used: made.drawing(v.id)?.source ?? null, name: name ?? '', check: ctx.check, clipboard, isOn: action => can(asChosen(runtime.inspect.all[v.id] ?? NEW), action), ...on });
      v.el.addEventListener('companions:begun', ({ detail: { way } }) => begun(v, way));
      return editor;
    },
    keep: (v, source, name) => drafts.keep(v.id, source, name),
    use: (v, about) => drafts.use(v.id, about),
    unsent: () => drafts.unsent().filter(({ kind }) => !kind),
    isAbout: (v, { id }) => v.id === id,
    nameOf: ({ id }) => nameOf(id),
    companion: ({ id }) => id,
    // A page of the first question goes back to the question, and only from there out.
    stepBack: v => tellStart(v, 'back'),
    // A ready shape that has a name is kept too: choosing it was no step. A copy of one of ours that was only looked at isn't, whatever
    // its name: it's there again with one click.
    leaving(v, { source, name }) { if (v.canChoose && v.way !== 'companion' && !v.last && source && name) drafts.keep(v.id, source, name); },
    // To where it was opened from; to its companion's page when it became one meanwhile, since that shows what isn't finished.
    back({ id, from, isOut, whenKept }) {
      if (isOut) ctx.show(id); else if (whenKept && find(id)) whenKept(); else redraw();
      ctx.focus(from, `continue:${id}`, `roster:${id}`, 'made:color');
    },
    through: ({ id }, answer) => ctx.tellScreen(id, answer),
    since: ({ id }) => t(isOn(id) ? 'made.sinceOn' : 'made.sinceOff'),
    used({ id }) {
      ctx.show(id);
      undo.say(t(isOn(id) ? 'made.added' : 'made.changed', { name: made.drawing(id)?.name ?? unnamed() }));
      ctx.focus('hero:onScreen', `onscreen:${id}`);   // (its switch, in the list where its page has none)
    },
  });
  const isOn = id => runtime.getOptions().companions.includes(id);
  const begin = (id, { source, begins = false, name }, from, canChoose, whenKept = null) => mine.begin({ id, from, canChoose, way: null, whenKept, opensWith: { source, begins, name }, label: source ? t('made.coloring', { name: name || unnamed() }) : t('made.color') });

  // from: the key (data-focus) of what opened it.
  async function open(id, from) {
    let found = { source: null, name: '' };
    if (id) {
      found = await mine.find({ id }, () => drafts.open(id));
      if (!found) return;
      undo.drop(`discard:${id}`);
      gone.delete(id);
      failed.delete(id);
    }
    begin(id ?? newMadeId(), found, from, !id);
  }
  const draw = () => open(null, 'made:color');
  // A new one that begins as a copy of one of ours. Making that takes up to a tenth of a second, in which the button says so.
  function openCopy(id, from) {
    const { design } = runtime.inspect.all[id], name = companionName(design), isWanted = visits.next();
    if (copying) copying.stop();
    const stop = afterPaint(() => {
      copying = null;
      if (!isWanted()) { redraw(); return; }                   // (something else was opened meanwhile)
      let copy = null;
      try { copy = ctx.copy.of(design); } catch (error) { console.error(error); }
      if (!copy) { tell(t('made.noCopy', { name })); return; }
      begin(newMadeId(), { source: copy.source, begins: true, name: t('editor.myCopy', { name }) }, from, false);
    });
    copying = { id, stop };
    undo.say(t('made.copying', { name }));
    redraw();
  }
  // A new one that is there already, { source, name } (made of an app's icon: app-icons.js). whenKept(): opens the page the way back leads
  // to once something was changed, and so is kept: one that has it among the unfinished ones.
  const openNew = (what, from, whenKept) => { begin(newMadeId(), { ...what, begins: true }, from, false, whenKept); };
  // A new one from a picture somebody has (a File): the editor opens on the page for that, with the picture on it. That page
  // hears of it by an event (OPEN_PICTURE in maker/editor/start.js), as createEditor has no option for it.
  function openPicture(file, from, whenKept) {                 // (whenKept: as for openNew)
    const v = begin(newMadeId(), { source: null, name: '' }, from, true, whenKept);
    if (v) tellStart(v, 'picture', file);
  }
  // Tells the first question something, when that or one of its pages is on the screen. Gives whether it did it.
  function tellStart(v, what, detail = null) {
    const start = v.el.querySelector('.ed-start');
    return !!start && !start.dispatchEvent(new start.ownerDocument.defaultView.CustomEvent(`companions:${what}`, { detail, cancelable: true }));
  }
  // Something was chosen at the first question (BEGUN in maker/editor/start.js), and it's on the grid. A picture's drawing is kept
  // from here on, like a step: somebody chose its part, its size and its colors. (Also after an Undo that leads back to the question.
  // What is chosen there next takes its place as soon as it's kept.)
  function begun(v, way) {
    Object.assign(v, { way, last: null });
    if (way !== 'picture') return;
    v.last = v.editor.now();
    drafts.keep(v.id, v.last.source, v.last.name);
    drafts.flush();                                            // (no other step comes right after it that would be worth waiting for)
  }
  const offDrafts = drafts.on((id, answer) => {
    if (answer?.became === 'as-new' && places.has(answer.from) && !places.has(answer.id)) places.set(answer.id, places.get(answer.from));
    if (!mine.heard({ id, ...answer })) redraw();              // (nothing behind the editor needs drawing after every stroke)
  });

  // ---------- discarding ----------
  const discarding = new Set();              // ids: a second press on the same one asks for nothing
  async function discard(one, byKey) {
    const { id } = one, its = { ...one, name: one.name ?? unnamed() };
    if (discarding.has(id)) return;
    discarding.add(id);
    const answer = await takeAway(its).finally(() => discarding.delete(id));
    if (answer.refused) {
      failed.set(id, answer.refused.text);
      undo.say(answer.refused.text);
      redraw();
      return;
    }
    did(its);
    if (byKey) ctx.focus(`undo:draft:${id}`); else ctx.focus('made:color', 'made:edit');
  }
  // Takes it away, with the Undo in its place.
  async function takeAway(one) {
    const { id, name } = one, answer = await during(drafts.discard(id));
    if (answer.refused) return answer;
    failed.delete(id);
    ctx.deletedChanged?.();
    offerBack({ ...one, text: one.new ? t('made.discarded', { name }) : t('made.changesDiscarded') });
    return answer;
  }
  function offerBack(one) {
    gone.set(one.id, one);
    undo.offer(`discard:${one.id}`, one.text, () => bringBack(one), { key: `undo:draft:${one.id}` });
  }
  // Gives the id it's back under, or null.
  async function bringBack(one) {
    const { id } = one, answer = await during(drafts.undoDiscard(id));
    if (answer.refused) {
      const over = answer.refused.code === 'gone';
      if (over) { gone.delete(id); tell(`${one.name}: ${answer.refused.text}`); } else { offerBack({ ...one, text: answer.refused.text }); ctx.focus(`undo:draft:${id}`); }
      return null;
    }
    gone.delete(id);
    failed.delete(id);
    ctx.deletedChanged?.();
    redraw();
    ctx.focus(`continue:${answer.id}`);
    return answer.id;
  }
  // The menu's own Undo can bring it back, too, for as long as nobody else did or began a new one. Redo discards it only as it came back: what
  // was colored since stays.
  function did(one) {
    let its = one, was = null;               // was: what it looked like when it came back
    const looks = () => JSON.stringify(find(its.id)?.source);
    ctx.did?.({ name: t('made.discardOne', { name: one.name }), untouched: isBack => (isBack ? !!find(its.id) && looks() === was : gone.has(its.id) && !find(its.id)),
      async back() {
        const id = await bringBack(its);
        if (id === null) return false;
        its = { ...its, ...find(id), name: its.name, id };
        was = looks();
        return true;
      },
      again: () => takeAway(its) });
  }
  const goneOne = id => { const one = gone.get(id), offered = one && undo.offered(`discard:${id}`); return offered && !find(id) ? { ...one, offered, button: undo.beside(`discard:${id}`) } : null; };

  // ---------- what the list and the pages show ----------
  // (Buttons as plain data: buttonOf in dom.js.)
  const go = (one, key, primary) => ({ focus: key, kind: primary ? 'primary' : '', label: t('made.continueWith', { name: one.name ?? unnamed() }), sign: 'change', text: t('made.continue'), does: () => open(one.id, key) });
  const drop = one => ({ focus: `discard:${one.id}`, kind: 'quiet', label: t('made.discardOne', { name: one.name ?? unnamed() }), text: t('made.discard'), does: byKey => discard(one, byKey) });

  // On a companion's page: the button that changes it, in the row beside On screen, and under that what isn't finished.
  // edit, about: the same as plain data. about gives what isn't finished, or null.
  function edit(me) {
    const { id } = me.design, its = made.isMade(id) ? made.drawing(id) : null;
    if (!its?.source || its.locked || find(id)) return null;
    return { focus: 'made:edit', kind: 'edit', title: t('made.editTitle'), sign: 'change', text: t('made.edit'), does: () => open(id, 'made:edit') };
  }
  const editButton = me => { const button = edit(me); return button && buttonOf(button); };
  // At the end of the page of one of ours: a copy of it to begin with.
  const canCopy = id => !!ctx.copy && !made.isMade(id) && !!ctx.copy.offered(id);
  function copyButton(me) {
    const { id } = me.design;
    if (!canCopy(id)) return null;
    const isBusy = copying?.id === id;
    return h('button', { type: 'button', class: 'btn copy', 'data-focus': 'made:copy', 'aria-busy': isBusy ? 'true' : null, onclick: () => { if (copying?.id !== id) openCopy(id, 'made:copy'); } }, icon('change'), isBusy ? t('made.copying', { name: companionName(me.design) }) : t('made.copyThis'));
  }
  function about(me) {
    const { id } = me.design, one = made.isMade(id) ? find(id) : null, back = goneOne(id);
    if (back) return { text: back.text, buttons: back.offered.does ? [{ focus: back.offered.key, kind: 'undo', sign: 'undo', text: t('undo'), does: back.offered.does }] : [] };
    if (!one) return null;
    if (one.locked) return { text: t('made.draft.no.locked') };
    return { bold: t('made.unfinishedChanges'), text: failed.get(id) ?? '', buttons: [go(one, `continue:${id}`, true), drop(one)] };
  }
  function unfinishedNote(me) {
    const back = goneOne(me.design.id);
    return back ? h('div', { class: 'note one-line' }, h('p', {}, back.text), back.button) : noteOf(about(me));
  }

  // For the page with everything somebody made (menu/pages/make-yours.js), as in skins-menu.js: the new ones as rows, and what is to be said of the
  // unfinished changes of one that is kept.
  function theirs() {
    const row = ({ id, ...one }) => ({ kind: 'companion', id, for: null, name: one.name ?? unnamed(), isNew: true, isUnfinished: true, locked: one.locked ? t('made.draft.no.locked') : null, focus: `continue:${id}`, look: null, picture: size => pictureOf(one, size), says: failed.get(id) ?? null,
      does: { open: key => open(id, key), ...(!one.locked && { discard: byKey => discard({ id, ...one }, byKey) }) } });
    const away = [...gone.keys()].map(goneOne).filter(Boolean).map(({ offered, ...one }) => ({ ...one, undo: offered.does ? { focus: offered.key, does: offered.does } : null }));
    return { rows: [...all().filter(one => one.new).map(row), ...away.filter(one => one.new).map(({ id, name, text, undo: back }) => ({ kind: 'companion', id, for: null, name, gone: { text, undo: back } }))],
      lines: away.filter(one => !one.new).map(({ id, name, text, undo: back }) => ({ key: `away ${id}`, bold: name, text, buttons: back ? [{ ...back, text: t('undo'), sign: 'undo', kind: 'undo' }] : [] })) };
  }
  // The way into the editor for one that is kept, and what isn't finished of it: { isUnfinished, locked, says, open(key), discard(byKey) or null }. Null for one
  // that isn't colored there (it's made of a player skin's file, say).
  function way(id) {
    const its = made.isMade(id) ? made.drawing(id) : null, one = find(id);
    if (one) return { isUnfinished: true, locked: one.locked ? t('made.draft.no.locked') : null, says: failed.get(id) ?? null, open: key => open(id, key), discard: one.locked ? null : byKey => discard(one, byKey) };
    return its?.source && !its.locked ? { isUnfinished: false, locked: null, says: null, open: key => open(id, key), discard: null } : null;
  }

  // On "Make your own": the card to begin with, and under its button the new ones that aren't finished.
  function card() {
    const list = all().filter(one => one.new), ids = [...list.map(({ id }) => id), ...[...gone.keys()].filter(id => gone.get(id).new && goneOne(id))];
    ids.sort((a, b) => places.get(a) - places.get(b));
    return h('section', { class: 'card color', 'aria-label': t('made.color') },
      h('div', { class: 'color-start' }, h('div', {}, h('h2', {}, t('made.color')), h('p', {}, t('made.colorSub'))),
        h('button', { type: 'button', class: 'btn primary', 'data-focus': 'made:color', onclick: draw }, icon('change'), t('made.colorStart'))),
      ids.length ? h('div', { class: 'unfinished', role: 'group', 'aria-label': t('made.unfinished') }, h('h3', {}, t('made.unfinished')), ids.map(row)) : null);
  }
  function row(id) {
    const back = goneOne(id);
    if (back) return h('div', { class: 'draft' }, h('p', { class: 'draft-name' }, back.text), back.button);
    const one = find(id), why = one.locked ? t('made.draft.no.locked') : failed.get(id);
    return h('div', { class: 'draft' }, h('span', { class: 'draft-pic' }, pictureOf(one, { w: 48, h: 44 })),
      h('div', { class: 'draft-name' }, h('b', { dir: 'auto' }, one.name ?? unnamed()), why ? h('small', {}, why) : null),
      one.locked ? null : h('div', { class: 'draft-does' }, buttonOf(go(one, `continue:${id}`)), buttonOf(drop(one))));
  }

  // ---------- pictures ----------
  // The companion it would be now; when nothing can be built of it yet, the squares of its front; an empty one, its grid.
  // (source -> { size: its canvas }: as long as the drawing is the same its picture is the same element, so the list
  // draws nothing again. A changed drawing is another source.)
  const pictures = new WeakMap();
  function drawn(source) {
    const { design } = ctx.build(source, { name: 'draft' }), instead = () => squares(source);
    if (design) try { return [design, makeCompanion(design, 1).look, undefined, undefined, undefined, instead]; } catch (error) { console.error(error); }
    return instead();
  }
  function pictureOf({ source }, size) {
    if (!source) return null;                // (a locked one can't be shown)
    if (!pictures.has(source)) pictures.set(source, {});
    return (pictures.get(source)[`${size.w}x${size.h}`] ??= lazyPicture(() => drawn(source), size));
  }

  return {
    visits,                                  // for whatever else is colored in the menu: there is one for all of it
    get isOpen() { return visits.isOpen; },
    leave: visits.leave, notices: visits.notices, focus: visits.focus, finish: visits.finish, unsaved: visits.unsaved,
    card, edit, about, editButton, copyButton, unfinishedNote, pictureOf,
    // For the list: the new ones, and the ids of the companions with something unfinished.
    list() {
      const every = all();
      return { fresh: every.filter(one => one.new).map(one => ({ ...one, name: one.name ?? unnamed() })), changed: new Set(every.filter(one => !one.new).map(({ id }) => id)) };
    },
    colored: id => find(id)?.source ?? null, // what isn't used yet of that one
    theirs, way,
    draw,                                    // a new one, as from its button on "Make your own"
    openDraft: id => open(id, `roster:${id}`),
    canCopy,
    get copying() { return copying?.id ?? null; },
    openCopy, openNew, openPicture,
    // Files that were dropped on the menu. True when the first question is there and takes them, for a picture to begin with (DROPPED in
    // maker/editor/start.js). When that turns out to be a player skin, it calls otherwise().
    takeFiles: (files, otherwise) => !!mine.open && tellStart(mine.open, 'dropped', { files, otherwise }),
    // Whether they would be taken for that, so that whoever holds one over the menu can be told what is asked for.
    takesPicture: () => !!mine.open?.el.querySelector('.ed-start [data-focus="start:from:picture"], .ed-start .ed-way-picture'),
    problems: () => drafts.problems().map(one => ({ ...one, isDraft: true })),
    destroy() { copying?.stop(); visits.leave(); offDrafts(); },
  };
}

// The front of a drawing as it was colored, cut to its squares; an empty one as a small checkered grid.
function squares({ front, colors }) {
  const { art } = front, cells = art.flatMap((line, r) => [...line].map((ch, c) => ({ c, r, color: colors[ch] })).filter(({ color }) => color));
  const isEmpty = !cells.length, at = isEmpty ? art.flatMap((line, r) => [...line].map((_, c) => ({ c, r, color: (c + r) % 2 ? 'rgba(128, 128, 128, .16)' : 'rgba(128, 128, 128, .34)' }))) : cells;
  const left = Math.min(...at.map(({ c }) => c)), top = Math.min(...at.map(({ r }) => r));
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(...at.map(({ c }) => c)) - left + 1;
  canvas.height = Math.max(...at.map(({ r }) => r)) - top + 1;
  const g = canvas.getContext('2d');
  for (const { c, r, color } of at) { g.fillStyle = color; g.fillRect(c - left, r - top, 1, 1); }
  return { canvas, w: canvas.width, h: canvas.height };
}
