// Cleanup is safe until the replacement has actually begun settling.
const settled = new WeakMap();
export function settling(g) { settled.set(g.me, g.n); }
export const number = g => g.began ?? g.n;
export const cleans = g => !(settled.get(g.me) > number(g));
