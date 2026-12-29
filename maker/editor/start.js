// The first question about a new companion: an empty square of some size, or, behind a button, a template: a simple shape in one plain
// color that already walks and blinks (../shapes.json). One press begins. Whether it has legs is seen in a template; an empty one has
// them until somebody says something else beside the grid (panel.js). Under them are two more ways to begin, each with a page of its own in
// the same place: a copy of one of our companions (from-companion.js) and a picture somebody has (from-picture.js). Everything can be
// changed later.
import { loadDesigns } from '../../engine/designs.js';
import { makeCompanion } from '../../engine/companion.js';
import { seg } from '../../ui/dom.js';
import { fitScale, picture, sprite } from '../../ui/portrait.js';
import { addStyles } from '../../ui/styles.js';
import { build } from '../plans/free.js';
import { begun, emptySource } from '../source.js';
import { createFromCompanion } from './from-companion.js';
import { createFromPicture, isSkin, oneOf } from './from-picture.js';
import { h, icon } from './kit.js';
import { WAYS_CSS } from './ways-styles.js';

const SIZES = [12, 16, 24, 32], SHAPE = 72;
// A template is no finished companion: whatever colors its shape has (the site begins with one of them as it is), here it has these. A: its
// body, D: what stands out from that. (B and C are its eyes.)
const PLAIN = { A: '#a9b4bf', D: '#8794a1' };
const SHAPES = new URL('../shapes.json', import.meta.url);
const WAYS = { companion: createFromCompanion, picture: createFromPicture }, SOME = ['cat', 'bee'], SMALL = 42;   // (SOME: who stands on the tile)

// The templates in the order they are shown: { id, source (what a press begins with), design (what its picture shows) }.
export async function loadShapes() {
  const answer = await fetch(SHAPES);
  if (!answer.ok) throw new Error(`Could not load ${SHAPES} (${answer.status})`);
  return Object.entries(await answer.json()).map(([id, shape]) => {
    const source = { ...shape, colors: Object.fromEntries(Object.entries(shape.colors).map(([letter, color]) => [letter, PLAIN[letter] ?? color])) };
    return { id, source, design: build(source, { name: id }).design };
  });
}
const drawn = design => { const { look } = makeCompanion(design, 1); return sprite(design, look); };

// The page that was begun from, and what was chosen on it: { way, state }, or { shape } for a template, for the place the question stands in.
// When Undo leads back to the question (editor.js), that page is there again as it was left, with the picture somebody had found, and the
// templates are open with the focus on that one. So it is when Back does. Whoever only looked then, and went on with what they had (keep), finds
// it as they left it: that page or that shape, and { size, isOpen (the templates), left } of the question.
const begunFrom = new WeakMap();

// Whoever opens the editor from outside has only its elements, so the question and its host talk in events (`new CustomEvent(…)`).
// Two are for the question's element, `.ed-start`. The last one needs `cancelable: true`, and dispatchEvent gives false when it did it:
//   OPEN_PICTURE, detail: file                  begins with the page for a picture, with one that is there already (a File). Nobody has seen the
//                                               question then, so Back doesn't lead there
//   DROPPED, detail: { files, otherwise }       files somebody dropped somewhere around it: a picture opens its page. When it's a player
//                                               skin, otherwise() is called once that is known, and nothing else is done. On the page for a
//                                               picture every picture is that page's, which asks about a player skin itself. Of several files
//                                               it uses the first picture, and the page names the others
// One comes from the place the question stood in, once what was chosen is on the grid:
//   BEGUN, detail: { way }                      which page it began from, "companion" or "picture"; null for a grid or a ready shape
export const OPEN_PICTURE = 'companions:picture', DROPPED = 'companions:dropped', BEGUN = 'companions:begun';

// onStart(source, { name }, way): what it begins with; a name only where one is known; way: the page it comes from, or null. Gives true when
// that took the place of something that was there: then nobody is told that it began.
// goOn(): there is something colored, and somebody only came back here: a button goes on with it.
// ways: which of the two pages have a tile here. None where whoever opened the editor has asked for that already (the menu); a picture that is
// dropped is taken all the same. onSkin(file): what happens to a player skin that was brought as a picture; without it
// the page says where that is done.
// Gives { element, focus(), back(), keep(), destroy() }. back(): one page back in here; false: this was the first one. keep(): before destroy(),
// when somebody goes on without beginning anew: the next question in this place is as this one is now.
export function createStart(parent, { t, onStart, goOn = null, ways = Object.keys(WAYS), onSkin = null }) {
  const before = begunFrom.get(parent);
  begunFrom.delete(parent);
  let size = before?.size ?? 16, shapes = [], isOpen = false, gone = false, page = null;       // page: { way, isFirst, el, on (what from-companion.js or from-picture.js gave) }. isFirst: nobody came by the question
  const left = { ...before?.left };                            // way -> what was chosen on its page when it was left
  function begin(source, about, way = null) { if (!onStart(begun(source), about, way)) parent.dispatchEvent(new CustomEvent(BEGUN, { bubbles: true, detail: { way } })); }
  const grid = h('i', { class: 'ed-blank' }), squares = h('small'), sizes = h('div', { class: 'ed-sizes' });
  const empty = h('button', { type: 'button', class: 'ed-shape', 'data-focus': 'start:empty', onclick: () => { begunFrom.delete(parent); begin(emptySource('legs', size, size), {}); } },
    h('span', { class: 'ed-shape-pic' }, grid), h('span', {}, h('b', {}, t('shape.empty')), ' ', squares));
  const templates = h('div', { class: 'ed-shapes', role: 'group', 'aria-label': t('templates') });
  const opens = h('button', { type: 'button', class: 'btn ed-templates', 'data-focus': 'start:templates', 'aria-expanded': 'false', onclick: () => unfold(!isOpen) }, h('span', {}, t('templates')), icon('down'));
  const some = h('span', { class: 'ed-way-pic' }), signs = { companion: some, picture: h('span', { class: 'ed-way-pic' }, icon('picture')) };
  const wayTile = way => h('button', { type: 'button', class: 'ed-from', 'data-focus': `start:from:${way}`, onclick: () => open(way, { state: left[way] }) }, signs[way],
    h('span', { class: 'ed-from-words' }, h('b', {}, t(`from.${way}`)), h('small', {}, t(`from.${way}Sub`))));
  const others = ways.length ? h('div', { class: 'ed-with' }, h('h2', {}, t('orWith')), h('div', { class: 'ed-froms', role: 'group', 'aria-label': t('orWith') }, ways.map(wayTile))) : null;
  const goesOn = () => (goOn ? h('button', { type: 'button', class: 'btn ed-go-on', 'data-focus': 'start:goOn', onclick: goOn }, t('goOn')) : null);
  const first = h('section', { class: 'card' }, h('h1', {}, t('startWith')), goesOn(), h('div', { class: 'ed-empty' }, empty, sizes), opens, templates, others);
  const el = h('div', { class: 'ed-start' }, first);
  function unfold(on) {
    isOpen = on;
    opens.setAttribute('aria-expanded', String(on));
    templates.hidden = !on || !shapes.length;
    if (!on || !shapes.length || templates.children.length) return;
    const sprites = shapes.map(({ design }) => drawn(design)), k = fitScale(sprites, SHAPE, SHAPE, 4);
    templates.append(...shapes.map(({ id, source }, i) => h('button', { type: 'button', class: 'ed-shape', 'data-kind': source.kind, 'data-shape': id, 'data-focus': `start:shape:${id}`, onclick: () => { begunFrom.set(parent, { shape: id }); begin(source, {}); } },
      h('span', { class: 'ed-shape-pic' }, picture(sprites[i], k)), h('b', {}, t(`shape.${id}`)))));
  }
  function blank() {
    const had = sizes.contains(el.getRootNode().activeElement);
    grid.style.setProperty('--n', size);
    squares.textContent = t('sizeOf', { w: size, h: size });
    sizes.replaceChildren(seg({ label: t('howBig'), focus: 'start:size', value: size, options: SIZES.map(n => [n, String(n), t('sizeOf', { w: n, h: n })]), onPick: n => { size = n; blank(); } }));
    if (had) sizes.querySelector('.on').focus();
  }

  // ---------- the pages of the two other ways ----------
  // state: as it was left before; file: a picture that is there already, which takes the place of the one in `state` once it's open;
  // others: the files that came with it. isFirst: as for `page`.
  function open(way, { state = null, file = null, others = [], isFirst = false } = {}) {
    page?.on.destroy();
    const heading = h('h1', {}, t(way === 'companion' ? 'ours.which' : 'picture.which')), title = text => { if (heading.textContent !== text) heading.textContent = text; };
    const on = WAYS[way]({ t, title, state, file, others, onSkin, onStart(source, about) { begunFrom.set(parent, { way, state: on.state(), isFirst }); begin(source, about, way); } });
    page = { way, on, isFirst, el: h('section', { class: `card ed-way ed-way-${way}`, 'aria-label': t(`from.${way}`) },
      h('header', { class: 'ed-way-head' }, heading, goesOn()), on.element) };
    el.classList.add('ed-at-way');
    el.replaceChildren(page.el);
    on.shown?.();
    on.focus();
  }
  // To the first question, where all that was chosen still is. So is what was chosen on the page, when it's opened again.
  function back() {
    if (!page || page.isFirst) return false;
    const { way, on } = page;
    left[way] = on.state();
    on.destroy();
    page = null;
    el.classList.remove('ed-at-way');
    el.replaceChildren(first);
    (first.querySelector(`[data-focus="start:from:${way}"]`) ?? empty).focus();
    return true;
  }
  el.addEventListener('keydown', e => {
    if (e.key !== 'Escape' || !page || page.isFirst || e.defaultPrevented || e.isComposing) return;
    e.preventDefault(); e.stopPropagation();
    if (!e.repeat) back();
  });
  el.addEventListener(OPEN_PICTURE, e => open('picture', { file: e.detail, isFirst: true }));
  el.addEventListener(DROPPED, e => {
    const { files, otherwise } = e.detail, [file, others] = oneOf(files);
    if (!file?.type.startsWith('image/') || (page && page.way !== 'picture')) return;
    e.preventDefault();
    if (page) { page.on.take(file, others); return; }
    isSkin(file).then(is => { if (is) otherwise(); else if (!gone) open('picture', { state: left.picture, file, others }); });
  });

  const unstyle = addStyles(parent, WAYS_CSS);
  const focus = () => { if (page) page.on.focus(); else (templates.querySelector(`[data-shape="${before?.shape}"]`) ?? (before?.shape ? opens : empty)).focus(); };
  blank();
  unfold(before?.isOpen ?? !!before?.shape);
  parent.append(el);
  if (before?.way) open(before.way, before);
  // The words are enough until the pictures are there, and an empty grid if the shapes can't be had.
  if (ways.includes('companion')) loadDesigns(SOME, { abilities: false }).then(designs => {
    if (gone) return;
    const few = SOME.map(id => drawn(designs[id]));
    some.replaceChildren(...few.map(one => picture(one, fitScale(few, SMALL, SMALL, 3))));
  }).catch(() => {});
  loadShapes().then(all => {
    if (gone) return;
    const isWaiting = opens.contains(el.getRootNode().activeElement);
    shapes = all;
    unfold(isOpen);
    if (isWaiting && before?.shape) focus();
  }).catch(error => { opens.hidden = true; console.error(error); });
  const keep = () => { begunFrom.set(parent, { ...(page ? { way: page.way, state: page.on.state(), isFirst: page.isFirst } : { shape: before?.shape }), size, isOpen, left }); };
  return { element: el, focus, back, keep, destroy() { gone = true; page?.on.destroy(); unstyle(); el.remove(); } };
}
