// Where the keyboard's focus is in the menu, and where it goes when the control it was on is gone. Everything that takes the focus
// has a key (data-focus) that finds it again after a drawing:
//   data-focus    what this control is called, also when it's another element the next time
//   data-opener   on a small menu: the key of what opened it, where the focus goes when it closes
//   data-else     on something that is only there for a while: the key of who has the focus afterwards. Where that one goes with it, whoever
//                 that one names, and so on
//
//   const focus = createFocus({ root, container, … })
//   const after = focus.before(); …draw…; after();      a drawing keeps the focus, and the caret in what is being written
//   focus.lost('roster:bit', …)                         it's about to go: the first of these that is there gets it (redraws)
//   focus.goTo('made:app')                              something needs an answer: it goes there from wherever it is in the menu
//   const isStill = focus.held(); …; isStill()          whether nobody has moved it by hand since
//   focus.lock(on)                                      nothing can be used; afterwards it is where it was
//   focus.over('answer:1:no'), focus.over(null)         something lies over all the rest, which is inert, and has it; afterwards it is where it was
//
// Outside the menu it's left alone: when it is elsewhere on the host's page by then, it stays there.

// root: what the host gave (an element or a ShadowRoot); container: the menu in it, whose `inert` is the lock.
// leaveOut(node): inside something that has its own focus (an open editor).
// otherwise(keys): an element for when none of these keys is there. reveal(node): brings it into view. redraw(): draws soon.
export function createFocus({ root, container, redraw, leaveOut = () => false, otherwise = () => null, reveal = node => node.scrollIntoView({ block: 'nearest' }) }) {
  let gone = false, instead = [], wanted = null, lockedAt = null, put = null;   // lockedAt: { node, key, isLeftOut }. put: { node }, where the menu has moved it last
  let isOver = false, under = null;          // whether something lies over the rest, and where the focus was before: { node, key }
  const focused = () => (root.getRootNode?.() ?? document).activeElement;
  const isBehind = node => { const shut = node.closest('[inert]'); return !!shut && shut !== container; };      // (over)
  const isSeen = node => node.getClientRects().length > 0 && !isBehind(node);
  const control = key => (key ? [...container.querySelectorAll(`[data-focus="${CSS.escape(key)}"]`)].find(node => !leaveOut(node) && isSeen(node)) ?? null : null);
  // Nothing on the page has it.
  const isFree = () => !document.activeElement || document.activeElement === document.body ||
    (document.activeElement === container.getRootNode().host && !focused());
  const inside = (node, selector) => {
    const found = node?.closest?.(selector);
    return container.contains(found) ? found : null;
  };
  const has = node => !!node?.isConnected && container.contains(node) && isSeen(node);
  const keyOf = node => inside(node, '[data-focus]')?.dataset.focus;
  // Who has the focus after it, one after the other, as long as the next one names somebody.
  function heirsOf(node) {
    const keys = [];
    for (let at = node, key; (key = inside(at, '.pop')?.dataset.opener ?? inside(at, '[data-else]')?.dataset.else) && !keys.includes(key); at = control(key)) keys.push(key);
    return keys;
  }

  function before() {
    const now = focused(), at = leaveOut(now) ? null : now, key = keyOf(at), heirs = heirsOf(at);
    const group = control(heirs[0])?.closest('section');
    const caret = at?.matches?.('input[type="text"]') ? [at.selectionStart, at.selectionEnd] : null;
    const had = container.contains(at) || (gone && isFree());
    return () => {
      const isOurs = had || isFree(), asked = isOurs ? control(wanted) : null;
      const was = isOurs && !isOver && under ? (has(under.node) ? under.node : control(under.key)) : null;
      const kept = asked ?? (has(at) ? at : control(key) ?? was);
      const inGroup = () => group?.isConnected && [...group.querySelectorAll('[data-focus]')].find(isSeen);
      const next = kept ?? heirs.map(control).find(Boolean) ?? (had ? instead.map(control).find(Boolean) ?? (inGroup() || otherwise(instead)) : null);
      if (next && next !== focused()) { next.focus({ preventScroll: true }); if (keyOf(next) !== key) put = { node: next }; }
      if (asked) reveal(asked.closest('.answer') ?? asked); else if (next && !kept) reveal(next);   // (the page may have been scrolled past it)
      if (caret && next === at) at.setSelectionRange(...caret);
      gone = had && !container.contains(focused());
      if (!isOver) under = null;
      if (!container.inert && !isOver) { instead = []; wanted = null; }     // (while it's locked, or something lies over it, nothing there takes the focus)
    };
  }

  // While it's locked nothing can be changed. Afterwards the focus is where it was, or where it goes when that is gone or not seen
  // any more. home: the key for when there is nowhere else; inLeftOut(): gives it to what has its own focus, if that is still open.
  function lock(on, { home, inLeftOut }) {
    if (on === container.inert) return;
    const at = focused();
    if (on) lockedAt = container.contains(at) ? { node: at, key: keyOf(at), isLeftOut: leaveOut(at) } : null;
    container.inert = on;
    if (on || !lockedAt) return;
    const { node, key, isLeftOut } = lockedAt, was = node.isConnected && isSeen(node) ? node : isLeftOut ? null : control(key);
    if (was) was.focus({ preventScroll: true });
    else if (!isLeftOut || !inLeftOut()) { gone = true; if (!instead.length) instead = [home]; redraw(); }
  }

  // Something lies over all the rest from now on, and that is inert by now: `first` is the key of who gets the focus in there, unless it's
  // elsewhere on the host's page. Again with each drawing while it's there. null: it goes with the drawing that is under way, and the focus is where it was,
  // or where something wanted it meanwhile. pressed: the key of what was clicked last (WebKit gives a button no focus for that).
  function over(first, pressed = null) {
    if (!first) { isOver = false; return; }
    const at = focused(), isOurs = container.contains(at), next = control(first);
    if (!isOver) under = isOurs ? { node: at, key: keyOf(at) } : { node: null, key: pressed };
    isOver = true;
    if (!next || !(isOurs ? isBehind(at) : isFree())) return;
    next.focus({ preventScroll: true });
    put = { node: next };
  }

  return {
    focused, control, isFree, before, lock, over,
    lost(...keys) { instead = keys; redraw(); },
    goTo(key) { wanted = key; redraw(); },
    // For what takes its time: whoever has gone on to something else meanwhile stays there. (Where it was can have gone, and then the menu itself
    // has moved it, or nothing has it.)
    held() {
      const node = focused(), key = keyOf(node), was = put;
      return () => isFree() || (key ? keyOf(focused()) === key : focused() === node) || (put !== was && focused() === put.node);
    },
    wasIn() { gone = true; },                 // it was in something that has just been taken away
  };
}

// How far these are scrolled. The function it gives puts them back: WebKit (the Mac app, Safari) starts one over when what is in it is
// replaced inside a size container, and Chrome moves it after the row that had the focus.
export function scrolls(nodes) {
  const were = nodes.map(node => [node, node.scrollTop, node.scrollLeft]);
  return () => { for (const [node, top, left] of were) { if (node.scrollTop !== top) node.scrollTop = top; if (node.scrollLeft !== left) node.scrollLeft = left; } };
}
