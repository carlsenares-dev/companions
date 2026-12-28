// A frame with a page of its own in it, because a page can hold only one runtime: the editors' live preview (stage.html, with
// stage-link.js at this end) and the menu's big picture (scene.html, scene-link.js). This is what both have in common: it makes
// the frame, counts each load, watches that it lives and says when another one is needed. What is said between the two ends, and
// what the next frame has to be told again, is up to whoever uses it.
//
//   const link = createFrameLink(element, { page, label, hears, lost, rests })
//
//   page       the address (a URL). The frame gets its number behind a "#"
//   hears      { type(data) }: the messages this end knows, "ready" the first of each frame. No other gets here
//   lost()     this one has said nothing for too long, or asked for it: load() makes another, with more time to answer
//   rests()    whether it is to rest is perhaps another answer now, or its end was: resting()
//
//   link.load()         a frame, in the place of the one there is
//   link.unload()       it goes, and its runtime with its page
//   link.put(type, data)
//   link.rest(on)       covered by something, or in the background. Out of sight and with the page hidden it rests by itself
//   link.box()          where the frame is on the page
//   link.destroy()      for good
//   link.there, link.ready, link.resting, link.number
//
// Every message has the number of the frame ("stage"), and both ends take only those from each other's window, their own origin
// and that number.
const LOST = 3000;                                             // ms without a sign of life until the frame is loaded again
const LOADING = 10000;                                         // ... while it loads
const MOST = 8;                                                // times as much time as that, at most: twice as much after each time it was lost
const STEADY = 60000;                                          // ms it has to live until it's trusted as at first
const WATCH = 1000;
let frames = 0;                                                // every load has its own number

export function createFrameLink(parent, { page, label = '', hears, lost, rests }) {
  let frame = null, number = 0, ready = false, gone = false, watching = 0;
  let wantsRest = false, seen = true, beatAt = 0, watchedAt = 0, loadedAt = 0, patience = 1;
  const resting = () => wantsRest || !seen || document.hidden;

  function load() {
    unload();
    number = ++frames;
    frame = document.createElement('iframe');
    frame.title = label; frame.tabIndex = -1;
    // (Nothing in it is there to be clicked, and it's a page of its own: a file dropped on it, another finger or the keyboard
    // after a click would be gone from this one.)
    Object.assign(frame.style, { display: 'block', width: '100%', height: '100%', border: '0', pointerEvents: 'none' });
    frame.src = `${page.href}#${number}`;
    beatAt = watchedAt = loadedAt = performance.now();
    seeing.observe(frame);
    parent.append(frame);
    checkWatch();
  }
  function unload() {
    if (!frame) return;
    seeing.unobserve(frame);
    frame.remove();                                            // (its runtime ends with its page: stage.js, scene.js)
    frame = null; ready = false;
    checkWatch();
  }
  // (A function with a body, so that WebKit names this window as the source: see tell in stage.js.)
  function put(type, data) { frame.contentWindow.postMessage({ stage: number, type, ...data }, location.origin); }

  const OWN = { ready() { ready = true; hears.ready(); }, beat() {}, again() { lost(); } };
  const known = type => [OWN, hears].find(all => Object.hasOwn(all, type));
  function heard({ source, origin, data }) {
    if (!frame || source !== frame.contentWindow || origin !== location.origin || data?.stage !== number || !known(data.type)) return;
    beatAt = performance.now();
    if (beatAt - loadedAt > STEADY) patience = 1;
    known(data.type)[data.type](data);
  }

  // ---------- whether it lives ----------
  function checkWatch() {
    if (frame && !resting()) watching ||= setInterval(watch, WATCH);
    else { clearInterval(watching); watching = 0; }
  }
  function rested() {
    if (gone) return;
    beatAt = performance.now();
    checkWatch();
    rests();
  }
  function watch() {
    const now = performance.now(), late = now - watchedAt > 2.5 * WATCH;
    watchedAt = now;
    if (!frame) return;
    if (late || resting()) { beatAt = now; return; }           // (this page was held up itself)
    if (now - beatAt <= (ready ? LOST : LOADING) * patience) return;
    // Nothing it was told to draw can be to blame: what never ends would hold this page up as well. The computer is busy or was
    // asleep, or the frame is gone, so the next one gets more time.
    patience = Math.min(2 * patience, MOST);
    lost();
  }
  const seeing = new IntersectionObserver(entries => {
    const now = entries.at(-1).isIntersecting;
    if (now !== seen) { seen = now; rested(); }
  });
  addEventListener('message', heard);
  document.addEventListener('visibilitychange', rested);

  return {
    load, unload, put,
    rest(on) { wantsRest = !!on; rested(); },
    box: () => frame.getBoundingClientRect(),
    get there() { return !!frame; },
    get ready() { return ready; },
    get resting() { return resting(); },
    get number() { return number; },
    destroy() {
      gone = true;
      removeEventListener('message', heard);
      document.removeEventListener('visibilitychange', rested);
      unload();
      seeing.disconnect();
    },
  };
}
