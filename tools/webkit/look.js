// Looks an editor over as it stands in the page, for the checks of the editors: what is cut off, covered or too small.
//   look(me, { size: [width, height], name, row })     -> what is wrong, one line each, with `name` before it. me: see open() in
//                                                      editor.js. row: its strip under the grid, which scrolls by itself
//   SIZES                                              the windows it's looked at in
//   WIDER                                              a style with the widest letters: those of Windows and Linux are wider than a Mac's
export const SIZES = [[1040, 782], [1040, 686], [760, 462], [700, 520], [760, 380], [520, 760], [420, 760], [420, 640], [520, 639], [520, 391]];

export const WIDER = '* { font-family: Verdana, "DejaVu Sans", sans-serif !important; }';

export function look(me, { size: [wide, high], name, row = '.ed-poses' }) {
  const bad = [], least = matchMedia('(pointer: coarse)').matches ? 40 : 32, stacked = wide < 700, scrolls = stacked || high < 456, place = document.getElementById('place'), box = place.getBoundingClientRect(), body = me.one('.ed-body');
  for (const el of [place.firstElementChild, ...me.all('*')]) {
    const { overflowY, overflowX, clipPath } = getComputedStyle(el);
    if (clipPath === 'inset(50%)') continue;                   // (words for a screen reader alone)
    if (overflowX !== 'visible' && el.scrollWidth > el.clientWidth + 1 && !el.matches(`${row}, .ed-colors, input, .ed-state, .ed-said, .ed-state-words, .ed-paper, .ed-itself .ed-film`)) bad.push(`${name}: ${el.className || `${el.localName} in ${el.parentElement.className}`} is ${el.scrollWidth - el.clientWidth} px too wide`);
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
