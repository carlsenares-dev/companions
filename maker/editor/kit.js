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

// Gives an element new children. A button nothing is different about stays the element it is: somebody may be pressing it
// right now (the press ended what was open, or took the keyboard from the name, and so this is drawn), or the Tab key is
// on its way to it. So whatever a button does has to go by what it shows. What had the keyboard's focus has it again if
// it's still there (by data-focus); otherwise the editor itself gets it, so that its keys go on working.
export function redraw(element, ...children) {
  const on = element.getRootNode().activeElement, key = element.contains(on) ? on.dataset.focus : null;
  const had = [...element.children].filter(one => one.matches('button') || one.querySelector('button'));
  const now = children.flat(Infinity).filter(Boolean).map(one => {
    const at = had.findIndex(old => old.isEqualNode(one));
    return at < 0 ? one : had.splice(0, at + 1).at(-1);        // (in their order, so none of them has to move)
  });
  for (const one of [...element.childNodes]) if (!now.includes(one)) one.remove();
  now.forEach((one, i) => { if (element.childNodes[i] !== one) element.insertBefore(one, element.childNodes[i] ?? null); });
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
// A field in which the first click takes all there is, so that something else can be typed: it's full, and nothing goes in beside the caret.
export function takesAll(field) {
  let entered = false;                                         // whether the click that comes now is the one that went into it
  field.addEventListener('focus', () => { entered = true; });
  field.addEventListener('click', () => { if (entered && field.selectionStart === field.selectionEnd) field.select(); entered = false; });
  return field;
}
// Does something when the keyboard leaves a field. If a press is what takes it away, that waits until the press is over, and comes right before its
// click: whatever it changes is drawn at once, and a button that is taken off the page between press and release, or isn't under the pointer any
// more, gets no click. (The grid takes the keyboard by itself, before it begins a stroke. Then it's done at once.)
export function onLeave(field, does) {
  const page = field.ownerDocument;
  let isDown = false, isLeft = false;                          // isLeft: the keyboard is gone, and the press isn't over
  function over() {
    isDown = false;
    if (!isLeft) return;
    isLeft = false;
    hear(false); does();
  }
  // (Let go somewhere else than it began a press has no click, and after a menu of the system or a scroll bar nobody says that it was let go.)
  const HEARD = { mousedown() { over(); if (field.isConnected) isDown = true; else hear(false); }, click: over, mouseup() { setTimeout(over); }, mousemove(e) { if (isLeft && !e.buttons) over(); } };
  function hear(on) { for (const [type, heard] of Object.entries(HEARD)) if (on) page.addEventListener(type, heard, true); else page.removeEventListener(type, heard, true); }
  field.addEventListener('focusin', () => { isLeft = false; hear(true); });
  field.addEventListener('blur', () => { if (isDown) { isLeft = true; return; } hear(false); does(); });
}
export { h, icon };
