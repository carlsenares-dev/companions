// Tells an editor's host of its steps, where what a step comes to is only worked out after it: strokes made quickly one after
// the other are told once, only the newest. And nothing is ever left untold: whoever asks for all there is calls now(), and
// so does the page itself when it's hidden or left, since a page that isn't seen draws no next frame.
//
//   const telling = createTelling(tell)     (after the screen: its own listeners first end what is held)
//   telling.step(about)    a step, for the screen's onStep: a promise of what the host will answer. null, there's nothing to
//                          say, when a newer step comes first
//   telling.now()          what waits is told now
//   telling.waits()        whether there is something the host wasn't told yet
//   telling.end()          no more listeners
// tell(about): tells the host, and gives what it answers.
export function createTelling(tell) {
  let waits = null;
  function now() {
    if (!waits) return;
    const { about, done, fail } = waits;
    waits = null;
    try { done(tell(about)); } catch (error) { fail(error); }
  }
  const leaving = () => { if (document.hidden) now(); };
  addEventListener('pagehide', now);
  document.addEventListener('visibilitychange', leaving);
  return {
    now, waits: () => !!waits,
    step(about) { waits?.done(null); return new Promise((done, fail) => { waits = { about, done, fail }; }); },
    end() { removeEventListener('pagehide', now); document.removeEventListener('visibilitychange', leaving); },
  };
}
