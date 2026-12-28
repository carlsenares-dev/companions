// What scrolls, and the arrow keys along what stands beside each other: the same in the menu (menu.js) and in the grid that stands alone
// (picker.js).
import { nextIn } from '../dom.js';

const GAP = 8;                               // how far something that is brought into view keeps from the edge
// Whatever scrolls in the menu: a page, those on the screen, and in a low window the whole side bar (css/frame.js) and a small menu.
export const SCROLLS = '.scroll, .them, .list, .pop';

// What goes on beyond the edge of a list fades out there (css/frame.js).
export function edges(lists) {
  for (const part of lists) {
    part.toggleAttribute('data-above', part.scrollTop > 2);
    part.toggleAttribute('data-below', part.scrollHeight - part.clientHeight - part.scrollTop > 2);
  }
}
// Brings something into view in the list it's in, and moves nothing else: the menu can be part of a page that scrolls, too.
export function reveal(node) {
  for (let box = node.closest(SCROLLS); box; box = box.matches('.them') && box.closest('.list')) {
    const at = node.getBoundingClientRect(), its = box.getBoundingClientRect();
    if (at.top < its.top + GAP) box.scrollTop += at.top - its.top - GAP; else if (at.bottom > its.bottom - GAP) box.scrollTop += Math.min(at.bottom - its.bottom + GAP, at.top - its.top - GAP);
  }
}
// The arrow keys along the side bar, along tabs and along choices beside each other (parts.js: beside), with Home and End. In the side
// bar and at the tabs what is reached opens; in a narrow window the side bar is a page, and there only Enter opens.
export function along(event, isNarrow = false) {
  const list = event.currentTarget, isSide = list.matches('nav'), isTabs = list.matches('[role="tablist"]'), from = event.target.closest('button');
  const items = [...list.querySelectorAll(isSide ? '[data-item]' : isTabs ? '[role="tab"]' : 'button')].filter(node => node.getClientRects().length);
  if (!items.includes(from) || event.metaKey || event.ctrlKey || event.altKey) return;
  let { key } = event;
  if (!(isSide ? ['ArrowUp', 'ArrowDown', 'Home', 'End'] : isTabs ? ['ArrowLeft', 'ArrowRight', 'Home', 'End'] : ['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Home', 'End']).includes(key)) return;
  if (getComputedStyle(list).direction === 'rtl') key = { ArrowLeft: 'ArrowRight', ArrowRight: 'ArrowLeft' }[key] ?? key;
  event.preventDefault();
  const next = nextIn(items, from, key, { grid: !isSide && !isTabs });
  if (!next) return;
  next.focus({ preventScroll: true });
  reveal(next);
  if (isTabs || (isSide && !isNarrow)) next.click();
}
