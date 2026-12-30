// Settings, and the rows a host has.
export default `
/* (a link that looks and is as large as the buttons above it) */
& a.btn { color: inherit; text-decoration: none; }
/* (a button stays where it is, however much the answer under the name says, and however long its words are) */
& .line:has(> .name > [role="status"]) > .btn { align-self: flex-start; margin-top: calc((var(--line-high) - var(--control-low)) / 2); }
& .line > .name > [role="status"] { overflow-wrap: anywhere; }
/* (one of two lines has room in the row as it is, so nothing under it moves. In a smaller window it can take more of them) */
@container menu (width >= 900px) {
  & .line > .name:has(> span + [role="status"]) { padding-block: 0; }
  & .line > .name > span + [role="status"] { line-height: 1.05; }
}
/* (what belongs to a row that belongs to another one) */
& .line.inner.deep { margin-inline-start: calc(2 * var(--indent)); }
& .line.inner.deeper { margin-inline-start: calc(3 * var(--indent)); }
/* (a color to choose) */
& .patch { display: block; width: 32px; height: 16px; background: var(--set); }
/* (an icon before a name, and the few words under the name, not under the icon) */
& :is(.line, .grouprow) > .name:has(> .ic) { display: grid; grid-template-columns: auto minmax(0, 1fr); align-items: center; column-gap: var(--space-2); }
& :is(.line, .grouprow) > .name > .ic ~ small { grid-column: 2; }
/* (one with a choice: where its name has no room beside the button, the button goes below) */
& .line:has(> .value):has(> .name > .ic) { flex-wrap: wrap; row-gap: 0; }
& .line > .name:has(> .ic) + .value { margin-inline-start: auto; }
/* (a long name breaks, so that what is said about its list can be read whole, as long as it leaves the name two fifths of the row) */
& .box > .grouprow > .name { flex: 0 1 auto; min-width: 0; padding-block: var(--space-1); line-height: 1.25; }
& .grouprow > .name small { display: block; color: var(--ink-3); }
& .box > .grouprow > .what { flex: 1 0 auto; max-width: 60%; }
& .grouprow[aria-disabled="true"] { color: var(--ink-3); cursor: default; }
`;
