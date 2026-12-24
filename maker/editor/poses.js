// The other poses of a companion that somebody colors: everything it has a drawing for besides standing there, as a list to
// look through. Poses shown quickly one after the other are one entry, a picture that moves. No page is needed for it.
//
//   const all = posesOf(design, coloring.drawings())     once, in the companion's own order
//     → [{ id, view, poses, keys, name, moves, stands }]
//        id       its first pose: "front.sit"
//        poses    its pictures, by the keys of figure.js, in the order they're shown
//        keys     every drawing in them: a tail or what hangs behind it can be drawn anew for a pose, too
//        name     how it's called: { text } the design says it, { word } one of WORDS, { n } its number among those
//                 without a word, from 1. nth: the second, third ... with that word from the same side
//        stands   true: it's shown in turn with the main drawing (a bee's wings). It can't be in plain colors then without
//                 the front, or the side, being so as well
//   statesOf(all, coloring.drawings()) → the same entries with their `state` now, those to look at first:
//        "unsure"   plain colors, though somebody colored the companion: too little of it found its place
//        "plain"    plain colors, because somebody wants them there
//        "colored"  it has its paint, or nothing is painted anywhere
import { NUMBERED } from '../../engine/drawings.js';

// What a pose is called in a word, by how its look is named. (ui/strings.js: "editor.pose." and the word.)
export const WORDS = [['asleep', /^(sleep|nap|curl|doze|snooze)/], ['sitting', /^sit/], ['waving', /^wave/], ['shut', /^(shut|blink|closed|wink)/], ['flying', /^(fly|flap|glide)/], ['jumping', /^(leap|hop|jump)/],
  ['eating', /^(munch|chew|nibble|eat)/], ['happy', /^(happy|smile|grin|bliss|cheer)/], ['surprised', /^(oh$|ouch|gasp)/], ['shy', /^shy/], ['stretching', /^stretch/], ['washing', /^(wash|preen|groom)/],
  ['singing', /^sing/], ['talking', /^talk/], ['peeking', /^peek/], ['roaring', /^(roar|hiss)/]];
const wordFor = look => WORDS.find(([, is]) => is.test(look))?.[0] ?? null;

// Which pose a drawing is seen in: a look's or a size's own. null for the main ones and for limbs, which stand on the grid.
const VIEW_OF = { front: 'front', side: 'side', left: 'left', tail: 'side', tailTip: 'side', leftTail: 'left', leftTailTip: 'left', behind: 'front', sideBehind: 'side', leftBehind: 'left' };
export function poseOf(key) {
  const [, word, look, size] = /^([A-Za-z]+)(?:\.(.+)|(@\d+x\d+))?$/.exec(key), view = VIEW_OF[word];
  if (!view || (!look && !size)) return null;
  if (size) return key;
  const name = NUMBERED.has(word) ? look.replace(/\.?\d+$/, '') : look;
  return name ? `${view}.${name}` : null;
}

export function posesOf(design, drawings) {
  // The drawings of each pose, and the poses that belong together.
  const keys = new Map(), entries = [], entryOf = new Map();
  for (const { key } of drawings) { const pose = poseOf(key); if (pose) keys.set(pose, [...(keys.get(pose) ?? []), key]); }
  const groups = new Map(drawings.map(({ key, group }) => [key, group]));
  for (const pose of keys.keys()) {
    if (entryOf.has(pose)) continue;
    const near = new Set([pose]), entry = { id: pose, view: /^[a-z]+/.exec(pose)[0], poses: [], keys: [], stands: false };
    for (const one of near) for (const key of keys.get(one)) for (const other of groups.get(key)) {
      const its = poseOf(other);
      if (its) near.add(its); else if (other === entry.view) entry.stands = true;
    }
    entry.poses = [...keys.keys()].filter(one => near.has(one)); entry.keys = entry.poses.flatMap(one => keys.get(one));
    for (const one of near) entryOf.set(one, entry);
    entries.push(entry);
  }
  const times = new Map(), count = what => { times.set(what, (times.get(what) ?? 0) + 1); return times.get(what); };
  return entries.map(entry => {
    const known = nameOf(entry, design), nth = known?.word ? count(`${entry.view} ${known.word}`) : 1;
    return { ...entry, moves: entry.poses.length > 1 || entry.stands, name: known ? { ...known, ...(nth > 1 && { nth }) } : { n: count('') } };
  });
}
function nameOf({ poses }, { plays }) {
  const looks = poses.map(pose => /\.(.+)$/.exec(pose)?.[1] ?? ''), own = plays?.find(({ id }) => looks[0].startsWith(`${id}-`));
  if (own?.name) return { text: own.name };
  // (A word for several is one for most of them.)
  const words = looks.map(wordFor), word = words.find(one => one && words.filter(other => other === one).length * 2 >= words.length);
  return word ? { word } : null;
}

const TURN = ['unsure', 'plain', 'colored'];
export function statesOf(all, drawings) {
  const states = new Map(drawings.map(({ key, state }) => [key, state]));
  const stateOf = ({ poses, keys }) => {
    const its = keys.map(key => states.get(key)), body = poses.map(pose => states.get(pose)).filter(Boolean);
    return its.includes('unsure') ? 'unsure' : (body.length ? body : its).every(state => state === 'plain') ? 'plain' : 'colored';
  };
  return all.map(entry => ({ ...entry, state: stateOf(entry) })).sort((a, b) => (TURN.indexOf(a.state) === 0 ? 0 : 1) - (TURN.indexOf(b.state) === 0 ? 0 : 1));
}
