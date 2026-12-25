// Which companions a click opens the menu for.
export default `
& .above { flex: none; display: flex; align-items: center; gap: var(--space-2); padding: 0 var(--side) var(--space-4); }
& .above .search { margin-inline-start: auto; }
@container menu (width < 700px) { & .above { flex-wrap: wrap; } & .above .search { flex: 1 1 150px; } }
& .whos { display: grid; grid-template-columns: repeat(auto-fill, minmax(212px, 1fr)); gap: var(--space-1) var(--space-6); }
& .who { display: flex; align-items: center; gap: var(--space-3); }
& .who > .pic { border-radius: var(--corner-box); background: var(--plate); }
& .who > .name { flex: 1; min-width: 0; line-height: 1.2; }
`;
