import { COLORS } from './menu/css/look.js';
export { mountSettings } from './menu/menu.js';
export const groundsOf = ({ color }) => ({ light: COLORS[color].light.ground, dark: COLORS[color].dark.ground });
