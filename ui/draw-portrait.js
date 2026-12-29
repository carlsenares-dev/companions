// A companion's picture as the website's page API draws it. In a file of its own: the website's script has it from the
// start, and the pictures of the menu (portrait.js) only once a visitor opens that.
import { env } from '../engine/core.js';
import { clockNow } from '../engine/clock.js';
import { makeCompanion, drawCompanion } from '../engine/companion.js';
import { hatAside, hatHeight } from '../engine/outfits.js';
import { wornOf } from '../engine/settings.js';
import { lookFor } from '../engine/skins.js';

// What hangs from a companion hangs straight down in a picture, whenever it's drawn: a part turned a
// little is blurred at one art pixel and changes how wide the picture is.
export const hangStill = c => { if ((c.look.design || c.design).body.hanging) c.pose.pace = 0; };

// A companion drawn still into a canvas, as big as fits, standing on its bottom edge, in what was chosen for it: the picture stays when
// what it has on for a while (a nightcap, a coat of paint) is off again. room: spare columns beside it, at least. (A
// hat somebody made can be higher and wider than any of ours.)
export function drawPortrait(canvas, me, { room = 6 } = {}) {
  const d = me.design, art = d.body.art, { skin, outfit } = wornOf(me);
  const wide = art?.[0].length ?? 12, W = wide + Math.max(room, 2 * hatAside(outfit.head, wide)), H = (art?.length ?? 5) + (d.body.legs?.length ?? 1) + Math.max(6, hatHeight(outfit.head) + 1);
  const s = Math.max(1, Math.floor(Math.min(canvas.width / W, canvas.height / H)));
  const c = makeCompanion(d, s);
  Object.assign(c, { look: lookFor(d, skin, me.paint), outfit, x: canvas.width / 2, y: canvas.height - 2 * s });
  hangStill(c);
  const ctx = canvas.getContext('2d'), keep = env.ctx;
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  ctx.imageSmoothingEnabled = false;
  env.ctx = ctx;
  try { drawCompanion(c, clockNow()); } finally { env.ctx = keep; }
}
