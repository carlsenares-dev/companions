// The check every design goes through before it is in the menu's big picture, in one place: scene.js uses it in the frame, and
// scene-link.js at the menu's end.
//   checkInScene(design) → the design that may run, or it throws an error with a `code`
//
// It is the check of the editors' preview (stage-check.js). Only, the designs here come from a runtime that they run in, and
// there a design with animations of its own has its switched animations among its moves under names of their own
// (withPlays in engine/plays.js). No file has those, so they are taken out first; whoever runs the design puts them in again.
// The same goes for its animations with things in them (engine/scenes.js). They come out beside the rest, as `scenes`, each as its own
// file has it, and only where there are any. So they go to the frame, and there they are looked at once more.
import { isMadeId } from '../engine/made-file.js';
import { playName } from '../engine/play-pictures.js';
import { isPlayName } from '../engine/plays-here.js';
import { SWITCHED } from '../engine/play-moments.js';
import { checkDesign } from './stage-check.js';

export async function checkInScene(given) {
  const inFile = asInFile(given), { scenes, ...its } = inFile ?? {}, checked = await checkDesign(inFile && its, scenes), { id } = given, design = { ...checked.design, ...(checked.scenes && { scenes: checked.scenes }) };
  // (One somebody drew comes out without its id: a file doesn't say it. Here several stand beside each other, each known by its own.)
  return design.id === undefined && isMadeId(id) ? { id, ...design } : design;
}

export function asInFile(given) {
  const design = withScenesBeside(given), { moves, plays } = design ?? {};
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

function withScenesBeside(design) {
  if (!Array.isArray(design?.plays) || !design.plays.some(play => play?.scene)) return design;
  const { plays, moves, does, ...rest } = design, its = plays.filter(play => play?.scene), names = new Set(its.map(play => playName(design, play))), others = plays.filter(play => !play?.scene);
  // (A list or the switches that are there only for these go, too.)
  const without = (all, isLeft) => { const left = Object.fromEntries(Object.entries(all ?? {}).flatMap(isLeft)); return Object.keys(left).length ? left : null; };
  const moving = without(moves, ([as, list]) => { const isList = Array.isArray(list), left = isList ? list.filter(name => !names.has(name)) : list; return isList && list.length && !left.length ? [] : [[as, left]]; });
  const doing = without(does, ([name, on]) => (names.has(name) ? [] : [[name, on]]));
  return { ...rest, ...(others.length && { plays: others }), ...(moving && { moves: moving }), ...(doing && { does: doing }), scenes: its.map(({ scene }) => scene) };
}
