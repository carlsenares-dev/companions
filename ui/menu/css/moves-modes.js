// The tab Moves of a companion’s page, where a person can change the modes (pages/moves-modes.js).
//
// How many tiles stand beside each other, and from which width of the menu on. All groups share these columns, so small ones stand beside each other. A
// closed group is one row of them: a tile knows for which number it is one too many (past-4), and the button for the rest when there is a rest (more-4).
const WIDTHS = [[3, 0], [4, 480], [6, 900], [8, 1240], [10, 1560]];
export const COLUMNS = WIDTHS.map(([columns]) => columns);
const rulesFor = (columns, i) => {
  const [, from] = WIDTHS[i], [, to] = WIDTHS[i + 1] ?? [], range = [from && `(width >= ${from}px)`, to && `(width < ${to}px)`].filter(Boolean).join(' and ');
  const takes = Array.from({ length: columns - 1 }, (_, at) => `& .takes-${at + 1} { --columns: ${at + 1}; }`).join(' ');
  return `@container menu ${range} { & .in-modes { --columns: ${columns}; } ${takes} & .past-${columns}, & .moves-head > .all:not(.more-${columns}) { display: none; } }`;
};
export default `
& .moves-tiles.in-modes { --w: 100%; --new: 0; --between: var(--space-3); display: grid; grid-template-columns: repeat(var(--columns), minmax(0, 1fr)); gap: var(--space-4) var(--between); }
& .in-modes .moves-of { grid-column: span var(--columns); width: auto; }
& .in-modes .moves-of.says { --columns: inherit; grid-column: 1 / -1; min-width: 0; }
& .moves-head { display: flex; align-items: center; gap: var(--space-0) var(--space-3); min-height: var(--line-low); }
& .moves-head h2 { margin: 0; }
& .moves-head > .all { margin-inline-start: auto; }
& .moves-head > .all .ic { color: var(--ink-3); }
& .moves-head > .all .ic svg { width: var(--icon-small); height: var(--icon-small); }
& .moves-head > .all .up { transform: rotate(-90deg); }
& .in-modes .movetiles { flex: none; display: grid; grid-template-columns: repeat(var(--columns), minmax(0, 1fr)); gap: var(--space-3) var(--between); }
& .in-modes .movetile { min-width: 0; }
& .in-modes .movetile.special { grid-column: span 2; width: 100%; }
& .in-modes .movetile.add { align-self: start; width: 100%; }
& .in-modes .yours { grid-column: 1 / -1; }
& .in-modes .play-tile { height: auto; }
& .in-modes .play-tile .name { align-items: flex-start; min-height: 0; padding-top: var(--space-0); overflow-wrap: anywhere; }
& :is(.in-modes, .size) .movetile > .is-off { display: block; padding-inline-start: 1px; font-size: var(--text-small); line-height: 1.25; text-align: start; }
& .in-modes .still > .stands { position: absolute; inset-inline: 0; bottom: 0; display: grid; justify-items: center; }
& .in-modes .still > .stands canvas { position: static; width: auto; height: auto; translate: none; }
& .in-modes .movetile.off .stands canvas { opacity: var(--off-pale); }
& .groups .what-off { padding-inline: var(--indent) var(--space-2); padding-bottom: var(--space-1); }
& .groups .what-off .is-off { text-align: start; }
${WIDTHS.map(([columns], i) => rulesFor(columns, i)).join('\n')}
`;
