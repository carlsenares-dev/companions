// The moments in which an animation somebody made plays, by the words they have in every file: "as" in the animation
// (own-file.js, play-pictures.js), and the picks of a companion somebody made (made-source.js).
//
//   PICKED     walking, flying, sleeping and a bug: one animation each, the one that is picked, by its id
//   SWITCHED   now and then ("idle"), and dancing ("dance"): any number of them, each on or off by itself. In the settings of one
//              of ours that is a switch under its name (playName in play-pictures.js), on at the start; the picks of a companion
//              somebody made have a list of the ids that are on
//   MOMENTS    all of them. Where there isn't room for every animation they are laid in in this order
//   LONGEST    the most ms that all of its rounds take together, for a moment that has an end. (A file with more is refused,
//              so these can go up, and never down.)
//
// In a module of its own, without imports: the checks of files, the engine and the maker all ask it.
export const PICKED = ['walk', 'fly', 'sleep', 'attack'], SWITCHED = ['idle', 'dance'], MOMENTS = [...PICKED, ...SWITCHED];
export const isSwitched = as => SWITCHED.includes(as);
export const LONGEST = { idle: 20000, attack: 10000, dance: 8000 };
