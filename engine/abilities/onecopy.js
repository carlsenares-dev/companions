// A copy of a companion, drawn once wherever it's asked for: a faint double, a shadow, a picture of it. Not an ability itself.

import { env } from '../core.js';
import { hooks } from '../hooks.js';
import { evilLook } from '../skins.js';
import { buildCompanion } from '../rig.js';
import { blit } from '../pixels.js';

// A copy of it drawn at (x, y) (where its feet would be), as it looks now with `pose` changed (its
// other colors: { swap: OTHER }, its own eyes) and in `shape` (its own by default), `alpha`
// see-through. Only a drawing, never a companion.
export function drawCopy(me, now, { x = me.x, y = me.y, s = me.s, alpha = 1, pose = {}, shape = me.shape } = {}) {
  if (alpha <= 0) return;
  if (hooks.standsStill?.(me)) now = 0;                        // (one that stands still does so in a mirror and under a lens, too: companion.js)
  const look = me.evil ? evilLook(me.design, me.look) : me.look;
  const rig = buildCompanion(look.design || me.design, { ...me.pose, ...pose, outfit: me.outfit, eyeColors: look.eyes, extra: look.extra,
    view: me.view, face: me.face, ...shape }, now);
  const ctx = env.ctx, a = ctx.globalAlpha;
  ctx.globalAlpha = a * alpha;
  blit(rig.px, x, y, s, now, look);
  ctx.globalAlpha = a;
}
