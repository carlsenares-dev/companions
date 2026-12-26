// The check every design goes through before it is in the menu's big picture, in one place: scene.js uses it in the frame, and
// scene-link.js at the menu's end.
//   checkInScene(design) → the design that may run, or it throws an error with a `code`
//
// It is the check of the editors' preview (stage-check.js). Only, the designs here come from a runtime that they run in, and
// there a design with animations of its own has those for now and then, and its dances, among its moves under names of their own
// (withPlays in engine/plays.js). No file has those, so they are taken out first; whoever runs the design puts them in again.
import { isMadeId } from '../engine/made-file.js';
import { isPlayName } from '../engine/plays-here.js';
import { SWITCHED } from '../engine/play-moments.js';
import { checkDesign } from './stage-check.js';

export async function checkInScene(given) {
  const { design } = await checkDesign(asInFile(given)), { id } = given;
  // (One somebody drew comes out without its id: a file doesn't say it. Here several stand beside each other, each known by its own.)
  return design.id === undefined && isMadeId(id) ? { id, ...design } : design;
}

export function asInFile(design) {
  const { moves, plays } = design ?? {};
  if (!Array.isArray(plays) || !plays.length || typeof moves !== 'object' || moves === null) return design;
  const its = { ...moves };
  for (const as of SWITCHED) {
    if (!Array.isArray(its[as])) continue;
    const own = its[as].filter(name => !(typeof name === 'string' && isPlayName(name)));
    if (own.length === its[as].length) continue;
    if (own.length) its[as] = own; else delete its[as];        // (a list that is there only for them)
  }
  const { moves: _, ...rest } = design;
  return Object.keys(its).length ? { ...design, moves: its } : rest;
}
