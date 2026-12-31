// What the big snowballs ask of the app (`bigSnow` in runtime/README.md; src-tauri/src/overlay/cover.rs answers). They cover much of the screen for some seconds, so
// they come only while nobody else could be watching it.
//
//   alone()       true, false, or null: it isn't known (yet). The first question starts the look at the microphone and the camera, and it ends some seconds
//                 after the last one: nobody looks all day long.
//   covers(what)  'building' or 'glass' as they come, false when all of it is gone. Meanwhile the page hears of work at once, and with 'glass' nothing here
//                 takes a click: `free()`, and `changed()` is called when that changes.
//
// Whoever covers goes on asking alone(), in every frame. Once it doesn't (it failed, or the page stands still), it is over here, too.
const AGAIN = 1000;                          // ms: how often the app is asked meanwhile (it holds a question for three seconds)
const FRESH = 1500;                          // ms: an answer that is older than this is none
const SILENT = 2000;                         // ms: as long as this without a question, and nobody wants to know any more

// (`wall`: the computer's time. An answer brings its own, since it can lie here a while until the page comes to it, or while the computer sleeps.)
export function createBigSnow({ page, ask, changed, now = () => performance.now(), wall = () => Date.now(), later = setTimeout }) {
  let answer = null, from = -Infinity, asked = -Infinity, state = false, timer = null, seq = 0;
  let no;                                    // a no that nobody has heard yet: a yes can follow before the next frame
  const wanted = () => now() - asked < SILENT;
  const send = () => ask({ page, seq: ++seq, snow: !wanted() ? 'over' : state ? 'comes' : 'none' });
  function goesOn() {
    timer = null;
    send();
    if (wanted()) timer = later(goesOn, AGAIN); else end();
  }
  function end() { answer = null; become(false); }
  function become(next) {
    const before = state;
    state = next;
    if ((before === 'glass') !== (state === 'glass')) changed();
    return before;
  }
  return {
    alone() {
      const first = !wanted();
      asked = now();
      if (first) { answer = null; from = -Infinity; no = undefined; timer ??= later(goesOn, 0); }
      if (no !== undefined) { const unheard = no; no = undefined; return unheard; }
      return Math.abs(wall() - from) < FRESH ? answer : null;
    },
    covers(what) {
      const before = become(what === 'building' || what === 'glass' ? what : false);
      if (!before !== !state && wanted()) send();
    },
    // The app's answer, as it was at that time.
    heard(is, at) {
      if (at < from) return;                 // (overtaken)
      answer = typeof is === 'boolean' ? is : null; from = at;
      if (answer !== true) no = answer;
    },
    // The page stands still from now on: what it knows is old when it goes on.
    forget() { answer = no = null; },
    // Whether clicks go to what lies below, whoever stands there.
    free: () => state === 'glass' && wanted(),
  };
}
