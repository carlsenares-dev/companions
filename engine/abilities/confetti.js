// Confetti, the way an app celebrates (Duo finishing a lesson, its streak going up): a burst of
// little bits of paper in bright colors that fly up and flutter down, swaying as they fall. Not an
// ability itself: the burst its moves share.

import { rand, pick } from '../core.js';
import * as fx from '../particles.js';

// Duolingo's bright colors: blue, red, yellow, green, purple and orange.
export const CONFETTI = ['#1CB0F6', '#FF4B4B', '#FFC800', '#58CC02', '#CE82FF', '#FF9600'];

// n bits of confetti bursting up from (x, y) and fluttering down.
export function confetti(x, y, s, n = 18, colors = CONFETTI) {
  for (let k = 0; k < n; k++) {
    fx.emit({ kind: 'square', x: x + rand(-2, 2) * s, y: y + rand(-1, 1) * s, vx: rand(-15, 15) * s, vy: -rand(14, 24) * s, g: 24 * s,
      life: rand(1100, 1600), size: rand(0.5, 0.75), color: pick(colors), wobble: true, fade: 1 });
  }
}
