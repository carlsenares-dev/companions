// How large a companion is beside the others, and when the others are to be seen for it: only as long as somebody is at the slider. The
// pointer is on it or pulls it, or the keyboard is in it. Going on to a skin takes them away again, also when the keyboard is still there.
//
// What is so is worked out anew at every step and never waits for the slider's `change`: that doesn't come when somebody pulls it and lets
// go where it began.
import { sizeName, companionName } from '../../content.js';
import { settingsOf } from '../../../engine/settings.js';
import { t } from '../../strings.js';
import { line, slider } from '../parts.js';
import { h } from '../tree.js';

const STEPS = [-2, -1, 0, 1, 2], CROSSES = 90;         // ms: a pointer that only crosses the slider shows nobody

const at = place => place.here('size', () => ({
  isShown: false, isOn: false, pull: null, isTyped: false, soon: 0,
  end() { clearTimeout(this.soon); this.pull?.abort(); },
}));
export const isAtSize = place => at(place).isShown;
// Somebody has gone on to something else. Gives whether the others were to be seen until now.
export function leaveSize(place) {
  const now = at(place), { isShown } = now;
  now.end();
  Object.assign(now, { isShown: false, isOn: false, pull: null, isTyped: false });
  return isShown;
}
function settle(now, does) {
  const isThere = !!now.pull || now.isOn || now.isTyped;
  clearTimeout(now.soon);
  if (isThere === now.isShown) return;
  const show = () => { now.isShown = isThere; does.redraw(); };
  if (isThere && now.isOn && !now.pull && !now.isTyped) now.soon = setTimeout(show, CROSSES); else show();
}

// Who stands beside it: those on the screen, two on each side, and where nobody is there, two that everybody knows.
export function besides(id, does) {
  const others = [...new Set([...does.onScreen(), 'chrome', 'bit'])].filter(one => one !== id && does.runtime.inspect.all[one]).slice(0, 4);
  return [...others.slice(0, 2), id, ...others.slice(2)];
}

export function size(place, does, me) {
  const { id } = me.design, now = at(place), set = to => does.set(id, { size: to }, t('size'), { pull: 'size' }), all = slider({ focus: 'size', label: `${companionName(me.design)}: ${t('size')}`, steps: STEPS, value: settingsOf(me).size, says: sizeName, pick: set,
    mark: { at: 0, text: t('looks.sameSize'), pick: () => does.set(id, { size: 0 }, t('size')) } });
  const change = how => { Object.assign(now, how); settle(now, does); };
  // (Let go of, the pointer can be anywhere by then, also outside the window.)
  function pulls(event) {
    if (!event.target.matches('input')) return;
    const slide = event.currentTarget, page = slide.ownerDocument.defaultView, over = new AbortController(), on = (type, does) => page.addEventListener(type, does, { capture: true, signal: over.signal });
    function end(event) {
      over.abort();
      const isOn = event.type === 'pointerup' && slide.isConnected && slide.contains(slide.getRootNode().elementFromPoint(event.clientX, event.clientY));
      change({ pull: null, isOn });
    }
    for (const type of ['pointerup', 'pointercancel']) on(type, end);
    on('blur', event => { if (event.target === page) end(event); });
    now.pull?.abort();
    change({ pull: over, isTyped: false });
  }
  return h('section', { class: 'part', key: 'size', 'data-part': 'size' }, h('div', { class: 'box' }, line(t('size'), { ...all, props: { ...all.props,
    onpointerenter: () => change({ isOn: true }), onpointerleave: () => change({ isOn: false }), onpointerdown: pulls,
    onfocusin: event => { if (event.target.matches(':focus-visible')) change({ isTyped: true }); }, onfocusout: () => change({ isTyped: false }), onkeydown: () => change({ isTyped: true }) } }, { key: 'size' })));
}
