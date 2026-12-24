// Asks for the code of the animations a person drew for a companion ("plays" in its design). Few companions have any, and
// none of ours, so the engine never imports that code: plays.js, which plays them, and play-pictures.js, which knows their
// pictures, say here that they are there when they load. Who makes plays part of a design loads them (withPlays in plays.js):
// runtime/made.js and runtime/own.js in each window of the app, the editor's preview for its own page (maker/stage-show.js), and on
// a website the file of a companion that has some (web/parts.mjs). The website's script goes without.
//
//   playsFor(design)    what plays.js has for the engine, or null for a design without animations of its own
//   pictureFor(look)    what play-pictures.js has for it, or null for a look that is none of their pictures
//
// One that has some, and nobody loaded the code: that is an error, and it says so.

let player = null, pictures = null;
export const bringPlayer = functions => { player = functions; };
export const bringPictures = functions => { pictures = functions; };

export const playsFor = ({ plays }) => (plays?.length ? player ?? missing('engine/plays.js') : null);
export const pictureFor = look => (look && isPicture(look) ? pictures ?? missing('engine/play-pictures.js') : null);
function missing(file) { throw new Error(`Companions: this one has animations of its own ("plays"), and ${file} isn't loaded.`); }

// Whether a look is one of a play's pictures. (No look of a design's own has a name like that.)
export const isPicture = look => look.startsWith('my-');
// One for now and then is among its "idle" moves by a name of its own, which no file of a move can have: with a dot.
export const isPlayName = name => name.includes('.');
// The letters of the colors that only its pictures have (lay-plays.js), U+0200 to U+023F: no drawing has one of them.
export const PICTURE_LETTERS = Array.from({ length: 64 }, (_, i) => String.fromCharCode(0x200 + i)).join('');
// The last six are for squares of its limbs, each for the limb whose color has that name (arms.js): every skin colors them as
// that limb, whatever else has its color. (With a body that has no such limb it's a letter like the others.)
export const LIMB_LETTERS = Object.fromEntries(['arms', 'hands', 'armsR', 'handsR', 'legs', 'feet'].map((name, i) => [name, PICTURE_LETTERS[58 + i]]));
