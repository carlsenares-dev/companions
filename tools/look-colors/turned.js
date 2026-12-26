// Mint, rose and peach, worked out from the blue one: every color is as light as it was there, only its hue is another.
import { moved } from './oklab.js';
const BLUE = { light: '#1238C8', dark: '#7FB6FF' }, HUES = { mint: [165], rose: [8, BLUE], peach: [58, BLUE] };
export const turnedFrom = its => Object.fromEntries(Object.entries(HUES).map(([color, [hue, ring = null]]) => [color, Object.fromEntries(Object.entries(its).map(([mode, list]) => [mode,
  Object.fromEntries(Object.entries(list).map(([name, value]) => [name, name === 'focus' ? ring?.[mode] ?? value : moved(value, { hue })]))]))]));
