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
//   stage.loop(id, { design, picture })
//                                  one animation of a design over and over, by its id in the design's "plays", until
//                                  loop(null), a play() that comes to pass, or a newer design without it. With the number of a
//                                  design it begins as soon as that one is there, without one with whichever is, once nothing
//                                  newer is on its way; a newer one with the same animation goes on with it, also when it
//                                  hasn't begun yet. Resolves to { played, reason }: played with its first picture, else why it
//                                  won't be (STAGE.md). Asked for again while it goes on, it just goes on. During a rest it waits.
//                                  picture: the number of the one it begins with in that design, from 0, for one that somebody
//                                  just changed. Only its first round does. Without it, or with one it hasn't got, that's 0 too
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
//   onFailed({ design, code, key, text, empty })  code 'error': it threw, in the move `key` when it was in
//       one. The last good design is back, or `empty`.
// A frame that says nothing any more is loaded again and goes on with what it had; nobody hears of it but by onState.
//   onState({ state, … })  'loading', 'shown' (with design, notes, still, size, keys and noRoom: the moves
//       that don't fit), 'playing' (with key, null when it's over), 'looping' (with key, the id of the animation that
//       goes on over and over now, or null and the reason it's over), 'picture' (with look, that of the picture of it that is on
//       now, or null: only when that's another one) or 'empty'
import { isMadeId } from '../engine/made-name.js';

const SPACING = 150;                                           // ms between two designs at least
const LOST = 3000;                                             // ms without a sign of life until the frame is loaded again
const LOADING = 10000;                                         // ... while it loads
const MOST = 8;                                                // times as much time as that, at most: twice as much after each time it was lost
const STEADY = 60000;                                          // ms it has to live until it's trusted as at first
const WATCH = 1000;
const PAGE = new URL('./stage.html', import.meta.url);
let frames = 0;                                                // every load has its own number

export function createStage(parent, { check, onRefused = () => {}, onFailed = () => {}, onState = () => {}, label = '' } = {}) {
  if (typeof check !== 'function') throw new Error('A preview needs a check for the designs it is given.');
  let frame = null, number = 0, ready = false, gone = false;
  let count = 0, answered = 0;                                 // the newest design's number, and the last one with an answer
  let waiting = null, sending = false, sentAt = -SPACING;      // the design to send next: { n, text }, and once it's checked `plays`, how many pictures each of its animations has, by their ids
  let checking = null;                                         // the one that is being checked, as long as it's wanted
  let onIt = null, good = null, again = null;                  // what this frame has, what was drawn, and what to begin with
  let bringing = 0;                                            // the number of the one it begins with, until that has its answer
  let told = 0;                                                // the newest design a frame has said something about
  const sent = new Map();                                      // n -> what was sent, until something newer is good
  const kept = new Map(), calls = new Map();                   // type -> what holds until it's changed; call -> { answer, id }: who waits, and for which animation if it's one
  let asked = null, called = 0;                                // the move to play once the design is there: { key, answer, design }, or the animation: { id, answer, design, picture }
  let looping = null, resume = null;                           // the id of the animation this frame does over and over (or was told to), and of the one the next frame is to go on with
  let goes = null;                                             // the id of the animation that goes on, as onState heard it last
  let on = null;                                               // the look of the picture that is on, as onState heard it last
  let wantsRest = false, seen = true, beatAt = 0, watchedAt = 0, loadedAt = 0, patience = 1;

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
    beatAt = watchedAt = loadedAt = performance.now();
    seeing.observe(frame);
    parent.append(frame);
    queueMicrotask(() => { if (!gone) onState({ state: 'loading' }); });   // (the first time, after createStage has returned)
  }
  function unload() {
    if (!frame) return;
    seeing.unobserve(frame);
    frame.remove();                                            // (its runtime ends with its page: stage.js)
    frame = null; ready = false;
    for (const { answer } of calls.values()) answer({ played: false, reason: 'paused' });
    calls.clear();
    looping = null;
    if (on) { on = null; queueMicrotask(() => { if (!gone) onState({ state: 'picture', look: null }); }); }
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
    again: anew,
    shown({ design, notes, still, size, keys, noRoom }) {
      if (sent.has(design)) {
        good = sent.get(design);
        for (const n of sent.keys()) if (n < design) sent.delete(n);
      }
      if (newest(design) || design === bringing) onState({ state: 'shown', design, notes, still, size, keys, noRoom });
      if (resume && design === onIt?.n) { looping = resume; put('loop', { id: resume, call: 0 }); resume = null; }   // (before anything newer is there)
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
    picture({ look }) {
      const next = isPictureName(look) ? look : null;
      if (next !== on) onState({ state: 'picture', look: on = next });
    },
    looping({ design, key, reason }) {
      looping = isMadeId(key) ? key : null;
      if (looping) onState({ state: 'looping', design, key: goes = looping, reason }); else isOver(reason, design);
    },
    played({ call, played, reason }) {
      const one = calls.get(call);
      calls.delete(call);
      if (!played && (one ? one.id === looping : !call) && ![...calls.values()].some(({ id }) => id === looping)) looping = null;   // (call 0: the one a frame was to go on with)
      one?.answer({ played, reason });
      isOver(reason);
    },
  };
  // Another frame, which goes on with what this one had.
  function anew() {
    if (onIt?.n > told && !checking) waiting ??= onIt;         // (nobody knows yet whether that one is good. One that is being checked is newer)
    const id = looping ?? resume;
    load(good);
    resume = id;
    isOver('paused');
  }
  function heard({ source, origin, data }) {
    if (!frame || source !== frame.contentWindow || origin !== location.origin || data?.stage !== number || !Object.hasOwn(HEARS, data.type)) return;
    beatAt = performance.now();
    if (beatAt - loadedAt > STEADY) patience = 1;
    HEARS[data.type](data);
  }
  // (The look of a picture: the id of its animation, and a number.)
  const isPictureName = look => typeof look === 'string' && isMadeId(look.slice(0, 15)) && /^-\d{1,3}$/.test(look.slice(15));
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
    if (asked?.id && asked.design) asked.design++; else unasked(count);   // (an animation goes over to the newer one)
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
        else if (at === number && open()) send({ n: next.n, text: JSON.stringify(checked.design), plays: new Map((checked.design?.plays ?? []).map(({ id, steps }) => [id, steps?.length ?? 0])) });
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
    sent.set(design.n, design);
    // (The one that goes on with the animation begins with that picture as it comes, before anything else of it is seen.)
    const picture = asked?.id && !bringing && (asked.design || count) === design.n ? pictureIn(design, asked) : undefined;
    put('design', { design: design.n, text: design.text, ...(picture !== undefined && { begins: { id: asked.id, picture } }) });
  }
  // The picture that is asked for, if that animation of the design has one with that number.
  const pictureIn = ({ plays }, { id, picture }) => (Number.isInteger(picture) && picture >= 0 && picture < plays.get(id) ? picture : undefined);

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
  function loop(id, { design = 0, picture } = {}) {
    return new Promise(answer => {
      const no = reason => answer({ played: false, reason });
      if (gone) { no('paused'); return; }
      if (id !== null && !isMadeId(id)) { no('unknown'); return; }
      if (id === null) {
        if (asked?.id) { asked.answer({ played: false, reason: 'stopped' }); asked = null; }
        looping = resume = null;                               // (a frame that is lost can't say that it has stopped)
        isOver('stopped');
        if (ready) put('loop', { id, call: 0 });
        no('stopped');
        return;
      }
      asked?.answer({ played: false, reason: 'replaced' });
      asked = null;
      if (design && design !== count) { no('dropped'); return; }
      asked = { id, answer, design, picture };
      queueMicrotask(ask);                                     // (of many at once only the last goes out)
    });
  }
  // Once the newest design is on its way, or, asked for with a design, once that is drawn (which it can be already).
  // During a rest nothing is played.
  const isThere = () => ready && !bringing && onIt?.n === count && good?.n === count;
  function ask() {
    if (asked?.id) { askLoop(); return; }
    if (!asked || (asked.design ? !isThere() : !resting() && (!ready || waiting || sending))) return;
    const { key, answer } = asked;
    asked = null;
    if (resting()) { answer({ played: false, reason: 'paused' }); return; }
    put('play', { key, call: calling(answer) });
  }
  // (The one that is there is the last good one, once the frame has said what became of the last that was sent.)
  function askLoop() {
    if (resting() || !(asked.design ? isThere() : ready && !bringing && !waiting && !sending && onIt && told >= onIt.n)) return;
    const { id, answer } = asked, picture = good && pictureIn(good, asked);
    asked = null;
    if (!good?.plays.has(id)) { answer({ played: false, reason: good ? 'unknown' : 'empty' }); return; }
    looping = id;
    put('loop', { id, call: calling(answer, id), design: good.n, ...(picture !== undefined && { picture }) });
  }
  function calling(answer, id) { if (id === resume) resume = null; else noMore('replaced'); calls.set(++called, { answer, id }); return called; }
  // The next frame was to go on with an animation, and isn't any more.
  function noMore(reason) { resume = null; isOver(reason); }
  // Whoever heard that an animation goes on hears that it's over, once, whichever way that came about: its frame says so, or the
  // next one never begins with it. Asked after everything that can be its end.
  function isOver(reason, design = onIt?.n ?? 0) {
    if (!goes || looping || resume) return;
    goes = null;
    onState({ state: 'looping', design, key: null, reason });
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
    if (now - beatAt <= (ready ? LOST : LOADING) * patience) return;
    // No drawing can be to blame: one that never ends would hold this page up as well. The computer is busy or was asleep, or
    // the frame is gone, so the next one gets more time.
    patience = Math.min(2 * patience, MOST);
    anew();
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
    show, drop, play, loop,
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
