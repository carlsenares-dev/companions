// Where this page takes clicks, as the app may believe it: a lease that runs out. Each message is the whole list, with which
// loading of the page it is from, which stretch between two pauses, and a number that counts up. It goes out at once when the
// list changes (also the last, empty one), and again before a second is over while there is any, so the app hears that the page
// still lives; after three seconds without one the app takes no more clicks for it (src-tauri/src/overlay/lease.rs).
//
// The timer draws nothing and waits for no frame: a page that is only slow keeps its clicks. While paused nothing is sent, and
// afterwards the first list the runtime gives brings the clicks back.
export const AGAIN_AFTER = 700;              // ms: four times in the app's three seconds

export function createLease({ page, send, set = setTimeout, clear = clearTimeout }) {
  let stretch = null, seq = 0;               // stretch: null while paused
  let regions = null, key = '[]', timer = null;   // the list, and as it was sent last (the app has none to begin with)
  function tell() {
    clear(timer);
    timer = regions.length ? set(tell, AGAIN_AFTER) : null;
    send({ page, stretch, seq: ++seq, regions });
  }
  return {
    // The list now (regions.js).
    give(list) {
      if (stretch === null) return;
      const now = JSON.stringify(list);
      if (now === key) return;
      key = now; regions = list;
      tell();
    },
    // From here on: after a pause, with the number the app gave this stretch.
    begin(number) { stretch = number; key = '[]'; },
    pause() { stretch = null; key = '[]'; clear(timer); timer = null; },
  };
}
