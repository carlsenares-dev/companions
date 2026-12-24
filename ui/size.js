// The size that the menu's minus and plus lead to: the next whole one, or below 4, where a step is a large part of the
// whole, the next half, if the screen has the pixels for it (`dpr`: at least two to a point).
import { env, clamp } from '../engine/core.js';

export function nextSize(size, by, dpr = 1) {
  const parts = dpr >= 2 && (by > 0 ? size < 4 : size <= 4) ? 2 : 1, at = size * parts;
  return clamp((by > 0 ? Math.floor(at) + 1 : Math.ceil(at) - 1) / parts, env.MIN_S, env.MAX_S);
}
