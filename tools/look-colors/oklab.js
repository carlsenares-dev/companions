// Colors as they are seen (OKLab: how light, and two sides), and back.
const lin = v => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4), gam = v => (v <= 0.0031308 ? v * 12.92 : 1.055 * v ** (1 / 2.4) - 0.055);
export const partsOf = hex => [1, 3, 5].map(at => parseInt(hex.slice(at, at + 2), 16) / 255);
export const labOf = parts => {
  const [r, g, b] = parts.map(lin), l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b), m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b), s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
  return [0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s, 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s, 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s];
};
const rgbOf = (L, A, B) => {
  const l = (L + 0.3963377774 * A + 0.2158037573 * B) ** 3, m = (L - 0.1055613458 * A - 0.0638541728 * B) ** 3, s = (L - 0.0894841775 * A - 1.291485548 * B) ** 3;
  return [4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s, -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s, -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s];
};
// Another lightness (added), another strength (times) and another hue (degrees, or null for the same one). What a screen can't show gets weaker.
export function moved(hex, { light = 0, much = 1, hue = null } = {}) {
  const [L, A, B] = labOf(partsOf(hex)), angle = hue === null ? Math.atan2(B, A) : hue * Math.PI / 180, to = Math.min(1, Math.max(0, L + light));
  let c = Math.hypot(A, B) * much, rgb;
  do { rgb = rgbOf(to, c * Math.cos(angle), c * Math.sin(angle)); c *= 0.97; } while (c > 0.001 && rgb.some(v => v < -0.0005 || v > 1.0005));
  return `#${rgb.map(v => Math.round(gam(Math.min(1, Math.max(0, v))) * 255).toString(16).padStart(2, '0')).join('')}`.toUpperCase();
}
export const bright = hex => partsOf(hex).map(lin).reduce((sum, part, i) => sum + part * [0.2126, 0.7152, 0.0722][i], 0);
export const apart = (one, other) => { const [high, low] = [bright(one), bright(other)].sort((a, b) => b - a); return (high + 0.05) / (low + 0.05); };
