// Undo for a change of many things at once: a button beside the one that made the change, for a few
// seconds or until the next change. There is one at a time, and screen readers hear of it.
import { t } from './strings.js';
import { h, icon } from './dom.js';

const STAYS = 10000;   // ms; longer while the pointer or the keyboard's focus is on it

// container: the menu; redraw(): draws the page again (its buttons ask for theirs with `beside`).
export function createUndo({ container, redraw }) {
  let last = null, timer = 0;   // last: { from, back }
  const said = h('div', { class: 'said', role: 'status' });
  container.append(said);
  const say = text => said.replaceChildren(h('span', {}, text));   // (a new element, so the same words are read again)
  const find = key => container.querySelector(`[data-focus="${CSS.escape(key)}"]`);
  const focused = () => { const button = find('undo'); return button !== null && button === container.getRootNode().activeElement; };

  // The keyboard's focus goes back to the button that made the change.
  function clear() {
    if (!last) return;
    clearTimeout(timer);
    if (focused()) find(last.from)?.focus({ preventScroll: true });
    last = null;
    redraw();
  }
  function wait() {
    timer = setTimeout(() => (focused() || find('undo')?.matches(':hover') ? wait() : clear()), STAYS);
  }
  return {
    clear,
    // After a change: `from` is the key (data-focus) of the button that made it, `what` says what it
    // did, back() puts things as they were, or returns false when it can't any more.
    offer(from, what, back) {
      clear();
      last = { from, back };
      wait();
      say(t('undoReady', { what }));
      redraw();
    },
    // The button, for whoever draws one of these buttons; null while there is nothing of theirs to undo.
    beside(...keys) {
      if (!keys.includes(last?.from)) return null;
      return h('button', { type: 'button', class: 'undo', 'data-focus': 'undo', onclick: () => {
        const { back } = last;
        clear();
        if (back()) say(t('undone'));
      } }, icon('undo'), t('undo'));
    },
    destroy: () => clearTimeout(timer),
  };
}
