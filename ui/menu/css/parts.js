// What the pages are made of (parts.js): buttons, switches, check marks, values with their menus, sliders, groups with their rows; and a
// search and the small pictures with a name under them, which more than one page has.
export default `
& .btn { display: inline-flex; align-items: center; gap: var(--space-2); min-height: var(--control-high); padding: 0 var(--space-3); border-radius: var(--corner); background: var(--field); white-space: nowrap; }
& .btn:hover, & .back:hover, & .value:hover, & .value[aria-expanded="true"] { background: var(--field-hover); }
& .btn.primary { background: var(--set); color: var(--set-ink); font-weight: var(--bold); }
& .btn.primary:hover { background: var(--set-hover); }
& .btn.small { min-height: var(--control-low); }
& .btn.new { padding-inline-start: var(--space-2); color: var(--ink-2); }
& .btn.undo { min-height: var(--control-low); padding-inline-start: var(--space-2); font-weight: var(--bold); }
& .btn small { color: var(--ink-3); }
& .btn.locked, & .btn.locked:hover { background: none; box-shadow: inset 0 0 0 1px var(--rule); color: var(--ink-3); cursor: default; }
& .link { display: inline-flex; align-items: center; gap: var(--space-1); min-height: var(--control-low); border-radius: var(--corner); font-weight: var(--bold); }
& .link:hover { text-decoration: underline; text-underline-offset: 3px; }
& .done { display: inline-flex; align-items: center; gap: var(--space-2); }

/* (on: filled. Off: only its outline. Not possible here: a dashed one) */
& .sw { flex: none; position: relative; width: var(--switch-wide); height: var(--switch-high); border-radius: var(--corner-switch); border: var(--outline) solid var(--off); transition: background var(--quick); }
& .sw::before { content: ""; position: absolute; inset: -9px -7px; }
& .sw span { position: absolute; inset-inline-start: var(--knob-gap); top: 50%; width: var(--knob); height: var(--knob); margin-top: calc(var(--knob) / -2); border-radius: var(--corner-knob); background: var(--off); transition: transform var(--quick), background var(--quick); }
& .sw:hover:not(.on, .locked) { border-color: var(--ink); }
& .sw:hover:not(.on, .locked) span { background: var(--ink); }
& .sw.on { background: var(--set); border-color: var(--set); }
& .sw.on span { background: var(--set-ink); transform: translateX(calc(var(--dir, 1) * (var(--switch-wide) - var(--knob) - 2 * var(--knob-gap) - 2 * var(--outline)))); }
& .sw.locked { background: none; border-style: dashed; border-color: var(--off); cursor: default; }
& .sw.locked span { background: none; box-shadow: inset 0 0 0 var(--outline) var(--off); }

/* (one of several: a check mark, or an empty box. One of a few that counts: a round mark) */
& .check { flex: none; position: relative; width: var(--box); height: var(--box); }
& .check::before { content: ""; position: absolute; inset: -8px; }
& .check > span { position: relative; display: grid; place-items: center; width: 100%; height: 100%; border-radius: var(--corner-box); border: var(--outline) solid var(--off); background: var(--sheet); }
& .check.on > span { border-color: transparent; background: none; color: var(--ink); }
& .check .ic svg { width: var(--check); height: var(--check); }
& .check .l { stroke-width: 2.2; }
& .check:hover:not(.locked) > span { border-color: var(--ink); background: var(--sheet); }
& .check.round > span { border-radius: var(--corner-knob); }
& .check.round.on > span { border: 5px solid var(--set); background: var(--set-ink); }
& .check.locked { cursor: default; }
& .check.locked > span { border: var(--outline) dashed var(--off); background: none; }

/* (a value: what is set, and a menu that says what each choice means) */
& .value { display: inline-flex; align-items: center; gap: var(--space-2); min-height: var(--control-high); padding-block: 0; padding-inline: var(--space-3) var(--space-2); border-radius: var(--corner); background: var(--field); color: var(--ink); white-space: nowrap; }
& .value .ic { color: var(--ink-3); }
& .pop, & .popover { position: absolute; padding: var(--space-1); border-radius: var(--corner-pop); background: var(--pop); box-shadow: var(--pop-shadow); }
& .pop { z-index: 8; min-width: 160px; }
& .pop button { display: grid; grid-template-columns: 16px minmax(74px, auto) 1fr; align-items: center; gap: var(--space-2); width: 100%; min-height: var(--control-high); padding-block: 0; padding-inline: var(--space-2) var(--space-4); border-radius: var(--corner); text-align: start; white-space: nowrap; }
& .pop.words button { grid-template-columns: 16px 88px 1fr; }
& .pop b { font-weight: 400; }
& .pop .on b { font-weight: var(--heavy); }
& .pop button > span:last-child { color: var(--ink-3); font-size: var(--text-mid); }
& .pop hr { height: 1px; margin: var(--space-1) var(--space-2); background: var(--rule); border: 0; }
& .pop button[aria-disabled="true"] b { color: var(--ink-3); }
& .dots { display: grid; place-items: center; width: 28px; height: 28px; border-radius: var(--corner); color: var(--plate-ink); }
& .dots:hover, & .dots[aria-expanded="true"] { background: var(--hover); }
& .popover { z-index: 5; inset-inline-end: 0; top: 30px; min-width: 140px; }
& .popover button { display: block; width: 100%; min-height: var(--control-high); padding: 0 var(--space-3); border-radius: var(--corner); text-align: start; }
& :is(.pop, .popover) button:is(:hover, :focus) { background: var(--hover); outline: none; }

/* (how large: between a small square and a large one) */
& .slider { display: flex; align-items: center; gap: var(--space-3); flex: 0 1 252px; }
& .little-one, & .large-one { flex: none; background: var(--ink-3); border-radius: var(--corner-mark); }
& .little-one { width: 6px; height: 6px; }
& .large-one { width: 14px; height: 14px; }
& .track { position: relative; flex: 1; min-width: 120px; height: 26px; }
& .ticks { position: absolute; inset-inline-start: 9px; inset-inline-end: 9px; top: 11px; height: 4px; display: flex; justify-content: space-between; align-items: center; background: linear-gradient(var(--to, to right), var(--set) calc(var(--at) * 100%), var(--track) 0); border-radius: var(--corner-mark); }
& .ticks i { width: 2px; height: 10px; margin: 0 -1px; background: var(--track); }
& .track input { position: absolute; inset: 0; width: 100%; height: 26px; margin: 0; appearance: none; background: none; cursor: pointer; border-radius: var(--corner); }
& .track input::-webkit-slider-thumb { appearance: none; width: 18px; height: 18px; border-radius: var(--corner-thumb); border: 0; background: var(--set); box-shadow: 0 0 0 3px var(--sheet); }
/* (a place on the slider with a name: a click on the name goes back there) */
& .slider.marked { align-items: flex-start; flex-basis: 330px; }
& .marked .little-one { margin-top: 10px; }
& .marked .large-one { margin-top: 6px; }
& .marked .track { height: 46px; }
& .marked .ticks i:nth-child(3) { height: 16px; }
& .track .at { position: absolute; top: 25px; inset-inline-start: calc(9px + (100% - 18px) * var(--mark)); translate: calc(-50% * var(--dir, 1)) 0; padding: 1px var(--space-2); border-radius: var(--corner); font-size: var(--text-small); font-weight: var(--bold); white-space: nowrap; }
& .track .at:hover { background: var(--hover); }
& .track .at.here { color: var(--ink-3); font-weight: 400; }
& .fold { display: flex; align-items: center; gap: var(--space-2); min-height: var(--control-high); width: 100%; border-radius: var(--corner); text-align: start; }
& .fold b { font-size: var(--text-head); font-weight: var(--bold); }
& .fold small { min-width: 0; margin-inline-start: var(--space-1); color: var(--ink-3); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
& .fold .ic, & .grouprow > .ic { transition: transform var(--quick); color: var(--ink-3); }
& .down { transform: rotate(90deg); }

/* groups: a heading, and a row for each thing */
& .body h2 { font-size: var(--text-head); font-weight: var(--bold); }
& .part > h2 { margin-bottom: var(--space-1); }
& .line { display: flex; align-items: center; justify-content: space-between; gap: var(--space-4); min-height: var(--line-high); }
& .line + .line, & .line + .grouprow, & .grouprow + .line { border-top: 1px solid var(--rule); }
& .line + .grouprow { border-start-start-radius: 0; border-start-end-radius: 0; }       /* (or that line bends at its ends) */
& .line > .name { min-width: 0; padding: var(--space-1) 0; line-height: 1.25; }
& .line.inner { margin-inline-start: var(--indent); min-height: var(--line-low); }
& .way { width: 100%; padding: var(--space-2) 0; text-align: start; }
& .way small { display: block; margin-top: var(--space-0); color: var(--ink-3); }
& .way .ic { color: var(--ink-3); }
& .way:hover .ic { color: var(--ink); }
& .way:hover .name { text-decoration: underline; text-underline-offset: 3px; text-decoration-thickness: 1px; }
& .way:hover small { text-decoration: none; display: inline-block; }
& .columns { display: grid; grid-template-columns: 1fr 1fr; gap: 0 var(--space-6); align-items: start; }
& .columns .part + .part { margin-top: var(--space-5); }
@container menu (width < 700px) { & .columns { grid-template-columns: minmax(0, 1fr); } & .columns > * + * { margin-top: var(--space-5); } }

/* (a name that plays what it's called) */
& .play { display: inline-flex; align-items: center; gap: var(--space-2); min-width: 0; min-height: 34px; padding-block: var(--space-0); padding-inline: var(--space-2) var(--space-3); margin-inline-start: calc(-1 * var(--space-2)); border-radius: var(--corner); text-align: start; line-height: 1.25; }
& .play .ic { color: var(--play); }
& .play .ic svg { width: var(--icon-small); height: var(--icon-small); }
& .play .name small { display: block; color: var(--ink-3); }
& .play:hover, & .play.now { background: var(--hover); }
& .play:hover .ic, & .play.now .ic, & .play:focus-visible .ic { color: var(--ink); }
& .play.off .name { color: var(--ink-3); }
& .special .name .ic { vertical-align: -2px; margin-inline-end: var(--space-1); }
& .special .name .ic svg { width: var(--icon-small); height: var(--icon-small); }
/* (one under the other, when the page doesn’t say how far apart itself) */
& :where(.body > * + .part) { margin-top: var(--space-5); }

/* a search, and small pictures with a name under them */
& .search { display: flex; align-items: center; gap: var(--space-2); width: 230px; height: var(--control-high); padding: 0 var(--space-2); border-radius: var(--corner); background: var(--field); color: var(--ink-3); }
& .search:focus-within { outline: var(--focus-wide) solid var(--focus); outline-offset: var(--focus-gap); }
& .search input { flex: 1; min-width: 0; border: 0; background: none; color: var(--ink); }
& .search input:focus-visible { outline: none; }
& .search input::placeholder { color: var(--ink-3); opacity: 1; }
& .search .wipe { flex: none; display: grid; place-items: center; width: var(--control-low); height: var(--control-low); margin-inline-end: calc(-1 * var(--space-1)); border-radius: var(--corner); }
& .search .wipe:hover { color: var(--ink); }
& .pictures { padding-top: 2px; }
& .pictures section + section { margin-top: var(--space-5); }
& .pictures h2 { margin-bottom: var(--space-2); }
& .tiles { display: grid; grid-template-columns: repeat(auto-fill, minmax(138px, 1fr)); gap: var(--tiles-gap); }
& .tile { position: relative; display: flex; flex-direction: column; min-width: 0; border-radius: var(--corner-plate); }
& .tile-pick { display: grid; place-items: center; padding: var(--space-0) var(--space-2) var(--tile-floor); border-radius: var(--corner-plate); background: var(--plate); }
& .tile-pick:hover { background: var(--plate-hover); }
& .tile-foot { display: flex; align-items: center; justify-content: space-between; gap: var(--space-2); min-height: var(--tile-foot); padding-block: 0; padding-inline: 2px var(--space-1); line-height: 1.15; }

/* a smaller window */
@container menu (width < 900px) {
  & .search { width: 190px; }
  & .slider:not(.marked) { gap: var(--space-2); }
  & .line .track { min-width: 90px; }
}
/* (where the page’s name leaves it no room it has a row of its own, and all of that) */
@container menu (width < 700px) {
  & .head .right:has(> .search) { flex: 1 1 190px; }
  & .head .right > .search { width: 100%; }
}
`;
