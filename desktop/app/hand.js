// What is in the person's hand on this page, as the page and the app speak of it: every grab has one number, wherever it goes. It
// begins here by a press, or the app brings a companion that is in the hand already over from another monitor (`hold`).
//
// The page hears of the release itself, and the app sees the button go up: on another monitor only the app does. So the app says it
// for every grab (`release`), with the place, and whichever comes first counts. What comes for a grab that is over, from either
// side, changes nothing for the next one.
const NATIVE = 'native';                     // the app's cursor as a pointer of the runtime's
const GRABS = 2 ** 20;                       // a page's grabs count up from its own number times this, so no two pages share one

// `tell`: to the app, { grab, turn, active, companion }. `turn` counts how often it went to another monitor.
export function createHand({ page, tell }) {
  let held = null;                           // { grab, turn, pointer, companion }: companion null for a thing (runtime/things.js)
  let coming = null;                         // a companion on its way into the hand here: { event, at, over, gone } (`expect`)
  let last = page * GRABS;                   // the last number given
  let feed = null, browser = null;
  // The browser's pointer whose grab the app ended. The browser may say that release later, or never: until the button is up it
  // counts for nothing.
  let spent = null;

  function over() {
    const { grab, turn, companion } = held;
    held = null;
    tell({ grab, turn, active: false, companion });
  }
  // The app ends the grab: `up` or `cancel`, at that place.
  function end(type, { grab, x, y }) {
    if (coming?.event.grab === grab) { coming.over = true; if (type === 'up') coming.at = { x, y }; }
    if (held?.grab !== grab) return;
    const { pointer } = held;
    held = null;
    if (pointer !== NATIVE) spent = pointer;
    feed?.({ type, x, y, pointerId: pointer });
    if (pointer !== NATIVE) browser?.release(pointer);
  }
  function heard(e, handle) {
    const { type, pointerId } = e;
    if (pointerId !== undefined && pointerId === spent) {
      if (type === 'down' || (type === 'move' && e.pressed === false)) spent = null;
      else return false;
    }
    const took = handle(e);
    if (type === 'down') {
      if (took && !took.over) {
        held = { grab: ++last, turn: 0, pointer: pointerId, companion: took.thing ? null : took };
        tell({ grab: held.grab, turn: 0, active: true, companion: held.companion });
      }
    } else if (held?.pointer === pointerId && (type === 'up' || type === 'cancel' || (type === 'move' && e.pressed === false))) over();
    return took;
  }

  return {
    // The runtime's input (runtime/input.js), with what the app adds.
    input(from, { before = () => true, after = () => {} } = {}) {
      browser = from;
      return {
        // The runtime took a thing out of the hand before its button was let go.
        release(pointerId) {
          if (held?.pointer === pointerId) over();
          browser.release(pointerId);
        },
        subscribe(handle) {
          const stop = browser.subscribe(e => {
            if (!before(e)) return false;
            const took = heard(e, handle);
            after(e, took);
            return took;
          });
          feed = handle;
          return () => { stop(); feed = null; spent = null; if (held) over(); };
        },
      };
    },
    // One of the app's own signals for the runtime.
    feed: e => feed?.(e),

    // An event of the app's the moment it comes, before those that wait for a companion to load. True: that was all.
    expect(event) {
      switch (event.type) {
        case 'hold': coming = { event, at: { x: event.x, y: event.y }, over: false, gone: false }; return false;
        case 'pointer': if (coming) coming.at = { x: event.x, y: event.y }; return false;
        case 'pause': if (coming) coming.over = true; return false;
        case 'remove': case 'vanish': if (coming?.event.id === event.id) coming.gone = true; return false;
        case 'release': end('up', event); return true;
        case 'cancel': end('cancel', event); return true;
        default: return false;
      }
    },
    // What to do with a companion the app put into the hand here, now that it can be shown: null when it has gone on, else where the
    // cursor is by now, and whether it's still in the hand.
    arrives(event) {
      const it = coming?.event === event ? coming : null;
      if (it) coming = null;
      return !it || it.gone ? null : { ...it.at, held: !it.over };
    },
    // The runtime has it in the hand (or it didn't work out: the app hears that).
    holds({ id, grab, turn }, worked) {
      held = { grab, turn, pointer: NATIVE, companion: id };
      if (!worked) over();
    },
    // The grab of a companion that came here in the hand, if it is still in it: the app ends that one. (Of one that began here the app
    // may not know yet, and the browser ends it.)
    brought: () => (held?.pointer === NATIVE ? held.grab : null),
    // That companion isn't in the hand any more: it has another design now, or it stopped. The app hears it.
    lost(id) { if (held?.companion === id) over(); },
    // It went on to another monitor, in the hand (or was taken off the screen): the app knows.
    left(id) { if (held?.companion === id) held = null; },
  };
}
