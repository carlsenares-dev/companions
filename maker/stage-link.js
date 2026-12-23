// The live preview in the editor's page: a small frame in which the companion somebody is drawing already
// walks, sits, sleeps and travels. The frame (stage.html) has a runtime of its own, because a page can hold
// only one. This is the end that makes the frame, sends it the designs and watches that it lives.
//
//   const stage = createStage(element, { check, onRefused, onFailed, onState, label })
//   stage.show(design)             returns the design's number, which the answers name
//   stage.drop()                   the newest one can't be shown: those that aren't in the frame yet don't come any more,
//                                  and the one that is there goes on. Returns that one's number (0: none is)
//   stage.play(key, { design })    a move now (a Show me key, or 'hop': once on the spot): resolves to { played, reason }.
//                                  With the number of a design it's played once, as soon as that one is there, and 'dropped'
//                                  when it never will be: a newer one came, drop() was called, or it couldn't be shown.
//                                  Only the last move that was asked for counts
//   stage.wear({ hat, skin })
//   stage.blink()                  it shuts its eyes once, now, long enough to be seen
// Where a pointer is over the frame it says by itself: a companion that plays with one takes that.
//   stage.ground('light' | 'dark' | 'checkered')
//   stage.tour(on)                 the tour that repeats; without it, it plays unless the system asks for less motion
//   stage.rest(on)                 covered by something, or in the background: nothing is drawn, and of the designs
//                                  that come only the newest is taken up, once the rest is over
//   stage.destroy()                for good: whatever is asked of it after that does nothing
//
// check(design) → { design, notes }, or it throws an error with a `code` (maker/stage-check.js). Without
// one there is no preview. The answers are about the newest design only (but for the first 'shown' of a frame
// that had to be loaded again, which names the design that is back):
//   onRefused({ design, code, text, notes })     the check didn't let it through
//   onFailed({ design, code, key, text, empty })  code 'error' (it threw, in the move `key` when it was in
//       one) or 'stuck' (the frame stopped answering). The last good design is back, or `empty`.
//   onState({ state, … })  'loading', 'shown' (with design, notes, still, size, keys and noRoom: the moves
//       that don't fit), 'playing' (with key, null when it's over) or 'empty'
const SPACING = 150;                                           // ms between two designs at least
const LOST = 3000;                                             // ms without a sign of life until the frame is loaded again
const LOADING = 10000;                                         // ... while it loads
const TRIES = 2;                                               // times it is loaded again for the same design
const WATCH = 1000;
const PAGE = new URL('./stage.html', import.meta.url);
let frames = 0;                                                // every load has its own number

export function createStage(parent, { check, onRefused = () => {}, onFailed = () => {}, onState = () => {}, label = '' } = {}) {
  if (typeof check !== 'function') throw new Error('A preview needs a check for the designs it is given.');
  let frame = null, number = 0, ready = false, gone = false;
  let count = 0, answered = 0;                                 // the newest design's number, and the last one with an answer
  let waiting = null, sending = false, sentAt = -SPACING;      // the design to send next: { n, text }
  let checking = null;                                         // the one that is being checked, as long as it's wanted
  let onIt = null, good = null, again = null;                  // what this frame has, what was drawn, and what to begin with
  let bringing = 0;                                            // the number of the one it begins with, until that has its answer
  let told = 0;                                                // the newest design a frame has said something about
  const sent = new Map(), stuck = new Map();                   // n -> its text, until something newer is good; n -> how often it was lost
  const kept = new Map(), calls = new Map();                   // type -> what holds until it's changed; call -> a move's answer
  let asked = null, called = 0;                                // the move to play once the design is there: { key, answer, design }
  let wantsRest = false, seen = true, beatAt = 0, watchedAt = 0;

  // (A function with a body, so that WebKit names this window as the source: see tell in stage.js.)
  function put(type, data) { frame.contentWindow.postMessage({ stage: number, type, design: onIt?.n ?? 0, ...data }, location.origin); }
  const resting = () => wantsRest || !seen || document.hidden;
  const open = () => ready && !bringing && !resting();         // whether a new design can go out

  // ---------- the frame ----------
  function load(first) {
    unload();
    again = first;
    onIt = null; ready = false; bringing = 0; number = ++frames;
    frame = document.createElement('iframe');
    frame.title = label; frame.tabIndex = -1;
    // (Nothing in it is there to be clicked, and it's a page of its own: a file dropped on it, another finger or the keyboard
    // after a click would be gone from this one.)
    Object.assign(frame.style, { display: 'block', width: '100%', height: '100%', border: '0', pointerEvents: 'none' });
    frame.src = `${PAGE.href}#${number}`;
    beatAt = watchedAt = performance.now();
    seeing.observe(frame);
    parent.append(frame);
    queueMicrotask(() => { if (!gone) onState({ state: 'loading' }); });   // (the first time, after createStage has returned)
  }
  function unload() {
    if (!frame) return;
    seeing.unobserve(frame);
    frame.remove();                                            // (its runtime ends with its page: stage.js)
    frame = null; ready = false;
    for (const answer of calls.values()) answer({ played: false, reason: 'paused' });
    calls.clear();
  }
  const HEARS = {
    ready() {
      ready = true;
      for (const [type, data] of kept) put(type, data);
      if (resting()) put('rest', { on: true });
      // The last good one first: a newer one that fails then has something to come back to.
      if (again) { bringing = again.n; send(again); }
      again = null;
      pump(); ask();
    },
    beat() {},
    again() {
      if (onIt?.n > told) waiting ??= onIt;                    // (nobody knows yet whether that one is good)
      load(good);
    },
    shown({ design, notes, still, size, keys, noRoom }) {
      if (sent.has(design)) {
        good = { n: design, text: sent.get(design) };
        for (const n of sent.keys()) if (n < design) sent.delete(n);
      }
      if (newest(design) || design === bringing) onState({ state: 'shown', design, notes, still, size, keys, noRoom });
      brought(design);
      ask();
    },
    refused({ design, code, text, notes }) {
      unasked(design);
      if (newest(design)) onRefused({ design, code, text, notes });
      brought(design);
    },
    failed({ design, key, text, empty }) {
      unasked(design);
      if (newest(design)) onFailed({ design, code: 'error', key, text, empty });
      if (empty) emptied();
      brought(design);
    },
    playing({ key }) { onState({ state: 'playing', key }); },
    played({ call, played, reason }) { calls.get(call)?.({ played, reason }); calls.delete(call); },
  };
  function heard({ source, origin, data }) {
    if (!frame || source !== frame.contentWindow || origin !== location.origin || data?.stage !== number || !Object.hasOwn(HEARS, data.type)) return;
    beatAt = performance.now();
    HEARS[data.type](data);
  }
  function brought(n) { told = Math.max(told, n); if (n === bringing) { bringing = 0; pump(); ask(); } }
  // Answers about an older design than the last one shown to it say nothing about what is drawn now.
  function newest(n) {
    if (n !== count) return false;
    answered = n;
    return true;
  }
  function emptied() {
    good = null;
    if (!gone && answered === count) onState({ state: 'empty' });
  }

  // ---------- designs ----------
  function show(design) {
    if (gone) return 0;
    unasked(count);
    const n = ++count;
    let text;
    try { text = JSON.stringify(design); } catch { /* not data: it goes on as nothing, which no check lets through */ }
    waiting = { n, text: text ?? 'null' };
    if (!frame) load(null);
    pump();
    return n;
  }
  function drop() {
    waiting = checking = null;
    unasked(count);
    return (onIt ?? again ?? good)?.n ?? 0;
  }
  // The newest one goes out, SPACING after the one before; whatever came in between, during its check or
  // during a rest, is left out.
  async function pump() {
    if (sending || !waiting || !open()) return;
    sending = true;
    const early = sentAt + SPACING - performance.now();
    if (early > 0) await new Promise(done => setTimeout(done, early));
    if (waiting && open()) {
      const next = checking = waiting, at = number;
      waiting = null;
      try {
        const checked = await check(JSON.parse(next.text));
        if (checking !== next || waiting) { /* it isn't the newest any more */ }
        else if (at === number && open()) send({ n: next.n, text: JSON.stringify(checked.design) });
        else waiting ??= next;                                 // (another frame meanwhile, or a rest: after that)
      } catch (e) {
        if (!gone && checking === next) {
          unasked(next.n);
          if (newest(next.n)) onRefused({ design: next.n, code: String(e?.code ?? 'unreadable'), text: String(e?.message ?? e), notes: [] });
        }
      }
    }
    sending = false; checking = null;
    if (gone) return;
    pump(); ask();
  }
  function send(design) {
    sentAt = performance.now();
    onIt = design;
    sent.set(design.n, design.text);
    put('design', { design: design.n, text: design.text });
  }

  // ---------- what it does and wears ----------
  function keep(type, data) { if (gone) return; kept.set(type, data); if (ready) put(type, data); }
  function play(key, { design = 0 } = {}) {
    return new Promise(answer => {
      if (gone) { answer({ played: false, reason: 'paused' }); return; }
      asked?.answer({ played: false, reason: 'replaced' });
      asked = null;
      if (design && design !== count) { answer({ played: false, reason: 'dropped' }); return; }
      asked = { key, answer, design };
      ask();
    });
  }
  // Once the newest design is on its way, or, asked for with a design, once that is drawn (which it can be already).
  // During a rest nothing is played.
  const isThere = () => ready && !bringing && onIt?.n === count && good?.n === count;
  function ask() {
    if (!asked || (asked.design ? !isThere() : !resting() && (!ready || waiting || sending))) return;
    const { key, answer } = asked, call = ++called;
    asked = null;
    if (resting()) { answer({ played: false, reason: 'paused' }); return; }
    calls.set(call, answer);
    put('play', { key, call });
  }

  // The design a move was asked for with won't be there any more.
  function unasked(n) {
    if (!asked?.design || asked.design !== n) return;
    const { answer } = asked;
    asked = null;
    answer({ played: false, reason: 'dropped' });
  }

  // ---------- the pointer ----------
  // (The frame takes no part in clicks and doesn't hear of a pointer over it. A finger isn't one: it's gone when it lets go.)
  function points({ pointerType, clientX, clientY }) {
    if (pointerType === 'touch' || !frame) return;
    const { left, top, width, height } = frame.getBoundingClientRect(), at = [clientX - left, clientY - top];
    if (at[0] >= 0 && at[1] >= 0 && at[0] < width && at[1] < height) keep('pointer', { at }); else leaves();
  }
  function leaves() { if (kept.get('pointer')?.at) keep('pointer', { at: null }); }

  // ---------- whether it lives ----------
  function rested() {
    if (gone) return;
    beatAt = performance.now();
    if (ready) put('rest', { on: resting() });
    pump(); ask();
  }
  function watch() {
    const now = performance.now(), late = now - watchedAt > 2.5 * WATCH;
    watchedAt = now;
    if (!frame) return;
    if (late || resting()) { beatAt = now; return; }           // (this page was held up itself)
    if (now - beatAt > (ready ? LOST : LOADING)) lost();
  }
  function lost() {
    const last = onIt ?? again ?? good, n = last?.n ?? 0, times = (stuck.get(n) ?? 0) + 1;
    stuck.set(n, times);
    const worked = n === (good?.n ?? 0);
    if (worked && times <= TRIES) { load(good); return; }      // the same again
    // It never got as far as a picture, or it was lost once too often. Without a design it's the empty
    // frame that doesn't come: the next design tries again.
    if (worked) good = null;
    const about = n || waiting?.n || 0;
    if (n) load(good); else { unload(); stuck.delete(0); waiting = null; }
    unasked(about);
    if (newest(about)) onFailed({ design: about, code: 'stuck', key: null, text: '', empty: !good });
    if (!good) emptied();
  }

  const seeing = new IntersectionObserver(entries => {
    const now = entries.at(-1).isIntersecting;
    if (now !== seen) { seen = now; rested(); }
  });
  addEventListener('message', heard);
  parent.addEventListener('pointermove', points);
  parent.addEventListener('pointerleave', leaves);
  document.addEventListener('visibilitychange', rested);
  const watching = setInterval(watch, WATCH);
  load(null);

  return {
    show, drop, play,
    wear: ({ hat = 'none', skin = 'original' } = {}) => keep('wear', { hat, skin }),
    blink() { if (ready && !gone) put('blink'); },
    ground: look => keep('ground', { look }),
    tour: on => keep('tour', { on: !!on }),
    rest(on) { wantsRest = !!on; rested(); },
    destroy() {
      if (gone) return;
      gone = true;
      clearInterval(watching);
      removeEventListener('message', heard);
      parent.removeEventListener('pointermove', points);
      parent.removeEventListener('pointerleave', leaves);
      document.removeEventListener('visibilitychange', rested);
      seeing.disconnect();
      unload();
      asked?.answer({ played: false, reason: 'paused' });
      asked = waiting = null;
    },
  };
}
