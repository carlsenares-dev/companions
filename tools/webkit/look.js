// Looks an editor over as it stands in the page, for the checks of the editors: what is cut off, covered or too small.
//   look(me, { size: [width, height], name, row })     -> what is wrong, one line each, with `name` before it. me: see open() in
//                                                      editor.js. row: its strip under the grid, which scrolls by itself
//   SIZES                                              the windows it's looked at in
//   WIDER                                              a style with the widest letters: those of Windows and Linux are wider than a Mac's
export const SIZES = [[1040, 782], [1040, 686], [760, 462], [700, 520], [760, 380], [520, 760], [420, 760], [420, 640], [520, 639], [520, 391]];

export const WIDER = '* { font-family: Verdana, "DejaVu Sans", sans-serif !important; }';

// el is too wide: how much room its scroll bar takes, what reaches furthest over the edge of its padding and how much padding there is, and what
// is left of it once el is laid out anew. { harmless, text }: nothing is cut off where it is no more than the scroll bar and everything in el ends
// within the padding. (So it is in the WebKit of macOS 27, seen on GitHub's machines: what is in a list that scrolls is laid out as if the bar
// took no room.)
function tooWide(el) {
  const its = getComputedStyle(el), px = name => parseFloat(its[name]) || 0, from = el.getBoundingClientRect().left + el.clientLeft, to = from + el.clientWidth;
  const isCut = one => { for (let up = one.parentElement; up !== el; up = up.parentElement) if (getComputedStyle(up).overflowX !== 'visible') return true; return false; };
  // (A box that only holds others and shows nothing itself can reach under the bar.)
  const isSeen = one => { const { backgroundColor, backgroundImage, borderTopWidth } = getComputedStyle(one); return !one.children.length || one.localName === 'button' || !/^(transparent|rgba\(.*, 0\))$/.test(backgroundColor) || backgroundImage !== 'none' || parseFloat(borderTopWidth) > 0; };
  let most = { over: -Infinity };
  for (const one of el.querySelectorAll('*')) {
    const { left, right, width } = one.getBoundingClientRect();
    if (!width || isCut(one) || !isSeen(one)) continue;
    for (const [over, padding] of [[right - (to - px('paddingRight')), px('paddingRight')], [from + px('paddingLeft') - left, px('paddingLeft')]]) if (over > most.over) most = { over, padding, name: one.className || one.localName };
  }
  const over = el.scrollWidth - el.clientWidth, bar = el.offsetWidth - el.clientWidth - px('borderLeftWidth') - px('borderRightWidth'), { display } = el.style, at = el.scrollTop;
  el.style.display = 'none'; void el.offsetWidth; el.style.display = display;
  const anew = el.scrollWidth - el.clientWidth;
  el.scrollTop = at;
  const text = `scroll bar ${bar} px; ${most.name ? `${most.name} reaches ${most.over.toFixed(1)} px into ${most.padding.toFixed(1)} px of padding` : 'nothing in it'}; laid out anew ${anew} px`;
  return { harmless: its.overflowX === 'hidden' && bar > 0 && over <= bar && most.over <= most.padding, text: `${over} px too wide (${text})` };
}

export function look(me, { size: [wide, high], name, row = '.ed-poses' }) {
  const bad = [], least = matchMedia('(pointer: coarse)').matches ? 40 : 32, stacked = wide < 700, scrolls = stacked || high < 456, place = document.getElementById('place'), box = place.getBoundingClientRect(), body = me.one('.ed-body');
  for (const el of [place.firstElementChild, ...me.all('*')]) {
    const { overflowY, overflowX, clipPath } = getComputedStyle(el);
    if (clipPath === 'inset(50%)') continue;                   // (words for a screen reader alone)
    if (overflowX !== 'visible' && el.scrollWidth > el.clientWidth + 1 && !el.matches(`${row}, .ed-colors, input, .ed-state, .ed-said, .ed-state-words, .ed-paper, .ed-itself .ed-film`)) { const { harmless, text } = tooWide(el); if (!harmless) bad.push(`${name}: ${el.className || `${el.localName} in ${el.parentElement.className}`} is ${text}`); }
    if (['auto', 'scroll'].includes(overflowY) && el.scrollHeight > el.clientHeight + 1 && !(scrolls && (stacked ? el === body : el.matches('.ed-work'))) && !el.matches('.ed-colors, .ed-hand, .ed-play-card .ed-about, .ed-play-start, .ed-itself-moves, .ed-first .ed-work, .ed-on-others')) bad.push(`${name}: ${el.className} scrolls ${el.scrollHeight - el.clientHeight} px`);
  }
  for (const el of me.all('button, input, [role="slider"]')) {
    if (!el.getBoundingClientRect().width || el.closest('.ed-colors, [inert]') || getComputedStyle(el).visibility === 'hidden') continue;
    const what = el.dataset.focus || el.className || el.type;
    if (scrolls || el.closest(`${row}, .ed-play-card, .ed-play-start, .ed-hand, .ed-itself-moves`)) el.scrollIntoView({ block: scrolls ? 'center' : 'nearest', inline: 'nearest' });
    const b = el.getBoundingClientRect(), there = document.elementFromPoint(b.left + b.width / 2, b.top + b.height / 2), tall = (el.closest('label, .seg') ?? el).getBoundingClientRect().height;
    if (b.left < box.left - 0.5 || b.right > box.right + 0.5 || b.top < box.top || b.bottom > box.bottom + 0.5) bad.push(`${name}: ${what} is outside`);
    if (Math.round(tall) < (el.getAttribute('role') === 'slider' ? 24 : least)) bad.push(`${name}: ${what} is ${tall} px high`);
    if (!(el.closest('label') ?? el).contains(there) && !there?.contains(el)) bad.push(`${name}: ${what} is under ${there?.className}`);
  }
  const strip = me.one(row); if (strip) strip.scrollLeft = 0;
  if (me.one('.ed-start') || !me.one('.ed-grid').getClientRects().length) return bad;      // (it lies over the grid, or a hat is chosen first)
  if (scrolls) me.one('.ed-grid').scrollIntoView({ block: 'start' });
  const paper = me.paper().getBoundingClientRect(), room = me.one('.ed-grid').getBoundingClientRect(), sq = parseFloat(me.paper().style.getPropertyValue('--sq')), rows = Math.round(paper.height / sq);
  if (paper.left < room.left || paper.right > room.right || paper.top < room.top - 0.5 || paper.bottom > room.bottom + 0.5) bad.push(`${name}: the grid is larger than its place`);
  if (sq < 6 || !Number.isInteger(Math.round(sq * devicePixelRatio * 1000) / 1000)) bad.push(`${name}: a square is ${sq} px`);
  const covered = [0.5, rows / 2, rows - 0.5].filter(r => !me.one('.ed-place').contains(document.elementFromPoint(paper.left + 3, paper.top + r * sq)));
  if (covered.length) bad.push(`${name}: rows ${covered.map(Math.floor)} of the grid are covered`);
  body.scrollTop = 0; me.one('.ed-work').scrollTop = 0;
  return bad;
}
