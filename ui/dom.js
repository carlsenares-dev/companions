// Shared controls for the editor and menu.
// No inline style attributes in markup (a website's Content-Security-Policy may forbid them); an
// element's style set from code is fine.
import { svgFrom } from './svg.js';

// A button that just appeared must not take the second click of a double
// click, or a repeated Enter. A fresh keyboard press works immediately.
export function continuesPress(event, since) {
  if (event.type === 'keydown' ? event.key === 'Enter' && event.repeat : event.detail && Date.now() - since < 400) {
    event.preventDefault();
    event.stopPropagation();
    return true;
  }
  return false;
}

// An element: h('button', { class: 'show', onclick, 'aria-label': … }, child, …). `text` sets its
// text, `style` an object of style properties; other keys are attributes (true/false add or omit).
export function h(tag, props = {}, ...children) {
  const node = document.createElement(tag);
  for (const [key, value] of Object.entries(props || {})) {
    if (value == null || value === false) continue;
    if (key === 'class') node.className = value;
    else if (key === 'text') node.textContent = value;
    else if (key === 'style') for (const [name, v] of Object.entries(value)) {
      if (name.startsWith('--')) node.style.setProperty(name, v); else node.style[name] = v;
    }
    else if (key.startsWith('on') && typeof value === 'function') node.addEventListener(key.slice(2), value);
    else node.setAttribute(key, value === true ? '' : String(value));
  }
  for (const child of children.flat(Infinity)) if (child != null && child !== false) node.append(child.nodeType ? child : document.createTextNode(String(child)));
  return node;
}

// Small line icons in the text's color (currentColor), drawn at 16 by 16.
const svg = body => `<svg viewBox="0 0 16 16" width="16" height="16" aria-hidden="true" focusable="false">${body}</svg>`;
const line = 'fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"';
const ICONS = {
  search: svg(`<circle cx="7" cy="7" r="4.6" ${line}/><path d="M10.4 10.4 14 14" ${line}/>`),
  play: svg('<path fill="currentColor" d="M5 3.2v9.6c0 .5.5.8.9.5l7.3-4.8c.4-.3.4-.8 0-1.1L5.9 2.7c-.4-.3-.9 0-.9.5z"/>'),
  back: svg(`<path d="M10 3 5 8l5 5" ${line}/>`),
  close: svg(`<path d="M4 4l8 8M12 4l-8 8" ${line}/>`),
  check: svg('<path d="M3.6 8.4 6.7 11.4 12.4 4.8" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/>'),
  plus: svg('<path d="M8 3.4v9.2M3.4 8h9.2" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>'),
  undo: svg(`<path d="M5.8 3 2.8 6l3 3M3 6h6.4a3.6 3.6 0 0 1 0 7.2H6.6" ${line}/>`),
  down: svg(`<path d="M4.5 6.5 8 10l3.5-3.5" ${line}/>`),
  file: svg(`<path d="M4 1.8h5l3.2 3.2v9.2H4z M9 1.8V5h3.2" ${line}/><path d="M8.1 12V7.6M6.2 9.4l1.9-1.9L10 9.4" ${line}/>`),
  change: svg(`<path d="M10.6 2.8l2.6 2.6L6 12.6l-3.3.7.7-3.3z M9.2 4.2l2.6 2.6" ${line}/>`),
};
// An icon of a view’s own, given the pixels inside its SVG.
export const iconFrom = (body, cls = '') => drawn(svg(body), cls);
// The same, but as the menu draws it that is open: it can have icons of its own (drawIcons, { name: what is in its svg }; null: none).
let own = null;
export function drawIcons(set) { own = set; }
export const icon = (name, cls = '') => drawn(own && Object.hasOwn(own, name) ? svg(own[name]) : ICONS[name], cls);
function drawn(body, cls) {
  const span = h('span', { class: ('ic ' + cls).trim(), 'aria-hidden': 'true' });
  if (body) span.append(svgFrom(body));
  return span;
}

function switchButton({ on, onToggle, title, focus }) {
  return h('button', { type: 'button', role: 'switch', 'aria-checked': String(Boolean(on)), class: 'sw' + (on ? ' on' : ''),
    title, 'data-focus': focus, onclick: e => { e.stopPropagation(); onToggle(!on); } }, h('span'));
}
// A switch with its text beside it; a click on the text toggles it too.
export function labeledSwitch({ on, text, title, onToggle, focus }) {
  return h('label', { class: 'labeled' + (on ? ' on' : '') }, switchButton({ on, onToggle, title, focus }), h('span', { class: 'labeled-text' }, text));
}

// Choices side by side, one chosen (a radio group): options are [value, text, title?]. The arrow
// keys move to the next or previous choice and pick it.
export function seg({ options, value, onPick, label, cls = '', focus }) {
  const buttons = options.map(([v, text, title]) => h('button', { type: 'button', role: 'radio', 'aria-checked': String(v === value),
    class: v === value ? 'on' : '', title: title || null, tabindex: v === value ? '0' : '-1', 'data-focus': focus ? `${focus}:${v}` : null,
    onclick: () => onPick(v) }, text));
  if (!options.some(([v]) => v === value) && buttons[0]) buttons[0].tabIndex = 0;
  const group = h('div', { class: ('seg ' + cls).trim(), role: 'radiogroup', 'aria-label': label }, buttons);
  group.addEventListener('keydown', radioKeys);
  return group;
}

function arrowStep(row, key) {
  if (key === 'ArrowUp') return -1;
  if (key === 'ArrowDown') return 1;
  if (key !== 'ArrowLeft' && key !== 'ArrowRight') return 0;
  const right = getComputedStyle(row).direction === 'rtl' ? -1 : 1;
  return key === 'ArrowRight' ? right : -right;
}

// Only the choices take part that can be seen, even where each has other buttons beside it.
export function radioKeys(event) {
  const group = event.currentTarget;
  const selector = event.target.dataset?.choice ? '[data-choice]' : '[role="radio"]';
  if (!event.target.matches(selector) || event.metaKey || event.ctrlKey || event.altKey) return;
  const step = arrowStep(group, event.key);
  if (!step) return;
  event.preventDefault();
  const buttons = [...group.querySelectorAll(selector)].filter(button => button.dataset?.choice === event.target.dataset?.choice && button.getClientRects().length), at = buttons.indexOf(event.target), next = buttons[(at + step + buttons.length) % buttons.length];
  if (next === event.target) return;
  next.focus();
  next.click();
}

// A row of choices (skins, hats …) that is one stop for the Tab key: the chosen one (else the
// first) takes the focus, and the arrow keys, Home and End move along it; Enter or Space picks. The
// stop is where the focus is, also when a redraw put it back there.
export function oneStop(row, selector = 'button') {
  const items = () => [...row.querySelectorAll(selector)];
  const stopAt = stop => { for (const b of items()) b.tabIndex = b === stop ? 0 : -1; };
  stopAt(items().find(b => b.getAttribute('aria-pressed') === 'true') || items()[0]);
  row.addEventListener('focusin', e => { const on = e.target.closest?.(selector); if (on) stopAt(on); });
  row.addEventListener('keydown', e => {
    const list = items(), at = list.indexOf(e.target.closest?.(selector));
    const step = arrowStep(row, e.key), to = step ? at + step : { Home: 0, End: list.length - 1 }[e.key];
    if (at < 0 || !list[to]) return;
    e.preventDefault();
    list[to].focus();
  });
  return row;
}

// The entry of a list an arrow key goes to from `from`, or none. In rows the one before or after; in pictures (grid) left and
// right go along, up and down to the nearest one in the row above or below.
export function nextIn(picks, from, key, { grid = false } = {}) {
  const i = picks.indexOf(from);
  if (key === 'Home') return picks[0];
  if (key === 'End') return picks.at(-1);
  if (key === 'ArrowLeft' || (key === 'ArrowUp' && !grid)) return picks[i - 1];
  if (key === 'ArrowRight' || (key === 'ArrowDown' && !grid)) return picks[i + 1];
  if (key !== 'ArrowUp' && key !== 'ArrowDown') return null;
  const r = from.getBoundingClientRect(), down = key === 'ArrowDown', mid = q => q.left + q.width / 2;
  const beyond = picks.map(p => [p, p.getBoundingClientRect()]).filter(([, q]) => (down ? q.top >= r.bottom - 1 : q.bottom <= r.top + 1));
  if (!beyond.length) return null;
  const edge = down ? Math.min(...beyond.map(([, q]) => q.top)) : Math.max(...beyond.map(([, q]) => q.top));
  const row = beyond.filter(([, q]) => Math.abs(q.top - edge) < 2);
  return row.reduce((a, b) => (Math.abs(mid(a[1]) - mid(r)) <= Math.abs(mid(b[1]) - mid(r)) ? a : b))[0];
}

// Does something once what is there now has been painted: a page says that it's at something before it stands still for it.
// Returns a function that calls it off.
export function afterPaint(does) {
  let timer = 0;
  const frame = requestAnimationFrame(() => { timer = setTimeout(does); });
  return () => { cancelAnimationFrame(frame); clearTimeout(timer); };
}

// A card on a page: its head (an icon, the title, more on the right) and its body.
export function card({ section, icon: iconName, title, extra = [] }, ...body) {
  return h('section', { class: 'card', 'data-section': section, 'aria-label': title },
    h('header', { class: 'card-head' }, iconName ? icon(iconName, 'card-ic') : null, h('h2', {}, title), ...extra),
    ...body);
}

// A line that says what is the matter, with the buttons that help.
export const note = (text, ...buttons) => h('div', { class: 'note' }, h('p', {}, text), buttons.length ? h('div', { class: 'note-does' }, ...buttons) : null);
