// A companion's move as pictures, for whoever wants to make the same: the worker (../film-worker.js) plays it from its beginning to its end,
// much faster than it is, and cuts it (../record-cut.js).
//   const recorder = createRecorder()
//   await recorder.recorded(design, move, { signal })
//       → { as, id, ground, fine, small }   as, id: the move that was recorded (asked for without an id, its own by its name). fine: as many pictures
//                                     as it needs, small: no more than an animation that is kept may have (cutInto), ground: what there is to stand
//                                     on (record.js). The same move of the same design always gives the same ones. Its pictures in one row, and what
//                                     in them goes round: recorded-row.js
//       → { reason }                  it can't be had in pictures: what record.js and Show me say, or "failed": it threw, "stuck": nothing came of it
//                                     for too long, "unable": there is no worker that could do it
//       → null                        nobody waits for it any more: signal (an AbortSignal)
//       design    with its id and its moves, move: { as, id }, its place among them and its name there
//   recorder.destroy()
// One is made at a time, in the order they were asked for. The last KEPT of them stay until the page closes, also what can't be had.
const SILENT = 3000, STARTS = 10000, LONGEST = 20000;          // ms until a worker that says nothing is given up; until it has started; until a move that is still going on is
const LINGER = 10000, KEPT = 20;                               // ms the worker stays when there is nothing to do

export function createRecorder() {
  const kept = new Map(), jobs = [];                           // design and move as text -> what came of it, the one used last at the end; those asked for: { key, design, move, waiting }
  let worker = null, ready = false, never = false, gone = false, job = null, asked = 0;
  let silent = 0, longest = 0, linger = 0;                     // timers

  function start() {
    ready = false;
    try { worker = new Worker(new URL('../film-worker.js', import.meta.url), { type: 'module' }); } catch { give(); return; }
    worker.onmessage = ({ data }) => hear(data);
    worker.onerror = event => { event.preventDefault?.(); if (ready) over({ reason: 'failed' }); else give(); };   // (one that isn't there or can't load never will be)
    silent = setTimeout(give, STARTS);
  }
  function end() {
    for (const timer of [silent, longest, linger]) clearTimeout(timer);
    linger = 0;
    if (worker) { worker.onmessage = worker.onerror = null; worker.terminate(); }
    worker = null; ready = false;
  }
  // This browser can't.
  function give() { end(); never = true; job = null; for (const one of jobs.splice(0)) tell(one, { reason: 'unable' }); }
  function listen() { clearTimeout(silent); silent = setTimeout(() => over({ reason: 'stuck' }), SILENT); }
  // The worker isn't asked to stop here, it's ended: whoever is stuck doesn't hear it.
  function over(cut) { const one = job; end(); job = null; done(one, cut); next(); }
  function hear(data) {
    if ('ready' in data) { clearTimeout(silent); if (!data.ready) { give(); return; } ready = true; next(); return; }
    if (!job || data.film !== job.film) return;
    if (!data.done) { listen(); return; }
    clearTimeout(silent); clearTimeout(longest);
    if (data.failed) console.error(data.failed);
    const one = job;
    job = null;
    done(one, data.cut);
    next();
  }

  function keep(key, cut) { kept.delete(key); kept.set(key, cut); if (kept.size > KEPT) kept.delete(kept.keys().next().value); }
  const tell = ({ waiting }, cut) => { for (const answer of [...waiting]) answer(cut); };
  function done(one, cut) {
    if (!one) return;
    if (jobs.includes(one)) jobs.splice(jobs.indexOf(one), 1);
    // (Stuck may only have been a busy computer. And when it failed after everybody had left, the next one tries for itself.)
    if (cut && cut.reason !== 'stuck' && (cut.reason !== 'failed' || one.waiting.size)) keep(one.key, cut);
    tell(one, cut);
  }
  function next() {
    if (gone || job) return;
    clearTimeout(linger); linger = 0;
    // (One that was left and asked for again can have got done all the same.)
    while (jobs.length && kept.has(jobs[0].key)) { const one = jobs.shift(), cut = kept.get(one.key); keep(one.key, cut); tell(one, cut); }
    if (!jobs.length) { if (worker) linger = setTimeout(end, LINGER); return; }
    if (!worker) { start(); return; }
    if (!ready) return;
    job = jobs[0];
    job.film = ++asked;
    worker.postMessage({ film: job.film, record: true, design: job.design, move: job.move });
    listen();
    longest = setTimeout(() => over({ reason: 'stuck' }), LONGEST);
  }
  // Nobody waits for that one any more. Whoever asks for the same again gets one that begins anew, with all of its time.
  function leave(one) {
    if (one.waiting.size || !jobs.includes(one)) return;
    jobs.splice(jobs.indexOf(one), 1);
    if (one === job) worker.postMessage({ stop: one.film });
  }

  return {
    recorded(given, { as, id }, { signal } = {}) {
      const design = JSON.stringify(given), key = `${as} ${id} ${design}`;
      if (signal?.aborted || gone) return Promise.resolve(null);
      if (kept.has(key)) { const cut = kept.get(key); keep(key, cut); return Promise.resolve(cut); }
      if (never) return Promise.resolve({ reason: 'unable' });
      return new Promise(answer => {
        let one = jobs.find(one => one.key === key);
        if (!one) jobs.push(one = { key, design, move: { as, id }, waiting: new Set(), film: 0 });
        const finish = cut => { one.waiting.delete(finish); signal?.removeEventListener('abort', left); answer(cut); };
        const left = () => { finish(null); leave(one); };
        one.waiting.add(finish);
        signal?.addEventListener('abort', left);
        next();
      });
    },
    destroy() { gone = true; end(); job = null; for (const one of jobs.splice(0)) tell(one, null); kept.clear(); },
  };
}
