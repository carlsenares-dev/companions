// Where the keyboard's focus is in the menu, and where it goes when the control it was on is gone. Everything that takes the focus
// has a key (data-focus) that finds it again after a drawing:
//   data-focus    what this control is called, also when it's another element the next time
//   data-opener   on a small menu: the key of what opened it, where the focus goes when it closes
//   data-else     on something that is only there for a while: the key of who has the focus afterwards
//
//   const focus = createFocus({ root, container, … })
//   const after = focus.before(); …draw…; after();      a drawing keeps the focus, and the caret in what is being written
//   focus.lost('roster:bit', …)                         it's about to go: the first of these that is there gets it (redraws)
//   focus.goTo('made:app')                              something needs an answer: it goes there from wherever it is in the menu
//   const isStill = focus.held(); …; isStill()          whether nobody has moved it by hand since
//   focus.lock(on)                                      nothing can be used; afterwards it is where it was
//
// Outside the menu it's left alone: when it is elsewhere on the host's page by then, it stays there.

// root: what the host gave (an element or a ShadowRoot); container: the menu in it, whose `inert` is the lock.
// leaveOut(node): inside something that has its own focus (an open editor).
// otherwise(keys): an element for when none of these keys is there. reveal(node): brings it into view. redraw(): draws soon.
export function createFocus({ root, container, redraw, leaveOut = () => false, otherwise = () => null, reveal = node => node.scrollIntoView({ block: 'nearest' }) }) {
  let gone = false, instead = [], wanted = null, lockedAt = null, put = null;   // lockedAt: { node, key, isLeftOut }. put: { node }, where the menu has moved it last
  const focused = () => (root.getRootNode?.() ?? document).activeElement;
  const isSeen = node => node.getClientRects().length > 0;
  const control = key => (key ? [...container.querySelectorAll(`[data-focus="${CSS.escape(key)}"]`)].find(node => !leaveOut(node) && isSeen(node)) ?? null : null);
  // Nothing on the page has it.
  const isFree = () => !document.activeElement || document.activeElement === document.body ||
    (document.activeElement === container.getRootNode().host && !focused());
  const inside = (node, selector) => {
    const found = node?.closest?.(selector);
    return container.contains(found) ? found : null;
  };
  const keyOf = node => inside(node, '[data-focus]')?.dataset.focus;

  function before() {
    const now = focused(), at = leaveOut(now) ? null : now, key = keyOf(at), opener = inside(at, '.pop')?.dataset.opener ?? inside(at, '[data-else]')?.dataset.else;
    const group = control(opener)?.closest('section');
    const caret = at?.matches?.('input[type="text"]') ? [at.selectionStart, at.selectionEnd] : null;
    const had = container.contains(at) || (gone && isFree());
    return () => {
      const asked = had || isFree() ? control(wanted) : null, kept = asked ?? (at?.isConnected && container.contains(at) && isSeen(at) ? at : control(key));
      const inGroup = () => group?.isConnected && [...group.querySelectorAll('[data-focus]')].find(isSeen);
      const next = kept ?? control(opener) ?? (had ? instead.map(control).find(Boolean) ?? (inGroup() || otherwise(instead)) : null);
      if (next && next !== focused()) { next.focus({ preventScroll: true }); if (keyOf(next) !== key) put = { node: next }; }
      if (asked) reveal(asked.closest('.answer') ?? asked); else if (next && !kept) reveal(next);   // (the page may have been scrolled past it)
      if (caret && next === at) at.setSelectionRange(...caret);
      gone = had && !container.contains(focused());
      if (!container.inert) { instead = []; wanted = null; }     // (while it's locked nothing takes the focus)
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

  return {
    focused, control, isFree, before, lock,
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
