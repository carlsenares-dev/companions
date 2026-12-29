// Animations for Bit as an editor gives them, for tests of what is kept of them (maker/own-animations.js) in the windows of
// skin-windows.mjs. Each has a number as one of its colors, and that is all that matters of it.
//
//   moved(n, id, as, name)        what the editor gives: { play, colors, follows, on }. as: any of the six moments. (Bit never flies, so one for
//                                 that can be kept and picked, and rests: "kind")
//   whichPlay(animation)          its number, or null
//   inPlay(text), inPlayDraft(text)      the same for a file and for the file of a draft
//   sixes(n, from)                n more for now and then with six pictures each: there is room for only a few of them
import { design } from '../live-runtime.mjs';
import { readDraft, readKept } from '../../engine/made-file.js';
import { cleanAnimation } from '../../engine/own-file.js';
export { isSwitched } from '../../engine/play-moments.js';
import { madeId, momentsOf, sixOf } from './our-plays.mjs';

export const MOMENTS = ['walk', 'fly', 'sleep', 'attack', 'idle', 'dance', 'hop', 'travel', 'pointer', 'win', 'lose'];
const lettersOf = ({ colors }) => Object.keys(colors)[0];
const BIT = design('bit'), files = momentsOf(BIT, { more: MOMENTS }), { times, ...hops } = files.idle.play, whole = files.idle.on.art.map(row => row.replace(/[^.]/g, lettersOf(files.idle)));
files.fly = { ...files.idle, play: { ...hops, as: 'fly', pictures: [whole, whole.with(0, whole[0].replace(/[^.]/, '.'))].map(art => ({ art, ms: 200 })) } };   // (flying they have to be as large as the main drawing)

export function moved(n, id, as = 'idle', name = 'Dance') {
  const { play, colors, follows, on } = structuredClone(files[as]), ch = lettersOf(files[as]), { [ch]: its, ...others } = follows;
  const used = [...on.art.join(''), ...Object.values(others)], palette = Object.fromEntries(Object.entries(on.palette).filter(([one]) => one.length > 1 || used.includes(one)));   // (as the editor gives it)
  const file = { play: { ...play, id, name }, colors: { ...colors, [ch]: `#${n.toString(16).padStart(6, '0')}` }, follows: others, on: { ...on, palette } };
  const got = cleanAnimation({ for: 'bit', ...file });
  if (!got || got.left) throw new Error(`${as}: not a clean file`);
  return file;
}
export function whichPlay(animation) {
  const as = animation?.play?.as, color = as && animation.colors[lettersOf(files[as])];
  return color ? parseInt(color.slice(1, 7), 16) : null;
}
export const inPlay = text => (text ? whichPlay(readKept(text)) : null);
export const inPlayDraft = text => (text ? whichPlay(readDraft(text).source) : null);
export const sixes = (n, from = 100) => Array.from({ length: n }, (_, i) => sixOf(files.idle, from + i));
export { madeId };
