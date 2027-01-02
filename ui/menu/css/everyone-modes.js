// Everyone, where a person can change the modes (pages/everyone-modes.js and everyone-sizes.js).
export default `
/* (a mode's own switches stand between two lines, under its name) */
& .of-mode { margin-top: var(--space-3); padding-block: var(--space-4) var(--space-5); border-block: 1px solid var(--rule); }
& .for-all { margin-top: var(--space-4); }
& .mode-head { display: flex; flex-wrap: wrap; align-items: center; gap: var(--space-1) var(--space-3); min-height: var(--control-high); margin-bottom: var(--space-3); }
& .body .mode-name { font-size: var(--text-big); font-weight: var(--heavy); line-height: 1.15; }
& .mode-head small { color: var(--ink-3); }
& .mode-head > .btn { margin-inline-start: auto; }
& .of-mode > .columns { grid-template-columns: minmax(0, 5fr) minmax(0, 8fr); }
/* (what is off, in the place of a switch) */
& .is-off { flex: none; max-width: 100%; color: var(--ink-3); font-size: var(--text-mid); font-weight: 400; text-align: end; }
& .link.is-off { text-decoration: underline; text-underline-offset: 3px; }
& .link.is-off:hover { color: var(--ink); }
& .of-mode .snow-does { flex: none; flex-wrap: nowrap; order: 0; margin-block: 0; }
& .of-mode .grouprow.inner { width: calc(100% - var(--indent)); margin-inline-start: var(--indent); min-height: var(--line-low); }
/* a size: its name, all of it, its switch, and under them one row of tiles */
& .size + .size { margin-top: var(--space-3); padding-top: var(--space-2); border-top: 1px solid var(--rule); }
& .size-head { display: flex; align-items: center; gap: var(--space-3); min-height: var(--line-low); }
& .size-head > .name { flex: 1; min-width: 0; }
& .size-head > .name > * { margin-inline-start: var(--space-2); }
& .size-head > .name small { color: var(--ink-3); }
& :is(.size.nobodys, .size.off) > .size-head > .name { color: var(--ink-3); }
& .size .movetiles { --move-high: 52px; display: grid; grid-template-columns: repeat(auto-fill, minmax(min(100%, 96px), 1fr)); gap: var(--space-2); }
& .size .movetiles.first { grid-template-columns: repeat(4, minmax(0, 1fr)); }
& .size .movetile { --w: 100%; min-width: 0; }
& .size .play-tile .name { align-items: flex-start; min-height: 0; padding-top: var(--space-0); overflow-wrap: anywhere; }
& .size .still > .stands { position: absolute; inset-inline: 0; bottom: 0; display: grid; justify-items: center; }
& .size .still > .stands canvas { position: static; height: auto; translate: none; }
& .size .movetile.off .stands canvas { opacity: var(--off-pale); }
& .size .theirs h4 { margin: var(--space-3) 0 var(--space-1); color: var(--ink-2); font-size: var(--text-mid); font-weight: var(--bold); }
& .size .all .ic { color: var(--ink-3); }
& .size .all .ic svg { width: var(--icon-small); height: var(--icon-small); }
& .size .up { transform: rotate(-90deg); }
& .size .btn.narrow { display: none; }
@container menu (width < 900px) { & .of-mode > .columns { grid-template-columns: minmax(0, 1fr); } & .of-mode > .columns > * + * { margin-top: var(--space-5); } }
@container menu (width < 480px) {
  & .size .movetiles.first { grid-template-columns: repeat(3, minmax(0, 1fr)); }
  & .size .movetiles.first > :nth-child(4) { display: none; }
  & .size .btn.narrow { display: inline-flex; }
}
`;
