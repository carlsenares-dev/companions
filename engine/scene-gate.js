// Whether files of objects (companion-object) and of animations that have things in them (companion-scene) come in and go out.
// They are read and kept like all others, and a companion plays what scenes.js can play of them. But as long as nobody can make one here and
// not all of them can be played, none comes in from somebody else and none is handed on: a file in that form out in the world couldn't be
// changed any more. The one switch for all of that.
//
//   scenesOpen()      whether they are open
//   openScenes(on)    opens and shuts them, for tests
//   isShut(kind)      whether a file of this kind (as `format` says it) is held back
const HELD = ['companion-object', 'companion-scene'];
let opens = false;

export const scenesOpen = () => opens;
export function openScenes(on) { opens = on; }
export const isShut = kind => !opens && HELD.includes(kind);
