// Add companions: its kinds.
export default `
/* (where they need a second line, about as many in each: never a last one by itself) */
& .kinds { flex: none; margin-inline-start: calc(-1 * var(--kind-side)); padding: 0 var(--side) var(--space-2); text-wrap: balance; }
& .kinds button { min-width: 36px; margin-bottom: var(--space-1); vertical-align: top; min-height: var(--control-low); padding: 0 var(--kind-side); font-size: var(--text-mid); color: var(--ink-2); white-space: nowrap; }
& .kinds button:hover { --fill: var(--hover); }
& .kinds button.on { --fill: var(--set); color: var(--set-ink); font-weight: var(--bold); }
& .tile-foot .name { cursor: pointer; }
`;
