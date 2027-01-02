// The room a Show me of an attack on another companion takes, for the one that plays it (runtime/showme-play.js) and for the menu's
// big picture (maker/scene-moves.js). A file of its own, so that the website has it only with the first Show me.
export const APART = 26;   // so far apart the two stand for it (pixels at screen size)
// Whether there is room enough for a move where there is so much over the ground they stand on, as its own rule for a duel has it (`fits`).
export const hasRoomFor = (move, high) => move.fits?.({ far: APART, same: true, drop: 0, room: high - 16 }) !== false;
