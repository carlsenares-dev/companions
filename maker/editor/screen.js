// The screen of an editor, whatever is colored in it: the bar (the name, Undo, Redo, what became of the last step, "Use it"),
// the tools, the grid, the colors with their chooser, the preview, and the keys. It stands in an element or a ShadowRoot, is
// made once and keeps itself up to date. What is colored, and what else there is to say and to choose, is the editor's (editor.js).
//
//   const screen = createScreen(root, { t, nonce, check, others, onBack, tools, ...what the editor says })
//   screen.begin(work)       the tools, the grid, the colors and the preview for that work. Gives { top, grid, under, preview, beside }, the
//                            places for what the editor has of its own (under: the grid and its colors, nothing as long as it's
//                            empty); then it calls changed() and focus(). The work has all that
//                            hand.js's work() gives with its `does`, and redo(), mirror(), trial() (what is seen while something is
//                            open, like now(), or null) and state(): that of the hand, `mirror`, and `aim` while a press is for
//                            something else than the tool
//   screen.stop()            without them again
//   screen.tell(about), screen.changed(what), screen.release()     what the work is to call: a step was kept, something else is to be
//                            shown (see hand.js), the grid's pointer is to be left alone
//   screen.choices()         what the line over the grid has for the pencil, the eraser, fill and the color picker; null for other tools
//   screen.showBar()         the bar alone, as long as there is no work
//   screen.shown(), screen.fault()      what the preview was given last, and what it couldn't show (see `about`), or null
//   screen.using(), screen.kept(value), screen.focus(), screen.destroy()      as in editor.js
//   screen.element, screen.body         the editor, and all of it under the bar
//
// nonce, check, others, onBack: as in editor.js (onBack null: there is no way back). t: textsWith in kit.js (an editor with other words for something gives them in
// there). tools: { name: its key, or null }, in their order.
// about: what is on the screen, { name, ... }, the same object for as long as nothing is different. The rest is the editor's.
//   now()                    what is on the screen now
//   typing(text)             somebody types a name       undo(), can()    Undo, and whether there is { undo, redo }
//   redo()                   where it isn't only the work's (may be left out)
//   isTyped()                whether something is typed in a field of its own that doesn't count yet: undo() and redo() take that back then, and
//                            do nothing else (may be left out)
//   onStep(about)            tells the host of a step, and gives its answer
//   design(about)            what is to be shown and used, null when there is none
//   reason(about)            why "Use it" can't be pressed, in words, or null. knows(about): whether that is known without working it out
//   onUse(design, about)     hands it over, once the check has let it through; "Use it" is under way until its promise is over
//   show(about)              gives it to the preview
//   draw(), line(), beside() bring the grid, the line over it and what stands beside it up to date
//   describe(square), grid   what canvas.js asks for, and what it tells of besides coloring: arrow, confirm, tap ...
//   locked()                 why nothing can be colored now, in words, or null
//   mirrors()                whether there are two halves to color at once here, or the switch for that isn't shown. (Missing: always)
//   wears                    the key of a skin of the design that it wears in the preview. (Missing: its own colors)
//   hat(on)                  the preview's hat was put on or taken off
//   holds(on)                a press on the grid begins, or no pointer is held there any more (may be left out)
//   escape()                 what Escape is for when nothing is open to be taken back: true when it did something
//   keys(e, key, command)    a key of its own: true when it was one
//   paints()                 what the row of colors shows otherwise than work.colors() says (may be left out)
//   last                     an element before "Use it" (may be left out)
//
// Everything goes one way: the work has what is colored, what is open right now and every action; it says that something is
// different, and then all of the screen is brought up to date (changed) and what there is now is shown after the next frame
// (plan), so no stroke waits for it.
import { LOOK_CSS, wear } from '../../ui/menu/css/look.js';
import { addStyles } from '../../ui/styles.js';
import { seg } from '../../ui/dom.js';
import { createGrid } from './canvas.js';
import { openChooser } from './chooser.js';
import { button, h, icon, redraw } from './kit.js';
import { createPalette } from './palette.js';
import { createPreview } from './preview.js';
import { EDITOR_CSS } from './styles.js';
import { TIPS } from './tools.js';

const MIRROR = 'M', HINTS = { fill: 'fillHow', picker: 'pickHow' };
const NAME = 24, SLOW = 1500;                                  // letters of a name; ms until it says that it's still keeping (a host may wait for a pause before it does)

export function createScreen(root, { t, nonce, check, others, onBack, tools, holds = () => {}, ...its }) {
  const host = root.nodeType === 1 ? root : root.host, el = h('div', { class: 'companion-editor', tabindex: '-1' });
  // Inside the menu, also in a ShadowRoot, the color and the light come from the place it stands in.
  const dressed = host?.closest?.('.companions-look');
  if (!dressed) wear(el, { theme: 'system', color: 'sky', density: 'comfortable' });
  root.append(el);
  const unstyle = addStyles(root, (dressed ? '' : LOOK_CSS) + EDITOR_CSS, { nonce });
  const bar = h('header', { class: 'ed-bar' }), body = h('div', { class: 'ed-body' });
  el.append(bar, body);

  let work = null, parts = null, gone = false;                 // work and parts: once there is something to color

  function begin(next) {
    const rail = h('div', { class: 'ed-rail', role: 'toolbar', 'aria-label': t('tools'), 'aria-orientation': 'vertical' }), top = h('div', { class: 'ed-top' }), middle = h('div', { class: 'ed-grid' });
    const colors = h('div', { class: 'ed-palette' }), under = h('div', { class: 'ed-under' }), beside = h('div', { class: 'ed-beside' }), space = h('main', { class: 'ed-work' }, top, middle, colors, under);
    body.replaceChildren(rail, space, beside);
    work = next;
    const goOn = more => { if (more) parts.grid.hold(more.squares, more.color); };
    const grid = createGrid(middle, { keys: t('gridKeys'), describe: square => framing() ? bounds('selecting', work.selected()) : its.describe(square), on: {
      down(place, grip, alt) { el.classList.add('ed-drawing'); holds(true); goOn(work.down(place, grip, alt)); }, move: places => goOn(work.move(places)), up: work.up, cancel: work.takeBack, leave: work.leave,
      free() { el.classList.remove('ed-drawing'); holds(false); plan(); },
      pick: work.pick, canPick: () => work.paints() && !work.state().aim, press: work.press, settle: work.end, locked: work.locked, ...its.grid,
      ...work.nudge && { arrow, confirm, cursor: work.reach, hold: work.hold, away: work.away } } });
    const preview = createPreview(beside, { t, check, wears: its.wears, dark: getComputedStyle(el).colorScheme.includes('dark'), on: { fault: about => { fault = about; words(); }, hat: its.hat } });
    parts = { rail, top, grid, under, preview, beside, palette: createPalette(colors, { t, on: { choose: work.choose, open: work.chooser, add: () => work.chooser(work.colors().chosen, true) } }) };
    return parts;
  }
  function stop() {
    cancelAnimationFrame(frame); clearTimeout(timer);
    parts?.grid.destroy(); parts?.preview.destroy();
    // (A host may close it while it's told of a step. What made that step then still finds the work, which does nothing any more.)
    if (!gone) work = parts = null;
    shown = fault = null; frame = timer = 0;
    body.replaceChildren();
  }

  // ---------- what the host is told ----------
  let answered = null, slow = 0, state = null, spoken = null;  // the newest answer of the host, and what the bar says: { word, title }
  function tell(about) {
    clearTimeout(slow);
    let answer;
    try { answer = its.onStep(about); } catch (error) { answer = Promise.reject(error); }
    // (Closed while it was told: nobody is left to say what becomes of that step. That is the host's, which has its answer.)
    if (gone) { if (typeof answer?.then === 'function') answer.then(null, () => {}); return; }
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
    if (state?.word === 'notKept') {
      spoken = null; voice.replaceChildren();                  // (or “Draft kept” could still be read there)
      error.replaceChildren(h('span', {}, status.textContent));
      return;
    }
    if (error.firstChild) error.replaceChildren();
    // (A screen reader hears it only when it's something else than the last time, not after every stroke.)
    if (!state || (state.word === spoken && !state.title)) return;
    spoken = state.word;
    voice.textContent = status.textContent;
  }

  // ---------- showing it ----------
  let frame = 0, timer = 0, shown = null, fault = null;
  // The one place that says there may be something new to build and show. That is after the next frame, and never while a
  // pointer is held on the grid: when it's free again, whatever came of it, this is asked once more. What was shown or is
  // still being checked is an earlier one from this moment on, and not only once the newest is built.
  const newest = () => work.trial() ?? its.now();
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
    if (about === shown) return;
    shown = about;
    its.show(about);
    words();
  }
  function words() { its.beside(); useState(); }

  // ---------- "Use it" ----------
  const reason = () => { const about = its.now(); return fault === about ? t('fault') : its.reason(about); };
  // Hands over what was on the screen when it was pressed, once the check has let it through. What is changed meanwhile
  // is a step like any other.
  let using = null;                                            // while one is under way: over once the host is through with it
  const checked = async design => { try { return await check(design); } catch (error) { return { error }; } };
  function use() {
    if (using) return;
    work.end();
    if (gone || reason()) return;
    const over = () => { using = null; if (!gone) { barAll(); words(); } };
    using = handOver(its.now()).then(over, error => { over(); throw error; });
    barAll(); words();
  }
  async function handOver(about) {
    const { design, error } = await checked(its.design(about));
    if (gone) return;
    if (design) await its.onUse(design, about);
    else { console.error(error); fault = about; }
  }

  // ---------- what is on the screen ----------
  function changed(what) {
    if (gone || !parts) return;
    if (what !== 'picture') plan();
    its.draw();
    if (what === 'picture') return;
    palette();
    if (what === 'color') return;
    barAll(); rail(); its.line(); chooser(); words();
  }
  function palette() {
    parts.palette.show({ ...work.colors(), ...its.paints?.(), open: !!work.open('color') });
    const { message } = work.state();
    parts.palette.say(message?.at === 'colors' ? t(message.key) : null);
  }
  const letterTip = (text, key) => (key ? `${text} (${key})` : text), mirrors = () => its.mirrors?.() ?? true;
  function rail() {
    const { tool, mirror, aim } = work.state(), why = its.locked();
    const one = (called, key, on, press) => button({ name: called, label: t(called), title: letterTip(t(called), key), cls: 'ed-tool', focus: `tool:${called}`, on: on && !why, why, press });
    redraw(parts.rail, Object.entries(tools).map(([called, key]) => one(called, key, tool === called && !aim, () => work.tool(called))),
      mirrors() && [h('span', { class: 'ed-line', 'aria-hidden': 'true' }), one('mirror', MIRROR, mirror, work.mirror)]);
  }
  function choices() {
    const { tool, tip, area } = work.state();
    if (tool === 'pencil' || tool === 'eraser') return [seg({ label: t('tip'), cls: 'ed-tips', focus: 'tip', value: area ? 'area' : tip, onPick: work.tip,
      options: [...TIPS.map(n => [n, h('i', { class: `ed-tip t${n}`, role: 'img', 'aria-label': t('tipOf', { n }) }), t('tipOf', { n })]), ...(tool === 'eraser' ? [['area', h('span', { role: 'img', 'aria-label': t('tipArea') }, icon('fill')), t('tipArea')]] : [])] })];
    return HINTS[tool] ? [h('p', { class: 'ed-hint' }, t(HINTS[tool]))] : null;
  }
  // The colors to take with one click: those of what is colored, in their order, with the last ones used, and those of the others.
  function atHand(was) {
    const { own, last } = work.colors(), here = [...new Set([...own.map(([, color]) => color.toLowerCase()), ...last])].filter(color => color !== was);
    return [{ name: t('thisDrawing'), colors: here }, ...others()].filter(({ colors }) => colors.length);
  }
  // The chooser stands there for as long as a color is open.
  let box = null;                                              // { about: what is open, close }
  function chooser() {
    const open = work.open('color');
    if (box?.about === open) return;
    const had = box && parts.beside.contains(el.getRootNode().activeElement);
    box?.close();
    box = open && { about: open, close: openChooser(parts.beside, { t, title: t(open.of ? `tint.${open.of}` : open.letter ? 'changeColor' : 'newColor'), sub: open.letter ? t('changeHow') : null, color: open.was, groups: atHand(open.two ? null : open.was),
      on: { input: work.mix, done: () => { work.end(); parts.grid.reveal(); }, cancel: () => { work.takeBack(); parts.grid.reveal(); } } }).close };
    if (had && !box) parts.grid.focus();
  }

  // ---------- the bar ----------
  // Its parts stay the same elements, because the name is a field somebody may be typing in.
  const named = () => { its.typing(field.value); work?.end(); field.value = its.now().name; };
  const redo = () => (its.redo ?? work.redo)();
  const field = h('input', { type: 'text', class: 'name-field ed-name', 'aria-label': t('name'), placeholder: t('nameIt'), maxlength: String(2 * NAME), dir: 'auto', autocomplete: 'off', spellcheck: 'false', 'data-focus': 'name',
    oninput: () => its.typing(field.value), onblur: () => { if (!gone && (work?.open('name') || field.value !== its.now().name)) named(); }, onkeydown: e => { if (e.key === 'Enter' && !e.isComposing) { named(); parts?.grid.focus(); } } });
  const status = h('span', { class: 'ed-state' }), voice = h('span', { class: 'ed-said', role: 'status' }), undoing = h('span', { class: 'ed-undo' }), useIt = h('span', { class: 'ed-use' });
  const error = h('span', { class: 'ed-said', role: 'alert' });
  // (In the smallest windows there is no room in it for more than the one word.)
  const roomFor = new ResizeObserver(() => { field.placeholder = t(bar.clientWidth < 480 ? 'name' : 'nameIt'); });
  roomFor.observe(bar);
  const back = onBack && button({ name: 'back', label: t('back'), text: t('back'), cls: 'btn quiet ed-back', press: () => { work?.end(); if (!gone) onBack(); } });
  bar.append(...[back, field, undoing, h('span', { class: 'ed-grow' }), status, voice, error, its.last, useIt].filter(Boolean));
  // (What is typed and doesn't count yet is for both of them to take back. So a press leaves the keyboard in that field: leaving it would make it count.
  // One that can't be pressed gets no click, so that is done with the press.)
  undoing.addEventListener('pointerdown', e => { if (its.isTyped?.() && e.target.closest('button')?.disabled) its.undo(); }, true);
  undoing.addEventListener('mousedown', e => { if (its.isTyped?.()) e.preventDefault(); });
  function barAll() {
    if (!work?.open('name')) { const { name: called } = its.now(); if (field.value !== called) field.value = called; }
    const can = its.can(), had = undoing.contains(el.getRootNode().activeElement);
    redraw(undoing, ['undo', 'redo'].map(which => { const one = button({ name: which, label: t(which), cls: 'ed-small', focus: which, press: () => (which === 'undo' ? its.undo() : redo()) }); one.disabled = !can[which]; return one; }));
    // (With nothing left to take back its button lets go of the keyboard: the other one is the next to press.)
    if (had && !undoing.contains(el.getRootNode().activeElement)) undoing.querySelector('button:enabled')?.focus({ preventScroll: true });
    useState();
  }
  // (Without building it here: what is being built will say so soon.)
  let lastReason = null;
  function useState() {
    const about = its.now();
    if (fault === about || its.knows(about)) lastReason = reason();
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
  const framing = () => work.open('frame')?.keys || work.open('box')?.keys;
  function bounds(key, [x, y, right, bottom], part) {
    return t(key, { c: x + 1, r: y + 1, w: right - x + 1, h: bottom - y + 1, part });
  }
  function arrow(way, e) {
    if (!work.nudge(way, e.shiftKey)) return false;
    const id = work.state().mark, mark = id && work.marks().find(one => one.id === id);
    if (mark?.box) parts.grid.say(bounds('partAt', mark.box, t(`row.${mark.part}`)));
    // The dot counts half squares from the edge. The first square's middle is column one.
    else if (mark?.at) parts.grid.say(t('turnAt', { c: (mark.at[0] + 1) / 2, r: (mark.at[1] + 1) / 2 }));
    else if (work.selected()) parts.grid.say(bounds('moving', work.selected()));
    return true;
  }
  function confirm(square) {
    const placing = work.open('float');
    if (!work.confirm(square)) return false;
    const box = work.selected();
    if (box) parts.grid.say(bounds(placing ? 'placed' : framing() ? 'selecting' : 'selected', box));
    return true;
  }
  const isTyping = target => /^(INPUT|TEXTAREA|SELECT)$/.test(target.tagName) || target.isContentEditable;
  // Undo, another picture and a button's Enter can each change the whole paper. Held, a key does it at most six times in any second: three
  // flashes, where light and dark take turns, and no keyboard's own pace makes it more.
  const HELD = ['z', 'y', ',', '.', 'enter'], APART = 170;     // (milliseconds)
  let did = -Infinity;
  function isTooSoon(e, key) {
    if (!HELD.includes(key)) return false;
    const now = performance.now();
    if (e.repeat && now - did < APART) return true;
    did = now;
    return false;
  }
  el.addEventListener('keydown', e => {
    if (!work || e.isComposing || e.defaultPrevented) return;
    const command = e.metaKey || e.ctrlKey, key = e.key.toLowerCase(), done = () => { e.preventDefault(); e.stopPropagation(); };
    if (e.key === 'Escape') {
      const box = work.selected?.(), moving = work.open('float');
      if (work.takeBack() || its.escape()) {
        done();
        if (box && !work.selected()) parts.grid.say(t('unselected'));
        else if (moving) parts.grid.say(bounds('selected', work.selected()));
      }
      return;
    }
    if (isTyping(e.target)) return;
    if (isTooSoon(e, key)) { done(); return; }
    if (command && !e.altKey && (key === 'z' || (key === 'y' && !e.shiftKey))) { done(); if (key === 'y' || e.shiftKey) redo(); else its.undo(); return; }
    if (its.keys(e, key, command)) { done(); return; }
    if (command || e.altKey || e.repeat) return;
    const tool = Object.keys(tools).find(one => tools[one]?.toLowerCase() === key);
    if (tool) work.tool(tool); else if (key === MIRROR.toLowerCase() && mirrors()) work.mirror(); else return;
    done();
  });
  const lost = () => work?.leave(), hidden = () => { if (document.hidden) lost(); };
  addEventListener('blur', lost);
  document.addEventListener('visibilitychange', hidden);

  return {
    element: el, body, begin, stop, tell, changed, choices, showBar: barAll,
    release: () => parts?.grid.release(),
    shown: () => shown, fault: () => fault,
    using: () => using,
    kept(value) { if (!gone) { clearTimeout(slow); hears(value); } },
    focus() { parts?.grid.focus(); },
    destroy() {
      if (gone) return;
      roomFor.disconnect();
      gone = true;                                             // (first: who is told of the last step may close it once more)
      work?.close();
      clearTimeout(slow);
      removeEventListener('blur', lost);
      document.removeEventListener('visibilitychange', hidden);
      stop();
      el.remove();
      unstyle();
    },
  };
}
