// Browsers draw canvases in a process of its own. When that ends (the system needed its memory, or it didn't answer any more),
// WebKit starts another one, but every canvas is empty from then on, on the page too, and nobody is told. Drawing works
// again at once, so what was drawn once and stays has to be drawn again. On a canvas that is there already: give it its size
// again first. The new process knows nothing of what was set on it (no smoothing, a color), and WebKit doesn't say it again
// when it's set to what it was.
//
//   const unheard = whenLost(draw)     draw() is called then, until unheard()
//   losses()                           how often it happened so far: whoever keeps canvases throws them away when it's another number
//   lost(wait)                         somebody's reading failed or came back empty, so everything is lost; drawn again after `wait` ms
//
// It's found out by a pixel that was painted and isn't there any more. That one is looked at when somebody comes back to the
// window or clicks something (once that has done what it does), and when it's asked for (a few ms, at most every LOOK ms).
const LOOK = 2000, MOST = 3, CALM = 60000;                     // drawn again MOST times at most, until nothing was lost for CALM ms (a reading may never work)
const heard = new Set();
let times = 0, proof = null, looked = -Infinity, timer = 0, again = 0, last = -Infinity;

function painted() {
  const canvas = document.createElement('canvas'), ctx = canvas.getContext('2d');
  canvas.width = canvas.height = 1;
  ctx.fillRect(0, 0, 1, 1);
  return ctx;
}
function isThere(ctx) { try { return ctx.getImageData(0, 0, 1, 1).data[3] > 0; } catch { return false; } }
function look() {
  if (Date.now() - looked < LOOK) return;
  looked = Date.now();
  if (!proof) proof = painted(); else if (!isThere(proof)) lost();
}
const back = () => { if (document.visibilityState !== 'hidden') look(); };

export function losses() { look(); return times; }
export function lost(wait = 0) {
  times++;
  proof = null;
  if (Date.now() - last > CALM) again = 0;
  last = Date.now();
  if (timer || again >= MOST) return;
  again++;
  timer = setTimeout(() => {
    timer = 0;
    proof = painted();
    for (const draw of [...heard]) try { draw(); } catch (error) { console.error(error); }
  }, wait);
}
export function whenLost(draw) {
  if (!heard.size) listen('addEventListener');
  heard.add(draw);
  return () => { if (heard.delete(draw) && !heard.size) listen('removeEventListener'); };
}
function listen(how) {
  for (const type of ['focus', 'click']) document.defaultView[how](type, back, true);
  document[how]('visibilitychange', back);
}
