// The menu's look, light and dark. The menu is made of the same pixels as the companions in it: every corner, switch and sign of whole ones
// of two points (as large as theirs in the list), what is chosen in ink, and no color but theirs.
//
// First every color, size, space and time, as custom properties. An element with the class companions-look has them: the menu itself, and
// the host's own frame around it (themeRoot), so that the whole window changes together.
//
//   data-theme     system (the computer's light or dark) | light | dark
//
// Nothing outside this file has a color or a time of its own (tools/menu-css.test.mjs). Below them stands how all of it is drawn (PLATES).
const LIGHT = `
  color-scheme: light;
  /* what they stand on */
  --ground: #D2D2D2;               /* behind everything */
  --stage: var(--ground);          /* the big picture */
  --stage-squares: #CDCDCD;        /* ... and what it's empty with: the squares a pixel editor shows where nothing is */
  --stage-ink: var(--ink);         /* the name on it */
  --floor: #1A1A1A;                /* the edge under their feet */
  --floor-high: 4px;
  --shelf: #1A1A1A;                /* the upper row's, where they stand in two */
  --stage-window-edge: 8px;
  --stage-window: #F2F2F2;         /* the windows they jump on, with a bar and lines of text */
  --stage-window-bar: #8A8A8A;
  --stage-text: #CFCFCF;
  --stage-shade: #A8A8A8;          /* those one is only compared with */
  --list: var(--ground);
  --plate: var(--ground);          /* under a small picture */
  --plate-hover: #C2C2C2;
  --plate-ink: #1A1A1A;
  --off-pale: .42;                 /* how pale a picture is that's off */
  /* what is read */
  --sheet: #FFFFFF;
  --ink: #1A1A1A;
  --ink-2: #404040;                /* beside it */
  --ink-3: #565656;                /* what one reads second */
  --rule: #DEDEDE;                 /* between two rows */
  --rule-on-ground: #AEAEAE;
  /* what is pressed */
  --field: #E6E6E6;                /* a button, a value, the search */
  --field-hover: #D8D8D8;
  --key-edge: #A6A6A6;             /* the row of pixels under a button, gone while it's pressed */
  --set: #1A1A1A;                  /* what is set: on, chosen, how far */
  --set-hover: #3C3C3C;
  --set-ink: #FFFFFF;
  --off: #6C6C6C;                  /* the outline of what isn't */
  --track: #A9A9A9;                /* the rest of a slider */
  --ring: #1A1A1A;                 /* round the chosen picture */
  --focus: #0B5FD0;                /* where the keyboard is */
  --hover: #EFEFEF;
  --hover-on-ground: #C6C6C6;
  --play: #6C6C6C;
  --check-on-plate: #505050;
  --play-on-plate: #666666;
  --dot-edge: rgba(0, 0, 0, .46);
  --pop: #FFFFFF;
  --pop-shadow: 0 -2px 0 var(--ink), 0 2px 0 var(--ink), -2px 0 0 var(--ink), 2px 0 0 var(--ink);
  --paper: #FFFFFF;                /* under a player skin’s picture */`;
const DARK = `
  color-scheme: dark;
  --ground: #424242;
  --stage-squares: #3E3E3E;
  --floor: #F2F2F2;
  --shelf: #F2F2F2;
  --stage-window: #2B2B2B;
  --stage-window-bar: #8C8C8C;
  --stage-text: #4C4C4C;
  --stage-shade: #6A6A6A;
  --plate-hover: #505050;
  --plate-ink: #F2F2F2;
  --off-pale: .4;
  --sheet: #1E1E1E;
  --ink: #F2F2F2;
  --ink-2: #D4D4D4;
  --ink-3: #BCBCBC;
  --rule: #363636;
  --rule-on-ground: #636363;
  --field: #373737;
  --field-hover: #444444;
  --key-edge: #636363;
  --set: #F2F2F2;
  --set-hover: #D4D4D4;
  --set-ink: #1A1A1A;
  --off: #A0A0A0;
  --track: #636363;
  --ring: #F2F2F2;
  --focus: #7FB6FF;
  --hover: #2E2E2E;
  --hover-on-ground: #4E4E4E;
  --play: #A0A0A0;
  --check-on-plate: #D0D0D0;
  --play-on-plate: #ABABAB;
  --dot-edge: rgba(255, 255, 255, .38);
  --pop: #2B2B2B;`;
// Where the system has a few colors of its own for everything (Windows' high contrast) the menu is drawn with those.
const FORCED = `
  --ground: Canvas; --stage-squares: Canvas; --floor: CanvasText; --shelf: CanvasText; --stage-window: Canvas; --stage-window-bar: CanvasText; --stage-text: GrayText; --stage-shade: GrayText;
  --plate-hover: Canvas; --plate-ink: CanvasText; --sheet: Canvas; --ink: CanvasText; --ink-2: CanvasText; --ink-3: CanvasText; --rule: GrayText; --rule-on-ground: GrayText;
  --field: Canvas; --field-hover: Canvas; --key-edge: CanvasText; --set: Highlight; --set-hover: Highlight; --set-ink: HighlightText; --off: CanvasText; --track: GrayText; --ring: Highlight; --focus: Highlight;
  --hover: Canvas; --hover-on-ground: Canvas; --play: CanvasText; --check-on-plate: CanvasText; --play-on-plate: CanvasText; --dot-edge: CanvasText; --pop: Canvas;`;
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
  --head-high: 64px; --stage-high: 38.2cqh; --body-least: 30cqh; --tabs-high: 40px; --line-high: 44px; --line-low: 36px;
  --control-high: 32px; --control-low: 28px;
  --sign-high: 88px; --sign-big: 120px;   /* the pictures on Make your own */
  --star-high: 176px; --new-wide: 44px; --name-wide: 160px;
  --ring-wide: 2px; --focus-wide: 2px; --focus-gap: 2px; --dot: 18px;
  --move-wide: 116px; --move-high: 58px; --tile-floor: 0px; --tile-foot: 44px; --tiles-gap: 12px;
  --icon: 16px; --icon-small: 12px; --sign: 32px;     /* (whole pixels: an icon is eight of them wide, a small one six) */
  --switch-wide: 34px; --switch-high: 20px; --knob: 12px; --knob-gap: 4px; --thumb: 12px;
  --box: 18px; --check: 16px;
  --quick: 100ms; --fade: 90ms;
  /* the stage's own color around what is written on it */
  --halo: 2px 0 var(--stage), -2px 0 var(--stage), 0 2px var(--stage), 0 -2px var(--stage), 2px 2px var(--stage), -2px 2px var(--stage), 2px -2px var(--stage), -2px -2px var(--stage), 0 0 6px var(--stage), 0 0 6px var(--stage);
  --halo-sign: drop-shadow(2px 0 var(--stage)) drop-shadow(-2px 0 var(--stage)) drop-shadow(0 2px var(--stage)) drop-shadow(0 -2px var(--stage));
  /* the corners of a picture: taken off in two steps of a pixel */
  --steps: polygon(0 4px, 2px 4px, 2px 2px, 4px 2px, 4px 0, calc(100% - 4px) 0, calc(100% - 4px) 2px, calc(100% - 2px) 2px, calc(100% - 2px) 4px, 100% 4px, 100% calc(100% - 4px), calc(100% - 2px) calc(100% - 4px), calc(100% - 2px) calc(100% - 2px), calc(100% - 4px) calc(100% - 2px), calc(100% - 4px) 100%, 4px 100%, 4px calc(100% - 2px), 2px calc(100% - 2px), 2px calc(100% - 4px), 0 calc(100% - 4px));`;

const L = '.companions-look';
export const LOOK_CSS = `
${L} {${LIGHT}${SIZES}\n}
@media (forced-colors: active) { ${L}${L}${L} {${FORCED}\n} }
@media (prefers-color-scheme: dark) { ${L}:not([data-theme="light"]) {${DARK}\n} }
${L}[data-theme="dark"] {${DARK}\n}`;

// ---------- how it's drawn ----------
// A plate: whatever has a ground of its own, its corners taken off in two steps of a pixel. What has one of these classes says only its
// colors, in its own file:
//   --fill     the ground (none, unless it says one)
//   --frame    its outermost pixels: another color than the ground for what is chosen
//   --under    its lowest row: a button's edge, which goes when it's pressed
// (PLATE is the ground of one: a host draws what it puts beside the menu with it, too, as web/sheet-new.js does.)
const PLATES = ['.btn', '.value', '.back', '.search', '.naming', '.name-field', '.item', '.row', '.undo', '.choice', '.choice small', '.tile-pick', '.kinds button', '.seg button', '.movetile.add', '.plain .movetile', '.still small', '.dots', '.goes-on',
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
& .tabs [role="tab"].on { --fill: var(--floor); --hangs: 8px; color: var(--sheet); background: ${area('--fill', '0 0', '100% var(--hangs)')}, ${PLATE}; }
/* (with something said between them it stands by itself) */
& :is(.notes, .notices:not(:empty)) + .tabs { margin-top: var(--space-2); }
& :is(.notes, .notices:not(:empty)) + .tabs [role="tab"].on { --hangs: 0px; }
& .tabs [role="tab"]:hover:not(.on) { color: var(--ink); text-decoration: underline; text-decoration-thickness: 2px; text-underline-offset: 5px; }
/* (its ring is in it: above it is the picture, and on ink the ring's own color is hard to see) */
& .tabs [role="tab"]:focus-visible { outline-offset: -6px; }
& .tabs [role="tab"].on:focus-visible { outline-color: var(--sheet); }
/* what is pressed goes down by a pixel, and its lowest row with it */
& :is(${PRESSED}):active:not([aria-disabled="true"]) { --under: var(--frame); transform: translateY(2px); }
/* a smaller window: as much room for a move as in the larger one */
@container menu (width < 900px) { &.tree { --list-end: 4px; --name-room: 34cqw; } }
@container menu (width < 700px) { &.tree { --name-room: 60cqw; } }
@container menu (height < 620px) { &.tree { --stage-high: 37.4cqh; --tabs-high: 36px; --text-name: 34px; } }
/* (with the system's few colors a ground is hardly another one: what somebody writes in, and what is said, has a frame) */
@media (forced-colors: active) { &, & * { forced-color-adjust: none; } & :is(.search, .naming, .name-field, .notice, .note) { --frame: var(--ink); } }
`;
