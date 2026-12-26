// What only a page's own script asks for, for embed.js to load when it does: the companions it brings itself (made.js,
// Companions.addDesign), and a companion put or sent to an exact point and a party (directed.js). Unbundled (from a static
// server) these are the repository's modules; the release build replaces this module with one that loads each one's own file
// from next to the script (build.mjs), so a page that never asks never loads it.
export const loadMade = () => import('./made.js');
export const loadDirected = () => import('./directed.js');
