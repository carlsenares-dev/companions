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
/* (a browser ends a line of these anywhere: a Korean word stays whole, and no line begins with a mark or a small letter) */
&:lang(ko) { word-break: keep-all; overflow-wrap: break-word; }
&:lang(ja), &:lang(zh-Hans) { line-break: strict; }
& :focus { outline: none; }
& :focus-visible { outline: var(--focus-wide) solid var(--focus); outline-offset: var(--focus-gap); }
&.tree { height: 100%; display: grid; grid-template: minmax(0, 1fr) / var(--list-wide) minmax(0, 1fr); }
& canvas.pic { display: block; flex: none; }
& .ic { display: inline-flex; flex: none; }
& .ic svg { width: var(--icon); height: var(--icon); }

/* the side bar */
& .list { display: flex; flex-direction: column; min-height: 0; overflow: hidden auto; scrollbar-width: none; padding-block: var(--space-2); padding-inline: var(--list-start) var(--list-end); background: var(--list); }
& .item, & .row { flex: none; display: flex; align-items: center; }
& .item { gap: var(--space-2); min-height: var(--item-high); padding: 0 var(--space-2); text-align: start; line-height: 1.15; }
& .item > span:not(.ic) { min-width: 0; overflow-wrap: anywhere; }           /* (only a word that is longer than the row breaks: with large letters) */
/* (how many are new stands beside the words where both fit, else under them: a word never breaks for it) */
& .item:has(> small) { flex-wrap: wrap; row-gap: 0; }
& .item:has(> small) > span:not(.ic) { flex: 1 1 min-content; max-width: calc(100% - 16px - var(--space-2)); overflow-wrap: break-word; }       /* (its longest word is what has to fit beside them) */
& .item small { flex: none; margin-inline-start: auto; white-space: nowrap; color: var(--ink-2); font-weight: var(--bold); }
& .item:hover, & .row:hover { --fill: var(--hover-on-ground); }
& .list h2 { flex: none; padding: var(--space-4) var(--space-2) var(--space-1); color: var(--ink-3); font-size: var(--text-small); }
& .list hr { flex: none; height: 1px; margin: auto var(--space-2) var(--space-2); border: 0; background: var(--rule-on-ground); }
/* (room at both ends for a picture that reaches over its row: pics.js) */
& .them { flex: 0 1 auto; min-height: 0; overflow-y: auto; scrollbar-width: none; margin-block: calc(-1 * var(--space-2)) 0; margin-inline: calc(-1 * var(--list-start)) calc(-1 * var(--list-end)); padding-block: var(--space-2) var(--space-0); padding-inline: var(--list-start) var(--list-end); }
/* (WebKit before 18.2 doesn't know scrollbar-width) */
& :is(.them, .list)::-webkit-scrollbar { display: none; }
& .them p { padding: var(--space-2); color: var(--ink-3); }
& .row { padding-inline-end: var(--space-2); }
& .pick { flex: 1; min-width: 0; min-height: var(--row-high); display: flex; align-items: center; gap: var(--space-2); padding: 0 var(--space-2); text-align: start; line-height: 1.15; }
/* (what reaches over its row lies on the one above, which is the one to be clicked there) */
& .pick > .pic { pointer-events: none; }
/* (one that isn’t on the screen: only its picture is pale, its name has to be read) */
& .row.off .pick { color: var(--ink-3); }
& .row.off .pick > .pic { opacity: var(--off-pale); }
/* (many of them: lower rows, so that about sixteen can be seen) */
& .many .pick { min-height: var(--row-low); }
& .many .sw::before { inset: -4px -6px; }
& .many .name { white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
& .many .them { margin-bottom: var(--space-2); }
& .list.many h2 { padding-top: var(--space-2); }
/* (the one thing that is lit is filled with the color, and all that stands on it is in the other one. Its ring is round it, those of the two in it are in it) */
& .item.lit, & .row.lit { --fill: var(--set); --frame: var(--set); --ink: var(--set-ink); --ink-2: var(--set-ink); --ink-3: var(--set-ink); --off: var(--set-ink); color: var(--ink); font-weight: var(--heavy); }
/* (its letters get thicker where they are, and no wider: words that fit on one line plain do so lit, in every language) */
& .item.lit > span:not(.ic) { font-weight: 400; -webkit-text-stroke: var(--thicker) currentColor; }
& .row.lit > * { --focus: var(--set-ink); }
& .row.lit > .pick:focus-visible { outline-offset: calc(-1 * (var(--focus-wide) + var(--focus-gap))); }
& .row.lit .sw.on { --fill: var(--set-ink); --line: var(--set-ink); }
& .row.lit .sw.on span { background: var(--set); }

/* a page */
& .page { position: relative; min-width: 0; min-height: 0; display: flex; flex-direction: column; background: var(--sheet); }
& h1 { font-size: var(--text-title); font-weight: var(--heavy); line-height: 1.15; letter-spacing: -.01em; }
& .head { flex: none; display: flex; align-items: center; gap: var(--space-3); min-height: var(--head-high); padding: 0 var(--side); }
& .head .right { flex: none; margin-inline-start: auto; display: flex; align-items: center; gap: var(--space-3); }
/* (the frame with the living picture, which lies over it, has the same: maker/scene.css) */
& .stage { position: relative; flex: none; height: var(--stage-high); background: linear-gradient(var(--floor) 0 0) 0 100% / 100% var(--floor-high) no-repeat, var(--clouds), var(--stage); }
& .stage .little-place { position: absolute; inset: 0; }
& .stage .head { position: relative; z-index: 2; pointer-events: none; color: var(--stage-ink); }
& .stage .head > * { pointer-events: auto; }
& .stage .head small { flex: none; margin-inline-start: var(--space-1); font-size: var(--text); }
/* (what stands under the name takes no room there, so the name stays where the buttons beside it are) */
& .named { position: relative; min-width: 0; }
& .stage .named > small { position: absolute; top: 100%; inset-inline-start: 2px; margin: 0; white-space: nowrap; }
/* (large there; a long one is smaller, so that a button fits beside it: --long, in page.js. Between more of them it breaks) */
& .stage h1 { min-width: 0; font-size: max(var(--text), min(var(--text-name), var(--name-room) / var(--long) / var(--letter))); line-height: 1.05; letter-spacing: -.02em; overflow-wrap: anywhere; }
/* (a move can bring a dark sky, and clouds: what is written on it has its own ground around the letters) */
& .stage .head { text-shadow: var(--halo); }
& .stage .head :is(.btn, .back) { text-shadow: none; }
& .stage .head :is([class^="sign-"], .done > .ic) { filter: var(--halo-sign); }
/* (what stands beside them goes under them where the words are too long for both) */
& .tabs { flex: none; display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; min-height: var(--tabs-high); padding: 0 var(--side); }
& .tabs > [role="tablist"] { display: flex; min-height: var(--tabs-high); }
& .tabs [role="tab"] { position: relative; font-size: var(--text-head); color: var(--ink-2); }
& .tabs [role="tab"].on { color: var(--ink); font-weight: var(--heavy); }
& .aside { display: flex; align-items: center; gap: var(--space-2); color: var(--ink-2); }
& .back { flex: none; display: flex; align-items: center; gap: var(--space-1); height: var(--control-high); margin-inline-start: calc(-1 * var(--space-2)); padding-block: 0; padding-inline: var(--space-2) var(--space-3); color: var(--ink); }
& .body { --above: var(--space-4); flex: 1; min-height: 0; padding: var(--above) var(--side) var(--space-5); }
& .scroll { overflow-y: auto; scrollbar-width: thin; scrollbar-color: var(--off) transparent; }
/* (WebKit alone knows this font. When a bar comes that takes room, it keeps a grid's rows as high as they were before it, and a name that
   needs one more line then runs out of its tile. So its place is there from the start: empty as long as there is nothing to scroll.) */
@supports (font: -apple-system-body) { & .scroll { overflow-y: scroll; } }
/* (what goes on beyond the edge fades out there) */
& :is(.scroll, .them, .list)[data-below] { mask-image: linear-gradient(to bottom, #000 calc(100% - 28px), transparent); }
/* Keep the grid masked at the end too, so WebKit needn't lay out its layers again. */
& .scroll.pictures[data-above]:not([data-below]) { mask-image: linear-gradient(#000, #000); }
& :is(.them, .list)[data-above] { mask-image: linear-gradient(to bottom, transparent, #000 22px); }
& :is(.them, .list)[data-above][data-below] { mask-image: linear-gradient(to bottom, transparent, #000 22px calc(100% - 28px), transparent); }

/* a smaller window */
@container menu (width < 900px) {
  &.tree { --list-wide: 200px; --list-start: var(--space-1); --side: 18px; --space-5: 20px; --space-6: 20px; }
  & .item { gap: var(--space-1); }
}
@container menu (height < 620px) {
  &.tree { --item-high: 32px; --row-high: 36px; --head-high: 50px; --text-title: 22px; --tabs-high: 38px; --line-high: 40px; --sign-big: 96px; }
  & .list h2 { padding-top: var(--space-2); }
  & .body { --above: var(--space-3); }
}
/* (so low that the ways around alone fill it: then the whole side bar scrolls, not only those on the screen. And where what stands over
   a page's content leaves no room for that, the whole page scrolls, until there is enough of it to scroll in) */
@container menu (height < 400px) {
  &.tree { --body-least: max(30cqh, 120px); }
  & .list, & .page { overflow-y: auto; scrollbar-width: thin; scrollbar-color: var(--off) transparent; }
  & .them { flex: none; overflow: visible; }
}

/* ---------- what the menu stands in ---------- */
/* (clip: nothing in it can push it aside, as what is brought into sight does with a hidden overflow; an older browser takes that) */
.companions-menu { position: relative; height: 100%; min-height: 0; overflow: hidden; overflow: clip; background: var(--ground); color: var(--ink); font: var(--text)/1.4 var(--font); text-align: start; }
.companions-menu[hidden], .companions-menu .editing[hidden] { display: none; }
.companions-menu > .menu { position: relative; height: 100%; container: menu / size; -webkit-user-select: none; user-select: none; }
.companions-menu input { -webkit-user-select: text; user-select: text; }   /* (without it nobody can type in WebKit) */
.companions-menu > .said { position: absolute; inset-block-start: 0; inset-inline-start: 0; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); white-space: nowrap; }
/* From right to left what moves or points along a line does it the other way. (Two rules: an older browser that doesn't know the second leaves it out alone.) */
[dir="rtl"] & { --dir: -1; --to: to left; }
&:dir(rtl) { --dir: -1; --to: to left; }
& :is(.back, .way, .fold, .grouprow, .who) > .ic:not(.down) { scale: var(--dir, 1) 1; }

/* what the menu has to say: above a page, under its picture; in a narrow window above the side bar, too */
& .notices, & .notes { flex: none; display: grid; grid-template-columns: minmax(0, 1fr); }
/* (many of them, or a long one, scroll by themselves, and what the page is about keeps a height it can be scrolled in) */
& :is(.head, .stage) ~ :is(.notices, .notes) { flex: 0 1 auto; }
& :is(.head, .stage) ~ .body { min-height: var(--body-least); }
& :is(.page, .above-editor) > :is(.notices, .notes) { padding-inline: var(--side); }
& .notice, & .note { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: var(--space-1) var(--space-3); margin-top: var(--space-2); padding: var(--space-2) var(--space-3); --fill: var(--field); }
& :is(.notice, .note) > p { flex: 1 1 260px; min-width: 0; overflow-wrap: break-word; }
& .note b { font-weight: var(--bold); }
& .note-does { display: flex; flex-wrap: wrap; gap: var(--space-2); }
/* (a long name in a small window) */
& :is(.notice, .note, .told) .btn { max-width: 100%; white-space: normal; overflow-wrap: anywhere; }
& :is(.notice, .note) .btn:not(.primary, :hover) { --fill: var(--sheet); }
& .above-editor > .notices { padding-bottom: var(--space-2); }
& .above-editor > .notices:empty { padding: 0; }

/* small signs beside a name */
& .pick > [class^="sign-"], & .head > [class^="sign-"] { display: inline-flex; flex: none; color: var(--ink-3); }
& .head > [class^="sign-"] { color: inherit; }
& .row .name { min-width: 0; overflow-wrap: anywhere; }
/* one that was just deleted: its place, and Undo, under the words where those would have no room beside it */
& .row.gone { flex-wrap: wrap; min-height: var(--row-high); justify-content: space-between; gap: var(--space-0) var(--space-2); padding-inline: var(--space-3); color: var(--ink-3); }
& .row.gone > .name { flex: 1 1 64px; }
& .row.gone .undo { flex: none; display: inline-flex; align-items: center; gap: var(--space-1); min-height: var(--control-low); padding: 0 var(--space-2); --fill: var(--field); --under: var(--key-edge); color: var(--ink); font-weight: var(--bold); }

/* an editor: over the side bar and the page, which stay where they are, unseen */
.companions-menu .editing { position: absolute; inset: 0; z-index: 3; display: grid; grid-template-rows: auto minmax(0, 1fr); background: var(--sheet); }
.companions-menu .editing > .companion-maker { position: relative; min-width: 0; min-height: 0; }
/* (its big picture, not one that the editor has) */
.companions-menu[data-editing] > .menu > :is(.tree, .little) { visibility: hidden; }

/* over all of it: a few words, and where files are dropped */
&.over { position: absolute; inset: 0; z-index: 9; pointer-events: none; }
& .told { position: absolute; inset-inline: var(--list-wide) 0; bottom: var(--space-4); width: fit-content; max-width: calc(100% - var(--list-wide) - 2 * var(--space-4)); margin: 0 auto; padding: var(--space-2) var(--space-4); --fill: var(--ink); color: var(--sheet); text-align: center; overflow-wrap: anywhere; }
.companions-menu[data-editing] & .told { inset-inline: 0; }
& .told:empty { opacity: 0; }                 /* (still there: a screen reader says what comes into it) */
& .drop-here { position: absolute; inset: 0; display: grid; place-items: center; text-align: center; }
& .drop-here::before { content: ""; position: absolute; inset: 0; background: var(--sheet); opacity: .8; }
& .drop-here::after { content: ""; position: absolute; inset: var(--space-2); border: var(--ring-wide) dashed var(--ring); }   /* (over the veil, or it would be hard to see) */
& .drop-here > div { position: relative; display: grid; justify-items: center; gap: var(--space-1); max-width: 420px; padding: var(--space-5); background: var(--pop); box-shadow: var(--pop-shadow); }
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
  & .stage .named > small { position: static; white-space: normal; }                /* (what has no room beside the name goes under both) */
  & .told { inset-inline: 0; max-width: calc(100% - 2 * var(--space-4)); }
  & .line { flex-wrap: wrap; }
  & .line > .name:has(small) { flex: 1 1 140px; }                /* (a long sentence breaks beside its switch, instead of pushing it into the next row) */
}
@media (pointer: coarse) { &.tree { --row-high: 48px; --row-low: 40px; --item-high: 48px; --control-low: 36px; --control-high: 40px; } & input:is([type="text"], [type="search"]) { font-size: 16px; } }   /* (16: an iPhone zooms in at a field with smaller letters) */
@media (prefers-reduced-motion: reduce) { & * { transition: none !important; } }
`;
