// The tab Looks of a companion’s page.
export default `
& .body h3 { font-size: var(--text-small); color: var(--ink-3); margin-bottom: var(--space-0); }
& .looks > * + * { margin-top: var(--space-4); }
& .looks .part > h2 { margin-bottom: var(--space-1); }
& .looks .box > .line { min-height: 0; justify-content: flex-start; gap: var(--space-5); align-items: flex-start; }
& .looks .box > .line > .name { padding-top: 3px; font-size: var(--text-head); font-weight: var(--bold); }
& .beside { display: flex; flex-wrap: wrap; gap: var(--space-2) var(--space-5); }
& .boxes { gap: var(--space-4) var(--space-6); }
& .some { min-width: 0; }
& .beside + .beside { margin-top: var(--space-2); }
& .choices { display: flex; flex-wrap: wrap; align-items: center; gap: var(--space-1); }
& .beside .choices { min-height: 43px; }
& .choice { position: relative; display: grid; place-items: center; padding: var(--space-0) var(--space-1) 0; --fill: var(--plate); color: var(--plate-ink); }
& .choice.cloth { padding: var(--space-2) var(--space-1); }
& .choice:hover { --fill: var(--plate-hover); }
& .choice.on { --frame: var(--ring); }
& .choice .none { display: grid; place-items: center; min-width: 45px; height: 50px; font-size: var(--text-mid); }   /* (as wide as its word, where that is a long one or the letters are large) */
/* (its name: not there until the pointer or the keyboard is on it, or a long one at the edge would make the page wider) */
& .choice small { display: none; position: absolute; z-index: 3; top: calc(100% + 4px); left: 50%; translate: calc(-50% + var(--by, 0px)) 0; padding: var(--space-0) var(--space-2); --fill: var(--ink); color: var(--sheet); white-space: nowrap; pointer-events: none; opacity: 0; }
& .choice:is(:hover, :focus-visible) small { display: block; opacity: 1; }
/* (a plain color: a mark of it, with an edge that shows white on white and black on black) */
& .choice.dot { width: 32px; height: 40px; padding: 0; --fill: var(--sheet); }
& .dot i { width: var(--dot); height: var(--dot); box-shadow: 0 -2px 0 var(--dot-edge), 0 2px 0 var(--dot-edge), -2px 0 0 var(--dot-edge), 2px 0 0 var(--dot-edge); }
& .choice.dot:hover { --fill: var(--hover); }
& .gap { width: 1px; height: 22px; margin: 0 var(--space-1); background: var(--rule); }
& .choices > .new { margin-inline-start: var(--space-1); }
& .choices > .new:first-child { margin-inline-start: 0; }
/* (colors and patterns are two rows for the arrow keys, and one to look at) */
& .chutes > .choices { display: contents; }
& .chutes > .btn { margin-top: var(--space-1); }
& .choice .stillmark { position: absolute; top: 2px; inset-inline-end: 2px; }

/* somebody’s own skins: a line for what can be done with one. (With any of them there is always room for a line) */
& .drafts { min-height: var(--line-high); }
& .draft { display: flex; flex-wrap: wrap; align-items: center; gap: var(--space-1) var(--space-4); min-height: var(--line-high); }
& .draft + .draft { border-top: 1px solid var(--rule); }
& .draft-pic { flex: none; display: grid; place-items: end center; width: 48px; }
& .draft-name { min-width: 0; overflow-wrap: anywhere; }
& .draft-name b { font-weight: var(--bold); }
& .draft-name small { display: block; color: var(--ink-3); }
& .draft-does { display: flex; flex-wrap: wrap; gap: var(--space-1); }
& .btn.quiet { min-height: var(--control-low); --fill: transparent; --under: transparent; color: var(--ink-2); }
& .btn.quiet:hover { --fill: var(--hover); --under: var(--key-edge); color: var(--ink); }

/* what takes the color: its pictures, and a line around what the pointer or the arrow keys are at */
& .eyes-open .ic { color: var(--ink-3); transition: transform var(--quick); }
& .eyes-open[aria-expanded="false"] .ic { transform: rotate(calc(-90deg * var(--dir, 1))); }
& .hint { color: var(--ink-3); font-size: var(--text-mid); overflow-wrap: anywhere; }
& .recolor .hint { margin-top: var(--space-1); }
& .eyes-in { display: flex; flex-wrap: wrap; align-items: flex-start; gap: var(--space-3) var(--space-4); margin: var(--space-2) 0 var(--space-1); }
/* (a column, not a grid: WebKit keeps a grid's row as high as it was when words that come later need two lines) */
& .eyes-side { flex: 1 1 200px; display: flex; flex-direction: column; gap: var(--space-2); min-width: 0; max-width: 400px; }
& .eyes-side p { color: var(--ink-2); }
& .eyes-does { display: flex; flex-wrap: wrap; gap: var(--space-2); }
& .recolor-pick, & .eyes-face { flex: none; --fill: var(--plate); }
& .recolor-pick { display: flex; align-items: flex-end; gap: 20px; max-width: 100%; padding: 13px 14px; touch-action: manipulation; }
& .recolor-pick.on { cursor: pointer; }
& .recolor-pic { position: relative; }
& .recolor-pic canvas { display: block; }
& .recolor-line svg { position: absolute; inset: 0; width: 100%; height: 100%; overflow: visible; pointer-events: none; }
& .recolor-line path { fill: none; stroke: var(--sheet); stroke-width: 4.5; stroke-linecap: square; vector-effect: non-scaling-stroke; }
& .recolor-line path + path { stroke: var(--ring); stroke-width: 2; }
& .eyes-side .recolor-says { min-height: 1.45em; font-weight: var(--bold); color: var(--ink); }

/* one that somebody made: its name, its arms and eyes, its file, Delete */
& .card-head { margin-bottom: var(--space-1); }
& .card-head .ic { display: none; }
& .card .note { margin: 0 0 var(--space-2); }
& .look-row { display: grid; grid-template-columns: 96px minmax(0, 1fr); align-items: center; gap: var(--space-3); min-height: var(--line-high); }
& .look-body { min-width: 0; }
& .name-field { width: 100%; max-width: 280px; height: var(--control-high); padding: 0 var(--space-3); border: 0; --fill: var(--field); font-weight: var(--bold); }
& .seg { display: flex; flex-wrap: wrap; gap: var(--space-1); }
& .seg button { min-height: var(--control-high); padding: 0 var(--space-3); --fill: var(--field); }
& .seg button:hover { --fill: var(--field-hover); }
& .seg button.on { --fill: var(--set); color: var(--set-ink); }
& .eyes-face { position: relative; width: 208px; height: 208px; overflow: hidden; touch-action: none; cursor: crosshair; }
& .eyes-face canvas { display: block; width: 100%; height: 100%; }
& .eye-frame { position: absolute; border: var(--ring-wide) solid var(--ring); box-shadow: 0 0 0 2px var(--sheet), inset 0 0 0 2px var(--sheet); pointer-events: none; }
& .eyes-does .btn[aria-pressed="true"] { --fill: var(--set); --under: var(--ink-3); color: var(--set-ink); }
& .made-foot, & .made-does { display: flex; flex-wrap: wrap; align-items: center; gap: var(--space-2); }
& .made-foot { margin-top: var(--space-2); }
& .hint.of-file { margin-top: var(--space-2); }
@container menu (width < 700px) { & .look-row { grid-template-columns: minmax(0, 1fr); gap: var(--space-1); } }
`;
