// What scrolls, and the arrow keys along what stands beside each other: the same in the menu (menu.js) and in the grid that stands alone
// (picker.js).
import { nextIn } from '../dom.js';

const GAP = 8;                               // how far something that is brought into view keeps from the edge
// Whatever scrolls in the menu: what is on a page, those on the screen, a small menu, and in a low window the whole page and the whole side
// bar (css/frame.js).
export const SCROLLS = '.scroll, .them, .list, .page, .pop';
// What scrolls and has this one in it.
const around = box => (box.matches('.them') ? box.closest('.list') : box.matches('.scroll') ? box.closest('.tree .page') : null);

// What goes on beyond the edge of a list fades out there (css/frame.js). Where something in it stays at its top (`data-stays`, as long as its
// rules say so), nothing the Tab key goes to stops behind that.
export function edges(lists) {
  for (const part of lists) {
    scrolled(part);
    const stays = staysIn(part), room = stays ? `${stays.offsetHeight}px` : '';
    if (part.style.scrollPaddingTop !== room) part.style.scrollPaddingTop = room;
  }
}
// Scrolling alone changes only the two edges of that list.
export function scrolled(part) {
  const { scrollTop, scrollHeight, clientHeight } = part;
  part.toggleAttribute('data-above', scrollTop > 2);
  part.toggleAttribute('data-below', scrollHeight - clientHeight - scrollTop > 2);
}
const staysIn = box => [...box.querySelectorAll('[data-stays]')].find(node => node.closest(SCROLLS) === box && getComputedStyle(node).position === 'sticky') ?? null;
// Brings something into view in the list it's in, and moves nothing else: the menu can be part of a page that scrolls, too.
export function reveal(node, box = node.closest(SCROLLS)) {
  for (; box; box = around(box)) {
    const stays = staysIn(box), at = node.getBoundingClientRect(), { top: begins, bottom } = box.getBoundingClientRect();
    if (stays?.contains(node)) continue;
    const top = begins + (stays?.offsetHeight ?? 0);
    if (at.top < top + GAP) box.scrollTop += at.top - top - GAP; else if (at.bottom > bottom - GAP) box.scrollTop += Math.min(at.bottom - bottom + GAP, at.top - top - GAP);
  }
}
// The arrow keys along the side bar, along tabs and along choices beside each other (parts.js: beside), with Home and End. In the side
// bar and at the tabs what is reached opens; in a narrow window the side bar is a page, and there only Enter opens.
export function along(event, isNarrow = false, show = reveal) {
  const list = event.currentTarget, isSide = list.matches('nav'), isTabs = list.matches('[role="tablist"]'), isUpright = isSide || list.getAttribute('aria-orientation') === 'vertical', from = event.target.closest('button');
  const items = [...list.querySelectorAll(isSide ? '[data-item]' : isTabs ? '[role="tab"]' : 'button')].filter(node => node.getClientRects().length);
  if (!items.includes(from) || event.metaKey || event.ctrlKey || event.altKey) return;
  let { key } = event;
  if (!(isUpright ? ['ArrowUp', 'ArrowDown', 'Home', 'End'] : isTabs ? ['ArrowLeft', 'ArrowRight', 'Home', 'End'] : ['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Home', 'End']).includes(key)) return;
  if (getComputedStyle(list).direction === 'rtl') key = { ArrowLeft: 'ArrowRight', ArrowRight: 'ArrowLeft' }[key] ?? key;
  event.preventDefault();
  const next = nextIn(items, from, key, { grid: !isSide && !isTabs });
  if (!next) return;
  next.focus({ preventScroll: true });
  show(next);
  if (isTabs || (isSide && !isNarrow)) next.click();
}
