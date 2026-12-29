// The moments in which an animation somebody made plays, by the words they have in every file: "as" in the animation
// (own-file.js, play-pictures.js), and the picks of a companion somebody made (made-source.js).
//
//   PICKED     one animation per moment, the one that is picked, by its id
//   SWITCHED   now and then, dancing, going far and a blow of its own in a duel: any number of them, each on or off by itself. In the settings of one
//              of ours that is a switch under its name (playName in play-pictures.js), on at the start; the picks of a companion
//              somebody made have a list of the ids that are on
//   MOMENTS    all of them. Where there isn't room for every animation they are laid in in this order
//   LONGEST    a round's maximum ms, including the return through a back-and-forth sequence. For idle, the cap is on all
//              configured rounds together. (A file with more is refused, so these can go up, and never down.)
//
// In a module of its own, without imports: the checks of files, the engine and the maker all ask it.
export const PICKED = ['walk', 'fly', 'sleep', 'attack', 'hop', 'pointer', 'win', 'lose'];
export const SWITCHED = ['idle', 'dance', 'travel', 'fight'], MOMENTS = [...PICKED, ...SWITCHED];
export const isSwitched = as => SWITCHED.includes(as);
export const LONGEST = { idle: 20000, attack: 10000, dance: 8000, hop: 4000, travel: 8000, pointer: 8000, win: 5000, lose: 5000, fight: 4000 };
