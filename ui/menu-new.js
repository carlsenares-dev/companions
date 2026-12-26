// Which settings menu a host shows: it takes it from here, or from menu-old.js, and that one word is all there is to change.
//
//   import { mountSettings } from '../ui/menu-new.js';
//
// Each brings only its own menu, so that is all a page loads and all a build has in it. A host hands over what both of them want
// (each leaves alone what only the other one uses), and what somebody has saved counts in both. isNew is for what a host draws around it.
export { mountSettings } from './menu/menu.js';
export const isNew = true;
