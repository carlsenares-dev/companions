// The settings sheet and the menu in it (sheet.js, ui/), for embed.js to load the first time
// they're wanted. Unbundled (from a static server) these are the repository's modules; the release
// build replaces this module with one that loads the menu's own file from next to the script
// (build.mjs), so a page whose visitor never reaches for the settings never loads the menu.
export const loadMenu = () => import('./sheet.js');
