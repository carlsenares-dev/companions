// Somebody whose parts a move draws itself for a while, in place of its own drawing (me.veil): what one sees of it then takes the
// clicks, too, also where its own body isn't (me.lies, companion.js). Not an ability itself.

import { squaresOf } from '../rig.js';

// Its veil: layersOf(rig) gives the layers, and it says itself when it moves (paced: desktop/app/pacing.js). `stands()` is how they
// are right now, as a text, roughly: only when that is another the squares for the clicks are worked out anew.
export function veiled(me, layersOf, stands) {
  let of = null, was = null;
  me.veil = Object.assign(rig => {
    const layers = layersOf(rig), now = stands();
    if (rig !== of || now !== was) { of = rig; was = now; me.lies = squaresOf(layers); }
    return layers;
  }, { paced: true });
}
export const unveiled = me => { me.veil = me.lies = null; };
