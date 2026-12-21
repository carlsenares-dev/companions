// A cat's own poses (Bastet): the drawings of her side view's variants, each at its own size and
// standing on the ground (sitting up like her statue, a paw out swatting, stretched out leaping,
// curled up, the big stretch), and getting back on her four feet. Not an ability itself.
//
// (sitdown.js has sitting down and standing up again; this is for the other drawings.)

import { setShape, snapShape } from '../companion.js';

// Into her drawing `name`, facing `face` (1 right, -1 left), at once. False if she hasn't got it.
export function strike(me, name, face = me.face) {
  const art = me.design.body.side?.variants?.[name]?.art;
  if (!art) return false;
  Object.assign(me.pose, { variant: name, legs: 'none' });
  setShape(me, 'side', 'side', face);
  me.target = { bw: art[0].length, bh: art.length, leg: 0, view: 'side', face };
  snapShape(me);
  return true;
}

// Back on her four feet, side-on, facing `face`, at once (sitdown.js's standUp also turns her to the front).
export function onFeet(me, face = me.face) {
  Object.assign(me.pose, { variant: null, legs: 'stand' });
  setShape(me, 'side', 'side', face);
  snapShape(me);
}
