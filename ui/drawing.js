// Coloring a companion in the menu (panel.js, with the host's `drawing`): the editor's place over the list and the page,
// what happens to what is colored there, and everything the list and the pages show of those that aren't finished. The
// host brings the editor and the drafts (maker/editor/, maker/drafts.js); nothing here imports from maker/.
//
// A visit is one time in the editor: from opening it until it's left, whichever way. Its element and its editor are made
// once and nobody else touches them. Every way out goes through leave(), which ends what is open and has it kept. What is
// answered after that only changes the lists, and says what failed or went on as another one: it opens no page and moves
// no focus.
import { can } from '../engine/catalog.js';
import { newMadeId } from '../engine/made-file.js';
import { makeCompanion } from '../engine/companion.js';
import { lookFor } from '../engine/skins.js';
import { t } from './strings.js';
import { afterPaint, h, icon, note } from './dom.js';
import { lazyPicture } from './portrait.js';
import { companionName } from './content.js';
import { colorsOf } from './swatches.js';

const NEW = { design: { body: {} } };        // one that is no companion yet, so its switches are as they are at first

// ctx: { drafts (maker/drafts.js), open(root, options) (createEditor), check (maker/stage-check.js), build (maker/plans/free.js),
//   copy: { of(design) (maker/copy.js: copyOf), offered(id) (whether it gives something for that one) } or nothing: then none is offered,
//   made, runtime, undo (undo.js), redraw(), focus(key, …) as in made.js, show(id) opens a companion's page,
//   opened(el) and closed(el, hadFocus): the panel puts the editor's place over the menu and takes it away again,
//   settled() resolves once the names that are typed are kept, tellScreen(id, answer) and deletedChanged() (made.js) }.
export function createDrawingMenu(ctx) {
  const { drafts, made, runtime, undo, redraw } = ctx;
  let visit = null;                          // { id, el, editor, canChoose, last: { source, name } the last step it told, isOut (it's a companion by now), refused, note, off() }
  let copying = null;                        // { id, stop() }: one of ours that a copy is being made of
  let turn = 0;                              // counts what is opened and left: an opening that was overtaken doesn't come any more
  const clipboard = { piece: null };         // what was copied in the editor: for the next drawing too
  const uses = new Set();                    // the visits whose "Use it" is under way, also one that was left meanwhile
  const said = [];                           // what stays above the menu until it's closed: { text }
  const gone = new Map();                    // id -> { id, name, new, source }: discarded, while there is an Undo or something to say
  const failed = new Map();                  // id -> why it couldn't be discarded
  const places = new Map();                  // id -> its place in the lists: the order they came in
  const unnamed = () => t('made.myDrawing');
  // Every "Use it", Discard and Undo until it's answered, also when the editor was left meanwhile (finish). The one that
  // is still being checked in the editor counts from the press on.
  const underWay = new Set(), isBusy = () => underWay.size > 0 || !!visit?.editor.using();
  function during(work) {
    const done = work.then(() => {}, () => {});
    underWay.add(done);
    done.then(() => underWay.delete(done));
    return work;
  }

  // ---------- which ones there are ----------
  function all() {
    const list = drafts.all();
    for (const { id } of list) if (!places.has(id)) places.set(id, places.size);
    return list.sort((a, b) => places.get(a.id) - places.get(b.id));
  }
  const find = id => all().find(one => one.id === id) ?? null;
  const nameOf = id => find(id)?.name ?? made.drawing(id)?.name ?? unnamed();

  // Whether it couldn't be kept and still isn't, with those words. That stands above the menu for as long as it's so (notices).
  const isRefused = (id, words) => drafts.unsent().some(one => one.id === id && one.text && (!words || one.text === words));

  // ---------- the visit ----------
  // How the bar says what became of a step (maker/editor/editor.js: onChange). Why it isn't kept stands above the menu.
  const inBar = ({ became }) => (became === 'refused' ? false : became === 'empty' || became === 'discarded' ? null : true);
  const same = (a, b) => a.source === b.source && a.name === b.name;

  // from: the key (data-focus) of what opened it.
  async function open(id, from) {
    const now = ++turn;
    let found = { source: null, name: '' };
    if (id) {
      await ctx.settled();
      found = await drafts.open(id);
      if (now !== turn) return;
      if (found.refused) { tell(`${nameOf(id)}: ${found.refused.text}`); return; }
      undo.drop(`discard:${id}`);
      gone.delete(id);
      failed.delete(id);
    }
    leave();
    begin(id ?? newMadeId(), found, from, !id);
  }
  const draw = () => open(null, 'made:color');
  // A new one that begins as a copy of one of ours. Making that takes up to a tenth of a second, in which the button says so.
  function openCopy(id, from) {
    const { design } = runtime.inspect.all[id], name = companionName(design), now = ++turn;
    if (copying) copying.stop();
    const stop = afterPaint(() => {
      copying = null;
      if (now !== turn) { redraw(); return; }                  // (something else was opened meanwhile)
      let copy = null;
      try { copy = ctx.copy.of(design); } catch (error) { console.error(error); }
      if (!copy) { tell(t('made.noCopy', { name })); return; }
      leave();
      begin(newMadeId(), { source: copy.source, begins: true, name: t('editor.myCopy', { name }) }, from, false);
    });
    copying = { id, stop };
    undo.say(t('made.copying', { name }));
    redraw();
  }
  // A new one from a picture somebody has (a File): the editor opens on the page for that, with the picture on it. That page
  // hears of it by an event (OPEN_PICTURE in maker/editor/start.js), as createEditor has no option for it.
  function openPicture(file, from) {
    turn++;
    leave();
    begin(newMadeId(), { source: null, name: '' }, from, true);
    if (visit) tellStart(visit, 'picture', file);
  }
  // Tells the first question something, when that or one of its pages is on the screen. Gives whether it did it.
  function tellStart(v, what, detail = null) {
    const start = v.el.querySelector('.ed-start');
    return !!start && !start.dispatchEvent(new start.ownerDocument.defaultView.CustomEvent(`companions:${what}`, { detail, cancelable: true }));
  }
  // canChoose: nothing is there yet, so somebody may take a ready shape in it (takeOver). way: which page of the first question
  // it began from then, if any. begins: as in createEditor.
  function begin(id, { source, begins = false, name }, from, canChoose) {
    const v = { id, from, canChoose, way: null, isOut: false, refused: isRefused(id), moved: null, note: null, last: null };
    v.el = h('section', { class: 'companion-maker', 'aria-label': source ? t('made.coloring', { name: name || unnamed() }) : t('made.color') });
    visit = v;
    ctx.opened(v.el);
    try { v.editor = ctx.open(v.el, { source, begins, name: name ?? '', check: ctx.check, others: () => onScreen(v.id), clipboard,
      isOn: action => can(runtime.inspect.all[v.id] ?? NEW, action),
      onChange: (now, called) => { v.last = { source: now, name: called }; return drafts.keep(v.id, now, called).then(inBar); },
      onDone: about => during(use(v, about)),
      onBack: () => { if (visit === v) goBack(v); } }); } catch (error) {
      console.error(error);
      visit = null;
      ctx.closed(v.el);
      tell(t('made.no.failed'));
      return;
    }
    v.editor.focus();
    // Something was chosen at the first question (BEGUN in maker/editor/start.js), and it's on the grid. A picture's drawing is kept
    // from here on, like a step: somebody chose its part, its size and its colors. (Also after an Undo that leads back to the question.
    // What is chosen there next takes its place as soon as it's kept.)
    v.el.addEventListener('companions:begun', ({ detail: { way } }) => {
      Object.assign(v, { way, last: null });
      if (way !== 'picture') return;
      v.last = v.editor.now();
      drafts.keep(v.id, v.last.source, v.last.name);
      drafts.flush();                                          // (no other step comes right after it that would be worth waiting for)
    });
    // The page can be gone soon when it's hidden. Undo belongs to the editor, also from the top bar or where nothing has
    // the keyboard's focus.
    const page = v.el.ownerDocument, view = page.defaultView;
    const send = () => { takeOver(v); drafts.flush(); }, hidden = () => { if (page.hidden) send(); };
    const isEscape = e => e.key === 'Escape' && !e.defaultPrevented && !e.isComposing && !e.repeat;
    const keys = e => {
      const target = e.composedPath()[0], isUndo = (e.metaKey || e.ctrlKey) && !e.altKey && ['z', 'y'].includes(e.key.toLowerCase());
      if (v.el.contains(target) || !ctx.isOurs(target)) return;
      if (isEscape(e) && tellStart(v, 'back')) { e.preventDefault(); return; }
      if (!isUndo || e.defaultPrevented || target.matches?.('input, textarea, [contenteditable]')) return;
      e.preventDefault();
      v.el.querySelector('.companion-editor')?.dispatchEvent(new view.KeyboardEvent('keydown', { key: e.key, code: e.code, metaKey: e.metaKey, ctrlKey: e.ctrlKey, shiftKey: e.shiftKey, bubbles: true, cancelable: true }));
    };
    // Escape goes back when the editor had nothing to take back with it.
    const escape = e => {
      if (!isEscape(e)) return;
      e.preventDefault();
      e.stopPropagation();
      goBack(v);
    };
    page.addEventListener('visibilitychange', hidden);
    view.addEventListener('pagehide', send);
    page.addEventListener('keydown', keys);
    v.el.addEventListener('keydown', escape);
    v.off = () => { page.removeEventListener('visibilitychange', hidden); view.removeEventListener('pagehide', send); page.removeEventListener('keydown', keys); };
  }
  // Whose colors somebody may want too: the companions on screen, in the skin that was chosen for each (it can wear
  // another for a moment, trying on colors), but for the one that is being colored.
  const onScreen = id => runtime.getOptions().companions.filter(one => one !== id).map(one => runtime.inspect.all[one]).filter(Boolean)
    .map(({ design, skin }) => ({ name: companionName(design), colors: colorsOf(design, lookFor(design, skin)) }));
  // What is open is kept (it's told as a step), and so is a ready shape that has a name: choosing it was no step. A copy of one of
  // ours that was only looked at isn't, whatever its name: it's there again with one click.
  function takeOver(v) {
    const { source, name } = v.editor.now();
    if (v.canChoose && v.way !== 'companion' && !v.last && source && name) drafts.keep(v.id, source, name);
  }
  // Ends it, whichever way somebody goes: what is open is kept, and sent right away. Says whether there was one.
  function leave() {
    turn++;
    const v = visit;
    if (!v) return false;
    const hadFocus = v.el.contains(v.el.getRootNode().activeElement);
    takeOver(v);
    visit = null;
    v.editor.destroy();
    v.off();
    drafts.flush();
    ctx.closed(v.el, hadFocus);
    return true;
  }
  // One back, with Escape and with the editor's Back: from a page of the first question to the question, and only from there out.
  function goBack(v) { if (!tellStart(v, 'back')) back(); }
  // To where it was opened from; to its companion's page when it became one meanwhile, since that shows what isn't finished.
  function back() {
    const { id, from, isOut } = visit;
    leave();
    if (isOut) ctx.show(id); else redraw();
    ctx.focus(from, `continue:${id}`, `roster:${id}`, 'made:color');
  }

  // "Use it", with what was on the grid when it was pressed. What was colored since then is a draft of the companion that
  // comes out of it, and the editor stays open with that. Else on to its page.
  async function use(v, about) {
    v.note = v.moved = null;
    v.last ??= about;
    uses.add(v);
    const answered = drafts.use(v.id, about);
    if (!same(v.last, about)) drafts.keep(v.id, v.last.source, v.last.name);   // (colored while this was checked)
    redraw();
    const answer = await answered.finally(() => uses.delete(v)), { id, refused, text } = answer;
    const why = refused?.text ?? null, moved = answer.became === 'as-new' ? text : why && v.moved;
    const isSaid = !!why && isRefused(id, why);
    if (visit !== v) {
      for (const words of [!isSaid && why, moved]) if (words) tell(`${nameOf(id)}: ${words}`);
      if (!why) ctx.tellScreen(id, answer);
      return;
    }
    v.id = id;
    if (moved) tell(moved);
    if (why) { v.note = isSaid ? null : { text: why }; redraw(); return; }
    ctx.tellScreen(id, answer);
    v.isOut = true;
    v.editor.now();
    if (!same(v.last, about)) {
      v.note = { text: t(isOn(id) ? 'made.sinceOn' : 'made.sinceOff') };
      undo.say(v.note.text);
      redraw();
      return;
    }
    leave();
    ctx.show(id);
    undo.say(t(isOn(id) ? 'made.added' : 'made.changed', { name: made.drawing(id)?.name ?? unnamed() }));
    ctx.focus('hero:onScreen');
  }
  const isOn = id => runtime.getOptions().companions.includes(id);

  // ---------- what there is to say ----------
  // Why something isn't kept stays until it is; the rest until it's closed.
  function tell(text) {
    if (!said.some(one => one.text === text)) said.push({ text });
    redraw();
  }
  // theirs: what the host says already (the desktop's says why the window stayed open).
  function notices(theirs = []) {
    const waiting = drafts.unsent().filter(({ kind, text }) => !kind && text && !theirs.some(one => one.text.includes(text)))
      .map(({ id, text }) => ({ text: visit?.id === id ? text : `${nameOf(id)}: ${text}` }));
    const mine = visit?.note, close = one => () => { said.splice(said.indexOf(one), 1); };
    return [...waiting, ...mine && !waiting.some(({ text }) => text === mine.text) ? [{ ...mine, close: () => { if (visit?.note === mine) visit.note = null; } }] : [], ...said.map(one => ({ ...one, close: close(one) }))];
  }
  const offDrafts = drafts.on((id, answer) => {
    const v = visit;
    if (answer?.became === 'as-new') {
      if (places.has(answer.from) && !places.has(answer.id)) places.set(answer.id, places.get(answer.from));
      const used = [...uses].find(one => one.id === answer.from);
      if (v?.id === answer.from) v.id = answer.id;
      if (used) Object.assign(used, { id: answer.id, moved: answer.text });   // (what came of "Use it" says it)
      else tell(v?.id === answer.id ? answer.text : `${nameOf(answer.id)}: ${answer.text}`);
    }
    if (v && v.id === (answer?.id ?? id)) {
      if (!answer) return;
      const isLate = v.refused && !drafts.unsent().some(one => one.id === v.id);
      if (answer.became === 'refused') v.refused = true;
      else if (isLate) { v.refused = false; v.editor.kept(inBar(answer)); }
      if (isLate || answer.became === 'refused') redraw();
      return;                                // (nothing behind the editor needs drawing after every stroke)
    }
    redraw();
  });

  // ---------- discarding ----------
  const discarding = new Set();              // ids: a second press on the same one asks for nothing
  async function discard(one, byKey) {
    const { id } = one, name = one.name ?? unnamed();
    if (discarding.has(id)) return;
    discarding.add(id);
    const answer = await during(drafts.discard(id)).finally(() => discarding.delete(id));
    if (answer.refused) {
      failed.set(id, answer.refused.text);
      undo.say(answer.refused.text);
      redraw();
      return;
    }
    failed.delete(id);
    ctx.deletedChanged?.();
    offerBack({ ...one, name, text: one.new ? t('made.discarded', { name }) : t('made.changesDiscarded') });
    if (byKey) ctx.focus(`undo:draft:${id}`); else ctx.focus('made:color', 'made:edit');
  }
  function offerBack(one) {
    const { id } = one;
    gone.set(id, one);
    undo.offer(`discard:${id}`, one.text, async () => {
      const answer = await during(drafts.undoDiscard(id));
      if (answer.refused) {
        const over = answer.refused.code === 'gone';
        if (over) { gone.delete(id); tell(`${one.name}: ${answer.refused.text}`); } else { offerBack({ ...one, text: answer.refused.text }); ctx.focus(`undo:draft:${id}`); }
        return false;
      }
      gone.delete(id);
      failed.delete(id);
      ctx.deletedChanged?.();
      redraw();
      ctx.focus(`continue:${answer.id}`);
      return true;
    }, { key: `undo:draft:${id}` });
  }
  const goneOne = id => { const one = gone.get(id), button = one && undo.beside(`discard:${id}`); return button && !find(id) ? { ...one, button } : null; };

  // ---------- what the list and the pages show ----------
  const go = (one, key, primary) => h('button', { type: 'button', class: 'btn' + (primary ? ' primary' : ''), 'data-focus': key, 'aria-label': t('made.continueWith', { name: one.name ?? unnamed() }),
    onclick: () => open(one.id, key) }, icon('change'), t('made.continue'));
  const drop = one => h('button', { type: 'button', class: 'btn quiet', 'data-focus': `discard:${one.id}`, 'aria-label': t('made.discardOne', { name: one.name ?? unnamed() }), onclick: e => discard(one, e.detail === 0) }, t('made.discard'));

  // On a companion's page: the button that changes it, in the row beside On screen, and under that what isn't finished.
  function editButton(me) {
    const { id } = me.design, its = made.isMade(id) ? made.drawing(id) : null;
    if (!its?.source || its.locked || find(id)) return null;
    return h('button', { type: 'button', class: 'btn edit', 'data-focus': 'made:edit', title: t('made.editTitle'), onclick: () => open(id, 'made:edit') }, icon('change'), t('made.edit'));
  }
  // At the end of the page of one of ours: a copy of it to begin with.
  function copyButton(me) {
    const { id } = me.design;
    if (!ctx.copy || made.isMade(id) || !ctx.copy.offered(id)) return null;
    const isBusy = copying?.id === id;
    return h('button', { type: 'button', class: 'btn copy', 'data-focus': 'made:copy', 'aria-busy': isBusy ? 'true' : null, onclick: () => { if (copying?.id !== id) openCopy(id, 'made:copy'); } }, icon('change'), isBusy ? t('made.copying', { name: companionName(me.design) }) : t('made.copyThis'));
  }
  function unfinishedNote(me) {
    const { id } = me.design, one = made.isMade(id) ? find(id) : null, back = goneOne(id);
    if (back) return h('div', { class: 'note one-line' }, h('p', {}, back.text), back.button);
    if (!one) return null;
    if (one.locked) return note(t('made.draft.no.locked'));
    return note([h('b', {}, t('made.unfinishedChanges')), failed.has(id) ? ` ${failed.get(id)}` : null], go(one, `continue:${id}`, true), drop(one));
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
      one.locked ? null : h('div', { class: 'draft-does' }, go(one, `continue:${id}`), drop(one)));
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
    get isOpen() { return visit !== null; },
    leave, card, editButton, copyButton, unfinishedNote, notices, pictureOf,
    // For the list: the new ones, and the ids of the companions with something unfinished.
    list() {
      const every = all();
      return { fresh: every.filter(one => one.new).map(one => ({ ...one, name: one.name ?? unnamed() })), changed: new Set(every.filter(one => !one.new).map(({ id }) => id)) };
    },
    draw,                                    // a new one, as from its button on "Make your own"
    openDraft: id => open(id, `roster:${id}`),
    openCopy, openPicture,
    // Files that were dropped on the menu. True when the first question is there and takes them, for a picture to begin with (DROPPED in
    // maker/editor/start.js). When that turns out to be a player skin, it calls otherwise().
    takeFiles: (files, otherwise) => !!visit && tellStart(visit, 'dropped', { files, otherwise }),
    problems: () => drafts.problems().map(one => ({ ...one, isDraft: true })),
    // Before the host closes the menu: what is open is taken over before this returns, and sent. While something is under
    // way, once more after it. The editor stays, in case the window does.
    async finish() {
      if (visit) takeOver(visit);
      const sent = drafts.flush();
      if (isBusy()) {
        while (isBusy()) await Promise.allSettled([...underWay, visit?.editor.using()]);
        await drafts.flush({ refused: false });
      }
      await sent;
    },
    unsaved: isBusy,
    focus() { visit?.editor.focus(); },
    destroy() { copying?.stop(); leave(); offDrafts(); },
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
