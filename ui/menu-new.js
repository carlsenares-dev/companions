// Which settings menu a host shows: it takes it from here, or from menu-old.js, and that one word is all there is to change.
//
//   import { mountSettings } from '../ui/menu-new.js';
//
// Each brings only its own menu, so that is all a page loads and all a build has in it. A host hands over what both of them want
// (each leaves alone what only the other one uses), and what somebody has saved counts in both. isNew and groundsOf are for what a host draws
// around it: groundsOf(themeRoot.dataset) gives the color the menu stands on in that look, { light, dark } as #rrggbb.
import { COLORS } from './menu/css/look.js';
export { mountSettings } from './menu/menu.js';
export const isNew = true;
export const groundsOf = ({ color }) => ({ light: COLORS[color].light.ground, dark: COLORS[color].dark.ground });
