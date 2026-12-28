// The editor's styles, every rule inside it (.companion-editor). Its colors and everything it has in common with the menu
// (buttons, choices, cards) are the menu's own (ui/theme.js, ui/css.js). It lays itself out by its own size: three
// columns from 700 pixels on, below that everything under one another. The preview stays on top there when there is
// room for the whole grid under it.
// Four whole quarters: a repeating gradient can give triangles in Firefox.
export const checks = (a, b) => `conic-gradient(${a} 0deg 90deg, ${b} 90deg 180deg, ${a} 180deg 270deg, ${b} 270deg 360deg)`;
const rules = String.raw`
& { --ctl: 32px; --beside: 340px; container: editor / size; position: relative; height: 100%; min-height: 0; display: flex; flex-direction: column; overflow: hidden; outline: 0;
  background: var(--frame); color: var(--ink); text-align: start; }
@media (pointer: coarse) { & { --ctl: 40px; } & input[type="text"] { font-size: 16px; } }   /* (16: an iPhone zooms in at a field with smaller letters) */
&[hidden] { display: none; }
& h1, & h2, & p { margin: 0; }
& .btn { height: var(--ctl); }
& .btn[aria-disabled], & .ed-small:disabled { cursor: default; }
& .btn[aria-disabled] { background: none; color: var(--dim); border-color: var(--line); font-weight: 500; }
& .btn.primary[aria-disabled] { background: color-mix(in srgb, var(--ink) 7%, transparent); color: var(--muted); }
& .btn.primary[aria-busy] { background: var(--acc); color: var(--acc-ink); opacity: .6; }
& .btn.primary:not([aria-disabled]):hover { filter: brightness(1.06); }
& .ed-grow { flex: 1; }
& .ed-label { color: var(--muted); font-size: 12.5px; white-space: nowrap; }
& .ed-hint { color: var(--muted); font-size: 12.5px; line-height: 1.3; min-width: 0; }
& .ed-hint.ed-look { color: var(--acc-text); font-weight: 600; }
& .ed-words { font-size: 12.5px; line-height: 1.35; color: var(--ink-2); min-width: 0; }
& .ed-small { flex: none; width: var(--ctl); height: var(--ctl); display: grid; place-items: center; padding: 0; border: 0; border-radius: 9px; background: none; color: var(--ink-2); }
& .ed-small:hover { background: var(--hover); color: var(--ink); }
& .ed-small:disabled { background: none; color: color-mix(in srgb, var(--muted) 38%, transparent); }
& .seg { flex-wrap: nowrap; }
& .seg button { min-height: calc(var(--ctl) - 6px); padding-block: 2px; }

/* the bar: out, its name, undo, whether the draft is kept, done */
& .ed-bar { flex: none; height: 44px; display: flex; align-items: center; gap: 8px; padding: 0 12px 0 8px; }
@media (pointer: coarse) { & .ed-bar { height: 52px; } }
& .ed-back { padding: 0 12px 0 8px; gap: 5px; color: var(--ink-2); }
& [dir="rtl"] .ed-back .ic, &:dir(rtl) .ed-back .ic { transform: scaleX(-1); }
& .ed-name { flex: 0 1 220px; min-width: 60px; height: var(--ctl); background: var(--top-seg); }
& .ed-name::placeholder { color: var(--dim); font-weight: 500; }
& .ed-undo { flex: none; display: flex; gap: 2px; }
& .ed-state { display: inline-flex; align-items: center; gap: 6px; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; color: var(--muted); font-size: 12.5px; }
& .ed-state .ic svg { width: 12px; height: 12px; }
& .ed-state.ed-bad { color: var(--ink); font-weight: 600; }
& .ed-use { flex: none; margin-inline-start: 6px; }

& .ed-body { --stage-high: 220px; flex: 1; min-height: 0; display: grid; grid-template-columns: calc(var(--ctl) + 8px) minmax(0, 1fr) var(--beside); gap: 12px; padding: 12px 14px 14px 10px;
  background: var(--page); border-radius: 18px 18px 0 0; box-shadow: inset 0 1px 0 var(--line); }

/* the tools */
& .ed-rail { display: flex; flex-direction: column; align-items: center; gap: 4px; }
& .ed-tool { flex: none; width: calc(var(--ctl) + 6px); height: calc(var(--ctl) + 6px); display: grid; place-items: center; padding: 0; border: 0; border-radius: 11px; background: none; color: var(--ink-2); }
& .ed-tool svg { width: 19px; height: 19px; }
& .ed-tool:hover { background: var(--hover); color: var(--ink); }
& .ed-tool[aria-pressed="true"] { background: var(--acc-soft); color: var(--acc-text); box-shadow: 0 0 0 1px var(--acc-line); }
& .ed-tool[aria-disabled] { background: none; color: color-mix(in srgb, var(--muted) 38%, transparent); cursor: default; }
& .ed-line { flex: none; width: 22px; height: 1px; margin: 5px 0; background: var(--line-2); }

/* the grid between the line of choices and the colors. Its paper is neither white nor very dark, so that both show on it. */
& .ed-work { min-width: 0; min-height: 0; display: flex; flex-direction: column; gap: 10px; }
& .ed-top { flex: none; min-height: calc(var(--ctl) + 2px); display: flex; align-items: center; gap: 10px; }
& .ed-top .seg { flex: none; }
& .ed-count { flex: none; height: var(--ctl); padding: 0 9px; border: 0; border-radius: 9px; background: none; color: var(--muted); font-size: 12px; font-variant-numeric: tabular-nums; white-space: nowrap; direction: ltr; }
& .ed-count:hover { background: var(--hover); color: var(--ink); }
& .ed-count[aria-pressed="true"] { background: var(--acc-soft); color: var(--acc-text); box-shadow: 0 0 0 1px var(--acc-line); }
& .ed-tips button { padding: 0; width: calc(var(--ctl) + 2px); display: grid; place-items: center; }
& .ed-tip { display: block; border-radius: 1.5px; background: currentColor; }
& .ed-tip.t1 { width: 5px; height: 5px; } & .ed-tip.t2 { width: 9px; height: 9px; } & .ed-tip.t3 { width: 13px; height: 13px; }
& .ed-arrows { display: flex; gap: 2px; direction: ltr; }
& .ed-chosen { display: flex; gap: 2px; min-width: 0; }
& .ed-chosen .ed-small { flex: 0 1 var(--ctl); min-width: 24px; }
& .ed-grid { position: relative; flex: 1; min-height: calc(var(--rows, 1) * 6px + 16px); }   /* (6: the smallest square, LEAST in canvas.js) */
& .ed-place { position: absolute; inset: 8px; }   /* (room for the frame around the paper) */
& .ed-paper, & .ed-over { position: absolute; }
& .ed-over { pointer-events: none; }
& .ed-paper { --a: color-mix(in srgb, var(--ink-2) var(--tint-card), color-mix(in srgb, var(--acc) 4%, var(--raise))); --b: color-mix(in srgb, var(--ink-2) 5%, var(--a)); touch-action: none; user-select: none; -webkit-user-select: none; -webkit-touch-callout: none; cursor: crosshair; overflow: hidden; border-radius: 3px;
  background: ${checks('var(--b)', 'var(--a)')} 0 0 / calc(var(--sq) * 2) calc(var(--sq) * 2); box-shadow: 0 0 0 1px var(--line-2), 0 0 0 7px var(--card), 0 0 0 8px var(--line), var(--shadow); }
& .ed-paper:focus-visible { outline: 2px solid var(--acc); outline-offset: 8px; }
& .ed-paper.ed-locked { cursor: default; }
& .ed-squares { display: block; width: 100%; height: 100%; image-rendering: pixelated; }
&.ed-made .ed-paper { background: var(--a); }
& .ed-paper > div { position: absolute; pointer-events: none; }
& .ed-middle { top: 0; bottom: 0; width: 2px; margin-left: -1px; background: var(--acc); opacity: .5; }
& .ed-hover { box-shadow: inset 0 0 0 1.5px rgba(255, 255, 255, .9), 0 0 0 1px rgba(12, 24, 38, .55); }
& .ed-hover.ed-empties { background: color-mix(in srgb, var(--card) 55%, transparent); }
& .ed-frame { border: 2px dashed var(--acc); box-shadow: 0 0 0 1.5px rgba(255, 255, 255, .85), inset 0 0 0 1.5px rgba(255, 255, 255, .85); }
& .ed-cursor { border: 2px solid var(--acc); box-shadow: 0 0 0 1.5px #fff, inset 0 0 0 1px #fff; }
& .ed-parts { inset: 0; }
& .ed-part { position: absolute; border: 2.5px solid var(--acc); border-radius: 2px; box-shadow: 0 0 0 1px rgba(255, 255, 255, .8), inset 0 0 0 1px rgba(255, 255, 255, .55); }
/* what can be taken hold of on it: frames in one color, an arm's dot, the hat's line. The pointer finds them itself (canvas.js). */
& .ed-marks { position: absolute; inset: 0; direction: ltr; }
& .ed-mark { position: absolute; pointer-events: none; outline: 0; }
& .ed-mark.auto, & .ed-mark.painted, & .ed-mark.added { border: 1.5px solid var(--acc); border-radius: 2px; box-shadow: 0 0 0 1px rgba(255, 255, 255, .8), inset 0 0 0 1px rgba(255, 255, 255, .55); }
& .ed-mark.on, & .ed-mark:focus-visible { border-width: 2.5px; }
& .ed-mark:focus-visible { outline: 2px solid var(--acc); outline-offset: 3px; }
& .ed-mark b { position: absolute; left: -1.5px; bottom: 100%; margin-bottom: 3px; padding: 1px 6px; border-radius: 5px; background: var(--acc); color: var(--acc-ink); font-size: 11px; font-weight: 600; line-height: 14px; white-space: nowrap; }
& .ed-mark b:empty { display: none; }
& .ed-mark.low b { bottom: auto; top: 100%; margin: 3px 0 0; }
& .ed-mark i { display: none; position: absolute; width: 7px; height: 7px; margin: -4.5px; border-radius: 2px; background: #fff; box-shadow: 0 0 0 1.5px var(--acc); }
& .ed-mark.on.sizes i { display: block; }
& .ed-mark i:nth-of-type(1) { left: 0; top: 0; } & .ed-mark i:nth-of-type(2) { right: 0; top: 0; } & .ed-mark i:nth-of-type(3) { left: 0; bottom: 0; } & .ed-mark i:nth-of-type(4) { right: 0; bottom: 0; }
& .ed-mark.turn::before { content: ""; position: absolute; left: -6px; top: -6px; width: 12px; height: 12px; border-radius: 50%; background: #fff; box-shadow: 0 0 0 2.5px var(--acc), 0 0 0 3.5px rgba(255, 255, 255, .85); }
& .ed-mark.turn.on::before { background: var(--acc); }
& .ed-mark.head::before { content: ""; position: absolute; inset: -1.5px 0; border-radius: 2px; background: var(--acc); box-shadow: 0 0 0 1px rgba(255, 255, 255, .85); }
& .ed-mark.head i { display: block; border-radius: 50%; }
& .ed-mark.head i:nth-of-type(n + 3) { display: none; }
& .ed-mark-x { position: absolute; z-index: 1; width: 20px; height: 20px; margin: -10px 0 0 -10px; display: grid; place-items: center; padding: 0; border: 0; border-radius: 50%; pointer-events: auto; background: var(--popover); color: var(--ink-2); box-shadow: var(--shadow-pop), 0 0 0 1px var(--line-2); }
& .ed-mark-x::before { content: ""; position: absolute; inset: -6px; }
& .ed-mark-x:hover { color: var(--ink); }
& .ed-mark-x svg { width: 10px; height: 10px; }
& .ed-said { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); white-space: nowrap; }

/* the size, at the grid's edges */
& .ed-edges { position: absolute; inset: 0; direction: ltr; }
& .ed-edge { position: absolute; display: flex; gap: 1px; pointer-events: auto; border-radius: 12px; background: var(--popover); box-shadow: var(--shadow-pop), 0 0 0 1px var(--line-2); }
& .ed-edge button { width: var(--ctl); height: var(--ctl); display: grid; place-items: center; padding: 0; border: 0; border-radius: 11px; background: none; color: var(--ink-2); }
& .ed-edge button:hover { background: var(--hover); color: var(--ink); }
& .ed-edge svg { width: 13px; height: 13px; }
& .ed-edge[data-at="left"], & .ed-edge[data-at="right"] { flex-direction: column; top: 50%; transform: translateY(-50%); }
& .ed-edge[data-at="top"], & .ed-edge[data-at="bottom"] { left: 50%; transform: translateX(-50%); }
& .ed-edge[data-at="left"] { left: 6px; } & .ed-edge[data-at="right"] { right: 6px; } & .ed-edge[data-at="top"] { top: 6px; } & .ed-edge[data-at="bottom"] { bottom: 6px; }
& .ed-goes { position: absolute; background: repeating-linear-gradient(135deg, rgba(214, 60, 60, .85) 0 3px, rgba(255, 255, 255, .75) 3px 8px); }

/* the colors */
& .ed-palette { flex: none; display: grid; gap: 4px; padding: 6px 0 0; }
& .ed-colors { display: flex; flex-wrap: wrap; align-content: start; height: calc(2 * var(--ctl)); padding: 0 2px; overflow: auto; scrollbar-width: thin; scrollbar-color: var(--line-2) transparent; }
& .ed-color { flex: none; width: var(--ctl); height: var(--ctl); display: grid; place-items: center; padding: 0; border: 0; border-radius: 50%; background: none; }
& .ed-color i { width: 22px; height: 22px; border-radius: 50%; box-shadow: inset 0 0 0 1px var(--swatch-ring); }
& .ed-color:hover i { transform: scale(1.1); }
& .ed-color.on i { box-shadow: inset 0 0 0 1px var(--swatch-ring), 0 0 0 2px var(--page), 0 0 0 4px var(--acc); }
& .ed-color:focus-visible { outline-offset: -2px; }
& .ed-plus { color: var(--ink-2); }
& .ed-plus .ic { width: 22px; height: 22px; border-radius: 50%; box-shadow: 0 0 0 1px var(--line-2); background: var(--card); }
& .ed-plus svg { width: 12px; height: 12px; }
& .ed-gap { flex: none; width: 100%; height: 0; }   /* (a new line; where there is only one, a thin one between them) */
& .ed-palette { position: relative; }
& .ed-palette > .ed-words { position: absolute; inset-inline: 0; bottom: calc(100% + 2px); z-index: 2; width: fit-content; margin-inline: auto; padding: 7px 13px; border-radius: 10px; background: var(--popover); box-shadow: var(--shadow-pop), 0 0 0 1px var(--line-2); color: var(--ink); }

& .ed-under { flex: none; min-width: 0; }
& .ed-under:empty { display: none; }

/* a skin's editor: what lights up on the grid, and the companion's other poses under it */
& .ed-glow { position: absolute; inset: 0; width: 100%; height: 100%; overflow: visible; }
& .ed-glow path { fill: none; vector-effect: non-scaling-stroke; stroke-linecap: square; }
& .ed-glow .ed-glow-area { opacity: .7; }
& .ed-glow .ed-glow-under { stroke: rgba(255, 255, 255, .9); stroke-width: 5px; }
& .ed-glow .ed-glow-line { stroke: var(--acc); stroke-width: 2.5px; }
& .ed-under h2 { font-weight: 550; margin-bottom: 4px; }
/* (all colors of a companion, and those to start with under them) */
@container editor (min-width: 900px) and (min-height: 561px) {
  &.ed-skin .ed-colors { height: calc(3 * var(--ctl)); }
}
& .ed-poses { --pose: 52px; display: flex; gap: 4px; padding: 2px; overflow-x: auto; scrollbar-width: thin; scrollbar-color: var(--line-2) transparent; }
& .ed-pose-card { flex: none; display: flex; align-items: center; border-radius: 11px; }
& .ed-pose-card[data-state="unsure"], & .ed-pose-card[data-state="plain"] { padding-inline-end: 8px; background: var(--well); }
& .ed-pose-card small { color: var(--muted); font-size: 12px; }
& .ed-pose { min-width: 68px; display: grid; justify-items: center; gap: 3px; padding: 5px 6px 4px; border: 0; border-radius: 11px; background: none; color: var(--ink-2); }
& .ed-pose:hover { background: var(--hover); color: var(--ink); }
& .ed-pose[aria-pressed="true"] { background: var(--acc-soft); color: var(--acc-text); box-shadow: 0 0 0 1px var(--acc-line); }
& .ed-pose-pic { height: var(--pose); display: grid; place-items: end center; }
& .ed-pose-pic canvas { display: block; image-rendering: pixelated; }
& .ed-pose b { font-size: 11.5px; font-weight: 550; white-space: nowrap; }
& .ed-todo::after { content: ""; display: inline-block; width: 7px; height: 7px; margin-inline-start: 6px; border-radius: 50%; background: var(--acc); }
& .ed-turns { flex: none; display: flex; align-items: center; direction: ltr; }
& .ed-top > .btn { flex: none; }
&.ed-skin .ed-top { flex-wrap: wrap; }
&.ed-skin .ed-top > p { flex: 1 1 150px; }
&.ed-skin .ed-top > p ~ .ed-grow { display: none; }
@container editor (max-width: 899px) { & .ed-top:has(.ed-turns) > .ed-to-front span:not(.ic) { display: none; } }
& .ed-top > .btn[aria-pressed="true"] { background: var(--acc-soft); border-color: var(--acc-line); color: var(--acc-text); }

/* beside it: how it moves, and what a person says about it */
& .ed-beside { min-width: 0; min-height: 0; display: flex; flex-direction: column; gap: 12px; }
& .ed-preview { flex: none; padding: 0; overflow: hidden; }
& .ed-stage-place { position: relative; height: var(--stage-high); }
& .ed-stage { position: absolute; inset: 0; }
& .ed-stage.ed-away { visibility: hidden; }
& .ed-cover { position: absolute; inset: 0; display: grid; place-items: center; padding: 20px; text-align: center; color: var(--muted); background: radial-gradient(120px 30px at 50% 84%, var(--floor), transparent 70%), var(--stage); }
& .ed-cover span { max-width: 24ch; }
& .ed-plays { display: flex; flex-wrap: wrap; align-items: center; gap: 2px; padding: 6px 8px; border-top: 1px solid var(--line); }
& .ed-plays .btn { gap: 6px; padding: 0 10px 0 8px; border-color: transparent; background: none; font-size: 12.5px; }
& .ed-plays .btn:not([aria-disabled]):hover { background: var(--hover); }
& .ed-plays .btn[aria-pressed="true"] { background: var(--acc-soft); border-color: var(--acc-line); }
& .ed-plays .btn[aria-disabled] { border-color: transparent; }
& .ed-grounds { padding: 0; background: none; }
& .ed-grounds button.on { background: none; box-shadow: none; }
& .ed-grounds button { width: calc(var(--ctl) - 4px); min-height: var(--ctl); padding: 0; display: grid; place-items: center; }
& .ed-ground { width: 18px; height: 18px; border-radius: 50%; box-shadow: inset 0 0 0 1px var(--line-2); }
& .ed-ground.light { background: #EEF1F5; } & .ed-ground.dark { background: #1C1F23; }
& .ed-ground.checkered { background: ${checks('#C3C9D1', '#FFF')} 50% / 9px 9px; }
& .ed-grounds .on .ed-ground { box-shadow: inset 0 0 0 1px var(--line-2), 0 0 0 2px var(--card), 0 0 0 3.5px var(--acc); }
& .ed-preview > .ed-words { padding: 8px 14px 10px; border-top: 1px solid var(--line); }
& .ed-preview > .ed-words:has(.ed-does) { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 4px 10px; padding: 5px 6px 6px 12px; }
& .ed-preview > .ed-words[hidden] { display: none; }
/* what was colored and isn't in its animations yet: the sentence and its button. (Three lines of it are no higher than the place there is, see .ed-placed.) */
& .ed-preview > .ed-words:has(.ed-carries, .ed-carried) { display: flex; flex-wrap: nowrap; align-items: center; gap: 10px; padding: 0 6px 0 12px; }
& .ed-carries, & .ed-carried { flex: 1; min-width: 0; line-height: 15px; }
& .ed-carry, & .ed-see { flex: none; max-width: 100%; }
& .ed-carry .btn { min-width: 0; } & .ed-carry .btn > span { min-width: 0; overflow: hidden; text-overflow: ellipsis; }
& .ed-words { transition: opacity .12s; }
&.ed-drawing .ed-words { opacity: 0; transition-delay: .25s; }

& .ed-tabbed { min-height: 0; display: flex; flex-direction: column; padding: 0; overflow: hidden; }
& .ed-tabs { flex: none; display: flex; padding: 0 8px; border-bottom: 1px solid var(--line); }
& .ed-tab { flex: 1 1 0; min-width: 0; display: flex; align-items: center; justify-content: center; gap: 7px; height: calc(var(--ctl) + 4px); padding: 2px 8px 0; border: 0; border-radius: 9px 9px 0 0; background: none; color: var(--muted); font-size: 13px; font-weight: 600; box-shadow: inset 0 -2px 0 transparent; }
& .ed-tab:hover { color: var(--ink); }
& .ed-tab[aria-selected="true"] { color: var(--acc-text); box-shadow: inset 0 -2px 0 var(--acc); }
& .ed-tab:focus-visible { outline-offset: -3px; }
& .ed-tab .ic svg { width: 15px; height: 15px; }
& .ed-about { --apart: 12px; flex: 0 1 auto; min-height: 0; overflow: auto; display: grid; align-content: start; gap: var(--apart); padding: 14px 16px; scrollbar-width: thin; scrollbar-color: var(--line-2) transparent; }
& .ed-about h2, & .ed-chooser h2 { font-size: 13.5px; font-weight: 650; }
& .ed-about .seg button { flex: 1 1 auto; padding-inline: 6px; }
/* what is known of its eyes, arms, legs and what dangles: a line each, one of them open */
& .ed-knows { display: grid; gap: 2px; margin-inline: -8px; }
& .ed-known { border-radius: 10px; }
& .ed-known.open { background: var(--well); padding-bottom: 8px; }
& .ed-known-head { width: 100%; min-height: var(--ctl); display: flex; align-items: center; gap: 8px; padding: 2px 8px; border: 0; border-radius: 10px; background: none; color: var(--ink); font-size: 13px; text-align: start; }
& .ed-known-head:hover { background: var(--hover); }
& .ed-known-head small { flex: 1; text-align: end; color: var(--muted); font-size: 12.5px; }
& .ed-known-head .ic { flex: none; color: var(--muted); }
& .ed-known-head .ic svg { width: 12px; height: 12px; }
& .ed-known.open > .ed-known-head .ic { transform: scaleY(-1); }
& .ed-known > .ed-words { padding: 0 8px 4px; color: var(--muted); }
& .ed-known.open > .ed-words { padding-top: 6px; }
& .ed-known-does { display: grid; gap: 6px; padding: 2px 8px 0; }
& .ed-known-ways, & .ed-ready, & .ed-does { display: flex; flex-wrap: wrap; align-items: center; gap: 5px; }
& .ed-known-ways .btn, & .ed-does .btn { height: var(--ctl); padding: 0 8px; font-size: 12.5px; }
& .ed-known .btn[aria-pressed="true"], & .ed-does .btn[aria-pressed="true"], & .ed-kindof[aria-pressed="true"] { background: var(--acc-soft); border-color: var(--acc-line); color: var(--acc-text); }
& .ed-ready { gap: 2px; }
& .ed-ready .ed-label { margin-inline-end: 6px; }
& .ed-kindof svg { width: 20px; height: 20px; }
& .ed-tint { margin-inline-start: auto; }
& .ed-both { padding-bottom: 4px; }
/* its animations: the same lines, one for each moment, and in the open one a tile for each move */
& .ed-moves { gap: 2px; padding: 8px; }
& .ed-moves .ed-known { min-width: 0; }
& .ed-moves .ed-known-head { min-height: calc(var(--ctl) + 2px); }
& .ed-moves .ed-known-head > span:first-child { flex: none; }
& .ed-moves .ed-known-head small { min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
& .ed-moves .ed-known > .ed-words { padding-top: 0; color: var(--ink-2); }
& .ed-tiles { display: grid; grid-template-columns: repeat(auto-fill, minmax(88px, 1fr)); gap: 6px; padding: 4px 8px 0; }
& .ed-tile { position: relative; min-width: 0; display: flex; flex-direction: column; padding: 0; border: 0; border-radius: 10px; background: var(--card); color: var(--ink-2); box-shadow: 0 0 0 1px var(--line); text-align: center; }
& .ed-tile:hover { color: var(--ink); box-shadow: 0 0 0 1px var(--dim); }
& .ed-film { flex: none; height: 64px; display: flex; justify-content: center; overflow: hidden; border-radius: 10px 10px 0 0; background: var(--stage); }
& .ed-film canvas { flex: none; width: 128px; height: 64px; opacity: 0; transition: opacity .12s; image-rendering: pixelated; }
& .ed-film canvas.ed-drawn { opacity: 1; }
& .ed-called { flex: 1; min-height: 34px; display: grid; align-content: center; gap: 1px; padding: 3px 3px 5px; }
& .ed-tile b { font-size: 12px; line-height: 1.2; font-weight: 500; overflow-wrap: anywhere; text-wrap: balance;
  hyphens: auto; -webkit-hyphens: auto; hyphenate-limit-chars: 13 6 5; -webkit-hyphenate-limit-before: 8; -webkit-hyphenate-limit-after: 5; }   /* (only a word that would fill a line by itself) */
& .ed-tile small { font-size: 11px; line-height: 1.2; color: var(--muted); text-wrap: balance; }
& .ed-tile i { position: absolute; top: 5px; inset-inline-end: 5px; width: 16px; height: 16px; display: grid; place-items: center; border-radius: 5px; background: var(--card); color: transparent; box-shadow: inset 0 0 0 1.5px var(--dim); }
& .ed-tile i svg { width: 11px; height: 11px; }
& .ed-tile.on { color: var(--acc-text); background: var(--acc-soft); box-shadow: 0 0 0 2px var(--acc); }
& .ed-tile.on b { font-weight: 650; }
& .ed-tile.on i { background: var(--acc); color: var(--acc-ink); box-shadow: none; }
& .ed-tile.ed-stays i { display: none; }
& .ed-tile.ed-gray { background: none; color: var(--muted); }
& .ed-tile.ed-gray canvas.ed-drawn { opacity: .35; filter: grayscale(1); }
& .ed-tile.ed-gray small { color: var(--acc-text); font-weight: 600; }
& .ed-tile.ed-gray i { display: none; }
& .ed-tile.ed-waits { box-shadow: none; outline: 1.5px dashed var(--dim); outline-offset: -1px; }
& .ed-tile:focus-visible { outline: 2px solid var(--acc); outline-offset: 3px; }
& .ed-names .ed-film { display: none; }   /* (nothing is drawn yet, or this browser makes no pictures) */
& .ed-names .ed-called { min-height: 44px; padding-inline: 8px; }
& .ed-names .ed-tile:not(.ed-stays, .ed-gray):has(i) .ed-called { padding-inline-end: 25px; }
& .ed-more { grid-column: 1 / -1; justify-self: start; }
/* those somebody drew for it: a line each, its picture beside what can be done with it. The way to one more is over all rows, and in the open one under them */
& .ed-make { display: grid; gap: 5px; justify-items: start; }
& .ed-moves > .ed-make { justify-items: stretch; padding: 2px 2px 7px; text-align: center; }
& .ed-moves > .ed-make .btn { justify-content: center; }
& .ed-moves > .ed-make .btn:not([aria-disabled]) .ic { color: var(--acc-text); }
& .ed-owns { display: grid; grid-template-columns: repeat(auto-fill, minmax(min(230px, 100%), 1fr)); gap: 6px; padding: 4px 8px 0; }
& .ed-owns[hidden] { display: none; }
& .ed-owns + .ed-tiles { padding-top: 8px; }
& .ed-owns > .ed-make { grid-column: 1 / -1; }
& .ed-own { display: grid; grid-template: minmax(0, 1fr) auto / 72px minmax(0, 1fr); }
& .ed-own > .ed-tile { grid-area: 1 / 1 / -1 / -1; flex-direction: row; text-align: start; }
& .ed-own .ed-film { width: 72px; height: auto; min-height: 66px; display: flex; align-items: center; border-radius: 0; border-start-start-radius: 10px; border-end-start-radius: 10px; }
& .ed-own .ed-film canvas { opacity: 1; }
& .ed-own .ed-called { min-width: 0; align-content: start; padding: 7px 9px calc(var(--ctl) + 10px); }
& .ed-own > .ed-tile:has(i) .ed-called { padding-inline-end: 26px; }
& .ed-own .ed-does { grid-area: 2 / 2; z-index: 1; padding: 0 6px 6px; pointer-events: none; }
& .ed-own .ed-does .btn { pointer-events: auto; }
& .ed-mood { grid-column: 1 / -1; padding-top: 4px; color: var(--muted); font-size: 12px; font-weight: 600; }
& .ed-switch .labeled { display: flex; min-height: var(--ctl); color: var(--ink); }
& .ed-switch .labeled-text { line-height: 1.3; }
& .ed-switch small, & .ed-fast small { display: block; font-size: 12px; color: var(--muted); }
& .ed-about .note { margin: 0; }
& .ed-choices { display: grid; gap: 4px; }
& .ed-choice { display: flex; align-items: center; gap: 10px; min-height: calc(var(--ctl) + 2px); padding: 4px 12px; border: 0; border-radius: 10px; background: var(--well); color: var(--ink-2); font-size: 13px; text-align: start; }
& .ed-choice:hover { color: var(--ink); }
& .ed-choice i { flex: none; width: 14px; height: 14px; border-radius: 50%; box-shadow: inset 0 0 0 1.5px var(--dim); }
& .ed-choice.on { color: var(--ink); font-weight: 600; background: var(--acc-soft); box-shadow: 0 0 0 1px var(--acc-line); }
& .ed-choice.on i { box-shadow: inset 0 0 0 4px var(--acc); }

/* choosing a color, in the panel's place */
& .ed-chooser { flex: 0 1 430px; min-height: 0; display: flex; flex-direction: column; gap: 10px; padding: 12px 14px 0; overflow: hidden; }
& .ed-chooser-head { flex: none; display: flex; align-items: center; gap: 6px; }
& .ed-chooser-head > div { flex: 1; min-width: 0; padding-inline-start: 4px; }
& .ed-chooser-head .hint { font-size: 12px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
& .ed-now { flex: none; width: 26px; height: 26px; border-radius: 50%; box-shadow: inset 0 0 0 1px var(--swatch-ring); }
& .ed-shades { position: relative; flex: 1 1 60px; min-height: 60px; border-radius: 9px; cursor: crosshair; touch-action: none; direction: ltr;
  background: linear-gradient(to top, #000, transparent), linear-gradient(to right, #fff, transparent), var(--hue); box-shadow: inset 0 0 0 1px var(--swatch-ring); }
& .ed-chooser-row { flex: none; display: flex; align-items: center; gap: 12px; }
& .ed-chooser > :last-child { padding-bottom: 12px; }
& .ed-hues { position: relative; flex: 1; min-width: 0; height: 18px; border-radius: 9px; cursor: pointer; touch-action: none; direction: ltr;
  background: linear-gradient(to right, #f00, #ff0 16.7%, #0f0 33.3%, #0ff 50%, #00f 66.7%, #f0f 83.3%, #f00); }
& .ed-dot { position: absolute; width: 20px; height: 20px; margin: -10px 0 0 -10px; border-radius: 50%; border: 3px solid #fff; box-shadow: 0 0 0 1px rgba(12, 24, 38, .45), 0 2px 5px rgba(12, 24, 38, .3); pointer-events: none; }
& .ed-hues .ed-dot { top: 50%; }
& .ed-code { width: 86px; flex: none; height: var(--ctl); font-variant-numeric: tabular-nums; }
/* the colors at hand, by whose they are */
& .ed-hand { flex: 0 1 auto; min-height: 60px; max-height: calc(6 * var(--ctl) + 18px); display: grid; grid-template-columns: minmax(0, 1fr); align-content: start; margin: 0 -14px; padding: 6px 14px 0; border-top: 1px solid var(--line); overflow: auto; scrollbar-width: thin; scrollbar-color: var(--line-2) transparent; }
& .ed-hand-of { display: grid; grid-template-columns: 78px minmax(0, 1fr); gap: 4px; }
& .ed-hand-of b { font-size: 12px; font-weight: 550; line-height: var(--ctl); color: var(--muted); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
& .ed-hand-of div { display: flex; flex-wrap: wrap; }
& .ed-hand .ed-color { width: 27px; }

/* the first question */
& .ed-start { grid-column: 1 / -1; min-height: 0; overflow: auto; display: grid; place-items: center; }
& .ed-start .card { width: min(640px, 100%); padding: 26px 28px 28px; display: grid; gap: 20px; }
& .ed-start h1 { font-size: 22px; font-weight: 700; letter-spacing: -.01em; text-align: center; }
& .ed-kinds { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 12px; }
& .ed-kind { display: grid; justify-items: center; align-content: start; gap: 10px; padding: 14px 8px 13px; border: 0; border-radius: 14px; background: var(--well); color: var(--ink); }
& .ed-kind:hover, & .ed-shape:hover { box-shadow: 0 0 0 1px var(--line-2); }
& .ed-kind.on { background: var(--acc-soft); box-shadow: 0 0 0 2px var(--acc); }
& .ed-kind-pic, & .ed-shape-pic { height: 92px; display: grid; grid-template: 100% / 100%; place-items: end center; }
& .ed-kind[data-kind="floats"] .ed-kind-pic, & .ed-shape[data-kind="floats"] .ed-shape-pic { place-items: center; }
& .ed-start .spr { max-width: 100%; max-height: 100%; object-fit: contain; }
& .ed-kind-words { display: grid; justify-items: center; gap: 2px; }
& .ed-kind b, & .ed-shape b { font-size: 14px; font-weight: 650; }
& .ed-kind small, & .ed-shape small { font-size: 12px; color: var(--muted); }
& .ed-kind:hover .spr, & .ed-kind.on .spr, & .ed-shape:hover .spr { animation: ed-hop .5s ease-out; }
@keyframes ed-hop { 35% { transform: translateY(-7px); } 70% { transform: translateY(0); } 85% { transform: translateY(-2px); } }
@media (prefers-reduced-motion: reduce) { & .ed-start .spr { animation: none !important; } & .ed-words { transition: none; } & .ed-color:hover i { transform: none; } & .ed-film canvas { transition: none; } }
/* what to start with: an empty grid with its sizes, and the shapes */
& .ed-with { display: grid; gap: 10px; }
& .ed-with h2 { font-size: 13px; font-weight: 600; color: var(--muted); text-align: center; }
& .ed-shapes { display: flex; flex-wrap: wrap; justify-content: center; gap: 10px; }
& .ed-shape { width: 94px; display: grid; justify-items: center; align-content: space-between; gap: 8px; padding: 12px 4px 11px; border: 0; border-radius: 14px; background: var(--well); color: var(--ink); }
& .ed-shape .ed-shape-pic { width: 100%; height: 84px; }
& .ed-empty { display: grid; justify-items: center; border-radius: 14px; background: var(--well); padding-bottom: 8px; }
& .ed-empty .ed-shape { width: 100%; padding: 12px 8px 6px; gap: 6px; background: none; }
& .ed-empty .ed-shape-pic { height: 54px; }
& .ed-empty .seg button { min-width: 32px; padding-inline: 6px; }
& .ed-sizes { padding: 0 8px; }
/* (as many squares as it will have) */
& .ed-blank { width: 54px; height: 54px; border-radius: 2px; box-shadow: 0 0 0 1px var(--line-2); background: ${checks('color-mix(in srgb, var(--ink-2) 16%, var(--card))', 'var(--card)')} 0 0 / calc(200% / var(--n)) calc(200% / var(--n)); }

/* an animation's editor. The page it begins on lies over the rest, which is there already */
&.ed-play .ed-start { position: absolute; inset: 44px 0 0; z-index: 4; padding: 12px; background: var(--page); border-radius: 18px 18px 0 0; box-shadow: inset 0 1px 0 var(--line); }
@media (pointer: coarse) { &.ed-play .ed-start { top: 52px; } }
&.ed-to-begin .ed-body > :not(.ed-start) { visibility: hidden; }
& .ed-play-start .card { width: min(780px, 100%); gap: 18px; }
& .ed-begin-head { display: flex; flex-wrap: wrap; justify-content: center; gap: 10px 16px; }
& .ed-begin-foot { display: flex; flex-wrap: wrap; align-items: center; justify-content: center; gap: 8px 14px; text-align: center; }
& .ed-moments { display: flex; flex-wrap: wrap; gap: 4px; min-width: 0; }
& .ed-begin-head .ed-moments { justify-content: center; }
& .ed-moments .ed-choice { padding: 4px 11px; font-size: 12.5px; line-height: 1.2; }
& .ed-choice.ed-cant { background: none; color: var(--dim); box-shadow: inset 0 0 0 1px var(--line); }
& .ed-begins { display: flex; flex-wrap: wrap; justify-content: center; gap: 12px; }
& .ed-begin { flex: 1 1 128px; max-width: 200px; display: grid; justify-items: center; align-content: end; gap: 8px; padding: 14px 8px 9px; border: 0; border-radius: 14px; background: var(--well); color: var(--ink); }
& .ed-begin:hover { box-shadow: 0 0 0 1px var(--line-2); background: var(--acc-soft); }
& .ed-begin-pic { display: grid; place-items: end center; }
& .ed-begin-pic canvas { display: block; image-rendering: pixelated; }
& .ed-begin b { font-size: 14px; font-weight: 650; }
& .ed-begin small { font-size: 12px; color: var(--muted); }
/* the line over the row, and the row: it goes on to the side, never the page */
& .ed-row-line { display: flex; flex-wrap: wrap; align-items: center; gap: 4px 6px; min-height: var(--ctl); margin-bottom: 4px; }
& .ed-row-line > p { flex: 1 1 100px; min-width: 0; line-height: 1.25; }
& .ed-row-line > .ed-grow { flex: 1 1 0; }
& .ed-pictures { --pic: 52px; position: relative; display: flex; gap: 4px; padding: 2px; overflow-x: auto; scrollbar-width: thin; scrollbar-color: var(--line-2) transparent; }
& .ed-picture { position: relative; flex: none; min-width: 62px; display: grid; justify-items: center; gap: 3px; padding: 5px 6px 4px; border: 0; border-radius: 11px; background: var(--well); color: var(--ink-2); touch-action: pan-x; user-select: none; -webkit-user-select: none; }
& .ed-picture:hover { background: var(--hover); color: var(--ink); }
& .ed-picture[aria-pressed="true"] { background: var(--acc-soft); color: var(--acc-text); box-shadow: 0 0 0 2px var(--acc); }
& .ed-picture.ed-on::after { content: ""; position: absolute; inset: auto 12px 1px; height: 3px; border-radius: 2px; background: var(--acc); }   /* it's on beside the grid now */
& .ed-picture:focus-visible { outline-offset: -4px; }
& .ed-picture-pic { height: var(--pic); display: grid; place-items: end center; }
& .ed-picture-pic canvas { display: block; image-rendering: pixelated; pointer-events: none; }
& .ed-picture-of { display: flex; align-items: baseline; gap: 5px; white-space: nowrap; }
& .ed-picture b { font-size: 11.5px; font-weight: 650; }
& .ed-picture small { font-size: 11px; color: var(--muted); }
& .ed-picture.ed-dragged { z-index: 2; opacity: .9; cursor: grabbing; box-shadow: var(--shadow-pop), 0 0 0 1px var(--line-2); background: var(--popover); }
& .ed-drop { position: absolute; z-index: 3; top: 3px; bottom: 3px; width: 3px; border-radius: 2px; background: var(--acc); }
& .ed-drop[hidden], & .ed-row-end[hidden] { display: none; }
& .ed-row-end { flex: none; align-self: center; padding: 0 8px; color: var(--muted); font-size: 12px; white-space: nowrap; }
& .ed-row-end.ed-alone { flex: 0 1 auto; min-width: 0; white-space: normal; }
& .ed-offer { border-color: var(--acc-line); background: var(--acc-soft); color: var(--acc-text); }
& .ed-top > .ed-offer { flex: 0 1 auto; min-width: 0; }
& .ed-brief { display: none; overflow: hidden; text-overflow: ellipsis; }
&.ed-play .ed-top > p { flex: 1 1 0; }
&.ed-play .ed-top > p ~ .ed-grow { display: none; }
& .ed-top > .ed-larger { flex: 0 1 auto; min-width: 0; }
& .ed-larger > span:not(.ic) { min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
/* what is one for all of its pictures */
/* (not a grid: where a scroll bar takes room, WebKit leaves a grid's rows as high as they were without it, though now something in
   them needs a second line) */
& .ed-play-card .ed-about { display: block; }
& .ed-play-card .ed-about > * + * { margin-top: var(--apart); }
& .ed-when > * + *, & .ed-play-more > * + * { margin-top: 6px; }
/* (two rows, whether there are four or five: of five the first row has three) */
& .ed-when .ed-moments { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); }
& .ed-when .ed-moments > * { min-width: 0; padding-inline: 7px; overflow-wrap: anywhere; }
& .ed-fast, & .ed-times { display: flex; align-items: center; gap: 2px; min-height: var(--ctl); font-size: 13px; }
& .ed-fast .ed-label { flex: 1; font-size: 13px; color: var(--ink); }
& .ed-fast .seg { flex: none; }
& .ed-fast { flex-wrap: wrap; }   /* (the speeds go under it where they don't fit beside it) */
& .ed-times > span { flex: 1; }
& .ed-play-more > .btn { display: flex; width: fit-content; }
/* (where there is little room: a button whose picture says enough, a shorter offer, and the row alone says which one is open) */
@container editor (max-width: 1099px) { & .ed-short > span:not(.ic) { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); white-space: nowrap; } & .ed-short { padding: 0 9px; } }
@container editor (min-width: 700px) and (max-width: 1099px) { & .ed-row-line > .ed-label { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); white-space: nowrap; } }
@container editor (min-width: 700px) and (max-width: 899px) { & .ed-add > span:not(.ic) { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); white-space: nowrap; } & .ed-add { padding: 0 9px; } }
@container editor (max-width: 979px) { & .ed-top .ed-full, & .ed-top .ed-offer .ic { display: none; } & .ed-top .ed-brief { display: inline; } & .ed-top > .ed-offer { padding: 0 10px; } }
@container editor (min-width: 700px) and (max-width: 759px) { & .ed-top:has(.ed-offer) { gap: 4px; } }
@container editor (max-width: 759px) { & .ed-larger > .ic { display: none; } & .ed-larger { padding: 0 10px; } & .ed-top:has(.ed-larger) { flex-wrap: nowrap; gap: 6px; } }
@container editor (min-height: 740px) and (min-width: 900px) { & .ed-pictures { --pic: 64px; } }
@container editor (min-height: 704px) and (min-width: 980px) { & .ed-play-start .card { width: min(940px, 100%); } & .ed-begin { max-width: 230px; } }
@container editor (max-height: 560px) { & .ed-pictures { --pic: 38px; } & .ed-picture { min-width: 56px; padding: 3px 5px 2px; gap: 1px; } }

/* a lower window, then a small one */
@container editor (max-height: 730px) { & .ed-body { --stage-high: 200px; } }
@container editor (min-width: 700px) and ((max-width: 899px) or (max-height: 560px)) {
  & .ed-body { --beside: 320px; --stage-high: 130px; gap: 10px; padding: 8px 10px 8px 6px; }
  & .ed-beside { gap: 8px; }
  & .ed-tool { width: calc(var(--ctl) + 4px); height: calc(var(--ctl) + 4px); }
  & .ed-work { gap: 8px; }
  & .ed-top { gap: 7px; }
  & .ed-colors { flex-wrap: nowrap; height: var(--ctl); scrollbar-width: none; }
  & .ed-gap { align-self: center; width: 1px; height: 18px; margin: 0 6px; background: var(--line-2); }
  & .ed-colors { padding-inline-end: 34px; -webkit-mask-image: linear-gradient(to right, #000 calc(100% - 36px), transparent); mask-image: linear-gradient(to right, #000 calc(100% - 36px), transparent); }
  &:dir(rtl) .ed-colors { -webkit-mask-image: linear-gradient(to left, #000 calc(100% - 36px), transparent); mask-image: linear-gradient(to left, #000 calc(100% - 36px), transparent); }
  & .ed-plus { position: sticky; inset-inline-start: 0; z-index: 1; background: var(--page); border-radius: 0; }
  & .ed-asks > .seg, & .ed-asks > .ed-count { display: none; }
  & .ed-palette { padding: 2px 0 0; }
  & .ed-plays { padding: 1px 6px; } & .ed-plays .btn { gap: 5px; padding: 0 7px 0 5px; }
  & .ed-tabs { padding: 0 6px; } & .ed-tab { height: var(--ctl); }
  & .ed-about { --apart: 6px; padding: 8px 12px; }
  & .ed-moves { gap: 0; padding: 6px; }
  & .ed-knows { gap: 0; }
  & .ed-choices { gap: 2px; } & .ed-choice { min-height: var(--ctl); }
  & .ed-about .note { gap: 5px; padding: 6px 12px 8px; }
  & .ed-top > .ed-label, & .ed-chosen ~ .ed-count { display: none; }   /* (its size is among the tools, too) */
  /* mixing beside what is at hand */
  & .ed-chooser { display: grid; grid-template: auto minmax(40px, 1fr) auto auto / minmax(0, 1fr) minmax(0, 1.15fr); gap: 7px 12px; padding: 8px 12px 0; }
  & .ed-chooser-head { grid-column: 1 / -1; }
  & .ed-shades { grid-column: 1; min-height: 0; }
  & .ed-chooser-row { grid-column: 1; display: grid; gap: 7px; }
  & .ed-code { width: 100%; }
  & .ed-hand { grid-area: 2 / 2 / -1 / 3; min-height: 0; max-height: none; margin: 0 -12px 0 0; padding: 0 8px 0 10px; border: 0; border-inline-start: 1px solid var(--line); }
  & .ed-hand-of { display: block; } & .ed-hand-of b { display: block; line-height: 18px; }
  & .ed-start .card { padding: 14px 20px 18px; gap: 12px; }
  & .ed-start .ed-kind-pic { height: 64px; }
  & .ed-kind { padding: 10px 8px; gap: 8px; }
}
@container editor (max-width: 759px) and (min-width: 700px) { & .ed-arrows ~ .ed-count { display: none; } }
/* too low for the smallest squares of a large grid: its column scrolls */
@container editor (min-width: 700px) and (max-height: 455px) { & .ed-body { --stage-high: 100px; } & .ed-work { margin: -4px; padding: 4px; overflow: auto; } }
/* what is under the preview keeps enough room to be used, also in wide letters: before that, the preview gets lower. The animations show the way to one's own and a whole line */
@container editor (min-width: 700px) {
  & .ed-beside > * { flex-shrink: 9999; }
  & .ed-beside > .ed-preview { flex: 0 1 auto; min-height: 0; display: flex; flex-direction: column; }
  & .ed-preview > * { flex: none; }
  & .ed-preview > .ed-stage-place { flex: 0 1 var(--stage-high); min-height: 70px; }
  & .ed-tabbed { min-height: 131px; }
  /* (a companion with animations of its own always has the place for the line about them, or the tabs below it would move when it comes and goes) */
  & .ed-preview > .ed-placed { min-height: calc(var(--ctl) + 14px); }
  & .ed-preview > .ed-placed:empty { border-color: transparent; }
}
@container editor (min-width: 700px) and (min-height: 456px) { &.ed-animated .ed-tabbed { min-height: 220px; } }
/* narrow: one under the other */
@container editor (max-width: 699px) {
  & .ed-bar { gap: 4px; padding: 0 8px 0 4px; }
  & .ed-back span:not(.ic) { display: none; }
  & .ed-state { flex: none; }   /* (the name makes room for it) */
  & .ed-state:not(.ed-bad) .ed-state-words { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); }
  & .ed-body { --stage-high: 112px; display: flex; flex-direction: column; gap: 10px; padding: 10px 12px 24px; overflow: auto; }
  & .ed-body > * { flex: none; }
  & .ed-work, & .ed-beside { display: contents; }
  & .ed-preview { order: 1; position: relative; }
  & .ed-plays { flex-wrap: nowrap; }   /* (what stays on top of the page has one height, however wide its letters are) */
  & .ed-plays .btn { flex: 0 1 auto; min-width: 0; }
  & .ed-plays .btn > span:not(.ic) { min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  & .ed-preview > .ed-words { position: absolute; top: 8px; inset-inline: 8px; padding: 6px 10px; border: 0; border-radius: 9px; background: var(--popover); box-shadow: 0 0 0 1px var(--line-2); }   /* (over it, so that what is below stays where it is) */
  & .ed-preview > .ed-placed:empty { display: none; }
  & .ed-preview > .ed-words:has(.ed-carries, .ed-carried) { width: fit-content; max-width: calc(100% - 16px); margin-inline: auto; padding: 6px 10px; }
  & .ed-preview > .ed-words:has(.ed-carries) { padding: 0; border-radius: 10px; box-shadow: none; }
  & .ed-carries, & .ed-left { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); white-space: nowrap; }   /* (a screen reader still says it) */
  & .ed-carry .ed-full, & .ed-see { display: none; } & .ed-carry .ed-brief { display: inline; }
  & .ed-top { order: 2; flex-wrap: wrap; }
  & .ed-asks > .seg, & .ed-asks > .ed-count, & .ed-asks > .ed-grow, & .ed-top > .ed-label, & .ed-top > p ~ .ed-grow, & .ed-chosen ~ .ed-count { display: none; }
  & .ed-top > p { flex: 1 1 0; min-width: 0; line-height: 1.25; }   /* (beside the views, in two lines if need be) */
  & .ed-asks > p { flex: 0 1 auto; }
  & .ed-grid { order: 3; flex: none; height: min((100cqw - 56px) * var(--rows, 1) / var(--cols, 1) + 16px, 520px, max(304px, 100cqh - 296px - 2 * var(--ctl))); margin: 0 8px; }
  & .ed-rail { order: 4; flex-direction: row; justify-content: center; flex-wrap: wrap; gap: 4px; }
  & .ed-line { width: 1px; height: 22px; margin: 0 5px; }
  & .ed-palette { order: 5; padding: 0; }
  & .ed-colors { height: auto; }
  & .ed-under { order: 7; }
  & .ed-tabbed, & .ed-chooser { order: 6; flex: none; overflow: visible; }
  &.ed-play .ed-under { order: 3; }   /* (the row belongs to the grid) */
  & .ed-row-line > p { flex-basis: 180px; }
  & .ed-top:has(.ed-offer) { flex-wrap: nowrap; gap: 6px; }   /* (what is offered never moves the grid) */
  & .ed-about { overflow: visible; }
  & .ed-shades { flex: none; height: 104px; min-height: 0; }
  & .ed-hand { flex: none; max-height: 86px; }
  & .ed-start { order: 1; place-items: start stretch; overflow: visible; }
  & .ed-start .card { padding: 14px; gap: 14px; }
  & .ed-kind-pic { height: 72px; }
  /* the empty grid in a row of its own, over the shapes */
  & .ed-shape { width: 84px; padding-inline: 2px; }
  & .ed-empty { flex: 1 0 100%; grid-template-columns: auto auto; justify-content: center; align-items: center; gap: 4px 14px; padding: 8px; }
  & .ed-empty .ed-shape { width: auto; grid-auto-flow: column; align-items: center; align-content: center; gap: 12px; padding: 4px 8px; }
  & .ed-empty .ed-shape-pic { width: auto; height: 48px; } & .ed-blank { width: 48px; height: 48px; }
  & .ed-sizes { padding: 0; }
}
@container editor (max-width: 399px) { & .ed-plays .btn > .ic { display: none; } & .ed-plays .btn { padding: 0 9px; } }
/* the first question in a low window */
@container editor (max-height: 455px) {
  & .ed-start .card { padding: 12px 14px; gap: 10px; }
  & .ed-kind { padding: 8px 8px 9px; gap: 6px; }
  & .ed-kind-pic { height: 64px; }
}
/* and wide enough: the shapes beside the kinds of body */
@container editor (min-width: 700px) and (max-height: 455px) {
  & .ed-start .card { width: 100%; grid-template-columns: 170px minmax(0, 1fr); gap: 10px 14px; }
  & .ed-start h1 { grid-column: 1 / -1; font-size: 18px; }
  /* The moments need the width of the card. Only the body shapes use the side column. */
  & .ed-play-start .card { grid-template-columns: minmax(0, 1fr); gap: 6px; padding-block: 8px; }
  & .ed-begin-head { align-items: center; }
  & .ed-begin-head .ed-moments { flex: 1 1 0; }
  & .ed-begin-head .seg { flex: none; }
  & .ed-begin-head .ed-choice { padding-inline: 7px; }
  & .ed-begin { padding-block: 6px; gap: 4px; }
  & .ed-kinds { grid-template-columns: none; gap: 8px; }
  & .ed-kind { grid-template-columns: 48px 1fr; align-content: center; align-items: center; padding: 8px 10px; }
  & .ed-start .ed-kind-pic { height: 48px; }
  & .ed-kind-words { justify-items: start; justify-self: start; text-align: start; }
  & .ed-with { align-content: center; }
  & .ed-shapes { gap: 8px; } & .ed-shape { width: 70px; } & .ed-shape .ed-shape-pic { height: 66px; } & .ed-empty .ed-shape-pic { height: 40px; } & .ed-blank { width: 40px; height: 40px; }
}
/* while its animations are open the preview stays on top, so that a click on one is seen; the whole grid still fits below it */
@container editor (max-width: 699px) and (min-height: 520px) {
  &.ed-animated .ed-body { scroll-padding-top: calc(var(--stage-high) + var(--ctl) + 13px); }
  &.ed-animated .ed-preview { position: sticky; top: -10px; z-index: 3; }
}
/* the preview, and under it the line with the views, stay on top when the whole grid fits below them */
@container editor (max-width: 699px) and (min-height: 640px) {
  & .ed-body, &.ed-animated .ed-body { --stage-high: 140px; --over: calc(var(--stage-high) + var(--ctl) + 13px); scroll-padding-top: calc(var(--over) + 2 * var(--ctl) + 36px); }   /* (that line can be two) */
  & .ed-preview { position: sticky; top: -10px; z-index: 3; }
  & .ed-top { position: sticky; top: calc(var(--over) - 10px); z-index: 2; margin: -10px -12px; padding: 10px 12px; background: var(--page); }
}
`;
export const EDITOR_CSS = rules.replace(/&/g, '.companion-editor');
