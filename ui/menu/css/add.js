// Add companions: its kinds, and when nobody is found.
export default `
& .kinds { flex: none; display: flex; flex-wrap: wrap; gap: var(--space-1) 0; margin-inline-start: calc(-1 * var(--kind-side)); padding: 0 var(--side) var(--space-3); }
& .kinds button { min-width: 36px; min-height: var(--control-low); padding: 0 var(--kind-side); font-size: var(--text-mid); color: var(--ink-2); white-space: nowrap; }
& .kinds button:hover { --fill: var(--hover); }
& .kinds button.on { --fill: var(--set); color: var(--set-ink); font-weight: var(--bold); }
& .tile-foot .name { cursor: pointer; }
& .nobody { display: grid; justify-items: start; gap: var(--space-3); }
`;
