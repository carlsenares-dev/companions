// The tab Looks of a companion’s page.
export default `
/* beside the list what is open. (Stuck where it begins, the list never moves, however far that is scrolled. What is stuck keeps from the edge of
   the page as far as that is padded: 0 is where it begins. In a low window it wouldn't fit, and goes with the page) */
& .looks-in:not(.under) { display: grid; grid-template-columns: 170px minmax(0, 1fr); gap: var(--space-5); align-items: start; }
@container menu (height >= 46em) { & .at-side { position: sticky; top: 0; } }
& .of-looks { display: grid; gap: var(--space-0); }
& .of-looks [role="tab"] { position: relative; display: grid; min-width: 0; padding: var(--space-2) var(--space-3); text-align: start; line-height: 1.3; }
& .of-looks b { font-size: var(--text-head); font-weight: var(--bold); white-space: nowrap; }
& .of-looks small { color: var(--ink-3); }
& .of-looks small > span { display: block; width: 0; min-width: 100%; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
/* (as wide as the longest that can stand there, so that nothing moves when another one is chosen) */
& .of-looks small::after { content: attr(data-all); display: block; height: 0; max-width: 11.5em; overflow: hidden; visibility: hidden; white-space: pre; }
& .of-looks [role="tab"]:hover { --fill: var(--hover); }
& .of-looks [role="tab"].on { --fill: var(--field); color: var(--ink); }
& .of-looks [role="tab"].on small { color: inherit; }
& .of-looks [role="tab"].on::before { content: ""; position: absolute; inset-block: 4px; inset-inline-start: 0; width: 4px; background: var(--set); }
/* where there is no room for that it stands above, side by side, and stays there: not where it would take most of the height */
& .under > .of-looks { display: flex; flex-wrap: wrap; margin-top: calc(-1 * var(--above)); padding-block: var(--above) var(--space-3); background: var(--sheet); }
/* (as wide as what goes by under it: the edge of a color's dot is outside of the dot) */
& .under > .of-looks { margin-inline: -2px; padding-inline: 2px; }
& .under > .of-looks [role="tab"] { padding-block: var(--space-1); padding-inline: var(--space-2) var(--space-3); }
@container menu (height >= 36em) { & .under > .of-looks { position: sticky; top: calc(-1 * var(--above)); z-index: 4; } }

/* what is open: large figures, each with its name under it. Only the chosen one has a field, and a frame */
& .kind { min-width: 0; }
& .kind > * + * { margin-top: var(--space-4); }
& .looks h3 { font-size: var(--text-small); color: var(--ink-3); margin-bottom: var(--space-1); }
& .looks h3 > span { margin-inline-start: var(--space-2); color: var(--ink); }
& .figures { display: grid; grid-template-columns: repeat(auto-fill, minmax(min(max(104px, 7.4em), 50% - 3px), 1fr)); gap: var(--space-2) var(--space-1); }
& .choice { position: relative; min-width: 0; color: var(--ink-2); }
& .choice:hover { --fill: var(--hover); }
& .choice.on { --fill: var(--plate); --frame: var(--ring); color: var(--plate-ink); }
& .figures > .choice { display: grid; justify-items: center; align-content: start; gap: var(--space-2); padding: var(--space-2) var(--space-1); }
& .choice small { max-width: 100%; line-height: 1.25; overflow-wrap: anywhere; }
& .choice.on small { font-weight: var(--bold); }
& .none { display: grid; place-items: center; color: var(--ink-3); }
& .none .ic svg { width: var(--sign); height: var(--sign); }
& .figures > .new { place-self: center; }
/* (a plain color: a mark of it, with an edge that shows white on white and black on black) */
& .marks { display: flex; flex-wrap: wrap; align-items: center; gap: var(--space-1); min-height: 40px; }
& .marks > .dot:first-child { margin-inline-start: calc(-1 * var(--space-2)); }
& .choice.dot { display: grid; place-items: center; width: 36px; height: 40px; }
& .dot i { width: var(--dot); height: var(--dot); box-shadow: 0 -2px 0 var(--dot-edge), 0 2px 0 var(--dot-edge), -2px 0 0 var(--dot-edge), 2px 0 0 var(--dot-edge); }
& .own-colors { flex-basis: 100%; min-width: 0; }
/* All of the choice of a color is in sight, under the kinds that stay at the top. */
@container menu (height < 680px) { & .own-color { height: 232px; } }
@container menu (height < 620px) { & .own-color { height: 186px; } }
@container menu (width < 500px) and (height < 760px) { & .own-color { height: 186px; } }
& .colors { display: flex; flex-wrap: wrap; gap: var(--space-4) var(--space-6); }
& .some { min-width: 0; }
& .some.large { flex: 1 0 100%; }
& .choice .stillmark { position: absolute; top: 4px; inset-inline-end: 4px; }
/* (how large: the slider alone, as long as there is room) */
& .kind > .slider { max-width: 420px; }

/* (what is too long for a line, with large letters or in some languages, takes a second one) */
& .looks .btn { max-width: 100%; padding-block: var(--space-0); line-height: 1.3; text-align: start; white-space: normal; }

/* the way to a copy of it: quiet, under the list, or at the end where that stands above */
& .looks .btn.copy { min-height: var(--control-low); padding-block: var(--space-1); --fill: transparent; --under: transparent; color: var(--ink-2); }
& .btn.copy:hover { --fill: var(--hover); --under: var(--key-edge); color: var(--ink); }
& .looks-in > .copy, & .at-side > .copy { margin-top: var(--space-3); }

/* somebody’s own skins: a line for what can be done with one. (With any of them there is always room for a line) */
& .drafts { min-height: var(--line-high); }
& .draft { display: flex; flex-wrap: wrap; align-items: center; gap: var(--space-1) var(--space-4); min-height: var(--line-high); }
& .draft + .draft { border-top: 1px solid var(--rule); }
/* (under these lines there is more to choose from. So the place of the first line is always as high as any of them needs: in a
   smaller window its buttons can take a second row) */
& :is(.hat, .own-colors, .blocks) > .drafts > :first-child { min-height: var(--line-high); align-content: center; }
@container menu (width < 900px) { & :is(.hat, .own-colors, .blocks) > .drafts > :first-child { min-height: calc(var(--line-high) + var(--control-high)); } }
& .draft-pic { flex: none; display: grid; place-items: end center; width: 48px; }
& .draft-name { min-width: 0; overflow-wrap: anywhere; }
& .draft-name b { font-weight: var(--bold); }
& .draft-name small { display: block; color: var(--ink-3); }
& .draft-does { display: flex; flex-wrap: wrap; gap: var(--space-1); }
& .btn.quiet { min-height: var(--control-low); --fill: transparent; --under: transparent; color: var(--ink-2); }
& .btn.quiet:hover { --fill: var(--hover); --under: var(--key-edge); color: var(--ink); }

/* what takes the color: its pictures, pale where they stay as they are, and a line around what the pointer or the arrow keys are at */
& .eyes-open .ic { color: var(--ink-3); transition: transform var(--quick); }
& .eyes-open[aria-expanded="false"] .ic { transform: rotate(calc(-90deg * var(--dir, 1))); }
& .hint { color: var(--ink-3); font-size: var(--text-mid); overflow-wrap: anywhere; }
& .eyes-in { display: flex; flex-wrap: wrap; align-items: flex-start; gap: var(--space-3) var(--space-4); margin: var(--space-2) 0 var(--space-1); }
/* (a column, not a grid: WebKit keeps a grid's row as high as it was when words that come later need two lines) */
& .eyes-side { flex: 1 1 200px; display: flex; flex-direction: column; gap: var(--space-2); min-width: 0; max-width: 400px; }
& .eyes-side p { color: var(--ink-2); }
& .eyes-does { display: flex; flex-wrap: wrap; gap: var(--space-2); }
& .recolor-pick, & .eyes-face { flex: none; --fill: var(--plate); }
& .recolor-pick { display: flex; align-items: flex-end; gap: 20px; max-width: 100%; padding: 13px 14px; touch-action: manipulation; }
& .recolor-pick.on { cursor: pointer; }
& .recolor-pick.pixels { touch-action: none; }
& .recolor-pick.pixels.on { cursor: crosshair; }
& .recolor-pic { position: relative; }
& .recolor-pic canvas { display: block; }
& .recolor-pic canvas + canvas { position: absolute; inset: 0; }
& .recolor-pic .pale { opacity: var(--off-pale); }
& .recolor-line svg { position: absolute; inset: 0; width: 100%; height: 100%; overflow: visible; pointer-events: none; }
& .recolor-line path { fill: none; stroke: var(--sheet); stroke-width: 4.5; stroke-linecap: square; vector-effect: non-scaling-stroke; }
& .recolor-line path + path { stroke: var(--ring); stroke-width: 2; }
& .eyes-side .recolor-says { min-height: 1.45em; font-weight: var(--bold); color: var(--ink); }
& .eyes-side .heard { position: absolute; width: 1px; height: 1px; overflow: hidden; white-space: nowrap; }   /* (for screen readers) */

/* one that somebody made: its name, its arms and eyes, its file, Delete */
& .card-head { display: none; }     /* (the list says it) */
& .card .note { margin: 0 0 var(--space-2); }
& .look-row { display: grid; grid-template-columns: 96px minmax(0, 1fr); align-items: center; gap: var(--space-3); min-height: var(--line-high); }
& .look-body { min-width: 0; }
& .name-field { width: 100%; max-width: 280px; height: var(--control-high); padding: 0 var(--space-3); border: 0; --fill: var(--field); font-weight: var(--bold); }
& .eyes-face { position: relative; width: 208px; height: 208px; overflow: hidden; touch-action: none; cursor: crosshair; }
& .eyes-face canvas { display: block; width: 100%; height: 100%; }
& .eye-frame { position: absolute; border: var(--ring-wide) solid var(--ring); box-shadow: 0 0 0 2px var(--sheet), inset 0 0 0 2px var(--sheet); pointer-events: none; }
& .eyes-face:focus-visible .eye-frame:not(.at) { opacity: .5; }      /* (the arrow keys move the other one) */
& .eyes-does .btn[aria-pressed="true"] { --fill: var(--set); --under: var(--ink-3); color: var(--set-ink); }
& .made-foot, & .made-does { display: flex; flex-wrap: wrap; align-items: center; gap: var(--space-2); }
& .made-foot { margin-top: var(--space-2); }
& .hint.of-file { margin-top: var(--space-2); }
@container menu (width < 700px) { & .look-row { grid-template-columns: minmax(0, 1fr); gap: var(--space-1); } }
`;
