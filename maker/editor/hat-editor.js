// The editor in which somebody makes a hat: they take one that is there already, give its colors others or color single pixels, and
// beside the grid a companion walks about with it at once. It stands in an element or a ShadowRoot, is made once and keeps itself up to
// date.
//
//   const editor = createHatEditor(root, { design, hat, draft, id, isForAll, preview, onChange, onDone, onBack, tr, nonce })
//   editor.dress(design)       another companion has it on: its head is under the grid, and the button at the end names it
//   editor.now()               { hat, isForAll, draft }, with everything that is on the grid. hat: null as long as nothing is colored
//   editor.using(), editor.kept(value), editor.focus(), editor.destroy()      as in editor.js
//
// design: the companion it's tried on. hat: a kept one to go on with (hat-work.js has its shape), draft: what onChange was told last, to go
// on with that; neither: a new one, which begins with a choice of a few hats. id: for a new one (newMadeId in engine/made-file.js).
// isForAll: whether every companion can wear it, or only the one it's made on.
// preview(parent): puts what shows it on a companion into that element and gives { wear(hat), destroy() }. hat: null for none.
// onChange({ hat, isForAll, draft }): after every step. What a promise it gives means is in editor.js.
// onDone({ hat, isForAll }): the button at the end. onBack: the way out, null when there is none.
//
// The screen is screen.js, the same for every editor; hat-work.js has the hat and every action. Here is what is seen of that.
import { cleanName, newMadeId } from '../../engine/made-file.js';
import { hatName } from '../../ui/content.js';
import { labeledSwitch } from '../../ui/dom.js';
import { STARTER } from './colors.js';
import { drawWith, headUnder, scaleFor } from './hat-pictures.js';
import { STARTS } from './hat-starts.js';
import { aboveBy, createHatWork, hatOf, ROWS, startHat } from './hat-work.js';
import { button, colorName, h, redraw, textsWith } from './kit.js';
import { createScreen } from './screen.js';

const TOOLS = { pencil: 'B', fill: 'G', eraser: 'E', picker: 'I' };
const BELOW = 5;                                               // rows of the companion's head under the hat's
// What has another name here than where somebody makes a companion.
const HERE = { changeHow: 'skin.changeHow', tipOf: 'skin.tipOf' };
// How large the hats to begin with are shown: at first, and as a row over the grid. hat: rows of room for the highest.
const LARGE = { wide: 168, high: 118, hat: 8, most: 9 }, SMALL = { wide: 56, high: 40, hat: 8, most: 3 };

export function createHatEditor(root, { design, hat = null, draft = null, id = hat?.id ?? newMadeId(), isForAll = true, preview, onChange = () => {}, onDone = () => {}, onBack = null, tr, nonce } = {}) {
  const texts = textsWith(tr), t = (key, vars) => texts(key === 'use' ? 'hat.wear' : HERE[key] ?? key, { name: design.name, ...vars });
  // (A crown is called what ours is.)
  const nameOf = start => (!start ? t('hat') : start === 'blank' ? t('shape.empty') : start === 'crown' ? hatName(start) : t(`hat.${start}`));
  let head = { design: null, columns: 0, squares: [] };        // what of the companion is on the grid, as headUnder says it
  const work = createHatWork({ hat, draft, id, behind: ([c, r]) => head.squares.find(one => one[0] === c && one[1] === r - ROWS)?.[2].toLowerCase() ?? null, called: start => cleanName(start && start !== 'blank' ? nameOf(start) : t('hat')) }, { kept: about => screen.tell(about), changed: what => screen.changed(what), release: () => screen.release() });
  const forAll = h('span', { class: 'ed-for' }), state = about => ({ hat: hatOf(about, id), isForAll, draft: about });
  const screen = createScreen(root, { t, nonce, onBack, tools: TOOLS, check: async made => ({ design: made }), others: () => [{ name: t('colors'), colors: STARTER }],
    preview: parent => ({ wait() {}, destroy() {}, ...preview?.(parent) }), last: forAll,
    now: work.now, typing: work.typing, undo: work.undo, can: work.can, onStep: about => onChange(state(about)), onUse: made => onDone({ hat: made, isForAll }),
    design: about => hatOf(about, id), reason: about => (hatOf(about, id) ? null : t('skin.no.unchanged')), knows: () => true,
    show: about => parts.preview.wear?.(hatOf(about, id)), draw, line, beside() {}, describe, locked: () => null, hat() {},
    paints: () => ({ own: [] }),                               // (its own colors are the large ones beside the grid)
    escape() { if (!work.state().message) return false; work.no(); return true; }, keys: () => false });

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
    const { art, colors, name } = work.trial() ?? work.now(), columns = art[0].length, ears = headOf(columns).filter(([, r]) => r < 0);
    const before = art.map(() => Array(columns).fill('.'));
    for (const [c, r, color] of ears) before[ROWS + r][c] = color;
    parts.grid.show({ key: 'hat', art: [...art, ...Array(BELOW).fill('.'.repeat(columns))], colors: { ...colors, ...Object.fromEntries(ears.map(([, , color]) => [color, color])) }, before, tools: true, label: t('skin.grid', { name, w: columns, h: ROWS }) });
    const { tool, tip, color, mirror } = work.state(), paints = tool !== 'picker';
    screen.element.classList.toggle('ed-picking', !paints);    // (its colors can be picked up from the head, too)
    parts.grid.pen({ color: paints && tool !== 'eraser' ? color : null, tip: ['pencil', 'eraser'].includes(tool) ? tip : 1, mirror: paints && mirror });
  }
  function describe(square) { const { art, colors } = work.now(); return t('at', { c: square[0] + 1, r: square[1] + 1, color: colorName(t, colors[art[square[1]]?.[square[0]]]) }); }

  // ---------- around it ----------
  // The line over it: what the tool has to choose, and what there is to do about a hat that is above the head.
  function line() {
    const { start, art } = work.now();
    redraw(parts.top, screen.choices(), h('span', { class: 'ed-grow' }), aboveBy(art) > 0 && h('button', { type: 'button', class: 'btn', 'data-focus': 'do:lower', onclick: work.lower }, t('hat.down')));
    hues();
    screen.element.classList.toggle('ed-first', !start);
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
    const { start } = work.now(), size = start ? SMALL : LARGE, scale = scaleFor(design, size);
    for (const [key, { el }] of parts.starts) el.classList.toggle('on', start === key);
    if (drawn?.design === design && drawn.size === size) return;
    drawn = { design, size };
    for (const { canvas, made } of parts.starts.values()) drawWith(canvas, design, made, { ...size, scale });
  }
  function cardOf(one) {
    const canvas = h('canvas', { 'aria-hidden': 'true' }), name = nameOf(one.key);
    return [one.key, { canvas, made: startHat(one, `start-${one.key}`, name), el: h('button', { type: 'button', class: 'ed-begin', 'data-focus': `start:${one.key}`, title: name, onclick: () => { work.begin(one.key); screen.focus(); } }, canvas, h('b', {}, name)) }];
  }
  function whose() {
    redraw(forAll, labeledSwitch({ on: isForAll, text: t('hat.all'), focus: 'all', onToggle(on) { isForAll = on; whose(); work.end(); onChange(state(work.now())); } }));
  }

  const parts = screen.begin(work), space = parts.top.parentElement;
  Object.assign(parts, { head: h('canvas', { 'aria-hidden': 'true' }), hues: h('div', { class: 'ed-hues-own', role: 'group', 'aria-label': t('thisDrawing') }), starts: new Map(STARTS.map(cardOf)) });
  const share = rows => `${100 * rows / (ROWS + BELOW)}%`;
  parts.grid.over.prepend(h('div', { class: 'ed-hat-middle', style: { height: share(ROWS) } }), h('div', { class: 'ed-hat-head', style: { height: share(BELOW) } }, parts.head));
  space.prepend(h('div', { class: 'ed-starts', role: 'group', 'aria-label': t('startWith') }, [...parts.starts.values()].map(({ el }) => el)));
  space.append(parts.hues);
  screen.element.classList.add('ed-hat-maker');
  whose();
  screen.changed();
  if (work.now().start) screen.focus();

  return {
    now() { work.settle(); return state(work.now()); },
    dress(next) { design = next; drawn = null; screen.changed(); },
    using: screen.using, kept: screen.kept, focus: screen.focus, destroy: screen.destroy,
  };
}
