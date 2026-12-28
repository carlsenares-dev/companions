// The settings menu there was before (panel.js), for a host that shows it: menu-new.js says how.
import { GROUNDS } from './theme.js';
export { mountSettings } from './panel.js';
export const isNew = false;
export const groundsOf = ({ colors }) => GROUNDS[colors];
