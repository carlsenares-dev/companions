// The general ways come with the first design that uses them, or with the mode
// rules for a rescue that needs one in place of a louder way of its own.
let ways = null;
export const takeWays = code => { ways = code; };
export const jetpackTo = (...trip) => ways.jetpackTo(...trip);
export const parachuteTo = (...trip) => ways.parachuteTo(...trip);
export const hookTo = (...trip) => ways.hookTo(...trip);
export const wormholeTo = (...trip) => ways.wormholeTo(...trip);
export const wormholeEnds = (...trip) => ways.wormholeEnds(...trip);
export const jetpackOldTo = null;                      // (only for comparing, in the preview)
