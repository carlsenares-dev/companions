// What the editor's parts share: its texts, a part that is drawn again without losing the keyboard's place, buttons.
import { tr as translate } from '../../engine/i18n.js';
import { h } from '../../ui/dom.js';
import { STRINGS } from '../../ui/strings.js';
import { colorWord } from './colors.js';
import { icon } from './icons.js';

// Its texts are the menu's (ui/strings.js) under "editor.". tr: the host's own way to translate, if it has one.
export const textsWith = (tr = translate) => (key, vars) => tr(`menu.editor.${key}`, STRINGS[`editor.${key}`], vars);
// A color in a word or two: "light blue".
export function colorName(t, hex) {
  if (!hex) return t('nothing');
  const { word, tone } = colorWord(hex), color = t(`color.${word}`);
  return tone ? t(tone, { color }) : color;
}

// Gives an element new children. What had the keyboard's focus has it again if it's still there (by
// data-focus); otherwise the editor itself gets it, so that its keys go on working.
export function redraw(element, ...children) {
  const on = element.getRootNode().activeElement, key = element.contains(on) ? on.dataset.focus : null;
  element.replaceChildren(...children.flat(Infinity).filter(Boolean));
  if (!key) return;
  [...element.querySelectorAll('[data-focus]')].find(el => el.dataset.focus === key)?.focus({ preventScroll: true });
  if (!element.contains(element.getRootNode().activeElement)) element.closest('.companion-editor')?.focus({ preventScroll: true });
}

// A button. `why`: it can't be pressed now, and that is the reason; it can still be reached, so that it can say so.
export function button({ name, label, title = label, text, cls = 'btn', on, why = null, press, focus = name }) {
  const el = h('button', { type: 'button', class: cls, 'data-focus': focus, 'data-name': name, 'aria-label': text === label ? null : label, title: why || title,
    'aria-pressed': on === undefined ? null : String(on), 'aria-disabled': why ? 'true' : null, onclick: e => press(e, why) }, name && icon(name), text ? h('span', {}, text) : null);
  return el;
}
export { h, icon };
