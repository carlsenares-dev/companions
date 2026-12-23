// The editor in which somebody makes a companion: a grid with its tools and colors, and beside it the companion
// already moving. It stands in an element or a ShadowRoot, is made once and keeps itself up to date.
//
//   const editor = createEditor(root, { source, name, check, onChange, onDone, onBack, tr, nonce })
//   editor.now()                    { source, name }, with everything that is on the grid (source null: nothing begun yet)
//   editor.using()                  the "Use it" that is under way, from the press on: a promise that is over with it, or null
//   editor.kept(value)              what a later try of the host came to, for the newest step: as onChange's promise gives it
//   editor.focus()                  the keyboard's focus to the grid, or to the first question
//   editor.destroy()                closes it for good. What was open is kept and told once more; after that nothing is
//                                   told any more, also when it's called while onChange or onDone is being told something
//
// source: a drawing to go on with (maker/source.js); without one it first asks what it will be.
// check(design): the check the preview and "Use it" go through (maker/stage-check.js).
// onChange(source, name): after every step. A promise it gives says when the draft is kept ("Draft kept"). With false it
//     isn't, with null there is nothing to say, and when it fails it isn't either, with the error's words. Without a
//     promise nothing is said.
// onDone({ design, source, name }): "Use it", with the drawing and the name as they were when it was pressed, and a design
//     that was made from just that and passed the check. Until the promise it gives is over the button can't be pressed
//     again; coloring goes on meanwhile.
// onBack(): the way out. The draft is the host's.
//
// The screen is screen.js, the same for every editor. Here is what a drawing of one's own has besides: the first question, what the
// grid shows of it with its marks, a selection and the size, the line over the grid, and what is known of its eyes, arms, legs ...
// work.js has the drawing and every action. now() and destroy() end what is open like any action does, and keep it.
import { seg } from '../../ui/dom.js';
import { cleanName } from '../../engine/made-file.js';
import { build } from '../plans/free.js';
import { partIn, viewOf } from '../source.js';
import { button, colorName, h, redraw, textsWith } from './kit.js';
import { canBeFound, kindOf } from './marks.js';
import { createPanel } from './panel.js';
import { createScreen } from './screen.js';
import { createSizing } from './sizing.js';
import { createStart } from './start.js';
import { colorAt, colorsIn } from './tools.js';
import { known, noteAt, problem } from './words.js';
import { createWork } from './work.js';

const TOOLS = { pencil: 'B', eraser: 'E', fill: 'G', picker: 'I', select: 'S', size: null };

export function createEditor(root, { source = null, name = '', check, others = () => [], clipboard = { piece: null }, onChange = () => {}, onDone = () => {}, onBack = () => {}, tr, nonce } = {}) {
  const t = textsWith(tr);
  let work = null, parts = null, start = null;                 // work and parts: once there is a drawing
  let begun = { source: null, name: cleanName(name) }, asked = false;   // until then; whether it was asked what it will be
  const now = () => work?.now() ?? begun;
  const screen = createScreen(root, { t, nonce, check, others, onBack, tools: TOOLS,
    now, undo, can: () => ({ ...work?.can(), ...(work && isNew() && { undo: true }) }), typing(text) { if (work) work.typing(text); else begun = { ...begun, name: cleanName(text) }; },
    onStep: about => onChange(about.source, about.name), onUse: (design, { source, name }) => onDone({ design, source, name }),
    design: about => resultOf(about).design, reason, knows: about => isEmpty(about) || results.has(about), show,
    draw, line: options, beside: words, describe, locked: () => (work.drawn() ? null : t('sideLocked')), hat: on => work.hat(on),
    grid: { arrow: (way, e) => work.nudge(way, e.shiftKey), confirm: square => work.confirm(square), cursor: square => work.reach(square), tap: (square, last) => work.tap(square, last), hold: id => work.hold(id), away: id => work.away(id) },
    escape, keys }), { element: el, body } = screen;

  // The first question. While nothing has been done with what was chosen there, Undo leads back to it (undone steps would
  // be lost with that, so not as long as there is one to do again).
  function ask(kind) { start = createStart(body, { t, kind, onStart(chosen) { start.destroy(); start = null; asked = true; begin(chosen); } }); }
  // (Not while "Use it" is under way: what is used stays there until that is over.)
  const isNew = () => { const { undo: some, redo } = work.can(); return asked && !screen.using() && !some && !redo; };
  function undo() {
    if (isNew()) work.end();                                   // (a name that is being typed is a step)
    if (!isNew()) { work.undo(); return; }
    const { source: { kind }, name: called } = now();
    screen.stop();
    work = parts = said = line = null; covered = true;
    begun = { source: null, name: called };
    ask(kind); start.focus(); screen.showBar();
  }

  function begin(first) {
    work = createWork({ source: first, name: begun.name }, { kept: screen.tell, changed: screen.changed, release: screen.release, clipboard });
    parts = screen.begin(work);
    Object.assign(parts, { panel: createPanel(parts.beside, { t, on: work }), sizing: createSizing(parts.grid.over, { t, on: work }) });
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
    const plays = work.plays();
    if (design && about === plays?.about && plays !== played) { played = plays; parts.preview.play(plays.key, about); }
  }
  // One sentence, where it belongs. Something wrong comes first.
  let said = null, line = null, blinked = null, played = null; // a text's key; what the line was drawn for; the step it blinked for; the move it was asked for last
  // As long as nothing is known of its eyes there is one thing to do about it. (Or they can't shut: then that is said.)
  const eyesOf = about => viewOf(about.source, 'front').eyes, unseen = about => eyesOf(about).how === 'auto' && !eyesOf(about).boxes.length;
  function words() {
    const about = now();
    if (isEmpty(about)) said = null; else if (screen.shown() === about) said = screen.fault() === about ? 'fault' : covered ? null : problem(resultOf(about)) ?? (unseen(about) ? 'cantBlink' : resultOf(about).notes.includes('eyes-open') ? 'note.eyes-open' : null);
    // (Buttons only while it's the front that is colored: that is where its eyes are.)
    const { view, aim } = work.state(), next = `${said} ${view} ${aim}`;
    if (next !== line) {
      const does = (name, text, press, on) => button({ label: text, text, focus: `blink:${name}`, on, press });
      parts.preview.say(said && t(said), said === 'cantBlink' && view === 'front' && h('span', { class: 'ed-does' }, does('click', t('clickEyes'), () => work.aim('eye', 'eyes'), aim === 'eye'), does('none', t('noEyes'), () => work.none('eyes'))));
      line = next;
    }
    panel(); parts.preview.kind(now().source.kind);
  }
  function reason(about) { if (isEmpty(about)) return t('no.none'); const why = problem(resultOf(about)); return why && t(why); }

  // ---------- what is on the screen ----------
  // What the grid shows: a view, or the side that's made from the front, which nobody can color.
  function draw() {
    const { source, colors, art, held, ready } = work.picture(), { view, tool, tip, color, mirror, about, aim, mark, question } = work.state(), open = !!work.drawn(), [w, tall] = work.size();
    const paints = open && !aim && ['pencil', 'eraser', 'fill'].includes(tool);
    parts.grid.show({ key: view, art: art ?? work.madeSide(source)?.art ?? source.front.art.map(row => '.'.repeat(row.length)), colors, fixed: false, tools: open, ready, label: t('grid', { w, h: tall }) });
    if (held) parts.grid.hold(held.squares, held.color);
    el.classList.toggle('ed-made', !open);
    parts.grid.pen({ color: tool === 'eraser' || !paints ? null : color, tip: aim || tool === 'size' || tool === 'select' ? 0 : ['pencil', 'eraser'].includes(tool) ? tip : 1, mirror: (paints || (about !== 'mouth' && (aim === 'frame' || (open && about)))) && mirror });
    parts.grid.tapping(aim === 'eye');
    parts.grid.outline(question?.about === 'eye' ? question.boxes.map(box => ({ box, name: 'eyes' })) : []);
    const all = work.marks(), boxes = all.filter(one => one.how !== 'turn' && one.how !== 'head'), n = boxes.length, nth = one => (boxes.includes(one) ? boxes.indexOf(one) : one.i);
    parts.grid.marks(all.map(one => ({ ...one, label: t(`mark.${one.how === 'turn' ? 'turn' : one.part}`, { i: nth(one) + 1, n }), name: nth(one) || one.how === 'turn' ? null : t(`row.${one.part}`), away: t(one.how === 'turn' || one.how === 'head' ? 'putBack' : 'takeAway'),
      grabs: !aim || one.id === mark || one.how === 'turn' || one.how === 'head' })), mark);   // (while new ones are shown, a press begins one)
    parts.grid.select(work.selected());
    parts.sizing.show(tool === 'size' && open, question?.about === 'edge' ? question : null, [w, tall]);
  }
  function describe(square) {
    const { view } = work.state(), { source } = now();
    return t('at', { c: square[0] + 1, r: square[1] + 1, color: colorName(t, colorAt(source, view, square) ?? (view === 'side' ? source.colors[work.madeSide()?.art[square[1]]?.[square[0]]] : null)) });
  }
  function panel() {
    const { view, question } = work.state();
    parts.panel.show({ source: now().source, view, rows: rows(), hidden: !!work.open('color'), asks: question?.about === 'side' });
  }
  // What is known of its eyes, mouth, arms, legs and what dangles, once there is something to know it of.
  function rows() {
    const about = now(), { source } = about, { view, about: open, aim, mirror } = work.state(), drawn = viewOf(source, view);
    if (!drawn || isEmpty(about)) return [];
    const result = newestOf.get(source);                       // (while it's being built nothing is said about it yet)
    return ['eyes', 'mouth', 'arms', 'legs', 'hanging'].filter(part => part !== 'legs' && part !== 'hanging' || source.kind === { legs: 'legs', hanging: 'floats' }[part]).map(part => {
      const value = partIn(drawn, part), ready = value.how === 'added' && part !== 'hanging', isOpen = open === part;
      return { part, has: known(source, view, part), note: result ? noteAt(result, source, view, part) : null, open: isOpen, aim: isOpen ? aim : null, none: value.how === 'none',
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
    let more;
    if (asks) more = [h('p', { class: 'ed-words', role: 'status' }, [question.lost && t(across ? 'columnsGo' : 'rowsGo', { n: question.lost }), question.cut && t(`cuts.${question.cut}`)].filter(Boolean).join(' ')), h('button', { type: 'button', class: 'btn primary', 'data-focus': 'answer:yes', onclick: work.yes }, t('cut')), h('button', { type: 'button', class: 'btn', 'data-focus': 'answer:no', onclick: work.no }, t('keep'))];
    else if (question?.about === 'eye') more = [h('p', { class: 'ed-words', role: 'status' }, t(question.boxes.length > 1 ? 'areEyes' : 'isEye')), h('button', { type: 'button', class: 'btn primary', 'data-focus': 'answer:yes', onclick: work.yes }, t('yes')), h('button', { type: 'button', class: 'btn', 'data-focus': 'answer:no', onclick: work.no }, t('no'))];
    else if (message?.at === 'top' || message?.at === 'marks') more = [h('p', { class: 'ed-words', role: 'status' }, t(message.key, message.vars))];
    else if (!work.drawn()) more = [h('p', { class: `ed-hint${message?.at === 'locked' ? ' ed-look' : ''}` }, t(work.madeSide() ? 'sideLocked' : 'sideEmpty'))];
    else if (aim) more = [h('p', { class: 'ed-hint' }, t(aim === 'eye' ? 'how.eye' : `how.${about}`))];
    else if (tool === 'size') more = [h('span', { class: 'ed-label' }, t('moveAll')), h('div', { class: 'ed-arrows' }, [['left', 'goLeft', [-1, 0]], ['up', 'goUp', [0, -1]], ['down', 'goDown', [0, 1]], ['right', 'goRight', [1, 0]]].map(([called, text, by]) => plain(called, t(text), () => work.shift(by))))];
    else if (tool === 'select') more = work.selected() ? h('div', { class: 'ed-chosen' }, [plain('across', t('flipAcross'), () => work.flip('across')), plain('over', t('flipOver'), () => work.flip('down')), plain('copy', t('copy'), () => work.copy(), t('copyHow')), plain('cut', t('cutOut'), () => work.copy(true)), work.canPaste() && plain('paste', t('paste'), paste), plain('trash', t('empty'), work.empty)])
      : [h('p', { class: 'ed-hint' }, t('selectHow')), work.canPaste() && plain('paste', t('paste'), paste)];
    else more = screen.choices();
    parts.top.classList.toggle('ed-asks', asks || question?.about === 'eye');
    const on = el.getRootNode().activeElement, answered = parts.top.contains(on) && on.dataset.focus?.startsWith('answer:') && !question;
    redraw(parts.top, tabs, more, h('span', { class: 'ed-grow' }),
      work.drawn() ? button({ label: t('sizeTitle', { w, h: tall }), title: t('size'), text: t('sizeOf', { w, h: tall }), cls: 'ed-count', focus: 'size', on: tool === 'size', press: () => work.tool(tool === 'size' ? 'pencil' : 'size') }) : null);
    if (answered) parts.grid.focus();                          // (the button is gone, and what it was about is on the grid)
  }
  // ---------- keys ----------
  // The innermost thing first.
  function escape() {
    const { question, message, about, aim, mark } = work.state();
    if (question || (message && !aim)) work.no(); else if (aim) work.aim(aim); else if (mark) work.hold(null); else if (about) work.known(about); else if (work.selected()) work.unselect(); else return false;
    return true;
  }
  function keys(e, key, command) {
    // Copying, in the editor's own clipboard. (Without anything to copy or to paste the keys are the browser's.)
    if (command && !e.altKey && !e.shiftKey && (key === 'v' ? work.canPaste() : ['c', 'x'].includes(key) && work.selected())) { if (!e.repeat) { if (key === 'v') paste(); else work.copy(key === 'x'); } return true; }
    if (command || e.altKey || e.repeat || !['Delete', 'Backspace'].includes(e.key)) return false;
    if (work.state().mark) work.away(); else if (work.selected()) work.empty(); else return false;
    return true;
  }

  screen.showBar();
  if (source) begin(source); else ask();
  return {
    now() { work?.settle(); const { source: kept, name: called } = now(); return { source: kept, name: called }; },
    using: screen.using, kept: screen.kept,
    focus() { if (start) start.focus(); else screen.focus(); },
    destroy() { screen.destroy(); start?.destroy(); },
  };
}
