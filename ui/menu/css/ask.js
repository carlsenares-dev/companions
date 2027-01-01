// A question over the whole menu (ask.js): what is behind it dimmed, and a small window in the middle.
export default `
&.asking { position: absolute; inset: 0; z-index: 8; display: grid; grid-template: minmax(0, 1fr) / minmax(0, 1fr); place-items: center; padding: var(--space-4); background: var(--veil); }
&.asking:empty { display: none; }
/* (in a low window it's the names that give way first) */
& .ask { display: flex; flex-direction: column; gap: var(--space-3); width: 100%; max-width: 400px; max-height: 100%; overflow: hidden auto; padding: var(--space-5); background: var(--pop); box-shadow: var(--pop-shadow); }
& .ask > * { flex: none; }
& .ask > :is(h2, p) { overflow-wrap: break-word; }
& .ask h2 { font-size: var(--text-big); font-weight: var(--heavy); line-height: 1.25; text-wrap: balance; }
& .ask > .ask-about { flex: 0 1 auto; min-height: 1.5em; max-height: 30cqh; overflow-y: auto; scrollbar-width: thin; scrollbar-color: var(--off) transparent; color: var(--ink-3); overflow-wrap: anywhere; }
& .ask-box { display: flex; align-items: center; gap: var(--space-2); width: fit-content; }
& .ask-does { display: flex; flex-wrap: wrap; gap: var(--space-2); }
`;
