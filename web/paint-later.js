// What the website's script has in the place of engine/paint.js (web/build.mjs puts it there): few visitors ever choose which
// parts of a companion take a color. Without the real one every look is as its design says (engine/skins.js asks HERE).
// It comes in a file of its own, or along with the menu, and is handed to takePaint(), once.
import { hooks } from '../engine/hooks.js';

export let HERE = false, chosenPalette, clearEyes, inSquares;
// (Only asked for a player skin, and none of the companions here is one.)
export let namesOf = () => new Map();
export function takePaint(paint) {
  if (HERE) return;
  ({ HERE, chosenPalette, clearEyes, inSquares, namesOf } = paint);
  hooks.paintCame?.();
}
