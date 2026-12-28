// The website gets free flight with the first companion that floats. Other moves can
// still use air spots, and the runtime checks room around those as usual.
export { aloft } from '../engine/wander.js';
let flight;
export const takeFlight = code => { flight = code; };
export const canWander = me => flight?.canWander(me) ?? false;
export const wander = (g, options) => flight.wander(g, options);
