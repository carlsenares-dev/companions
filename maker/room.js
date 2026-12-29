// Whether a drawing's files have room for a change of it. Only its skins and its animations can fill them: each is in the companion's
// file twice, as it was made and as it is worn or played, and once in the draft's. Neither makes way for the other: whatever would
// be too much is the change that isn't made.
//
//   if (hasRoom(next, name, source)) keep(next); else say('there is no room');
//
// source: with the change. name: what it's called, the files have that too. While it has no name it's measured with the longest
// one there is: it gets one when it's used, and what was accepted here has to fit into its file then. was: without the change. When that is too large
// already (a file from somebody can be, once its skins are fitted anew), whatever makes it no larger has room.
//
// Asked after every stroke, and nothing is guessed: both files are written as they would be kept (engine/made-file.js) and
// measured. That is quick, because the build step fits each skin to the same body only once and lays the same animations into the
// same design only once (plans/skins.js, plans/plays.js), and writing takes about a millisecond. For a drawing without any of them
// nothing is done at all.
//
// A known limit: only a longer name, on a drawing that fills its file already, isn't asked about here. Saving it says so then.
import { bytesIn, isTooLong, writeDraft, writeMade } from '../engine/made-file.js';
import { cleanName, LONGEST_NAME } from '../engine/made-name.js';
import { build } from './plans/free.js';

const ID = 'my-000000000000', MARK = '0'.repeat(16);           // as long as any (made-name.js, isMark in made-file.js)

function textsOf(source, name) {
  const { design } = build(source, { name });                  // (null while nothing can be built: then there is only a draft)
  return [writeDraft({ name, was: MARK, body: MARK, acts: MARK, source, enablePointer: true }), ...(design ? [writeMade({ design: { id: ID, ...design }, source, built: true })] : [])];
}

export function hasRoom(source, name, was = null) {
  if (!source.skins && !source.plays) return true;
  const as = cleanName(name) || LONGEST_NAME, texts = textsOf(source, as);
  if (!texts.some(isTooLong)) return true;
  // (Each by itself: one of the two can become smaller while the other grows.)
  const before = was ? textsOf(was, as) : [];
  return texts.every((text, i) => !isTooLong(text) || (i < before.length && bytesIn(text) <= bytesIn(before[i])));
}
