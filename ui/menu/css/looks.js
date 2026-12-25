// The tab Looks of a companion’s page.
export default `
& .body h3 { font-size: var(--text-small); color: var(--ink-3); margin-bottom: var(--space-0); }
& .looks > * + * { margin-top: var(--space-4); }
& .looks .part > h2 { margin-bottom: var(--space-1); }
& .looks .box > .line { min-height: 0; justify-content: flex-start; gap: var(--space-5); align-items: flex-start; }
& .looks .box > .line > .name { padding-top: 3px; font-size: var(--text-head); font-weight: var(--bold); }
& .beside { display: flex; flex-wrap: wrap; gap: var(--space-2) var(--space-5); }
& .boxes { gap: var(--space-4) var(--space-6); }
& .some { min-width: 0; }
& .some + .beside, & .beside + .beside { margin-top: var(--space-2); }
& .choices { display: flex; flex-wrap: wrap; align-items: center; gap: var(--space-1); }
& .beside .choices { min-height: 43px; }
& .choice { position: relative; display: grid; place-items: center; padding: var(--space-0) var(--space-1) 0; border-radius: var(--corner-plate); background: var(--plate); color: var(--plate-ink); }
& .choice.cloth { padding: var(--space-2) var(--space-1); }
& .choice:hover { background: var(--plate-hover); }
& .choice.on { box-shadow: inset 0 0 0 var(--ring-wide) var(--ring); }
& .choice .none { display: grid; place-items: center; width: 45px; height: 50px; font-size: var(--text-mid); }
& .choice small { position: absolute; z-index: 3; top: calc(100% + 4px); left: 50%; translate: calc(-50% + var(--by, 0px)) 0; padding: var(--space-0) var(--space-2); border-radius: var(--corner-box); background: var(--ink); color: var(--sheet); white-space: nowrap; pointer-events: none; opacity: 0; }
& .choice:hover small, & .choice:focus-visible small { opacity: 1; }
/* (a plain color: a mark of it, with an edge that shows white on white and black on black) */
& .choice.dot { width: 32px; height: 40px; padding: 0; background: none; }
& .dot i { width: var(--dot); height: var(--dot); border-radius: var(--corner-dot); box-shadow: inset 0 0 0 1px var(--dot-edge); }
& .choice.dot:hover { background: var(--hover); }
& .choice.dot.on { box-shadow: none; }
& .choice.dot.on i { box-shadow: inset 0 0 0 1px var(--dot-edge), 0 0 0 2px var(--sheet), 0 0 0 calc(2px + var(--ring-wide)) var(--ring); }
& .gap { width: 1px; height: 22px; margin: 0 var(--space-1); background: var(--rule); }
& .choices > .new { margin-inline-start: var(--space-1); }
& .choices > .new:first-child { margin-inline-start: 0; }
`;
