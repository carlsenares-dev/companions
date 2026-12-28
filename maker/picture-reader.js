// The drawings of a picture for a page that goes on meanwhile: a large one takes up to half a second for each. That is done in a
// worker (the desktop app's content security policy allows its own files as one). Without one the page can do small pictures.
//
//   const reader = createReader(picture, answer => ...)       // picture: as in picture.js
//   reader.ask({ part, size, colors, background })            // as in picture-part.js
//   reader.close()
//
// answer(drawing, isNewest): what came of a wish, or { problem }: those of picture-part.js, "broken" and "slow". One is worked
// out at a time. What is asked for meanwhile waits, and only the newest of it is done: isNewest says that none waits.
//
// For anything else that is made of a picture (app-icon/reader.js): createReader(picture, answer, { start, draws }). start()
// gives its worker, which hears { picture } once and then { wish }, and posts one answer for each; draws(picture) gives what
// does the same in the page: wish => answer.
import { afterPaint } from '../ui/dom.js';
import { createDrawer } from './picture-part.js';

const WAIT = 10000;                                            // ms for one: longer, and it's called off
const IN_PAGE = 512;                                          // a skin at its largest, at most 1 MiB of pixels
const inWorker = () => new Worker(new URL('./picture-worker.js', import.meta.url), { type: 'module' });

export function createReader(picture, answer, { start = inWorker, draws = createDrawer, wait = WAIT } = {}) {
  let worker = null, draw = null, now = null, next = null, timer = 0, off = null, closed = false;   // draw: when it's done in the page
  function go() {
    [now, next] = [next, null];
    if (draw === null) try {
      if (!worker) begin();
      worker.postMessage({ wish: now });
      timer = setTimeout(() => { stop(); came({ problem: 'slow' }); }, wait);
      return;
    } catch (error) { inPage(error); }
    if (draw === false) { queueMicrotask(() => came({ problem: 'broken' })); return; }
    off = afterPaint(() => {
      let got;
      try { got = draw(now); } catch (error) { console.error(error); got = { problem: 'broken' }; }
      came(got);
    });
  }
  function begin() {
    const mine = worker = start();
    mine.onmessage = ({ data }) => { if (worker === mine) came(data); };
    mine.onerror = mine.onmessageerror = event => { event.preventDefault?.(); if (worker === mine) { inPage(event.message); if (now) { next ??= now; go(); } } };
    mine.postMessage({ picture });
  }
  function inPage(why) {
    stop();
    if (!(picture?.width <= IN_PAGE && picture.height <= IN_PAGE)) { draw = false; return; }
    console.warn('The picture is worked out in the page:', why);
    draw = draws(picture);
  }
  function stop() { clearTimeout(timer); worker?.terminate(); worker = null; }
  function came(got) {
    clearTimeout(timer);
    now = null;
    if (closed) return;
    answer(got, !next);
    if (next && !now && !closed) go();
  }
  return {
    ask(wish) { if (closed) return; next = wish; if (!now) go(); },
    close() { closed = true; stop(); off?.(); },
  };
}
