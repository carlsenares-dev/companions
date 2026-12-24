// What lies over a companion's skin for a while: a coat of paint, the colors of winter, the lioness Bastet becomes. The skin
// that was chosen stays underneath, and that one can change meanwhile (a skin somebody made comes or goes:
// runtime/follow-own.js). So a layer is no finished look, it says how to make one out of whatever lies below it:
//
//   layer = { make(under, design) }        gives the look with the layer on, a new object each time, or null when it
//                                          doesn't go with the look below: then it isn't there any more
//
//   layOver(me, layer)                     lays it on top of everything
//   takeOff(me, layer, instead)            takes it off, wherever it lies. Off already: nothing happens. `instead`: a
//                                          layer for its place
//   liesOn(me, layer)                      whether it's still there
//   withLayer(look, layer, design)         a look with that layer on
//   inSkin(key)                            a layer that shows another skin of its design
//   ownLook(me)                            what it wears under all of them: the skin that was chosen
//
// How far it is (a coat half painted on) a layer keeps itself, so it's as far over the next skin. What a person chooses in
// the settings takes all layers off (applySettings in settings.js): a move that laid one down asks liesOn when it matters.
// Each look with a layer on knows what it's made of: `laid`, { layer, under }. One whose colors change by the clock alone has
// `moves`, true for as long as they do: a host that draws only when something changes goes on then (desktop/app/pacing.js).

import { lookFor } from './skins.js';

export function withLayer(under, layer, design) {
  const look = layer.make(under, design);
  return look ? Object.assign(look, { laid: { layer, under } }) : under;
}
export function layOver(me, layer) { me.look = withLayer(me.look, layer, me.design); }

export function ownLook({ look }) {
  while (look.laid) look = look.laid.under;
  return look;
}
export function liesOn({ look }, layer) {
  for (let { laid } = look; laid; { laid } = laid.under) if (laid.layer === layer) return true;
  return false;
}

export function takeOff(me, layer, instead = null) { me.look = without(me.look, layer, instead, me.design); }
// (Only what lies above it is made anew: with nothing above, the look below is the very same object as before.)
function without(look, layer, instead, design) {
  const { laid } = look;
  if (!laid) return look;
  if (laid.layer === layer) return instead ? withLayer(laid.under, instead, design) : laid.under;
  const under = without(laid.under, layer, instead, design);
  return under === laid.under ? look : withLayer(under, laid.layer, design);
}

export const inSkin = key => ({ make: (under, design) => Object.create(lookFor(design, key)) });
