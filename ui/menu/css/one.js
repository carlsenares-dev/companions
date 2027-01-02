// The head of a companion’s page: what only it has. Its tabs have files of their own (looks.js, moves.js).
export default `
/* (its name is pressed for what it is, which the arrow behind it says; else it looks like any other page’s) */
& .who { display: inline-flex; align-items: center; gap: var(--space-2); max-width: 100%; font: inherit; letter-spacing: inherit; text-shadow: inherit; text-align: start; }
& .who > .ic { flex: none; transition: transform var(--quick); }
`;
