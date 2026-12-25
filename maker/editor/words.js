// What is said about a drawing beside it, in one short sentence each.
//   problem(result) → what keeps it from standing up, from the build step (maker/plans/free.js): a key, or null
//   known(source, view, part) → { key, n }: what is known of its eyes, mouth, arms, legs or what dangles
//   noteAt(result, source, view, part) → what a person should know about those: a key, or null. The most useful first
import { partIn, viewOf } from '../source.js';
import { marksOf } from './marks.js';

export const problem = ({ problem: code, what }) => (code ? `no.${code === 'too-big' || what === 'side' ? what : code}` : null);

export function known(source, view, part) {
  const { how, boxes } = partIn(viewOf(source, view), part);
  if (how === 'none' || how === 'added') return { key: how === 'none' ? 'has.none' : 'has.added' };
  return boxes.length ? { key: how === 'auto' ? 'has.found' : 'has.set', n: boxes.length } : { key: part === 'eyes' || part === 'mouth' ? 'has.notYet' : 'has.none' };
}

// The build step's notes about each, and those that only the side shows. (A note about moves isn't said.)
const NOTES = {
  eyes: ['eyes-cut', 'eyes-open', 'eyes-bare', 'eyes-still'],
  mouth: [],
  arms: ['arms-far', 'arms-out', 'arms-height'],
  legs: ['no-legs', 'legs-cut', 'legs-short', 'legs-part'],
  hanging: ['hanging-in'],
}, ASIDE = { eyes: ['side-bare'], arms: ['side-far', 'side-only', 'side-arms', 'side-height'], legs: ['side-legs'] };
// Those that say in the side view what others say in front.
const AS_IN_FRONT = { 'side-bare': 'eyes-bare', 'side-far': 'arms-far', 'side-height': 'arms-height' };
export function noteAt({ problem: code, notes = [] }, source, view, part) {
  if (code) return null;
  const { how, boxes } = partIn(viewOf(source, view), part), { front } = source;
  if (view === 'side' && part === 'eyes' && how === 'auto' && !boxes.length) return 'needs.eyes';
  // What moves needs one in front too, and of the same kind.
  if (view === 'side' && (part === 'arms' || part === 'legs') && how !== 'none' && marksOf(source, view, part).length && !marksOf(source, 'front', part).length) return `needs.${part}`;
  if (marksOf(source, view, part).some(mark => mark.blank)) return part === 'mouth' ? 'blankMouth' : 'blankThere';
  // (In each view what its own eyes do.)
  const found = [...(view === 'side' ? ASIDE[part] ?? [] : []), ...NOTES[part]].find(note => notes.includes(note) && !(note === 'eyes-bare' && view === 'side'));
  // (Without its legs in front, "color two" would be the wrong thing to say to somebody who said that it has none.)
  if (found === 'no-legs' && (view === 'side' || front.legs.how === 'none')) return null;
  return found ? `note.${AS_IN_FRONT[found] ?? found}` : null;
}
