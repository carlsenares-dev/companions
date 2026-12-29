// Everyone: what only this page has.
export default `
/* (a few words under the name of a row) */
& .line > .name small { display: block; color: var(--ink-3); }
& .line > .name { text-wrap: pretty; }
/* (where it's narrow the slider gives way, not its name) */
& .line > .slider { flex-shrink: 100; }
& .line[data-line="piles"] { flex-wrap: wrap; row-gap: 0; }
& .line[data-line="piles"] > .name { flex: 1 1 min-content; }
/* (two buttons and no name: beside each other where a name would begin) */
& .line[data-line="snow-now"] { justify-content: flex-start; flex-wrap: wrap; gap: var(--space-2); }
`;
