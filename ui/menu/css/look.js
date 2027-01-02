// The menu's look: light or dark, and one of five colors as its accent. The menu is made of the same pixels as the companions in it: every
// corner, switch and sign of whole ones of two points (as large as theirs in the list), and what is chosen or on is filled with its color.
//
// First every color, size, space and time, as custom properties. An element with the class companions-look has them: the menu itself, and
// the host's own frame around it (themeRoot), so that the whole window changes together.
//
//   data-theme     system (the computer's light or dark) | light | dark
//   data-color     sky | lilac | mint | rose | peach (LOOK in ../../theme.js); any other, or none, is sky
//
// What is read and pressed stands on neutral grays, and where companions stand there is sky: both are the same whichever color is chosen (SAME).
// The color is only for what is set, where one is, the main button and the ring around what is chosen (ACCENTS).
//
// Nothing outside this file has a color or a time of its own (tools/menu-css.test.mjs, which also holds how much what is read and what is
// seen stands out, in all ten lists). Below them stands how all of it is drawn (PLATES).
const SAME = {
  light: {
    // what is read
    ground: '#F1F1F3',               // behind everything
    list: '#F1F1F3',                 // the side bar
    sheet: '#FFFFFF',
    ink: '#1C1C1E',
    'ink-2': '#424246',              // beside it
    'ink-3': '#5F5F64',              // what one reads second
    rule: '#E5E5E8',                 // between two rows
    'rule-on-ground': '#D2D2D6',
    // what is pressed
    field: '#EDEDEF',                // a button, a value, the search
    'field-hover': '#E1E1E4',
    'key-edge': '#B8B8BD',           // the row of pixels under a button, gone while it's pressed
    'set-ink': '#FFFFFF',            // on what is set
    off: '#737378',                  // the outline of what isn't
    track: '#8A8A8F',                // the rest of a slider
    hover: '#F4F4F6',
    'hover-on-ground': '#E3E3E6',
    play: '#737378',
    pop: '#FFFFFF',                  // a small menu
    squares: '#E8EAEC', // the editor's paper
    // the sky they stand under
    stage: '#B5DAF8',                // the big picture
    cloud: '#D8EDFD',                // ... and what it's empty with (CLOUDS)
    floor: '#56708A', shelf: '#56708A', // the edge under their feet, and the upper row's, where they stand in two
    'stage-ink': '#10243A',          // the name on it
    'stage-window': '#FFFFFF',       // the windows they jump on, with a bar and lines of text
    'stage-window-bar': '#6FA9DC',
    'stage-text': '#CFE1F1',
    'stage-shade': '#8DBBE0',        // those one is only compared with
    plate: '#D2E6F6',                // under a small picture
    'plate-hover': '#BFDBF1',
    'plate-ink': '#10243A',
    'play-on-plate': '#4C7396',
  },
  dark: {
    ground: '#262628', list: '#262628', sheet: '#1C1C1D', ink: '#F4F4F5', 'ink-2': '#D1D1D4', 'ink-3': '#AEAEB3', rule: '#313133', 'rule-on-ground': '#434346',
    field: '#303032', 'field-hover': '#3D3D40', 'key-edge': '#5B5B60', 'set-ink': '#141415', off: '#9C9CA1', track: '#6E6E73', hover: '#282829', 'hover-on-ground': '#343437', play: '#9C9CA1', pop: '#2B2B2D',
    squares: '#414449',
    stage: '#1F3F61', cloud: '#294B6F', floor: '#8FA6BD', shelf: '#8FA6BD', 'stage-ink': '#F1F7FD', 'stage-window': '#16202B', 'stage-window-bar': '#6D9CC8', 'stage-text': '#35506B', 'stage-shade': '#4A739B',
    plate: '#2A3D51', 'plate-hover': '#344B63', 'plate-ink': '#F1F7FD', 'play-on-plate': '#9FBAD3',
  },
};
//   set              what is set: on, chosen, how far; and where one is
//   ring             round the chosen picture
//   check-on-plate   on a small picture
//   focus            where the keyboard is: a color far from the others
const accent = (set, hover, { onPlate = set, focus }) => ({ set, 'set-hover': hover, ring: set, 'check-on-plate': onPlate, focus });
const ACCENTS = {
  sky: { light: accent('#1A6BCB', '#1459AB', { focus: '#C2410C' }), dark: accent('#4FA3F7', '#7BBBFA', { onPlate: '#8CC5FC', focus: '#FDBA74' }) },
  lilac: { light: accent('#8B3D96', '#73307D', { focus: '#1238C8' }), dark: accent('#D98FE2', '#E5B0EB', { onPlate: '#E9BDEE', focus: '#7FB6FF' }) },
  mint: { light: accent('#02815D', '#006C4D', { focus: '#C2410C' }), dark: accent('#16BA88', '#68CCA4', { onPlate: '#7FD4B0', focus: '#FDBA74' }) },
  rose: { light: accent('#B8365B', '#9B2C4B', { focus: '#1238C8' }), dark: accent('#EA738D', '#F397A8', { onPlate: '#F7A5B3', focus: '#7FB6FF' }) },
  peach: { light: accent('#A25704', '#884802', { focus: '#1238C8' }), dark: accent('#E2842F', '#EBA36B', { onPlate: '#EFB07F', focus: '#7FB6FF' }) },
};
// All that holds for a color, light and dark.
export const COLORS = Object.fromEntries(Object.entries(ACCENTS).map(([color, its]) => [color, { light: { ...SAME.light, ...its.light }, dark: { ...SAME.dark, ...its.dark } }]));
// The paper stays neutral in every color. The preview has its own choice of ground, independent of the window.
// Its buttons and the page in its frame (maker/stage.js) use the same values.
export const PREVIEW = `
  --preview-light: #EEF1F5; --preview-dark: #1C1F23;
  --preview-check: #D3D7DD; --preview-paper: #FFFFFF;
  --preview-floor: rgba(0, 0, 0, .09); --preview-shelf: #C3CAD5;
  --dark-floor: rgba(0, 0, 0, .35); --dark-shelf: #474C54;
  --check-floor: rgba(0, 0, 0, .22); --check-shelf: #8C939E;`;

// Mixing paint goes from black to white even when the window uses the system's colors.
export const GRID_LINE = 'rgba(126, 128, 132, .28)';
export const EDITOR_VALUES = `${PREVIEW}
  --shade-end: #000000; --tint-end: #FFFFFF;
  --spectrum: linear-gradient(to right, #f00, #ff0 16.7%, #0f0 33.3%, #0ff 50%, #00f 66.7%, #f0f 83.3%, #f00);
  --text-bar: 13.5px; --text-detail: 12.5px; --text-caption: 11.5px; --text-tiny: 11px;
  --text-question: 22px; --text-short: 18px; --text-narrow: 17px; --text-input: 16px;
  --hint-wait: 250ms; --hop: 500ms;`;

// The same in all five.
const LIGHT = `
  color-scheme: light;
  --off-pale: .42;                 /* how pale a picture is that's off */
  --dot-edge: rgba(0, 0, 0, .46);
  --paper: #FFFFFF;                /* under a player skin’s picture */
  --veil: rgba(0, 0, 0, .3);       /* over what is behind a question */`;
const DARK = `
  color-scheme: dark;
  --off-pale: .4;
  --dot-edge: rgba(255, 255, 255, .38);
  --veil: rgba(0, 0, 0, .45);`;
// Where the system has a few colors of its own for everything (Windows' high contrast) the menu is drawn with those.
const FORCED = `
  --squares: Canvas; --ground: Canvas; --list: Canvas; --stage: Canvas; --cloud: Canvas; --stage-ink: CanvasText; --floor: CanvasText; --shelf: CanvasText; --stage-window: Canvas; --stage-window-bar: CanvasText; --stage-text: GrayText; --stage-shade: GrayText;
  --plate: Canvas; --plate-hover: Canvas; --plate-ink: CanvasText; --sheet: Canvas; --ink: CanvasText; --ink-2: CanvasText; --ink-3: CanvasText; --rule: GrayText; --rule-on-ground: GrayText;
  --field: Canvas; --field-hover: Canvas; --key-edge: CanvasText; --set: Highlight; --set-hover: Highlight; --set-ink: HighlightText; --off: CanvasText; --track: GrayText; --ring: Highlight; --focus: Highlight;
  --hover: Canvas; --hover-on-ground: Canvas; --play: CanvasText; --check-on-plate: CanvasText; --play-on-plate: CanvasText; --dot-edge: CanvasText; --pop: Canvas;`;
// The clouds behind the big picture, of pixels of eight points: where each begins, and its rows ([how far down, from, to]). The frame with the
// living picture has them, too (maker/scene.css).
const CLOUDS = [['46%', [32, 24, 64], [40, 8, 88], [48, 0, 112]], ['82%', [56, 16, 40], [64, 8, 72], [72, 0, 80]], ['24%', [104, 8, 32], [112, 0, 56]]]
  .flatMap(([at, ...rows]) => rows.map(([top, from, to]) => `linear-gradient(90deg, transparent calc(${at} + ${from}px), var(--cloud) 0 calc(${at} + ${to}px), transparent 0) 0 ${top}px / 100% 8px no-repeat`)).join(', ');
// The same in light and dark: type, sizes, spaces, times.
const SIZES = `
  --font: system-ui, -apple-system, "Segoe UI", sans-serif;
  --text: 14px; --text-mid: 13px; --text-small: 12px; --text-head: 15px; --text-big: 20px; --text-title: 26px;
  --text-name: 46px; --name-room: 42cqw; --letter: .56;   /* a name on the big picture: how large, how much room it has at most, and how wide a letter is */
  --bold: 600; --heavy: 700; --thicker: .6px;     /* (the last one: a line around plain letters, for heavy ones that are no wider) */
  --space-0: 2px; --space-1: 4px; --space-2: 8px; --space-3: 12px; --space-4: 16px; --space-5: 24px; --space-6: 32px;
  --side: 24px;                    /* left and right of a page */
  --indent: 24px; --kind-side: 12px; --kind-gap: 6px;
  --list-wide: 216px; --list-start: 8px; --list-end: 8px;
  --item-high: 36px; --row-high: 40px; --row-low: 29px;
  --head-high: 64px; --stage-high: 38.2cqh; --floor-high: 4px; --stage-window-edge: 8px; --body-least: 30cqh; --tabs-high: 40px; --line-high: 44px; --line-low: 36px;
  --control-high: 32px; --control-low: 28px;
  --sign-high: 88px; --sign-big: 120px;   /* the pictures on Make your own */
  --star-high: 176px; --new-wide: 44px; --name-wide: 160px;
  --ring-wide: 2px; --focus-wide: 2px; --focus-gap: 2px; --dot: 18px;
  --move-wide: 116px; --move-high: 58px; --tile-floor: 0px; --tile-foot: 44px; --tiles-gap: 12px;
  --icon: 16px; --icon-small: 12px; --sign: 32px;     /* (whole pixels: an icon is eight of them wide, a small one six) */
  --switch-wide: 34px; --switch-high: 20px; --knob: 12px; --knob-gap: 4px; --thumb: 12px;
  --box: 18px; --check: 16px;
  --quick: 100ms; --fade: 90ms;
  --pop-shadow: 0 -2px 0 var(--ink), 0 2px 0 var(--ink), -2px 0 0 var(--ink), 2px 0 0 var(--ink);
  --clouds: ${CLOUDS};
  /* the stage's own color around what is written on it */
  --halo: 2px 0 var(--stage), -2px 0 var(--stage), 0 2px var(--stage), 0 -2px var(--stage), 2px 2px var(--stage), -2px 2px var(--stage), 2px -2px var(--stage), -2px -2px var(--stage), 0 0 6px var(--stage), 0 0 6px var(--stage);
  --halo-sign: drop-shadow(2px 0 var(--stage)) drop-shadow(-2px 0 var(--stage)) drop-shadow(0 2px var(--stage)) drop-shadow(0 -2px var(--stage));
  /* and the plate's, around the signs on a small picture of a move: what is in the picture can have any color */
  --halo-plate: drop-shadow(2px 0 var(--plate)) drop-shadow(-2px 0 var(--plate)) drop-shadow(0 2px var(--plate)) drop-shadow(0 -2px var(--plate));
  /* the corners of a picture: taken off in two steps of a pixel */
  --steps: polygon(0 4px, 2px 4px, 2px 2px, 4px 2px, 4px 0, calc(100% - 4px) 0, calc(100% - 4px) 2px, calc(100% - 2px) 2px, calc(100% - 2px) 4px, 100% 4px, 100% calc(100% - 4px), calc(100% - 2px) calc(100% - 4px), calc(100% - 2px) calc(100% - 2px), calc(100% - 4px) calc(100% - 2px), calc(100% - 4px) 100%, 4px 100%, 4px calc(100% - 2px), 2px calc(100% - 2px), 2px calc(100% - 4px), 0 calc(100% - 4px));`;

const L = '.companions-look';
const say = values => Object.entries(values).map(([name, value]) => ` --${name}: ${value};`).join('');
const each = (mode, how) => Object.entries(ACCENTS).map(([name, its], i) => `${L}${i ? `[data-color="${name}"]` : ''}${how} {${say(its[mode])} }`).join('\n');
// (The first color is there without its name. The system's own colors come last: a rule for one color in the dark weighs as much.)
export const LOOK_CSS = `
${L} {${LIGHT}${SIZES}${say(SAME.light)}\n}
${each('light', '')}
@media (prefers-color-scheme: dark) {
${L}:not([data-theme="light"]) {${DARK}${say(SAME.dark)}\n}
${each('dark', ':not([data-theme="light"])')}
}
${L}[data-theme="dark"] {${DARK}${say(SAME.dark)}\n}
${each('dark', '[data-theme="dark"]')}
@media (forced-colors: active) { ${L}${L}${L} {${FORCED}\n} }`;

// Puts it on an element: the menu's own, or the host's around it.
export function wear(node, { theme, color, density }) {
  node.classList.add('companions-look');
  Object.assign(node.dataset, { theme, color, density });
}
// A few files' rules, joined. In them & stands for whatever the menu draws itself.
export const scoped = parts => parts.join('\n').replaceAll('&', '.companions-drawn');

// ---------- how it's drawn ----------
// A plate: whatever has a ground of its own, its corners taken off in two steps of a pixel. What has one of these classes says only its
// colors, in its own file:
//   --fill     the ground (none, unless it says one)
//   --frame    its outermost pixels: another color than the ground for what is chosen
//   --under    its lowest row: a button's edge, which goes when it's pressed
// (PLATE is the ground of one: a host draws what it puts beside the menu with it, too, as web/sheet-head.js does.)
const PLATES = ['.btn', '.value', '.back', '.search', '.naming', '.name-field', '.item', '.row', '.undo', '.choice', '.tile-pick', '.kinds button', '.seg button', '.movetile.add', '.plain .movetile', '.dots', '.goes-on',
  '.play', '.at', '.pop button', '.notice', '.note', '.told', '.recolor-pick', '.eyes-face', '.whole > .sign', '.gone > .sign', '.star', '.app-way', '.app-letter', '[role="tab"]'].join(', ');
// A small one, with corners of a single pixel: a switch, and a box to check. --fill, --line round it (what is behind it shows inside, unless
// it has a ground), and --middle, a square of three pixels in it. What can't be changed here has every other pixel of its line.
const SMALL = '.sw, .check > span';
// What goes down by a pixel while it's pressed.
const PRESSED = '.btn, .value, .back, .tile-pick, .play-tile, .choice, .kinds button, .seg button, .item, .pick, .fold, .grouprow, .way, .link, .dots, .goes-on, .play, .movetile.add';

const plain = color => `linear-gradient(var(${color}) 0 0)`, area = (color, at, size) => `${plain(color)} ${at} / ${size} no-repeat`, less = n => `calc(100% - ${n}px)`;
export const PLATE = [area('--fill', '2px 4px', `${less(4)} ${less(8)}`), area('--fill', '4px 2px', `${less(8)} ${less(4)}`), area('--under', '4px 100%', `${less(8)} 2px`),
  area('--frame', '0 4px', `100% ${less(8)}`), area('--frame', '2px 2px', `${less(4)} ${less(4)}`), area('--frame', '4px 0', `${less(8)} 100%`)].join(', ');
const edges = (corner, across, down = across) => [[across, `${corner}px 0`, `${less(2 * corner)} 2px`], [across, `${corner}px 100%`, `${less(2 * corner)} 2px`], [down, `0 ${corner}px`, `2px ${less(2 * corner)}`], [down, `100% ${corner}px`, `2px ${less(2 * corner)}`]].map(([image, at, size]) => `${image} ${at} / ${size} no-repeat`);
const every = way => `repeating-linear-gradient(${way}, var(--line) 0 2px, transparent 0 4px)`;
const joints = color => ['2px', less(2)].flatMap(x => ['2px', less(2)].map(y => area(color, `${x} ${y}`, '2px 2px')));

// (Where two areas meet they overlap: at one and a quarter or one and a half dots to a pixel a line would show between them.)
// (&: as in frame.js. This comes after all the pages' files.)
export const plates = (large, small, pressed) => `
& :where(${large}) { --fill: transparent; --frame: var(--fill); --under: var(--frame); }
& :is(${large}) { background: ${PLATE}; }
& :where(${small}) { --fill: transparent; --line: var(--off); --middle: transparent; }
& :is(${small}) { background: ${[area('--middle', 'center', '6px 6px'), ...edges(2, plain('--line')), area('--fill', '0 2px', `100% ${less(4)}`), area('--fill', '2px 0', `${less(4)} 100%`)].join(', ')}; }
/* what is pressed goes down by a pixel, and its lowest row with it */
& :is(${pressed}):active:not([aria-disabled="true"], :disabled) { --under: var(--frame); transform: translateY(2px); }`;

export default `${plates(PLATES, SMALL, PRESSED)}
& :is(.sw.locked, .check.locked > span) { background: ${edges(2, every('to right'), every('to bottom')).join(', ')}; }
/* (a picture has its frame on top of it) */
& .now .still::after { content: ""; position: absolute; inset: 0; pointer-events: none; background: ${[...edges(4, plain('--ring')), ...joints('--ring')].join(', ')}; }
& :is(.still, .who > .pic) { clip-path: var(--steps); }
/* (in the lit row a companion stands on the side bar’s own ground, as in the others: one of the same color couldn’t be seen there) */
& .row.lit > .pick { position: relative; isolation: isolate; }
& .row.lit > .pick::before { content: ""; position: absolute; z-index: -1; inset-block: 2px; inset-inline-start: calc(var(--space-2) - 2px); width: 40px; background: var(--list); clip-path: var(--steps); }
& .many .row.lit > .pick::before { width: 34px; }
/* the tabs: the chosen one hangs from the edge they stand on */
& .tabs > [role="tablist"] { margin-inline-start: calc(-1 * var(--space-3)); }
& .tabs [role="tab"] { min-width: 80px; padding: 0 var(--space-3); margin-bottom: var(--space-1); }
& .tabs [role="tab"].on { --fill: var(--set); --hangs: 8px; color: var(--set-ink); background: ${area('--fill', '0 0', '100% var(--hangs)')}, ${PLATE}; }
/* (with something said between them it stands by itself) */
& :is(.notes, .notices:not(:empty)) + .tabs { margin-top: var(--space-2); }
& :is(.notes, .notices:not(:empty)) + .tabs [role="tab"].on { --hangs: 0px; }
& .tabs [role="tab"]:hover:not(.on) { color: var(--ink); text-decoration: underline; text-decoration-thickness: 2px; text-underline-offset: 5px; }
/* (its ring is in it: above it is the picture, and on the color the ring’s own is hard to see) */
& .tabs [role="tab"]:focus-visible { outline-offset: -6px; }
& .tabs [role="tab"].on:focus-visible { outline-color: var(--set-ink); }
/* a smaller window: as much room for a move as in the larger one */
@container menu (width < 900px) { &.tree { --list-end: 4px; --name-room: 34cqw; } }
@container menu (width < 700px) { &.tree { --name-room: 60cqw; } }
@container menu (height < 620px) { &.tree { --stage-high: 37.4cqh; --tabs-high: 36px; --text-name: 34px; } }
/* (a small window beside one's work: what can be changed has more room than the picture) */
@container menu (width < 700px) and (height < 620px) { &.tree { --stage-high: 27cqh; } }
/* (with the system's few colors a ground is hardly another one: what somebody writes in, and what is said, has a frame) */
@media (forced-colors: active) { &, & * { forced-color-adjust: none; } & :is(.search, .naming, .name-field, .notice, .note) { --frame: var(--ink); } }
`;
