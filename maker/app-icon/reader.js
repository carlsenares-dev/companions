// The companions of one app's icon, for a page that goes on meanwhile: making them takes a tenth of a second to half a second. It is
// done in a worker of its own (the desktop app's content security policy allows its own files as one), which ends with its answer,
// or in the page where that can't have one (../picture-reader.js).
//
//   const reading = readIcon(picture, { name, category }, answer => ...)      // picture: as in index.js. name, category: the app's
//   reading.close()                                                           // nobody wants the answer any more: it doesn't come
//
// answer({ characters: [{ design, source }] }) or answer({ problem }), once and never before readIcon returns: marked.js says what
// is in it. "slow" is one more problem: there was no answer within 10 seconds, or the page would have to do it and the picture is
// more than 512 pixels wide or high (an app's icon has 256 at most). What went wrong in there (faults) isn't for the page: it's
// logged here, since nobody would hear of it in the worker. An answer that is neither (nobody has seen one: the worker is ours) is
// "failed", so the page can use what it gets.
import { createReader } from '../picture-reader.js';
import { createMarker } from './marked.js';

const PROBLEMS = ['empty', 'broken', 'failed', 'slow'];
const inWorker = () => new Worker(new URL('./worker.js', import.meta.url), { type: 'module' });

const isCharacter = one => !!one?.design && !!one.source;
function answerOf(got) {
  if (Array.isArray(got?.characters) && got.characters.length && got.characters.every(isCharacter)) return { characters: got.characters };
  return { problem: PROBLEMS.includes(got?.problem) ? got.problem : 'failed' };
}

export function readIcon(picture, { name, category }, answer, how) {
  const reader = createReader(picture, got => {
    reader.close();
    for (const fault of Array.isArray(got?.faults) ? got.faults : []) console.warn('Something went wrong with an icon:', fault);
    answer(answerOf(got));
  }, { start: inWorker, draws: createMarker, ...how });
  reader.ask({ name, category });
  return { close: reader.close };
}
