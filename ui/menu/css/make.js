// Make your own.
export default `
& .making section + section { margin-top: var(--space-5); }
& .making h2 { margin-bottom: var(--space-2); }
/* (84px for the picture, just over a sixth so there are at most five) */
& .five { grid-template-columns: repeat(auto-fill, minmax(max(84px, 17%), 1fr)); gap: var(--space-3); }
& .three { grid-template-columns: repeat(3, minmax(0, 1fr)); gap: var(--space-3); margin-top: var(--space-3); }
& .four { grid-template-columns: repeat(4, minmax(0, 1fr)); gap: var(--space-3); margin-top: var(--space-3); }
& .making > :is(.three, .four):first-child { margin-top: 0; }
& .whole { align-items: stretch; min-height: 122px; text-align: center; }
& .whole > .sign, & .whole > .tile-pick, & .gone > .sign { color: var(--plate-ink); }
& .whole > .name { flex: 1; display: flex; flex-direction: column; align-items: center; padding: var(--space-2) var(--space-1); line-height: 1.25; }
/* (a long name without a space breaks: the tiles are narrow) */
& :is(.whole, .gone) > .name, & .go-on { min-width: 0; overflow-wrap: anywhere; }
& .whole > .name small, & .gone > .name small { display: block; color: var(--ink-3); }
& .big > .name { font-size: var(--text-head); font-weight: var(--bold); }
& .sign { display: grid; grid-template-columns: minmax(0, 1fr); place-items: center; height: var(--sign-high); padding-top: var(--space-2); }
& .big > .sign { height: var(--sign-big); padding-top: var(--space-4); }
& .whole > .tile-pick { width: 100%; padding: 0; }
& .whole > .tile-pick .sign { height: var(--sign-high); padding-top: 20px; }
/* (the one to be proud of: wide, with both ends of the way) */
& .star { flex-direction: row; align-items: center; justify-content: center; gap: calc(2 * var(--space-5)); width: 100%; min-height: var(--star-high); padding: var(--space-4) var(--space-5); color: var(--plate-ink); text-align: start; }
& .becomes { display: flex; align-items: center; gap: var(--space-4); }
& :is(.becomes, .go-on) > .ic { scale: var(--dir, 1) 1; }     /* (an arrow points the way that is read) */
& .flat { flex: none; width: 104px; height: 104px; background: var(--paper); image-rendering: pixelated; }
& .star .words { display: flex; flex-direction: column; align-items: flex-start; gap: var(--space-4); }
& .star .words b { max-width: 250px; font-size: var(--text-big); font-weight: var(--heavy); line-height: 1.2; }
& .star:hover .btn.primary { --fill: var(--set-hover); }
& .small-ones { display: flex; flex-wrap: wrap; align-items: center; gap: var(--space-2); margin-top: var(--space-5); }
& .go-on { margin-inline-start: auto; }
& .sheet .ic svg { width: 48px; height: 48px; }
/* (three that stand close, one a little before the other; and one that hops, as it was and as it is) */
& .troop { width: 100%; display: flex; align-items: flex-end; justify-content: center; }
/* (they stand as close as their tile is narrow: three of 72px) */
& .troop .pic + .pic { margin-inline-start: min(-28px, (100% - 3 * 72px) / 2) !important; }
& .hops .pic { opacity: .35; }
& .hops .pic:nth-child(2) { opacity: .65; translate: 0 -14px; }
& .hops .pic:nth-child(3) { opacity: 1; }
& .whole.locked { cursor: default; }
& .whole.locked .pic { opacity: var(--off-pale); }
& .whole.locked .name { color: var(--ink-3); }
& .more { position: absolute; inset-inline-end: 4px; top: 4px; }
/* (what came of a file, and what there is to know about them) */
& .answer { flex-wrap: wrap; margin-bottom: var(--space-3); }
& .answer-file { color: var(--ink-3); overflow-wrap: anywhere; }
/* (a question with something to tick: the files, what it says, the box and the buttons, one under the other at every width) */
& .answer.stacked > * { flex: 1 1 100%; }
& .answer-box { display: flex; align-items: center; gap: var(--space-2); }
& .of-files { margin-top: var(--space-5); color: var(--ink-3); }
& .of-files p + p { margin-top: var(--space-1); }
& .small-print { margin-top: var(--space-4); color: var(--ink-3); }
& .naming { width: 100%; margin: var(--space-2) 0; padding: var(--space-1) var(--space-2); border: 0; text-align: center; }
& .gone { align-items: stretch; gap: var(--space-1); text-align: center; }
& .gone > .btn { align-self: center; justify-content: center; max-width: 100%; padding-inline: var(--space-1); white-space: normal; overflow-wrap: anywhere; }
& .gone > .btn.undo { min-width: min(72px, 100%); }
& .tile.gone { container: deleted / inline-size; }
/* (give the word the whole tile before breaking it) */
@container deleted (width < 132px) {
  & .gone > .btn.undo > .ic { display: none; }
  & .gone > .btn { width: 100%; padding-inline: 0; }
}
& .gone > .waits { margin: 0; color: var(--ink-3); overflow-wrap: anywhere; }
& .sign .dot { display: grid; }
& .gone .sign :is(.pic, .dot) { opacity: var(--off-pale); }

/* ---------- which app: ../../app-list.js and ../../app-icons.js fill this page themselves ---------- */
/* (its name and the way back are in the page's head) */
& .apps { padding-top: 0; }
& .app-list, & .app-in { padding-top: var(--space-4); }
& .app-list > :is(.app-back, h1) { display: none; }
& .app-find { position: sticky; top: 0; z-index: 2; padding-block: var(--space-2); background: var(--sheet); }
& .app-find .search { width: 100%; }
& .app-why { margin-top: var(--space-2); color: var(--ink-2); overflow-wrap: anywhere; }
& .app-list .tiles { grid-template-columns: repeat(auto-fill, minmax(92px, 1fr)); gap: var(--space-1); }
& .app-list .tile-pick { display: flex; flex-direction: column; align-items: center; gap: var(--space-1); width: 100%; height: 100%; padding: var(--space-2) var(--space-1); --fill: transparent; scroll-margin: 60px 0 var(--space-2); }
& .app-list .tile-pick:hover { --fill: var(--hover); }
& .app-list .tile-pick:focus-visible { outline-offset: calc(-1 * var(--focus-wide)); }
& .app-list .tile-pick[aria-disabled] { color: var(--ink-3); cursor: default; }
& .app-list .tile-pic { width: 36px; height: 36px; }
& .app-list .tile-name { display: -webkit-box; max-width: 100%; min-height: 2.4em; font-size: var(--text-small); line-height: 1.2; text-align: center; overflow: hidden; overflow-wrap: anywhere; -webkit-box-orient: vertical; -webkit-line-clamp: 2; }
& .app-list .tile-pick[aria-disabled] .tile-name { min-height: 0; -webkit-line-clamp: 1; }   /* (why it has no icon stands in the place of a second line) */
& .app-list .tile small { margin-top: calc(-1 * var(--space-1)); font-size: var(--text-small); line-height: 1.2; color: var(--ink-3); }
& :is(.tile-pic, .app-icon) canvas { display: block; width: 100%; height: 100%; }
& .app-letter { display: grid; place-items: center; width: 100%; height: 100%; --fill: var(--field); color: var(--ink-3); font-weight: var(--bold); }
& .app-list .empty { margin-top: var(--space-3); }
& .app-head { display: flex; align-items: center; gap: var(--space-3); }
& .app-head > div { min-width: 0; }
& .app-head h1 { font-size: var(--text-big); font-weight: var(--heavy); line-height: 1.2; overflow-wrap: anywhere; }
& .app-icon { flex: none; width: 48px; height: 48px; }
& .app-line { min-height: 1.45em; color: var(--ink-2); overflow-wrap: anywhere; }
& .app-ways { display: flex; gap: 10px; margin-top: var(--space-4); }   /* (10px, and 20px round each: AROUND and GAP in app-icons.js) */
& .app-way { flex: 0 1 auto; min-width: 0; display: grid; place-items: center; padding: 10px; --fill: var(--plate); }
& .app-way:is(button):hover { --fill: var(--plate-hover); }
& .app-way[aria-checked="true"] { --frame: var(--ring); }
& .app-way[aria-disabled] { cursor: default; }
& .app-way canvas { display: block; max-width: 100%; height: auto; }   /* (they get their size when they come: a window that is narrower by then has them smaller) */
& .app-no { margin-top: var(--space-3); font-weight: var(--bold); overflow-wrap: anywhere; }
& .app-does { display: flex; flex-wrap: wrap; gap: var(--space-2); margin-top: var(--space-4); }
& .app-does .btn[aria-disabled] { --fill: var(--sheet); --frame: var(--rule); color: var(--ink-3); cursor: default; }

/* a smaller window */
@container menu (width < 900px) {
  & .star { gap: var(--space-5); min-height: 132px; }
  & .becomes { gap: var(--space-2); }
  & .five { gap: var(--space-2); }
}
@container menu (width < 560px) {
  & .star { flex-wrap: wrap; }
  & :is(.three, .four) { gap: var(--space-2); }
  & .four { grid-template-columns: repeat(2, minmax(0, 1fr)); }
}
@container menu (height < 620px) {
  & .big > .sign { padding-top: var(--space-2); }
  & .small-ones { margin-top: var(--space-3); }
}
`;
