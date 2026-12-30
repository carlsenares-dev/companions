// The tab Moves of a companion’s page.
export default `
/* (they are still on their way) */
& .loading { color: var(--ink-3); }
& .note + :is(.moves-tiles, .groups) { margin-top: var(--space-4); }
/* (its Activity: under the tabs where there is no room beside them, and then not on their line) */
& .aside { max-width: 100%; margin-block: max(2px, calc((var(--tabs-high) - var(--control-high)) / 2)); }
& .aside > .value { white-space: normal; text-align: start; }              /* (and on a phone a long one gets a second line) */

/* as tiles: a still picture of that very move, and its name */
& .moves-tiles { --w: var(--move-wide); --new: var(--new-wide); --between: var(--space-2); display: flex; flex-wrap: wrap; gap: var(--space-4) var(--space-5); }
& .moves-of { display: flex; flex-direction: column; width: max-content; min-width: 0; max-width: 100%; }
& .moves-of.all { width: 100%; }
& .moves-of h2 { margin-bottom: var(--space-1); word-break: keep-all; }
& .movetiles { flex: 1; display: flex; flex-wrap: wrap; gap: var(--space-2) var(--between); }
& .new-pair { display: flex; align-self: flex-start; flex-wrap: wrap; gap: var(--space-2); }
& .movetiles.below { flex: none; margin-top: var(--space-2); }
& .movetile { position: relative; width: var(--w); }
& .movetile.special { width: calc(2 * var(--w) + var(--between)); }
& .play-tile { display: flex; flex-direction: column; width: 100%; height: 100%; text-align: start; }
& .still { position: relative; flex: none; display: block; height: var(--move-high); background: var(--plate); color: var(--plate-ink); overflow: hidden; }
/* (all of a companion's are beside each other in one file, 236 by 116 pixels each: this one is moved into its window) */
& .film { --one: calc(var(--move-high) * 236 / 116); position: absolute; top: 0; bottom: 0; left: 50%; width: var(--one); translate: -50% 0; background-size: auto 100%; background-position: calc(var(--at) * -1 * var(--one)) 0; background-repeat: no-repeat; image-rendering: pixelated; }
& .still .ic { position: absolute; inset-inline-start: 5px; bottom: 5px; color: var(--play-on-plate); }
& .still .ic svg { width: var(--icon-small); height: var(--icon-small); }
& .play-tile:hover .still { background: var(--plate-hover); }
& :is(.play-tile:hover, .play-tile:focus-visible, .now) .still .ic { color: var(--plate-ink); }
& .play-tile .name { display: flex; align-items: center; gap: var(--space-1); min-height: 22px; font-size: var(--text-small); line-height: 1.2; }
& .play-tile .name small { display: block; color: var(--ink-3); }
& .movetile .check { --off: var(--plate-ink); position: absolute; inset-inline-end: 5px; top: 5px; }
& .still ~ .name { padding-inline-start: 1px; }
& .movetile .check.on:not(.round, :hover) > span { --fill: var(--plate); color: var(--check-on-plate); }
& :is(.still .ic, .movetile .check.on:not(.round, :hover) > span) { filter: var(--halo-plate); }
& .still canvas { position: absolute; top: 0; left: 50%; translate: -50% 0; height: 100%; width: auto; image-rendering: pixelated; }
& .movetile.off :is(.film, .still canvas) { opacity: var(--off-pale); }
& .movetile.off .name { color: var(--ink-3); }
& .movetile.add { width: max-content; min-width: var(--new); max-width: 100%; padding-inline: var(--space-1); overflow-wrap: anywhere; min-height: var(--move-high); display: flex; flex-direction: column; align-items: center; align-self: flex-start; justify-content: center; gap: var(--space-0); --fill: var(--field); --under: var(--key-edge); color: var(--ink-2); font-size: var(--text-small); }
& .movetile.add:hover { --fill: var(--field-hover); color: var(--ink); }
& .movetile.add.locked { --fill: var(--sheet); --frame: var(--rule); --under: var(--rule); color: var(--ink-3); cursor: default; }
/* (one that somebody made: three dots beside its name, or a field while they give it another one. Not finished yet: the way back to it) */
& .movetile .dots { position: absolute; inset-inline-end: -1px; top: calc(var(--move-high) - 1px); width: 24px; height: 24px; color: var(--ink-3); }
& .movetile.own .play-tile .name { padding-inline-end: 24px; overflow-wrap: anywhere; }
& :is(.play-tile, .inside .play) small.when { display: -webkit-box; -webkit-box-orient: vertical; -webkit-line-clamp: 2; overflow: hidden; overflow-wrap: anywhere; color: var(--ink-3); line-height: 1.2; }
& .play-tile > small { padding-inline-start: 1px; color: var(--ink-3); line-height: 1.25; overflow-wrap: anywhere; }
& .movetile .naming { display: block; width: calc(100% - 22px); margin: 0; min-height: 22px; padding: 0 var(--space-1); font-size: var(--text-small); text-align: start; }
& .movetile.typed .play-tile { height: auto; }
& .goes-on { display: grid; place-items: center; flex: none; width: var(--control-low); height: var(--control-low); color: var(--ink-2); }
& .goes-on:hover { --fill: var(--hover); color: var(--ink); }
& .movetile .goes-on { position: absolute; inset-inline-end: 1px; top: 1px; color: var(--plate-ink); }
/* (what stands in the place of one that was deleted) */
& .movetile.was { display: flex; flex-direction: column; justify-content: space-between; align-items: flex-start; gap: var(--space-1); font-size: var(--text-small); line-height: 1.25; }
& .movetile.was p { display: -webkit-box; overflow: hidden; -webkit-box-orient: vertical; -webkit-line-clamp: 3; overflow-wrap: anywhere; }
& .moves-of .note, & .groups .note { margin-bottom: var(--space-2); }
& .moves-of.says { min-width: min(100%, calc(3 * (var(--w) + var(--between)))); }
& .yours { width: 100%; margin-top: var(--space-1); color: var(--ink-3); font-size: var(--text-small); }
/* (nobody has filmed these yet: only the names) */
& .plain { --w: var(--name-wide); --new: 64px; }
& :is(.plain .movetile, .movetile.plain) { min-height: var(--line-low); --fill: var(--field); }
& :is(.plain .movetile, .movetile.plain):hover { --fill: var(--field-hover); }
& :is(.plain .movetile, .movetile.plain).now { --frame: var(--ring); }
& .plain .play-tile .name { flex: 1; padding-block: var(--space-0); padding-inline: var(--space-2) calc(var(--box) + var(--space-2)); font-size: var(--text-mid); }
& :is(.plain .movetile, .movetile.plain) .check { --off: var(--ink-3); top: calc(50% - var(--box) / 2); inset-inline-end: 7px; }
& :is(.plain .movetile, .movetile.plain) .check.on:not(.round, :hover) > span { --fill: transparent; filter: none; }
& .plain .play-tile .name > .ic { color: var(--play); }
& .plain .play-tile .name > .ic svg { width: var(--icon-small); height: var(--icon-small); }
/* (what is said over a group isn't room for the tiles of the next one to grow into) */
& .plain .moves-of.says { width: 100%; }
& .plain .movetile.add { flex-direction: row; min-height: var(--line-low); }
& .plain .movetile .dots { bottom: auto; top: calc(50% - 12px); inset-inline-end: calc(var(--box) + var(--space-3) - 1px); }
& .plain .movetile .goes-on { top: calc(50% - var(--control-low) / 2); inset-inline-end: 2px; color: var(--ink-2); }
& .plain .movetile.own .play-tile .name { padding-inline-end: calc(var(--box) + 22px + var(--space-3)); }
& .plain .movetile.typed { padding: var(--space-0); }
& .plain .movetile .naming { min-height: calc(var(--line-low) - 2 * var(--space-0)); width: calc(100% - var(--box) - 22px - var(--space-3)); }
@media (pointer: coarse) {
  & .movetile .dots { width: var(--row-high); height: var(--row-high); top: var(--move-high); inset-inline-end: 0; }
  & .movetile.own .play-tile .name { min-height: var(--row-high); padding-inline-end: var(--row-high); }
  & .movetile .naming { min-height: var(--row-high); width: calc(100% - var(--row-high)); }
  & .plain .movetile .dots { top: calc(50% - var(--row-high) / 2); inset-inline-end: calc(var(--box) + var(--space-3)); }
  & .plain .movetile.own .play-tile .name { padding-inline-end: calc(var(--box) + var(--row-high) + var(--space-3)); }
  & .plain .movetile .naming { min-height: var(--row-high); width: calc(100% - var(--box) - var(--row-high) - var(--space-3)); }
}
/* (as low as the others: its Undo is beside the words, and has only its own. Under them where the letters are so large that both don’t fit) */
& .plain .movetile.was { flex-flow: row wrap; align-items: center; padding-inline-start: var(--space-2); --fill: transparent; }
& .plain .movetile.was p { flex: 1 1 3.5em; min-width: 0; -webkit-line-clamp: 2; }
& .plain .movetile.was .btn { padding-inline: var(--space-2); }
& .plain .movetile.was .btn > .ic { display: none; }

/* as groups: a row that says what is on, and one of them open */
& .groups section { scroll-margin: 12px 0 36px; }
& .groups section + section { border-top: 1px solid var(--rule); }
& .grouprow { display: flex; align-items: center; gap: var(--space-2); width: 100%; min-height: var(--line-high); text-align: start; }
& .groups .grouprow:hover { background: var(--hover); }
& .grouprow > .name { flex: none; width: 116px; }
& .groups .grouprow > .name { font-weight: var(--bold); }
& .grouprow > .what { flex: 1; min-width: 0; color: var(--ink-3); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
& .grouprow > .count { flex: none; padding-inline-end: var(--space-2); color: var(--ink-3); font-size: var(--text-mid); font-variant-numeric: tabular-nums; }
& .box > .grouprow > .name { width: auto; }
& .box > .grouprow > .what { text-align: end; }
& .box > .grouprow:hover .ic { color: var(--ink); }
& .inside { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 0 var(--space-6); padding-block: 0 var(--space-3); padding-inline: var(--indent) var(--space-2); }
& .move { display: flex; align-items: center; justify-content: space-between; gap: var(--space-2); min-height: var(--line-low); }
& .move.special { grid-column: 1 / -1; }
& .inside .new { justify-self: start; align-self: center; margin-inline-start: 0; }
& .inside :is(.yours, .new-pair) { grid-column: 1 / -1; }
& .inside .play .name { min-width: 0; overflow-wrap: anywhere; }
& .inside .naming { flex: 1; min-width: 0; margin: 0; text-align: start; }
& .move-does { flex: none; display: flex; align-items: center; gap: var(--space-1); }
& .move-does .check::before { inset-inline-start: calc(-1 * var(--space-1)); }
@media (pointer: coarse) {
  & .move-does .dots { width: var(--row-high); height: var(--row-high); }
}
@container menu (width < 700px) { & .inside { grid-template-columns: minmax(0, 1fr); } }
`;
