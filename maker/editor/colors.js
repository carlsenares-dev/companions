// Colors as the editor needs them: the ones a new drawing starts with, from and to hue and shade, what
// somebody types into the field, and a word for each (for a screen reader and the hints).
//   hsv: [hue 0-360, how strong 0-1, how light 0-1]

// Bit's blue in the middle, and what a figure needs around it: dark and light for eyes, a few strong colors, skin and wood.
export const STARTER = ['#1b2a40', '#ffffff', '#c5ced8', '#77838f', '#e5484d', '#f58f3c', '#ffd34e', '#96d35f',
  '#2f9e5b', '#27b8a9', '#3db4f5', '#2f6fd6', '#8a5cd6', '#ff8fb8', '#f6c8a4', '#8b5a2b'];

const channels = hex => [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16));
const hexOf = rgb => `#${rgb.map(v => Math.round(Math.min(255, Math.max(0, v))).toString(16).padStart(2, '0')).join('')}`;

export function toHsv(hex) {
  const [r, g, b] = channels(hex).map(v => v / 255), high = Math.max(r, g, b), d = high - Math.min(r, g, b);
  const hue = !d ? 0 : high === r ? ((g - b) / d + 6) % 6 : high === g ? (b - r) / d + 2 : (r - g) / d + 4;
  return [hue * 60, high ? d / high : 0, high];
}
export function fromHsv([hue, strong, light]) {
  const at = n => { const k = (n + hue / 60) % 6; return 255 * light * (1 - strong * Math.max(0, Math.min(k, 4 - k, 1))); };
  return hexOf([at(5), at(3), at(1)]);
}
// "#3DB4F5", "3db4f5" or "3bf" as a color, or null.
export function readHex(text) {
  const [, digits] = /^\s*#?([0-9a-f]{6}|[0-9a-f]{3})\s*$/i.exec(text) ?? [];
  if (!digits) return null;
  return `#${digits.length === 3 ? [...digits].map(ch => ch + ch).join('') : digits}`.toLowerCase();
}

// Its name: { word, tone }, the word a key of editor.color.*, the tone "light", "dark" or null.
const HUES = [[14, 'red'], [40, 'orange'], [66, 'yellow'], [165, 'green'], [192, 'teal'], [255, 'blue'], [290, 'purple'], [342, 'pink'], [361, 'red']];
export function colorWord(hex) {
  const [hue, strong, light] = toHsv(hex);
  if (light < 0.12) return { word: 'black', tone: null };
  if (strong < 0.1 || (strong < 0.2 && light < 0.6)) return light > 0.95 ? { word: 'white', tone: null } : { word: 'gray', tone: light > 0.72 ? 'light' : light < 0.4 ? 'dark' : null };
  const [, word] = HUES.find(([to]) => hue < to), warm = word === 'orange' || (word === 'red' && hue < 90) || word === 'yellow';
  if (warm && word !== 'yellow' && light < 0.72 && strong < 0.85) return { word: 'brown', tone: light < 0.4 ? 'dark' : null };
  if (word === 'red' && strong < 0.55) return { word: 'pink', tone: null };
  return { word, tone: light < 0.55 ? 'dark' : strong < 0.45 ? 'light' : null };
}
