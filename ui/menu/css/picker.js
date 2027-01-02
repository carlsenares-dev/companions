// The grid that stands alone (../picker.js): its own rules, and all it's drawn with. The menu has none of this.
import add from './add.js';
import frame from './frame.js';
import look, { LOOK_CSS, scoped } from './look.js';
import parts from './parts.js';

const picker = `
.companions-menu.companions-picker { background: var(--sheet); }
&.picker { --side: 12px; --between: var(--space-2); --least: 80px; display: flex; flex-direction: column; touch-action: manipulation; }
/* the search, and beside it the kinds in one line, which goes on beyond the edge */
& .bar { flex: none; display: flex; align-items: center; gap: var(--space-2); padding: var(--space-2) var(--side) var(--space-1); }
& .btn.find { flex: none; justify-content: center; width: var(--control-high); padding: 0; }
& .bar .kinds { flex: 1; min-width: 0; display: flex; margin: 0; padding: 0; overflow-x: auto; overscroll-behavior: contain; scrollbar-width: none; }
& .bar .kinds::-webkit-scrollbar { display: none; }
& .bar .kinds button { flex: none; margin: 0; padding: 0 var(--space-2); font-size: var(--text-mid); }
& .bar .kinds button:not(.on, :hover) { --fill: transparent; }
/* (its ring is in it: around it the line’s edge would cut it) */
& .bar .kinds button:focus-visible { outline-offset: calc(-1 * var(--focus-wide)); }
& .bar .kinds button.on:focus-visible { outline-color: var(--set-ink); outline-offset: calc(-3 * var(--focus-wide)); }
& .kinds[data-after] { mask-image: linear-gradient(var(--to, to right), #000 calc(100% - 28px), transparent); }
& .kinds[data-before] { mask-image: linear-gradient(var(--to, to right), transparent, #000 28px); }
& .kinds[data-before][data-after] { mask-image: linear-gradient(var(--to, to right), transparent, #000 28px calc(100% - 28px), transparent); }
& .bar .search { flex: 1; width: auto; min-width: 0; height: auto; min-height: var(--control-high); }
& .bar .search input { font-size: 16px; }   /* (an iPhone zooms in at a field with smaller letters) */

&.picker .body { padding: var(--space-2) var(--side) var(--space-4); overscroll-behavior: contain; }
&.picker section + section { margin-top: var(--space-4); }
&.picker h2 { margin-bottom: var(--space-1); }
&.picker .tiles { grid-template-columns: repeat(auto-fill, minmax(var(--least), 1fr)); gap: var(--space-2) var(--between); }
&.picker .tile-pick { position: relative; align-content: start; justify-items: center; min-width: 0; min-height: 72px; padding: var(--space-2) var(--space-0); color: var(--plate-ink); font-size: var(--text-small); line-height: 1.15; }
&.picker .tile-pick .pic { pointer-events: none; }
&.picker .tile-pick .name { max-width: 100%; margin-top: var(--space-1); overflow-wrap: anywhere; hyphens: manual; }
/* (chosen: a frame, and a check mark) */
&.picker .tile-pick.on { --frame: var(--ring); }
&.picker .tile-pick > .ic { position: absolute; top: 5px; inset-inline-end: 5px; color: var(--check-on-plate); filter: var(--halo-plate); }
/* (after a finger nothing stays as if the pointer were on it) */
@media (hover: none) { &.picker .tile-pick:hover { --fill: var(--plate); } &.picker .kinds button:not(.on):hover { --fill: transparent; } }
/* (four beside each other on every phone, and the longest names in one piece) */
@container menu (width < 400px) { &.picker { --least: 72px; } }
@container menu (width < 380px) { &.picker .name.long { letter-spacing: -.035em; } }
@container menu (width < 360px) { &.picker { --side: 8px; --between: 4px; } }
@container menu (width < 700px) { &.picker .body { scrollbar-width: none; } &.picker .body::-webkit-scrollbar { display: none; } }
`;
export const PARTS = { frame, parts, add, picker, look };
export const css = `${LOOK_CSS}\n${scoped(Object.values(PARTS))}`;
