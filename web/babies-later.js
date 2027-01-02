// What the website's script has in the place of engine/babies.js (web/build.mjs puts it there): only Clawd has babies, and its file
// brings them. So they are here before it is, and nobody waits for them.
let babies = null;
export const takeBabies = code => { babies = code; };
export const updateBabies = (me, now) => babies?.updateBabies(me, now);
// (Only for a design that has some: engine/acts.js, runtime/showme-play.js.)
export const spawnBabies = g => babies.spawnBabies(g);
