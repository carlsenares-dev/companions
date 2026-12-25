// The worker that films moves (film.js) for the editor, beside the page instead of on its thread. editor/films.js starts it and
// ends it; it gets one film at a time and answers with the numbers it was asked with, so nobody takes an answer about
// something older for the newest.
//
//   to it     { film, drawing, design, move: { as, id }, width, height, within, scale, live }
//             design: the design as JSON, with any moves. live: play it at its own speed, as large as its picture was (scale)
//             { stop: film }
//   from it   { ready: true }, or { ready: false }: this browser can't draw in a worker
//             { film, drawing, frame }                 live: the next picture, its pixels
//             { film, drawing, alive: true }           a film that takes long is still going on
//             { film, drawing, done: true, image, scale }   the picture; image null: there is none (stopped, or nothing to show), or
//                                                      the end of a live one. failed: why, when the move threw
import './film-page.js';
import { cleanDesign } from '../engine/design-check.js';
import { hasMove, withMove } from './film-moves.js';
import { loadMoves, moving, picture } from './film.js';

const ALIVE = 500, STEP = 32;                                  // ms between two signs of life; ms a step of a live film takes
const makeCanvas = (width, height) => new OffscreenCanvas(width, height);
// Whatever waits for what the last step did has run once a message gets through. What the page says is heard in between too.
const channel = new MessageChannel(), waiting = [];
channel.port1.onmessage = () => waiting.shift()();
const settle = () => new Promise(done => { waiting.push(done); channel.port2.postMessage(0); });

let going = null;                                              // { film, stopped }
async function answer({ film, drawing, design: text, move, width, height, within, scale, live }) {
  const mine = going = { film, stopped: false }, about = { film, drawing };
  let told = performance.now(), done = { image: null };
  const breathe = async () => { await settle(); const now = performance.now(); if (now - told > ALIVE) { told = now; postMessage({ ...about, alive: true }); } };
  try {
    // Nothing is loaded or drawn for a design the check doesn't let through.
    const { design } = cleanDesign(withMove(JSON.parse(text), move), { made: true });
    if (hasMove(design, move)) {
      await loadMoves(design);
      const how = { width, height, within, makeCanvas, settle: breathe, stopped: () => mine.stopped };
      if (live) {
        const from = performance.now(), wait = n => new Promise(go => setTimeout(go, Math.max(0, from + n * STEP - performance.now())));
        await moving(design, move, { ...how, scale, wait, show({ data }) { told = performance.now(); postMessage({ ...about, frame: data.buffer }, [data.buffer]); } });
      } else done = await picture(design, move, how) ?? done;
    }
  } catch (error) { done = { image: null, failed: String(error?.stack ?? error) }; }
  going = null;
  const pixels = done.image?.data.buffer ?? null;
  postMessage({ ...about, done: true, ...done, image: pixels }, pixels ? [pixels] : []);
}

onmessage = ({ data }) => {
  if ('stop' in data) { if (going?.film === data.stop) going.stopped = true; return; }
  if (going) throw new Error('One film at a time');
  answer(data);
};
let draws = false;
try { draws = !!makeCanvas(1, 1).getContext('2d'); } catch { /* it can't */ }
postMessage({ ready: draws });
