// The worker that films moves (film.js) for the editor, beside the page instead of on its thread. editor/films.js starts it and
// ends it; it gets one film at a time and answers with the numbers it was asked with, so nobody takes an answer about
// something older for the newest.
//
//   to it     { film, drawing, design, move: { as, id }, width, height, within, scale, live }
//             design: the design as JSON, with any moves. live: play it at its own speed, as large as its picture was (scale)
//             { stop: film }
//             { film, record: true, design, move }     all of a move, moment by moment, cut into pictures (record.js, record-cut.js)
//   from it   { ready: true }, or { ready: false }: this browser can't draw in a worker
//             { film, drawing, frame }                 live: the next picture, its pixels
//             { film, drawing, alive: true }           a film that takes long is still going on
//             { film, drawing, done: true, image, scale }   the picture; image null: there is none (stopped, or nothing to show), or
//                                                      the end of a live one. failed: why, when the move threw
//             { film, alive: true }, { film, done: true, cut }   of one that is recorded: { as, id, ground, fine, small } (cutInto), { as, id, reason } when
//                                                      it can't be had in pictures, null when it was stopped. as, id: the one that was played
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

// The menu's big picture with all that belongs to it is only loaded for this. (While it plays, the time in here is the move's own, but not that of setInterval.)
async function record({ film, design: text, move }) {
  const mine = going = { film, stopped: false }, alive = setInterval(() => postMessage({ film, alive: true }), ALIVE);
  let done = { cut: null };
  try {
    const [{ readMove }, { cutInto, prepare, FINE, SMALL }, { loadDesigns }] = await Promise.all([import('./record.js'), import('./record-cut.js'), import('../engine/designs.js')]);
    const all = await readMove(JSON.parse(text), move, { bring: ids => loadDesigns(ids), settle, stopped: () => mine.stopped });
    if (all?.reason) done = { cut: { ...all.move, reason: all.reason } };
    else if (all) {
      const ready = prepare(all), fine = cutInto(ready, FINE);
      done = { cut: { ...all.move, ground: all.ground, fine, small: fine.over ? cutInto(ready, SMALL) : fine } };
    }
  } catch (error) { done = { cut: { ...move, reason: 'failed' }, failed: String(error?.stack ?? error) }; }
  clearInterval(alive);
  going = null;
  postMessage({ film, done: true, ...done });
}

onmessage = ({ data }) => {
  if ('stop' in data) { if (going?.film === data.stop) going.stopped = true; return; }
  if (going) throw new Error('One film at a time');
  if (data.record) record(data); else answer(data);
};
let draws = false;
try { draws = !!makeCanvas(1, 1).getContext('2d'); } catch { /* it can't */ }
postMessage({ ready: draws });
