// The menu's look: five colors to choose from, each light and dark. The menu is made of the same pixels as the companions in it: every
// corner, switch and sign of whole ones of two points (as large as theirs in the list), and what is chosen or on is filled with its color.
//
// First every color, size, space and time, as custom properties. An element with the class companions-look has them: the menu itself, and
// the host's own frame around it (themeRoot), so that the whole window changes together.
//
//   data-theme     system (the computer's light or dark) | light | dark
//   data-color     sky | lilac | mint | rose | peach (LOOK in ../../theme.js); any other, or none, is sky
//
// Nothing outside this file has a color or a time of its own (tools/menu-css.test.mjs, which also holds how much what is read and what is
// seen stands out, in all ten lists). Below them stands how all of it is drawn (PLATES).
import { turnedFrom } from '../../../tools/look-colors/turned.js';
export const COLORS = {
  sky: {
    light: {
      // what they stand on
      ground: '#EAF3FB',               // behind everything
      list: '#EAF3FB',                 // the side bar
      stage: '#B5DAF8',                // the big picture
      cloud: '#D8EDFD',                // ... and what it's empty with (CLOUDS)
      'stage-ink': '#10243A',          // the name on it
      floor: '#1A6BCB',                // the edge under their feet
      shelf: '#1A6BCB',                // the upper row's, where they stand in two
      'stage-window': '#FFFFFF',       // the windows they jump on, with a bar and lines of text
      'stage-window-bar': '#6FA9DC',
      'stage-text': '#CFE1F1',
      'stage-shade': '#8DBBE0',        // those one is only compared with
      plate: '#D2E8FA',                // under a small picture
      'plate-hover': '#BCDCF6',
      'plate-ink': '#10243A',
      // what is read
      sheet: '#FFFFFF',
      ink: '#10243A',
      'ink-2': '#34495F',              // beside it
      'ink-3': '#4C6177',              // what one reads second
      rule: '#DDE8F2',                 // between two rows
      'rule-on-ground': '#BFD3E5',
      // what is pressed
      field: '#E8F1F9',                // a button, a value, the search
      'field-hover': '#D8E7F4',
      'key-edge': '#A8C3DB',           // the row of pixels under a button, gone while it's pressed
      set: '#1A6BCB',                  // what is set: on, chosen, how far; and where one is
      'set-hover': '#1459AB',
      'set-ink': '#FFFFFF',            // on it
      off: '#5F7890',                  // the outline of what isn't
      track: '#B3CADF',                // the rest of a slider
      ring: '#1A6BCB',                 // round the chosen picture
      focus: '#C2410C',                // where the keyboard is
      hover: '#EEF5FB',
      'hover-on-ground': '#D9E8F6',
      play: '#5F7890',
      'check-on-plate': '#1A6BCB',
      'play-on-plate': '#4C7396',
      pop: '#FFFFFF',                  // a small menu
    },
    dark: {
      ground: '#1A2632', list: '#1A2632', stage: '#1F3F61', cloud: '#2B4F75', 'stage-ink': '#F1F7FD', floor: '#4FA3F7', shelf: '#4FA3F7',
      'stage-window': '#16202B', 'stage-window-bar': '#6D9CC8', 'stage-text': '#35506B', 'stage-shade': '#4A739B', plate: '#274461', 'plate-hover': '#325574', 'plate-ink': '#F1F7FD',
      sheet: '#121B24', ink: '#F1F7FD', 'ink-2': '#CBD9E6', 'ink-3': '#A9BCCD', rule: '#25323F', 'rule-on-ground': '#38495A',
      field: '#22303D', 'field-hover': '#2D3E4E', 'key-edge': '#4B6178', set: '#4FA3F7', 'set-hover': '#7BBBFA', 'set-ink': '#0D1620', off: '#8FA5BA', track: '#465B70', ring: '#4FA3F7', focus: '#FDBA74',
      hover: '#1C2833', 'hover-on-ground': '#25374A', play: '#8FA5BA', 'check-on-plate': '#8CC5FC', 'play-on-plate': '#9FBAD3', pop: '#1E2A36',
    },
  },
  lilac: {
    light: {
      ground: '#F6EFF8', list: '#F6EFF8', stage: '#E6C6EA', cloud: '#F0DBF3', 'stage-ink': '#24142A', floor: '#8B3D96', shelf: '#8B3D96',
      'stage-window': '#FFFFFF', 'stage-window-bar': '#B987C0', 'stage-text': '#EBDCEE', 'stage-shade': '#C592CC', plate: '#F0DDF3', 'plate-hover': '#E5C8EA', 'plate-ink': '#24142A',
      sheet: '#FFFFFF', ink: '#24142A', 'ink-2': '#4B3A51', 'ink-3': '#655269', rule: '#EDE3EF', 'rule-on-ground': '#D9C6DD',
      field: '#F4EBF6', 'field-hover': '#EADBED', 'key-edge': '#CBB0D0', set: '#8B3D96', 'set-hover': '#73307D', 'set-ink': '#FFFFFF', off: '#7C6882', track: '#D0B9D5', ring: '#8B3D96', focus: '#1238C8',
      hover: '#F7F0F8', 'hover-on-ground': '#ECDDEF', play: '#7C6882', 'check-on-plate': '#8B3D96', 'play-on-plate': '#80608A', pop: '#FFFFFF',
    },
    dark: {
      ground: '#2A202D', list: '#2A202D', stage: '#553459', cloud: '#66426B', 'stage-ink': '#F8F0F9', floor: '#D98FE2', shelf: '#D98FE2',
      'stage-window': '#1F1822', 'stage-window-bar': '#B686BD', 'stage-text': '#55435A', 'stage-shade': '#87588D', plate: '#50375A', 'plate-hover': '#63466D', 'plate-ink': '#F8F0F9',
      sheet: '#1B151D', ink: '#F8F0F9', 'ink-2': '#DCCDE0', 'ink-3': '#BFADC4', rule: '#33283A', 'rule-on-ground': '#4C3C52',
      field: '#33283A', 'field-hover': '#433549', 'key-edge': '#6A5571', set: '#D98FE2', 'set-hover': '#E5B0EB', 'set-ink': '#1B101E', off: '#A793AD', track: '#634F69', ring: '#D98FE2', focus: '#7FB6FF',
      hover: '#2A202D', 'hover-on-ground': '#3B2D40', play: '#A793AD', 'check-on-plate': '#E9BDEE', 'play-on-plate': '#C2A5C9', pop: '#2A202D',
    },
  },
};
Object.assign(COLORS, turnedFrom(COLORS.sky));
// The same in all five.
const LIGHT = `
  color-scheme: light;
  --off-pale: .42;                 /* how pale a picture is that's off */
  --dot-edge: rgba(0, 0, 0, .46);
  --paper: #FFFFFF;                /* under a player skin’s picture */`;
const DARK = `
  color-scheme: dark;
  --off-pale: .4;
  --dot-edge: rgba(255, 255, 255, .38);`;
// Where the system has a few colors of its own for everything (Windows' high contrast) the menu is drawn with those.
const FORCED = `
  --ground: Canvas; --list: Canvas; --stage: Canvas; --cloud: Canvas; --stage-ink: CanvasText; --floor: CanvasText; --shelf: CanvasText; --stage-window: Canvas; --stage-window-bar: CanvasText; --stage-text: GrayText; --stage-shade: GrayText;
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
  --bold: 600; --heavy: 700;
  --space-0: 2px; --space-1: 4px; --space-2: 8px; --space-3: 12px; --space-4: 16px; --space-5: 24px; --space-6: 32px;
  --side: 24px;                    /* left and right of a page */
  --indent: 24px; --kind-side: 6px;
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
  /* the corners of a picture: taken off in two steps of a pixel */
  --steps: polygon(0 4px, 2px 4px, 2px 2px, 4px 2px, 4px 0, calc(100% - 4px) 0, calc(100% - 4px) 2px, calc(100% - 2px) 2px, calc(100% - 2px) 4px, 100% 4px, 100% calc(100% - 4px), calc(100% - 2px) calc(100% - 4px), calc(100% - 2px) calc(100% - 2px), calc(100% - 4px) calc(100% - 2px), calc(100% - 4px) 100%, 4px 100%, 4px calc(100% - 2px), 2px calc(100% - 2px), 2px calc(100% - 4px), 0 calc(100% - 4px));`;

const L = '.companions-look';
const say = values => Object.entries(values).map(([name, value]) => ` --${name}: ${value};`).join('');
const each = (mode, how) => Object.entries(COLORS).map(([name, its], i) => `${L}${i ? `[data-color="${name}"]` : ''}${how} {${say(its[mode])} }`).join('\n');
// (The first color is there without its name. The system's own colors come last: a rule for one color in the dark weighs as much.)
export const LOOK_CSS = `
${L} {${LIGHT}${SIZES}\n}
${each('light', '')}
@media (prefers-color-scheme: dark) {
${L}:not([data-theme="light"]) {${DARK}\n}
${each('dark', ':not([data-theme="light"])')}
}
${L}[data-theme="dark"] {${DARK}\n}
${each('dark', '[data-theme="dark"]')}
@media (forced-colors: active) { ${L}${L}${L} {${FORCED}\n} }`;

// ---------- how it's drawn ----------
// A plate: whatever has a ground of its own, its corners taken off in two steps of a pixel. What has one of these classes says only its
// colors, in its own file:
//   --fill     the ground (none, unless it says one)
//   --frame    its outermost pixels: another color than the ground for what is chosen
//   --under    its lowest row: a button's edge, which goes when it's pressed
const PLATES = ['.btn', '.value', '.back', '.search', '.naming', '.name-field', '.item', '.row', '.undo', '.choice', '.choice small', '.tile-pick', '.kinds button', '.seg button', '.movetile.add', '.plain .movetile', '.still small', '.dots', '.goes-on',
  '.play', '.at', '.pop button', '.notice', '.note', '.told', '.recolor-pick', '.eyes-face', '.whole > .sign', '.gone > .sign', '.star', '.app-way', '.app-letter', '[role="tab"]'].join(', ');
// A small one, with corners of a single pixel: a switch, and a box to check. --fill, --line round it (what is behind it shows inside, unless
// it has a ground), and --middle, a square of three pixels in it. What can't be changed here has every other pixel of its line.
const SMALL = '.sw, .check > span';
// What goes down by a pixel while it's pressed.
const PRESSED = '.btn, .value, .back, .tile-pick, .play-tile, .choice, .kinds button, .seg button, .item, .pick, .fold, .grouprow, .way, .link, .dots, .goes-on, .play, .movetile.add';

const plain = color => `linear-gradient(var(${color}) 0 0)`, area = (color, at, size) => `${plain(color)} ${at} / ${size} no-repeat`, less = n => `calc(100% - ${n}px)`;
const PLATE = [area('--fill', '2px 4px', `${less(4)} ${less(8)}`), area('--fill', '4px 2px', `${less(8)} ${less(4)}`), area('--under', '4px 100%', `${less(8)} 2px`),
  area('--frame', '0 4px', `100% ${less(8)}`), area('--frame', '2px 2px', `${less(4)} ${less(4)}`), area('--frame', '4px 0', `${less(8)} 100%`)].join(', ');
const edges = (corner, across, down = across) => [[across, `${corner}px 0`, `${less(2 * corner)} 2px`], [across, `${corner}px 100%`, `${less(2 * corner)} 2px`], [down, `0 ${corner}px`, `2px ${less(2 * corner)}`], [down, `100% ${corner}px`, `2px ${less(2 * corner)}`]].map(([image, at, size]) => `${image} ${at} / ${size} no-repeat`);
const every = way => `repeating-linear-gradient(${way}, var(--line) 0 2px, transparent 0 4px)`;
const joints = color => ['2px', less(2)].flatMap(x => ['2px', less(2)].map(y => area(color, `${x} ${y}`, '2px 2px')));

// (Where two areas meet they overlap: at one and a quarter or one and a half dots to a pixel a line would show between them.)
// (&: as in frame.js. This comes after all the pages' files.)
export default `
& :where(${PLATES}) { --fill: transparent; --frame: var(--fill); --under: var(--frame); }
& :is(${PLATES}) { background: ${PLATE}; }
& :where(${SMALL}) { --fill: transparent; --line: var(--off); --middle: transparent; }
& :is(${SMALL}) { background: ${[area('--middle', 'center', '6px 6px'), ...edges(2, plain('--line')), area('--fill', '0 2px', `100% ${less(4)}`), area('--fill', '2px 0', `${less(4)} 100%`)].join(', ')}; }
& :is(.sw.locked, .check.locked > span) { background: ${edges(2, every('to right'), every('to bottom')).join(', ')}; }
/* (a picture has its frame on top of it) */
& .now .still::after { content: ""; position: absolute; inset: 0; pointer-events: none; background: ${[...edges(4, plain('--ring')), ...joints('--ring')].join(', ')}; }
& :is(.still, .who > .pic) { clip-path: var(--steps); }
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
/* what is pressed goes down by a pixel, and its lowest row with it */
& :is(${PRESSED}):active:not([aria-disabled="true"]) { --under: var(--frame); transform: translateY(2px); }
/* a smaller window: as much room for a move as in the larger one */
@container menu (width < 900px) { &.tree { --list-end: 4px; --name-room: 34cqw; } }
@container menu (width < 700px) { &.tree { --name-room: 60cqw; } }
@container menu (height < 620px) { &.tree { --stage-high: 37.4cqh; --tabs-high: 36px; --text-name: 34px; } }
/* (with the system's few colors a ground is hardly another one: what somebody writes in, and what is said, has a frame) */
@media (forced-colors: active) { &, & * { forced-color-adjust: none; } & :is(.search, .naming, .name-field, .notice, .note) { --frame: var(--ink); } }
`;
