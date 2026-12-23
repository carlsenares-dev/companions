// When the browser has lost what was drawn (engine/lost.js), the menu and the editor draw it again. They look for it
// themselves: the runtime does only while companions move, and the settings window of the desktop app has none that do.
//   const unheard = whenLost(draw)   draw() is called then, until unheard(). It's looked for when somebody comes back to
//                                    the window or clicks something (once that has done what it does)
//   glance()                         looks now (a few ms), at most every LOOK ms: before kept pictures are used
//   missed()                         a reading gave nothing: all is drawn again, at once when everything is lost, else (too
//                                    busy, too little memory) a moment later. MOST times at most until none failed for
//                                    CALM ms: it may never work, or what is drawn may be what ends that process.
import { look, shows } from '../engine/lost.js';

const LOOK = 2000, AGAIN = 1500, MOST = 3, CALM = 60000;
let looked = -Infinity, listeners = 0, timer = 0, again = 0, last = -Infinity;

export function glance() {
  if (Date.now() - looked < LOOK) return;
  looked = Date.now();
  look();
}
export function missed() {
  if (Date.now() - last > CALM) again = 0;
  last = Date.now();
  if (again >= MOST) return;
  again++;                                                   // (first: whoever is told draws at once, and that can end here again)
  if (look()) return;
  if (timer) { again--; return; }
  timer = setTimeout(() => { timer = 0; if (!look(true)) missed(); }, AGAIN);
}

const back = () => { if (document.visibilityState !== 'hidden') glance(); };
export function whenLost(draw) {
  const ends = shows(draw);
  if (!listeners++) listen('addEventListener');
  return () => { if (ends() && !--listeners) listen('removeEventListener'); };
}
function listen(how) {
  for (const type of ['focus', 'click']) document.defaultView[how](type, back, true);
  document[how]('visibilitychange', back);
}
