// The editor in which somebody makes a companion: a grid with its tools and colors, and beside it the companion
// already moving. It stands in an element or a ShadowRoot, is made once and keeps itself up to date.
//
//   const editor = createEditor(root, { source, name, check, onChange, onDone, onBack, tr, nonce })
//   editor.now()                    { source, name }, with everything that is on the grid (source null: nothing begun yet)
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
// Everything goes one way: work.js has the drawing, what is open right now and every action; it says that something is
// different, and then all of the screen is brought up to date (refresh) and the drawing is built and shown after the
// next frame (plan), so no stroke waits for it. now() and destroy() end what is open like any action does, and keep it.
import { applyTheme } from '../../ui/theme.js';
import { css as MENU_CSS } from '../../ui/css.js';
import { addStyles } from '../../ui/styles.js';
import { seg } from '../../ui/dom.js';
import { cleanName } from '../../engine/made-file.js';
import { build } from '../plans/free.js';
import { viewOf } from '../source.js';
import { createAnimations } from './animations.js';
import { createGrid } from './canvas.js';
import { openChooser } from './chooser.js';
import { button, colorName, h, icon, redraw, textsWith } from './kit.js';
import { canBeFound, kindOf } from './marks.js';
import { momentsOf } from './moves.js';
import { createPalette } from './palette.js';
import { createPanel } from './panel.js';
import { createPreview } from './preview.js';
import { createSizing } from './sizing.js';
import { createStart } from './start.js';
import { EDITOR_CSS } from './styles.js';
import { createTabs } from './tabs.js';
import { colorAt, colorsIn, TIPS } from './tools.js';
import { known, noteAt, problem } from './words.js';
import { createWork } from './work.js';

const TOOLS = { pencil: 'B', eraser: 'E', fill: 'G', picker: 'I', select: 'S', size: null }, MIRROR = 'M';
const HINTS = { fill: 'fillHow', picker: 'pickHow', select: 'selectHow' };
const NAME = 24, SLOW = 1500;                                  // letters of a name; ms until it says that it's still keeping (a host may wait for a pause before it does)

export function createEditor(root, { source = null, name = '', check, onChange = () => {}, onDone = () => {}, onBack = () => {}, tr, nonce } = {}) {
  const t = textsWith(tr), host = root.nodeType === 1 ? root : root.host, inMenu = !!host?.closest?.('.companion-settings') && root.nodeType === 1;
  // On its own it brings what it has in common with the menu: its styles, and its colors unless they are there already.
  const el = h('div', { class: 'companion-editor', tabindex: '-1' }), outer = inMenu ? el : h('div', { class: 'companion-settings' }, el);
  if (!host?.closest?.('.companions-theme')) applyTheme(outer, { theme: 'system', colors: 'blue', density: 'comfortable' });
  root.append(outer);
  const unstyle = [inMenu ? null : addStyles(root, MENU_CSS, { nonce }), addStyles(root, EDITOR_CSS, { nonce })];
  const bar = h('header', { class: 'ed-bar' }), body = h('div', { class: 'ed-body' });
  el.append(bar, body);

  let work = null, parts = null, start = null, gone = false;   // work and parts: once there is a drawing
  let begun = { source: null, name: cleanName(name) }, asked = false;   // until then; whether it was asked what it will be
  const now = () => work?.now() ?? begun;

  // The first question. While nothing has been done with what was chosen there, Undo leads back to it (undone steps would
  // be lost with that, so not as long as there is one to do again).
  function ask(kind) { start = createStart(body, { t, kind, onStart(chosen) { start.destroy(); start = null; asked = true; begin(chosen); } }); }
  // (Not while "Use it" is under way: what is used stays there until that is over.)
  const isNew = () => { const { undo: some, redo } = work.can(); return asked && !using && !some && !redo; };
  function undo() {
    if (isNew()) work.end();                                   // (a name that is being typed is a step)
    if (!isNew()) { work.undo(); return; }
    const { source: { kind }, name: called } = now();
    cancelAnimationFrame(frame); clearTimeout(timer);
    parts.grid.destroy(); parts.preview.destroy(); parts.animations.destroy();
    el.classList.remove('ed-animated');
    work = parts = shown = fault = said = line = built = null; frame = timer = 0; covered = true;
    begun = { source: null, name: called };
    body.replaceChildren();
    ask(kind); start.focus(); barAll();
  }

  function begin(first) {
    const rail = h('div', { class: 'ed-rail', role: 'toolbar', 'aria-label': t('tools'), 'aria-orientation': 'vertical' }), top = h('div', { class: 'ed-top' }), middle = h('div', { class: 'ed-grid' });
    const colors = h('div', { class: 'ed-palette' }), beside = h('div', { class: 'ed-beside' }), space = h('main', { class: 'ed-work' }, top, middle, colors);
    body.replaceChildren(rail, space, beside);
    work = createWork({ source: first, name: begun.name }, { kept: tellHost, changed, release: () => parts?.grid.release(), built: resultOf });
    const goOn = more => { if (more) parts.grid.hold(more.squares, more.color); };
    const grid = createGrid(middle, { describe, on: {
      down(place, grip) { el.classList.add('ed-drawing'); parts.animations.wait(true); goOn(work.down(place, grip)); }, move: places => goOn(work.move(places)), up: work.up, cancel: work.takeBack, leave: work.leave,
      free() { el.classList.remove('ed-drawing'); parts.animations.wait(false); plan(); },
      pick: work.pick, press: work.press, settle: work.end, arrow: (way, e) => work.nudge(way, e.shiftKey), confirm: work.confirm, cursor: work.reach, locked: work.locked,
      tap: work.tap, hold: work.hold, away: work.away } });
    const preview = createPreview(beside, { t, check, dark: getComputedStyle(el).colorScheme.includes('dark'), on: { fault: about => { fault = about; words(); }, hat: work.hat } });
    const tabs = createTabs(beside, { t, on: work.tab });
    parts = { rail, top, grid, preview, beside, tabs,
      palette: createPalette(colors, { t, on: { choose: work.choose, open: work.chooser, add: () => work.chooser(work.colors().chosen, true) } }),
      panel: createPanel(tabs.places.body, { t, on: work }), animations: createAnimations(tabs.places.moves, { t, on: { moment: work.moment, animate: work.animate, needs } }), sizing: createSizing(grid.over, { t, on: work }) };
    changed();
    grid.focus();
  }

  // ---------- what the host is told ----------
  let answered = null, slow = 0, state = null, spoken = null;  // the newest answer of the host, and what the bar says: { word, title }
  function tellHost(about) {
    clearTimeout(slow);
    let answer;
    try { answer = onChange(about.source, about.name); } catch (error) { answer = Promise.reject(error); }
    if (gone) return;
    answered = answer;
    says(null);                                                // (what was said was about the step before)
    if (typeof answer?.then !== 'function') return;
    const newest = does => value => { if (gone || answered !== answer) return; clearTimeout(slow); does(value); };
    slow = setTimeout(() => says({ word: 'keeping' }), SLOW);
    answer.then(newest(hears), newest(error => says({ word: 'notKept', title: String(error?.message ?? error) })));
  }
  const hears = value => says(value === null ? null : { word: value === false ? 'notKept' : 'kept' });
  function says(next) {
    state = next;
    redraw(status, state && [state.word === 'kept' && icon('check'), h('span', { class: 'ed-state-words', title: state.title }, t(state.word), state.title ? `: ${state.title}` : '')]);
    status.classList.toggle('ed-bad', state?.word === 'notKept');
    // (A screen reader hears it only when it's something else than the last time, not after every stroke.)
    if (!state || (state.word === spoken && !state.title)) return;
    spoken = state.word;
    voice.textContent = status.textContent;
  }

  // ---------- building and showing it ----------
  const results = new WeakMap(), newestOf = new WeakMap();     // { source, name } -> what the build step made of it; a source -> the same, whatever its name was
  const resultOf = about => { if (!results.has(about)) { results.set(about, build(about.source, { name: about.name })); newestOf.set(about.source, results.get(about)); } return results.get(about); };
  const isEmpty = about => !colorsIn(about.source).length;
  let frame = 0, timer = 0, shown = null, fault = null, covered = true;
  // The one place that says there may be something new to build and show. That is after the next frame, and never while a
  // pointer is held on the grid: when it's free again, whatever came of it, this is asked once more. What was shown or is
  // still being checked is an earlier drawing from this moment on, and not only once the newest is built.
  const newest = () => work.trial() ?? now();
  function plan() {
    if (gone) return;
    if (newest() !== shown) { shown = null; parts.preview.wait(); }
    if (frame || timer) return;
    frame = requestAnimationFrame(() => {
      frame = 0;
      timer = setTimeout(() => { timer = 0; if (!gone && !parts.grid.busy()) buildNow(); });
    });
  }
  function buildNow() {
    const about = newest();
    if (about === shown) { plays(about); return; }
    shown = about;
    const { design } = resultOf(about);
    if (isEmpty(about)) covered = parts.preview.empty(t('begin'));
    else if (design) covered = parts.preview.show(design, about);
    else covered = parts.preview.hold(t(problem(resultOf(about))));   // (until there has been one that moves, what is missing stands in its place)
    if (design && about === work.eyed() && about !== blinked) { blinked = about; parts.preview.blink(about); }
    plays(about);
    words();
  }
  // What somebody picked plays once, as soon as what was made of this is there. When it doesn't, the line under it says
  // why, until something else is done. The pick stays.
  let played = null, unplayed = null;                          // the last one that was asked for; { plays, why } of one that didn't play
  const WHY = { room: 'noRoom', nothing: 'notNow', partner: 'notNow', unknown: 'notNow' };
  async function plays(about) {
    const next = work.plays();
    if (!next || next === played || next.about !== about) return;
    played = next; unplayed = null;
    const { reason } = await parts.preview.play(next.key, about);
    if (gone || !work || next !== work.plays() || !WHY[reason]) return;
    unplayed = { plays: next, why: WHY[reason] };
    words();
  }
  // One sentence, where it belongs. Something wrong comes first.
  let said = null, line = null, blinked = null;                // a text's key; what the line was drawn for; the step it blinked for
  // As long as nothing is known of its eyes there is one thing to do about it. (Or they can't shut: then that is said.)
  const eyesOf = about => viewOf(about.source, 'front').eyes, unseen = about => eyesOf(about).how === 'auto' && !eyesOf(about).boxes.length;
  function words() {
    const about = now();
    if (isEmpty(about)) said = null; else if (shown === about) said = fault === about ? 'fault' : covered ? null : problem(resultOf(about)) ?? (unplayed && unplayed.plays === work.plays() && unplayed.plays.about === about ? unplayed.why : null) ?? (unseen(about) ? 'cantBlink' : resultOf(about).notes.includes('eyes-open') ? 'note.eyes-open' : null);
    // (Buttons only while it's the front that is colored: that is where its eyes are.)
    const { view, aim } = work.state(), next = `${said} ${view} ${aim}`;
    if (next !== line) {
      const does = (name, text, press, on) => button({ label: text, text, focus: `blink:${name}`, on, press });
      parts.preview.say(said && t(said), said === 'cantBlink' && view === 'front' && h('span', { class: 'ed-does' }, does('click', t('clickEyes'), () => work.aim('eye', 'eyes'), aim === 'eye'), does('none', t('noEyes'), () => work.none('eyes'))));
      line = next;
    }
    panel(); useState();
  }
  const reason = () => { const about = now(); if (isEmpty(about)) return t('no.none'); if (fault === about) return t('fault'); const why = problem(resultOf(about)); return why && t(why); };
  // Hands over what was on the screen when it was pressed, once the check has let it through. What is changed meanwhile
  // is a step like any other.
  let using = false;
  const checked = async design => { try { return await check(design); } catch (error) { return { error }; } };
  async function use() {
    if (using) return;
    work.end();
    if (gone || reason()) return;
    const about = now();
    using = true; barAll();
    try {
      const { design, error } = await checked(resultOf(about).design);
      if (gone) return;
      if (design) await onDone({ design, source: about.source, name: about.name });
      else { console.error(error); fault = about; }
    } finally { using = false; if (!gone) { barAll(); words(); } }
  }

  // ---------- what is on the screen ----------
  function changed(what) {
    if (gone || !parts) return;
    if (what !== 'picture') plan();
    drawing();
    if (what === 'picture') return;
    palette();
    if (what === 'color') return;
    barAll(); rail(); options(); chooser(); words(); parts.preview.kind(now().source.kind);
  }
  // What the grid shows: a view, or the side that's made from the front, which nobody can color.
  function drawing() {
    const { source, art, held, ready } = work.picture(), { view, tool, tip, color, mirror, about, aim, mark, question } = work.state(), open = !!work.drawn(), [w, tall] = work.size();
    const paints = open && !aim && ['pencil', 'eraser', 'fill'].includes(tool);
    parts.grid.show({ key: view, art: art ?? work.madeSide(source)?.art ?? source.front.art.map(row => '.'.repeat(row.length)), colors: source.colors, fixed: false, tools: open, ready, label: t('grid', { w, h: tall }) });
    if (held) parts.grid.hold(held.squares, held.color);
    el.classList.toggle('ed-made', !open);
    parts.grid.pen({ color: tool === 'eraser' || !paints ? null : color, tip: aim || tool === 'size' || tool === 'select' ? 0 : ['pencil', 'eraser'].includes(tool) ? tip : 1, mirror: (paints || aim === 'frame' || (open && about)) && mirror });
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
  function palette() {
    parts.palette.show({ ...work.colors(), open: !!work.open('color') });
    const { message } = work.state();
    parts.palette.say(message?.at === 'colors' ? t(message.key) : null);
  }
  // The card beside the grid, with the tab that is open. The color chooser has its place while a color is open.
  function panel() {
    const { view, question, tab } = work.state(), hidden = !!work.open('color');
    parts.tabs.show(tab, hidden);
    el.classList.toggle('ed-animated', tab === 'moves');
    parts.panel.show({ source: now().source, view, rows: rows(), asks: question?.about === 'side' });
    animations(tab === 'moves' && !hidden);
  }
  // Its animations. What it does now is read from what the build step made: until that is there, the rows stay as they were.
  let built = null;                                            // { rows, design } of the newest one that has been built
  function animations(open) {
    const about = now(), result = results.get(about), { moment, message } = work.state();
    if (open && (result || !built)) built = { rows: momentsOf(about.source, result?.design ?? null), design: isEmpty(about) ? null : result?.design ?? null };
    parts.animations.show({ rows: open ? built.rows : null, open: moment, message, design: built?.design ?? null });
  }
  // To where somebody adds the arms or legs a move needs.
  function needs(part) {
    work.needs(part);
    const head = parts.tabs.places.body.querySelector(`[data-focus="known:${part}"]`);
    head?.focus(); head?.scrollIntoView({ block: 'nearest' });
  }
  // What is known of its eyes, arms, legs and what dangles, once there is something to know it of.
  function rows() {
    const about = now(), { source } = about, { view, about: open, aim, mirror } = work.state(), drawn = viewOf(source, view);
    if (!drawn || isEmpty(about)) return [];
    const result = newestOf.get(source);                       // (while it's being built nothing is said about it yet)
    return ['eyes', 'arms', 'legs', 'hanging'].filter(part => part !== 'legs' && part !== 'hanging' || source.kind === { legs: 'legs', hanging: 'floats' }[part]).map(part => {
      const value = drawn[part], ready = value.how === 'added' && part !== 'hanging', isOpen = open === part;
      return { part, has: known(source, view, part), note: result ? noteAt(result, source, view, part) : null, open: isOpen, aim: isOpen ? aim : null, none: value.how === 'none',
        finds: isOpen && value.how !== 'auto' && canBeFound(source, view, part), kind: ready ? kindOf(part, value) : null, color: isOpen ? work.tinting() : null, both: isOpen && view === 'front' && part !== 'hanging' ? mirror : null };
    });
  }
  const letterTip = (text, key) => (key ? `${text} (${key})` : text);
  function rail() {
    const { tool, mirror, aim } = work.state(), closed = !work.drawn(), why = closed ? t('sideLocked') : null;
    const one = (called, key, on, press) => button({ name: called, label: t(called), title: letterTip(t(called), key), cls: 'ed-tool', focus: `tool:${called}`, on: on && !closed, why, press });
    redraw(parts.rail, Object.entries(TOOLS).map(([called, key]) => one(called, key, tool === called && !aim, () => work.tool(called))),
      h('span', { class: 'ed-line', 'aria-hidden': 'true' }), one('mirror', MIRROR, mirror, work.mirror));
  }
  // The line over the grid: which view, and what the tool in the hand has to choose or to say.
  function options() {
    const { source } = now(), { view, tool, tip, about, aim, question, message } = work.state(), [w, tall] = work.size(), plain = (called, label, press) => button({ name: called, label, cls: 'ed-small', focus: `do:${called}`, press });
    const tabs = source.faces ? null : seg({ label: t('view'), focus: 'view', value: view, options: ['front', 'side'].map(one => [one, t(one)]), onPick: work.look });
    const asks = question?.about === 'edge', across = question?.edge === 'left' || question?.edge === 'right';
    let more;
    if (asks) more = [h('p', { class: 'ed-words', role: 'status' }, [question.lost && t(across ? 'columnsGo' : 'rowsGo', { n: question.lost }), question.cut && t(`cuts.${question.cut}`)].filter(Boolean).join(' ')), h('button', { type: 'button', class: 'btn primary', 'data-focus': 'answer:yes', onclick: work.yes }, t('cut')), h('button', { type: 'button', class: 'btn', 'data-focus': 'answer:no', onclick: work.no }, t('keep'))];
    else if (question?.about === 'eye') more = [h('p', { class: 'ed-words', role: 'status' }, t(question.boxes.length > 1 ? 'areEyes' : 'isEye')), h('button', { type: 'button', class: 'btn primary', 'data-focus': 'answer:yes', onclick: work.yes }, t('yes')), h('button', { type: 'button', class: 'btn', 'data-focus': 'answer:no', onclick: work.no }, t('no'))];
    else if (message?.at === 'top' || message?.at === 'marks') more = [h('p', { class: 'ed-words', role: 'status' }, t(message.key, message.vars))];
    else if (!work.drawn()) more = [h('p', { class: `ed-hint${message?.at === 'locked' ? ' ed-look' : ''}` }, t(work.madeSide() ? 'sideLocked' : 'sideEmpty'))];
    else if (aim) more = [h('p', { class: 'ed-hint' }, t(aim === 'eye' ? 'how.eye' : `how.${about}`))];
    else if (tool === 'pencil' || tool === 'eraser') more = [seg({ label: t('tip'), cls: 'ed-tips', focus: 'tip', value: tip, options: TIPS.map(n => [n, h('i', { class: `ed-tip t${n}`, role: 'img', 'aria-label': t('tipOf', { n }) }), t('tipOf', { n })]), onPick: work.tip })];
    else if (tool === 'size') more = [h('span', { class: 'ed-label' }, t('moveAll')), h('div', { class: 'ed-arrows' }, [['left', 'goLeft', [-1, 0]], ['up', 'goUp', [0, -1]], ['down', 'goDown', [0, 1]], ['right', 'goRight', [1, 0]]].map(([called, text, by]) => plain(called, t(text), () => work.shift(by))))];
    else if (tool === 'select' && work.selected()) more = [plain('across', t('flipAcross'), () => work.flip('across')), plain('over', t('flipOver'), () => work.flip('down')), plain('trash', t('empty'), work.empty)];
    else more = [h('p', { class: 'ed-hint' }, t(HINTS[tool]))];
    parts.top.classList.toggle('ed-asks', asks || question?.about === 'eye');
    const on = el.getRootNode().activeElement, answered = parts.top.contains(on) && on.dataset.focus?.startsWith('answer:') && !question;
    redraw(parts.top, tabs, more, h('span', { class: 'ed-grow' }),
      work.drawn() ? button({ label: t('sizeTitle', { w, h: tall }), title: t('size'), text: t('sizeOf', { w, h: tall }), cls: 'ed-count', focus: 'size', on: tool === 'size', press: () => work.tool(tool === 'size' ? 'pencil' : 'size') }) : null);
    if (answered) parts.grid.focus();                          // (the button is gone, and what it was about is on the grid)
  }
  // The chooser stands there for as long as a color is open.
  let box = null;                                              // { about: what is open, close }
  function chooser() {
    const open = work.open('color');
    if (box?.about === open) return;
    const had = box && parts.beside.contains(el.getRootNode().activeElement);
    box?.close();
    box = open && { about: open, close: openChooser(parts.beside, { t, title: t(open.of ? `tint.${open.of}` : open.letter ? 'changeColor' : 'newColor'), sub: open.letter ? t('changeHow') : null, color: open.was, last: work.colors().last.filter(one => open.two || one !== open.was),
      on: { input: work.mix, done: () => { work.end(); parts.grid.reveal(); }, cancel: () => { work.takeBack(); parts.grid.reveal(); } } }).close };
    if (had && !box) parts.grid.focus();
  }

  // ---------- the bar ----------
  // Its parts stay the same elements, because the name is a field somebody may be typing in.
  const typed = () => { if (work) work.typing(field.value); else begun = { ...begun, name: cleanName(field.value) }; };
  const named = () => { typed(); work?.end(); field.value = now().name; };
  const field = h('input', { type: 'text', class: 'name-field ed-name', 'aria-label': t('name'), placeholder: t('nameIt'), maxlength: String(2 * NAME), dir: 'auto', autocomplete: 'off', spellcheck: 'false', 'data-focus': 'name',
    oninput: typed, onblur: () => { if (!gone && (work?.open('name') || field.value !== now().name)) named(); }, onkeydown: e => { if (e.key === 'Enter' && !e.isComposing) { named(); parts?.grid.focus(); } } });
  const status = h('span', { class: 'ed-state' }), voice = h('span', { class: 'ed-said', role: 'status' }), undoing = h('span', { class: 'ed-undo' }), useIt = h('span', { class: 'ed-use' });
  bar.append(button({ name: 'back', label: t('back'), text: t('back'), cls: 'btn quiet ed-back', press: () => { work?.end(); if (!gone) onBack(); } }), field, undoing, h('span', { class: 'ed-grow' }), status, voice, useIt);
  function barAll() {
    if (!work?.open('name')) { const { name: called } = now(); if (field.value !== called) field.value = called; }
    const can = work?.can() ?? {};
    redraw(undoing, ['undo', 'redo'].map(which => { const one = button({ name: which, label: t(which), cls: 'ed-small', focus: which, press: () => (which === 'undo' ? undo() : work.redo()) }); one.disabled = !can[which] && !(which === 'undo' && work && isNew()); return one; }));
    useState();
  }
  // (Without building it here: what is being built will say so soon.)
  let lastReason = null;
  function useState() {
    const about = now();
    if (!work || isEmpty(about)) lastReason = t('no.none'); else if (results.has(about) || fault === about) lastReason = reason();
    const one = button({ label: t('use'), text: t('use'), cls: 'btn primary', focus: 'use', why: using ? t('keeping') : lastReason, press: () => { if (work) use(); } });
    if (using) one.setAttribute('aria-busy', 'true');
    redraw(useIt, one);
  }

  // ---------- a second finger ----------
  // While one finger is held a browser makes no click of what another one taps, so that is pressed here. (It goes by the
  // button's name: the button itself may have been drawn anew, because the finger ended a stroke.)
  const taps = new Map(), buttonAt = target => target?.closest?.('button[data-focus]');   // a finger -> the name of the button it's on
  el.addEventListener('pointerdown', e => {
    if (e.isPrimary) taps.clear(); else if (e.pointerType === 'touch') taps.set(e.pointerId, buttonAt(e.target)?.dataset.focus);
  }, true);
  el.addEventListener('pointercancel', e => taps.delete(e.pointerId));
  el.addEventListener('pointerup', e => {
    const name = taps.get(e.pointerId), button = name && buttonAt(el.getRootNode().elementFromPoint(e.clientX, e.clientY));
    taps.delete(e.pointerId);
    if (button && button.dataset.focus === name && el.contains(button)) button.click();
  });

  // ---------- keys ----------
  const isTyping = target => /^(INPUT|TEXTAREA|SELECT)$/.test(target.tagName) || target.isContentEditable;
  // The innermost thing first; when there is nothing it's for, it's the host's.
  function escape() {
    if (work.takeBack()) return true;
    const { question, message, about, aim, mark, tab, moment } = work.state();
    if (question || (message && !aim)) work.no(); else if (aim) work.aim(aim); else if (mark) work.hold(null); else if (about) work.known(about); else if (work.selected()) work.unselect(); else if (tab === 'moves' && moment) work.moment(moment); else return false;
    return true;
  }
  el.addEventListener('keydown', e => {
    if (!work || e.isComposing || e.defaultPrevented) return;
    const command = e.metaKey || e.ctrlKey, key = e.key.toLowerCase(), done = () => { e.preventDefault(); e.stopPropagation(); };
    if (e.key === 'Escape') { if (escape()) done(); return; }
    if (isTyping(e.target)) return;
    if (command && !e.altKey && (key === 'z' || (key === 'y' && !e.shiftKey))) { done(); if (key === 'y' || e.shiftKey) work.redo(); else undo(); return; }
    if (command || e.altKey || e.repeat) return;
    const tool = Object.keys(TOOLS).find(one => TOOLS[one]?.toLowerCase() === key);
    if ((e.key === 'Delete' || e.key === 'Backspace') && work.state().mark) work.away(); else if ((e.key === 'Delete' || e.key === 'Backspace') && work.selected()) work.empty(); else if (tool) work.tool(tool); else if (key === MIRROR.toLowerCase()) work.mirror(); else return;
    done();
  });
  const lost = () => work?.leave(), hidden = () => { if (document.hidden) lost(); };
  addEventListener('blur', lost);
  document.addEventListener('visibilitychange', hidden);

  barAll();
  if (source) begin(source); else ask();
  return {
    now() { work?.settle(); const { source: kept, name: called } = now(); return { source: kept, name: called }; },
    kept(value) { if (!gone) { clearTimeout(slow); hears(value); } },
    focus() { if (start) start.focus(); else parts.grid.focus(); },
    destroy() {
      if (gone) return;
      gone = true;                                             // (first: who is told of the last step may close it once more)
      work?.close();
      cancelAnimationFrame(frame); clearTimeout(timer); clearTimeout(slow);
      removeEventListener('blur', lost);
      document.removeEventListener('visibilitychange', hidden);
      start?.destroy();
      if (parts) { parts.grid.destroy(); parts.preview.destroy(); parts.animations.destroy(); }
      outer.remove();
      for (const off of unstyle) off?.();
    },
  };
}
