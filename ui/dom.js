// The menu's building blocks: elements, icons, switches, choices and cards. Hosts build their own
// parts of the menu (the desktop's App settings) with these too, so they look and behave the same.
// No inline style attributes in markup (a website's Content-Security-Policy may forbid them); an
// element's style set from code is fine.
import { svgFrom } from './svg.js';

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
  gear: svg('<path fill="currentColor" d="M6.9 1h2.2l.4 1.9 1.1.5 1.7-1 1.5 1.5-1 1.7.5 1.1 1.9.4v2.2l-1.9.4-.5 1.1 1 1.7-1.5 1.5-1.7-1-1.1.5-.4 1.9H6.9l-.4-1.9-1.1-.5-1.7 1-1.5-1.5 1-1.7-.5-1.1L.8 9.1V6.9l1.9-.4.5-1.1-1-1.7 1.5-1.5 1.7 1 1.1-.5zM8 5.6a2.4 2.4 0 1 0 0 4.8 2.4 2.4 0 0 0 0-4.8z"/>'),
  play: svg('<path fill="currentColor" d="M5 3.2v9.6c0 .5.5.8.9.5l7.3-4.8c.4-.3.4-.8 0-1.1L5.9 2.7c-.4-.3-.9 0-.9.5z"/>'),
  pause: svg('<rect x="4" y="3" width="2.8" height="10" rx="1" fill="currentColor"/><rect x="9.2" y="3" width="2.8" height="10" rx="1" fill="currentColor"/>'),
  back: svg(`<path d="M10 3 5 8l5 5" ${line}/>`),
  close: svg(`<path d="M4 4l8 8M12 4l-8 8" ${line}/>`),
  check: svg('<path d="M3.6 8.4 6.7 11.4 12.4 4.8" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/>'),
  plus: svg('<path d="M8 3.4v9.2M3.4 8h9.2" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>'),
  undo: svg(`<path d="M5.8 3 2.8 6l3 3M3 6h6.4a3.6 3.6 0 0 1 0 7.2H6.6" ${line}/>`),
  down: svg(`<path d="M4.5 6.5 8 10l3.5-3.5" ${line}/>`),
  globe: svg('<circle cx="8" cy="8" r="6.2" fill="none" stroke="currentColor" stroke-width="1.3"/><path d="M1.8 8h12.4M8 1.8c2 2.2 2 10.2 0 12.4M8 1.8c-2 2.2-2 10.2 0 12.4" fill="none" stroke="currentColor" stroke-width="1.3"/>'),
  rows: svg(`<path d="M2.5 4h11M2.5 8h11M2.5 12h11" ${line}/>`),
  grid: svg('<rect x="2" y="2" width="5" height="5" rx="1.2" fill="currentColor"/><rect x="9" y="2" width="5" height="5" rx="1.2" fill="currentColor"/><rect x="2" y="9" width="5" height="5" rx="1.2" fill="currentColor"/><rect x="9" y="9" width="5" height="5" rx="1.2" fill="currentColor"/>'),
  still: svg('<circle cx="8" cy="8" r="6.3" fill="none" stroke="currentColor" stroke-width="1.5"/><rect x="5.6" y="5.2" width="1.6" height="5.6" rx=".6" fill="currentColor"/><rect x="8.8" y="5.2" width="1.6" height="5.6" rx=".6" fill="currentColor"/>'),
  file: svg(`<path d="M4 1.8h5l3.2 3.2v9.2H4z M9 1.8V5h3.2" ${line}/><path d="M8.1 12V7.6M6.2 9.4l1.9-1.9L10 9.4" ${line}/>`),
  // the cards' heads
  change: svg(`<path d="M10.6 2.8l2.6 2.6L6 12.6l-3.3.7.7-3.3z M9.2 4.2l2.6 2.6" ${line}/>`),
  looks: svg('<path d="M5.5 2.5 2 4.6l1.2 2.6 1.6-.7V13h6.4V6.5l1.6.7L14 4.6l-3.5-2.1c-.4 1-1.3 1.6-2.5 1.6S5.9 3.5 5.5 2.5z" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linejoin="round"/>'),
  travel: svg(`<path d="M2.5 11.5c2-5 5-6.5 10-6.5M10 2.5 12.8 5 10 7.6" ${line}/>`),
  idle: svg('<path d="M8 2.2 9.4 6.6 13.8 8 9.4 9.4 8 13.8 6.6 9.4 2.2 8 6.6 6.6z" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linejoin="round"/>'),
  sleep: svg('<path d="M12.8 10.2A5.6 5.6 0 0 1 5.8 3.2a5.6 5.6 0 1 0 7 7z" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linejoin="round"/>'),
  fight: svg('<path d="M8 1.8 13 3.6v3.8c0 3.1-2.1 5.4-5 6.8-2.9-1.4-5-3.7-5-6.8V3.6z" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linejoin="round"/>'),
  games: svg('<ellipse cx="8" cy="6.3" rx="3.8" ry="4.3" fill="none" stroke="currentColor" stroke-width="1.4"/><path d="M8 10.6 7.2 12h1.6zM8 12.2c-.6 1.2.6 1.6 0 2.6" fill="none" stroke="currentColor" stroke-width="1.2" stroke-linecap="round"/>'),
  dance: svg('<path d="M6 12V3.5l7-1.5V10.5" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linejoin="round"/><circle cx="4.4" cy="12" r="1.8" fill="currentColor"/><circle cx="11.4" cy="10.5" r="1.8" fill="currentColor"/>'),
  places: svg('<path d="M8 14s4.6-4.3 4.6-7.6a4.6 4.6 0 1 0-9.2 0C3.4 9.7 8 14 8 14z" fill="none" stroke="currentColor" stroke-width="1.4"/><circle cx="8" cy="6.4" r="1.6" fill="currentColor"/>'),
  sharp: svg(`<path d="M2.5 13H6V9.5h3.5V6H13V2.5" ${line}/>`),
  system: svg(`<path d="M8 2v5.5M4.6 4.2a5.3 5.3 0 1 0 6.8 0" ${line}/>`),
  weather: svg(`<path d="M8 1.8v12.4M2.6 4.9l10.8 6.2M13.4 4.9 2.6 11.1M6.4 2.9 8 4.5l1.6-1.6M6.4 13.1 8 11.5l1.6 1.6" ${line}/>`),
  appearance: svg('<circle cx="8" cy="8" r="5.8" fill="none" stroke="currentColor" stroke-width="1.4"/><path d="M8 2.2a5.8 5.8 0 0 1 0 11.6z" fill="currentColor"/>'),
  language: svg('<circle cx="8" cy="8" r="6.2" fill="none" stroke="currentColor" stroke-width="1.3"/><path d="M1.8 8h12.4M8 1.8c2 2.2 2 10.2 0 12.4M8 1.8c-2 2.2-2 10.2 0 12.4" fill="none" stroke="currentColor" stroke-width="1.3"/>'),
};
// An icon by name; `cls` adds classes. The SVGs above are the menu's own, never page content.
export const lineIcon = (name, cls = '') => drawn(ICONS[name], cls);
// The same, but as the menu draws it that is open: it can have icons of its own (drawIcons, { name: what is in its svg }; null: none).
let own = null;
export function drawIcons(set) { own = set; }
export const icon = (name, cls = '') => drawn(own && Object.hasOwn(own, name) ? svg(own[name]) : ICONS[name], cls);
function drawn(body, cls) {
  const span = h('span', { class: ('ic ' + cls).trim(), 'aria-hidden': 'true' });
  if (body) span.append(svgFrom(body));
  return span;
}

// A switch: role switch, on or off. `label` names it for screen readers when it has no text of its
// own beside it; `title` says what a click does. `focus` is a key that finds it again after the menu
// redraws, so the keyboard's focus stays on it.
// (tabindex: '-1' leaves it out of the Tab order, where something else is the way there.)
export function switchButton({ on, onToggle, title, label, small = false, focus, tabindex = null }) {
  return h('button', { type: 'button', role: 'switch', 'aria-checked': String(Boolean(on)), class: 'sw' + (small ? ' small' : '') + (on ? ' on' : ''),
    title, 'aria-label': label, tabindex, 'data-focus': focus, onclick: e => { e.stopPropagation(); onToggle(!on); } }, h('span'));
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

// Only the choices take part, even where each has other buttons beside it.
export function radioKeys(event) {
  const group = event.currentTarget;
  if (!event.target.matches('[role="radio"]') || event.metaKey || event.ctrlKey || event.altKey) return;
  const step = arrowStep(group, event.key);
  if (!step) return;
  event.preventDefault();
  const buttons = [...group.querySelectorAll('[role="radio"]')], at = buttons.indexOf(event.target), next = buttons[(at + step + buttons.length) % buttons.length];
  next.focus();
  next.click();
}

// A row of choices (seg) without room for all of them on one line (a phone, a long language)
// wraps into even lines, the longer ones first (seven as 4 + 3, else 3 + 2 + 2). One that would be
// alone on the last line while the others share theirs is alone on the first instead (three as
// 1 + 2); else one per line. It goes after layout (panel.js: fit), with line breaks between the
// lines, and starts over each time.
export function balance(seg) {
  for (const old of seg.querySelectorAll(':scope > .seg-break')) old.remove();
  const items = [...seg.children], n = items.length;
  if (n < 3 || !seg.getClientRects().length) return;   // (not shown: nothing to measure)
  seg.classList.add('measuring');                      // each at its own width, on one line (css.js)
  const widths = items.map(b => b.getBoundingClientRect().width);
  seg.classList.remove('measuring');
  const style = getComputedStyle(seg), gap = parseFloat(style.columnGap) || 0;
  const room = seg.clientWidth - parseFloat(style.paddingLeft) - parseFloat(style.paddingRight) + 0.5;
  const lineWidth = (from, count) => widths.slice(from, from + count).reduce((sum, w) => sum + w, 0) + (count - 1) * gap;
  if (lineWidth(0, n) <= room) return;                  // they fit on one line
  for (let lines = 2; lines <= n; lines++) {
    const sizes = Array.from({ length: lines }, (_, i) => Math.floor(n / lines) + (i < n % lines ? 1 : 0));
    if (sizes.at(-1) === 1) sizes.reverse();           // one alone at the end
    const starts = sizes.map((_, i) => sizes.slice(0, i).reduce((sum, k) => sum + k, 0));
    if (!sizes.every((count, i) => lineWidth(starts[i], count) <= room)) continue;
    for (const start of starts.slice(1)) items[start - 1].after(h('span', { class: 'seg-break', 'aria-hidden': 'true' }));
    return;
  }
}

// A row of choices (skins, hats …) that is one stop for the Tab key: the chosen one (else the
// first) takes the focus, and the arrow keys, Home and End move along it; Enter or Space picks. The
// stop is where the focus is, also when a redraw put it back there (panel.js: render).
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
// The same from plain data, for what both menus say (ui/menu/parts.js makes a tree of it): { text, bold, buttons: [{ focus, text, label,
// sign, kind, title, does(byKey) }] }. bold: words before the text. sign: an icon. byKey: whether it was pressed with the keyboard.
export const buttonOf = ({ focus, text, label, sign, kind, title, does }) => h('button', { type: 'button', class: kind ? `btn ${kind}` : 'btn', 'data-focus': focus, 'aria-label': label, title, onclick: e => does(e.detail === 0) }, sign ? icon(sign) : null, text);
export const noteOf = said => said && note(said.bold ? [h('b', {}, said.bold), said.text ? ` ${said.text}` : null] : said.text, ...(said.buttons ?? []).map(buttonOf));
export const hint = (text, cls = '') => h('p', { class: ('hint ' + cls).trim() }, text);
