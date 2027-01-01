// A question that somebody has to answer before anything else: a small window in the middle of the menu. What is behind it, a page or an open
// editor, is dimmed a little and can't be used meanwhile. It stays in the menu, also in a ShadowRoot on somebody else's page: the browser's own
// dialog would cover all of that page.
//
// The question is plain data. around.js gives the one that is there now (`asked`), or null; menu.js draws it over everything:
//   key            its own
//   asked, text    what is asked, and what helps to answer it
//   about          what it's about (the names of files), or null
//   box            { focus, text, on, does } one to tick, or null
//   buttons        [{ focus, text, kind, does }]
//   cancel         the focus key of the button that leaves everything as it was: it has the focus first, and Escape presses it
import { h } from './tree.js';
import { answerButton, check } from './parts.js';

// since: when it came. (Whoever still holds the key that led here, or clicks twice, hasn't answered it.)
export const questionTree = ({ key, asked, text, about = null, box = null, buttons }, since = null) => h('div', { class: 'ask', key, role: 'dialog', 'aria-modal': 'true', 'aria-label': asked,
  'aria-describedby': about ? 'ask-text ask-about' : 'ask-text', tabindex: '-1', 'data-focus': key },
  h('h2', { key: 'asked' }, asked), h('p', { key: 'text', id: 'ask-text' }, text), about ? h('p', { key: 'about', id: 'ask-about', class: 'ask-about', dir: 'auto', tabindex: '-1' }, about) : null,
  box ? h('label', { key: 'box', class: 'ask-box' }, check({ focus: box.focus, on: box.on, label: box.text, toggle: box.does }), h('span', {}, box.text)) : null,
  h('div', { class: 'ask-does', key: 'does' }, buttons.map(({ focus, text: words, kind, does }) => answerButton(words, does, { focus, kind }, since))));

// layer: its place, over everything else. behind(): what can't be used meanwhile. focus: ../focus.js.
//   ask.draw(question, draw)     in a drawing, before the focus is put back (focus.before). draw(layer, trees): as in tree.js
//   ask.settle(pressed)          at its end. pressed: the focus key of what was clicked last
export function createAsk({ layer, behind, focus }) {
  let now = null, since = 0;
  const cover = on => { for (const node of behind()) node.toggleAttribute('inert', on); };
  // What Tab goes through: the names as well when they have to be scrolled.
  const stops = () => [...layer.querySelectorAll('button, .ask-about')].filter(node => node.tagName === 'BUTTON' || node.scrollHeight > node.clientHeight);
  // (Nothing behind it hears of a key, nor what the host has around the menu: Escape would close that as well.)
  layer.addEventListener('keydown', event => {
    event.stopPropagation();
    if (!now || (event.key !== 'Escape' && event.key !== 'Tab')) return;
    event.preventDefault();
    if (event.key === 'Tab') {
      const all = stops(), at = all.indexOf(focus.focused()), to = event.shiftKey ? Math.max(at, 0) - 1 : at + 1;
      all.at(to % all.length).focus();
    } else if (!event.repeat && !event.isComposing) now.buttons.find(button => button.focus === now.cancel).does();
  });
  // (A click beside it would leave the keyboard nowhere.)
  layer.addEventListener('mousedown', event => { if (event.target === layer) event.preventDefault(); });
  return {
    get isOpen() { return !!now; },
    draw(question, draw) {
      if (question && question.key !== now?.key) since = Date.now();
      now = question;
      if (!now) { cover(false); focus.over(null); }
      return draw(layer, now ? [questionTree(now, since)] : []);
    },
    settle(pressed) {
      if (!now) return;
      cover(true);
      focus.over(now.cancel, pressed);
    },
  };
}
