import { env } from './core.js';

// Only the words themselves count. Looking up an array like ['still'] would find the word too.
export const choice = (choices, value, fallback) => typeof value === 'string' && Object.hasOwn(choices, value) ? value : fallback;

// Sizes were also saved as strings, in the same spelling as the number.
function sizeNumber(value) {
  if (typeof value === 'number') return value;
  const size = typeof value === 'string' ? Number(value) : NaN;
  return String(size) === value ? size : NaN;
}

export function screenSize(value, fallback = 5) {
  const size = sizeNumber(value);
  return size >= env.MIN_S && size <= env.MAX_S ? size : fallback;
}

export function sizeStep(value, steps, fallback = 0) {
  const step = sizeNumber(value);
  return Object.hasOwn(steps, step) ? step : fallback;
}
