// A person's own companions in the menu (menu/menu.js, with the host's `made`): what happens to the files they
// choose or drop, to the changes on a companion's page, and to one they delete. The host's `made` does the
// work (maker/companions.js), file-answers.js and made-card.js draw it; those that were deleted: made-deleted.js.
import { newMadeId, wordOf } from '../engine/made-name.js';
import { isShut } from '../engine/scene-gate.js';
import { sentences, t } from './strings.js';
import { wordsFor } from './made-words.js';
import { companionName, groupOf } from './content.js';
import { h } from './dom.js';
import { bytesOf } from './files.js';
import { answerRow, flashWords, problemRows, question, trustQuestion } from './file-answers.js';
import { bothEyes } from './eyes.js';
import { cardFacts, madeCard } from './made-card.js';
import { eyesFacts, madeEyes } from './made-eyes.js';
import { createDeleted } from './made-deleted.js';
import { askForGood } from './for-good.js';

const MOST_FILES = 10;                       // at once
const TYPING = 300;                          // ms after the last arrow key until the eyes are changed
const NAMED = 5000;                          // ms for the host to say which app a file stands for
const ADDRESS = 40000;                       // ms a file that is being downloaded keeps its address (Safari may ask first)
const HEAD = 64;                             // bytes that say what a file is
const ASK = 'files.ask';                      // where the runtime keeps 'false' once nobody wants to be asked before a file is opened
const PNG = [0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A];   // how every PNG file begins

// ctx: { made, runtime, container, undo (undo.js), redraw(), show(id, 'made') opens a companion's page, at its card, showMake() the
//   page "Make your own", leavePage(id) goes from a deleted one's page to its row in the list, focus(key) puts the
//   keyboard's focus on a control when it was on one that is gone, goTo(key) also when it was on another one of the
//   menu's, hold(on) keeps the page from being drawn, partFor(kind) gives the part for things of that kind ("companion-skin": skins-menu.js,
//   "companion-animation" and "companion-scene": menu/own-moves.js), or null,
//   tell(text) says it above the menu until it's closed, sees(page) whether that page can be seen now: a companion's id, "make", or
//   "bin" for where what was deleted lately stands, seesCard(id) the same for the card of one of them, on its page,
//   openApps(app) opens the page where a companion is made of an app's icon (app-icons.js), with that app if one is given,
//   named(fileName) → a promise of the app that a file stands for, or of null }. Without apps the last two are null.
// did(change): one was deleted here, for a menu whose Undo knows such changes (ui/menu/history.js), or nothing.
// held() → a function that says whether the keyboard's focus is still where it was then (focus.js).
export function createMadeMenu(ctx) {
  const { made, runtime, undo, redraw } = ctx, { all } = runtime.inspect;
  const state = {
    answers: [],                             // what came of the last files, a row each while there is something to say (file-answers.js: answer)
    tooMany: false, opening: false,
    notes: new Map(),                        // id -> what didn't work, said in its card
    offScreen: new Map(),                    // id -> { text, on }: the same about putting it on screen, under its switch until it goes on (or off)
    eyesOpen: new Map(),                     // id -> whether its eyes' part is open
    eyesBy: new Map(),                       // id -> the half of its face in which its eyes were chosen last (eyes.js: withEye)
    draft: null,                             // { id, eyes, by }: its eyes, changed but not kept yet
    asked: null,                             // { id, bytes, on }: another file for it, which may not be a skin
    name: null,                              // { id, field, keep() }: the name's text field on the page (made-card.js)
    deleted: new Map(),                      // id -> { id, rev, name, wasOn, isHere, file, failed, over }: for its row, while it has an Undo, or says that there is none (over).
                                             // isHere: that row is on "Make your own" (menu/pages/make-yours.js), not in the list
    said: [],                                // what stays above the menu until it's closed (above)
    halfBack: new Map(),                     // id -> what to say in its card until its unfinished changes are back too
  };
  // (What there is to say about one can come when it isn't here any more: another window deleted it meanwhile.)
  const names = new Map(), nameOf = id => { if (all[id]) names.set(id, companionName(all[id].design)); return names.get(id) ?? t('made.myDrawing'); };
  const isOn = id => runtime.getOptions().companions.includes(id);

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

  // Resolves to whether all of it is kept then.
  const sendTyped = () => Promise.all([state.name?.keep(), typed ? sendEyes() : true]).then(all => !all.includes(false));

  // Whether something is typed, picked or under way that isn't kept yet. One that was refused only is as long as it's
  // still there for another try (a name in its field).
  const unsaved = () => underWay.size > 0 || !!typed || !!state.name?.typed;

  // ---------- files ----------
  // Only as much of a file as is of use: someone may drop a film. One that can't be read `made` refuses like any other, so whoever
  // waits for its answers hears of it too.
  const isPng = bytes => PNG.every((byte, i) => bytes[i] === byte);
  // Whether it's one that this app made, or somebody else for it: its text begins with a bracket. Before one is opened somebody is asked, and until then
  // no more of it is read than this. (Not before a picture, nor before what is none of ours anyway, as an app: that is only refused, or named.)
  // One that can't be read now may be readable in a moment, so somebody is asked about it, unless it's an app: on a Mac that is a folder.
  async function isOfOurs(file) {
    const bytes = await bytesOf(file, HEAD);
    if (!bytes) return !await appOf(file.name);
    return !!bytes.length && /^\s*(\{|$)/.test(new TextDecoder().decode(bytes));   // (the decoder leaves out the mark some editors write first)
  }
  const isAsked = () => runtime.getPreference?.(ASK) !== 'false';
  // Its first bytes say what a file is, whatever it's called: a picture is a skin's, and anything else is one that this
  // app made, or no good.
  async function add(file) {
    const row = { key: `answer:${++rows}`, file: file.name }, bytes = await bytesOf(file, made.maxFile + 1), isPicture = !!bytes && isPng(bytes);
    const answer = bytes && !isPicture ? await takeIn({ ...row, text: textOf(bytes) }) : await addSkin({ ...row, bytes: bytes && await bytesOf(file, made.maxBytes + 1) });
    if (isPicture && ['size', 'not-skin', 'too-big', 'damaged', 'too-old'].includes(answer.refused?.code)) answer.picture = file;
    const app = answer.refused && !isPicture ? await appOf(file.name) : null;
    return app ? { ...row, app } : answer;
  }
  // An app comes as a file, too: a folder on a Mac, a shortcut elsewhere. (A host that doesn't answer knows of none: the next file waits.)
  async function appOf(fileName) {
    if (!ctx.named) return null;
    let limit = 0;
    const late = new Promise(done => { limit = setTimeout(done, NAMED, null); });
    return Promise.race([(async () => ctx.named(fileName))().catch(() => null), late]).finally(() => clearTimeout(limit));
  }
  // Null when it isn't UTF-8. One that is too long was cut, maybe within a letter: that is said of it, and nothing else.
  function textOf(bytes) {
    const isWhole = bytes.length <= made.maxFile;
    try { return new TextDecoder('utf-8', { fatal: isWhole, ignoreBOM: !isWhole }).decode(bytes); } catch { return null; }
  }
  // What it says about the screen is noted as it comes: the person may have settled it before the other files are open.
  function came(row, answer) {
    if (answer.id && !answer.ask && 'onScreen' in answer) tellScreen(answer.id, answer);
    return { ...row, ...answer };
  }
  const addSkin = async ({ key, file, bytes }, options) => came({ key, file, bytes }, await made.addSkin(bytes, file, options));
  async function takeIn({ key, file, text }, how) {
    const answer = await made.takeIn(text, { ...how, file, forMenu: true });
    // (It's in its folder, but it couldn't be brought on screen: there is no page of it to go to.)
    if (answer.same && isCompanion(answer) && !all[answer.id]) return { key, file, refused: { code: 'not-shown', text: t('made.take.no.not-shown') } };
    return came({ key, file, text }, answer);
  }
  let rows = 0;                              // counts them, for their keys
  const isCompanion = a => !a.kind || a.kind === 'companion';   // (a skin or an animation has no page of its own yet)
  const asks = a => !!(a.unsure || a.ask || a.app || a.trust), isOpen = a => asks(a) || !!a.refused;
  let batch = Promise.resolve();             // files dropped while others are still opening come after them
  const takeFiles = during(files => {
    const list = [...files];
    if (!list.length) return batch;
    return (batch = batch.then(async () => {
      Object.assign(state, { answers: state.answers.filter(asks), tooMany: list.length > MOST_FILES, opening: true });   // (a question stays until it's answered)
      redraw();
      const answers = [], waiting = [];
      for (const file of list.slice(0, MOST_FILES)) if (isAsked() && await isOfOurs(file)) waiting.push(file); else answers.push(await add(file));
      if (list.length === 1 && answers[0]?.app) { state.opening = false; ctx.openApps(answers[0].app); return; }
      if (waiting.length) answers.push(trustIn(waiting));
      Object.assign(state, { answers: [...state.answers.filter(a => !answers.includes(a)), ...answers], opening: false });
      settle(answers);
    }).catch(e => { state.opening = false; console.error(e); redraw(); }));
  });
  // The one question before all of them, also for those that came before and still wait for its answer. isTicked: the box at it.
  function trustIn(files) {
    const open = state.answers.find(a => a.trust && !a.busy);
    if (!open) return { key: `answer:${++rows}`, trust: files, isTicked: false };
    open.trust.push(...files);
    return open;
  }
  // "Open". Only now they are read, one after the other, and what came of each takes the place of the question.
  const openAll = during(async question => {
    if (question.busy) return;
    question.busy = true;
    if (question.isTicked) runtime.setPreference(ASK, 'false');
    redraw();
    await (batch = batch.then(async () => {
      const answers = [];
      for (const file of question.trust) answers.push(await add(file));
      state.answers = state.answers.flatMap(a => (a === question ? answers : [a]));
      settle(answers);
    }).catch(e => { state.answers = state.answers.filter(a => a !== question); console.error(e); redraw(); }));
  });
  // What those are called that nobody has answered for yet: they would be gone with the window. (Once they are being opened, finish() waits for them.)
  const unopened = () => state.answers.filter(a => a.trust && !a.busy).flatMap(a => a.trust.map(({ name }) => name));
  function tick(question) { question.isTicked = !question.isTicked; redraw(); }
  // Says what came of them. When nothing is open any more, on to the page of the last new companion. (One that came can
  // be deleted again while the others are still opening.)
  const isHere = a => isOpen(a) || !!a.preset || (isCompanion(a) ? !!all[a.id] : made.nameOf(a.id) !== null);
  // (Whether files may be opened is asked over whatever is open: that is no reason to go to another page.)
  function settle(answers) {
    state.answers = state.answers.filter(isHere);
    const news = answers.filter(a => isHere(a) && !a.trust), last = news.findLast(a => isCompanion(a) && !isOpen(a));
    undo.say(sentence(news));
    if (last && !state.answers.some(a => isOpen(a) || flashWords(a)) && !state.tooMany) {
      // (What came of a skin or an animation is said nowhere else: it's still there when this page is opened next.)
      state.answers = state.answers.filter(a => !isCompanion(a) && Object.assign(a, { waits: true }));
      ctx.show(last.id, last.same ? 'made' : wants(last.id));
      if (last.same) { state.notes.set(last.id, cameTo(last)); redraw(); }
      ctx.focus(...placeOf(last.id));
    } else if (news.length || (state.tooMany && !answers.some(a => a.trust))) {      // (that there were too many is said once they may be opened)
      ctx.showMake();
      focusRows();
    } else redraw();
  }
  // What has its row on the page: all but the question whether files may be opened (asked).
  const onPage = () => state.answers.filter(a => !a.trust);
  // To the question, when there is one; to the row of the first, when there are more.
  function focusRows() {
    const [first, ...more] = onPage().filter(asks);
    if (first) ctx.goTo(more.length ? first.key : `${first.key}:first`); else ctx.focus('made:choose');
  }
  function sentence(news) {
    const came = news.filter(a => !isOpen(a)), on = came.filter(a => !a.same && isCompanion(a) && isOn(a.id) && !state.offScreen.has(a.id));
    const parts = [...on.length > 1 ? [t('made.addedMany', { names: on.map(a => nameOf(a.id)).join(', ') })] : on.map(cameTo),
      ...came.filter(a => !on.includes(a)).map(cameTo), ...new Set(came.map(flashWords)),
      ...news.filter(a => a.refused).map(a => `${a.file}: ${a.refused.text}`),
      ...news.filter(asks).map(a => `${a.app ? '' : `${a.file}: `}${sentences(...question(a))}`), state.tooMany ? t('made.tooManyFiles', { n: MOST_FILES }) : null].filter(Boolean);
    return sentences(...parts.map((part, i) => (i === parts.length - 1 || /[.?!。？！]$/.test(part) ? part : `${part}.`)));
  }
  // What became of one that came, as it is now.
  function cameTo(a) {
    if (a.replaced) {
      const { id, rev, name, stays } = a.replaced;
      return sentences(t(stays ? 'made.take.notReplaced' : 'made.take.replaced', { name }), stays ?? (bin.has(id, rev) && t('made.take.inBin')));
    }
    if (!isCompanion(a)) return t(a.same ? 'made.take.here' : wordsFor(a.kind).kept, { name: a.preset ?? made.nameOf(a.id) });
    if (a.same) return t('made.take.here', { name: nameOf(a.id) });
    return t(!isOn(a.id) ? 'made.addedOff' : state.offScreen.has(a.id) ? 'made.addedUnsaved' : 'made.added', { name: nameOf(a.id) });
  }
  // The person has answered: `work` is what is done then, and gives the row that comes in the place of the question.
  const answered = work => during(async (answer, ...how) => {
    if (answer.busy) return;                 // pressed twice
    answer.busy = true;
    redraw();
    const row = await work(answer, ...how).catch(error => { console.error(error); return { key: answer.key, file: answer.file, refused: { code: 'failed', text: t('made.no.failed') } }; });
    state.answers = state.answers.map(a => (a === answer ? row : a));
    if (!row.replaced) { settle([row]); return; }
    undo.say(cameTo(row));                   // (the page stays: it's the one with "Recently deleted")
    ctx.showMake();
    ctx.focus(row.key);
  });
  const confirm = answered(answer => addSkin(answer, { confirmed: true }));
  // how: "both" or "replace". Nothing is written over: the file comes in beside the one that is there (maker/companions.js:
  // takeIn), and only then that one is deleted, as with the button on its page. Whatever stops in between, both are there.
  const decide = answered(async (answer, how) => {
    const copy = answer.copy && made.nameOf(answer.copy.id) !== null ? answer.copy : null;
    if (how !== 'replace') return copy ?? takeIn(answer, { how });
    const { id, was: { name } } = answer, row = copy ?? await takeIn(answer, { how: 'both', like: id });
    if (row.refused) return row;
    if (row.settingsFailed || (copy && !await made.setLike(copy.id, id))) return { ...row, replaced: { id, name, stays: t('made.no.write-failed') } };
    if (copy && !made.isMade(copy.id)) return { ...row, refused: { code: 'gone', text: t('made.no.gone') } };
    const { rev, refused } = await takeAway(id, name, { on: answer.on, replacing: true });
    if (refused?.code === 'changed') {
      const question = made.replacement(id, answer.kind);
      return question ? { ...answer, ...question, busy: false, copy: row } : row;
    }
    return refused?.code === 'gone' ? row : { ...row, replaced: { id, rev, name, stays: refused?.text } };   // (gone: somebody else was faster)
  });
  function dismiss(answer) {
    state.answers = state.answers.filter(a => a !== answer);
    redraw();
    if (answer.trust) ctx.focus('made:choose'); else focusRows();      // (from over the page the focus goes back to where it was: this is for when that is gone)
  }

  // An app that came among other files. (Those that are still open stay on "Make your own".)
  function pickApp(answer) {
    state.answers = state.answers.filter(a => a !== answer);
    ctx.openApps(answer.app);
  }

  // The browser's own way to choose a file, opened by our buttons. One of each for as long as the menu is there.
  function chooser(key, multiple, accept, take) {
    const input = h('input', { type: 'file', accept, multiple, hidden: true, tabindex: '-1', 'aria-hidden': 'true', 'data-files': key,
      onchange: () => { const files = [...input.files]; input.value = ''; if (files.length) take(files); } });   // (emptied: the same file can be chosen again)
    ctx.container.append(input);
    return () => input.click();
  }
  let otherFor = null;                       // { id, on }: whose other file is being chosen, and which one it had when they set out to (made.useFile)
  const chooseNew = chooser('new', true, 'image/png,.png,application/json,.json', takeFiles);
  const openOther = chooser('other', false, 'image/png,.png', during(async ([file]) => {
    const { id, on } = otherFor;
    await useFile(id, await bytesOf(file, made.maxBytes + 1), false, await on);
  }));
  // The file takes the place of what they see now, and what they changed until now belongs to that.
  function chooseOther(id) {
    sendTyped();
    const seen = () => { const now = made.get(id); return now && { source: now.source, rev: now.rev }; };
    otherFor = { id, on: underWay.size ? Promise.all(underWay).then(seen) : seen() };
    openOther();
  }

  // ---------- from an app's icon ----------
  // One that somebody chose there (app-icons.js), { design, source, name }: it's kept and on screen, and its page opens. Resolves to
  // { id }, or to { refused }. isHere(): whether they are still where they pressed "Use it". If not, no page opens and no focus
  // moves: they hear what became of it, and what didn't work stands above the menu.
  const addMade = during(async (what, isHere) => {
    const id = newMadeId(), answer = await made.addDrawn(id, { ...what, begins: true }).catch(error => { console.error(error); return { refused: { code: 'failed', text: t('made.no.failed') } }; });
    if (answer.refused) {
      const { code } = answer.refused, text = code === 'not-shown' ? t('apps.no.not-shown') : answer.refused.text;   // (the words for that one speak of a skin's file)
      if (!isHere()) above(what.name, text);
      return { refused: { code, text } };
    }
    tellScreen(id, answer);
    if (isHere()) { ctx.show(id, wants(id)); ctx.focus(...placeOf(id)); }
    undo.say(cameTo({ id }));
    return { id };
  });
  // What didn't work with one of them, for whoever isn't where that would be said any more.
  function above(name, says) {
    const text = `${name}: ${says}`;
    if (!state.said.some(one => one.text === text)) state.said.push({ text });
    redraw();
  }
  // theirs: what the host says already (the desktop's says why the window stayed open).
  const notices = theirs => state.said.filter(({ text }) => !theirs.some(one => one.text.includes(text))).map(one => ({ text: one.text, close: () => { state.said = state.said.filter(it => it !== one); } }));

  // ---------- one of them ----------
  // What came of a change: kept, or why not, in its card. (Nobody needs to be there any more: a name that was only typed is sent when
  // they go on to something else.)
  function changed(id, answer, words = t('made.changed')) {
    if (answer.refused && !ctx.seesCard(id)) { above(nameOf(id), answer.refused.text); return; }
    if (answer.refused) state.notes.set(id, answer.refused.text); else state.notes.delete(id);
    if (answer.id && answer.id !== id) {
      tellScreen(answer.id, answer);
      if (ctx.sees(id)) ctx.show(answer.id);
      words = cameTo(answer);
    }
    undo.say(answer.refused ? answer.refused.text : words);
    redraw();
  }
  // While one of them is away (deleted, until its Undo) nothing says whether its steps still hold: they wait for it.
  const holds = (id, is) => (all[id] && made.get(id) ? is() : undefined);
  // The same change on Looks and Yours. Its step of Undo keeps just that part, as this change wrote it and as it was before: by the time the
  // answer is here, another window can have changed it once more.
  function edit(id, what, save = () => made.change(id, what, { history: true })) {
    const saving = save(), [field] = Object.keys(what), read = () => field === 'name' ? all[id]?.design.name : made.get(id)?.source?.[field];
    ctx.did?.(saving.then(answer => {
      const [was, now] = [answer.was, answer.now].map(look => (field === 'name' ? look?.design.name : look?.source?.[field]));
      const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
      if (same(was, now)) return null;
      const give = during(async (to, from) => {
        const back = await made.change(id, { [field]: to }, { from: { [field]: from } });
        if (back.refused) tellOf(id, back.refused.text);
        return back;
      });
      return { name: t(field === 'name' ? 'moves.own.rename' : field === 'eyes' ? 'made.eyes' : 'made.arms'), keys: [`${id} ${field}`],
        back: () => give(was, now), again: () => give(now, was), matches: isBack => holds(id, () => same(read(), isBack ? was : now)), untouched: () => !!all[id] };
    }));
    return saving;
  }
  const change = during(async (id, what) => {
    const answer = await edit(id, what);
    changed(id, answer);
    return answer;
  });
  // Another file takes the place of its picture. Undo has the one before it, with the eyes and arms that were chosen for that: so it's a step
  // of those as well.
  function otherFile(id, bytes, how) {
    const saving = made.useFile(id, bytes, { ...how, history: true });
    ctx.did?.(saving.then(({ was, now }) => {
      if (!was) return null;
      const give = during(async (to, from) => {
        const back = await made.putLook(id, to, from);
        if (back.refused) tellOf(id, back.refused.text);
        else state.eyesOpen.delete(id);
        return back;
      });
      return { name: t('made.otherFile'), keys: ['picture', 'eyes', 'arms'].map(part => `${id} ${part}`), back: () => give(was, now), again: () => give(now, was),
        matches: isBack => holds(id, () => made.hasLook(id, isBack ? was : now)), untouched: () => !!all[id] };
    }));
    return saving;
  }
  const useFile = during(async (id, bytes, confirmed, on) => {
    state.asked = null;
    const answer = await otherFile(id, bytes, { confirmed, on });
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
  function pickEyes(id, eyes, { typed: more = false, by = 0 } = {}) {
    if (typed && state.draft.id !== id) sendEyes();
    clearTimeout(typed);
    if (!typed) {
      const draft = state.draft = { id };
      if (ctx.did) edit(id, { eyes }, () => new Promise(done => { draft.sent = done; }));
    }
    Object.assign(state.draft, { eyes, by });
    state.eyesBy.set(id, by);
    if (more) typed = setTimeout(sendEyes, TYPING); else sendEyes();
  }
  const sendEyes = during(async () => {
    clearTimeout(typed);
    typed = 0;
    const { draft } = state, { id, eyes, by } = draft, saving = made.change(id, { eyes }, { history: true });
    draft.sent?.(saving);
    const answer = await saving;
    if (state.draft === draft) state.draft = null;
    const { c, r, w, h } = typeof eyes === 'string' ? {} : bothEyes(eyes)[by];
    changed(id, answer, typeof eyes === 'string' ? undefined : t(by ? 'made.eyeRight' : 'made.eyeLeft', { c: c + 1, r: r + 1, w, h }));
    return !answer.refused;
  });

  // ---------- as a file ----------
  // What the host has of it, with a name that is typed: when that can't be kept, that is said, and there is no file with
  // the old one. The host saves it, or it's a download of this page. (Its window can stay open for as long as the person
  // likes, so nothing waits for this.)
  // tells(answer, text): what became of it, if that isn't said on its page.
  const saving = new Set(), addresses = new Map();             // ids; a file's address -> its timer
  async function saveFile(id, tells = (answer, text) => changed(id, answer, text), row) {
    if (saving.has(id)) return;
    saving.add(id);
    try {
      if (!await sendTyped()) return;
      const { refused, saved, text, file } = await made.saveFile(id, row);
      if (!refused && saved === false) return;                 // (the window was closed)
      if (text !== undefined) download(text, file);
      tells({ refused }, t(saved ? 'made.fileSaved' : 'made.fileSent'));
    } catch (error) { console.error(error); tells({ refused: { text: t('made.save.no.not-saved') } }); } finally { saving.delete(id); }
  }
  function download(text, file) {
    const address = URL.createObjectURL(new Blob([text], { type: 'application/json' })), link = h('a', { href: address, download: file, hidden: true });
    ctx.container.append(link);
    link.click();
    link.remove();
    addresses.set(address, setTimeout(letGo, ADDRESS, address));
  }
  function letGo(address) {
    clearTimeout(addresses.get(address));
    addresses.delete(address);
    URL.revokeObjectURL(address);
  }

  // ---------- deleting, and what was deleted ----------
  let visit = 0;
  function stillHere() {
    const from = visit, held = ctx.held?.();
    return () => visit === from && held?.() !== false;
  }
  const itsSkins = () => ctx.partFor?.('companion-skin') ?? null, partOf = row => ctx.partFor?.(row.kind) ?? null;
  const bin = createDeleted({ made, runtime, redraw, during, stillHere, focus: ctx.focus, say: undo.say, tell: ctx.tell, sees: ctx.sees, partFor: ctx.partFor,
    isBack(row, back, isHere) {
      if (row.kind) {
        if (state.deleted.get(row.id)?.file) {
          undo.drop(`deleted:${row.id}`);
          state.deleted.delete(row.id);
        }
        return partOf(row)?.isBack(row, back, isHere) ?? false;
      }
      const { id, rev, name } = row;
      if (rev === null && !all[back.id]) return false;         // (an unfinished one of its own: it's further up on this page)
      if (rev !== null) {
        const last = state.deleted.get(id);
        undo.drop(`deleted:${id}`);
        state.deleted.delete(id);
        if ((last?.rev === rev && last.wasOn) || back.unsaved) tellScreen(id, back);
      }
      const words = rev === null ? null : tellDraft(id, back);
      if (!isHere) {
        ctx.tell(words ? `${nameOf(id)}: ${words}` : t('made.isBack', { name: nameOf(id) }));
        return true;
      }
      ctx.show(id, wants(id));
      if (!words) undo.say(t('made.isBack', { name: nameOf(id) }));
      ctx.focus(...(rev === null ? [`continue:${id}`] : placeOf(id)));
      return true;
    } });
  // Deleted at once, with an Undo where it stood in the list. Each has its own, whatever becomes of the others.
  const removing = new Set();                // ids: being deleted here
  async function takeAway(id, name, { isHere = false, on, file, replacing = false } = {}) {
    const wasOn = !file && isOn(id);
    removing.add(id);
    // Replacing one with a file never deletes it for good.
    const request = file ? made.removeFile(file) : made.remove(id, on);
    const answer = await (replacing ? request : askForGood(request, name));
    removing.delete(id);
    if (answer.cancelled) return answer;
    if (!answer.refused) {
      offerBack({ id, rev: answer.rev, name, wasOn, isHere, file, failed: null, over: answer.permanent });
      bin.load();
    } else if (answer.draft) tellDraft(id, answer);
    return answer;
  }
  // isHere: it's deleted on "Make your own", and its Undo stands there.
  const remove = during(async (id, byKey, isHere = false, file = null) => {
    const name = file?.name ?? nameOf(id), isStill = ctx.held?.(), taking = takeAway(id, name, { isHere, file });
    // (What fails is said in its row. There is no Redo of this: menu/history.js.)
    ctx.did?.(taking.then(answer => !answer.refused && !answer.cancelled && !answer.permanent && { name: t('frame.delete', { name }), back: () => bringBack(id),
      untouched: () => (file ? !made.nameOf(id) : !all[id]) && state.deleted.has(id) && !state.deleted.get(id).over }));
    const answer = await taking, isMoved = isStill?.() === false;
    if (answer.cancelled) return;
    if (answer.refused) { if (isHere) tellOf(id, answer.refused.text, name); else changed(id, answer); return; }
    if (!file) ctx.leavePage(id);            // (to the row with Undo)
    if (byKey && !isMoved && !answer.permanent) ctx.goTo(`undo:${id}`);   // (from wherever the end of its page has put it)
  });
  function offerBack(gone) {
    const { id, name, failed, over } = gone;
    state.deleted.set(id, gone);
    undo.offer(`deleted:${id}`, failed ?? t('made.deleted', { name }), over ? null : async () => (await bringBack(id)) === 'back', { key: `undo:${id}` });
    if (failed) undo.say(failed);
  }
  // Its page opens unless somebody went on meanwhile. Only 'back' calls for "Undone".
  const bringBack = during(async id => {
    const here = stillHere(), gone = state.deleted.get(id), { rev, wasOn, file } = gone;
    const back = file ? await made.restoreDeleted({ ...file, rev }) : await made.restore(id, rev);
    if (back.refused) {                      // its row says so, and Undo can be tried again unless there is nothing to bring back
      const over = back.refused.code === 'gone';
      offerBack({ ...gone, failed: back.refused.text, over });
      if (here()) ctx.focus(over ? 'roster:' : `undo:${id}`);
      return false;
    }
    undo.drop(`deleted:${id}`);
    state.deleted.delete(id);
    bin.load();
    if (file) {
      const words = aboutDraft(back);
      if (words) undo.say(words);
      redraw();
      if (here()) ctx.focus(`yours:${id}`);
      return words ? 'said' : 'back';
    }
    if (wasOn || back.unsaved) tellScreen(id, back);
    const words = tellDraft(id, back);
    if (!here()) redraw();
    else if (gone.isHere && ctx.sees('make')) {
      if (words) tellOf(id, words);
      redraw();
      ctx.focus(`yours:${id}`);
    } else { ctx.show(id, wants(id)); ctx.focus(...placeOf(id)); }
    return back.draft ? { notice: words } : words ? 'said' : 'back';
  });
  // Its unfinished drawing can stay away when it comes back, or when it couldn't be deleted (asked for again, only that is
  // brought back), or go on as one of its own. Gives what there was of that to say, or null.
  const aboutDraft = ({ draft, beside }) => (draft ? t(draft.code === 'more' ? 'made.draft.more' : 'made.draft.notBack') : beside?.text) ?? null;
  function tellDraft(id, answer) {
    const words = aboutDraft(answer);
    if (answer.draft) state.halfBack.set(id, words); else state.halfBack.delete(id);
    if (words) undo.say(words);
    return words;
  }
  // What of its page is to be seen first, if there is something to look at: it isn't back as it was, or its eyes weren't found for sure.
  const wants = id => (state.halfBack.has(id) ? 'made' : made.get(id, { picture: true })?.notes?.eyes === 'unsure' ? 'skin' : undefined);
  // (Its switch is in the list where its page has none.)
  const placeOf = id => [...state.halfBack.has(id) ? ['made:draftBack'] : [], 'hero:onScreen', `onscreen:${id}`];
  const draftBack = during(async id => {
    const here = stillHere(), back = await made.restore(id);
    if (back.refused) undo.say(back.refused.text); else if (!tellDraft(id, back)) undo.say(t('undone'));
    redraw();
    if (here()) ctx.focus(...placeOf(id));
  });
  // The rows in the places of the deleted ones, in order: [{ name, button, before(me), failed: what to say when it
  // couldn't be brought back }]. None for one that somebody else brought back.
  function deletedRows() {
    return [...state.deleted.values()].filter(({ id, isHere, file }) => !file && !all[id] && !(isHere && ctx.sees('make')))
      .map(gone => ({ ...gone, button: undo.beside(`deleted:${gone.id}`), before: me => places.get(gone.id) < places.get(me.design.id) }))
      .filter(({ button }) => button).sort((a, b) => places.get(a.id) - places.get(b.id));
  }

  // ---------- all of them in one list ----------
  // For the page with everything somebody made (menu/pages/make-yours.js), as in skins-menu.js: { rows, lines }. coloring: drawing.js, or null. What didn't work is
  // said above the menu there. A companion's row has two fields more, both about its file: noFile, why it can have none, or null, and goesWithout.
  const tellOf = (id, text, name = nameOf(id)) => { ctx.tell(`${name}: ${text}`); redraw(); };
  const rename = during(async (id, name) => {
    if (!name.trim() || name.trim() === nameOf(id)) return;
    const answer = await edit(id, { name });
    if (answer.refused) tellOf(id, answer.refused.text); else redraw();
  });
  // Whether its file goes without something, of itself or of a skin that belongs to it, as that isn't finished: said wherever the file is saved.
  const goesWithout = (id, coloring) => !!coloring?.list().changed.has(id) || !!itsSkins()?.hasUnfinished(id);
  // Whether to offer its file: not of a player skin that nobody changed (whoever has it has that file).
  const offersFile = id => !!made.canSave?.(id) && !made.isOnlySkin?.(id);
  const save = (id, file) => say => saveFile(id, ({ refused }, text) => { if (refused) tellOf(id, refused.text, file?.name); else say(text); }, file);
  // Even without a page the file can be saved as it came, and deleted.
  function withoutPage() {
    return (made.otherFiles?.() ?? []).flatMap(file => {
      const { id, name } = file, part = partOf(file);
      if (part?.canShow(file)) return [];
      const why = t(part && !all[file.for] ? 'made.no.companion' : 'made.no.editor');
      return [{ kind: wordOf(file.kind), id, for: null, name, noPage: true, focus: `yours:${id}`, locked: why, says: why,
        does: { ...(!isShut(file.kind) && { save: save(id, file) }), remove: byKey => remove(id, byKey, true, file) } }];
    });
  }
  function away() {
    return [...state.deleted.values()].flatMap(({ id, name, failed, isHere, file }) => {
      if (!isHere || (file ? made.nameOf(id) : all[id])) return [];
      const offer = undo.offered(`deleted:${id}`);
      return offer ? [{ kind: file ? wordOf(file.kind) : 'companion', id, for: file ? null : id, name, gone: { text: failed ?? t('made.deleted', { name }), undo: offer.does ? { focus: offer.key, does: offer.does } : null } }] : [];
    });
  }
  function theirs(coloring) {
    const row = me => {
      const { id } = me.design, way = coloring?.way(id) ?? null, isFixed = !!made.get(id)?.locked, isFromIcon = !!made.canSave && !!made.isFromIcon?.(id);
      return { kind: 'companion', id, for: id, name: nameOf(id), isNew: false, isUnfinished: !!way?.isUnfinished, focus: `yours:${id}`, look: null, picture: null, says: way?.says ?? null, locked: isFixed ? t('made.no.newer') : way?.locked ?? null,
        noFile: isFromIcon ? t('made.saveIcon') : null, goesWithout: goesWithout(id, coloring),
        does: { ...(way && !isFixed && { open: way.open }), ...(way?.discard && { discard: way.discard }), ...(!isFixed && { rename: name => rename(id, name) }),
          ...((isFromIcon || offersFile(id)) && { save: save(id) }), remove: byKey => remove(id, byKey, true) } };
    };
    const kept = inOrder(Object.values(all).filter(({ design }) => made.isMade(design.id))).map(row);
    const unfinished = coloring?.theirs() ?? { rows: [], lines: [] };
    return { rows: [...unfinished.rows, ...kept, ...withoutPage(), ...away()], lines: unfinished.lines };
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
    return answer;
  });
  // Says it under its switch when one that came or came back should be on screen and isn't, or isn't for good. (Its page
  // can be open by then.)
  function tellScreen(id, { onScreen, unsaved }) {
    if (isOn(id) !== onScreen || (onScreen && !unsaved)) return;
    state.offScreen.set(id, { text: t(onScreen ? 'made.no.on-not-saved' : 'made.no.not-on-screen'), on: onScreen });
    redraw();
  }
  // What stands under its switch: it couldn't be put there.
  function aboutScreen(me) {
    const { id } = me.design;
    if (!made.isMade(id)) return null;
    if (state.offScreen.has(id)) return { text: state.offScreen.get(id).text };
    return null;
  }

  const cardOf = coloring => ({ state, made, offersFile, goesWithout: id => goesWithout(id, coloring), change, useFile, remove, saveFile, draftBack, redraw, hold: ctx.hold, focus: ctx.focus, chooseOther });
  const eyesCtx = { state, made, pickEyes, redraw, hold: ctx.hold };
  const offNotes = made.on(redraw);          // what its picture says is known now
  let asking = null;
  const offProblems = made.onProblems?.(redraw);
  function fileProblems(coloring) {
    const rows = problemRows([...made.problems?.() ?? [], ...coloring?.problems() ?? []], {
      asking, name: id => all[id]?.design.name ?? made.nameOf?.(id), entry: one => (one.isDraft ? coloring : made).problemEntry?.(one),
      ask(key, entry) {
        if (asking?.busy) return;
        asking = { key, entry, busy: false, since: Date.now() };
        redraw();
        ctx.goTo(key + ':first');
      },
      cancel(one) {
        if (asking !== one || one.busy) return;
        asking = null;
        redraw();
        ctx.goTo(one.key + ':delete');
      },
      remove: during(async one => {
        if (asking !== one || one.busy) return;
        one.busy = true;
        redraw();
        try {
          if (await one.entry.remove() !== true) undo.say(t('made.no.not-deleted'));
        } catch (error) {
          undo.say(t(error?.code === 'unreadable' ? 'made.problemRead' : error?.code === 'changed' ? 'made.no.changed' : 'made.no.not-deleted'));
        }
        if (asking === one) asking = null;
        redraw();
        ctx.focus(one.key + ':delete', 'made:choose');
      }),
    });
    if (asking && !asking.busy && !rows.some(row => row.asked)) asking = null;
    return rows;
  }
  const offFiles = made.onFiles?.(() => { state.answers = state.answers.filter(isHere); redraw(); });
  const offChanges = runtime.on('change', ({ type, id, on, how }) => {
    if (type === 'onScreen' && state.offScreen.get(id)?.on !== on) state.offScreen.delete(id);
    if (type === 'designs') state.answers = state.answers.filter(isHere);
    if (type === 'designs' && how !== 'replaced') bin.heard(id);
  });
  return {
    isMade: made.isMade, inOrder, takeFiles, addMade, notices, finish, unsaved, unopened, putOnScreen, tellScreen, aboutScreen, deletedRows,
    removes: id => removing.has(id),         // it goes because it's being deleted here
    // For a menu that draws the page itself (menu/pages/make.js), as plain data: what goes on with the files, as in file-answers.js (answerRow, problemRows).
    files: coloring => ({ isOpening: state.opening || state.answers.some(a => a.trust && a.busy), tooMany: state.tooMany ? t('made.tooManyFiles', { n: MOST_FILES }) : null, choose: chooseNew,
      answers: onPage().map(a => answerRow({ coloring, asks, cameTo, confirm, decide, dismiss, pickApp, open: ctx.show, remove: a => remove(a.id, true, true, isCompanion(a) ? null : made.otherFiles().find(({ id }) => id === a.id)) }, a)), problems: fileProblems(coloring) }),
    // What is asked before anything else: whether files may be opened that came from somebody else. For menu/ask.js, or null.
    asked() {
      const waits = state.answers.find(a => a.trust && !a.busy);
      return waits ? trustQuestion({ dismiss, openAll, tick }, waits) : null;
    },
    theirs, deleted: (coloring, size) => bin.about(coloring, size),          // (made-deleted.js: about)
    card: (me, coloring, idPrefix) => madeCard(cardOf(coloring), me, idPrefix),
    cardFacts: (me, coloring) => cardFacts(cardOf(coloring), me),            // what that card shows
    eyes: (me, idPrefix) => madeEyes(eyesCtx, me, idPrefix),                 // where its eyes are, or null
    eyesFacts: me => eyesFacts(eyesCtx, me),
    download,                                // (text, file): a file that this page gives away itself, for a host that saves none
    // The person opens "Make your own" anew: what came of earlier files is over, unless it wasn't seen yet.
    startOver() {
      if (state.opening) return;
      Object.assign(state, { answers: state.answers.filter(a => a.waits || a.busy || a.trust), tooMany: false });
      for (const a of state.answers) a.waits = false;
    },
    loadDeleted: bin.load,                   // that page is open now, or something was deleted or brought back elsewhere
    // Another page is open now: what was said on the last one is over.
    moved() { visit++; asking = null; },
    left() { visit++; asking = null; state.notes.clear(); state.asked = null; state.name?.keep(); state.name = null; },
    destroy() { visit++; offNotes(); offProblems?.(); offFiles?.(); offChanges(); clearTimeout(typed); for (const address of [...addresses.keys()]) letGo(address); },
  };
}
