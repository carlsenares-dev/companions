// What the pages are made of (parts.js): buttons, switches, check marks, values with their menus, sliders, groups with their rows; and a
// search and the small pictures with a name under them, which more than one page has.
export const SWITCH = `
& .sw { flex: none; position: relative; width: var(--switch-wide); height: var(--switch-high); }
& .sw span { position: absolute; inset-inline-start: var(--knob-gap); top: 50%; width: var(--knob); height: var(--knob); margin-top: calc(var(--knob) / -2); background: var(--off); transition: transform var(--quick), background var(--quick); }
& .sw:hover:not(.on, .locked) { --line: var(--ink); }
& .sw:hover:not(.on, .locked) span { background: var(--ink); }
& .sw.on { --fill: var(--set); --line: var(--set); }
& .sw.on span { background: var(--set-ink); transform: translateX(calc(var(--dir, 1) * (var(--switch-wide) - var(--knob) - 2 * var(--knob-gap)))); }
`;

export default `
& .btn { display: inline-flex; align-items: center; gap: var(--space-2); min-height: var(--control-high); padding: 0 var(--space-3); white-space: nowrap; }
& :is(.btn, .value, .back) { --fill: var(--field); --under: var(--key-edge); }
& :is(.btn, .value, .back):hover, & .value[aria-expanded="true"] { --fill: var(--field-hover); }
& .btn.primary { --fill: var(--set); --under: var(--ink-3); color: var(--set-ink); font-weight: var(--bold); }
& .btn.primary:hover { --fill: var(--set-hover); }
& .btn.small { min-height: var(--control-low); }
& .btn.new { padding-inline-start: var(--space-2); color: var(--ink-2); }
& .btn.undo { min-height: var(--control-low); padding-inline-start: var(--space-2); font-weight: var(--bold); }
& .btn small { color: var(--ink-3); }
& .btn.locked, & .btn.locked:hover { --fill: var(--sheet); --frame: var(--rule); --under: var(--rule); color: var(--ink-3); cursor: default; }
& .link { display: inline-flex; align-items: center; gap: var(--space-1); min-height: var(--control-low); font-weight: var(--bold); }
& .link:hover { text-decoration: underline; text-underline-offset: 3px; }
& .done { display: inline-flex; align-items: center; gap: var(--space-2); }

/* (on: filled. Off: only its outline. Not possible here: a dotted one) */
${SWITCH}
& .sw::before { content: ""; position: absolute; inset: -9px -7px; }
& .sw.locked { cursor: default; }
& .sw.locked span { background: none; box-shadow: inset 0 0 0 2px var(--off); }

/* (one of several: a check mark, or an empty box. One of a few that counts: a square in it) */
& .check { flex: none; position: relative; width: var(--box); height: var(--box); }
& .check::before { content: ""; position: absolute; inset: -8px; }
& .check > span { position: relative; display: grid; place-items: center; width: 100%; height: 100%; --fill: var(--sheet); }
& .check.on > span { --line: transparent; --fill: transparent; color: var(--ink); }
& .check .ic svg { width: var(--check); height: var(--check); }
& .check:hover:not(.locked) > span { --line: var(--ink); --fill: var(--sheet); }
& .check.round.on > span { --line: var(--set); --fill: var(--set); --middle: var(--set-ink); }
& .check.locked { cursor: default; }

/* (a value: what is set, and a menu that says what each choice means) */
& .value { display: inline-flex; align-items: center; gap: var(--space-2); min-height: var(--control-high); padding-block: 0; padding-inline: var(--space-3) var(--space-2); color: var(--ink); white-space: nowrap; }
& .value .ic { color: var(--ink-3); }
/* (a few choices beside each other, the one that counts filled; under the name where both don't fit) */
& .seg { display: flex; flex-wrap: wrap; gap: var(--space-1); }
& .seg button { min-height: var(--control-high); padding: 0 var(--space-3); --fill: var(--field); }
& .seg button:hover { --fill: var(--field-hover); }
& .seg button.on { --fill: var(--set); color: var(--set-ink); }
& .line:has(> .seg) { flex-wrap: wrap; row-gap: 0; }
& .line > .seg { margin-block: var(--space-0); }
/* (never larger than the window: in a small one it scrolls. 16px: how far it keeps from the edges, EDGE in menu.js) */
& .pop { position: absolute; z-index: 8; min-width: 160px; width: max-content; max-width: calc(100cqw - 16px); max-height: calc(100cqh - 16px); overflow: hidden auto; scrollbar-width: thin; scrollbar-color: var(--off) transparent; padding: var(--space-1); background: var(--pop); box-shadow: var(--pop-shadow); }
& .pop button { display: grid; grid-template-columns: 16px minmax(74px, auto) 1fr; align-items: center; gap: var(--space-2); width: 100%; min-height: var(--control-high); padding-block: 0; padding-inline: var(--space-2) var(--space-4); text-align: start; white-space: nowrap; }
& .pop.words button { grid-template-columns: 16px minmax(88px, auto) 1fr; }
& .pop b { font-weight: 400; }
& .pop .on b { font-weight: var(--heavy); }
/* (what a choice means takes a second line rather than all of the window) */
& .pop button > span:last-child { max-width: 340px; padding-block: var(--space-0); color: var(--ink-3); font-size: var(--text-mid); line-height: 1.25; white-space: normal; text-wrap: pretty; }
& .pop small { grid-column: 2 / -1; max-width: min(390px, 100cqi - 84px); margin-top: calc(-1 * var(--space-2)); padding-bottom: var(--space-2); color: var(--ink-3); line-height: 1.25; white-space: normal; }     /* (under the name) */
& .pop hr { height: 1px; margin: var(--space-1) var(--space-2); background: var(--rule); border: 0; }
& .pop button[aria-disabled="true"] b { color: var(--ink-3); }
& .dots { display: grid; place-items: center; width: 28px; height: 28px; color: var(--plate-ink); }
& .dots:hover, & .dots[aria-expanded="true"] { --fill: var(--hover); }
& .pop button:is(:hover, :focus) { --fill: var(--hover); }
& .pop button:focus-visible { outline: var(--focus-wide) solid var(--focus); outline-offset: calc(-1 * var(--focus-wide)); }

/* (how large: between a small square and a large one) */
& .slider { display: flex; align-items: center; gap: var(--space-3); flex: 0 1 252px; }
& .little-one, & .large-one { flex: none; background: var(--ink-3); }
& .little-one { width: 6px; height: 6px; }
& .large-one { width: 14px; height: 14px; }
& .track { position: relative; flex: 1; min-width: 120px; height: 26px; }
& .ticks { position: absolute; inset-inline: calc(var(--thumb) / 2); top: 11px; height: 4px; display: flex; justify-content: space-between; align-items: center; background: linear-gradient(var(--to, to right), var(--set) calc(var(--at) * 100%), var(--track) 0); }
& .ticks i { width: 2px; height: 10px; margin: 0 -1px; background: var(--track); }
& .track input { position: absolute; inset: 0; width: 100%; height: 26px; margin: 0; appearance: none; background: none; cursor: pointer; }
& .track input::-webkit-slider-thumb { appearance: none; width: var(--thumb); height: 18px; border: 0; background: var(--set); box-shadow: 0 0 0 3px var(--sheet); }
& .track input::-moz-range-thumb { width: var(--thumb); height: 18px; border: 0; border-radius: 0; background: var(--set); box-shadow: 0 0 0 3px var(--sheet); }
& .track input::-moz-range-track { background: transparent; }
/* (a place on the slider with a name: a click on the name goes back there) */
& .slider.marked { align-items: flex-start; flex-basis: 330px; }
& .marked .little-one { margin-top: 10px; }
& .marked .large-one { margin-top: 6px; }
& .marked .ticks i:nth-child(3) { height: 16px; }
& .marked .track { height: auto; padding-top: 26px; }     /* (as high as the name is with the letters somebody has) */
& .track .at { position: relative; width: max-content; margin-bottom: -4px; inset-inline-start: calc(var(--thumb) / 2 + (100% - var(--thumb)) * var(--mark)); translate: calc(-50% * var(--dir, 1)) 0; min-height: 24px; padding: 0 var(--space-2) 7px; font-size: var(--text-small); font-weight: var(--bold); white-space: nowrap; }
& .track .at { display: flex; align-items: flex-start; }
& .track .at:hover { --fill: var(--hover); }
@media (pointer: coarse) {
  & .track .at { min-height: var(--row-high); margin-bottom: 0; padding-block: 0; align-items: center; }
}
& .track .at.here { color: var(--ink-3); font-weight: 400; }
& .fold { display: flex; align-items: center; gap: var(--space-2); min-height: var(--control-high); width: 100%; text-align: start; }
& .fold b { font-size: var(--text-head); font-weight: var(--bold); }
& .fold small { min-width: 0; margin-inline-start: var(--space-1); color: var(--ink-3); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
& .fold .ic, & .grouprow > .ic { transition: transform var(--quick); color: var(--ink-3); }
& .down { transform: rotate(90deg); }

/* groups: a heading, and a row for each thing */
& .body h2 { font-size: var(--text-head); font-weight: var(--bold); }
& .part > h2 { margin-bottom: var(--space-1); }
& .line { display: flex; align-items: center; justify-content: space-between; gap: var(--space-4); min-height: var(--line-high); }
& .line + .line, & .line + .grouprow, & .grouprow + .line { border-top: 1px solid var(--rule); }
& .line > .name { min-width: 0; padding: var(--space-1) 0; line-height: 1.25; word-break: auto-phrase; }       /* (Japanese has no spaces: a browser that knows its words breaks between them) */
/* (where there isn't room for both, the name breaks first, down to its longest word, and only then the text of the button, at last inside a word) */
& .line:has(> .value) { gap: var(--space-2); }
& .line:has(> :is(.btn, .value)) > .name { min-width: min-content; flex-shrink: 99999; }
& .line > :is(.btn, .value) { flex: 0 1 auto; padding-block: var(--space-0); white-space: normal; overflow-wrap: anywhere; text-align: start; }
& .line.inner { margin-inline-start: var(--indent); min-height: var(--line-low); }
& .way { width: 100%; padding: var(--space-2) 0; text-align: start; }
& .way small { display: block; margin-top: var(--space-0); color: var(--ink-3); }
& .way .ic { color: var(--ink-3); }
& .way:hover .ic { color: var(--ink); }
& .way:hover .name { text-decoration: underline; text-underline-offset: 3px; text-decoration-thickness: 1px; }
& .way:hover small { text-decoration: none; display: inline-block; }
& .columns { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 0 var(--space-6); align-items: start; }
& .columns .part + .part { margin-top: var(--space-5); }
@container menu (width < 700px) { & .columns { grid-template-columns: minmax(0, 1fr); } & .columns > * + * { margin-top: var(--space-5); } }

/* (a name that plays what it's called) */
& .play { display: inline-flex; align-items: center; gap: var(--space-2); min-width: 0; min-height: 34px; padding-block: var(--space-0); padding-inline: var(--space-2) var(--space-3); margin-inline-start: calc(-1 * var(--space-2)); text-align: start; line-height: 1.25; }
& .play .ic { color: var(--play); }
& .play .ic svg { width: var(--icon-small); height: var(--icon-small); }
& .play .name small { display: block; color: var(--ink-3); }
& .play:hover, & .play.now { --fill: var(--hover); }
& .play:hover .ic, & .play.now .ic, & .play:focus-visible .ic { color: var(--ink); }
& .play.off .name { color: var(--ink-3); }
& .special .name .ic { vertical-align: -2px; margin-inline-end: var(--space-1); }
& .special .name .ic svg { width: var(--icon-small); height: var(--icon-small); }
/* (one under the other, when the page doesn’t say how far apart itself) */
& :where(.body > * + .part) { margin-top: var(--space-5); }

/* a search, and small pictures with a name under them */
& .search { display: flex; align-items: center; gap: var(--space-2); width: 230px; height: var(--control-high); padding: 0 var(--space-2); --fill: var(--field); color: var(--ink-3); }
/* (beside a page's name: a long name has its room first, and the field gives some of its own) */
& .head .right:has(> .search) { flex: 1 1 0; min-width: 130px; max-width: 230px; }
& .head .right > .search { width: 100%; }
& .search:focus-within { outline: var(--focus-wide) solid var(--focus); outline-offset: var(--focus-gap); }
& .search input { flex: 1; min-width: 0; border: 0; background: none; color: var(--ink); }
& .search input:focus-visible { outline: none; }
& .search input::placeholder { color: var(--ink-3); opacity: 1; }
& .search .wipe { flex: none; display: grid; place-items: center; width: var(--control-low); height: var(--control-low); margin-inline-end: calc(-1 * var(--space-1)); }
& .search .wipe:hover { color: var(--ink); }
& .nobody { display: grid; justify-items: start; gap: var(--space-3); }
& .pictures { padding-top: 2px; }
& .pictures section + section { margin-top: var(--space-5); }
& .pictures h2 { margin-bottom: var(--space-2); }
/* (max-content: with auto rows WebKit keeps a row's old height when the window gets narrower and a name needs another line) */
& .tiles { display: grid; grid-template-columns: repeat(auto-fill, minmax(138px, 1fr)); grid-auto-rows: max-content; gap: var(--tiles-gap); }
& .tile { position: relative; display: flex; flex-direction: column; min-width: 0; }
& .tile-pick { display: grid; place-items: center; padding: var(--space-0) var(--space-2) var(--tile-floor); }
& :is(.tile-pick, .whole > .sign, .gone > .sign, .star) { --fill: var(--plate); }
& .naming { --fill: var(--field); }
& :is(.tile-pick:hover, .whole:hover > .sign, .whole:hover > .tile-pick, .star:hover) { --fill: var(--plate-hover); }
& .tile-foot { display: flex; align-items: center; justify-content: space-between; gap: var(--space-2); min-height: var(--tile-foot); padding-block: 0; padding-inline: 2px var(--space-1); line-height: 1.15; }
& .tile-foot > .name { min-width: 0; overflow-wrap: anywhere; }
& .found-by { display: block; color: var(--ink-3); }

/* a smaller window */
@container menu (width < 900px) {
  & .search { width: 190px; }
  & .head .right:has(> .search) { max-width: 190px; }
  & .slider:not(.marked) { gap: var(--space-2); }
  & .line .track { min-width: 90px; }
  & .line > .value { gap: var(--space-1); padding-inline-start: var(--space-2); }        /* (so “Appearance” and “Same as computer” have one line, also beside a scroll bar) */
}
/* (where the page’s name leaves it no room it has a row of its own, and all of that) */
@container menu (width < 700px) {
  & .head .right:has(> .search) { flex: 1 1 190px; max-width: none; }
  & .pop button > :is(b, span:last-child) { white-space: normal; }
}
`;
