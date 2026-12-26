// The menu's look: every color, size, space, corner and time in it, light and dark, as custom properties. An element with the class
// companions-look has them: the menu itself, and the host's own frame around it (themeRoot), so that the whole window changes together.
//
//   data-theme     system (the computer's light or dark) | light | dark
//
// Nothing outside this file has a color or a time of its own (tools/menu-css.test.mjs). Another look is another version of this file.
const LIGHT = `
  color-scheme: light;
  /* what they stand on */
  --ground: #D2D2D2;               /* behind everything */
  --stage: var(--ground);          /* the big picture */
  --stage-ink: var(--ink);         /* the name on it */
  --floor: var(--sheet);           /* what they stand on: the page's edge, so it has the page's color */
  --floor-high: 4px;
  --shelf: #747474;                /* the upper row's, where they stand in two */
  --stage-window-edge: 7px;
  --stage-window: #ECECEC;         /* the windows they jump on, with a bar and lines of text */
  --stage-window-bar: #B4B4B4;
  --stage-text: #C4C4C4;
  --stage-shade: #A8A8A8;          /* those one is only compared with */
  --list: var(--ground);
  --plate: var(--ground);          /* under a small picture */
  --plate-hover: #C2C2C2;
  --plate-ink: #1A1A1A;
  --off-pale: .42;                 /* how pale a picture is that's off */
  /* what is read */
  --sheet: #F9F9F9;
  --ink: #1A1A1A;
  --ink-2: #404040;                /* beside it */
  --ink-3: #565656;                /* what one reads second */
  --rule: #DCDCDC;                 /* between two rows */
  --rule-on-ground: #B6B6B6;
  /* what is pressed */
  --field: #E6E6E6;                /* a button, a value, the search */
  --field-hover: #DADADA;
  --set: #1A1A1A;                  /* what is set: on, chosen, how far */
  --set-hover: #3C3C3C;
  --set-ink: #FFFFFF;
  --off: #6C6C6C;                  /* the outline of what isn't */
  --track: #A9A9A9;                /* the rest of a slider */
  --ring: #1A1A1A;                 /* round the chosen picture */
  --focus: #0B5FD0;                /* where the keyboard is */
  --hover: rgba(0, 0, 0, .06);
  --hover-on-ground: rgba(0, 0, 0, .055);
  --lit: #BCBCBC;                  /* the row of the page one is on */
  --lit-ink: var(--ink);
  --play: #6C6C6C;
  --check-on-plate: #505050;
  --play-on-plate: #666666;
  --pressed: brightness(.92);
  --dot-edge: rgba(0, 0, 0, .46);
  --pop: #FFFFFF;
  --pop-shadow: 0 0 0 1px rgba(0, 0, 0, .12), 0 10px 28px rgba(0, 0, 0, .2);
  --paper: #FFFFFF;                /* under a player skin’s picture */`;
const DARK = `
  color-scheme: dark;
  --ground: #424242;
  --shelf: #929292;
  --stage-window: #333333;
  --stage-window-bar: #5C5C5C;
  --stage-text: #4C4C4C;
  --stage-shade: #6A6A6A;
  --plate-hover: #505050;
  --plate-ink: #F2F2F2;
  --off-pale: .4;
  --sheet: #232323;
  --ink: #F2F2F2;
  --ink-2: #D4D4D4;
  --ink-3: #BCBCBC;
  --rule: #363636;
  --rule-on-ground: #5C5C5C;
  --field: #373737;
  --field-hover: #444444;
  --set: #F2F2F2;
  --set-hover: #D4D4D4;
  --set-ink: #1A1A1A;
  --off: #A0A0A0;
  --track: #636363;
  --ring: #F2F2F2;
  --focus: #7FB6FF;
  --hover: rgba(255, 255, 255, .08);
  --hover-on-ground: rgba(255, 255, 255, .07);
  --lit: #5E5E5E;
  --play: #A0A0A0;
  --check-on-plate: #D0D0D0;
  --play-on-plate: #ABABAB;
  --pressed: brightness(1.18);
  --dot-edge: rgba(255, 255, 255, .38);
  --pop: #3A3A3A;
  --pop-shadow: 0 0 0 1px rgba(255, 255, 255, .12), 0 12px 32px rgba(0, 0, 0, .5);`;
// The same in light and dark: type, sizes, spaces, corners, times.
const SIZES = `
  --font: system-ui, -apple-system, "Segoe UI", sans-serif;
  --text: 14px; --text-mid: 13px; --text-small: 12px; --text-head: 15px; --text-big: 20px; --text-title: 26px;
  --bold: 600; --heavy: 700;
  --space-0: 2px; --space-1: 4px; --space-2: 8px; --space-3: 12px; --space-4: 16px; --space-5: 24px; --space-6: 32px;
  --side: 24px;                    /* left and right of a page */
  --indent: 24px; --kind-side: 6px;
  --list-wide: 216px; --list-start: 8px; --list-end: 8px;
  --item-high: 36px; --row-high: 40px; --row-low: 29px;
  --head-high: 64px; --stage-high: 38.2cqh; --tabs-high: 40px; --line-high: 44px; --line-low: 36px;
  --control-high: 32px; --control-low: 28px;
  --sign-high: 88px; --sign-big: 120px;   /* the pictures on Make your own */
  --star-high: 176px; --new-wide: 44px; --name-wide: 160px;
  --ring-wide: 2px; --outline: 1.5px; --focus-wide: 2px; --focus-gap: 2px; --dot: 22px;
  --move-wide: 116px; --move-high: 58px; --tile-floor: 0px; --tile-foot: 44px; --tiles-gap: 12px;
  --icon: 16px; --icon-line: 1.5; --icon-small: 11px; --sign: 34px;
  --switch-wide: 34px; --switch-high: 20px; --knob: 12px; --knob-gap: 2.5px;
  --box: 18px; --check: 16px;
  --corner: 6px; --corner-row: 6px; --corner-plate: 8px; --corner-pop: 10px; --corner-box: 4px; --corner-mark: 2px;
  --corner-kind: 14px; --corner-switch: 10px; --corner-knob: 50%; --corner-thumb: 50%; --corner-dot: 50%;
  --quick: 120ms; --fade: 90ms;`;

const L = '.companions-look';
export const LOOK_CSS = `
${L} {${LIGHT}${SIZES}\n}
@media (prefers-color-scheme: dark) { ${L}:not([data-theme="light"]) {${DARK}\n} }
${L}[data-theme="dark"] {${DARK}\n}`;

// How a tab, and whatever is pressed, is marked. (&: as in frame.js)
export default `
/* ---------- the tabs: the chosen one is underlined, on the line that parts them from what scrolls ---------- */
& .tabs { border-bottom: 1px solid var(--rule); }
& .tabs [role="tab"] { padding: 0 var(--space-1); margin-inline-end: var(--space-5); }
& .tabs [role="tab"].on::after { content: ""; position: absolute; left: 0; right: 0; bottom: -1px; height: 3px; background: var(--set); }
& .tabs [role="tab"]:hover:not(.on) { color: var(--ink); }
& .tabs [role="tab"]:hover:not(.on)::after { content: ""; position: absolute; left: 0; right: 0; bottom: -1px; height: 1px; background: var(--off); }
/* ---------- what is pressed gets a shade stronger ---------- */
& :is(.btn, .value, .back, .tile-pick, .still, .choice, .kinds button, .item, .dots, .movetile.add):active { filter: var(--pressed); }
& :is(.pick, .fold, .grouprow, .way, .link):active { opacity: .7; }
/* ---------- a smaller window: as much room for a move as in the larger one ---------- */
@container menu (width < 900px) { &.tree { --list-end: 4px; } }
@container menu (height < 620px) { &.tree { --stage-high: 37.4cqh; --tabs-high: 36px; } }
`;
