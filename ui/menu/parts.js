// What the pages are made of: icons, switches, check marks, buttons, a value with its menu, a quiet group with its rows, a slider.
// Each gives a tree (tree.js). `focus` is a control's key: the keyboard's focus finds it again by that, and tests do, too; it is its
// key among its neighbors as well.
import { opensOthers } from '../../engine/from-others.js';
import { h } from './tree.js';
import { ICONS } from './icons.js';
import { continuesPress, radioKeys } from '../dom.js';
import { t } from '../strings.js';
import { foundWords } from '../search.js';

const cls = (...names) => names.filter(Boolean).join(' ');
export const icon = (which, more = '') => h('span', { class: cls('ic', more), 'aria-hidden': 'true', svg: `<svg viewBox="0 0 16 16" focusable="false">${ICONS[which]}</svg>` });

// Locked: it can't be changed here, and why (a click says that, too: menu.js).
const lock = (locked, title = null) => ({ title: locked ?? title, 'aria-disabled': locked ? 'true' : null });
// on: true, false, or 'some' (some of them do). A click on some switches all of them on. label: what it switches, the same on and off; what a click does is the title.
export const sw = ({ focus, key = focus, on, label, toggle, locked = null, title = null, tabindex = null }) => h('button', { key, 'data-focus': focus, type: 'button', role: 'switch', 'aria-checked': on === 'some' ? 'mixed' : String(!!on), 'aria-label': label,
  ...lock(locked, title), tabindex, class: cls('sw', on === 'some' ? 'some' : on && 'on', locked && 'locked'), onclick: event => { event.stopPropagation(); if (!locked) toggle(on !== true); } }, h('span'));
// One of several that can be on at the same time (a check mark), or the one of a few that counts (`one`: a round one). For lists of the
// same kind of thing; a switch is for the few that matter.
export const check = ({ focus, key = focus, on, label, toggle, one = false, locked = null, tabindex = null }) => h('button', { key, 'data-focus': focus, type: 'button', role: one ? 'radio' : 'checkbox', 'aria-checked': String(!!on), 'aria-label': label, tabindex,
  ...lock(locked), class: cls('check', one && 'round', on && 'on', locked && 'locked'), onclick: event => { event.stopPropagation(); if (!locked && !(one && on)) toggle(!on); } }, h('span', {}, on && !one ? icon('check') : null));

// text: a text or a list of an icon and a text. kind: 'primary', 'small', 'new', 'quiet'.
export const btn = (text, onclick, { focus, key = focus, kind = '', locked = null, ...more } = {}) => h('button', { type: 'button', key, 'data-focus': focus, ...lock(locked), ...more, class: cls('btn', kind, locked && 'locked'), onclick: locked ? null : onclick }, text);
// Only the buttons of an inline confirmation need to remember when it appeared.
export function answerButton(text, press, options, since) {
  if (since == null) return btn(text, press, options);
  return btn(text, event => { if (!continuesPress(event, since)) press?.(event); },
    { ...options, onkeydown: event => continuesPress(event, since) });
}
export const link = (text, onclick, { focus, key = focus, kind = '', ...more } = {}) => h('button', { type: 'button', key, 'data-focus': focus, ...more, class: cls('link', kind), onclick }, text);

// ---------- small menus ----------
// One is open at a time. It lies over everything, beside its button (menu.js), so it's handed to `does.lay` and isn't drawn here.
const opener = (does, key) => {
  const open = does.place.pop === key;
  return { open, props: { type: 'button', key, 'data-focus': key, 'aria-haspopup': 'menu', 'aria-expanded': String(open), onclick: () => does.pop(open ? null : key),
    onkeydown: event => { if (!open && (event.key === 'ArrowDown' || event.key === 'ArrowUp')) { event.preventDefault(); does.pop(key); } } } };
};
const pop = (does, key, label, words, items) => does.lay(h('div', { class: cls('pop', words && 'words'), key: `pop ${key}`, role: 'menu', 'aria-label': label, 'data-opener': key }, items));

// A value: the button says what is set, its menu in a few words what each choice means.
// options: [value, its name, a few words, the language of its name if that isn't the menu's], and null for a line between them.
export function value(does, { focus, label, options, now, pick, repick = false }) {
  const mine = options.find(option => option && option[0] === now), { open, props } = opener(does, focus);
  if (open) pop(does, focus, label, options.some(option => option?.[2]), options.map((option, i) => (option === null ? h('hr', { key: `line ${i}` }) : h('button', { type: 'button', key: String(option[0]), role: 'menuitemradio',
    'aria-checked': String(option === mine), tabindex: '-1', class: option === mine ? 'on' : null, onclick: () => { does.pop(null); if (repick || option !== mine) pick(option[0]); } },
  option === mine ? icon('check') : h('i'), h('b', { lang: option[3] }, option[1]), option[2] ? h('span', {}, option[2]) : null))));
  return h('button', { ...props, class: 'value', 'aria-label': `${label}: ${mine?.[1] ?? ''}` }, h('span', { lang: mine?.[3] }, mine?.[1] ?? ''), icon('choose'));
}
// A few choices that all stand there, the one that counts filled. For two, or three short ones; more of them, or with words to each, are a value with its menu.
// options: [value, its name, a few words for the pointer]. The arrow keys go to the next one and choose it.
export const seg = ({ focus, label, options, now, pick, repick = false }) => {
  const at = Math.max(0, options.findIndex(([value]) => value === now));
  return h('div', { class: 'seg', key: focus, role: 'radiogroup', 'aria-label': label, onkeydown: radioKeys }, options.map(([value, name, says = null], i) => h('button', { type: 'button', key: String(value), 'data-focus': `${focus}:${value}`, role: 'radio',
    'aria-checked': String(value === now), tabindex: i === at ? '0' : '-1', title: says, class: value === now ? 'on' : null, onclick: () => { if (repick || value !== now) pick(value); } }, name)));
};
// Three dots with what else can be done with one thing. items: [its name, what it does (byKey), why it can't be done now, if so, and a few
// words there are to know before it's clicked, if any], null for a line.
export function more(does, { focus, label, items, button }) {
  const { open, props } = opener(does, focus);
  if (open) pop(does, focus, label, false, items.map((item, i) => {
    if (!item) return h('hr', { key: `line ${i}` });
    const [name, press, locked, hint] = item, id = `menu-item-hint-${i}`;
    return h('button', { type: 'button', key: name, role: 'menuitem', tabindex: '-1', ...lock(locked), ...(hint && { 'aria-label': name, 'aria-describedby': id }),
      onclick: event => { does.pop(null); if (!locked) press(event.detail === 0); } }, h('i'), h('b', {}, name), hint ? h('small', { id }, hint) : null);
  }));
  if (button) return button(props);
  return h('button', { ...props, class: 'dots', 'aria-label': label }, icon('more'));
}
// The same file in Yours and on Moves. offersFile(can): whether it's offered there, not as long as nobody could open it (engine/from-others.js).
export const offersFile = can => !!can.save && opensOthers();
export function saveItem(does, { does: can, noFile = null, canSave = true, isUnfinished, isChanged, goesWithout }) {
  const hint = noFile || !canSave ? null : [t('made.saveHolds'), (isUnfinished || isChanged || goesWithout) && t('made.saveWithout')].filter(Boolean).join(' ');
  return [t('made.saveFile'), () => can.save(does.say), noFile, hint];
}

// ---------- a quiet group ----------
// A small heading, and under it a box with a row for each thing: its name at the left, what is set at the right.
export const group = (title, ...rows) => h('section', { key: title, class: 'part', 'data-part': title }, h('h2', {}, title), h('div', { class: 'box' }, rows));
// The few words in a row belong to its buttons too. Focus keys are unique on the page, even when two rows say the same thing.
export const hinted = (props, ...children) => described(h('div', props, children));
export function described(row) {
  const buttons = [], hints = [];
  function collect(node) {
    if (node.tag === 'button' && node.props['data-focus']) buttons.push(node.props);
    if (node.tag === 'small' && node.children.length) hints.push(node);
    for (const child of node.children ?? []) collect(child);
  }
  collect(row);
  if (!buttons.length) return row;
  const focus = encodeURIComponent(buttons[0]['data-focus']);
  hints.forEach((hint, i) => { hint.props.id = `menu-hint-${i}-${focus}`; });
  for (const button of buttons) {
    const ids = hints.filter(hint => !button['aria-label']?.includes(hint.children.join(''))).map(hint => hint.props.id);
    const why = button['aria-disabled'] === 'true' && button.title;
    if (why && !hints.some(hint => hint.children.join('') === why)) {
      const id = `menu-lock-${encodeURIComponent(button['data-focus'])}`;
      row.children.push(h('span', { key: id, id, hidden: true }, why));
      ids.push(id);
    }
    if (ids.length) button['aria-describedby'] = ids.join(' ');
  }
  return row;
}
// orElse: for a row that is only there for a while, the key of who has the focus afterwards (ui/focus.js).
export const line = (name, control, { key = typeof name === 'string' ? name : undefined, kind = '', orElse = null } = {}) => hinted({ class: cls('line', kind), key, 'data-line': key, 'data-else': orElse }, typeof name === 'string' ? h('span', { class: 'name' }, name) : name, control);
// A row that leads to a page of its own, and says in a few words how things stand there.
export const way = (name, says, onclick, { focus }) => h('button', { type: 'button', key: focus, 'data-focus': focus, class: 'line way', onclick }, h('span', { class: 'name' }, name, h('small', {}, says)), icon('open'));
// The head of what can be opened and closed (does.place.isOpen). says: how things stand in it, while it's closed.
export const fold = (does, { focus, title, says = null, kind = 'grouprow', onclick = () => does.fold(focus) }) => {
  const open = does.place.isOpen(focus);
  return h('button', { type: 'button', key: focus, 'data-focus': focus, class: kind, 'aria-expanded': String(open), onclick }, icon('open', open ? 'down' : ''),
    kind === 'fold' ? [h('b', {}, title), says && !open ? h('small', {}, says) : null] : [h('span', { class: 'name' }, title), h('span', { class: 'what' }, open ? '' : says)]);
};

// How large: a slider between a small square and a large one, through these steps. pick(step) comes for every step it passes; say so to
// does.set and does.change with `pull`, and one pull is one Undo. mark: { at, text, pick }, a step with a name: a click on it goes there.
export const slider = ({ focus, label, steps, value: now, says = String, pick, mark = null }) => {
  const at = step => steps.reduce((best, one, i) => (Math.abs(one - step) <= Math.abs(steps[best] - step) ? i : best), 0), part = step => at(step) / (steps.length - 1);
  return h('div', { class: cls('slider', mark && 'marked'), key: focus, 'data-size': '' }, h('i', { class: 'little-one' }),
    h('span', { class: 'track', style: { '--at': part(now) } }, h('span', { class: 'ticks' }, steps.map((step, i) => h('i', { key: String(i), class: mark && at(mark.at) === i ? 'at-mark' : null }))),
      h('input', { type: 'range', 'data-focus': focus, min: '0', max: String(steps.length - 1), step: '1', value: String(at(now)), 'aria-label': label, 'aria-valuetext': says(steps[at(now)]), oninput: event => pick(steps[Number(event.currentTarget.value)]) }),
      mark ? h('button', { type: 'button', class: cls('at', at(now) === at(mark.at) && 'here'), style: { '--mark': part(mark.at) }, 'aria-pressed': String(at(now) === at(mark.at)), onclick: () => mark.pick() }, mark.text) : null), h('i', { class: 'large-one' }));
};

// A search: whatever is typed goes to find(text), and the cross or Escape empties it. On a page that has one in its head, letters go into
// it wherever the keyboard's focus is (menu.js). end(): Escape closes a temporary search, as does the cross once it's empty.
// go(): what Enter does.
export function search(does, { value: text, count, find, end = null, go = null }) {
  does.typing?.show(text, () => foundWords(count));
  const wipe = text ? () => { does.goTo('find'); find(''); } : end, label = t(text ? 'frame.clear' : 'close');
  return h('label', { class: 'search', key: 'search' }, icon('search'),
    h('input', { type: 'text', key: 'find', 'data-focus': 'find', placeholder: t('frame.search'), 'aria-label': t('frame.search'), value: text, spellcheck: 'false', autocomplete: 'off', enterkeyhint: 'search', oninput: event => find(event.currentTarget.value),
      onkeydown: event => {
        if (event.isComposing) return;
        if (event.key === 'Enter') go?.();
        if (event.key !== 'Escape' || !(text || end)) return;
        event.preventDefault(); event.stopPropagation();
        if (end) end(); else find('');
      } }),
    wipe ? h('button', { type: 'button', key: 'clear', 'data-focus': 'clear', class: 'wipe', 'aria-label': label, title: label, onclick: wipe }, icon('away')) : null);
}

// In the place of what is searched for when nobody is found: that, and all of them again. everybody: what the page turns to then (does.turn).
export const nobody = (does, everybody = { query: '' }) => h('div', { class: 'nobody', key: 'nobody' }, h('p', {}, t('add.none')), btn(t('showAll'), () => { does.goTo('find'); does.turn(everybody); }, { focus: 'showAll' }));

// Choices beside each other, one stop for the Tab key: the chosen one, else the first. The arrow keys, Home and End move along it
// (does.along), Enter or Space picks. choices: trees of buttons; isOn: the place of the chosen one, or -1.
export const beside = (does, props, choices, isOn = -1) => h('div', { ...props, onkeydown: does.along }, choices.map((choice, i) => ({ ...choice, props: { ...choice.props, tabindex: i === Math.max(0, isOn) ? '0' : '-1' } })));

// A line that says what is the matter, with the buttons that help: { text, bold, buttons: [{ focus, text, label, sign, kind, does(byKey) }] }
export const note = ({ key = 'note', text, bold = null, buttons = [] }) => h('div', { class: 'note', key }, h('p', {}, bold ? h('b', {}, bold) : null, bold && text ? ` ${text}` : text),
  buttons.length ? h('div', { class: 'note-does' }, buttons.map(({ focus, text: says, label = null, sign = null, kind = '', does }) => btn([sign ? icon(sign) : null, says], event => does(event.detail === 0), { focus, kind, 'aria-label': label }))) : null);

// Small signs beside a name, each with its words.
export const sign = (which, says) => h('span', { key: which, class: `sign-${which}`, role: 'img', 'aria-label': says, title: says }, icon(which));
export const done = (text, focus) => h('span', { class: 'done', key: focus, 'data-focus': focus, tabindex: '-1' }, icon('check'), text);
export const back = does => h('button', { type: 'button', key: 'back', class: 'back', 'data-focus': 'back', onclick: does.back }, icon('back'), t('editor.back'));
