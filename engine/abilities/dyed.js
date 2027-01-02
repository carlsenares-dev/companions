// Another color on somebody for a moment, from one height of it to another: a tide that comes up it, or a color
// drawn out of it from the top down. Only how it's drawn: its skin and its settings stay as they are, its eyes and
// what it wears keep their colors, and off() (in the move's `finally`) gives it its own look back. Not an ability itself.

import { lightness, fromLab } from '../color.js';
import { layOver, takeOff } from '../look-over.js';

// `colorOf(hex, tag, c, r, now)`: what its own color `hex` turns into there. Returns the dye, on it from the share
// `from` of its height down to `to` (0 its top, 1 the ground; stretched, it's
// a little above 0): nothing yet, to begin with.
export function dyed(o, colorOf) {
  if (o.look.coat) takeOff(o, o.look.coat);              // (a coat of paint it has on is washed off)
  const top = Math.min(-2, o.rig ? o.rig.top : -(o.shape.bh + o.shape.leg));
  const dye = { from: -1, to: -1, off: () => takeOff(o, dye), make: own => Object.assign(Object.create(own), { color(tag, c, r, now, ink) {
    const hex = own.color(tag, c, r, now, ink), at = r < 0 ? (r - top) / -top : 1;
    if (tag === 'E' || tag === 'C' || at < dye.from || at >= dye.to) return hex;
    return colorOf(hex, tag, c, r, now) + hex.slice(7);  // (what a skin leaves out stays see-through)
  } }) };
  layOver(o, dye);
  return dye;
}

// A color with nothing left in it but how light it is.
const grays = new Map();
export function grayOf(hex) {
  const key = hex.slice(0, 7);
  if (!grays.has(key)) grays.set(key, fromLab([0.15 + 0.75 * lightness(key), 0, 0]));
  return grays.get(key);
}
