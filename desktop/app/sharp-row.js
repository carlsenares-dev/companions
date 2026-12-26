// The switch "Extra sharp" and what it costs, for App settings: all of it is here, so it can stand anywhere. What the
// overlays do with it: sharp.js. `store`: the app's settings (store.js); `changed()`: after a click, to draw it again.
import { h, hint, labeledSwitch } from '../ui/dom.js';
import { t } from '../ui/strings.js';

export function sharpRow({ store, changed }) {
  const on = store.extraSharp();
  return h('div', { class: 'place' },
    labeledSwitch({ on, text: t('extraSharp'), title: t(on ? 'extraSharpOn' : 'extraSharpOff'), focus: 'extraSharp', onToggle: wanted => { store.setExtraSharp(wanted); changed(); } }),
    hint(t('extraSharpCosts'), 'cost'));
}
