// A person's own companions in the menu (panel.js, with the host's `made`): what happens to the files they
// choose or drop, to the changes on a companion's page, and to one they delete. The host's `made` does the
// work (maker/companions.js), made-page.js and made-card.js draw it.
import { t } from './strings.js';
import { companionName, groupOf } from './content.js';
import { h, icon, note } from './dom.js';
import { makePage } from './made-page.js';
import { madeCard } from './made-card.js';

const MOST_FILES = 10;                       // at once
const TYPING = 300;                          // ms after the last arrow key until the eyes are changed

// ctx: { made, runtime, container, undo (undo.js), redraw(), show(id) opens a companion's page, showMake() the
//   page "Make your own", leavePage(id) goes from a deleted one's page to its row in the list, focus(key) puts the
//   keyboard's focus on a control when it was on one that is gone, hold(on) keeps the page from being drawn }.
export function createMadeMenu(ctx) {
  const { made, runtime, undo, redraw } = ctx, { all } = runtime.inspect;
  const state = {
    answers: [],                             // of the last files, while one of them needs the person: { file, bytes, … addSkin's answer }
    tooMany: false, opening: false, where: false,
    notes: new Map(),                        // id -> what didn't work, said in its card
    offScreen: new Map(),                    // id -> { text, on }: the same about putting it on screen, under its switch until it goes on (or off)
    eyesOpen: new Map(),                     // id -> whether its eyes' part is open
    draft: null,                             // { id, box }: its eyes, changed but not kept yet
    asked: null,                             // { id, bytes, on }: another file for it, which may not be a skin
    name: null,                              // { id, field, keep() }: the name's text field on the page (made-card.js)
    deleted: new Map(),                      // id -> { id, rev, name, wasOn, failed, over }: for its row, while it has an Undo, or says that there is none (over)
    halfBack: new Set(),                     // ids: here without their unfinished drawing, which couldn't be brought back, said in their card until it's there too
  };
  const nameOf = id => companionName(all[id].design), isOn = id => runtime.getOptions().companions.includes(id);

  // Whatever takes a while and changes something, until it's done (finish).
  const underWay = new Set();
  const during = job => (...args) => {
    const work = job(...args), done = work.then(() => {}, () => {});
    underWay.add(done);
    done.then(() => underWay.delete(done));
    return work;
  };
  // Takes over what is typed or picked but not sent yet, at once, before it returns; what is typed after that is a
  // change of its own. Resolves once nothing is under way any more, files that are still opening too. What didn't work
  // was said where it belongs; this never rejects.
  async function finish() {
    sendTyped();
    while (underWay.size) await Promise.all(underWay);
  }

  function sendTyped() {
    state.name?.keep();
    if (typed) sendEyes();
  }

  // Whether something is typed, picked or under way that isn't kept yet. One that was refused only is as long as it's
  // still there for another try (a name in its field).
  const unsaved = () => underWay.size > 0 || !!typed || !!state.name?.typed;

  // ---------- files ----------
  // Only as much of a file as a skin can have: someone may drop a film. Null for one that can't be read (a folder, a
  // file that is gone): `made` refuses that like any other, so whoever waits for its answers hears of it too.
  const bytesOf = file => file.slice(0, made.maxBytes + 1).arrayBuffer().then(all => new Uint8Array(all), () => null);
  const add = async file => addSkin(file.name, await bytesOf(file));
  // What it says about the screen is noted as it comes: the person may have settled it before the other files are open.
  async function addSkin(file, bytes, options) {
    const answer = await made.addSkin(bytes, file, options);
    if (answer.id) tellScreen(answer.id, answer);
    return { file, bytes, ...answer };
  }
  let batch = Promise.resolve();             // files dropped while others are still opening come after them
  const takeFiles = during(files => {
    const list = [...files];
    if (!list.length) return batch;
    return (batch = batch.then(async () => {
      Object.assign(state, { answers: [], tooMany: list.length > MOST_FILES, opening: true });
      redraw();
      const answers = [];
      for (const file of list.slice(0, MOST_FILES)) answers.push(await add(file));
      Object.assign(state, { answers, opening: false });
      settle(answers);
    }).catch(e => { state.opening = false; console.error(e); redraw(); }));
  });
  // Says what came of them. When nothing is open any more, on to the page of the last new one. (One that came can be
  // deleted again while the others are still opening.)
  const isHere = a => !a.id || !!all[a.id];
  function settle(answers) {
    state.answers = state.answers.filter(isHere);
    const news = answers.filter(isHere), came = news.filter(a => a.id), open = state.answers.filter(a => !a.id);
    undo.say(sentence(news));
    if (!open.length && !state.tooMany) {
      if (!came.length) { redraw(); return; }
      state.answers = [];
      ctx.show(came.at(-1).id);
      ctx.focus('hero:onScreen');
    } else {
      ctx.showMake();
      ctx.focus(open.some(a => a.unsure) ? 'made:yes' : 'made:choose');
    }
  }
  function sentence(news) {
    const came = news.filter(a => a.id), on = came.filter(a => isOn(a.id) && !state.offScreen.has(a.id));
    return [...on.length > 1 ? [t('made.addedMany', { names: on.map(a => nameOf(a.id)).join(', ') })] : on.map(cameTo),
      ...came.filter(a => !on.includes(a)).map(cameTo),
      ...news.filter(a => a.refused).map(a => `${a.file}: ${a.refused.text}`),
      ...news.filter(a => a.unsure).map(a => `${a.file}: ${t('made.ask')}`), state.tooMany ? t('made.tooManyFiles', { n: MOST_FILES }) : null].filter(Boolean).join('. ');
  }
  // What became of one that came, as it is now.
  const cameTo = a => t(!isOn(a.id) ? 'made.addedOff' : state.offScreen.has(a.id) ? 'made.addedUnsaved' : 'made.added', { name: nameOf(a.id) });
  const confirm = during(async answer => {
    if (answer.busy) return;                 // pressed twice
    answer.busy = true;
    const result = await addSkin(answer.file, answer.bytes, { confirmed: true });
    state.answers = state.answers.map(a => (a === answer ? result : a));
    settle([result]);
  });
  function dismiss(answer) {
    state.answers = state.answers.filter(a => a !== answer);
    redraw();
    ctx.focus('made:choose');
  }

  // The browser's own way to choose a file, opened by our buttons. One of each for as long as the menu is there.
  function chooser(key, multiple, take) {
    const input = h('input', { type: 'file', accept: 'image/png,.png', multiple, hidden: true, tabindex: '-1', 'aria-hidden': 'true', 'data-files': key,
      onchange: () => { const files = [...input.files]; input.value = ''; if (files.length) take(files); } });   // (emptied: the same file can be chosen again)
    ctx.container.append(input);
    return () => input.click();
  }
  let otherFor = null;                       // { id, on }: whose other file is being chosen, and which one it had when they set out to (made.useFile)
  const chooseNew = chooser('new', true, takeFiles);
  const openOther = chooser('other', false, during(async ([file]) => {
    const { id, on } = otherFor;
    await useFile(id, await bytesOf(file), false, await on);
  }));
  // The file takes the place of what they see now, and what they changed until now belongs to that.
  function chooseOther(id) {
    sendTyped();
    const seen = () => { const now = made.get(id); return now && { source: now.source, rev: now.rev }; };
    otherFor = { id, on: underWay.size ? Promise.all(underWay).then(seen) : seen() };
    openOther();
  }

  // ---------- one of them ----------
  // What came of a change: kept, or why not, on its page.
  function changed(id, answer, words = t('made.changed')) {
    if (answer.refused) state.notes.set(id, answer.refused.text); else state.notes.delete(id);
    undo.say(answer.refused ? answer.refused.text : words);
    redraw();
  }
  const change = during(async (id, what) => {
    const answer = await made.change(id, what);
    changed(id, answer);
    return answer;
  });
  const useFile = during(async (id, bytes, confirmed, on) => {
    state.asked = null;
    const answer = await made.useFile(id, bytes, { confirmed, on });
    if (!answer.unsure) {
      if (answer.id) state.eyesOpen.delete(id);   // (it's another face)
      changed(id, answer);
      ctx.focus('made:other');
      return;
    }
    state.asked = { id, bytes, on };
    undo.say(t('made.ask'));
    redraw();
    ctx.focus('made:yes');
  });
  let typed = 0;                             // the timer of a choice that waits for more keys
  function pickEyes(id, eyes, { typed: more = false } = {}) {
    if (state.draft && state.draft.id !== id) sendEyes();
    clearTimeout(typed);
    state.draft = { id, box: eyes };
    if (more) typed = setTimeout(sendEyes, TYPING); else sendEyes();
  }
  const sendEyes = during(async () => {
    clearTimeout(typed);
    typed = 0;
    const { draft } = state, { id, box } = draft, answer = await made.change(id, { eyes: box });
    if (state.draft === draft) state.draft = null;
    changed(id, answer, typeof box === 'string' ? undefined : t('made.eyesAt', { ...box, c: box.c + 1, r: box.r + 1 }));
  });

  // Deleted at once, with an Undo where it stood in the list. Each has its own, whatever becomes of the others.
  const removing = new Set();                // ids: being deleted here
  const remove = during(async (id, byKey) => {
    const name = nameOf(id), wasOn = isOn(id);
    removing.add(id);
    const answer = await made.remove(id);
    removing.delete(id);
    if (answer.refused) {
      if (answer.draft) tellDraft(id, answer);
      changed(id, answer);
      return;
    }
    offerBack({ id, rev: answer.rev, name, wasOn, failed: null });
    ctx.leavePage(id);                       // (to the row with Undo)
    if (byKey) ctx.focus(`undo:${id}`);
  });
  function offerBack(gone) {
    const { id, rev, name, wasOn, failed, over } = gone;
    state.deleted.set(id, gone);
    undo.offer(`deleted:${id}`, failed ?? t('made.deleted', { name }), over ? null : during(async () => {
      const back = await made.restore(id, rev);
      if (back.refused) {                    // its row says so, and Undo can be tried again unless there is nothing to bring back
        const over = back.refused.code === 'gone';
        offerBack({ ...gone, failed: back.refused.text, over });
        ctx.focus(over ? 'roster:' : `undo:${id}`);
        return false;
      }
      state.deleted.delete(id);
      if (wasOn || back.unsaved) tellScreen(id, back);
      const whole = tellDraft(id, back);
      ctx.show(id);
      ctx.focus(whole ? 'hero:onScreen' : 'made:draftBack');
      return whole;
    }), { key: `undo:${id}` });
    if (failed) undo.say(failed);
  }
  // Its unfinished drawing can stay away when it comes back, or when it couldn't be deleted. Asked for again, only that
  // is brought back.
  function tellDraft(id, { draft }) {
    if (draft) { state.halfBack.add(id); undo.say(t('made.draft.notBack')); } else state.halfBack.delete(id);
    return !draft;
  }
  const draftBack = during(async id => {
    const back = await made.restore(id);
    if (back.refused) undo.say(back.refused.text); else if (tellDraft(id, back)) undo.say(t('undone'));
    redraw();
    ctx.focus(state.halfBack.has(id) ? 'made:draftBack' : 'hero:onScreen');
  });
  // The rows in the places of the deleted ones, in order: [{ name, button, before(me), failed: what to say when it
  // couldn't be brought back }]. None for one that somebody else brought back.
  function deletedRows() {
    return [...state.deleted.values()].filter(({ id }) => !all[id])
      .map(gone => ({ ...gone, button: undo.beside(`deleted:${gone.id}`), before: me => places.get(gone.id) < places.get(me.design.id) }))
      .filter(({ button }) => button).sort((a, b) => places.get(a.id) - places.get(b.id));
  }

  // A person's own ones in the order they came, also one that was deleted and brought back.
  const places = new Map(), isMine = me => groupOf(me.design) === 'Yours';
  function inOrder(companions) {
    const own = companions.filter(isMine);
    for (const { design } of own) if (!places.has(design.id)) places.set(design.id, places.size);
    own.sort((a, b) => places.get(a.design.id) - places.get(b.design.id));
    return companions.map(me => (isMine(me) ? own.shift() : me));
  }

  // ---------- on and off the screen ----------
  const putOnScreen = during(async (id, on) => {
    const answer = await made.setOnScreen(id, on);
    if (answer.refused) { state.offScreen.set(id, { text: answer.refused.text, on: isOn(id) }); undo.say(answer.refused.text); } else state.offScreen.delete(id);
    redraw();
  });
  // Says it under its switch when one that came or came back should be on screen and isn't, or isn't for good. (Its page
  // can be open by then.)
  function tellScreen(id, { onScreen, unsaved }) {
    if (isOn(id) !== onScreen || (onScreen && !unsaved)) return;
    state.offScreen.set(id, { text: t(onScreen ? 'made.no.on-not-saved' : 'made.no.not-on-screen'), on: onScreen });
    redraw();
  }
  // What stands under its switch: it couldn't be put there, or everyone is paused.
  function underSwitch(me) {
    const { id } = me.design;
    if (!made.isMade(id)) return null;
    if (state.offScreen.has(id)) return note(state.offScreen.get(id).text);
    return runtime.getOptions().alive ? null : note(t('made.paused'), h('button', { type: 'button', class: 'btn', 'data-focus': 'made:resume',
      onclick: () => { runtime.setOptions({ alive: true }); ctx.focus('hero:onScreen'); } }, icon('play'), t('resume')));
  }

  const offNotes = made.on(redraw);          // what its picture says is known now
  const offChanges = runtime.on('change', ({ type, id, on }) => {
    if (type === 'onScreen' && state.offScreen.get(id)?.on !== on) state.offScreen.delete(id);
    if (type === 'designs') state.answers = state.answers.filter(isHere);
  });
  return {
    isMade: made.isMade, inOrder, takeFiles, finish, unsaved, putOnScreen, tellScreen, underSwitch, deletedRows,
    removes: id => removing.has(id),         // it goes because it's being deleted here
    page: coloring => makePage({ state, coloring, problems: () => [...made.problems?.() ?? [], ...coloring?.problems() ?? []], chooseNew, confirm, dismiss, open: ctx.show, cameTo, setWhere: on => { state.where = on; } }),
    card: me => madeCard({ state, made, change, pickEyes, useFile, remove, draftBack, redraw, hold: ctx.hold, focus: ctx.focus, chooseOther }, me),
    // The person opens "Make your own" anew: what came of earlier files is over.
    startOver() { if (!state.opening) Object.assign(state, { answers: [], tooMany: false }); },
    // Another page is open now: what was said on the last one is over.
    left() { state.notes.clear(); state.asked = null; state.name?.keep(); state.name = null; },
    destroy() { offNotes(); offChanges(); clearTimeout(typed); },
  };
}
