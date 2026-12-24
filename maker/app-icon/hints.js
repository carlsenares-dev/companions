// What no rule can know about an app's sign, by the app's name in small letters: words and numbers only, never a drawing.
//   letter: the sign is this letter, and it walks.   first: the way or build that is shown first.
//   eyes: "one" (a thing seen from the side).   drop: "pale" (the pale part of the sign is a backdrop, not the thing).
//   size: squares on the sign's longer side.   Also: unclear (the sign can't be a body), plain (it isn't drawn on a front),
//   turn: "up" or "no", arms and legs: "none".
export const HINTS = {
  'microsoft excel': { letter: 'X', first: 'letter' },
  'microsoft word': { letter: 'W', first: 'letter' },
  'microsoft powerpoint': { letter: 'P', first: 'letter' },
  terminal: { first: 'tile' },
  chess: { drop: 'pale', eyes: 'one' },
  musicrecognitionmac: { size: 13 },
};
