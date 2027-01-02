// The small pictures of a companion's moves: asks a worker (../film-worker.js) for them, one at a time, and puts them on the
// canvases of the tiles. Nothing waits for them: a tile without one has its name, and everything else works.
//   const films = createFilms({ filmed, unable })
//   films.drawing(design)          the design they are of, null while there is none. The same but for its moves, its name
//                                  and animations of its own is the same drawing. Another one: the pictures of the one before stay until there are new ones,
//                                  which are made once nothing has changed for a moment, those that nobody sees only when
//                                  somebody does (a long row would keep the worker busy for seconds after every stroke)
//   films.tiles([{ key, move, canvas }])   the tiles there are (move: see ../film.js). None: the worker ends soon
//   films.point(key)               that one plays at its own speed for as long as this is so, null: none
//   films.wait(on)                 somebody is drawing right now: nothing is made meanwhile
//   films.destroy()
// unable(): there will be none, because this browser can't make them. filmed(key, pixels): after each picture, null when there is
// none (for tests).
//
// The worker is there only while there are tiles. One that says nothing for a while is ended, and its tile keeps only its name;
// a new one goes on with the others, twice at most for one drawing. One that ended because there were no tiles doesn't count.
// A browser that can't draw in a worker has names only.
const SILENT = 3000, STARTS = 10000;                           // ms until a worker that says nothing is given up; until it has started
import { whenLost } from '../../ui/lost.js';

const CALM = 400, LINGER = 3000, AGAIN = 700;                  // ms without a change until it films; until the worker ends when there are no tiles; until a live one begins again
const WORKERS = 3;                                             // for one drawing: the first, and two more
const WIDE = 128, HIGH = 64, SEEN = 88;                        // of a tile's picture, on the page (its canvas in styles.js), and how much of it a narrow tile shows

export function createFilms({ filmed = () => {}, unable = () => {} } = {}) {
  let worker = null, ready = false, never = false, started = 0;   // never: this browser can't
  let text = null, drawing = 0, last = 0, size = [WIDE, HIGH];
  let tiles = [], pointed = null, waits = false, gone = false;
  let job = null, asked = 0;                                   // the film the worker is at: { film, drawing, tile, live, stopped }
  let silent = 0, calm = 0, linger = 0, again = 0;             // timers
  let calmAt = 0, againAt = 0;
  const pictures = new Map(), failed = new Set();              // of the newest drawing: a tile's key -> { pixels, scale }; the ones there are none of
  const seen = new Set();                                      // the canvases somebody can see now
  const sight = new IntersectionObserver(all => { for (const { target, isIntersecting } of all) seen[isIntersecting ? 'add' : 'delete'](target); next(); });

  function paint({ key, canvas }, pixels = pictures.get(key)?.pixels) {
    if (!pixels) return;
    if (canvas.width !== size[0] || canvas.height !== size[1]) [canvas.width, canvas.height] = size;
    canvas.getContext('2d').putImageData(new ImageData(new Uint8ClampedArray(pixels), ...size), 0, 0);
    canvas.classList.add('ed-drawn');
  }
  function clear({ canvas }) { canvas.classList.remove('ed-drawn'); }
  const unheard = whenLost(() => { for (const tile of tiles) paint(tile); });
  const clearFailed = tile => { if (failed.has(tile.key)) clear(tile); };   // (what it still shows of the drawing before would stay for good)

  // ---------- the worker ----------
  function start() {
    started++; ready = false;
    try { worker = new Worker(new URL('../film-worker.js', import.meta.url), { type: 'module' }); } catch { give(); return; }
    worker.onmessage = ({ data }) => hear(data);
    worker.onerror = event => { event.preventDefault?.(); if (ready) stuck(); else give(); };   // (one that isn't there or can't load never will be)
    listen(STARTS);
  }
  function end() {
    clearTimeout(silent); clearTimeout(linger); clearTimeout(again); linger = again = 0;
    if (worker) { worker.onmessage = worker.onerror = null; worker.terminate(); }
    worker = job = null; ready = false;
  }
  function give() { end(); never = true; unable(); }
  function listen(ms) { clearTimeout(silent); silent = setTimeout(stuck, ms); }
  function stuck() {
    if (job && job.drawing === drawing && !job.stopped) failed.add(job.live ? `live ${job.tile.key}` : job.tile.key);
    const key = job?.tile.key;
    end();
    tiles.forEach(clearFailed);
    if (key) filmed(key, null);
    next();
  }
  function hear(data) {
    if ('ready' in data) { clearTimeout(silent); if (!data.ready) { give(); return; } ready = true; next(); return; }
    // (There is one film at a time, so what comes is about that one. Whether it is still wanted is another matter.)
    if (!job || data.film !== job.film) return;
    const { tile, live, stopped } = job, wanted = data.drawing === drawing && !stopped;
    if (!data.done) { listen(SILENT); if (data.frame && wanted) paint(tile, data.frame); return; }
    clearTimeout(silent);
    job = null;
    if (live) {
      againAt = performance.now() + AGAIN;
      if (data.failed) failed.add(`live ${tile.key}`);
      if (pointed !== tile.key || data.failed) paint(tile);
    } else if (wanted) {
      if (data.failed) console.error(data.failed);
      if (data.image) pictures.set(tile.key, { pixels: data.image, scale: data.scale }); else failed.add(tile.key);
      for (const one of tiles) if (one.key === tile.key) { if (data.image) paint(one); else clear(one); }
      filmed(tile.key, data.image);
    }
    next();
  }
  // What is being made isn't wanted any more. It says so when it has stopped.
  function stop() { if (job && !job.stopped) { job.stopped = true; worker.postMessage({ stop: job.film }); } }

  // ---------- what is made next ----------
  // First the pictures somebody can see, then the one that is pointed at, then the rest, as far as they show nothing yet.
  const missing = tile => !pictures.has(tile.key) && !failed.has(tile.key), blank = tile => missing(tile) && !tile.canvas.classList.contains('ed-drawn');
  function next() {
    if (gone || never) return;
    const live = pointed !== null && !document.hidden && !failed.has(`live ${pointed}`) && pictures.has(pointed) ? tiles.find(({ key }) => key === pointed) : null;
    if (tiles.length) { clearTimeout(linger); linger = 0; }
    const now = performance.now(), first = tiles.find(tile => missing(tile) && seen.has(tile.canvas));
    if (!tiles.length || !text || waits || now < calmAt) {
      if (job) stop();
      if (!tiles.length && worker && !linger) linger = setTimeout(() => { end(); started--; }, LINGER);
      return;
    }
    if (job) { if (job.live ? first || live?.key !== job.tile.key : !tiles.some(({ key }) => key === job.tile.key)) stop(); return; }
    const plays = live && now >= againAt, tile = first ?? (plays ? live : tiles.find(blank));
    if (!tile) { if (live && !again) again = setTimeout(() => { again = againAt = 0; next(); }, againAt - now); return; }
    if (!worker) { if (started < WORKERS) start(); else tiles.filter(missing).forEach(clear); return; }
    if (!ready) return;
    job = { film: ++asked, drawing, tile, live: tile === live && !first, stopped: false };
    worker.postMessage({ film: job.film, drawing, design: text, move: tile.move, width: size[0], height: size[1], within: Math.round(size[0] * SEEN / WIDE), live: job.live, scale: pictures.get(tile.key)?.scale ?? 0 });
    listen(SILENT);
  }
  function rest() {
    calmAt = performance.now() + CALM;
    clearTimeout(calm);
    calm = setTimeout(() => { calmAt = 0; next(); }, CALM);
    next();
  }
  const measured = () => { const dots = Math.min(3, devicePixelRatio || 1); return [Math.round(WIDE * dots), Math.round(HIGH * dots)]; };
  function another() { drawing++; started = worker ? 1 : 0; pictures.clear(); failed.clear(); }

  document.addEventListener('visibilitychange', next);         // (nothing plays on a page that is hidden)
  return {
    drawing(design) {
      const { moves, plays, name, ...rests } = design ?? {}, is = design ? JSON.stringify({ ...rests, name: '', moves: moves?.no ? { no: moves.no } : {} }) : null;
      if (is === text) return;
      const first = !text;
      text = is;
      another();
      if (!text) { stop(); tiles.forEach(clear); return; }
      if (first) next(); else rest();
    },
    tiles(list) {
      const fits = measured();
      if (String(fits) !== String(size)) { size = fits; another(); }
      sight.disconnect(); seen.clear();
      tiles = list;
      for (const tile of tiles) { sight.observe(tile.canvas); if (pictures.has(tile.key)) paint(tile); else clearFailed(tile); }
      next();
    },
    point(key) {
      if (key === pointed) return;
      const was = tiles.find(tile => tile.key === pointed);
      pointed = key; againAt = 0;
      if (was) paint(was);
      next();
    },
    wait(on) { waits = on; if (on) next(); else rest(); },
    destroy() { gone = true; unheard(); end(); clearTimeout(calm); sight.disconnect(); document.removeEventListener('visibilitychange', next); tiles = []; pictures.clear(); },
  };
}
