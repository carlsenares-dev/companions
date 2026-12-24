// From an app's icon to companions that can be shown and used at once: the characters of index.js, each with the mark that it's
// made from an icon ("icon" in engine/made-source.js) and with its design. Pure, for a worker (worker.js) and for a page that
// can't have one (reader.js).
//
//   const make = createMarker(picture);                      // { width, height, data } as in index.js
//   make({ name, category })                                 // the app's, as in index.js
//     -> { characters: [{ design, source }] }, one to three, the best first, or { problem }: "empty" (nothing to see on the icon),
//        "broken" (no picture) or "failed" (no companion came of it). With what went wrong in there, if anything did, as
//        plain words for the page's log: faults: [text], also beside characters, when only one of the ways failed
import { build } from '../plans/free.js';
import { appIconCharacters } from './index.js';

export const createMarker = picture => ({ name, category } = {}) => {
  const faults = [], failed = error => { faults.push(String(error?.stack ?? error)); };
  const answer = made => (faults.length ? { ...made, faults } : made);
  try {
    const { characters, problem } = appIconCharacters(picture, { name, category, failed });
    if (problem) return answer({ problem: ['empty', 'broken'].includes(problem) ? problem : 'failed' });
    return answer({ characters: characters.map(({ source: drawn }) => {
      const source = { ...drawn, icon: true }, { design } = build(source, { name });
      if (!design) throw new Error('No design came of a character');
      return { design, source };
    }) });
  } catch (error) { failed(error); return answer({ problem: 'failed' }); }
};
