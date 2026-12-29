// The editor in which somebody makes a companion: a grid with its tools and colors, and beside it the companion
// already moving. It stands in an element or a ShadowRoot, is made once and keeps itself up to date.
//
//   const editor = createEditor(root, { source, begins, used, ways, name, enablePointer, check, isOn, onChange, onDone, onBack, tr, nonce })
//   editor.now()                    { source, name }, with everything that is on the grid (source null: nothing begun yet)
//   editor.loss()                   what the draft can't hold, in words, or null
//   editor.using()                  the "Use it" that is under way, from the press on: a promise that is over with it, or null
//   editor.kept(value)              what a later try of the host came to, for the newest step: as onChange's promise gives it
//   editor.focus()                  the keyboard's focus to the grid, or to the first question
//   editor.back()                   one screen back within it: from an animation to the companion, from the grid to the first question if it began
//                                   there, from a page of that to the question. false: there is none, so the host leaves
//   editor.destroy()                closes it for good. What was open is kept and told once more; after that nothing is
//                                   told any more, also when it's called while onChange or onDone is being told something
//
// source: a drawing to go on with (maker/source.js); without one it first asks what to begin with. begins: it's one to begin with,
//     as a copy of one of ours. Its colors get their names here then, as those of what is chosen at the first question do.
// used: the source it was last used with as a companion, if it was: what was colored since and isn't in its own animations yet is offered then, also
//     when it's opened again before it's used (carrying.js).
// ways: which of the two other ways to begin have a tile at the first question, 'companion' and 'picture' (start.js): both without it, none for a host
//     that has asked for that itself.
// enablePointer: that drawing's draft has the wish that "Use it" turns on the companion's switch for playing with the pointer.
// check(design): the check the preview and "Use it" go through (maker/stage-check.js).
// isOn(action): whether the companion's own switch for an action (engine/catalog.js) is on. Without it nothing is said about them.
// onChange(source, name, wish): after every step. wish: { enablePointer: true } when "Use it" would turn on that switch by now. A promise it gives says when the draft is kept ("Draft kept"). With false it
//     isn't, with null there is nothing to say, and when it fails it isn't either, with the error's words. Without a
//     promise nothing is said.
// onDone({ design, source, name, enablePointer }): "Use it", with the drawing and the name as they were when it was pressed, and a design
//     that was made from just that and passed the check. Until the promise it gives is over the button can't be pressed
//     again; coloring goes on meanwhile.
// onBack(): Back was pressed. The host asks back() first, and leaves when there is nothing in here to go back to. The draft is the host's.
//
// The screen is screen.js, the same for every editor. Here is what a drawing of one's own has besides: the first question, what the
// grid shows of it with its marks, a selection and the size, the line over the grid, and beside it the card with its two tabs: what is
// known of its body, and its animations to pick.
// work.js has the drawing and every action. now() and destroy() end what is open like any action does, and keep it.
//
// An animation somebody draws for it has a screen of its own that takes the place of this one meanwhile: play-visit.js. Everything the
// host asks of this editor goes to that one then, and it's told of drafts with the animation in them.
import { seg } from '../../ui/dom.js';
import { cleanName } from '../../engine/made-file.js';
import { build } from '../plans/free.js';
import { begun as withNames, partIn, viewOf } from '../source.js';
import { createAnimations } from './animations.js';
import { createCarrying } from './carrying.js';
import { button, colorName, h, redraw, textsWith } from './kit.js';
import { canBeFound, kindOf } from './marks.js';
import { momentsOf, placesOf } from './moves.js';
import { ownMoves, shownColors } from './own-moves.js';
import { createPanel } from './panel.js';
import { createVisits } from './play-visit.js';
import { createScreen } from './screen.js';
import { createSizing } from './sizing.js';
import { createStart } from './start.js';
import { createTabs } from './tabs.js';
import { colorsIn } from './tools.js';
import { known, noteAt, problem } from './words.js';
import { createWork } from './work.js';

const TOOLS = { pencil: 'B', eraser: 'E', fill: 'G', picker: 'I', select: 'S', size: null }, TABS = { body: 'eyes-bead', moves: 'walk' };
const WISH = { enablePointer: true };
const BREAK = 8;                                               // ms the page has for itself between two pieces of what carrying.js works out

export function createEditor(root, { source = null, begins = false, used = null, ways, name = '', enablePointer = false, check, others = () => [], isOn = () => null, clipboard = { piece: null }, onChange = () => {}, onDone = () => {}, onBack = () => {}, tr, nonce } = {}) {
  const t = textsWith(tr);
  let work = null, parts = null, carrying = null, start = null, over = null, gone = false;   // work, parts and carrying: once there is a drawing. over: the one the question lies over
  let begun = { source: null, name: cleanName(name) }, asked = null;   // until then, and again after an Undo back to there; what it began with when that was asked in here: { isPicture }
  const now = () => work?.now() ?? begun;
  const screen = createScreen(root, { t, nonce, check, others, onBack, tools: TOOLS,
    now, undo, can: () => (work && start ? { undo: true, redo: false } : { ...work?.can(), ...(work && isNew() && { undo: true }) }), typing(text) { if (work) work.typing(text); else begun = { ...begun, name: cleanName(text) }; },
    onStep: about => onChange(about.source, about.name, ...(work.pointer(about) ? [WISH] : [])), onUse: (design, about) => onDone({ design, source: about.source, name: about.name, ...(work.pointer(about) && WISH) }),
    design: about => resultOf(about).design, reason, knows: about => isEmpty(about) || results.has(about), show,
    draw, line: options, beside: words, holds(on) { parts.animations.wait(on); if (!on) carrying.goOn(); }, describe, locked: () => (work.canEdit() ? null : t('sideEmpty')), hat: on => work.hat(on),
    grid: { tap: (square, last) => work.tap(square, last) },
    escape, keys }), { element: el, body } = screen;
  const visits = createVisits({ t, tr, nonce, check, others, clipboard, element: el, built: about => resultOf(about),
    tell: about => onChange(about.source, about.name, ...(work.pointer() && about.source.picks?.pointer === now().source.picks?.pointer ? [WISH] : [])),
    leave() { work.end(); return gone || closed(now()) ? null : now(); }, hide(on) { parts.preview.rest(on); panel(); }, back });

  // The first question. While nothing has been done with what was chosen there, Undo leads back to it (undone steps would
  // be lost with that, so not as long as there is one to do again).
  // (What was chosen can bring a name: a copy's, a picture's. One that somebody typed before goes first.)
  function ask() {
    start = createStart(body, { t, ways, goOn: work && stay, onStart(chosen, { name: brought = '' } = {}, way = null) {
      if (work) { work.anew(chosen, now().name || cleanName(brought)); goOn(); return true; }
      start.destroy(); start = null; asked = { isPicture: way === 'picture' };
      begin(chosen, begun.name || cleanName(brought));
      return false;
    } });
  }
  // Somebody went back to the question with something colored: it lies over the grid, and all of that stays as it is. Something else that is chosen
  // is a step like any other, so Undo has what was there before.
  function askAgain() {
    work.end();
    if (gone) return;
    el.classList.add('ed-to-begin'); parts.preview.rest(true);
    over = now().source;
    ask(); start.focus(); screen.showBar();
  }
  // With what they have: the next Back leads to the question as they leave it now.
  function stay() { start?.keep(); goOn(); }
  function goOn() {
    if (!start || !work) return;
    start.destroy(); start = null;
    el.classList.remove('ed-to-begin'); parts.preview.rest(false);
    screen.changed(); screen.focus();
  }
  function oneBack() {
    if (visits.isOpen()) return visits.goBack();
    if (start) return start.back();
    if (!asked || screen.using()) return false;                // (it was opened with its drawing; or it's being used, and the host has the rest)
    work.end();
    if (gone) return true;
    if (isNew() && !begun.name && !asked.isPicture) undo(); else askAgain();   // (a ready shape nobody touched is one click away there. A name or a picture is theirs)
    return true;
  }
  // (Not while "Use it" is under way: what is used stays there until that is over.)
  const isNew = () => { const { undo: some, redo } = work.can(); return asked && !screen.using() && !some && !redo; };
  function undo() {
    if (start) { stay(); return; }                             // (it lies over the grid)
    if (isNew()) work.end();                                   // (a name that is being typed is a step)
    if (!isNew()) { work.undo(); return; }
    parts.animations.destroy(); carrying.destroy(); screen.stop();
    el.classList.remove('ed-animated');
    work = parts = carrying = said = line = built = null; covered = true;
    ask(); start.focus(); screen.showBar();
  }

  function begin(first, name, wishes = {}) {
    work = createWork({ source: first, name, ...wishes }, { kept(about) { carrying.kept(about); if (about.source !== over) goOn(); screen.tell(about); }, changed: screen.changed, release: screen.release, clipboard, built: resultOf, carry: keep => carrying.press(keep) });
    parts = screen.begin(work);
    // (Never while somebody colors or draws an animation, and the preview comes first.)
    carrying = createCarrying({ first: now(), used, build, changed: words, isFree: () => !work.isOpen() && !visits.isOpen() && !parts.grid.busy() && screen.shown() === now(),
      later(does) { const timer = setTimeout(does, BREAK); return () => clearTimeout(timer); } });
    const tabs = createTabs(parts.beside, { t, tabs: TABS, on: work.tab });
    Object.assign(parts, { tabs, panel: createPanel(tabs.places.body, { t, on: work }), animations: createAnimations(tabs.places.moves, { t, on: { moment: work.moment, animate: work.animate, needs, own: { pick: work.animateOwn, remove: work.removeOwn, change: (id, from) => visits.open(id, null, from), make: (as, from) => visits.open(null, as, from) } } }), sizing: createSizing(parts.grid.over, { t, on: work }) });
    screen.changed(); screen.focus();
  }

  // ---------- building and showing it ----------
  const results = new WeakMap(), newestOf = new WeakMap();     // { source, name } -> what the build step made of it; a source -> the same, whatever its name was
  const resultOf = about => { if (!results.has(about)) { results.set(about, build(about.source, { name: about.name })); newestOf.set(about.source, results.get(about)); } return results.get(about); };
  const isEmpty = about => !about.source || !colorsIn(about.source).length;
  let covered = true;                                          // whether a text is in front of the preview
  function show(about) {
    const { design } = resultOf(about);
    if (isEmpty(about)) covered = parts.preview.empty(t('begin'));
    else if (design) covered = parts.preview.show(design, about);
    else covered = parts.preview.hold(t(problem(resultOf(about))));   // (until there has been one that moves, what is missing stands in its place)
    if (design && about === work.eyed() && about !== blinked) { blinked = about; parts.preview.blink(about); }
  }
  // What somebody picked plays once, as soon as what was made of this is there (at once when it is already). When it doesn't, the
  // line under it says why, until something else is done. The pick stays.
  let played = null, unplayed = null;                          // the last one that was asked for; { plays, why } of one that didn't play
  const WHY = { room: 'noRoom', nothing: 'notNow', partner: 'notNow', unknown: 'notNow' };
  async function plays(about) {
    const next = work.plays();
    if (!next || next === played || next.about !== about) return;
    played = next; unplayed = null;
    if (resultOf(about).plays?.some(({ id }) => id === next.id)) return;   // (why it can't be played is in its row)
    const { reason } = await parts.preview.play(next.key, about);
    if (gone || !work || next !== work.plays() || !WHY[reason]) return;
    unplayed = { plays: next, why: WHY[reason] };
    words();
  }
  // One sentence, where it belongs. Something wrong comes first, then what isn't in its animations yet, then what could be better.
  const COULD = ['cantBlink', 'note.eyes-open'];
  let said = null, line = null, blinked = null;                // a text's key; what the line was drawn for; the step it blinked for
  // As long as nothing is known of its eyes there is one thing to do about it. (Or they can't shut: then that is said.)
  const eyesOf = about => viewOf(about.source, 'front').eyes, unseen = about => eyesOf(about).how === 'auto' && !eyesOf(about).boxes.length;
  function words() {
    const about = now();
    if (screen.shown() === about) plays(about);
    if (isEmpty(about)) said = null; else if (screen.shown() === about) said = screen.fault() === about ? 'fault' : covered ? null : problem(resultOf(about)) ?? (unplayed && unplayed.plays === work.plays() && unplayed.plays.about === about ? unplayed.why : null) ?? (unseen(about) ? 'cantBlink' : resultOf(about).notes.includes('eyes-open') ? 'note.eyes-open' : null);
    // (What there is to say about its animations doesn't wait for the preview.)
    const its = !said || COULD.includes(said) ? carrying.says() : null, next = its ? `carry ${Object.values(its)} ${its.isDone && isAway(its.first)}` : String(said);
    if (next !== line) {
      // (Its eyes are chosen in their row of the panel, and nowhere else.)
      if (its) parts.preview.say(null, ...carryLine(its)); else parts.preview.say(said && t(said));
      line = next;
    }
    parts.preview.place(!!about.source.plays?.length);
    panel(); parts.preview.kind(now().source.kind);
    carrying.goOn();
  }
  // What was colored and isn't in its animations yet, with the button that puts it in; after that, that it is. Where the preview is small this lies over it:
  // the offer is only its button there, which then says all of it, and what comes after it only the first sentence (styles.js).
  function carryLine({ n, all, isDone, left, first }) {
    const some = n < all ? 'Some' : 'All', does = (name, text, press) => h('span', { class: `ed-does ed-${name}` }, button({ cls: 'btn ed-offer', focus: `carry:${name}`, text, press }));
    if (isDone) return [h('span', { class: 'ed-carried' }, t(`carry.did${some}`, { n, all }), left > 0 && h('span', { class: 'ed-left' }, ` ${t('carry.left', { n: left })}`)), isAway(first) && does('see', t('carry.see'), () => see(first))];
    return [h('span', { class: 'ed-carries' }, t(`carry.${some.toLowerCase()}`, { n, all })), does('carry', [h('span', { class: 'ed-full' }, t('carry.do', { n })), h('span', { class: 'ed-brief' }, t(`carry.do${some}`, { n, all }))], carryNow)];
  }
  function carryNow() {
    work.carry();
    const at = name => el.querySelector(`[data-focus="carry:${name}"]`), see = at('see');
    if (gone || at('carry')) return;                           // (no room in the file: it's all as it was)
    see?.focus({ preventScroll: true });
    if (!see || el.getRootNode().activeElement !== see) parts.grid.focus({ stays: true });   // (it isn't seen where the preview is small, and nothing moves for this line)
  }
  // Whether there is a way to go to one of its animations: it's there, but not in the tab that is open, or its row isn't. (One for a moment the companion hasn't
  // any more stands under the rows.)
  function isAway(id) { const { tab, moment } = work.state(), { plays = [], kind } = now().source, play = plays.find(one => one.id === id); return !!play && (tab !== 'moves' || (moment !== play.as && placesOf(kind).includes(play.as))); }
  function see(id) { work.see(id); if (!gone) toOwn(id); }
  // The keyboard to one of its animations. Gives whether it's there.
  function toOwn(id) { resultOf(now()); words(); return parts.animations.focusOwn(id); }   // (so that it's in its row right now)
  function reason(about) { if (isEmpty(about)) return t('no.none'); const why = problem(resultOf(about)); return why && t(why); }

  // ---------- what is on the screen ----------
  // What the grid shows: a view, or the side that's made from the front, which nobody can color.
  function draw() {
    const { source, colors, art, held, ready } = work.picture(), { view, tool, tip, color, mirror, about, aim, mark, question } = work.state(), open = !!work.drawn(), [w, tall] = work.size();
    const tools = work.canEdit(), paints = tools && !aim && ['pencil', 'eraser', 'fill'].includes(tool);
    const suggestion = source === now().source ? work.suggestion() : work.madeSide(source);
    parts.grid.show({ key: view, art: art ?? suggestion?.art ?? source.front.art.map(row => '.'.repeat(row.length)), colors, fixed: false, tools, ready, label: t('grid', { w, h: tall }) });
    if (held) parts.grid.hold(held.squares, held.color);
    el.classList.toggle('ed-made', !open);
    parts.grid.pen({ color: tool === 'eraser' || !paints ? null : color, tip: aim || tool === 'size' || tool === 'select' ? 0 : ['pencil', 'eraser'].includes(tool) ? tip : 1, mirror: (paints || (about !== 'mouth' && (aim === 'frame' || (open && about)))) && mirror });
    parts.grid.tapping(aim === 'eye');
    const all = work.marks(), boxes = all.filter(one => one.how !== 'turn' && one.how !== 'head'), n = boxes.length, nth = one => (boxes.includes(one) ? boxes.indexOf(one) : one.i);
    parts.grid.marks(all.map(one => ({ ...one, label: t(`mark.${one.how === 'turn' ? 'turn' : one.part}`, { i: nth(one) + 1, n }), name: nth(one) || one.how === 'turn' ? null : t(`row.${one.part}`), away: t(one.how === 'turn' || one.how === 'head' ? 'putBack' : 'takeAway'), title: one.how === 'turn' ? t('dot') : null,
      grabs: !aim || one.id === mark || one.how === 'turn' || one.how === 'head' })), mark);   // (while new ones are shown, a press begins one)
    parts.grid.select(work.selected());
    parts.sizing.show(tool === 'size' && open, question?.about === 'edge' ? question : null, [w, tall]);
  }
  function describe(square) {
    return t('at', { c: square[0] + 1, r: square[1] + 1, color: colorName(t, work.colorAt(square)) });
  }
  // The card beside the grid, with the tab that is open. The color chooser has its place while a color is open.
  function panel() {
    const { view, question, tab } = work.state(), hidden = !!work.open('color');
    parts.tabs.show(tab, hidden);
    el.classList.toggle('ed-animated', tab === 'moves');
    parts.panel.show({ source: now().source, view, rows: rows(), asks: question?.about === 'side', gone: view === 'side' && !!newestOf.get(now().source)?.notes?.includes('side-gone') });
    animations(tab === 'moves' && !hidden && !visits.isOpen());
  }
  // Its animations. What it does now is read from what the build step made: until that is there, the rows stay as they were.
  let built = null;                                            // { of, rows, own, colors, design, no } of the newest one that has been built, of: what was made of it. no: why nothing can be drawn for it
  function animations(open) {
    const about = now(), { source } = about, result = results.get(about), { moment, message } = work.state();
    if (open && (result ? result !== built?.of : !built)) built = { of: result, rows: momentsOf(source, result?.design ?? null), own: ownMoves(source, result ?? null), colors: shownColors(source, result?.design ?? null), design: isEmpty(about) ? null : result?.design ?? null, no: result || isEmpty(about) ? reason(about) : null };
    parts.animations.show({ ...built, rows: open ? built.rows : null, why: closed(about, built?.no ?? null), open: moment, message, design: built?.design ?? null, off: !work.pointer() && isOn('pointer') === false });
  }
  // Why nobody can go and draw one now: { text, isBrief }, or null. (Once "Use it" is through with it the host may close all of this.)
  function closed(about, no = reason(about)) { return screen.using() ? { text: t('keeping'), isBrief: true } : no ? { text: no, isBrief: false } : null; }
  // From drawing one. What was there stays as it was, and the keyboard is on that animation, or on what led to it.
  function back({ from, told, ...got }) {
    const before = now();
    work.visited(got);
    if (!gone && now() === before && told !== before.source) screen.tell(before);
    if (gone) return;                                          // (and it may have closed all of this when it did)
    if (!toOwn(got.id)) (el.querySelector(`[data-focus="${from}"]`) ?? el).focus();
  }
  // To where somebody adds the arms or legs a move needs.
  function needs(part) {
    work.needs(part);
    const head = parts.tabs.places.body.querySelector(`[data-focus="known:${part}"]`);
    head?.focus(); head?.scrollIntoView({ block: 'nearest' });
  }
  // What is known of its eyes, mouth, arms, legs and what dangles, once there is something to know it of.
  function rows() {
    const about = now(), { source } = about, { view, about: open, aim, mark, mirror } = work.state(), drawn = viewOf(source, view);
    if (!drawn || isEmpty(about)) return [];
    const result = newestOf.get(source);                       // (while it's being built nothing is said about it yet)
    return ['eyes', 'mouth', 'arms', 'legs', 'hanging'].filter(part => part !== 'legs' && part !== 'hanging' || source.kind === { legs: 'legs', hanging: 'floats' }[part]).map(part => {
      const value = partIn(drawn, part), ready = value.how === 'added' && part !== 'hanging', isOpen = open === part;
      return { part, has: known(source, view, part), how: isOpen && part === 'arms' && mark && work.marks().some(one => one.how === 'turn') ? 'dotHow' : null, note: result ? noteAt(result, source, view, part) : null, open: isOpen, aim: isOpen ? aim : null, none: value.how === 'none',
        finds: isOpen && value.how !== 'auto' && canBeFound(source, view, part), kind: ready ? kindOf(part, value) : null, color: isOpen ? work.tinting() : null, both: isOpen && view === 'front' && part !== 'hanging' && part !== 'mouth' ? mirror : null };
    });
  }
  // (The arrows move what floats then.)
  function paste() { work.paste(); parts.grid.focus(); }
  // The line over the grid: which view, and what the tool in the hand has to choose or to say.
  function options() {
    const { source } = now(), { view, tool, tip, about, aim, question, message } = work.state(), [w, tall] = work.size(), plain = (called, label, press, title) => button({ name: called, label, title, cls: 'ed-small', focus: `do:${called}`, press });
    const tabs = source.faces ? null : seg({ label: t('view'), focus: 'view', value: view, options: ['front', 'side'].map(one => [one, t(one)]), onPick: work.look });
    const asks = question?.about === 'edge', across = question?.edge === 'left' || question?.edge === 'right';
    const editable = work.canEdit(), suggested = editable && !work.drawn();
    const hint = suggested && h('div', { class: 'ed-suggestion' }, h('p', { class: 'ed-hint' }, t('sideSuggestion')),
      button({ label: t('sideStartEmpty'), text: t('sideStartEmpty'), cls: 'btn', focus: 'do:side-empty', press: () => { work.side('drawn', true); parts.grid.focus(); } }));
    let more;
    if (asks) more = [h('p', { class: 'ed-words', role: 'status' }, [question.lost && t(across ? 'columnsGo' : 'rowsGo', { n: question.lost }), question.cut && t(`cuts.${question.cut}`)].filter(Boolean).join(' ')), h('button', { type: 'button', class: 'btn', 'data-focus': 'answer:yes', onclick: work.yes }, t('cut')), h('button', { type: 'button', class: 'btn', 'data-focus': 'answer:no', onclick: work.no }, t('keep'))];
    else if (message?.at === 'top' || message?.at === 'marks') more = [h('p', { class: 'ed-words', role: 'status' }, t(message.key, message.vars))];
    else if (!editable) more = [h('p', { class: `ed-hint${message?.at === 'locked' ? ' ed-look' : ''}` }, t('sideEmpty'))];
    else if (aim) more = [h('p', { class: 'ed-hint' }, t(aim === 'eye' ? 'how.eye' : `how.${about}`))];
    else if (tool === 'size') more = [h('span', { class: 'ed-label' }, t('moveAll')), h('div', { class: 'ed-arrows' }, [['left', 'goLeft', [-1, 0]], ['up', 'goUp', [0, -1]], ['down', 'goDown', [0, 1]], ['right', 'goRight', [1, 0]]].map(([called, text, by]) => plain(called, t(text), () => work.shift(by))))];
    else if (tool === 'select') more = work.selected() ? h('div', { class: 'ed-chosen' }, [plain('across', t('flipAcross'), () => work.flip('across')), plain('over', t('flipOver'), () => work.flip('down')), plain('copy', t('copy'), () => work.copy(), t('copyHow')), plain('cut', t('cutOut'), () => work.copy(true)), work.canPaste() && plain('paste', t('paste'), paste), plain('trash', t('empty'), work.empty)])
      : [h('p', { class: 'ed-hint' }, t('selectHow')), work.canPaste() && plain('paste', t('paste'), paste)];
    else more = screen.choices();
    parts.top.classList.toggle('ed-asks', asks);
    parts.top.classList.toggle('ed-suggest', suggested);
    const on = el.getRootNode().activeElement, answered = parts.top.contains(on) && on.dataset.focus?.startsWith('answer:') && !question;
    redraw(parts.top, tabs, hint, more, h('span', { class: 'ed-grow' }),
      editable ? button({ label: t('sizeTitle', { w, h: tall }), title: t('size'), text: t('sizeOf', { w, h: tall }), cls: 'ed-count', focus: 'size', on: tool === 'size', press: () => work.tool(tool === 'size' ? 'pencil' : 'size') }) : null);
    if (answered) parts.grid.focus();                          // (the button is gone, and what it was about is on the grid)
  }
  // ---------- keys ----------
  // The innermost thing first.
  function escape() {
    if (start) return start.back();
    const { question, message, about, aim, mark, tab, moment } = work.state();
    if (question || (message && !aim)) work.no(); else if (aim) work.aim(aim); else if (mark) work.hold(null); else if (about) work.known(about); else if (work.selected()) work.unselect(); else if (tab === 'moves' && moment) work.moment(moment); else return false;
    return true;
  }
  function keys(e, key, command) {
    if (start) return !command && !e.altKey && key.length === 1 && key !== ' ';   // (there is no tool to take while something is asked)
    // Copying, in the editor's own clipboard. (Without anything to copy or to paste the keys are the browser's.)
    if (command && !e.altKey && !e.shiftKey && (key === 'v' ? work.canPaste() : ['c', 'x'].includes(key) && work.selected())) { if (!e.repeat) { if (key === 'v') paste(); else work.copy(key === 'x'); } return true; }
    if (command || e.altKey || e.repeat || !['Delete', 'Backspace'].includes(e.key)) return false;
    if (work.state().mark) work.away(); else if (work.selected()) work.empty(); else return false;
    return true;
  }

  screen.showBar();
  if (source) begin(begins ? withNames(source) : source, begun.name, { enablePointer }); else ask();
  return {
    now() { if (visits.isOpen()) return visits.now(); work?.settle(); const { source: kept, name: called } = now(); return { source: kept, name: called }; },
    loss: visits.loss, using: () => (visits.isOpen() ? visits : screen).using(), kept: value => (visits.isOpen() ? visits : screen).kept(value),
    focus() { if (visits.isOpen()) visits.focus(); else if (start) start.focus(); else screen.focus(); },
    back: oneBack,
    destroy() { visits.destroy(); screen.destroy(); gone = true; carrying?.destroy(); parts?.animations.destroy(); start?.destroy(); },
  };
}
