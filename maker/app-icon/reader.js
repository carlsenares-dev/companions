// The companions of one app's icon, for a page that goes on meanwhile: making them takes a tenth of a second to half a second. It is
// done in a worker of its own (the desktop app's content security policy allows its own files as one), which ends with its answer,
// or in the page where that can't have one (../picture-reader.js).
//
//   const reading = readIcon(picture, { name, category }, answer => ...)      // picture: as in index.js. name, category: the app's
//   reading.close()                                                           // nobody wants the answer any more: it doesn't come
//
// answer({ characters: [{ design, source }] }) or answer({ problem }), once and never before readIcon returns: marked.js says what
// is in it. "slow" is one more problem: there was no answer within 10 seconds. What went wrong in there (faults) isn't for the
// page: it's logged here, since nobody would hear of it in the worker.
import { createReader } from '../picture-reader.js';
import { createMarker } from './marked.js';

const inWorker = () => new Worker(new URL('./worker.js', import.meta.url), { type: 'module' });

export function readIcon(picture, { name, category }, answer, how) {
  const reader = createReader(picture, ({ faults = [], ...got }) => {
    reader.close();
    for (const fault of faults) console.warn('Something went wrong with an icon:', fault);
    answer(got);
  }, { start: inWorker, draws: createMarker, ...how });
  reader.ask({ name, category });
  return { close: reader.close };
}
