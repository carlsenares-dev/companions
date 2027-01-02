// Everyone: what only this page has.
export default `
/* (a few words under the name of a row) */
& .line > .name small { display: block; color: var(--ink-3); }
& .line > .name { text-wrap: pretty; }
/* (where it's narrow the slider gives way, not its name) */
& .line:has(> .slider) > .name { flex-shrink: 0; }
/* (snow now, more of it, none: beside its name, and under it where there is no room for them, as in long words. In a smaller window always under it, below how often as well) */
& .snow-left { display: flex; flex-wrap: wrap; align-items: center; column-gap: var(--space-2); flex: 1 99999 auto; min-width: min-content; }
& .snow-left > .name { padding: var(--space-1) 0; line-height: 1.25; }
& .snow-does { display: flex; flex-wrap: wrap; gap: var(--space-1); margin-block: var(--space-1); }
@container menu (width < 900px) {
  & .line[data-line="snow"] { flex-wrap: wrap; row-gap: 0; }
  & .line[data-line="snow"] > .value { margin-inline-start: auto; }
  & .snow-left { display: contents; }
  & .snow-does { order: 1; flex: 1 0 100%; margin-block: 0 var(--space-2); }
}
/* (what plays an event stands beside its switch) */
& .line.event { gap: var(--space-3); }
& .line.event > .name { flex: 1; }
& .line.event.off > .name { color: var(--ink-3); }
& .btn.show { flex: none; justify-content: center; width: var(--control-low); padding: 0; }
& .btn.show svg { width: var(--icon-small); height: var(--icon-small); }
& .btn.show[aria-pressed="true"] { --fill: var(--set); --under: var(--ink-3); color: var(--set-ink); }
`;
