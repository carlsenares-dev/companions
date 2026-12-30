// The settings window is about to close, or the whole app to quit: what is typed or on its way is brought to an end
// first, and what couldn't be saved is said before it's gone. No page in here.
//
// The app asks with a ticket and waits three seconds at most (src-tauri/src/panel.rs). The page takes over what is
// typed, takes no more changes, waits for everything it has asked the app for, as long as the app says, and answers:
// close, or stay when something didn't work or takes too long. Then the window stays open once, says what isn't saved,
// and can be used again. The next time it closes, whatever the page answers: unless nothing was unsaved in between. The
// page tells the app that by answering once more, now with close, and takes back what it said wasn't saved.
//
// Whether it was the window that should close or the app that should quit, the page learns only from what the app says to
// its answer: Quit can be asked for while the window closes already. The last sentence says how to do it all the same.
//
// So all that isn't saved has to be said the first time. What that is the page knows by itself (`known`), for the app
// may be the one that doesn't answer. Each thing is { about, why, of }: about: its name, or null when `why` is all there is to
// say. why: null while nobody knows. of: which one it is, for one that is under way and unfinished at the same time: it's said
// once, with why when that's known. (Two changes of one thing that were both refused are both said, when they are said in other words.)
const EVERY = 250;   // ms: how often it looks whether anything is still unsaved, after the window stayed open
const READ = 1000;   // ms: what was said for a shorter time nobody can have read (SAME_QUIT in panel.rs, which counts from the answer)

// menu: { finish(), unsaved(), lock(on) } (ui/menu.js), finish() a promise of words for what somebody colored and would lose
// with the window, or of nothing; sendNow(): sends what would be sent a moment later, so it
// doesn't wait for anything else; settled({ closing }): waits for the requests, with a final write on close; notSaved(): the things that aren't saved
// as far as this page knows right now, besides those that are tracked here; answer({ ticket, stay }): a promise of what the window that
// stays held, 'closing' or 'quit', or of nothing; say(words): the words above the menu, null for none; text(key) and
// sentences(...all): the menu's words, and several of them one after the other (ui/strings.js).
export function createClosing({ menu, sendNow = () => {}, settled, notSaved, answer, say, text, sentences = (...all) => all.join(' '), every = EVERY, read = READ }) {
  const open = new Map();                    // what is under way: its promise -> { about, of }
  let failed = null, isRead = 0;             // what didn't work since the window began to close, and from when on somebody can have read that
  let unsaved = [], lost = [];               // and what wasn't saved by then: that can still come right. lost: what the menu said of that
  let ticket = null, until = 0;              // the last one asked for, and when its answer has to be there
  let held = null, running = null, watching = false, heldSince = false;   // (heldSince: again since it last told the app that all is saved)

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
    await settled({ closing: true });
  }
  // What isn't saved right now, without asking anybody.
  function known() {
    const each = new Map();
    for (const one of [...lost, ...open.values(), ...notSaved()]) if (!each.get(one.of ?? one)?.why) each.set(one.of ?? one, one);
    return [...each.values()];
  }
  // The window stayed open. Once nothing is unsaved any more, the app hears that: what isn't saved later is said again.
  async function allSaved() {
    await settled({ closing: false });
    return !running && !open.size && !menu.unsaved() && !notSaved().length;
  }
  const inWords = ({ about, why }) => (about ? `${about}: ${why ?? text('closing.notYet')}` : why);
  // Then nothing that is said is true any more, if that is all it was about. (A change that was refused stays said.)
  const wereSaved = () => unsaved.length > 0 && failed.every(one => unsaved.some(other => inWords(other) === inWords(one)));
  async function untilSaved() {
    heldSince = true;
    if (watching) return;
    watching = true;
    try {
      do {
        do await new Promise(resolve => setTimeout(resolve, every)); while (!await allSaved());
        heldSince = false;
        if (wereSaved()) say(held === 'quit' ? text('closing.saved') : null);
        await answer({ ticket, stay: false });
      } while (heldSince);
    } finally { watching = false; }
  }
  // (The same thing can fail twice, a drawing's save and its use: said once.)
  const words = () => sentences(...new Set([...failed, ...unsaved].map(inWords)), text(held === 'quit' ? 'closing.quitAgain' : 'closing.again'));

  // Whether `all` is through before its time is over. (Which can move while it waits.)
  async function inTime(all) {
    let isThrough = false;
    all.then(() => { isThrough = true; }, () => {});
    for (let left; !isThrough && (left = until - performance.now()) > 0;) await Promise.race([all, new Promise(resolve => setTimeout(resolve, left))]);
    return isThrough;
  }
  async function run() {
    let all, isThrough, stay, asked, answered;
    do {
      if (performance.now() >= isRead) failed = [];
      isRead = Infinity;
      unsaved = [];
      lost = [];
      say(null);
      all = everything();                    // (finish() has read what is typed when it returns, before it waits)
      menu.lock(true);                       // so nothing typed later can be lost
      isThrough = await inTime(all);
      unsaved = known();
      if (!isThrough && !failed.length && !unsaved.length) unsaved = [{ why: text('closing.settings') }];
      stay = failed.length + unsaved.length > 0;
      asked = ticket;
      answered = performance.now();
      try { held = await answer({ ticket: asked, stay }); } finally { menu.lock(false); }
    } while (ticket !== asked);              // (asked again while that was answered: with what isn't saved by now)
    isRead = stay ? answered + read : 0;   // (never later than the app counts: a Quit it asks about after that second gets through)
    if (!stay) return;                       // (still here: somebody asked for the window again meanwhile)
    untilSaved().catch(() => {});    // (the window is gone)
    say(words());
    if (!isThrough) all.then(() => {
      if (ticket !== asked) return;
      const left = known();
      if (failed.length + left.length) { unsaved = left; say(words()); } else if (held !== 'quit') say(null);   // (after Quit it says more: untilSaved)
    }, () => {});
  }

  return {
    track,
    // wait: ms its answer may take. Asked again before the first time is over (the window was opened again and closed again, or
    // the app is to quit now): one answer, for the latest ticket and in its time.
    close(asked, wait) {
      ticket = asked;
      until = performance.now() + wait;
      return running ??= run().finally(() => { running = null; });
    },
  };
}
