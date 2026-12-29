// Add companions: its kinds.
export default `
/* (where they need a second line, about as many in each: never a last one by itself) */
& .kinds { flex: none; padding: 0 var(--side) var(--space-2); text-wrap: balance; }
& .kinds button { min-width: 36px; margin-block-end: var(--kind-gap); margin-inline-end: var(--kind-gap); vertical-align: top; min-height: var(--control-high); padding: 0 var(--kind-side); --fill: var(--field); color: var(--ink-2); white-space: nowrap; }
& .kinds button:hover { --fill: var(--field-hover); color: var(--ink); }
& .kinds button.on { --fill: var(--set); color: var(--set-ink); font-weight: var(--bold); }
& .tile-foot .name { cursor: pointer; }
`;
