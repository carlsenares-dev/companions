// The moves of a companion a page brings itself (made.js): unbundled the engine imports each from engine/abilities/ by its
// name. The release build replaces this module with one that has a file for every move such a companion can have
// (madeMoves in parts.mjs).
import { importMoves, loadWanted } from '../engine/abilities.js';

export async function bringMoves(design) {
  await importMoves([design]);
  await loadWanted();
}
