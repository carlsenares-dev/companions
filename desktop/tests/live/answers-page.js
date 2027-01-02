// In the settings window's page while it is measured (answers.mjs puts it there, and no app people install has it):
// how long a click on an entry of the companion list takes. It starts with the click and is over when the
// companion's page is there, with its name and its picture, has been drawn, and the window takes the next click:
// nothing holds the page up any more. It says so in the debug log:
//   {"kind":"ready","ms":2100,"title":"Everyone"}           the page that is open at the start, since the window began to load
//   {"kind":"answered","id":"bee","ms":480,"drawn":130}     drawn: when the page was there and drawn, before all else it did
//   {"kind":"answered","id":"bee","ms":null,"why":"..."}    not within a minute
// And a click on Everyone gives the page work for two seconds without a break, half a second later (opening.mjs: who else
// stands still meanwhile?):
//   {"kind":"busy","ms":2000}                               when it is done
(() => {
  const HELD_UP = 100;   // ms: a click that waits no longer than this feels answered at once
  const CALM = 1000;     // ms without being held up: what a click set off is over then
  const LIMIT = 60000;
  const WORKS = 2000;
  const { invoke } = window.__TAURI__.core, log = entry => invoke('debug_log', { entry }).catch(() => {});
  const title = () => document.querySelector('.page h1')?.textContent ?? null;
  // (Everyone at the start, with their pictures in the list; and a companion's page, with it in its skins.)
  const isUp = () => title() !== null && document.querySelector('.list canvas') !== null, isOpen = name => title() === name && document.querySelector('.page .choice canvas') !== null;

  let latest = 0;
  // Waits until `there()` and until the page is calm; `say` gets how long both took since `from`.
  function settles(from, there, say) {
    const mine = ++latest;
    let drawn = null, free = from, last = from;
    // (In one frame it is there, and when the next one begins, that one has been drawn.)
    const frame = () => { if (mine === latest) requestAnimationFrame(there() ? () => { drawn = performance.now(); } : frame); };
    requestAnimationFrame(frame);
    (function beat() {
      if (mine !== latest) return;
      const now = performance.now();
      if (now - last > HELD_UP) free = now;
      last = now;
      if (drawn !== null && now - Math.max(drawn, free) >= CALM) return say({ ms: Math.round(Math.max(drawn, free) - from), drawn: Math.round(drawn - from) });
      if (now - from > LIMIT) return say({ ms: null, why: drawn === null ? `its page is not there and drawn (it shows ${title()}${document.hidden ? ', and nobody can see the window' : ''})` : 'something holds the window up all the time' });
      setTimeout(beat, 5);
    })();
  }

  settles(0, isUp, found => log({ kind: 'ready', ...found, title: title() }));
  // (Before the menu hears of the click: its own work on it counts.)
  addEventListener('click', event => {
    const entry = event.target.closest?.('[data-focus^="roster:"]');
    if (!entry) return;
    const from = performance.now(), name = entry.querySelector('.name').title;
    settles(from, () => isOpen(name), found => log({ kind: 'answered', id: entry.dataset.focus.slice('roster:'.length), ...found }));
  }, { capture: true });
  addEventListener('click', event => {
    if (event.target.closest?.('[data-focus="everyone"]')) setTimeout(() => { for (const end = performance.now() + WORKS; performance.now() < end;); log({ kind: 'busy', ms: WORKS }); }, 500);
  }, { capture: true });
})();
