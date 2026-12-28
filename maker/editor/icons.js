// The editor's own small icons, drawn like the menu's (ui/dom.js): 16 by 16, in the text's color.
import { h, lineIcon as fromMenu } from '../../ui/dom.js';
import { svgFrom } from '../../ui/svg.js';

const line = 'fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round"';
const arrow = turn => `<path d="M8 12.8V3.6M4.4 7 8 3.4 11.6 7" ${line} transform="rotate(${turn} 8 8)"/>`;
const flip = turn => `<g transform="rotate(${turn} 8 8)"><path d="M8 2v12" ${line} stroke-dasharray="1.6 2.2"/><path d="M5.6 4.2v7.6H1.8z" fill="currentColor"/><path d="M10.4 4.2v7.6h3.8z" ${line}/></g>`;
const ICONS = {
  part: `<path d="M5.7 2.7 1.8 4.9l1.4 3 1.5-.6v6h6.6v-6l1.5.6 1.4-3-3.9-2.2c-.3 1-1.2 1.7-2.3 1.7s-2-.7-2.3-1.7z" fill="currentColor" opacity=".3"/><path d="M5.7 2.7 1.8 4.9l1.4 3 1.5-.6v6h6.6v-6l1.5.6 1.4-3-3.9-2.2c-.3 1-1.2 1.7-2.3 1.7s-2-.7-2.3-1.7z" ${line}/>`,
  pencil: `<path d="M10.8 2.6l2.6 2.6L5.7 12.9l-3.4.8.8-3.4z M9.2 4.2l2.6 2.6" ${line}/>`,
  eraser: `<path d="M9.6 2.9l3.7 3.7-6.2 6.2H4.8L2.6 10.6z M5.9 6.6l3.7 3.7 M7.1 12.8h6.2" ${line}/>`,
  fill: `<path d="M7.2 2.2l5.3 5.3-4.9 4.9a1.2 1.2 0 0 1-1.7 0L2.4 8.9a1.2 1.2 0 0 1 0-1.7z M2.3 8h9.7" ${line}/><path d="M13.7 9.8c.8 1.2 1.2 1.9 1.2 2.5a1.2 1.2 0 0 1-2.4 0c0-.6.4-1.3 1.2-2.5z" fill="currentColor"/>`,
  picker: `<path d="M9.3 4.7l2-2a1.4 1.4 0 0 1 2 2l-2 2 M8.2 3.9l3.9 3.9 M9 5.9l-5.6 5.6-.8 2 2-.8 5.6-5.6" ${line}/>`,
  select: `<rect x="2.5" y="2.5" width="11" height="11" rx="1" ${line} stroke-dasharray="2.4 2"/>`,
  mirror: `<path d="M8 1.8v12.4" ${line}/><path d="M5.6 4.6a3.6 3.6 0 0 0 0 6.8 M10.4 4.6a3.6 3.6 0 0 1 0 6.8" ${line}/><circle cx="4.7" cy="8" r=".9" fill="currentColor"/><circle cx="11.3" cy="8" r=".9" fill="currentColor"/>`,
  size: `<rect x="4.6" y="4.6" width="6.8" height="6.8" rx=".8" ${line}/><path d="M8 2.6V.9M8 15.1v-1.7M2.6 8H.9M15.1 8h-1.7" ${line}/>`,
  redo: `<path d="M10.2 3l3 3-3 3M13 6H6.6a3.6 3.6 0 0 0 0 7.2h2.8" ${line}/>`,
  walk: `<circle cx="9" cy="2.9" r="1.4" fill="currentColor"/><path d="M4.8 14l2-3.7L6.5 7l-2.2 1.7M6.5 6.6c1-1.2 2.3-1.3 3 0l.6 1.5 2 .7M7 10l2.3 1.5.7 2.7" ${line}/>`,
  stop: '<rect x="3.4" y="3.4" width="9.2" height="9.2" rx="1.6" fill="currentColor"/>',
  hat: `<path d="M4.6 10.5V3.7c0-.6.4-.9.9-.9h5c.5 0 .9.3.9.9v6.8M1.9 11.8c0-.8.6-1.3 1.4-1.3h9.4c.8 0 1.4.5 1.4 1.3M4.6 8.3h6.8" ${line}/>`,
  trash: `<path d="M3 4.4h10M6.2 4.4V2.9h3.6v1.5M4.2 4.4l.6 8.2c0 .5.4.9.9.9h4.6c.5 0 .9-.4.9-.9l.6-8.2" ${line}/>`,
  copy: `<rect x="5.6" y="5.6" width="7.9" height="7.9" rx="1.2" ${line}/><path d="M10.4 3.4v-.1c0-.5-.4-.8-.9-.8H3.3c-.5 0-.8.4-.8.8v6.2c0 .5.4.9.8.9h.1" ${line}/>`,
  cut: `<path d="M4.6 2.4l5.9 8.4M11.4 2.4l-5.9 8.4" ${line}/><circle cx="4.2" cy="12" r="1.7" ${line}/><circle cx="11.8" cy="12" r="1.7" ${line}/>`,
  paste: `<path d="M5.6 3.4H4.2c-.5 0-.9.4-.9.9v8.4c0 .5.4.9.9.9h7.6c.5 0 .9-.4.9-.9V4.3c0-.5-.4-.9-.9-.9h-1.4" ${line}/><path d="M5.8 2.3h4.4v2.3H5.8zM5.8 8.9h4.4M8 6.9v4" ${line}/>`,
  picture: `<rect x="2" y="2.8" width="12" height="10.4" rx="1.4" ${line}/><circle cx="5.6" cy="6.2" r="1.1" fill="currentColor"/><path d="M2.4 11.4l3.4-3 2.3 2 2.7-3 3 3.2" ${line}/>`,
  becomes: `<path d="M2.6 8h10.2M9.2 4.4 12.8 8l-3.6 3.6" ${line}/>`,
  behind: `<rect x="1.9" y="4.6" width="8.2" height="9" rx="1.2" ${line} stroke-dasharray="1.7 1.9"/><rect x="5.9" y="2.4" width="8.2" height="9" rx="1.2" fill="currentColor" opacity=".25"/><rect x="5.9" y="2.4" width="8.2" height="9" rx="1.2" ${line}/>`,
  minus: '<path d="M3.4 8h9.2" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>',
  // what can be added, as it looks
  'eyes-round': '<path d="M1.5 5h5v6h-5zM9.5 5h5v6h-5z" fill="currentColor" opacity=".35"/><path d="M4 8h2.5v3H4zM12 8h2.5v3H12z" fill="currentColor"/>',
  'eyes-bead': '<path d="M2.5 4.5h4v7h-4zM9.5 4.5h4v7h-4z" fill="currentColor"/>',
  'eyes-dot': '<path d="M3.5 6.5h3v3h-3zM9.5 6.5h3v3h-3z" fill="currentColor"/>',
  'eyes-bar': '<path d="M1.5 6.7h5v2.6h-5zM9.5 6.7h5v2.6h-5z" fill="currentColor"/>',
  'mouth-line': '<path d="M3.5 7h9v2h-9z" fill="currentColor"/>',
  'mouth-open': '<path d="M3.5 6h9v4.5h-9z" fill="currentColor"/>',
  'arms-thin': '<path d="M4.5 3h7v10h-7z" fill="currentColor" opacity=".35"/><path d="M1 7h3.5v2H1zM11.5 7H15v2h-3.5z" fill="currentColor"/>',
  'arms-block': '<path d="M4.5 3h7v10h-7z" fill="currentColor" opacity=".35"/><path d="M1 6h3.5v6.5H1zM11.5 6H15v6.5h-3.5z" fill="currentColor"/>',
  'legs-thin2': '<path d="M2.5 3h11v6h-11z" fill="currentColor" opacity=".35"/><path d="M4 9h1.8v4.5H4zM10.2 9H12v4.5h-1.8z" fill="currentColor"/>',
  'legs-thin4': '<path d="M1.5 3h13v6h-13z" fill="currentColor" opacity=".35"/><path d="M2.4 9H4v4.5H2.4zM5.2 9h1.6v4.5H5.2zM9.2 9h1.6v4.5H9.2zM12 9h1.6v4.5H12z" fill="currentColor"/>',
  'legs-block2': '<path d="M2.5 3h11v6h-11z" fill="currentColor" opacity=".35"/><path d="M3.3 9h3.6v4.5H3.3zM9.1 9h3.6v4.5H9.1z" fill="currentColor"/>',
  'legs-block4': '<path d="M1 3h14v6H1z" fill="currentColor" opacity=".35"/><path d="M1.4 9H4v4.5H1.4zM4.8 9h2.6v4.5H4.8zM8.6 9h2.6v4.5H8.6zM12 9h2.6v4.5H12z" fill="currentColor"/>',
  up: arrow(0), right: arrow(90), down: arrow(180), left: arrow(270), across: flip(0), over: flip(90),
};
export function icon(name, cls = '') {
  if (!Object.hasOwn(ICONS, name)) return fromMenu(name, cls);
  return h('span', { class: `ic ${cls}`.trim(), 'aria-hidden': 'true' }, svgFrom(`<svg viewBox="0 0 16 16" width="16" height="16" aria-hidden="true" focusable="false">${ICONS[name]}</svg>`));
}
