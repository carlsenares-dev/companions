// Make your own.
export default `
& .making section + section { margin-top: var(--space-5); }
& .making h2 { margin-bottom: var(--space-2); }
& .five { grid-template-columns: repeat(5, minmax(0, 1fr)); gap: var(--space-3); }
& .three { grid-template-columns: repeat(3, minmax(0, 1fr)); gap: var(--space-3); margin-top: var(--space-3); }
& .whole { align-items: stretch; min-height: 122px; text-align: center; }
& .whole > .sign, & .whole > .tile-pick, & .gone > .sign { border-radius: var(--corner-plate); background: var(--plate); color: var(--plate-ink); }
& .whole:hover > :is(.sign, .tile-pick) { background: var(--plate-hover); }
& .whole > .name { flex: 1; display: flex; flex-direction: column; align-items: center; justify-content: center; padding: var(--space-2); line-height: 1.25; }
& .whole > .name small, & .gone > .name small { display: block; color: var(--ink-3); }
& .big > .name { font-size: var(--text-head); font-weight: var(--bold); }
& .sign { display: grid; place-items: center; height: var(--sign-high); padding-top: var(--space-2); }
& .big > .sign { height: var(--sign-big); padding-top: var(--space-4); }
& .whole > .tile-pick { width: 100%; padding: 0; }
& .whole > .tile-pick .sign { height: var(--sign-high); padding-top: 20px; }
/* (the one to be proud of: wide, with both ends of the way) */
& .star { flex-direction: row; align-items: center; justify-content: center; gap: calc(2 * var(--space-5)); width: 100%; min-height: var(--star-high); padding: var(--space-4) var(--space-5); background: var(--plate); color: var(--plate-ink); text-align: start; }
& .star:hover { background: var(--plate-hover); }
& .becomes { display: flex; align-items: center; gap: var(--space-4); }
& .flat { flex: none; background: var(--paper); image-rendering: pixelated; }
& .star .words { display: flex; flex-direction: column; align-items: flex-start; gap: var(--space-4); }
& .star .words b { max-width: 250px; font-size: var(--text-big); font-weight: var(--heavy); line-height: 1.2; }
& .star:hover .btn.primary { background: var(--set-hover); }
& .small-ones { display: flex; align-items: center; gap: var(--space-2); margin-top: var(--space-5); }
& .go-on { margin-inline-start: auto; }
& .sheet .ic svg { width: 46px; height: 46px; }
& .sheet .l { stroke-width: 1; }
& .more { position: absolute; inset-inline-end: 4px; top: 4px; }
& .dots { display: grid; place-items: center; width: 28px; height: 28px; border-radius: var(--corner); color: var(--plate-ink); }
& .dots:hover, & .dots[aria-expanded="true"] { background: var(--hover); }
& .naming { width: 100%; margin: var(--space-2) 0; padding: var(--space-1) var(--space-2); border: 0; border-radius: var(--corner); background: var(--field); text-align: center; }
& .gone { align-items: stretch; gap: var(--space-1); text-align: center; }
& .gone > .btn { align-self: center; }
& .gone .sign .pic { opacity: var(--off-pale); }

/* a smaller window */
@container menu (width < 900px) {
  & .star { gap: var(--space-5); min-height: 132px; }
  & .becomes { gap: var(--space-2); }
  & .five { gap: var(--space-2); }
}
@container menu (height < 620px) {
  & .big > .sign { padding-top: var(--space-2); }
  & .small-ones { margin-top: var(--space-3); }
}
`;
