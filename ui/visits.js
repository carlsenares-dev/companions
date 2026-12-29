// A visit to an editor in the menu: its place over the list and the page, from opening it until it's left, whichever way. Only one
// editor can be open, so there is one of these for the menu (drawing.js makes it), for every kind of thing that is colored there:
// what is the same for all of them is here, what differs is given with each kind.
//
// The element of a visit and its editor are made once and nobody else touches them. Every way out goes through leave(), which ends
// what is open and has it kept. What is answered after that only changes the lists, and says what failed or went on as another one:
// it opens no page and moves no focus. And nothing that was colored is lost without a word, whichever way somebody goes.
//
//   const visits = createVisits(ctx)           // ctx: drawing.js's. Its drafts are only asked to send what waits, for every kind
//   const mine = visits.add(kind)              // once for each kind
//   mine.begin({ id, from, label, … })         ends the visit there is, and opens the editor. Gives the visit, or null when it can't be opened
//   await mine.find(one, () => drafts.open(id))   what that gives, for begin; or null: it was refused (which is said), or something
//                                              else was opened or left meanwhile, of whichever kind
//   mine.heard(one)                            for whoever listens to the drafts: something about this one changed, with the answer in
//                                              it if there is one. Whether that is the open one: then nothing behind it needs drawing
//   mine.open                                  the visit, when one of this kind is open, else null
//   visits.next()                              something is being opened that needs a moment. Gives a function: whether it's still wanted
//   visits.during(promise)                     something is under way that a window that closes waits for. Gives the promise
//   visits.tell(text)                          says it above the menu until it's closed
//   visits.turn                                a number that changes whenever something is opened or left: as long as it's the same, what
//                                              was being opened then is still wanted
//   isOpen, leave, notices, finish, focus, unsaved: as the panel asks for them
//
// A visit (v below) has what begin was given: id, which changes when it goes on as another one; from, the key (data-focus) of what
// opened it; label, for its place; and whatever its kind needs itself, for example whose skin it is. Besides these it has
//   visit           the handle from open, when there is one. Only the id changes when the work moves.
//   el, editor      its place, and what `open` gave
//   last            the last step the editor told, { [what]: …, name, why }, or null
//   isOut           "Use it" went through, and it stayed open with what was colored since
//
// Wherever a kind is asked about something that need not be a visit, `one` is anything with an id, as the kind has it: a visit, one of
// `unsent`, or what it gave to `heard` or `find`. Nothing here compares ids. An answer is one from maker/drafts.js: { id, became, … }.
// With `refused` in it, it wasn't kept, whatever else it says.
//
// A kind gives
//   what                    the word its editor has for what is colored, in now() and onDone: "source", "skin"
//   open(v, on)             makes the editor in v.el, with `on` among its options: { others, onChange, onDone, onBack } (editor.js and
//                           skin-editor.js in maker/editor/ say what they are). Gives it: { now, using, kept, focus, destroy }, and
//                           back() where it has more than one screen: one back within it, and whether there was one
//   keep(v, colored, name, why)     has a step kept: a promise of the answer. colored null: there's nothing to keep, and why says which.
//                           (Else why is whatever else the editor told with that step, or null.)
//   use(v, about)           "Use it", about: what onDone was given. A promise of the answer
//   unsent()                all of this kind that isn't kept yet, open or not: [{ id, text, … }]. text: why, null while it only waits.
//                           That is said above the menu for as long as it's in there
//   isAbout(v, one)         whether this is about that visit
//   nameOf(one)             what it's called, for words about one that isn't open
//   companion(v)            the companion that is colored: the editor has its colors already, and gets those of the others on screen
//   since(v)                the words for "Use it" went through, and the editor stays with what was colored since the press
//   used(v)                 "Use it" went through, and the editor is closed: the page that comes now, its words and the focus
//   back(v)                 the same for the way back, with Escape or the editor's Back
// and, if it needs them
//   leaving(v, about)       somebody leaves, or can be gone soon (a hidden page, a window that closes): what is kept only now. about: all
//                           that is on the grid. It has been told as a step already, if it was one
//   through(v, answer)      "Use it" went through, whether the editor is still open or not: nothing in here opens a page or moves the focus
//   lost(v, { why, refused })       words for what would be lost now, or null. It's asked when the newest step isn't kept anywhere:
//                           there was nothing to keep, and the editor said why, or it was refused and isn't in `unsent` for that, so
//                           nobody tries again. While the editor is open it only has the refusal above the menu (of the rest its own bar
//                           speaks). Once it's left these words stand there, and a window that closes hears them (finish). With `lost`, a
//                           window that closes waits for the answer to every step
//
// Only the newest step counts, since all that was colored is in it. An answer about an older one says nothing of it, and an older one is
// never sent again. When the newest was refused and nobody tries it again, it's sent once more when somebody leaves or can be gone soon:
// what was in its way can be over by now. What is said then goes by that answer.
import { companionName } from './content.js';
import { h } from './dom.js';
import { colorsOf } from './swatches.js';
import { t } from './strings.js';
import { lookFor } from '../engine/skins.js';

export function createVisits(ctx) {
  const { drafts, runtime, undo, redraw } = ctx;
  const kinds = [];
  let visit = null;                          // besides what is said above: { kind, count, known, no, note, moved, off() } (count, known, no: step)
  let turn = 0;                              // counts what is opened and left: an opening that was overtaken doesn't come any more
  const uses = new Map();                    // the visits whose "Use it" is under way, also one that was left meanwhile -> the number of the step that is in it
  const said = [];                           // what stays above the menu until it's closed: { text, isLoss }
  // Every "Use it", and whatever else a kind says, until it's answered, also when the editor was left meanwhile (finish). The
  // one that is still being checked in the editor counts from the press on.
  const underWay = new Set(), isBusy = () => underWay.size > 0 || !!visit?.editor.using();
  function during(work) {
    const done = work.then(() => {}, () => {});
    underWay.add(done);
    done.then(() => underWay.delete(done));
    return work;
  }
  function next() {
    const now = ++turn;
    return () => now === turn;
  }

  // One screen back within the editor, before anybody leaves it: whether there was one.
  const stepBack = v => !!v.editor.back?.();
  const isIt = (v, kind, one) => v?.kind === kind && (one.visit && v.visit ? one.visit === v.visit : kind.isAbout(v, one));
  const unsentOf = v => v.kind.unsent().filter(one => v.kind.isAbout(v, one));
  // (What waits there can be an older step, with another reason or none. One that goes on as another one, and couldn't be kept as
  // that, waits there under its new id, of which the visit only hears once it's kept.)
  const isTried = (v, { id = v.id, refused }) => [...unsentOf(v), ...unsentOf({ ...v, id })].some(({ text }) => text === refused?.text);
  const isNo = answer => !!answer.refused || answer.became === 'refused';
  // How the bar says what became of a step (maker/editor/editor.js: onChange). Why it isn't kept stands above the menu.
  const inBar = answer => (isNo(answer) ? false : answer.became === 'empty' || answer.became === 'discarded' ? null : true);
  // (The wish that "Use it" turns on a switch can come with a step that changes nothing else: `why`, or in what onDone was given.)
  const isLast = (v, about) => !v.last || (v.last[v.kind.what] === about[v.kind.what] && v.last.name === about.name && (!v.last.why?.enablePointer || !!about.enablePointer));

  // ---------- opening one ----------
  function begin(kind, given) {
    leave();
    if (visit) return null;
    const v = visit = { ...given, kind, last: null, isOut: false, count: 0, known: 0, no: null, note: null, moved: null }, waits = unsentOf(v).find(({ text }) => text);
    if (waits) v.no = { why: null, refused: waits, isTried: true };
    v.el = h('section', { class: 'companion-maker', 'aria-label': v.label });
    ctx.opened(v.el);
    try {
      v.editor = kind.open(v, { others: () => onScreen(kind.companion(v)), onChange: (...now) => step(v, ...now), onDone: (about, isCurrent) => during(use(v, about, isCurrent)), onBack: () => goBack(v) });
    } catch (error) {
      console.error(error);
      visit = null;
      ctx.closed(v.el);
      tell(t('made.no.failed'));
      return null;
    }
    v.editor.focus();
    listen(v);
    return v;
  }
  async function find(kind, one, ask) {
    const isWanted = next();
    await ctx.settled();
    const found = await ask();
    if (!isWanted()) return null;
    if (!found.refused) return found;
    tell(`${kind.nameOf(one)}: ${found.refused.text}`);
    return null;
  }
  // The page can be gone soon when it's hidden. Undo belongs to the editor, also from the top bar or where nothing has
  // the keyboard's focus.
  function listen(v) {
    const page = v.el.ownerDocument, view = page.defaultView;
    const send = () => { takeOver(v); drafts.flush(); }, hidden = () => { if (page.hidden) send(); };
    const isEscape = e => e.key === 'Escape' && !e.defaultPrevented && !e.isComposing && !e.repeat;
    const keys = e => {
      const target = e.composedPath()[0], isUndo = (e.metaKey || e.ctrlKey) && !e.altKey && ['z', 'y'].includes(e.key.toLowerCase());
      if (v.el.contains(target) || !ctx.isOurs(target)) return;
      if (isEscape(e) && v.el.querySelector('.ed-start') && stepBack(v)) { e.preventDefault(); return; }
      if (!isUndo || e.defaultPrevented || target.matches?.('input, textarea, [contenteditable]')) return;
      e.preventDefault();
      v.el.querySelector('.companion-editor')?.dispatchEvent(new view.KeyboardEvent('keydown', { key: e.key, code: e.code, metaKey: e.metaKey, ctrlKey: e.ctrlKey, shiftKey: e.shiftKey, bubbles: true, cancelable: true }));
    };
    // (With the focus nowhere Escape goes one back from a question; what is open on the grid isn't left by it.)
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

  // ---------- its steps ----------
  // They have numbers. count: the newest one's; known: that of the newest one that was answered; no: why that one isn't kept, null when
  // it is, else { why, refused } as for `lost`, and isTried: it's in `unsent` for that, so it's tried again.
  function step(v, colored, name, why = null) {
    const { kind } = v, n = ++v.count;
    v.last = { [kind.what]: colored, name, why };
    const asked = kind.keep(v, colored, name, why);
    if (kind.lost) during(asked);
    return asked.then(answer => {
      answered(v, n, answer, colored ? null : why);
      return inBar(answer);
    });
  }
  function answered(v, n, answer, why = null) {
    if (n < v.known) return;
    const had = v.no;
    v.known = n;
    v.no = isNo(answer) ? { why, refused: answer.refused, isTried: isTried(v, answer) } : why && { why };
    if (visit !== v) sayLoss(v); else if (had || v.no) redraw();
  }
  const lossOf = v => (v.no && v.known === v.count && !v.no.isTried && v.kind.lost?.(v, v.no)) || v.editor?.loss?.() || null;
  // (While "Use it" is under way, what is on the grid can still be kept with that.)
  function sayLoss(v) {
    const words = uses.has(v) ? null : lossOf(v);
    if (words) tell(words, true);
  }

  // ---------- leaving ----------
  // What is open is kept: it's told as a step. One that was refused for good is sent once more, unless "Use it" has it. (The bar hears of
  // that only from here.)
  function takeOver(v) {
    const about = v.editor.now(), { no, last, count } = v;
    v.kind.leaving?.(v, about);
    if (!no?.refused || no.isTried || v.known < count || uses.get(v) === count) return;
    step(v, last[v.kind.what], last.name, last.why).then(bar => { if (visit === v && v.count === count + 1) v.editor.kept(bar); });
  }
  // What won't fit in a draft stays open, unless the menu itself is being destroyed.
  function leave({ destroying = false } = {}) {
    turn++;
    const v = visit;
    if (!v) return false;
    const hadFocus = v.el.contains(v.el.getRootNode().activeElement);
    takeOver(v);
    if (visit !== v) return true;            // (whoever was told of the last step has left already)
    if (!destroying && v.editor.loss?.()) return false;
    visit = null;
    v.editor.destroy();
    v.off();
    drafts.flush();
    ctx.closed(v.el, hadFocus);
    sayLoss(v);
    return true;
  }
  // One screen back, with Escape and with the editor's Back.
  function goBack(v) {
    if (visit !== v || stepBack(v)) return;
    if (leave()) v.kind.back(v);
  }

  // ---------- "Use it" ----------
  // With what was on the grid when it was pressed. What was colored since then is a draft of what comes out of it, and the
  // editor stays open with that. Else on to its page.
  async function use(v, about, isCurrent = () => isLast(v, about)) {
    const { kind } = v;
    v.note = v.moved = null;
    const n = isCurrent() ? v.count : 0;                      // (0: there are newer ones, and which it was doesn't matter)
    uses.set(v, n);
    const asked = kind.use(v, about);
    if (v.last && !isCurrent()) step(v, v.last[kind.what], v.last.name, v.last.why);   // (colored while this was checked)
    redraw();
    const answer = await asked.finally(() => uses.delete(v)), why = answer.refused?.text ?? null, moved = answer.became === 'as-new' ? answer.text : why && v.moved;
    v.id = answer.id ?? v.id;
    if (!why) answered(v, n, answer);
    const isSaid = !!why && isTried(v, answer);
    if (visit !== v) {
      for (const words of [!isSaid && why, moved]) if (words) tell(`${kind.nameOf(v)}: ${words}`);
      if (!why) kind.through?.(v, answer);
      if (!why || !isCurrent()) sayLoss(v);                    // (else that is what was just said)
      return;
    }
    if (moved) tell(moved);
    if (why) { v.note = isSaid ? null : { text: why }; redraw(); return; }
    v.isOut = true;
    kind.through?.(v, answer);
    if (visit === v) v.editor.now();
    if (visit !== v) return;                 // (left from in there)
    if (!isCurrent()) {
      v.note = { text: kind.since(v) };
      undo.say(v.note.text);
      redraw();
      return;
    }
    if (leave()) kind.used(v);
  }

  // ---------- what there is to say ----------
  // Why something isn't kept stays until it is; the rest until it's closed.
  function tell(text, isLoss = false) {
    if (!said.some(one => one.text === text)) said.push({ text, isLoss });
    redraw();
  }
  // theirs: what the host says already (the desktop's says why the window stayed open).
  function notices(theirs = []) {
    const v = visit, mine = v?.note, gone = v?.no?.refused && lossOf(v) ? v.no.refused.text : null;
    const waiting = kinds.flatMap(kind => kind.unsent().filter(({ text }) => text && !theirs.some(one => one.text.includes(text)))
      .map(one => ({ text: isIt(v, kind, one) ? one.text : `${kind.nameOf(one)}: ${one.text}` })));
    if (gone) waiting.push({ text: gone });
    const close = one => () => { said.splice(said.indexOf(one), 1); };
    return [...waiting, ...mine && !waiting.some(({ text }) => text === mine.text) ? [{ ...mine, close: () => { if (visit?.note === mine) visit.note = null; } }] : [], ...said.map(one => ({ text: one.text, close: close(one) }))];
  }
  function heard(kind, one) {
    if (one.became === 'as-new') {
      const before = { ...one, id: one.from }, used = [...uses.keys()].find(v => isIt(v, kind, before));
      if (isIt(visit, kind, before)) visit.id = one.id;
      if (used) Object.assign(used, { id: one.id, moved: one.text });          // (what came of "Use it" says it)
      else tell(isIt(visit, kind, one) ? one.text : `${kind.nameOf(one)}: ${one.text}`);
    }
    const v = visit;
    if (!isIt(v, kind, one)) return false;
    if (!one.became && !one.refused) return true;
    // (It's about what the drafts have, which needn't be the newest step: that one's answer comes to `step`. Only of a later try, long
    // after that, the bar doesn't know yet.)
    const { no } = v;
    if (isNo(one)) { if (!no || no.isTried) v.no = { why: null, refused: one.refused, isTried: true }; }
    else if (!no) return true;
    else if (no.isTried && !unsentOf(v).length) { v.no = null; v.editor.kept(inBar(one)); }
    redraw();
    return true;
  }

  return {
    add(kind) {
      kinds.push(kind);
      return { begin: given => begin(kind, given), find: (one, ask) => find(kind, one, ask), heard: one => heard(kind, one), get open() { return visit?.kind === kind ? visit : null; } };
    },
    next, during, tell, leave, notices,
    get isOpen() { return visit !== null; },
    get turn() { return turn; },
    focus() { visit?.editor.focus(); },
    // Before the host closes the menu: what is open is taken over before this returns, and sent. While something is under way,
    // once more after it. The editor stays, in case the window does. Resolves to words for the first thing that would be lost with
    // the window (`lost`), or to null. What was refused and is tried again isn't meant: the host hears of that from drafts.flush().
    async finish() {
      const before = [...said];
      if (visit) takeOver(visit);
      const sent = drafts.flush();
      if (isBusy()) {
        while (isBusy()) await Promise.allSettled([...underWay, visit?.editor.using()]);
        await drafts.flush({ refused: false });
      }
      await sent;
      return said.find(one => one.isLoss && !before.includes(one))?.text ?? (visit && lossOf(visit));
    },
    unsaved: () => isBusy() || !!(visit && lossOf(visit)),     // whether finish() would have something to wait for or to say
  };
}
