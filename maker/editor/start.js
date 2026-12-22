// The first question about a new companion: what kind of body it has, with a picture of one of ours for each, and what
// to start with: an empty grid of some size, or a shape that already walks and blinks (../shapes.json). One press on
// that begins. Everything can be changed later.
import { loadDesigns } from '../../engine/designs.js';
import { makeCompanion } from '../../engine/companion.js';
import { seg } from '../../ui/dom.js';
import { fitScale, picture, sprite } from '../../ui/portrait.js';
import { build } from '../plans/free.js';
import { emptySource, KINDS } from '../source.js';
import { h } from './kit.js';

const SIZES = [12, 16, 24, 32], LIKE = { legs: 'clawd', noLegs: 'cactus', floats: 'jellyfish' }, BOX = 92, SHAPE = 84;
const SHAPES = new URL('../shapes.json', import.meta.url);

// The shapes in the order they are shown: { id, source (what a press begins with), design (what its picture shows) }.
export async function loadShapes() {
  const answer = await fetch(SHAPES);
  if (!answer.ok) throw new Error(`Could not load ${SHAPES} (${answer.status})`);
  return Object.entries(await answer.json()).map(([id, source]) => ({ id, source, design: build(source, { name: id }).design }));
}
const drawn = design => { const { look } = makeCompanion(design, 1); return sprite(design, look); };

// onStart(source): what it begins with. kind: the kind of body that is chosen at first.
export function createStart(parent, { t, onStart, kind = 'legs' }) {
  let size = 16, shapes = [], gone = false;
  const pictures = Object.fromEntries(KINDS.map(one => [one, h('span', { class: 'ed-kind-pic' })]));
  const tile = one => h('button', { type: 'button', role: 'radio', class: 'ed-kind', 'data-kind': one, 'data-focus': `start:${one}`, onclick: () => { kind = one; mark(); } },
    pictures[one], h('span', { class: 'ed-kind-words' }, h('b', {}, t(one)), h('small', {}, t(`${one}Sub`))));
  const tiles = h('div', { class: 'ed-kinds', role: 'radiogroup', 'aria-label': t('what') }, KINDS.map(tile));
  const grid = h('i', { class: 'ed-blank' }), squares = h('small'), sizes = h('div', { class: 'ed-sizes' }), begins = h('div', { class: 'ed-shapes', role: 'group', 'aria-label': t('startWith') },
    h('div', { class: 'ed-empty' }, h('button', { type: 'button', class: 'ed-shape', 'data-focus': 'start:empty', onclick: () => onStart(emptySource(kind, size, size)) }, h('span', { class: 'ed-shape-pic' }, grid), h('span', {}, h('b', {}, t('shape.empty')), ' ', squares)), sizes));
  const el = h('div', { class: 'ed-start' }, h('section', { class: 'card' }, h('h1', {}, t('what')), tiles, h('div', { class: 'ed-with' }, h('h2', {}, t('startWith')), begins)));
  function mark() {
    for (const one of tiles.children) { const isOn = one.dataset.kind === kind; one.classList.toggle('on', isOn); one.setAttribute('aria-checked', String(isOn)); one.tabIndex = isOn ? 0 : -1; }
    const fitting = shapes.filter(({ source }) => source.kind === kind), sprites = fitting.map(({ design }) => drawn(design)), k = fitScale(sprites, SHAPE, SHAPE, 4);
    for (const one of begins.querySelectorAll('[data-shape]')) one.remove();
    begins.append(...fitting.map(({ id, source }, i) => h('button', { type: 'button', class: 'ed-shape', 'data-kind': kind, 'data-shape': id, 'data-focus': `start:shape:${id}`, onclick: () => onStart(source) },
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
  const focus = () => [...tiles.children].find(one => one.dataset.kind === kind).focus();
  mark();
  parent.append(el);
  // The words are enough until the pictures are there, and an empty grid if the shapes can't be had.
  loadDesigns(Object.values(LIKE), { abilities: false }).then(designs => {
    if (gone) return;
    const all = KINDS.map(one => drawn(designs[LIKE[one]])), k = fitScale(all, BOX, BOX, 8);
    KINDS.forEach((one, i) => pictures[one].replaceChildren(picture(all[i], k)));
  }).catch(() => {});
  loadShapes().then(all => { if (!gone) { shapes = all; mark(); } }).catch(error => console.error(error));
  return { focus, destroy() { gone = true; el.remove(); } };
}
