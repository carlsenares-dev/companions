// The big picture (picture.js): laid over the place a page keeps for it. Its colors and the time of a fade are the look's.
export default `
.little { position: absolute; z-index: 1; overflow: hidden; }
.little.away { visibility: hidden; }
.little-live, .little-still { position: absolute; inset: 0; display: block; width: 100%; height: 100%; }
.little-live { transition: opacity var(--fade); }
.little.changing .little-live, .little[data-still] .little-live { opacity: 0; }
.little-floor { position: absolute; left: 0; right: 0; bottom: 0; height: var(--floor-high); background: var(--floor); }
.little:not([data-still]) .little-still, .little:not([data-still]) .little-floor { display: none; }
.little.on-one { cursor: pointer; }
.little-name { position: absolute; translate: -50% -100%; padding: 2px 8px; border-radius: var(--corner-mark); background: var(--ink); color: var(--pop); font: var(--text)/1.4 var(--font); white-space: nowrap; pointer-events: none; }
.little-name[hidden] { display: none; }
@media (prefers-reduced-motion: reduce) { .little-live { transition: none; } }
`;
