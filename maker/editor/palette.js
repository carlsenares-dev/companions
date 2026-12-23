// The row of colors under the grid: a plus for a new one, those of the drawing and the ones somebody mixed, then the
// starter palette. Each keeps its place: one of the starter palette stays there once it's drawn with, a new one comes
// last before them, and one that is changed stays where it was. The chosen one has a ring; a click on that one opens it
// for changing.
import { oneStop } from '../../ui/dom.js';
import { keepPlaces, STARTER } from './colors.js';
import { colorName, h, icon, redraw } from './kit.js';

// on: { choose(color), open(color), add() }
export function createPalette(parent, { t, on }) {
  const row = h('div', { class: 'ed-colors', role: 'group', 'aria-label': t('colors') }), words = h('p', { class: 'ed-words', role: 'status', hidden: true });
  parent.append(row, words);
  oneStop(row);                                                // (one stop for the Tab key, the arrows go along it)
  const places = keepPlaces();
  let drawn = '', was = null;
  // Where all of them are in one row, a wheel moves along it.
  row.addEventListener('wheel', e => {
    if (e.deltaX || row.scrollWidth <= row.clientWidth) return;
    row.scrollLeft += e.deltaY * (getComputedStyle(row).direction === 'rtl' ? -1 : 1);
    e.preventDefault();
  }, { passive: false });

  const swatch = ([letter, color], chosen) => {
    const on1 = color === chosen, name = colorName(t, color);
    return h('button', { type: 'button', class: 'ed-color' + (on1 ? ' on' : ''), 'data-focus': `color:${letter ?? color}`, 'data-color': color, 'aria-pressed': String(on1),
      'aria-label': on1 ? t('again', { color: name }) : name, title: on1 ? t('again', { color: name }) : name, onclick: () => (on1 ? on.open(color) : on.choose(color)) },
    h('i', { style: { backgroundColor: color } }));
  };
  // The chosen one into view, when there are more than fit. (Only the row moves, never what is around it.)
  function reveal() {
    const on1 = row.querySelector('.on');
    if (!on1) return;
    const a = row.getBoundingClientRect(), b = on1.getBoundingClientRect(), plus = b.width;
    if (b.left < a.left + plus || b.right > a.right - plus) row.scrollLeft += b.left - a.left - (a.width - b.width) / 2;
    if (b.top < a.top || b.bottom > a.bottom) row.scrollTop += b.top - a.top - (a.height - b.height) / 2;
  }
  return {
    // own: [[letter, color]] of the drawing, mixed: colors somebody made that aren't in it.
    show({ own, mixed, chosen, open }) {
      const key = JSON.stringify([own, mixed, chosen, open]);
      if (key === drawn) return;
      drawn = key;
      own = own.map(([letter, color]) => [letter, color.toLowerCase()]);
      const front = places(own, mixed), letters = new Map(own.map(([letter, color]) => [color, letter])), swatches = colors => colors.map(color => swatch([letters.get(color), color], chosen));
      const at = row.scrollLeft;
      redraw(row, h('button', { type: 'button', class: 'ed-color ed-plus', 'data-focus': 'color:+', 'aria-label': t('newColor'), title: t('newColor'), 'aria-expanded': String(!!open), onclick: () => on.add() }, icon('plus')),
        swatches(front), front.length ? h('span', { class: 'ed-gap', 'aria-hidden': 'true' }) : null, swatches(STARTER));
      const all = [...row.children].filter(el => el.tagName === 'BUTTON'), focused = all.find(el => el === row.getRootNode().activeElement);
      for (const one of all) one.tabIndex = one === (focused ?? row.querySelector('.on') ?? all[0]) ? 0 : -1;
      row.scrollLeft = at;
      const now = `${chosen} ${front.length}`;                 // (one more in front moves the others along)
      if (now !== was) reveal();
      was = now;
    },
    say(text) { words.textContent = text ?? ''; words.hidden = !text; },
  };
}
