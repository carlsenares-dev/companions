// Where this page takes clicks, as the app may believe it: a lease that runs out. Each message is the whole list, with which
// loading of the page it is from, which stretch between two pauses, and a number that counts up. It goes out at once when the
// list changes (also the last, empty one). Only frames renew it. Even at rest (pacing.js) a picture comes every half
// second, well inside the app's three seconds (src-tauri/src/overlay/lease.rs). Things can give way between frames:
// pass on their changes only while the picture is recent, otherwise let everything through.
const AGAIN_AFTER = 700;                     // ms

export function createLease({ page, send, now = () => performance.now() }) {
  let stretch = null, seq = 0, key = '[]', sent = -Infinity, picture = -Infinity;
  function begin(number) { stretch = number; key = '[]'; picture = -Infinity; }
  return {
    drawn() { if (stretch !== null) picture = now(); },
    give(list) {
      if (stretch === null) return;
      const at = now(), regions = at - picture < AGAIN_AFTER ? list : [];
      if (!regions.length) picture = -Infinity;
      const next = JSON.stringify(regions);
      if (next === key && (!regions.length || picture - sent < AGAIN_AFTER)) return;
      key = next; sent = at;
      send({ page, stretch, seq: ++seq, regions });
    },
    begin,
    pause() { begin(null); },
  };
}
