// The buttons for a page's sections, at its top while it scrolls. A press goes to a section, and the
// one being read is marked (panel.js: jump, spy). A section is the element with its key as
// data-section.
import { t } from './strings.js';
import { h } from './dom.js';

// sections: [{ key, title, n, m }], n of its m switches being on where it has any. (A screen reader
// hears that in words: "Getting around, 3 of 6 on".)
export function sectionButtons(sections, jump) {
  return h('nav', { class: 'index', 'aria-label': t('sections') }, h('div', { class: 'index-in' }, sections.map(({ key, title, n, m }) =>
    h('button', { type: 'button', 'data-key': key, 'data-focus': `index:${key}`, onclick: () => jump(key),
      'aria-label': m ? `${title}, ${t('countOn', { n, m })}` : null }, title, m ? h('span', { class: 'n' }, `${n}/${m}`) : null))));
}
