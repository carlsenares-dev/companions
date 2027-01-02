// The browser draws canvases in a process of its own. When that ends (a new graphics driver, too little memory, no answer
// for too long) it starts a new one, and every canvas is empty from then on. What is drawn anew in every frame is there
// again with the next; what is drawn once and kept has to be drawn again.
// In WebKit a canvas that goes on being used has lost its settings, too (smoothing, the color last used), and setting them
// to what they were does nothing. Giving it a size sets it up anew, also when that is the same: whoever doesn't do that
// for every drawing does it when told here.
//   keeps(forget)   for whoever keeps pictures to draw others with (the limbs: companion.js): forget() is called when they
//                   are gone. Returns a function that ends that.
//   shows(draw)     the same for whoever has drawn something that stays: draw() is called after all have forgotten theirs.
//   look()          true when they were gone: everybody has been told then. look(true) tells them anyway (ui/lost.js).
// Chrome tells every canvas about it, so there look() has nothing to do. WebKit says nothing: there one square that was
// painted is read back, which waits for the other process, so not in every frame (the runtime does it every ten seconds).
// The square is on a canvas like all the others, and a copy of it is read (readback.js): both are empty when that process has
// ended (tools/check-readback.mjs: seen so on GitHub's machines, macOS 26 and 27).
import { inMemory, readBack } from './readback.js';

const kept = new Set(), shown = new Set();
let square = null, copy = null, tells = false, owed = false;

const into = all => tell => { all.add(tell); return () => all.delete(tell); };
export const keeps = into(kept), shows = into(shown);

const isThere = () => { try { return readBack(square, copy).data[3] > 0; } catch { return false; } };
function paint() {
  const canvas = document.createElement('canvas'), ctx = canvas.getContext('2d');
  canvas.width = canvas.height = 1;
  ctx.fillRect(0, 0, 1, 1);
  tells = !!ctx.isContextLost;
  square = canvas; copy = tells ? null : inMemory(1, 1);
  // (Each canvas gets its own back a moment before or after the others.)
  if (tells) canvas.addEventListener('contextrestored', () => setTimeout(gone, 500));
}
function gone() {
  for (const tell of [...kept, ...shown]) try { tell(); } catch (e) { console.error(e); }
}
export function look(anyway = false) {
  if (!square) paint();
  if (!tells && !isThere()) {
    owed = true;
    paint();
    if (!isThere()) return false;            // (no answer yet: what is drawn now would be gone as well. With a later look)
  }
  if (!owed && !anyway) return false;
  owed = false;
  gone();
  return true;
}
