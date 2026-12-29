// Another name is typed where the name stands. Enter keeps it, and so does whatever is clicked next; Escape leaves it as it was.
import { h } from './tree.js';

const state = place => place.still('naming', () => ({ id: null }));
export const isNamed = (place, id) => state(place).id === id;
// focus: the key its field has.
export function beginName({ place, does }, id, focus, rename = null) { Object.assign(state(place), { id, rename }); does.goTo(focus); }
// back: the key of what has the focus after Enter or Escape. label: for screen readers. rename(text).
export function nameField({ place, does }, { id, focus, back, name, label, rename }) {
  const now = state(place), end = (text, isBack) => {
    if (now.id !== id) return;
    now.id = null;
    if (text !== null) (now.rename ?? rename)(text);
    now.rename = null;
    if (isBack) does.goTo(back); else does.redraw();
  };
  return h('input', { type: 'text', key: 'naming', class: 'naming', 'data-focus': focus, value: name, 'aria-label': label, maxlength: '48', spellcheck: 'false', autocomplete: 'off', dir: 'auto',
    onfocus: event => event.currentTarget.select(), onblur: event => end(event.currentTarget.value, false),
    onkeydown: event => {
      if (event.isComposing || !['Enter', 'Escape'].includes(event.key)) return;
      event.preventDefault(); event.stopPropagation();
      end(event.key === 'Enter' ? event.currentTarget.value : null, true);
    } });
}
