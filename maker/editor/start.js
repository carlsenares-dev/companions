// The first question about a new companion: what kind of body it has, with a picture of one of ours for each, and what
// to start with: an empty grid of some size, or a shape that already walks and blinks (../shapes.json). One press on
// that begins. Under them are two more ways to begin, each with a page of its own in the same place: a copy of one of our
// companions (from-companion.js) and a picture somebody has (from-picture.js). Everything can be changed later.
import { loadDesigns } from '../../engine/designs.js';
import { makeCompanion } from '../../engine/companion.js';
import { seg } from '../../ui/dom.js';
import { fitScale, picture, sprite } from '../../ui/portrait.js';
import { addStyles } from '../../ui/styles.js';
import { build } from '../plans/free.js';
import { begun, emptySource, KINDS } from '../source.js';
import { createFromCompanion } from './from-companion.js';
import { createFromPicture, isSkin, oneOf } from './from-picture.js';
import { h, icon } from './kit.js';
import { WAYS_CSS } from './ways-styles.js';

const SIZES = [12, 16, 24, 32], LIKE = { legs: 'clawd', noLegs: 'cactus', floats: 'jellyfish' }, BOX = 92, SHAPE = 84;
const SHAPES = new URL('../shapes.json', import.meta.url);
const WAYS = { companion: createFromCompanion, picture: createFromPicture }, SOME = ['cat', 'bee'], SMALL = 42;   // (SOME: who stands on the tile)

// The shapes in the order they are shown: { id, source (what a press begins with), design (what its picture shows) }.
export async function loadShapes() {
  const answer = await fetch(SHAPES);
  if (!answer.ok) throw new Error(`Could not load ${SHAPES} (${answer.status})`);
  return Object.entries(await answer.json()).map(([id, source]) => ({ id, source, design: build(source, { name: id }).design }));
}
const drawn = design => { const { look } = makeCompanion(design, 1); return sprite(design, look); };

// The page that was begun from, and what was chosen on it: { way, state }, for the place the question stands in. When Undo leads
// back to the question (editor.js), that page is there again as it was left, with the picture somebody had found.
const begunFrom = new WeakMap();

// Whoever opens the editor from outside has only its elements, so the question and its host talk in events (`new CustomEvent(…)`).
// Three are for the question's element, `.ed-start`. The last two need `cancelable: true`, and dispatchEvent gives false when it did it:
//   OPEN_PICTURE, detail: file                  opens the page for a picture with one that is there already (a File)
//   GO_BACK                                     one page back, when one of the two pages is there. On the question itself it's the host's
//   DROPPED, detail: { files, otherwise }       files somebody dropped somewhere around it: a picture opens its page. When it's a player
//                                               skin, otherwise() is called once that is known, and nothing else is done. On the page for a
//                                               picture every picture is that page's, which asks about a player skin itself. Of several files
//                                               it uses the first picture, and the page names the others
// One comes from the place the question stood in, once what was chosen is on the grid:
//   BEGUN, detail: { way }                      which page it began from, "companion" or "picture"; null for a grid or a ready shape
export const OPEN_PICTURE = 'companions:picture', GO_BACK = 'companions:back', DROPPED = 'companions:dropped', BEGUN = 'companions:begun';

// onStart(source, { name }): what it begins with; a name only where one is known. kind: the kind of body that is chosen at first.
// ways: which of the two pages there are. onSkin(file): what happens to a player skin that was brought as a picture; without it
// the page says where that is done.
export function createStart(parent, { t, onStart, kind = 'legs', ways = Object.keys(WAYS), onSkin = null }) {
  let size = 16, shapes = [], gone = false, page = null;       // page: { way, el, on (what from-companion.js or from-picture.js gave) }
  const left = {};                                             // way -> what was chosen on its page when it was left
  function begin(source, about, way = null) { onStart(begun(source), about); parent.dispatchEvent(new CustomEvent(BEGUN, { bubbles: true, detail: { way } })); }
  const plainly = source => { begunFrom.delete(parent); begin(source, {}); };
  const pictures = Object.fromEntries(KINDS.map(one => [one, h('span', { class: 'ed-kind-pic' })]));
  const tile = one => h('button', { type: 'button', role: 'radio', class: 'ed-kind', 'data-kind': one, 'data-focus': `start:${one}`, onclick: () => { kind = one; mark(); } },
    pictures[one], h('span', { class: 'ed-kind-words' }, h('b', {}, t(one)), h('small', {}, t(`${one}Sub`))));
  const tiles = h('div', { class: 'ed-kinds', role: 'radiogroup', 'aria-label': t('what') }, KINDS.map(tile));
  const grid = h('i', { class: 'ed-blank' }), squares = h('small'), sizes = h('div', { class: 'ed-sizes' }), begins = h('div', { class: 'ed-shapes', role: 'group', 'aria-label': t('startWith') },
    h('div', { class: 'ed-empty' }, h('button', { type: 'button', class: 'ed-shape', 'data-focus': 'start:empty', onclick: () => plainly(emptySource(kind, size, size)) }, h('span', { class: 'ed-shape-pic' }, grid), h('span', {}, h('b', {}, t('shape.empty')), ' ', squares)), sizes));
  const some = h('span', { class: 'ed-way-pic' }), signs = { companion: some, picture: h('span', { class: 'ed-way-pic' }, icon('picture')) };
  const wayTile = way => h('button', { type: 'button', class: 'ed-from', 'data-focus': `start:from:${way}`, onclick: () => open(way, { state: left[way] }) }, signs[way],
    h('span', { class: 'ed-from-words' }, h('b', {}, t(`from.${way}`)), h('small', {}, t(`from.${way}Sub`))));
  const others = ways.length ? h('div', { class: 'ed-with' }, h('h2', {}, t('orWith')), h('div', { class: 'ed-froms', role: 'group', 'aria-label': t('orWith') }, ways.map(wayTile))) : null;
  const first = h('section', { class: 'card' }, h('h1', {}, t('what')), tiles, h('div', { class: 'ed-with' }, h('h2', {}, t('startWith')), begins), others);
  const el = h('div', { class: 'ed-start' }, first);
  function mark() {
    for (const one of tiles.children) { const isOn = one.dataset.kind === kind; one.classList.toggle('on', isOn); one.setAttribute('aria-checked', String(isOn)); one.tabIndex = isOn ? 0 : -1; }
    const fitting = shapes.filter(({ source }) => source.kind === kind), sprites = fitting.map(({ design }) => drawn(design)), k = fitScale(sprites, SHAPE, SHAPE, 4);
    for (const one of begins.querySelectorAll('[data-shape]')) one.remove();
    begins.append(...fitting.map(({ id, source }, i) => h('button', { type: 'button', class: 'ed-shape', 'data-kind': kind, 'data-shape': id, 'data-focus': `start:shape:${id}`, onclick: () => plainly(source) },
      h('span', { class: 'ed-shape-pic' }, picture(sprites[i], k)), h('b', {}, t(`shape.${id}`)))));
    blank();
  }
  function blank() {
    const had = sizes.contains(el.getRootNode().activeElement);
    grid.style.setProperty('--n', size);
    squares.textContent = t('sizeOf', { w: size, h: size });
    sizes.replaceChildren(seg({ label: t('howBig'), focus: 'start:size', value: size, options: SIZES.map(n => [n, String(n), t('sizeOf', { w: n, h: n })]), onPick: n => { size = n; blank(); } }));
    if (had) sizes.querySelector('.on').focus();
  }
  tiles.addEventListener('keydown', e => {
    const step = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key];
    if (!step) return;
    e.preventDefault();
    kind = KINDS[(KINDS.indexOf(kind) + step + KINDS.length) % KINDS.length];
    mark();
    focus();
  });

  // ---------- the pages of the two other ways ----------
  // state: as it was left before; file: a picture that is there already, which takes the place of the one in `state` once it's open;
  // others: the files that came with it.
  function open(way, { state = null, file = null, others = [] } = {}) {
    page?.on.destroy();
    const heading = h('h1', {}, t(way === 'companion' ? 'ours.which' : 'picture.which')), title = text => { if (heading.textContent !== text) heading.textContent = text; };
    const on = WAYS[way]({ t, title, state, file, others, onSkin, kind: () => kind, onStart(source, about) { begunFrom.set(parent, { way, state: on.state() }); begin(source, about, way); } });
    page = { way, on, el: h('section', { class: `card ed-way ed-way-${way}`, 'aria-label': t(`from.${way}`) },
      h('header', { class: 'ed-way-head' }, h('button', { type: 'button', class: 'btn quiet ed-back', 'data-focus': 'start:back', onclick: back }, icon('back'), h('span', {}, t('back'))), heading), on.element) };
    el.classList.add('ed-at-way');
    el.replaceChildren(page.el);
    on.shown?.();
    on.focus();
  }
  // To the first question, where all that was chosen still is. So is what was chosen on the page, when it's opened again.
  function back() {
    const { way, on } = page;
    left[way] = on.state();
    on.destroy();
    page = null;
    el.classList.remove('ed-at-way');
    el.replaceChildren(first);
    first.querySelector(`[data-focus="start:from:${way}"]`)?.focus();
  }
  // (For a host that doesn't ask with GO_BACK. The menu does, as the keyboard's focus can also be outside of this element.)
  el.addEventListener('keydown', e => {
    if (e.key !== 'Escape' || !page || e.defaultPrevented || e.isComposing) return;
    e.preventDefault(); e.stopPropagation();
    if (!e.repeat) back();
  });
  el.addEventListener(OPEN_PICTURE, e => open('picture', { file: e.detail }));
  el.addEventListener(GO_BACK, e => { if (page) { e.preventDefault(); back(); } });
  el.addEventListener(DROPPED, e => {
    const { files, otherwise } = e.detail, [file, others] = oneOf(files);
    if (!file?.type.startsWith('image/') || !ways.includes('picture') || (page && page.way !== 'picture')) return;
    e.preventDefault();
    if (page) { page.on.take(file, others); return; }
    isSkin(file).then(is => { if (is) otherwise(); else if (!gone) open('picture', { state: left.picture, file, others }); });
  });

  const focus = () => { if (page) page.on.focus(); else [...tiles.children].find(one => one.dataset.kind === kind).focus(); };
  mark();
  parent.append(el);
  const unstyle = addStyles(parent, WAYS_CSS), before = begunFrom.get(parent);
  begunFrom.delete(parent);
  if (before && ways.includes(before.way)) open(before.way, before);
  // The words are enough until the pictures are there, and an empty grid if the shapes can't be had.
  loadDesigns([...Object.values(LIKE), ...ways.includes('companion') ? SOME : []], { abilities: false }).then(designs => {
    if (gone) return;
    const all = KINDS.map(one => drawn(designs[LIKE[one]])), k = fitScale(all, BOX, BOX, 8);
    KINDS.forEach((one, i) => pictures[one].replaceChildren(picture(all[i], k)));
    if (!ways.includes('companion')) return;
    const few = SOME.map(id => drawn(designs[id]));
    some.replaceChildren(...few.map(one => picture(one, fitScale(few, SMALL, SMALL, 3))));
  }).catch(() => {});
  loadShapes().then(all => { if (!gone) { shapes = all; mark(); } }).catch(error => console.error(error));
  return { element: el, focus, destroy() { gone = true; page?.on.destroy(); unstyle(); el.remove(); } };
}
