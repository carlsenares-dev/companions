// A look of a design drawn at a size of its own, shown at once: a hen fluffed up on her nest, a frog
// stretched out in a leap. Not an ability itself.

import { turnTo } from './jump.js';

// Shows the look `variant` of its front or side view at the size it's drawn, standing on legs `leg`
// long. False when its design has no such look.
export function ownLook(me, variant, { view = me.view, face = me.face, leg = 0 } = {}) {
  const body = me.design.body, art = (view === 'side' ? body.side?.variants : body.variants)?.[variant]?.art;
  if (!art) return false;
  me.pose.variant = variant;
  me.view = view; me.face = face;
  me.shape = { bw: art[0].length, bh: art.length, leg };
  me.target = { ...me.shape, view, face };
  return true;
}

// Back to its plain drawing at once: side-on toward dir (-1, 1), or facing you (0).
export function plainLook(me, dir = 0) {
  me.pose.variant = null;
  me.pose.legs = 'stand';
  turnTo(me, dir);
}
