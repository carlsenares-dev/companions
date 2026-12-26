// The menu's look: its colors as tokens (CSS custom properties) for Blue and Neutral, each light
// and dark, plus Bit's blue as the one accent, and the menu's layout choices. An element with the
// class companions-theme carries them, and everything inside it reads var(--frame), var(--acc) …:
// the panel's root, and the host's own frame around it (the website's sheet, the desktop window's
// page), so the whole sheet and the whole window change together.
//
//   data-theme   system (the computer's light or dark) | light | dark
//   data-colors  blue (surfaces tinted towards Bit) | neutral
//   data-density comfortable | compact
//
// The shades keep one order in every theme: the companion list (--frame) darkest, then the
// companion's page (--page), then the cards on it (--card).

const NEUTRAL_LIGHT = {
  frame: '#E9ECF1', page: '#F7F8FA', card: '#FFFFFF', well: '#F2F4F7', raise: '#FFFFFF',
  line: '#E3E6EB', 'line-2': '#D5D9E0',
  ink: '#1B1E24', 'ink-2': '#474D57', muted: '#626973', dim: '#979DA6',
  stage: '#EEF1F5', floor: 'rgba(0, 0, 0, .09)',
  shadow: '0 1px 2px rgba(18, 22, 30, .05), 0 4px 14px rgba(18, 22, 30, .05)',
  'shadow-pop': '0 10px 30px rgba(18, 22, 30, .16), 0 2px 6px rgba(18, 22, 30, .08)',
  hover: 'rgba(18, 22, 30, .045)', 'sw-off': '#CCD1D9', live: '#23A55A',
  'seg-on': '0 1px 2px rgba(0, 0, 0, .12), 0 0 0 1px var(--line)', 'top-seg': 'rgba(255, 255, 255, .6)',
  'swatch-ring': 'rgba(0, 0, 0, .14)', popover: '#FFFFFF', 'pop-well': '#F2F4F7',
  'tint-card': '9%', 'tint-stage': '16%',
  // Bit's blue, deep enough that white text and the switches read on light surfaces (4.9:1)
  acc: '#1B74C2', 'acc-ink': '#FFFFFF', 'acc-text': '#1769B2', 'acc-soft': '#E2F1FC', 'acc-line': '#7CC6F2',
  scheme: 'light',
};
const NEUTRAL_DARK = {
  frame: '#131417', page: '#1B1D21', card: '#24272C', well: '#2C2F35', raise: '#2E3238',
  line: '#2F3338', 'line-2': '#3A3F46',
  ink: '#ECEEF1', 'ink-2': '#C3C8CE', muted: '#9AA0A8', dim: '#6C727A',
  stage: '#1C1F23', floor: 'rgba(0, 0, 0, .35)',
  shadow: '0 1px 0 rgba(255, 255, 255, .03) inset, 0 4px 14px rgba(0, 0, 0, .25)',
  'shadow-pop': '0 14px 40px rgba(0, 0, 0, .55)',
  hover: 'rgba(255, 255, 255, .045)', 'sw-off': '#474C54', live: '#3DD07A',
  'seg-on': '0 0 0 1px var(--line-2)', 'top-seg': 'var(--raise)',
  'swatch-ring': 'rgba(255, 255, 255, .22)', popover: '#33373E', 'pop-well': '#3D4249',
  'tint-card': '14%', 'tint-stage': '22%',
  // Bit's own blue on dark surfaces
  acc: '#3DB4F5', 'acc-ink': '#05223A', 'acc-text': '#8FDCFF', 'acc-soft': 'rgba(61, 180, 245, .16)', 'acc-line': 'rgba(61, 180, 245, .55)',
  scheme: 'dark',
};
// Blue: the same, with the surfaces tinted towards Bit (pale blue-greys, deep navy).
const BLUE_LIGHT = {
  ...NEUTRAL_LIGHT,
  frame: '#DCE7F2', page: '#F1F6FB', well: '#EAF1F8', line: '#D3DFEC', 'line-2': '#C1D2E3',
  ink: '#122030', 'ink-2': '#364A5F', muted: '#4F6379', dim: '#8496AA',
  stage: '#E2ECF6', floor: 'rgba(16, 42, 74, .12)',
  shadow: '0 1px 2px rgba(16, 42, 74, .06), 0 4px 14px rgba(16, 42, 74, .06)',
  hover: 'rgba(16, 42, 74, .05)', 'sw-off': '#BCCCDD', 'top-seg': 'rgba(255, 255, 255, .65)',
  'swatch-ring': 'rgba(10, 30, 60, .15)', 'pop-well': '#EAF1F8',
};
const BLUE_DARK = {
  ...NEUTRAL_DARK,
  frame: '#0A1420', page: '#0F1C2B', card: '#16273A', well: '#1D3249', raise: '#213851',
  line: '#20354D', 'line-2': '#2A445F',
  ink: '#E9F1FA', 'ink-2': '#BDD0E3', muted: '#8EA5BD', dim: '#5E7791',
  stage: '#0D1A28', hover: 'rgba(255, 255, 255, .05)', 'sw-off': '#34506D', popover: '#223A52', 'pop-well': '#2C4762',
};

// What the menu stands on in each of its colors, for a host that colors a window around it.
export const GROUNDS = { blue: { light: BLUE_LIGHT.frame, dark: BLUE_DARK.frame }, neutral: { light: NEUTRAL_LIGHT.frame, dark: NEUTRAL_DARK.frame } };

const block = (selector, tokens) => `${selector} {\n${Object.entries(tokens)
  .map(([name, value]) => (name === 'scheme' ? `  color-scheme: ${value};` : `  --${name}: ${value};`)).join('\n')}\n}`;
const T = '.companions-theme';
export const THEME_CSS = [
  block(T, NEUTRAL_LIGHT),
  block(`${T}[data-colors="blue"]`, BLUE_LIGHT),
  `@media (prefers-color-scheme: dark) {\n${block(`${T}:not([data-theme="light"])`, NEUTRAL_DARK)}\n${block(`${T}[data-colors="blue"]:not([data-theme="light"])`, BLUE_DARK)}\n}`,
  block(`${T}[data-theme="dark"]`, NEUTRAL_DARK),
  block(`${T}[data-theme="dark"][data-colors="blue"]`, BLUE_DARK),
  // spacing
  `${T} { --row: 40px; --act: 46px; --gap: 14px; --pad: 18px; --radius: 16px; }`,
  `${T}[data-density="compact"] { --row: 32px; --act: 36px; --gap: 10px; --pad: 14px; --radius: 13px; }`,
].join('\n');

// The menu's look and layout, and which companions its list shows, saved as panel preferences
// (runtime.getPreference), and what each may be. The first of each is the default.
export const LOOK = {
  theme: ['system', 'light', 'dark'],
  colors: ['blue', 'neutral'],
  list: ['list', 'grid'],
  filter: ['all', 'on'],
  density: ['comfortable', 'compact'],
  columns: ['2', '1'],
  // (of ui/menu/: its color, whose lists are in ui/menu/css/look.js; a companion's moves as tiles or in groups, and the plain colors as dots
  // or as pictures)
  color: ['sky', 'lilac', 'mint', 'rose', 'peach'],
  moves: ['tiles', 'groups'],
  dots: ['dots', 'pictures'],
};
export function readLook(runtime) {
  return Object.fromEntries(Object.entries(LOOK).map(([key, choices]) => {
    const saved = runtime.getPreference('panel.' + key, choices[0]);
    return [key, choices.includes(saved) ? saved : choices[0]];
  }));
}
export function saveLook(runtime, key, value) {
  if (LOOK[key]?.includes(value)) runtime.setPreference('panel.' + key, value);
}

// Puts the look on an element (the panel's root, the host's frame around it).
export function applyTheme(element, look) {
  element.classList.add('companions-theme');
  element.dataset.theme = look.theme;
  element.dataset.colors = look.colors;
  element.dataset.density = look.density;
}
