// Whether the places in a page follow a panel that opens over it and closes again, from what the finder told meanwhile.
// `history`: [{ after, places }], the places as they were from `after` ms on, the first one from before (0). A place:
// { x1, x2, y, byHand, line, hidden }: `line` names the line it is on, `hidden` when the open panel covers it.

const since = (history, ok) => {
  let k = history.length;
  while (k > 0 && ok(history[k - 1])) k--;
  return k < history.length ? history[k].after : null;
};
// Whether that place is among these: on the same line (a browser may put it a pixel or two from where the one has it that drew
// the picture), somewhere along it, and one that companions choose if it was one.
export const again = (b, places) => places.some(p => Math.abs(p.y - b.y) <= 2 && p.x1 < b.x2 && b.x1 < p.x2 && (b.byHand || !p.byHand));
const hidden = ({ places }) => places.filter(p => p.hidden), chosen = one => hidden(one).filter(p => !p.byHand);

// It opened, or was open from the start (then the first places are the first that were told). `noticed`: when the first of the places it hides was gone or none any more that companions choose themselves.
// `safe`: since when there is none of those, `gone`: since when a person can put nobody there either. Null: not at all.
export const opened = history => ({
  hides: hidden(history[0]).length,
  noticed: history.find(one => hidden(one).length < hidden(history[0]).length || chosen(one).length < chosen(history[0]).length)?.after ?? null,
  safe: since(history, one => !chosen(one).length), gone: since(history, one => !hidden(one).length),
});

// While it is open: of the lines that companions chose themselves before, those it leaves free, and on how many of these they
// choose a place now. That may be another stretch of the line: what is in the panel can be in the way above the old one. (For a
// moment none: something came, so nobody is sure of any line until it was asked for again.)
export const left = (before, { places }) => {
  const all = [...new Set(before.filter(b => !b.hidden && !b.byHand).map(b => b.line))];
  return { all: all.length, chosen: all.filter(line => places.some(p => p.line === line && !p.byHand)).length };
};

// It closed. `back`: since when all it had hidden of these places (`before`, as they were before it opened) are there
// again, those that companions chose themselves as such.
export const closed = (before, history) => {
  const lost = ({ places }) => before.filter(b => b.hidden && !again(b, places));
  return { noticed: history.find(one => lost(one).length < lost(history[0]).length)?.after ?? null, back: since(history, one => !lost(one).length) };
};
