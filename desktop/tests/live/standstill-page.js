// In the overlay's page and in the settings window's while it is measured whether the companions stand still as that window opens
// (standstill.mjs puts it there, and no app people install has it). Both say in the debug log when nothing could run in them for a while:
//   {"kind":"stuck","from":9000,"to":9400}
// and the settings window's page how far it is:
//   {"kind":"mark","what":"begins","at":120}
//     begins                   this script runs
//     frame                    the first frame it is asked for
//     first-contentful-paint   WebKit's own word for it
//     menu                     the menu is there, with the name of its page
//     drawn                    the frame with that is over
//     seen, hidden             somebody can see the window now, or nobody
//     shown, drawn again       what was held back comes, and its frame is over
// All times are on the page's clock, and `now` is when the line was sent.
//
// What is behind a "?" in the settings window's address holds a part of it back until a while after the menu is there:
//   ?later      the whole menu isn't painted: the window has its ground alone
//   ?parts      the page beside the list isn't painted, nor the big picture that lies over it
//   ?pictures   no picture is drawn or painted, and the frame with the big one isn't loaded
(() => {
  const BEAT = 20, STUCK = 100, LATER = 1000;   // ms
  const { invoke } = window.__TAURI__.core, now = () => performance.now();
  const log = entry => invoke('debug_log', { entry: { ...entry, now: now() } }).catch(() => {});
  const mark = (what, at = now()) => log({ kind: 'mark', what, at });

  // (A page nobody can see has its timers held back by the system.)
  let last = now(), wasHidden = document.hidden;
  setInterval(() => {
    const at = now();
    if (at - last > STUCK && !document.hidden && !wasHidden) log({ kind: 'stuck', from: last, to: at });
    last = at; wasHidden = document.hidden;
  }, BEAT);
  if (document.getElementById('stage')) return;

  mark('begins');
  const whenDrawn = what => requestAnimationFrame(() => requestAnimationFrame(() => mark(what)));
  requestAnimationFrame(() => mark('frame'));
  document.addEventListener('visibilitychange', () => mark(document.hidden ? 'hidden' : 'seen'));
  new PerformanceObserver(list => { for (const { name, startTime } of list.getEntries()) mark(name, startTime); }).observe({ type: 'paint', buffered: true });
  const panel = document.getElementById('panel');
  if (!panel) return;

  const asked = location.search.slice(1), waiting = [], sheet = new CSSStyleSheet();
  const held = { later: '#panel', parts: '#panel :is(.page, .little)', pictures: '#panel :is(canvas, iframe)' }[asked];
  if (held) {
    // (With everything in it: a part can say for itself that it is visible.)
    sheet.replaceSync(`${held}, ${held} * { visibility: hidden !important; }`);
    document.adoptedStyleSheets = [...document.adoptedStyleSheets, sheet];
  }
  if (asked === 'pictures') {
    const views = IntersectionObserver.prototype, { observe } = views, frames = HTMLIFrameElement.prototype, src = Object.getOwnPropertyDescriptor(frames, 'src');
    views.observe = function (one) { waiting.push(() => observe.call(this, one)); };
    Object.defineProperty(frames, 'src', { ...src, set(to) { waiting.push(() => src.set.call(this, to)); } });
    waiting.push(() => { views.observe = observe; Object.defineProperty(frames, 'src', src); });
  }
  const show = () => {
    document.adoptedStyleSheets = document.adoptedStyleSheets.filter(one => one !== sheet);
    for (const go of waiting) go();
    mark('shown');
    whenDrawn('drawn again');
  };
  const isThere = () => panel.querySelector('.page h1')?.textContent;
  const watch = new MutationObserver(() => {
    if (!isThere()) return;
    watch.disconnect();
    mark('menu');
    whenDrawn('drawn');
    if (held) setTimeout(show, LATER);
  });
  watch.observe(panel, { childList: true, subtree: true, characterData: true });
})();
