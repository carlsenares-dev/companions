// What the website's script has in the place of engine/generalways.js (web/build.mjs puts it there): none of our companions goes
// by jetpack, parachute, grappling hook or wormhole, only those that a page brings itself (made.js). Their file brings the real
// ones along, so these are here before anybody can go by them (engine/catalog.js says who can).
let ways = null;
export const takeWays = code => { ways = code; };
export const jetpackTo = (...trip) => ways.jetpackTo(...trip);
export const parachuteTo = (...trip) => ways.parachuteTo(...trip);
export const hookTo = (...trip) => ways.hookTo(...trip);
export const wormholeTo = (...trip) => ways.wormholeTo(...trip);
export const wormholeEnds = (...trip) => ways.wormholeEnds(...trip);
export const jetpackOldTo = null;                      // (only for comparing, in the preview)
