// The settings window is about to close: what is typed or on its way is brought to an end first, and what
// couldn't be saved is said before it's gone. No page in here.
//
// The app asks with a ticket and waits three seconds at most (src-tauri/src/panel.rs). The page takes over what is
// typed, takes no more changes, waits for everything it has asked the app for, and answers: close, or stay when
// something didn't work or takes too long. Then the window stays open once, says what isn't saved, and can be
// used again. The next time it closes, whatever the page answers: unless nothing was unsaved in between. The page
// tells the app that by answering once more, now with close, and takes back what it said wasn't saved.
//
// So all that isn't saved has to be said the first time. What that is the page knows by itself (`known`), for the app
// may be the one that doesn't answer. Each thing is { about, why, of }: about: its name, or null when `why` is all there is to
// say. why: null while nobody knows. of: which one it is, for one that is under way and unfinished at the same time: it's said
// once, with why when that's known. (Two changes of one thing that were both refused are both said, when they are said in other words.)
const LIMIT = 700;   // ms: the page's answer has to be there well before the app stops waiting, also when it was busy first
const EVERY = 250;   // ms: how often it looks whether anything is still unsaved, after the window stayed open

// menu: { finish(), unsaved(), lock(on) } (ui/panel.js), finish() a promise of words for what somebody colored and would lose
// with the window, or of nothing; sendNow(): sends what would be sent a moment later, so it
// doesn't wait for anything else; settled(): resolves once every other request was answered; notSaved(): the things that aren't saved
// as far as this page knows right now, besides those that are tracked here; answer({ ticket, stay }): a promise; say(words): the words
// above the menu, null for none; text(key): the menu's words (ui/strings.js).
export function createClosing({ menu, sendNow = () => {}, settled, notSaved, answer, say, text, limit = LIMIT, every = EVERY }) {
  const open = new Map();                    // what is under way: its promise -> { about, of }
  let failed = null;                         // what didn't work since the window began to close
  let unsaved = [], lost = [];               // and what wasn't saved by then: that can still come right. lost: what the menu said of that
  let ticket = null, running = null, watching = false;

  // Everything a person changes goes through here: `promise` for its answer (maker/companions.js), which it
  // returns, what it's about, and which one that is.
  function track(about, promise, of = null) {
    // (unsaved: it's on screen now, but not after a restart)
    const done = promise.then(back => back?.refused?.text ?? (back?.unsaved ? text('made.no.on-not-saved') : null), () => text('made.no.failed')).then(why => {
      open.delete(done);
      if (why) failed?.push({ about, why, of });
    });
    open.set(done, { about, of });
    return promise;
  }
  async function everything() {
    const finished = menu.finish();
    sendNow();
    const words = await finished;
    if (words) lost = [{ why: words }];
    while (open.size) await Promise.all(open.keys());
    await settled();
  }
  // What isn't saved right now, without asking anybody.
  function known() {
    const each = new Map();
    for (const one of [...lost, ...open.values(), ...notSaved()]) if (!each.get(one.of ?? one)?.why) each.set(one.of ?? one, one);
    return [...each.values()];
  }
  // The window stayed open. Once nothing is unsaved any more, the app hears that: what isn't saved later is said again.
  async function allSaved() {
    await settled();
    return !running && !open.size && !menu.unsaved() && !notSaved().length;
  }
  const inWords = ({ about, why }) => (about ? `${about}: ${why ?? text('closing.notYet')}` : why);
  // Then nothing that is said is true any more, if that is all it was about. (A change that was refused stays said.)
  const wereSaved = () => unsaved.length > 0 && failed.every(one => unsaved.some(other => inWords(other) === inWords(one)));
  async function untilSaved() {
    if (watching) return;
    watching = true;
    try {
      do await new Promise(resolve => setTimeout(resolve, every)); while (!await allSaved());
      if (wereSaved()) say(null);
      await answer({ ticket, stay: false });
    } finally { watching = false; }
  }
  // (The same thing can fail twice, a drawing's save and its use: said once.)
  const words = () => [...new Set([...failed, ...unsaved].map(inWords)), text('closing.again')].join(' ');

  async function run() {
    failed = [];
    unsaved = [];
    lost = [];
    say(null);
    const all = everything();                // (finish() has read what is typed when it returns, before it waits)
    menu.lock(true);                         // so nothing typed later can be lost
    const inTime = await Promise.race([all.then(() => true), new Promise(resolve => setTimeout(resolve, limit, false))]);
    unsaved = known();
    if (!inTime && !failed.length && !unsaved.length) unsaved = [{ why: text('closing.settings') }];
    const stay = failed.length + unsaved.length > 0;
    try { await answer({ ticket, stay }); } finally { menu.lock(false); }
    if (!stay) return;                       // (still here: somebody asked for the window again meanwhile)
    untilSaved().catch(() => {});    // (the window is gone)
    say(words());
    if (!inTime) all.then(() => { unsaved = known(); say(failed.length + unsaved.length ? words() : null); }, () => {});
  }

  return {
    track,
    // Asked again before the first time is over (the window was opened again and closed again): one answer, for
    // the latest ticket.
    close(asked) {
      ticket = asked;
      return running ??= run().finally(() => { running = null; });
    },
  };
}
