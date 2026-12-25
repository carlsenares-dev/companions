// Undo for what was just done: a button beside the one that made a change of many things at once, or in the place
// of something that was deleted. It stays for a few seconds, and screen readers hear of it.
import { t } from './strings.js';
import { h, icon } from './dom.js';

const STAYS = 10000;   // ms; longer while the pointer or the keyboard's focus is on it
const NEXT = 'undo';   // the key (data-focus) of the one that goes at the next change

// container: the menu; redraw(): draws the page again (its buttons ask for theirs with `beside`).
export function createUndo({ container, redraw }) {
  const offers = new Map();   // from -> { key, back, timer }
  const said = h('div', { class: 'said', role: 'status' });
  container.append(said);
  const say = text => said.replaceChildren(h('span', {}, text));   // (a new element, so the same words are read again)
  const find = key => container.querySelector(`[data-focus="${CSS.escape(key)}"]`);
  const focused = key => { const button = find(key); return button !== null && button === container.getRootNode().activeElement; };

  // The keyboard's focus goes back to the button that made the change.
  function end(from) {
    const offer = offers.get(from);
    if (!offer) return;
    clearTimeout(offer.timer);
    if (focused(offer.key)) find(from)?.focus({ preventScroll: true });
    offers.delete(from);
    redraw();
  }
  function wait(from) {
    const offer = offers.get(from);
    offer.timer = setTimeout(() => (focused(offer.key) || find(offer.key)?.matches(':hover') ? wait(from) : end(from)), STAYS);
  }
  // At the next change.
  function clear() {
    for (const [from, { key }] of [...offers]) if (key === NEXT) end(from);
  }
  function offered(...keys) {
    const from = keys.find(key => offers.has(key));
    if (from === undefined) return null;
    const { key, back } = offers.get(from);
    return { key, does: back && (() => {
      end(from);
      Promise.resolve(back()).then(done => { if (done) say(t('undone')); }, e => console.error(e));
    }) };
  }
  return {
    say,                         // (for whatever else has to be heard)
    clear,
    drop: end,                   // (from): what it would bring back isn't wanted any more
    // After a change: `from` is the key (data-focus) of the button that made it, `what` says what it
    // did, back() puts things as they were, or returns false when it can't any more (or promises to).
    // There is one at a time, until the next change. One with a `key` of its own has its own place and only goes
    // with its time, whatever else changes or can be undone. Without a back() (null) there is no button in that place
    // any more, only what it says.
    offer(from, what, back, { key = NEXT } = {}) {
      if (key === NEXT) clear();
      end(from);
      offers.set(from, { key, back });
      wait(from);
      say(back ? t('undoReady', { what }) : what);
      redraw();
    },
    // What there is to undo for whoever draws one of these buttons, { key, does }; null while there is nothing of theirs. does: null when
    // there is only the place, without a button.
    offered,
    // The button itself.
    beside(...keys) {
      const one = offered(...keys);
      if (!one) return null;
      return one.does ? h('button', { type: 'button', class: 'undo', 'data-focus': one.key, onclick: one.does }, icon('undo'), t('undo')) : h('span');
    },
    destroy: () => { for (const { timer } of offers.values()) clearTimeout(timer); },
  };
}
