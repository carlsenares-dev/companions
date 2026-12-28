// The menu's styles, every rule inside the panel (.companion-settings), so they never reach the
// page around it. The colors are the theme's tokens (theme.js). The panel lays itself out by its
// own width (a container query): below 700 pixels it is the phone's, the list first and a
// companion's page over it.
import { THEME_CSS } from './theme.js';
import { MOVING_SWATCHES } from './swatches.js';

const rules = String.raw`
& { position: relative; container: menu / inline-size; height: 100%; min-height: 0; display: flex; flex-direction: column; overflow: hidden;
  background: var(--frame); color: var(--ink); text-align: left;
  font: 13.5px/1.45 "Segoe UI Variable Text", "Segoe UI", system-ui, -apple-system, "Hiragino Sans", "Yu Gothic UI", "Meiryo UI", "Microsoft YaHei UI", "PingFang SC", "Malgun Gothic", "Apple SD Gothic Neo", sans-serif; }
&:lang(zh-Hans) { font-family: "Microsoft YaHei UI", "PingFang SC", "Noto Sans CJK SC", system-ui, sans-serif; }
&:lang(ko) { font-family: "Malgun Gothic", "Apple SD Gothic Neo", "Noto Sans CJK KR", system-ui, sans-serif; word-break: keep-all; overflow-wrap: anywhere; }
&:lang(ja), &:lang(zh-Hans) { line-break: strict; }
&, & * { box-sizing: border-box; }
& [hidden] { display: none !important; }
& button, & input { font: inherit; color: inherit; }
/* (An iPhone zooms the page in at any field with smaller letters, and it stays that way.) */
@media (pointer: coarse) { & input:is([type="text"], [type="search"]) { font-size: 16px; } }
& button { cursor: pointer; }
& button:focus-visible, & input:focus-visible, & [tabindex]:focus-visible { outline: 2px solid var(--acc); outline-offset: 2px; }
& .ic { display: inline-grid; place-items: center; flex: none; }
& .spr { display: block; flex: none; image-rendering: pixelated; image-rendering: crisp-edges; }
& .count { font-size: 12px; color: var(--acc-text); font-variant-numeric: tabular-nums; white-space: nowrap; }
& .hint { margin: 0; color: var(--muted); font-size: 12.5px; }
& .flabel { font-size: 12.5px; color: var(--muted); white-space: nowrap; }
& .flabel.strong { color: var(--ink-2); font-weight: 600; }
& .sublabel { font-size: 12px; color: var(--muted); }

/* buttons, switches and choices */
& .btn { display: inline-flex; align-items: center; gap: 8px; height: 32px; padding: 0 14px; border: 1px solid var(--line-2); border-radius: 10px;
  background: var(--card); color: var(--ink); font-size: 13px; font-weight: 600; white-space: nowrap; }
& .btn:hover { background: var(--well); }
& .btn:disabled { opacity: .5; cursor: default; background: none; }
& .btn.primary { background: var(--acc); border-color: transparent; color: var(--acc-ink); }
& .btn.quiet { border-color: transparent; background: none; color: var(--muted); font-weight: 500; }
& .btn.quiet:hover { color: var(--ink); background: var(--hover); }
& .sw { flex: none; position: relative; width: 34px; height: 20px; padding: 0; border: 0; border-radius: 999px; background: var(--sw-off); transition: background .15s; }
& .sw span { position: absolute; top: 2px; left: 2px; width: 16px; height: 16px; border-radius: 50%; background: #fff; box-shadow: 0 1px 2px rgba(0, 0, 0, .25); transition: left .15s; }
& .sw.on { background: var(--acc); }
& .sw.on span { left: 16px; }
& .sw.small { width: 28px; height: 16px; }
& .sw.small span { width: 12px; height: 12px; }
& .sw.small.on span { left: 14px; }
@media (forced-colors: active) {
  & .sw { forced-color-adjust: none; border: 1px solid ButtonText; background: ButtonFace; }
  & .sw span { top: 1px; left: 1px; border: 1px solid ButtonText; background: ButtonText; box-shadow: none; }
  & .sw.on { background: Highlight; }
  & .sw.on span, & .sw.small.on span { left: auto; right: 1px; border-color: HighlightText; background: HighlightText; }
  & .sw:disabled { border-color: GrayText; }
  & .sw:focus-visible { outline-color: Highlight; }
}
& .labeled { display: inline-flex; align-items: center; gap: 10px; color: var(--muted); cursor: pointer; }
& .labeled.on { color: var(--ink); }
& .seg { display: flex; flex-wrap: wrap; padding: 3px; gap: 2px; border-radius: 11px; background: var(--well); min-width: 0; }
& .seg button { flex: 1 0 auto; border: 0; background: none; color: var(--muted); padding: 5px 11px; border-radius: 8px; font-size: 12.5px; white-space: nowrap; }
& .seg button:hover { color: var(--ink); }
& .seg button.on { color: var(--acc-text); font-weight: 600; background: var(--acc-soft); box-shadow: 0 0 0 1px var(--acc-line); }
& .seg.icons button { flex: none; padding: 5px 8px; display: grid; place-items: center; }
/* where it wraps, it does so evenly (dom.js balance): a line break, and, while measuring, each at
   its own width on one line */
& .seg-break { flex-basis: 100%; height: 0; margin-top: -2px; }
& .seg.seg.measuring { flex-wrap: nowrap; width: max-content; max-width: none; }
& .seg.seg.measuring > button { flex: none; }
& .stepper { display: flex; align-items: center; height: 32px; border-radius: 10px; background: var(--top-seg); box-shadow: 0 0 0 1px var(--line); }
& .stepper button { width: 30px; height: 32px; border: 0; background: none; color: var(--muted); font-size: 17px; border-radius: 10px; }
& .stepper button:hover { color: var(--ink); }
/* (the sign alone is grey: opacity would dim the focus ring too) */
& .stepper button[aria-disabled] { color: color-mix(in srgb, var(--muted) 35%, transparent); cursor: default; }
& .stepper .num { min-width: 18px; text-align: center; font-size: 14px; font-weight: 700; font-variant-numeric: tabular-nums; }

/* the top bar: the app's name, everyone's size and behavior, pause. Its parts keep their own
   widths, so words that don't fit run past the bar's end, where panel.js (fit) sees them. */
& .top { flex: none; min-height: 58px; display: flex; align-items: center; gap: 20px; padding: 10px 16px 10px 18px; }
& .brand { flex: none; display: flex; align-items: center; gap: 10px; font-size: 15px; font-weight: 700; white-space: nowrap; }
& .everyone { flex: 1; display: flex; align-items: center; gap: 16px; min-width: 0; }
& .brand + .everyone { padding-left: 18px; border-left: 1px solid var(--line-2); }
& .field { display: flex; align-items: center; gap: 9px; min-width: 0; }
& .top .field, & .top .stepper, & .top .seg { flex: none; }
& .top .seg { flex-wrap: nowrap; background: var(--top-seg); box-shadow: 0 0 0 1px var(--line); }
& .pause { flex: none; display: flex; align-items: center; gap: 12px; margin-left: auto; }
& .state { display: flex; align-items: center; gap: 7px; color: var(--muted); font-size: 12.5px; white-space: nowrap; }
& .state i { width: 8px; height: 8px; border-radius: 50%; background: var(--live); }
& .pause.paused .state i { background: var(--dim); }

/* what the host has to say, until it's closed */
& .notices { flex: none; display: grid; gap: 6px; padding: 0 16px 10px 18px; }
& .notices:empty { display: none; }
& .notice { display: flex; align-items: center; justify-content: space-between; gap: 14px; padding: 9px 10px 9px 14px; border-radius: 11px; background: var(--acc-soft); box-shadow: 0 0 0 1px var(--acc-line); }
& .notice p { margin: 0; overflow-wrap: break-word; min-width: 0; }
& .notice .btn { flex: none; }

/* the body: the list | the page */
& .body { flex: 1; min-height: 0; display: grid; grid-template-columns: 288px 1fr; }
/* (in a low window with messages above it, it scrolls as a whole: its buttons and a piece of the list can be reached) */
& .side { min-height: 0; overflow: hidden auto; scrollbar-width: thin; scrollbar-color: var(--line-2) transparent; display: flex; flex-direction: column; gap: 10px; padding: 4px 10px 0 14px; }
/* (low, as the list is under it: the size stands beside the title) */
& .everyone-card { display: none; flex: none; grid-template-columns: 1fr auto; align-items: center; gap: 8px 10px; padding: 10px 14px 12px; margin-right: 4px; }
& .everyone-card .field { justify-content: space-between; flex-wrap: wrap; }
& .everyone-card .field.grow { grid-column: 1 / -1; display: grid; gap: 6px; justify-content: stretch; }
& .everyone-card .seg { width: 100%; }
& .everyone-card .seg button { padding: 5px 8px; }   /* (two lines, not five, in more languages) */
& .ctitle { font-size: 13px; font-weight: 650; }
& .search { display: flex; align-items: center; gap: 9px; height: 38px; padding: 0 12px; border-radius: 12px; color: var(--dim); background: var(--raise); box-shadow: 0 0 0 1px var(--line); margin-right: 4px; flex: none; }
& .search:focus-within { box-shadow: 0 0 0 2px var(--acc); }
& .search input { flex: 1; min-width: 0; border: 0; outline: 0; background: none; color: var(--ink); }
& .search input::placeholder { color: var(--dim); }
& .search .count { color: var(--dim); }
/* (rows or pictures is beside the filter, as wide as it needs to be: 9999 to 1. Without room for both, in longer
   languages or with more companions, it has a line of its own and fills that.) */
& .side-tools { display: flex; flex-wrap: wrap; gap: 6px; margin-right: 4px; flex: none; }
& .side-tools .filter { flex: 9999 1 auto; }
& .side-tools .icons { flex: 1 1 auto; }
& .side-tools .seg { background: color-mix(in srgb, var(--ink) 6%, transparent); }
& .side-tools .seg button { padding: 5px 7px; }
& .side-tools .filter button { padding: 5px 4px; }   /* (they share what room is left) */
& .side-tools .icons button { flex: 1 0 auto; }
& .appentry { width: calc(100% - 4px); display: flex; align-items: center; gap: 12px; padding: 9px 12px; text-align: left; border: 0; border-radius: 12px; color: var(--muted); background: transparent; }
& .appentry:hover { background: var(--hover); }
& .appentry > span { min-width: 0; }
& .appentry b { display: block; color: var(--ink); font-size: 13.5px; font-weight: 600; }
& .appentry small { display: block; font-size: 12px; color: var(--dim); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
& .appentry.chosen { background: var(--acc-soft); box-shadow: 0 0 0 1px var(--acc-line); }
& .appentry.chosen .ic, & .appentry.chosen b { color: var(--acc-text); }
& .entries { flex: none; display: grid; gap: 2px; }
& .list { flex: 1; min-height: 72px; overflow: auto; padding: 0 4px 18px 0; scrollbar-width: thin; scrollbar-color: var(--line-2) transparent; }
& .group h3 { position: sticky; top: 0; z-index: 2; display: flex; justify-content: space-between; align-items: center; margin: 0; padding: 12px 8px 6px 10px;
  font-size: 12.5px; font-weight: 600; color: var(--ink-2); background: var(--frame); }
& .group h3 .count { color: var(--dim); }
& .group h3 .count.live { color: var(--acc-text); font-weight: 600; }
& .row { display: flex; align-items: center; gap: 6px; padding-right: 10px; border-radius: 11px; }
& .row:hover { background: var(--hover); }
& .row.chosen { background: var(--acc-soft); box-shadow: 0 0 0 1px var(--acc-line); }
& .pick { flex: 1; min-width: 0; display: flex; align-items: center; gap: 10px; height: var(--row); padding: 0 6px 0 8px; border: 0; background: none; text-align: left; border-radius: 11px; }
& .thumb { width: 36px; display: grid; place-items: end center; flex: none; }
& .pick, & .tile-pick, & .deleted { scroll-margin: 38px 0 8px; }   /* clear of its group's name, which stays at the top */
& .list button:focus-visible { outline-offset: -2px; }   /* the list cuts off what goes past its edge */
& .name { min-width: 0; font-size: 13.5px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; color: var(--ink-2); }
& .row.live .name { color: var(--ink); }
& .row.chosen .name { color: var(--acc-text); font-weight: 600; }
& .stillmark { color: var(--dim); display: inline-grid; flex: none; }
& .stillmark svg { width: 13px; height: 13px; }
& .tiles { display: grid; grid-template-columns: repeat(3, 1fr); gap: 6px; padding: 0 2px 4px; }
& .tile { position: relative; border-radius: 12px; }
& .tile:hover { background: var(--hover); }
& .tile.chosen { background: var(--acc-soft); box-shadow: 0 0 0 1px var(--acc-line); }
& .tile-pick { width: 100%; display: grid; justify-items: center; gap: 3px; padding: 8px 2px 7px; border: 0; background: none; color: var(--ink-2); border-radius: 12px; }
& .tile-pic { display: grid; place-items: end center; }
& .tile-name { font-size: 11.5px; line-height: 1.2; min-height: 2.4em; max-width: 100%; padding: 0 3px; text-align: center;
  display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden; overflow-wrap: break-word; }
& .tile.chosen .tile-name { color: var(--acc-text); font-weight: 600; }
& .tile .stillmark { position: absolute; top: 7px; left: 7px; }
/* in pictures, the switch that puts one on screen: a plus, or a check mark once it is there (its
   circle is smaller than the place that can be pressed) */
& .tile-on { position: absolute; top: 0; right: 0; width: 28px; height: 28px; padding: 2px; display: grid; place-items: start end; border: 0; border-radius: 50%; background: none; color: var(--muted); }
& .tile-on .ic { width: 20px; height: 20px; border-radius: 50%; background: var(--raise); box-shadow: 0 0 0 1px var(--line-2); }
& .tile-on svg { width: 12px; height: 12px; }
& .tile-on:hover { color: var(--ink); }
& .tile-on.on { color: var(--acc-ink); }
& .tile-on.on .ic { background: var(--acc); box-shadow: none; }
/* in the place of one that was just deleted, with its Undo */
& .row.deleted { min-height: var(--row); gap: 10px; padding: 4px 6px 4px 12px; }
& .row.deleted:hover { background: none; }
& .row.deleted .name { flex: 1; color: var(--muted); font-size: 12.5px; white-space: normal; overflow-wrap: break-word; }
& .tiles .deleted { grid-column: 1 / -1; }
& .empty { color: var(--muted); padding: 10px; }
& .empty p { margin: 0 0 10px; overflow-wrap: break-word; }

/* one somebody still colors: where the others have their switch, it says so */
& .unready small { flex: none; margin-left: auto; font-size: 12px; color: var(--muted); }
& .row.unready.locked .pick { display: grid; grid-template-columns: 36px 1fr; align-content: center; gap: 0 10px; cursor: default; }
& .row.unready.locked .thumb { grid-row: 1 / 3; }
& .row.unready.locked small { margin: 0; line-height: 1.2; font-size: 11.5px; }
& .tile.unready.locked .tile-pick { cursor: default; }
& .tile.unready .tile-name { min-height: 0; }
& .tile.unready small { margin: 0; font-size: 11px; line-height: 1.2; text-align: center; }

/* the editor, over the list and the page: they stay as they are behind it, out of sight and out of reach */
& .body { position: relative; }
& .body[data-maker] > .side, & .body[data-maker] > .main { visibility: hidden; }
& .companion-maker { position: absolute; inset: 0; min-width: 0; min-height: 0; }

/* the page */
& .main { min-height: 0; overflow: auto; background: var(--page); border-top-left-radius: 18px; box-shadow: inset 1px 1px 0 var(--line);
  scrollbar-width: thin; scrollbar-color: var(--line-2) transparent; }
& .back { display: none; align-items: center; gap: 8px; height: 42px; padding: 0 16px; border: 0; background: none; color: var(--acc-text); font-weight: 600; }
& .page { max-width: 780px; margin: 0 auto; padding: 18px 22px 40px; display: flex; flex-direction: column; gap: var(--gap); }
& .card { position: relative; background: var(--card); border-radius: var(--radius); box-shadow: var(--shadow), 0 0 0 1px var(--line); padding: 14px var(--pad) 16px; }
& .card-head { display: flex; align-items: center; gap: 10px; margin-bottom: 12px; }
& .card-head h2 { margin: 0; flex: 1; font-size: 15px; font-weight: 650; }
& .card-ic { color: var(--acc-text); }
& .bulk { display: flex; gap: 2px; }
& .bulk button { border: 0; background: none; color: var(--muted); font-size: 12px; padding: 3px 8px; border-radius: 7px; white-space: nowrap; }
& .bulk button:hover { color: var(--ink); background: var(--hover); }
/* Undo (undo.js): left of the buttons it stands beside, so they don't move from under the pointer;
   for the Tab key it comes right after them */
& .undo { display: inline-flex; align-items: center; gap: 5px; border: 0; padding: 3px 9px 3px 7px; border-radius: 7px; font-size: 12px; font-weight: 600; white-space: nowrap;
  color: var(--acc-text); background: var(--acc-soft); }
& .undo svg { width: 13px; height: 13px; display: block; }
& .card-head .count, & .card-head .bulk { order: 1; }
& .foot .undo { order: -1; }
& .said { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); white-space: nowrap; }   /* only for screen readers */
& .hint.block { margin: -4px 0 10px; }
& .hint.loading { padding: 4px 4px 12px; }

/* who it is */
& .hero { display: grid; grid-template-columns: 136px 1fr; gap: 20px; padding: var(--pad); }
& .hero.app { grid-template-columns: 1fr; }
& .portrait { height: 136px; border-radius: 13px; display: grid; place-items: end center; padding-bottom: 16px; overflow: hidden;
  background: radial-gradient(90px 26px at 50% 88%, var(--floor), transparent 70%), var(--stage); }
& .hero.tinted { background: linear-gradient(130deg, color-mix(in oklab, var(--tint) var(--tint-card), var(--card)) 0%, var(--card) 72%); }
& .hero.tinted .portrait { background: radial-gradient(90px 26px at 50% 88%, var(--floor), transparent 70%), color-mix(in oklab, var(--tint) var(--tint-stage), var(--stage)); }
& .who { min-width: 0; }
& .kicker { font-size: 12.5px; color: var(--acc-text); font-weight: 600; }
& .who h1 { margin: 1px 0 6px; font-size: 26px; line-height: 1.15; font-weight: 700; letter-spacing: -.01em; overflow-wrap: break-word; hyphens: manual; }
& .about { margin: 0; color: var(--ink-2); font-size: 13px; display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden; }
& .about.open { display: block; }
& .link { border: 0; background: none; padding: 2px 0; color: var(--acc-text); font-size: 12.5px; font-weight: 600; }
& .source-row { display: flex; flex-wrap: wrap; align-items: baseline; justify-content: space-between; gap: 2px 12px; margin: 0; padding: 0 var(--pad); color: var(--muted); font-size: 12.5px; }
& .source-row a { overflow-wrap: anywhere; }
& .switches { display: flex; flex-wrap: wrap; gap: 8px 22px; margin-top: 10px; }
& .tune { display: grid; grid-template-columns: max-content 1fr auto; align-items: center; gap: 10px 14px; }
& .tune .seg { justify-self: start; }
& .tune .seg.levels { grid-column: 2 / 4; justify-self: stretch; }
& .still-hint { grid-column: 1 / -1; display: flex; gap: 9px; align-items: flex-start; margin: 2px 0 0; padding: 9px 12px; border-radius: 11px; background: var(--well); color: var(--ink-2); font-size: 12.5px; }
& .still-hint .ic, & .still-note .ic { color: var(--acc-text); margin-top: 2px; }
& .still-note { display: flex; gap: 8px; align-items: flex-start; margin: -2px 0 10px; color: var(--muted); font-size: 12.5px; }

/* the buttons for the page's sections, at its top while it scrolls; the one being read is marked */
& .index { position: sticky; top: 0; z-index: 5; margin: 0 -22px; padding: 10px 22px 8px; background: linear-gradient(var(--page) calc(100% - 10px), color-mix(in srgb, var(--page) 0%, transparent)); }
& .index-in { display: flex; flex-wrap: wrap; gap: 6px; padding: 2px; }
& .index button { flex: none; display: inline-flex; align-items: center; gap: 7px; padding: 5px 11px; border: 0; border-radius: 999px; color: var(--ink-2); font-size: 12.5px;
  background: var(--card); box-shadow: 0 0 0 1px var(--line); white-space: nowrap; }
& .index button:hover { color: var(--ink); box-shadow: 0 0 0 1px var(--line-2); }
& .index button .n { color: var(--dim); font-size: 11.5px; font-variant-numeric: tabular-nums; }
& .index button.active { color: var(--acc-text); font-weight: 600; background: var(--acc-soft); box-shadow: 0 0 0 1px var(--acc-line); }
& .index button.active .n { color: var(--acc-text); }

/* looks: every row one row, sideways when there are many */
& .look-row { display: grid; grid-template-columns: 96px 1fr; gap: 12px; align-items: start; padding: 11px 0; border-top: 1px solid var(--line); }
& .card-head + .look-row { border-top: 0; padding-top: 0; }
& .look-label { display: grid; align-content: start; gap: 2px; color: var(--muted); font-size: 13px; padding-top: 5px; min-width: 0; }
& .look-label small { font-size: 12px; font-weight: 600; color: var(--ink); line-height: 1.3; overflow-wrap: anywhere; }
& .look-body { display: grid; gap: 9px; min-width: 0; }
& .look-body > .seg { justify-self: start; }
& .look-body > .btn { justify-self: start; }
& .look-does { display: flex; flex-wrap: wrap; gap: 8px; min-width: 0; }
& .look-body > .btn[aria-disabled], & .look-does > .btn[aria-disabled] { color: var(--dim); cursor: default; }
& .look-body > .hint { overflow-wrap: anywhere; }
& .weather-about { margin: 6px 0 12px; }
& .weather-more { display: grid; gap: 6px; padding-top: 11px; border-top: 1px solid var(--line); }
& .weather-more:not(:last-child) { padding-bottom: 11px; }
& .strip { display: flex; flex-wrap: nowrap; align-items: center; gap: 7px; min-width: 0; overflow-x: auto; padding: 3px 3px 5px; margin: -3px -3px -5px;
  scrollbar-width: thin; scrollbar-color: var(--line-2) transparent; }
& .strip > * { flex: none; }
& .strip.overflow { padding-right: 40px; -webkit-mask: linear-gradient(90deg, #000 calc(100% - 44px), transparent); mask: linear-gradient(90deg, #000 calc(100% - 44px), transparent); }
& .swatch { width: 26px; height: 26px; border-radius: 50%; border: 0; padding: 0; box-shadow: inset 0 0 0 1px var(--swatch-ring); }
& .swatch.small { width: 20px; height: 20px; }
& .swatch.on { box-shadow: inset 0 0 0 1px var(--swatch-ring), 0 0 0 2px var(--card), 0 0 0 4px var(--acc); }
& .swatch.match { outline: 1px dashed var(--dim); outline-offset: 2px; }
/* what takes the color: its pictures, a line around what the pointer or the arrow keys are at */
& .recolor { margin: -3px 0 11px; }
& .recolor > .hint { margin: 6px 0 0; }
& .recolor .eyes-in { margin-bottom: 0; }
& .recolor-pick { flex: none; display: flex; align-items: flex-end; gap: 20px; max-width: 100%; box-sizing: border-box; padding: 13px 14px; border-radius: 10px; touch-action: manipulation; user-select: none; -webkit-user-select: none;
  background: var(--stage); box-shadow: 0 0 0 1px var(--line-2); }
& .recolor-pick.on { cursor: pointer; }
& .recolor-pic { position: relative; }
& .recolor-pic canvas { display: block; }
& .recolor-line svg { position: absolute; inset: 0; width: 100%; height: 100%; overflow: visible; pointer-events: none; }
& .recolor-line path { fill: none; stroke: #fff; stroke-width: 4.5; stroke-linecap: square; vector-effect: non-scaling-stroke; }
& .recolor-line path + path { stroke: var(--acc); stroke-width: 2; }
& .eyes-side .recolor-says { min-height: 1.45em; font-weight: 600; color: var(--ink); }
& .pchip { width: 60px; height: 60px; padding: 0 0 2px; border: 0; border-radius: 12px; display: grid; place-items: end center; background: var(--well); color: var(--dim); }
& .pchip:hover { box-shadow: 0 0 0 1px var(--line-2); }
& .pchip .none { align-self: center; font-size: 18px; }
& .pchip.on { background: var(--acc-soft); box-shadow: 0 0 0 2px var(--acc); }
& .chute { display: grid; justify-items: center; gap: 4px; padding: 7px 8px 5px; border: 0; border-radius: 11px; color: var(--muted); font-size: 11.5px; background: var(--well); }
& .chute.on { color: var(--acc-text); background: var(--acc-soft); box-shadow: 0 0 0 1px var(--acc-line); }
& .chute .stillmark { margin-inline-start: 4px; vertical-align: -2px; }
& .strip .show { margin-left: 6px; }

/* actions: a switch, the name and Show me, in one or two columns. (No grid: beside a scroll bar that takes room, WebKit
   leaves a grid's rows as high as they were without it, and a name that takes another line sticks out of its row.) */
& .acts { display: flex; flex-wrap: wrap; gap: 6px; }
& .act { position: relative; flex: 0 0 calc(50% - 3px); display: flex; align-items: center; gap: 11px; min-height: var(--act); padding: 5px 8px 5px 11px; border-radius: 11px; background: var(--well); min-width: 0; }
& .act.wide, & .acts.one .act { flex-basis: 100%; }
& .act-text { flex: 1; min-width: 0; }
& .act-label { font-size: 13.5px; overflow-wrap: break-word; }
& .act.off .act-label { color: var(--muted); }
& .act-sub { font-size: 12px; color: var(--muted); margin-top: 1px; }
/* (it takes more lines when a name is too long for one, each with round corners) */
& .tag { margin-right: 7px; padding: 0 6px; border-radius: 6px; font-size: 11px; font-weight: 600; color: var(--ink-2); background: color-mix(in srgb, var(--ink) 8%, transparent);
  overflow-wrap: break-word; -webkit-box-decoration-break: clone; box-decoration-break: clone; }
& .always-dot { width: 34px; display: grid; place-items: center; flex: none; }
& .always-dot::before { content: ""; width: 7px; height: 7px; border-radius: 50%; background: var(--acc); }
& .acts.resting .sw { opacity: .45; }
& .acts.resting .act-label { color: var(--muted); }
& .shows { display: flex; flex-wrap: wrap; justify-content: flex-end; gap: 5px; flex: none; max-width: 60%; }
& .show { display: inline-flex; align-items: center; gap: 6px; height: 28px; padding: 0 11px 0 9px; border: 0; border-radius: 9px; white-space: nowrap;
  color: var(--ink); font-size: 12.5px; font-weight: 600; background: var(--card); box-shadow: 0 0 0 1px var(--line-2), 0 1px 1px rgba(0, 0, 0, .04); }
& .show .play { color: var(--acc-text); }
& .show .ic svg { width: 13px; height: 13px; }
& .show:hover, & .show.open { box-shadow: 0 0 0 1px var(--acc-line); }
& .show.open { background: var(--acc-soft); }
& .show.busy { opacity: .6; }
& .show.failed { color: var(--muted); }
& .pop { position: absolute; z-index: 20; right: 6px; top: calc(100% + 6px); width: 340px; max-width: calc(100% - 12px); padding: 14px; display: grid; gap: 10px; border-radius: 14px;
  background: var(--popover); box-shadow: var(--shadow-pop), 0 0 0 1px var(--line-2); }
& .card:has(.pop) { z-index: 30; }
& .pop-title { font-size: 13px; font-weight: 650; }
& .foes { display: grid; grid-template-columns: repeat(3, 1fr); gap: 6px; }
& .foe { display: grid; justify-items: center; align-content: start; gap: 4px; padding: 8px 4px 7px; border: 0; border-radius: 11px; font-size: 12.5px; color: var(--ink); background: var(--pop-well); min-width: 0; }
& .foe > span:last-child, & .chip { max-width: 100%; overflow-wrap: anywhere; }   /* (all of a name: it stands nowhere else here) */
& .foe:hover { background: var(--acc-soft); box-shadow: 0 0 0 1px var(--acc-line); }
& .foe-pic { height: 32px; display: grid; place-items: end center; font-size: 18px; font-weight: 700; color: var(--acc-text); }
&[data-density="compact"] .foe-pic { height: 26px; }
& .away { display: flex; flex-wrap: wrap; gap: 5px; max-height: 164px; overflow: auto; padding: 3px; margin: -3px; scrollbar-width: thin; scrollbar-color: var(--line-2) transparent; }
& .chip { display: inline-flex; align-items: center; gap: 6px; padding: 3px 10px; border: 0; border-radius: 999px; color: var(--ink-2); font-size: 12px; background: var(--pop-well); }
& .chip:hover { color: var(--ink); }
& .foot { display: flex; flex-wrap: wrap; justify-content: flex-end; align-items: center; gap: 8px; }
& .foot .copy { order: -2; margin-inline-end: auto; }

/* a line that says what is the matter, with the button that helps */
& .note { display: grid; gap: 9px; justify-items: start; margin: 12px 0 0; padding: 10px 13px 11px; border-radius: 11px; background: var(--well); color: var(--ink-2); font-size: 13px; }
& .note p { margin: 0; }
& .note:not(.one-line) p { overflow-wrap: anywhere; }
& .note b { color: var(--ink); font-weight: 650; }
& .note-does { display: flex; flex-wrap: wrap; gap: 8px; }
& .card-head + .note { margin: 0 0 12px; }
& .note.one-line { display: flex; align-items: center; justify-content: space-between; gap: 14px; }
& .btn.edit { height: 30px; margin: -5px 0; padding: 0 12px 0 10px; gap: 6px; }

/* "Make your own": coloring one, and those that aren't finished */
& .color h2 { margin: 0; font-size: 15px; font-weight: 650; }
& .color-start { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 12px 24px; }
& .color-start > div { flex: 1 1 260px; min-width: 0; }
& .color-start p { margin: 3px 0 0; color: var(--ink-2); font-size: 13px; }
& .unfinished { margin-top: 14px; }
& .unfinished h3 { margin: 0 0 2px; font-size: 12.5px; font-weight: 600; color: var(--muted); }
& .draft { display: flex; flex-wrap: wrap; align-items: center; gap: 6px 14px; padding: 9px 0; border-top: 1px solid var(--line); }
& .unfinished h3 + .draft { border-top: 0; }
& .draft:last-child { padding-bottom: 0; }
& .draft-pic { flex: none; width: 48px; display: grid; place-items: end center; }
& .draft-name { flex: 1 1 120px; min-width: 0; margin: 0; overflow-wrap: anywhere; }
& .draft-name b { font-weight: 600; }
& .draft-name small { display: block; font-size: 12.5px; color: var(--muted); }
& p.draft-name { color: var(--muted); }
& .draft-does { display: flex; gap: 4px; }

/* "From an app" (app-list.js, app-icons.js): the apps, and the one that was picked with what its icon becomes.
   (Not .apps and .app: those are the desktop's own, in App settings.) */
& .app-list h1, & .app-head h1 { margin: 0; font-size: 20px; line-height: 1.2; font-weight: 700; letter-spacing: -.01em; overflow-wrap: anywhere; }
& .app-list h1 + .hint { margin-top: 3px; font-size: 13px; }
& .app-back { height: 28px; margin: -5px 0 5px -9px; padding: 0 11px 0 7px; gap: 5px; }
& .app-find { position: sticky; top: 0; z-index: 2; margin: 4px calc(-1 * var(--pad)) 0; padding: 8px var(--pad); background: var(--card); }
& .app-find .search { margin: 0; }
& .app-why { margin: 8px 2px 0; font-size: 13px; color: var(--ink-2); overflow-wrap: anywhere; }
& .app-list .tiles { grid-template-columns: repeat(auto-fill, minmax(88px, 1fr)); padding: 2px 0 0; }
& .app-list .tile-pick { height: 100%; align-content: start; gap: 6px; padding: 10px 4px 8px; }
& .app-list .tile-pick:focus-visible { outline-offset: -2px; }   /* (the search over them would cover what is outside) */
& .app-list .empty { padding: 12px 2px 0; }
& .app-list .empty .app-does { margin-top: 0; }
& .app-list .tile-pic { width: 36px; height: 36px; }
& .app-list .tile-pic canvas, & .app-icon canvas { display: block; width: 100%; height: 100%; }
& .app-list .tile small { margin-top: -6px; font-size: 11.5px; line-height: 1.2; color: var(--muted); }
& .app-list .tile-pick[aria-disabled] { cursor: default; }
& .app-list .tile-pick[aria-disabled] .tile-name { min-height: 0; -webkit-line-clamp: 1; color: var(--muted); }   /* (why it has no icon stands in the place of a second line: no row gets higher when that comes) */
& .app-letter { width: 100%; height: 100%; display: grid; place-items: center; border-radius: 24%; background: var(--well); color: var(--muted); box-shadow: inset 0 0 0 1px var(--line); font-size: 16px; font-weight: 650; }
& .app-head { display: flex; align-items: center; gap: 14px; }
& .app-head > div { min-width: 0; }
& .app-icon { flex: none; width: 48px; height: 48px; }
& .app-icon .app-letter { font-size: 21px; }
& .app-line { margin: 2px 0 0; min-height: 1.45em; color: var(--ink-2); overflow-wrap: anywhere; }
& .app-ways { display: flex; gap: 10px; margin-top: 16px; }
& .app-way { flex: 0 1 auto; min-width: 0; display: grid; place-items: center; padding: 8px; border: 2px solid transparent; border-radius: 14px; background: var(--stage); }
& .app-way:hover { border-color: var(--line-2); }
& .app-way[aria-checked="true"] { border-color: var(--acc); background: var(--acc-soft); }
& .app-way[aria-disabled] { cursor: default; }
& .app-way canvas { display: block; max-width: 100%; height: auto; }   /* (they get their size when they come: a window that is narrower by then has them smaller) */
& .app-no { margin: 14px 0 0; color: var(--ink-2); font-weight: 600; overflow-wrap: anywhere; }
& .app-does { display: flex; flex-wrap: wrap; gap: 8px; margin-top: 16px; }
& .app-does .btn[aria-disabled] { background: none; color: var(--dim); border-color: var(--line); font-weight: 500; cursor: default; }
& .app-does .btn.primary[aria-disabled] { background: color-mix(in srgb, var(--ink) 7%, transparent); color: var(--muted); }
& .app-does .btn.primary[aria-busy][aria-disabled] { border-color: transparent; }

/* "Make your own": the place to drop a file, and what came of the last ones */
& .drop { display: grid; justify-items: center; gap: 12px; padding: 30px 16px 28px; margin-bottom: 14px; border: 1.5px dashed var(--line-2); border-radius: 13px; background: var(--well); text-align: center; }
& .drop p { margin: 0; }
& .drop-ic { color: var(--acc-text); }
& .drop-ic svg { width: 30px; height: 30px; }
& .drop-title { font-size: 16px; font-weight: 650; }
& .answer { display: grid; gap: 4px; justify-items: start; margin: 0 0 12px; padding: 11px 14px 13px; border-radius: 11px; background: var(--acc-soft); box-shadow: 0 0 0 1px var(--acc-line); }
& .answer p { margin: 0; overflow-wrap: anywhere; }
& .answer b { font-weight: 650; }
& .answer .note-does { margin-top: 7px; max-width: 100%; }
& .answer .btn { max-width: 100%; height: auto; min-height: 32px; padding-block: 5px; white-space: normal; overflow-wrap: anywhere; text-align: start; }   /* (some have a name in them) */
& .answer-file { max-width: 100%; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; color: var(--muted); font-size: 12px; }
& .make .hint + .hint { margin-top: 3px; }
& .where summary { display: flex; align-items: center; gap: 8px; cursor: pointer; font-weight: 600; list-style: none; border-radius: 6px; }
& .where summary::-webkit-details-marker { display: none; }
& .where summary:focus-visible { outline: 2px solid var(--acc); outline-offset: 3px; }
& .where .ic, & .eyes-open .ic { color: var(--acc-text); transition: transform .15s; }
& .where:not([open]) .ic, & .eyes-open[aria-expanded="false"] .ic { transform: rotate(-90deg); }
& .where .draft p { margin: 0; }
& .bin { margin-top: 9px; }
& .where p { margin: 9px 0 0; color: var(--ink-2); font-size: 13px; max-width: 68ch; }
/* files held over the menu: where they will go */
& .drop-here { position: absolute; inset: 10px; z-index: 60; display: grid; place-items: center; border: 2px dashed var(--acc); border-radius: 16px; text-align: center; pointer-events: none;
  background: color-mix(in srgb, var(--page) 88%, transparent); }
& .drop-here > div { display: grid; justify-items: center; gap: 5px; padding: 24px 36px 26px; border-radius: 16px; background: var(--card); box-shadow: var(--shadow-pop); }
& .drop-here .ic { color: var(--acc-text); margin-bottom: 4px; }
& .drop-here .ic svg { width: 34px; height: 34px; }
& .drop-here b { font-size: 19px; font-weight: 700; }
& .drop-here b + span { color: var(--muted); }

/* the card that changes one a person made */
& .name-field { width: 100%; max-width: 280px; height: 32px; padding: 0 11px; border: 0; border-radius: 10px; background: var(--well); box-shadow: 0 0 0 1px var(--line-2); color: var(--ink); font-weight: 600; }
& .eyes { padding: 9px 0; border-top: 1px solid var(--line); }
& .eyes-open { display: inline-flex; align-items: center; gap: 7px; font-size: 13px; }
& .eyes-in { display: flex; flex-wrap: wrap; align-items: flex-start; gap: 14px 18px; margin: 9px 0 6px; }
& .eyes-face { position: relative; flex: none; width: 208px; height: 208px; border-radius: 6px; overflow: hidden; touch-action: none; cursor: crosshair; user-select: none; -webkit-user-select: none;
  background: var(--stage); box-shadow: 0 0 0 1px var(--line-2); }
& .eyes-face canvas { display: block; width: 100%; height: 100%; }
& .eye-frame { position: absolute; border: 2.5px solid var(--acc); border-radius: 3px; box-shadow: 0 0 0 1.5px #fff, inset 0 0 0 1.5px #fff; pointer-events: none; }
& .eyes-side { flex: 1 1 200px; display: grid; gap: 8px; min-width: 0; }
& .eyes-side p { margin: 0; font-size: 13px; color: var(--ink-2); }
& .eyes-side .hint { font-size: 12.5px; color: var(--muted); }
& .eyes-does { display: flex; flex-wrap: wrap; gap: 8px; margin-top: 4px; }
& .btn[aria-pressed="true"] { color: var(--acc-text); background: var(--acc-soft); border-color: var(--acc-line); }
& .made-foot { display: flex; flex-wrap: wrap; justify-content: space-between; gap: 8px; margin-top: 4px; padding-top: 13px; border-top: 1px solid var(--line); }
& .made-does { display: flex; flex-wrap: wrap; gap: 8px; margin-left: auto; }
& .made-does .hint { flex: 1 1 180px; align-self: center; }
& .hint.of-file { margin-top: 8px; text-align: right; }
& .hint.of-file + .hint.of-file { margin-top: 2px; }

/* App settings */
& .langs { display: grid; grid-template-columns: repeat(auto-fill, minmax(150px, 1fr)); gap: 6px; }
& .lang-system { grid-column: 1 / -1; }
& .lang { width: 100%; display: flex; align-items: center; gap: 9px; padding: 8px 10px; border: 0; border-radius: 10px; color: var(--ink-2); font-size: 13px; text-align: left;
  background: var(--well); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
& .lang i { flex: none; width: 14px; height: 14px; border-radius: 50%; box-shadow: inset 0 0 0 1.5px var(--dim); }
& .lang.on { color: var(--ink); font-weight: 600; background: var(--acc-soft); box-shadow: 0 0 0 1px var(--acc-line); }
& .lang.on i { box-shadow: inset 0 0 0 4px var(--acc); }

/* the top bar too full for a language's words: everyone's controls go to the top of the list */
&[data-crowded] .top .everyone { visibility: hidden; }
&[data-crowded] .everyone-card { display: grid; }

/* a window near its smallest: the section buttons take two lines, not three, without their counts
   (each section's head has them); the actions one column, as two leave no room for their names;
   what the sizes are next to stands under them, as beside them they had one line each in some languages */
@container menu (min-width: 700px) and (max-width: 900px) {
  & .index button { padding: 5px 9px; }
  & .index button .n { display: none; }
  & .act { flex-basis: 100%; }
  & .tune .seg, & .tune .hint { grid-column: 2 / 4; }
  & .tune .seg button, & .look-body > .seg button { padding: 5px 8px; }
  & .tune .hint { margin-top: -6px; }
}
/* the buttons for all of a section's actions have a line of their own under its title, as most languages have no
   room for them beside it. In every language, and also without an Undo: else its coming would move them. */
@container menu (min-width: 700px) and (max-width: 1000px) {
  & .card-head:has(.bulk) { flex-wrap: wrap; justify-content: flex-end; row-gap: 0; }
  & .card-head:has(.bulk)::after { content: ""; flex-basis: 100%; order: 1; }
  & .card-head:has(.bulk) .undo { order: 2; }
  & .card-head .bulk { order: 3; }
}
/* a phone (or any narrow host): the list first; a companion's page over it */
@container menu (max-width: 699px) {
  & .top { display: none; }
  & .everyone-card { display: grid; }
  & .entries { grid-template-columns: repeat(auto-fit, minmax(0, 1fr)); margin-right: 4px; }
  & .appentry { width: 100%; padding: 9px 10px; gap: 10px; }
  & .body { display: flex; flex-direction: column; }
  & .side { flex: 1; padding: 10px 10px 0 12px; }
  & .main { flex: 1; border-radius: 18px 18px 0 0; }
  &[data-pane="list"] .main, &[data-pane="page"] .side { display: none; }
  & .back { display: flex; }
  & .page { padding: 4px 12px 40px; gap: 12px; }
  & .hero { grid-template-columns: 96px 1fr; gap: 14px; padding: 14px; }
  & .portrait { height: 104px; padding-bottom: 12px; }
  & .who h1 { font-size: 22px; }
  & .switches:not(:has(.edit)) { flex-direction: column; gap: 8px; }
  & .notices { padding-top: 10px; }   /* (nothing is above them here) */
  & .tune { grid-template-columns: 1fr; gap: 6px; padding: 12px; }
  & .tune .hint { display: none; }
  & .tune .seg.levels { grid-column: auto; }
  & .tune .seg { justify-self: stretch; }
  & .index { margin: 0 -12px; padding: 8px 12px; }   /* (one line that scrolls sideways: a phone has no room for more) */
  & .index-in { flex-wrap: nowrap; overflow-x: auto; scrollbar-width: none; padding-right: 30px;
    -webkit-mask: linear-gradient(90deg, #000 calc(100% - 36px), transparent); mask: linear-gradient(90deg, #000 calc(100% - 36px), transparent); }
  & .card { padding: 12px 12px 14px; }
  & .app-find { margin-inline: -12px; padding-inline: 12px; }
  & .look-row { grid-template-columns: 1fr; gap: 8px; }
  & .look-label { padding-top: 0; }
  & .act { flex-basis: 100%; }
  & .act.wide { flex-wrap: wrap; }
  & .act.wide .shows { margin-left: 45px; max-width: none; }
  & .pop { width: auto; left: 6px; }
  & .bulk { display: none; }
}
/* compact: smaller pictures and rows; a row's second line only where it says something needed */
&[data-density="compact"] .act-sub { display: none; }
&[data-density="compact"] .act.wide .act-sub, &[data-density="compact"] .act.always .act-sub { display: block; }
&[data-density="compact"] .hero { grid-template-columns: 104px 1fr; }
&[data-density="compact"] .portrait { height: 104px; padding-bottom: 12px; }
&[data-density="compact"] .show { height: 26px; }
${Object.entries(MOVING_SWATCHES).map(([fx, background]) => `& .swatch.${fx} { background: ${background}; }`).join('\n')}
`;

export const css = THEME_CSS + '\n' + rules.replace(/&/g, '.companion-settings');
