// The editor in which somebody makes a hat: they take one that is there already, give its colors others or color single pixels, and
// beside the grid a companion walks about with it at once. It stands in an element or a ShadowRoot, is made once and keeps itself up to
// date.
//
//   const editor = createHatEditor(root, { design, hat, for, keptFor, isKept, id, name, mirror, check, people, onChange, onDone, onBack, tr, nonce })
//   editor.now()               { hat, name }, with everything that is on the grid. hat: null as long as none was begun
//   editor.back()              one screen back within it: from the grid to the hats to begin with, if it began there. false: there is none, so the
//                              host leaves
//   editor.using(), editor.kept(value), editor.focus(), editor.destroy()      as in editor.js
//
// design: the companion over whose head it's drawn. The button at the end names it, since a new hat is put on that one. hat: a kept or an
// unfinished one to go on with (engine/own-file.js has its shape; what a draft has besides: maker/own-hats.js), null: a new one, which begins with a
// choice of a few hats. for: EVERYONE, or the id of the one companion that can wear it. When somebody switches to everyone and back,
// it's for that one again, whoever it was shown on meanwhile; one that came for everyone is for the companion under it then. keptFor: whom the kept one
// is for, so that this holds for a draft for everyone, too. isKept: whether there is one already: then the button only saves it. id: for a new one
// (newMadeId in engine/made-file.js). name: what somebody called it, "" or null: nothing yet.
// mirror: whether both halves are colored at once, as it was with the hat before; undefined: nobody has said (hat-work.js).
// check(design): the check the preview goes through (../stage-check.js).
// people(): the designs of others who could wear it, for the small pictures. A click on one draws it over that one's head.
// onChange(hat, name, why): after every step. A null hat with 'opening' restores the draft from when a kept hat was opened.
// A null hat with 'unchanged' clears work on a new hat. What a promise it gives
//     means is in editor.js.
// onDone({ hat, name }, isCurrent): the button at the end. isCurrent() says whether that state is still on the grid.
// onMirror(on): the preference for the next hat. onBack(): Back was pressed. The host asks back() first.
//
// The hat, in both: { id, name, for, colors, rows, over, start, mirror }. Its own name is what it's called as long as nobody gave it one.
//
// The screen is screen.js, the same for every editor; hat-work.js has the hat and every action. Here is what is seen of that.
import { headUnder } from '../../engine/hat-place.js';
import { cleanName, EVERYONE, newMadeId } from '../../engine/made-file.js';
import { companionName, hatName } from '../../ui/content.js';
import { labeledSwitch } from '../../ui/dom.js';
import { t as menu } from '../../ui/strings.js';
import { asInFile } from '../scene-check.js';
import { STARTER } from './colors.js';
import { drawWith, scaleFor } from './hat-pictures.js';
import { STARTS } from './hat-starts.js';
import { aboveBy, createHatWork, drawn as hatOf, ROWS, startHat } from './hat-work.js';
import { button, colorName, h, redraw, textsWith } from './kit.js';
import { createScreen } from './screen.js';

const TOOLS = { pencil: 'B', fill: 'G', eraser: 'E', picker: 'I' };
const BELOW = 5;                                               // rows of the companion's head under the hat's
// What has another name here than where somebody makes a companion.
const HERE = { changeHow: 'skin.changeHow', tipOf: 'skin.tipOf', nameIt: 'hat.title' };
// How large the hats to begin with are shown: at first, each on all of the companion, and as a row over the grid, on the top of its head.
// hat: rows of room for the highest.
const LARGE = { wide: 168, high: 146, hat: 8, most: 9 }, SMALL = { wide: 56, high: 40, scale: 3, rows: 5 }, OTHER = { wide: 92, high: 74, most: 3 };

export function createHatEditor(root, { design, hat = null, for: whose = EVERYONE, keptFor = null, isKept = false, id = hat?.id ?? newMadeId(), name = null, mirror, check, people = () => [], onMirror = () => {}, onChange = () => {}, onDone = () => {}, onBack = () => {}, tr, nonce } = {}) {
  const texts = textsWith(tr), t = (key, vars) => texts(key === 'use' ? (isKept ? 'hat.save' : 'hat.wear') : HERE[key] ?? key, { name: companionName(design), ...vars });
  // (A crown is called what ours is.)
  const nameOf = start => (!start ? t('hat') : start === 'blank' ? t('shape.empty') : start === 'crown' ? hatName(start) : t(`hat.${start}`));
  const first = { whose, design }, only = [whose, keptFor].find(id => id && id !== EVERYONE);           // only: the one it came for, if it was for one alone
  const known = id => [design, first.design, ...people()].find(one => one.id === id) ?? null;           // null: that one isn't here
  const behind = new WeakMap();                               // a template step -> what still belongs in the draft
  let choosing = null;
  let head = { design: null, columns: 0, squares: [] };        // what of the companion is on the grid, as headUnder says it
  const work = createHatWork({ hat, isNamed: !!name, id, mirror, place: isKept ? first : null, behind: ([c, r]) => head.squares.find(one => one[0] === c && one[1] === r - ROWS)?.[2].toLowerCase() ?? null, called: start => cleanName(start && start !== 'blank' ? nameOf(start) : t('hat')) }, {
    kept(about, mirroredFrom) {
      const before = choosing ?? behind.get(mirroredFrom);
      if (before) behind.set(about, before);
      if (about !== over) over = null;
      if (about.place) {
        const was = whose;
        ({ whose, design } = about.place);
        if (whose !== was) forWhom();
      }
      screen.tell(about);
    },
    changed: what => screen.changed(what), release: () => screen.release(),
  });
  // Whether it was asked in here what to begin with: then Back leads there. over: the hat that is still under that choice when somebody went back to
  // it, or null. gone: the editor is closed.
  const asked = !work.now().start, isAsking = () => !work.now().start || over !== null;
  let over = null, gone = false;
  // What is on the screen: the hat, on whose head, and who it's for. As screen.js wants it, the same object for as long as nothing of that is different.
  let seen = null;
  function now() {
    const step = work.now();
    if (seen?.step !== step || seen.whose !== whose || seen.on !== design || seen.about.mirror !== work.mirrored()) {
      seen = { step, whose, on: design, about: { ...step, step, for: whose, over: design.id, mirror: work.mirrored() } };
    }
    return seen.about;
  }
  // What the host is told: the same object for as long as nothing of it is different.
  let told = null;
  function made(about = now()) {
    const { name: called, start, colors, for: whose, over, mirror: both } = about;
    if (told?.about !== about) told = { about,
      hat: start === null ? null : { ...(hatOf(about, id) ?? { id, name: called, colors, rows: [] }), for: whose, over, start, ...(both !== undefined && { mirror: both }) } };
    return { hat: told.hat, name: about.isNamed ? called : null };
  }
  const forAll = h('span', { class: 'ed-whose' });
  const opening = work.now(), original = made();
  let sent = original.hat, restoreOpening = isKept;
  const draftAt = about => isKept && about.step === opening ? original : made(about);
  function beforeTemplate(about = now()) {
    const before = behind.get(about.step);
    return before?.whose === about.for && before.on === about.over ? before.value : null;
  }
  const screen = createScreen(root, { t, nonce, onBack, tools: TOOLS, others: () => [{ name: t('colors'), colors: STARTER }], last: forAll,
    // (Only the companion in the preview goes through the check: what is handed over at the end is the hat. It comes from a runtime, where
    // animations somebody made for it are among its moves, and no file has those.)
    check: async one => { const { scenes, ...its } = asInFile(one); return one.rows ? { design: one } : check(its); },    // (nothing plays there)
    now, typing: work.typing, undo: () => (over ? goOn() : work.undo()), can: () => (over ? { undo: true, redo: false } : work.can()),
    onStep() {
      const current = now(), toKeep = beforeTemplate(current) ?? draftAt(current);
      onMirror(current.start === null ? undefined : current.mirror);
      if (sent === toKeep.hat) return null;
      sent = toKeep.hat;
      if (restoreOpening && toKeep === original && !screen.using()) return onChange(null, toKeep.name, 'opening');
      return onChange(toKeep.hat, toKeep.name, toKeep.hat ? null : 'unchanged');
    },
    onUse(_, about) {
      const draft = beforeTemplate(about);
      restoreOpening = false;
      sent = undefined;
      const answer = onDone({ ...made(about), ...(draft && { draft }) }, () => now() === about);
      if (!gone && now() !== about) screen.tell(work.now());
      return answer;
    },
    design: about => hatOf(about, id), reason: about => (hatOf(about, id) ? null : t('skin.no.unchanged')), knows: () => true,
    show(about) { const its = hatOf(about, id); parts.preview.puts(its); parts.preview.show(design, about); others(its); }, draw, line, beside() {}, describe, locked: () => null, hat() {},
    paints: () => ({ own: [] }),                               // (its own colors are the large ones beside the grid)
    escape() { if (!work.state().message) return false; work.no(); return true; },
    keys: (e, key, command) => isAsking() && !command && !e.altKey && key.length === 1 && key !== ' ' });   // (there is no tool to take yet)

  // ---------- the grid, and the head under it ----------
  function headOf(columns) {
    if (head.design !== design || head.columns !== columns) {
      head = { design, columns, squares: headUnder(design, columns).filter(([c, r]) => c >= 0 && c < columns && r >= -ROWS && r < BELOW) };
      const canvas = parts.head, pen = canvas.getContext('2d');
      canvas.width = columns; canvas.height = BELOW;
      for (const [c, r, color] of head.squares) if (r >= 0) { pen.fillStyle = color; pen.fillRect(c, r, 1, 1); }
    }
    return head.squares;
  }
  function draw() {
    const { art, colors, name: called } = work.trial() ?? work.now(), columns = art[0].length, ears = headOf(columns).filter(([, r]) => r < 0);
    const before = art.map(() => Array(columns).fill('.'));
    for (const [c, r, color] of ears) before[ROWS + r][c] = color;
    parts.grid.show({ key: 'hat', art: [...art, ...Array(BELOW).fill('.'.repeat(columns))], colors: { ...colors, ...Object.fromEntries(ears.map(([, , color]) => [color, color])) }, before, tools: true, label: t('skin.grid', { name: called, w: columns, h: ROWS }) });
    const { tool, tip, color, mirror: both } = work.state(), paints = tool !== 'picker';
    screen.element.classList.toggle('ed-picking', !paints);    // (its colors can be picked up from the head, too)
    parts.grid.pen({ color: paints && tool !== 'eraser' ? color : null, tip: ['pencil', 'eraser'].includes(tool) ? tip : 1, mirror: paints && both });
  }
  function describe(square) { const { art, colors } = work.now(); return t('at', { c: square[0] + 1, r: square[1] + 1, color: colorName(t, colors[art[square[1]]?.[square[0]]]) }); }

  // ---------- around it ----------
  // The line over it: what the tool has to choose, and what there is to do about a hat that is above the head.
  function line() {
    const { art } = work.now();
    redraw(parts.top, screen.choices(), h('span', { class: 'ed-grow' }), aboveBy(art) > 0 && h('button', { type: 'button', class: 'btn', 'data-focus': 'do:lower', onclick: work.lower }, t('hat.down')));
    hues();
    screen.element.classList.toggle('ed-first', isAsking());
    parts.goOn.hidden = !over;
    starts();
  }
  // Its colors, large: a press on one opens it, and all of its squares change.
  function hues() {
    const { color: inHand, tool } = work.state(), open = work.open('color');
    redraw(parts.hues, work.own().map(([letter, color]) => {
      const isOn = open ? open.letter === letter : color.toLowerCase() === inHand && work.paints() && tool !== 'eraser';
      return h('button', { type: 'button', class: `ed-hue${isOn ? ' on' : ''}`, 'data-focus': `hue:${letter}`, 'data-color': color.toLowerCase(), 'aria-pressed': String(isOn), title: t('changeColor'), 'aria-label': `${colorName(t, color)}. ${t('changeColor')}`,
        onclick: () => work.change(letter) }, h('i', { style: { backgroundColor: color } }));
    }));
  }
  // The hats to begin with, each on the companion: large at first, then small, in a row over the grid.
  let drawn = null;
  function starts() {
    const { start } = work.now(), size = isAsking() ? LARGE : SMALL;
    for (const [key, { el }] of parts.starts) el.classList.toggle('on', start === key);
    if (drawn?.design === design && drawn.size === size) return;
    drawn = { design, size };
    for (const { canvas, made: one } of parts.starts.values()) drawWith(canvas, design, one, { scale: scaleFor(design, LARGE), ...size });
  }
  function cardOf(one) {
    const canvas = h('canvas', { 'aria-hidden': 'true' }), called = nameOf(one.key);
    return [one.key, { canvas, made: startHat(one, id, called), el: h('button', { type: 'button', class: 'ed-begin', 'data-focus': `start:${one.key}`, title: called, onclick: () => begin(one.key) }, canvas, h('b', {}, called)) }];
  }
  function begin(key) {
    work.end();
    if (gone) return;
    const value = beforeTemplate() ?? draftAt(now());
    const namedBeforeChoosing = !work.now().start && work.now().isNamed;
    if (!namedBeforeChoosing && (value.hat || (whose === first.whose && design.id === first.design.id))) choosing = { whose, on: design.id, value };
    try { work.begin(key); } finally { choosing = null; }
    if (!gone) goOn();
  }
  // Somebody goes back to that choice. One that nobody has changed is gone then (for whom it is and over whose head count, too). Any other stays under it
  // as it is, and another one is a step like any other, so Undo has what was there before.
  function back() {
    if (!asked || isAsking() || screen.using()) return false;
    work.end();
    if (gone) return true;                                     // (closed while the host was told of what was open)
    if (beforeTemplate()?.hat === null) work.anew(); else { over = work.now(); screen.changed(); }
    focus();
    return true;
  }
  function goOn() { over = null; screen.changed(); screen.focus(); }
  function focus() {
    const { start } = work.now();
    if (isAsking()) (parts.starts.get(start) ?? [...parts.starts.values()][0]).el.focus(); else screen.focus();
  }
  // Something besides the grid is another one: a step of its own.
  function another(nextWhose, nextDesign) {
    if (isKept) { work.place({ whose: nextWhose, design: nextDesign }); return; }
    const was = whose;
    whose = nextWhose; design = nextDesign;
    if (whose !== was) forWhom();
    work.end(); screen.tell(work.now()); screen.changed();
  }
  // The switch, and when it's off beside it who it's for. That one has it on then, if it's here.
  function forWhom() {
    const isAll = whose === EVERYONE, one = isAll ? null : known(whose), words = one ? menu('made.hat.only', { name: companionName(one) }) : menu('made.no.companion');
    redraw(forAll, labeledSwitch({ on: isAll, text: t('hat.all'), focus: 'all', onToggle(on) { const next = on ? EVERYONE : only ?? design.id; another(next, on ? design : known(next) ?? design); } }),
      !isAll && h('span', { class: 'ed-only', title: words }, words));
  }
  // The others with it on, as long as they can wear it.
  function others(its) {
    const them = whose === EVERYONE ? people().filter(one => one.id !== design.id) : [], ids = them.map(one => one.id).join();
    parts.others.parentElement.hidden = !them.length;
    if (parts.others.dataset.who !== ids) {
      parts.others.dataset.who = ids;
      parts.others.replaceChildren(...them.map(one => h('button', { type: 'button', class: 'ed-begin ed-other', 'data-focus': `on:${one.id}`, title: companionName(one), 'aria-label': companionName(one), onclick: () => dress(one) }, h('canvas', { 'aria-hidden': 'true' }))));
    }
    them.forEach((one, i) => drawWith(parts.others.children[i].firstChild, one, its, { ...OTHER, scale: scaleFor(one, { ...OTHER, hat: 7 }) }));
  }
  function dress(next) { another(whose, next); focus(); }

  const parts = screen.begin(work), space = parts.top.parentElement;
  Object.assign(parts, { head: h('canvas', { 'aria-hidden': 'true' }), hues: h('div', { class: 'ed-hues-own', role: 'group', 'aria-label': t('thisDrawing') }), starts: new Map(STARTS.map(cardOf)), goOn: h('button', { type: 'button', class: 'btn ed-go-on', 'data-focus': 'start:goOn', hidden: true, onclick: goOn }, t('goOn')), others: h('div', { class: 'ed-others', role: 'group', 'aria-label': t('hat.others') }) });
  const share = rows => `${100 * rows / (ROWS + BELOW)}%`;
  parts.grid.over.prepend(h('div', { class: 'ed-hat-middle', style: { height: share(ROWS) } }), h('div', { class: 'ed-hat-head', style: { height: share(BELOW) } }, parts.head));
  space.prepend(parts.goOn, h('div', { class: 'ed-starts', role: 'group', 'aria-label': t('startWith') }, [...parts.starts.values()].map(({ el }) => el)));
  space.append(parts.hues);
  parts.beside.append(h('section', { class: 'ed-on-others' }, parts.others));
  screen.element.classList.add('ed-hat-maker');
  forWhom();
  screen.changed();
  if (work.now().start) screen.focus();

  return { now() { work.settle(); return made(); }, back, focus, using: screen.using, kept: screen.kept, destroy() { gone = true; screen.destroy(); } };
}
