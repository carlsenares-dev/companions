// What stands around every page: the side bar, the head of a page, and what lies over all of it. Every color, size, space, corner and time
// is a value of the look (look.js); nothing here has one of its own.
// &: whatever the menu draws itself (index.js). An editor in it isn’t.
export default `
&, & *, & ::before, & ::after { box-sizing: border-box; }
& [hidden] { display: none !important; }
& button, & input { font: inherit; color: inherit; }
& button { border: 0; background: none; padding: 0; cursor: pointer; }
& h1, & h2, & h3, & p, & hr, & i { margin: 0; font: inherit; }
& small { font-size: var(--text-small); }
& :focus { outline: none; }
& :focus-visible { outline: var(--focus-wide) solid var(--focus); outline-offset: var(--focus-gap); }
&.tree { height: 100%; display: grid; grid-template: minmax(0, 1fr) / var(--list-wide) minmax(0, 1fr); }
& canvas.pic { display: block; flex: none; }
& .ic { display: inline-flex; flex: none; }
& .ic svg { width: var(--icon); height: var(--icon); }
& .ic .l { fill: none; stroke: currentColor; stroke-width: var(--icon-line); stroke-linecap: round; stroke-linejoin: round; }

/* the side bar */
& .list { display: flex; flex-direction: column; min-height: 0; padding-block: var(--space-2); padding-inline: var(--list-start) var(--list-end); background: var(--list); }
& .item, & .row { flex: none; display: flex; align-items: center; border-radius: var(--corner-row); }
& .item { gap: var(--space-2); min-height: var(--item-high); padding: 0 var(--space-2); text-align: start; line-height: 1.15; }
& .item small { flex: none; margin-inline-start: auto; white-space: nowrap; color: var(--ink-2); font-weight: var(--bold); }
& .item:hover, & .row:hover { background: var(--hover-on-ground); }
& .list h2 { flex: none; padding: var(--space-4) var(--space-2) var(--space-1); color: var(--ink-3); font-size: var(--text-small); }
& .list hr { flex: none; height: 1px; margin: auto var(--space-2) var(--space-2); border: 0; background: var(--rule-on-ground); }
& .them { flex: 0 1 auto; min-height: 0; overflow-y: auto; scrollbar-width: none; margin-block: calc(-1 * var(--space-1)) 0; margin-inline: calc(-1 * var(--list-start)) calc(-1 * var(--list-end)); padding-block: var(--space-1) 0; padding-inline: var(--list-start) var(--list-end); }
/* (WebKit before 18.2 doesn't know scrollbar-width) */
& .them::-webkit-scrollbar { display: none; }
& .them p { padding: var(--space-2); color: var(--ink-3); }
& .row { padding-inline-end: var(--space-2); }
& .pick { flex: 1; min-width: 0; min-height: var(--row-high); display: flex; align-items: center; gap: var(--space-2); padding: 0 var(--space-2); border-radius: var(--corner-row); text-align: start; line-height: 1.15; }
& .row.off .pick { opacity: var(--off-pale); }
/* (many of them: lower rows, so that about sixteen can be seen) */
& .many .pick { min-height: var(--row-low); }
& .many .sw::before { inset: -4px -6px; }
& .many .name { white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
& .many .them { margin-bottom: var(--space-2); }
& .list.many h2 { padding-top: var(--space-2); }
/* (the one thing that is lit) */
& .item.lit, & .row.lit { background: var(--lit); color: var(--lit-ink); font-weight: var(--heavy); }
& .row.lit { --off: var(--lit-ink); }
& .item.lit small { color: inherit; }

/* a page */
& .page { position: relative; min-width: 0; min-height: 0; display: flex; flex-direction: column; background: var(--sheet); }
& h1 { font-size: var(--text-title); font-weight: var(--heavy); line-height: 1.15; letter-spacing: -.01em; }
& .head { flex: none; display: flex; align-items: center; gap: var(--space-3); min-height: var(--head-high); padding: 0 var(--side); }
& .head .right { margin-inline-start: auto; display: flex; align-items: center; gap: var(--space-3); }
& .stage { position: relative; flex: none; height: var(--stage-high); background: var(--stage); }
& .stage .little-place { position: absolute; inset: 0; }
& .stage .head { position: relative; z-index: 2; pointer-events: none; color: var(--stage-ink); }
& .stage .head > * { pointer-events: auto; }
& .stage .head small { font-size: var(--text); }
& .tabs { flex: none; display: flex; align-items: center; justify-content: space-between; height: var(--tabs-high); padding: 0 var(--side); }
& .tabs > [role="tablist"] { align-self: stretch; display: flex; }
& .tabs [role="tab"] { position: relative; font-size: var(--text-head); color: var(--ink-2); }
& .tabs [role="tab"].on { color: var(--ink); font-weight: var(--heavy); }
& .aside { display: flex; align-items: center; gap: var(--space-2); color: var(--ink-2); }
& .back { display: flex; align-items: center; gap: var(--space-1); height: var(--control-high); margin-inline-start: calc(-1 * var(--space-2)); padding-block: 0; padding-inline: var(--space-2) var(--space-3); border-radius: var(--corner); background: var(--field); color: var(--ink); }
& .body { flex: 1; min-height: 0; padding: var(--space-4) var(--side) var(--space-5); }
& .scroll { overflow-y: auto; scrollbar-width: thin; scrollbar-color: var(--off) transparent; }
/* (what goes on beyond the edge fades out there) */
& :is(.scroll, .them)[data-below] { mask-image: linear-gradient(to bottom, #000 calc(100% - 28px), transparent); }
& .them[data-above] { mask-image: linear-gradient(to bottom, transparent, #000 22px); }
& .them[data-above][data-below] { mask-image: linear-gradient(to bottom, transparent, #000 22px calc(100% - 28px), transparent); }

/* a smaller window */
@container menu (width < 900px) {
  &.tree { --list-wide: 200px; --list-start: var(--space-1); --side: 18px; --space-5: 20px; --space-6: 20px; }
  & .item { gap: var(--space-1); }
}
@container menu (height < 620px) {
  &.tree { --item-high: 32px; --row-high: 36px; --head-high: 50px; --text-title: 22px; --tabs-high: 38px; --line-high: 40px; --sign-big: 96px; }
  & .list h2 { padding-top: var(--space-2); }
  & .body { padding-top: var(--space-3); }
}

/* ---------- what the menu stands in ---------- */
.companions-menu { position: relative; height: 100%; min-height: 0; overflow: hidden; background: var(--ground); color: var(--ink); font: var(--text)/1.4 var(--font); text-align: start; }
.companions-menu[hidden], .companions-menu .editing[hidden] { display: none; }
.companions-menu > .menu { position: relative; height: 100%; container: menu / size; -webkit-user-select: none; user-select: none; }
.companions-menu input { -webkit-user-select: text; user-select: text; }   /* (without it nobody can type in WebKit) */
.companions-menu > .said { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); white-space: nowrap; }
/* From right to left what moves or points along a line does it the other way. (Two rules: an older browser that doesn't know the second leaves it out alone.) */
[dir="rtl"] & { --dir: -1; --to: to left; }
&:dir(rtl) { --dir: -1; --to: to left; }
& :is(.back, .way, .fold, .grouprow) > .ic:not(.down) { scale: var(--dir, 1) 1; }

/* what the menu has to say: above a page, under its picture; in a narrow window above the side bar, too */
& .notices, & .notes { flex: none; display: grid; }
& :is(.page, .above-editor) > :is(.notices, .notes) { padding-inline: var(--side); }
& .notice, & .note { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: var(--space-1) var(--space-3); margin-top: var(--space-2); padding: var(--space-2) var(--space-3); border-radius: var(--corner-plate); background: var(--field); }
& :is(.notice, .note) > p { flex: 1 1 260px; min-width: 0; overflow-wrap: break-word; }
& .note b { font-weight: var(--bold); }
& .note-does { display: flex; flex-wrap: wrap; gap: var(--space-2); }
& :is(.notice, .note) .btn { background: var(--sheet); }
& :is(.notice, .note) .btn.primary { background: var(--set); }
& .above-editor > .notices { padding-bottom: var(--space-2); }
& .above-editor > .notices:empty { padding: 0; }

/* small signs beside a name */
& .pick > [class^="sign-"], & .head > [class^="sign-"] { display: inline-flex; flex: none; color: var(--ink-3); }
& .pick > [class^="sign-"] svg { width: var(--icon-small); height: var(--icon-small); }
& .head > [class^="sign-"] { color: inherit; }
& .row .name { min-width: 0; overflow-wrap: anywhere; }
/* one that was just deleted: its place, and Undo */
& .row.gone { min-height: var(--row-high); justify-content: space-between; gap: var(--space-2); padding-inline: var(--space-3); color: var(--ink-3); }
& .row.gone .undo { flex: none; display: inline-flex; align-items: center; gap: var(--space-1); min-height: var(--control-low); padding: 0 var(--space-2); border-radius: var(--corner); background: var(--field); color: var(--ink); font-weight: var(--bold); }

/* an editor: over the side bar and the page, which stay where they are, unseen */
.companions-menu .editing { position: absolute; inset: 0; z-index: 3; display: grid; grid-template-rows: auto minmax(0, 1fr); background: var(--sheet); }
.companions-menu .editing > .companion-maker { position: relative; min-width: 0; min-height: 0; }
.companions-menu[data-editing] :is(.tree, .little) { visibility: hidden; }

/* over all of it: a few words, and where files are dropped */
&.over { position: absolute; inset: 0; z-index: 9; pointer-events: none; }
& .told { position: absolute; inset-inline: var(--list-wide) 0; bottom: var(--space-4); width: fit-content; max-width: calc(100% - var(--list-wide) - 2 * var(--space-4)); margin: 0 auto; padding: var(--space-2) var(--space-4); border-radius: var(--corner); background: var(--ink); color: var(--sheet); text-align: center; }
.companions-menu[data-editing] & .told { inset-inline: 0; }
& .told:empty { opacity: 0; }                 /* (still there: a screen reader says what comes into it) */
& .drop-here { position: absolute; inset: var(--space-2); display: grid; place-items: center; border: var(--ring-wide) dashed var(--ring); border-radius: var(--corner-pop); text-align: center; }
& .drop-here::before { content: ""; position: absolute; inset: calc(-1 * (var(--space-2) + var(--ring-wide))); background: var(--sheet); opacity: .8; }
& .drop-here > div { position: relative; display: grid; justify-items: center; gap: var(--space-1); max-width: 420px; padding: var(--space-5); border-radius: var(--corner-pop); background: var(--pop); box-shadow: var(--pop-shadow); }
& .drop-here .ic svg { width: var(--sign); height: var(--sign); }
& .drop-here b { font-size: var(--text-big); font-weight: var(--heavy); }
& .drop-here span:last-child { color: var(--ink-3); }

/* ---------- a narrow window: one thing at a time, the side bar or a page over it ---------- */
@container menu (width < 700px) {
  &.tree { --side: 16px; grid-template: minmax(0, 1fr) / minmax(0, 1fr); }
  .companions-menu[data-pane="list"] & .page, .companions-menu[data-pane="page"] & .list { display: none; }
  & .list { padding: var(--space-3) var(--space-4); }
  & .list > .notices { margin-bottom: var(--space-2); }
  & .them { margin-inline: calc(-1 * var(--space-4)); padding-inline: var(--space-4); }
  & .many .pick { min-height: var(--row-high); }
  & .head { flex-wrap: wrap; gap: var(--space-2) var(--space-3); padding-block: var(--space-2); }
  & .tabs { flex-wrap: wrap; height: auto; min-height: var(--tabs-high); }
  & .tabs > [role="tablist"] { height: var(--tabs-high); }
  & .told { inset-inline: 0; max-width: calc(100% - 2 * var(--space-4)); }
  & .columns, & .inside { grid-template-columns: minmax(0, 1fr); }
  & .columns > * + * { margin-top: var(--space-5); }
  & .line { flex-wrap: wrap; }
}
@media (pointer: coarse) { &.tree { --row-high: 48px; --row-low: 40px; --item-high: 48px; --control-low: 36px; --control-high: 40px; } & input:is([type="text"], [type="search"]) { font-size: 16px; } }   /* (16: an iPhone zooms in at a field with smaller letters) */
@media (prefers-reduced-motion: reduce) { & * { transition: none !important; } }
@media (forced-colors: active) {
  & .sw.on, & .kinds .on, & .item.lit, & .row.lit { forced-color-adjust: none; }
  & .choice.on, & .now .still { outline: var(--ring-wide) solid CanvasText; }
  & .btn, & .value, & .search, & .back { border: 1px solid ButtonText; }
  & .track input { forced-color-adjust: none; }
}
`;
