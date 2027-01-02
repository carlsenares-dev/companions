// Raising its eyebrows, like Clippy does now and then while it waits for you: it looks up at you,
// its eyebrows go up, down and up again, quick, as if to say "well?". The eyebrows up are its
// design's "brows" look (in "variants", and in its side view's variants if it has one).

import { wait, isCurrent } from '../core.js';

// Its eyebrows up for ms, then down again (unless something else has taken over meanwhile).
export async function raiseBrows(g, ms) {
  const p = g.me.pose, has = !!g.me.design.body.variants?.brows;
  if (has) p.variant = 'brows';
  try { await wait(ms, g); } finally { if (isCurrent(g) && p.variant === 'brows') p.variant = null; }
}

export default {
  label: 'Raises eyebrows',
  size: 'small',
  async idle(g) {
    const p = g.me.pose;
    p.eyes = 'up';
    await wait(300, g);
    await raiseBrows(g, 380);
    await wait(160, g);
    await raiseBrows(g, 700);
    await wait(300, g);
    p.eyes = 'center';
  },
};
