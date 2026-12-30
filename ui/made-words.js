// What the menu says of each kind of thing a person can make (KINDS in engine/made-file.js), as keys of strings.js:
//   called    what such a thing is
//   unnamed   what one is called that has no name
//   whose     whose it is, with the companion's name (none for a companion, nor for what is in everybody's list, like a hat)
//   kept      a file with one came and is kept, with its name (a companion's: there is more to say of that, ui/made.js)
//   tooMany   there are as many as there may be
import { wordOf } from '../engine/made-name.js';

const WORDS = {
  companion: { called: 'make.companion', unnamed: 'made.myDrawing', tooMany: 'made.no.too-many' },
  skin: { called: 'skin', unnamed: 'made.mySkin', whose: 'editor.skin.title', kept: 'made.take.keptSkin', tooMany: 'made.take.no.too-many-skins' },
  animation: { called: 'make.animation', unnamed: 'made.myAnimation', whose: 'editor.play.title', kept: 'made.take.keptAnimation', tooMany: 'made.take.no.too-many-animations' },
  color: { called: 'made.plainColor', unnamed: 'made.plainColor', kept: 'made.take.keptColor', tooMany: 'made.take.no.too-many-colors' },
  block: { called: 'editor.shape.block', unnamed: 'made.myBlock', kept: 'made.take.keptBlock', tooMany: 'made.take.no.too-many-blocks' },
  object: { called: 'made.object', unnamed: 'made.myObject', kept: 'made.take.keptObject', tooMany: 'made.take.no.too-many-objects' },
  // (To a person one with things in it is an animation like the others.)
  scene: { called: 'make.animation', unnamed: 'made.myAnimation', whose: 'editor.play.title', kept: 'made.take.keptAnimation', tooMany: 'made.take.no.too-many-animations' },
  hat: { called: 'hat', unnamed: 'made.myHat', kept: 'made.take.keptHat', tooMany: 'made.take.no.too-many-hats' },
};
// kind: as in the file, or its own word. None: a companion's.
export const wordsFor = kind => WORDS[wordOf(kind ?? 'companion')];
