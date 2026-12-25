// The tab Moves of a companion’s page.
export default `
/* (they are still on their way) */
& .loading { color: var(--ink-3); }
& .note + :is(.moves-tiles, .groups) { margin-top: var(--space-4); }
/* (its Activity: under the tabs where there is no room beside them, and then not on their line) */
& .aside { margin-block: var(--space-1); }

/* as tiles: a still picture of that very move, and its name */
& .moves-tiles { --w: var(--move-wide); --new: var(--new-wide); --between: var(--space-2); display: flex; flex-wrap: wrap; gap: var(--space-4) var(--space-5); }
& .moves-of { flex: 0 1 auto; display: flex; flex-direction: column; width: calc(var(--n) * (var(--w) + var(--between)) + var(--more) * (var(--new) + var(--between)) - var(--between)); max-width: 100%; }
& .moves-of.all { width: 100%; }
& .moves-of h2 { margin-bottom: var(--space-1); }
& .movetiles { flex: 1; display: flex; flex-wrap: wrap; gap: var(--space-2) var(--between); }
& .movetile { position: relative; width: var(--w); border-radius: var(--corner-plate); }
& .movetile.special { width: calc(2 * var(--w) + var(--between)); }
& .play-tile { display: flex; flex-direction: column; width: 100%; height: 100%; border-radius: var(--corner-plate); text-align: start; }
& .still { position: relative; flex: none; display: block; height: var(--move-high); border-radius: var(--corner-plate); background: var(--plate); color: var(--plate-ink); overflow: hidden; }
/* (all of a companion's are beside each other in one file, 236 by 116 pixels each: this one is moved into its window) */
& .film { --one: calc(var(--move-high) * 236 / 116); position: absolute; top: 0; bottom: 0; left: 50%; width: var(--one); translate: -50% 0; background-size: auto 100%; background-position: calc(var(--at) * -1 * var(--one)) 0; background-repeat: no-repeat; image-rendering: pixelated; }
& .still .ic { position: absolute; inset-inline-start: 5px; bottom: 5px; color: var(--play-on-plate); }
& .still .ic svg { width: var(--icon-small); height: var(--icon-small); }
& .play-tile:hover .still { background: var(--plate-hover); }
& :is(.play-tile:hover, .play-tile:focus-visible, .now) .still .ic { color: var(--plate-ink); }
& .now .still { box-shadow: inset 0 0 0 var(--ring-wide) var(--ring); }
& .play-tile .name { display: flex; align-items: center; gap: var(--space-1); min-height: 22px; font-size: var(--text-small); line-height: 1.2; }
& .play-tile .name small { display: block; color: var(--ink-3); }
& .movetile .check { --off: var(--plate-ink); position: absolute; inset-inline-end: 5px; top: 5px; }
& .still ~ .name { padding-inline-start: 1px; }
& .movetile .check.on:not(.round, :hover) > span { color: var(--check-on-plate); }
& .movetile.off .film { opacity: var(--off-pale); }
& .movetile.off .name { color: var(--ink-3); }
& .movetile.add { width: var(--new); height: var(--move-high); display: flex; flex-direction: column; align-items: center; justify-content: center; gap: var(--space-0); background: var(--field); color: var(--ink-2); font-size: var(--text-small); }
& .movetile.add:hover { background: var(--field-hover); color: var(--ink); }
/* (what else there is to say about a move stands on its picture) */
& .still small { position: absolute; left: 50%; bottom: 3px; translate: -50% 0; padding: 0 6px 1px; border-radius: var(--corner-box); background: var(--sheet); color: var(--ink); line-height: 1.25; width: max-content; max-width: calc(100% - 8px); text-align: center; }
& .special .still small { inset-inline-start: auto; inset-inline-end: 5px; translate: none; }
/* (nobody has filmed these yet: only the names) */
& .plain { --w: var(--name-wide); --new: 64px; }
& .plain .movetile { min-height: var(--line-low); background: var(--field); }
& .plain .movetile:hover { background: var(--field-hover); }
& .plain .movetile.now { box-shadow: inset 0 0 0 var(--ring-wide) var(--ring); }
& .plain .play-tile .name { flex: 1; padding-block: var(--space-0); padding-inline: var(--space-2) calc(var(--box) + var(--space-2)); font-size: var(--text-mid); }
& .plain .movetile .check { --off: var(--ink-3); top: calc(50% - var(--box) / 2); inset-inline-end: 7px; }
& .plain .play-tile .name > .ic { color: var(--play); }
& .plain .play-tile .name > .ic svg { width: var(--icon-small); height: var(--icon-small); }
& .plain .movetile.add { flex-direction: row; height: var(--line-low); }

/* as groups: a row that says what is on, and one of them open */
& .groups section { scroll-margin: 12px 0 36px; }
& .groups section + section { border-top: 1px solid var(--rule); }
& .grouprow { display: flex; align-items: center; gap: var(--space-2); width: 100%; min-height: var(--line-high); border-radius: var(--corner); text-align: start; }
& .groups .grouprow:hover { background: var(--hover); }
& .grouprow > .name { flex: none; width: 116px; }
& .groups .grouprow > .name { font-weight: var(--bold); }
& .grouprow > .what { flex: 1; min-width: 0; color: var(--ink-3); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
& .grouprow > .count { flex: none; padding-inline-end: var(--space-2); color: var(--ink-3); font-size: var(--text-mid); font-variant-numeric: tabular-nums; }
& .box > .grouprow > .name { width: auto; }
& .box > .grouprow > .what { text-align: end; }
& .box > .grouprow:hover .ic { color: var(--ink); }
& .inside { display: grid; grid-template-columns: 1fr 1fr; gap: 0 var(--space-6); padding-block: 0 var(--space-3); padding-inline: var(--indent) var(--space-2); }
& .move { display: flex; align-items: center; justify-content: space-between; gap: var(--space-2); min-height: var(--line-low); }
& .move.special { grid-column: 1 / -1; }
& .inside .new { justify-self: start; align-self: center; margin-inline-start: 0; }
@container menu (width < 700px) { & .inside { grid-template-columns: minmax(0, 1fr); } }
`;
