// The editor lays itself out by its own size. Three columns from 700 pixels on, below that everything
// under one another. The preview stays on top there when there is room for the whole grid under it.
import { EDITOR_VALUES } from '../../ui/menu/css/look.js';
import { CONTROLS } from './controls.js';

// The sky, with a dot in the middle of every empty square: what is drawn covers it.
const DOT = 'color-mix(in srgb, var(--stage-ink) 34%, var(--stage))';
const dots = size => `radial-gradient(circle, ${DOT} max(1.2px, ${size} * .06), transparent calc(max(1.2px, ${size} * .06) + .6px)) 0 0 / ${size} ${size}, var(--stage)`;
// Four whole quarters: a repeating gradient can give triangles in Firefox.
export const checks = (a, b) => `conic-gradient(${a} 0deg 90deg, ${b} 90deg 180deg, ${a} 180deg 270deg, ${b} 270deg 360deg)`;
const chooser = String.raw`
/* choosing a color, in the panel's place */
& .ed-chooser { flex: 0 1 430px; min-height: 0; display: flex; flex-direction: column; gap: 10px; padding: 12px 14px 0; overflow: hidden; }
& .ed-chooser-head { flex: none; display: flex; align-items: center; gap: 6px; }
& .ed-chooser-head > div { flex: 1; min-width: 0; padding-inline-start: 4px; }
& .ed-chooser-head .hint { font-size: var(--text-small); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
& .ed-now { flex: none; width: 26px; height: 26px; }
& .ed-shades { position: relative; flex: 1 1 60px; min-height: 60px; cursor: crosshair; touch-action: none; direction: ltr;
  background: linear-gradient(to top, var(--shade-end), transparent), linear-gradient(to right, var(--tint-end), transparent), var(--hue); box-shadow: inset 0 0 0 2px var(--dot-edge); }
& .ed-chooser-row { flex: none; display: flex; align-items: center; gap: 12px; }
& .ed-chooser > :last-child { padding-bottom: 12px; }
& .ed-hues { position: relative; flex: 1; min-width: 0; height: 24px; margin-block: -3px; cursor: pointer; touch-action: none; direction: ltr;
  background: var(--spectrum) center / 100% 18px no-repeat; }
& .ed-dot { position: absolute; width: 20px; height: 20px; margin: -10px 0 0 -10px; border: 2px solid var(--tint-end); box-shadow: 0 0 0 2px var(--shade-end); pointer-events: none; }
& .ed-hues .ed-dot { top: 50%; }
& .ed-code { width: 86px; flex: none; height: var(--ctl); font-variant-numeric: tabular-nums; }
`;
export const CHOOSER_CSS = `.own-color { ${EDITOR_VALUES} --ctl: var(--control-high); display: flex; flex-direction: column; height: 254px; }
.own-color .ed-chooser { scroll-margin: 8px 0 32px; }
.own-color .ed-small { width: var(--ctl); height: var(--ctl); display: grid; place-items: center; }
.own-color h2 { font-size: var(--text-bar); margin: 0; }
${chooser.replaceAll('&', '.own-color')}`;

const rules = String.raw`
${CONTROLS}
& { --ctl: var(--control-high); --beside: 340px; container: editor / size; position: relative; height: 100%; min-height: 0; display: flex; flex-direction: column; overflow: hidden; outline: 0;
  background: var(--ground); color: var(--ink); text-align: start; font: var(--text-bar)/1.45 var(--font); }
@media (pointer: coarse) { & { --ctl: var(--row-high); } & input:is([type="text"], [type="search"]) { font-size: var(--text-input); } }
&[hidden] { display: none; }
& h1, & h2, & p { margin: 0; }
& .ed-grow { flex: 1; }
& .ed-label { color: var(--ink-3); font-size: var(--text-detail); white-space: nowrap; }
& .ed-hint { color: var(--ink-3); font-size: var(--text-detail); line-height: 1.3; min-width: 0; }
& .ed-hint.ed-look { color: var(--ink); font-weight: var(--bold); }
& .ed-words { font-size: var(--text-detail); line-height: 1.35; color: var(--ink-2); min-width: 0; }
& .ed-small { flex: none; width: var(--ctl); height: var(--ctl); display: grid; place-items: center; color: var(--ink-2); }
& .ed-small:where(:hover) { --fill: var(--field-hover); color: var(--ink); }

/* the bar: out, its name, undo, whether the draft is kept, done */
& .ed-bar { flex: none; height: 44px; display: flex; align-items: center; gap: 8px; padding: 0 12px 0 8px; }
@media (pointer: coarse) { & .ed-bar { height: 52px; } }
& [dir="rtl"] .ed-back .ic, &:dir(rtl) .ed-back .ic { transform: scaleX(-1); }
/* (the name gives way before a word beside it is cut) */
& .ed-name { flex: 0 9999 240px; min-width: 60px; height: var(--ctl); --fill: var(--sheet); text-overflow: ellipsis; }
& .ed-name::placeholder { color: var(--ink-3); opacity: 1; font-style: italic; font-weight: normal; }
& .ed-undo { flex: none; display: flex; gap: 2px; }
& .ed-state { display: inline-flex; align-items: center; gap: 6px; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; color: var(--ink-3); font-size: var(--text-detail); }
& .ed-state:has(.ic) { margin-inline: -2px; }   /* a sixteen-point tick in the place of twelve */
& .ed-state.ed-bad { color: var(--ink); font-weight: var(--bold); }
& .ed-use { flex: none; margin-inline-start: 6px; }

& .ed-body { --stage-high: 220px; flex: 1; min-height: 0; display: grid; grid-template-columns: calc(var(--ctl) + 8px) minmax(0, 1fr) var(--beside); gap: 12px; padding: 12px 14px 14px 10px;
  background: var(--sheet); }

/* the tools */
& .ed-rail { display: flex; flex-direction: column; align-items: center; gap: 4px; }
& .ed-tool { flex: none; width: calc(var(--ctl) + 6px); height: calc(var(--ctl) + 6px); display: grid; place-items: center; color: var(--ink-2); }
& .ed-tool:where(:hover) { --fill: var(--field-hover); color: var(--ink); }
& .ed-line { flex: none; width: 22px; height: 1px; margin: 5px 0; background: var(--rule-on-ground); }

/* the grid between the line of choices and the colors. Its paper is neither white nor very dark, so that both show on it. */
& .ed-work { min-width: 0; min-height: 0; display: flex; flex-direction: column; gap: 10px; }
& .ed-top { flex: none; min-height: calc(var(--ctl) + 2px); display: flex; align-items: center; gap: 10px; }
& .ed-top .seg { flex: none; }
& .ed-top.ed-suggest { flex-wrap: wrap; }
& .ed-suggestion { flex: 1 1 235px; min-width: 0; display: flex; align-items: center; gap: 7px; }
& .ed-suggestion > p { margin: 0; }
& .ed-suggestion > button { flex: none; }
& .ed-count { flex: none; height: var(--ctl); padding: 0 9px; color: var(--ink-3); font-size: var(--text-small); font-variant-numeric: tabular-nums; white-space: nowrap; direction: ltr; }
& .ed-count:where(:hover) { --fill: var(--hover); color: var(--ink); }
& .ed-tips button { padding: 0; width: calc(var(--ctl) + 2px); display: grid; place-items: center; }
& .ed-tip { display: block; background: currentColor; }
& .ed-tip.t1 { width: 4px; height: 4px; } & .ed-tip.t2 { width: 8px; height: 8px; } & .ed-tip.t3 { width: 12px; height: 12px; }
& .ed-arrows { display: flex; gap: 2px; direction: ltr; }
& .ed-chosen { display: flex; gap: 2px; min-width: 0; }
& .ed-chosen .ed-small { flex: 0 1 var(--ctl); min-width: 24px; }
& .ed-grid { position: relative; flex: 1; min-height: calc(var(--rows, 1) * 6px + 16px); }   /* (6: the smallest square, LEAST in canvas.js) */
& .ed-place { position: absolute; inset: 8px; }   /* (room for the frame around the paper) */
& .ed-paper, & .ed-over { position: absolute; }
& .ed-over { pointer-events: none; }
& .ed-paper { touch-action: none; user-select: none; -webkit-user-select: none; -webkit-touch-callout: none; cursor: crosshair; overflow: hidden;
  background: ${dots('var(--sq)')}; }
& .ed-paper:focus-visible { outline-offset: 4px; }
& .ed-paper.ed-locked { cursor: default; }
& .ed-squares { display: block; width: 100%; height: 100%; image-rendering: pixelated; }
/* The suggestion has a plain sky until it becomes a side of its own. */
&.ed-made .ed-paper { background: var(--stage); }
& .ed-paper > div { position: absolute; pointer-events: none; }
/* A line crossing the paint has two colors. Either half can fall on a square of its own color. */
& .ed-middle { top: 0; bottom: 0; width: 2px; margin-inline-start: -1px; background: repeating-linear-gradient(var(--set) 0 6px, var(--set-ink) 6px 12px); }
& .ed-outline { position: absolute; inset: 0; width: 100%; height: 100%; pointer-events: none; }
& .ed-outline path { fill: none; stroke: var(--stage); stroke-width: 4px; stroke-linecap: square; vector-effect: non-scaling-stroke; }
& .ed-outline path + path { stroke: var(--stage-ink); stroke-width: 2px; }
& .ed-hover { box-shadow: inset 0 0 0 2px var(--sheet), 0 0 0 2px var(--ink); }
& .ed-hover.ed-empties { background: color-mix(in srgb, var(--sheet) 55%, transparent); }
& .ed-frame { border: 2px dashed var(--ink); background: transparent; box-shadow: 0 0 0 2px var(--sheet), inset 0 0 0 2px var(--sheet); }
& .ed-cursor { border: 2px solid var(--ink); box-shadow: 0 0 0 2px var(--sheet), inset 0 0 0 2px var(--sheet); }
& .ed-mark:is(.auto, .painted, .added) { border: 2px solid var(--set); box-shadow: 0 0 0 2px var(--set-ink); }
/* What can be taken hold of on it. The pointer finds them itself (canvas.js). */
& .ed-marks { position: absolute; inset: 0; direction: ltr; }
& .ed-mark { position: absolute; pointer-events: none; outline: 0; }
& .ed-mark:is(.auto, .painted, .added).on { box-shadow: 0 0 0 2px var(--set-ink), inset 0 0 0 2px var(--set-ink); }
& .ed-mark:focus-visible { outline: 2px solid var(--focus); outline-offset: 4px; }
& .ed-mark b { position: absolute; inset-inline-start: -2px; bottom: 100%; margin-bottom: 4px; padding: 1px 6px; background: var(--set); color: var(--set-ink); font-size: var(--text-tiny); font-weight: var(--bold); line-height: 14px; white-space: nowrap; }
& .ed-mark b:empty { display: none; }
& .ed-mark.low b { bottom: auto; top: 100%; margin: 4px 0 0; }
& .ed-mark i { display: none; position: absolute; width: 8px; height: 8px; margin: -5px; background: var(--set-ink); box-shadow: 0 0 0 2px var(--set); }
& .ed-mark.on.sizes i, & .ed-mark.head i { display: block; }
& .ed-mark i:nth-of-type(1) { inset-inline-start: 0; top: 0; } & .ed-mark i:nth-of-type(2) { inset-inline-end: 0; top: 0; }
& .ed-mark i:nth-of-type(3) { inset-inline-start: 0; bottom: 0; } & .ed-mark i:nth-of-type(4) { inset-inline-end: 0; bottom: 0; }
& .ed-mark.turn::before { content: ""; position: absolute; inset: -6px auto auto -6px; width: 12px; height: 12px; background: var(--set-ink); box-shadow: 0 0 0 2px var(--set), 0 0 0 4px var(--set-ink); }
& .ed-mark.turn.on::before { background: var(--set); }
& .ed-mark.head::before { content: ""; position: absolute; inset: -1px 0; background: var(--set); box-shadow: 0 0 0 2px var(--set-ink); }
& .ed-mark.head i:nth-of-type(n + 3) { display: none; }
& .ed-mark-x { position: absolute; z-index: 1; width: 20px; height: 20px; margin: -10px 0 0 -10px; display: grid; place-items: center; pointer-events: auto; --fill: var(--pop); --frame: var(--ink); color: var(--ink); }
& .ed-mark-x::before { content: ""; position: absolute; inset: -6px; }
& .ed-mark-x:hover { --fill: var(--field-hover); }
& .ed-said { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); white-space: nowrap; }

/* the size, at the grid's edges */
& .ed-edges { position: absolute; inset: 0; direction: ltr; }
& .ed-edge { position: absolute; display: flex; gap: 1px; pointer-events: auto; background: var(--pop); box-shadow: var(--pop-shadow); }
& .ed-edge button { width: var(--ctl); height: var(--ctl); display: grid; place-items: center; color: var(--ink-2); }
& .ed-edge button:hover { --fill: var(--hover); color: var(--ink); }
& .ed-edge[data-at="left"], & .ed-edge[data-at="right"] { flex-direction: column; top: 50%; transform: translateY(-50%); }
& .ed-edge[data-at="top"], & .ed-edge[data-at="bottom"] { left: 50%; transform: translateX(-50%); }
& .ed-edge[data-at="left"] { inset-inline-start: 6px; } & .ed-edge[data-at="right"] { inset-inline-end: 6px; } & .ed-edge[data-at="top"] { top: 6px; } & .ed-edge[data-at="bottom"] { bottom: 6px; }
& .ed-goes { position: absolute; opacity: .8; background: repeating-linear-gradient(135deg, var(--ink) 0 4px, var(--sheet) 4px 8px); }

/* the colors */
& .ed-palette { flex: none; display: grid; gap: 4px; padding: 6px 0 0; }
& .ed-colors { display: flex; flex-wrap: wrap; align-content: start; height: calc(2 * var(--ctl)); box-sizing: content-box; margin-block: -2px; padding: 2px; overflow: auto; scrollbar-width: thin; scrollbar-color: var(--rule-on-ground) transparent; }
& .ed-color { flex: none; width: var(--ctl); height: var(--ctl); display: grid; place-items: center; }
& .ed-color i, & .ed-ground, & .ed-now { width: 22px; height: 22px; box-shadow: inset 0 0 0 2px var(--dot-edge); }
& .ed-color:hover i { outline: 2px solid var(--ink-2); }
& .ed-color.on i, & .ed-grounds .on .ed-ground { outline: 2px solid var(--ring); outline-offset: 2px; }
& :is(.ed-color, .ed-picture, .ed-pose):focus-visible { outline-offset: 0; }
& .ed-plus { color: var(--ink-2); }
& .ed-plus .ic { width: 22px; height: 22px; --fill: var(--field); --under: var(--key-edge); }
& .ed-plus:hover .ic { --fill: var(--field-hover); }
& .ed-gap { flex: none; width: 100%; height: 0; }   /* (a new line; where there is only one, a thin one between them) */
& .ed-palette { position: relative; }
& .ed-palette > .ed-words { position: absolute; inset-inline: 0; bottom: calc(100% + 2px); z-index: 2; width: fit-content; margin-inline: auto; padding: 7px 13px; background: var(--pop); box-shadow: var(--pop-shadow); color: var(--ink); }

& .ed-under { flex: none; min-width: 0; }
& .ed-under:empty { display: none; }

/* a skin's editor: what lights up on the grid, and the companion's other poses under it */
& .ed-glow { position: absolute; inset: 0; width: 100%; height: 100%; overflow: visible; }
& .ed-glow path { fill: none; vector-effect: non-scaling-stroke; stroke-linecap: square; }
& .ed-glow .ed-glow-area { opacity: .7; }
& .ed-glow .ed-glow-under { stroke: var(--set-ink); stroke-width: 6px; }
& .ed-glow .ed-glow-line { stroke: var(--set); stroke-width: 2px; }
& .ed-under h2 { font-weight: var(--bold); margin-bottom: 4px; }
/* (all colors of a companion, and those to start with under them) */
@container editor (min-width: 900px) and (min-height: 561px) {
  &.ed-skin .ed-colors { height: calc(3 * var(--ctl)); }
}
& .ed-poses { --pose: 52px; display: flex; gap: 4px; padding: 2px; overflow-x: auto; scrollbar-width: thin; scrollbar-color: var(--rule-on-ground) transparent; }
& .ed-pose-card { flex: none; display: flex; align-items: center; }
& .ed-pose-card[data-state="unsure"], & .ed-pose-card[data-state="plain"] { padding-inline-end: 8px; --fill: var(--field); }
& .ed-pose-card small { color: var(--ink-3); font-size: var(--text-small); }
& .ed-pose { min-width: 68px; display: grid; justify-items: center; gap: 3px; padding: 5px 6px 4px; color: var(--ink-2); }
& .ed-pose:hover { --fill: var(--hover); color: var(--ink); }
& .ed-pose-pic { height: var(--pose); display: grid; place-items: end center; }
& .ed-pose-pic canvas { display: block; image-rendering: pixelated; }
& .ed-pose b { font-size: var(--text-caption); font-weight: var(--bold); white-space: nowrap; }
& .ed-todo::after { content: ""; display: inline-block; width: 8px; height: 8px; margin-inline-start: 6px; background: var(--set); }
& .ed-turns { flex: none; display: flex; align-items: center; direction: ltr; }
& .ed-top > .btn { flex: none; }
&.ed-skin .ed-top { flex-wrap: wrap; }
&.ed-skin .ed-top > p { flex: 1 1 150px; }
&.ed-skin .ed-top > p ~ .ed-grow { display: none; }
@container editor (max-width: 899px) { & .ed-top:has(.ed-turns) > .ed-to-front span:not(.ic) { display: none; } }

/* a hat's editor: the hats to begin with, the head under the grid and the hat's own colors beside it */
& .ed-starts { flex: none; min-width: 0; display: flex; gap: 4px; }
& .ed-starts .ed-begin { flex: 1 1 0; min-width: 0; max-width: none; padding: 5px 4px 6px; }
& .ed-starts .ed-begin:hover { --fill: var(--field-hover); }
& .ed-starts .ed-begin.on { --frame: var(--ring); --under: var(--frame); }
& .ed-starts canvas { display: block; max-width: 100%; object-fit: contain; image-rendering: pixelated; }
&:not(.ed-first) .ed-starts b { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); white-space: nowrap; }
& .ed-hues-own { display: flex; flex-wrap: wrap; gap: 6px; }
& .ed-hue { flex: none; width: 48px; height: 48px; padding: 6px; }
& .ed-hue i { display: block; width: 100%; height: 100%; box-shadow: inset 0 0 0 2px var(--dot-edge); }
& .ed-hue:hover i { outline: 2px solid var(--ink-2); }
& .ed-hue.on i { outline: 3px solid var(--ring); outline-offset: 2px; }
& .ed-hat-head { position: absolute; inset-inline: 0; bottom: 0; background: var(--sheet); pointer-events: auto; }
& .ed-hat-head canvas { display: block; width: 100%; height: 100%; opacity: .42; image-rendering: pixelated; }
&.ed-picking .ed-hat-head { pointer-events: none; }
& .ed-hat-middle { position: absolute; top: 0; left: 50%; width: 2px; translate: -1px; background: repeating-linear-gradient(var(--ink) 0 2px, transparent 2px 8px); opacity: .3; }
& .ed-on-others { flex: none; }
& .ed-others { display: grid; grid-template-columns: repeat(auto-fill, minmax(96px, 1fr)); gap: 6px; }
& .ed-other { display: grid; justify-items: center; align-items: end; padding: 6px 2px 5px; }
& .ed-other canvas { display: block; max-width: 100%; image-rendering: pixelated; }
& .ed-whose { flex: 0 1 auto; display: grid; grid-template-columns: auto minmax(0, auto); justify-content: start; align-items: center; margin-inline-start: 10px; font-size: var(--text-mid); white-space: nowrap; }
& .ed-whose .labeled { min-height: var(--ctl); }
/* (in two lines where there is no room for one. A long name ends in "…", so that the button at the end never has to make room: the title has all of it.) */
& .ed-only { display: -webkit-box; -webkit-box-orient: vertical; -webkit-line-clamp: 2; overflow: hidden; margin-inline-start: 10px; color: var(--ink-2); line-height: 1.2; white-space: normal; overflow-wrap: break-word; }
&.ed-hat-maker .ed-use .btn { height: auto; min-height: var(--ctl); line-height: 1.2; white-space: normal; overflow-wrap: anywhere; }
& .ed-work > .ed-go-on { place-self: center; } & .ed-work > .ed-go-on[hidden] { display: none; }
&.ed-hat-maker .ed-body { --beside: 340px; }
&.ed-first :is(.ed-bar:not(:has(.ed-back)), .ed-bar > :not(.ed-back), .ed-rail, .ed-top, .ed-grid, .ed-palette, .ed-under, .ed-hues-own) { display: none; }
@container editor (min-width: 700px) {
  /* (one line, in which the words of who it's for give way the most, then the name, and that the draft is kept only when those can't any
     more. The button has room for a long name in two lines. With the widest letters it takes three, and the bar grows with it.) */
  &.ed-hat-maker .ed-bar { height: auto; min-height: calc(var(--ctl) + 12px); }
  &.ed-hat-maker .ed-use { max-width: 34cqw; }
  &.ed-hat-maker .ed-bar:not(:has(.ed-bad)) > :is(.ed-name, .ed-whose) { flex-shrink: 9999; }
  &.ed-hat-maker .ed-work { display: grid; grid-template: "starts starts" auto "top top" auto "grid hues" minmax(0, 1fr) "colors colors" auto / minmax(0, 1fr) 48px; gap: 10px 6px; }
  & .ed-starts { grid-area: starts; } &.ed-hat-maker .ed-top { grid-area: top; } &.ed-hat-maker .ed-grid { grid-area: grid; } &.ed-hat-maker .ed-palette { grid-area: colors; }
  & .ed-hues-own { grid-area: hues; flex-direction: column; flex-wrap: nowrap; padding-top: 8px; overflow: auto; scrollbar-width: none; }
  &.ed-first .ed-body { grid-template-columns: minmax(0, 1fr) var(--beside); padding-inline-start: 14px; }
  &.ed-first .ed-work { display: grid; grid-template: minmax(0, 1fr) / minmax(0, 1fr); margin: -4px; padding: 4px; overflow: auto; }   /* (in a low window) */
  &.ed-first .ed-work:has(> .ed-go-on:not([hidden])) { grid-template-rows: auto minmax(0, 1fr); }
  &.ed-first .ed-starts { grid-area: auto; display: grid; grid-template-columns: repeat(auto-fit, minmax(176px, 1fr)); align-content: start; gap: 12px; }
  &.ed-first .ed-starts .ed-begin { padding: 14px 8px 12px; }
}
@container editor (min-width: 700px) and (max-width: 899px) {
  &.ed-hat-maker .ed-body { --beside: 280px; }
  &.ed-hat-maker .ed-name { flex: 0 1 120px; }
  &.ed-hat-maker :is(.ed-back span:not(.ic), .ed-state:not(.ed-bad) .ed-state-words) { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); }
  &.ed-hat-maker .ed-chooser-head .hint { white-space: normal; }
}

/* beside it: how it moves, and what a person says about it */
& .ed-beside { min-width: 0; min-height: 0; display: flex; flex-direction: column; gap: 12px; }
& .ed-preview { background: var(--sheet); flex: none; padding: 0; overflow: hidden; }
& .ed-stage-place { position: relative; height: var(--stage-high); clip-path: var(--steps); }
& .ed-stage { position: absolute; inset: 0; }
& .ed-stage.ed-away { visibility: hidden; }
& .ed-cover { position: absolute; inset: 0; display: grid; place-items: center; padding: 20px; text-align: center; color: var(--ink-2); background: var(--squares); }
& .ed-cover span { max-width: 24ch; }
& .ed-plays { display: flex; flex-wrap: wrap; align-items: center; gap: 2px; padding: 7px 8px 6px; }
& .ed-plays .btn { gap: 6px; padding: 0 11px 0 9px; font-size: var(--text-detail); }
& .ed-plays .btn:not([aria-pressed="true"]) { --fill: transparent; --under: transparent; }
& .ed-plays .btn:not([aria-pressed="true"], [aria-disabled]):hover { --fill: var(--hover); }
& .ed-grounds { padding: 0; }
& .ed-grounds button.on { --fill: transparent; --under: transparent; }
& .ed-grounds button { width: calc(var(--ctl) - 4px); min-height: var(--ctl); padding: 0; display: grid; place-items: center; }
& .ed-ground { width: 18px; height: 18px; }
& .ed-ground.light { background: var(--preview-light); } & .ed-ground.dark { background: var(--preview-dark); }
& .ed-ground.checkered { background: ${checks('var(--preview-check)', 'var(--preview-paper)')} 50% / 8px 8px; }
& .ed-preview > .ed-words { padding: 8px 14px 10px; border-top: 1px solid var(--rule); }
& .ed-preview > .ed-words:has(.ed-does) { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 4px 10px; padding: 5px 6px 6px 12px; }
& .ed-preview > .ed-words[hidden] { display: none; }
/* what was colored and isn't in its animations yet: the sentence and its button. (Three lines of it are no higher than the place there is, see .ed-placed.) */
& .ed-preview > .ed-words:has(.ed-carries, .ed-carried) { display: flex; flex-wrap: nowrap; align-items: center; gap: 10px; padding: 0 6px 0 12px; }
& .ed-carries, & .ed-carried { flex: 1; min-width: 0; line-height: 15px; }
& .ed-carry, & .ed-see { flex: none; max-width: 100%; }
& .ed-carry .btn { min-width: 0; } & .ed-carry .btn > span { min-width: 0; overflow: hidden; text-overflow: ellipsis; }
& .ed-words { transition: opacity var(--quick); }
/* how the companion does it by itself (itself.js): the way to it is under the preview, and what it opens lies over all of that card. Its stage is as
   high as the preview, and its last row is where the button was. All of its moves have the whole column (.ed-all, below), and where one begins it
   has the page */
& .ed-under-plays { padding: 0 8px 8px; }
& .ed-under-plays:empty { display: none; }
& .ed-under-plays .btn { width: 100%; justify-content: center; }
& .ed-itself { display: flex; flex-direction: column; background: var(--sheet); overflow: hidden; outline: 0; }
& .ed-preview > .ed-itself { position: absolute; inset: 0; z-index: 3; }
& .ed-preview > [inert] { visibility: hidden; }
& .ed-itself-views { flex: 1; min-height: 0; position: relative; container: itself / size; }
& .ed-itself-views > * { position: absolute; inset: 0; display: flex; flex-direction: column; }
& .ed-itself-views > [inert] { visibility: hidden; }
& .ed-itself h2 { flex: none; padding: 9px 12px 3px; font-size: var(--text-mid); font-weight: var(--bold); }
/* (all of them: a small group has only as much room as it needs, so another one fits beside it) */
& .ed-itself-all { display: flex; flex-wrap: wrap; gap: 8px 6px; padding: 0 8px; }
& .ed-itself-all > section { flex: 0 0 calc((100% + 6px) * var(--n) / 3 - 6px); min-width: 0; }   /* (--n: how many stand side by side in it, three at most) */
& .ed-itself .ed-tiles { grid-template-columns: repeat(3, minmax(0, 1fr)); }
& .ed-itself-all .ed-tiles { grid-template-columns: repeat(var(--n), minmax(0, 1fr)); padding: 0; }
& .ed-itself h3 { margin: 0; padding: 2px 4px 3px; color: var(--ink-3); font-size: var(--text-small); font-weight: 500; }
& .ed-itself-moves { flex: 1; min-height: 0; margin-bottom: 5px; overflow: hidden auto; padding: 4px 0; }   /* (what is cut off below stays clear of the buttons) */
& .ed-itself-moves > p { padding: 4px 12px; }
/* (a still picture is always whole pixels of the screen. In a lower tile there is less sky over it, and less floor) */
& .ed-itself { --one: 58px; --film: var(--one); --sunk: 0px; --called: 32px; --line: calc(var(--ctl) + 13px); }
& .ed-itself .ed-film { position: relative; display: block; align-self: center; width: min(100%, var(--one) * 236 / 116); height: var(--film); }
& .ed-still { position: absolute; bottom: calc(-1 * var(--sunk)); left: 50%; translate: -50% 0; height: var(--one); width: calc(var(--one) * 236 / 116); background: 0 0 / auto 100% no-repeat; background-position-x: calc(var(--at) * -1 * var(--one) * 236 / 116); image-rendering: pixelated; }
& .ed-itself .ed-called { min-height: var(--called); }
& .ed-itself .ed-tile:not(:has(.ed-film)) { --fill: var(--field); }   /* (one without a picture is its name on a plate) */
& .ed-itself .ed-tile:not(:has(.ed-film)):hover { --fill: var(--field-hover); }
& .ed-itself-stage { flex: 1; min-height: 0; position: relative; overflow: hidden; clip-path: var(--steps); background: linear-gradient(var(--floor) 0 0) 0 100% / 100% var(--floor-high) no-repeat, var(--clouds), var(--stage); }
& .ed-itself-spot { position: absolute; inset: 0; }
& .ed-itself-instead { --one: 116px; position: absolute; inset: 0; z-index: 2; display: grid; place-items: center; background: var(--plate); color: var(--plate-ink); text-align: center; }
& .ed-itself-instead .ed-still { bottom: calc(50% - var(--one) / 2); }
& .ed-itself-line { flex: none; position: relative; z-index: 3; display: flex; align-items: center; justify-content: space-between; gap: 8px; min-height: var(--line); padding: 0 8px 0 12px; line-height: 1.25; }
& .ed-itself-line > div { min-width: 0; overflow-wrap: anywhere; }
& .ed-itself-line b { font-weight: var(--bold); }
& .ed-itself-foot { flex: none; display: flex; align-items: center; gap: 6px; padding: 0 8px 8px; }
& .ed-itself-foot[hidden] { display: none; }
& .ed-itself .btn { padding: 0 11px; font-size: var(--text-detail); }
/* (the page: what is seen of it is as high as it has to be, with its button under it, or goes down to the edge of the window. All of the page scrolls the list) */
& .ed-start > .ed-itself { --side: max(12px, 50% - 390px); --over: clamp(6px, 4cqh, 26px); position: absolute; inset: 0; }
& .ed-start .ed-itself-views { flex: 0 1 auto; display: flex; flex-direction: column; container: none; }
& .ed-start .ed-itself-views > :not([inert]) { position: static; flex: 0 1 auto; min-height: 0; }
& .ed-start .ed-itself h2 { padding: var(--over) 12px calc(var(--over) / 2); font-size: var(--text-question); font-weight: var(--heavy); letter-spacing: -.01em; line-height: 1.2; text-align: center; }
& .ed-start .ed-itself-moves { flex: 0 1 auto; margin: 0; padding-inline: var(--side); }
& .ed-start .ed-all .ed-itself-moves { padding-bottom: 16px; }
& .ed-start .ed-itself-move { padding: var(--over) var(--side) 0; }
& .ed-start .ed-itself-stage { flex: 0 1 460px; }
& .ed-start .ed-itself-foot { justify-content: center; padding: 6px var(--side) 12px; }
& .ed-start .ed-itself-views:has(> .ed-itself-list[inert]) + .ed-itself-foot { justify-content: flex-start; padding-top: 0; }
& .ed-start .ed-itself-foot > .ed-grow { display: none; }
&.ed-drawing .ed-words { opacity: 0; transition-delay: var(--hint-wait); }

& .ed-tabbed { min-height: 0; display: flex; flex-direction: column; padding: 0; }
& .ed-tabs { flex: none; display: flex; padding: 0 8px; border-bottom: 1px solid var(--rule); }
& .ed-tab { flex: 1 1 0; min-width: 0; display: flex; align-items: center; justify-content: center; gap: 7px; height: calc(var(--ctl) + 4px); padding: 2px 8px 0; color: var(--ink-3); font-size: var(--text-mid); font-weight: var(--bold); }
& .ed-tab:where(:hover) { --fill: var(--hover); color: var(--ink); }
& .ed-about { --apart: 12px; flex: 0 1 auto; min-height: 0; overflow: auto; scrollbar-gutter: stable; display: grid; align-content: start; gap: var(--apart); padding: 14px 16px; scrollbar-width: thin; scrollbar-color: var(--rule-on-ground) transparent; }
& .ed-about h2, & .ed-chooser h2 { font-size: var(--text-bar); font-weight: var(--bold); }
& .ed-about .seg button { flex: 1 1 auto; padding-inline: 6px; }
/* what is known of its eyes, arms, legs and what dangles: a line each, one of them open */
& .ed-knows { display: grid; gap: 2px; margin-inline: -8px; }
& .ed-known.open { --fill: var(--ground); padding-bottom: 8px; }
& .ed-known-head { width: 100%; min-height: var(--ctl); display: flex; align-items: center; gap: 8px; padding: 2px 8px; color: var(--ink); font-size: var(--text-mid); text-align: start; }
& .ed-known-head:hover { --fill: var(--hover); }
& .ed-known-head small { flex: 1; text-align: end; color: var(--ink-3); font-size: var(--text-detail); }
& .ed-known-head .ic { flex: none; color: var(--ink-3); }
& .ed-known.open > .ed-known-head .ic { transform: scaleY(-1); }
& .ed-known > .ed-words { padding: 0 8px 4px; color: var(--ink-3); }
& .ed-known.open > .ed-words { padding-top: 6px; }
& .ed-known-does { display: grid; gap: 6px; padding: 2px 8px 0; }
& .ed-known-ways, & .ed-ready, & .ed-does { display: flex; flex-wrap: wrap; align-items: center; gap: 5px; }
& .ed-known-ways .btn, & .ed-does .btn { height: var(--ctl); padding: 0 9px; font-size: var(--text-detail); }
& .ed-ready { gap: 2px; }
& .ed-ready .ed-label { margin-inline-end: 6px; }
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
& .ed-tile { position: relative; min-width: 0; display: flex; flex-direction: column; --fill: var(--sheet); color: var(--ink-2); text-align: center; }
& .ed-tile:hover { color: var(--ink); --fill: var(--field-hover); }
& .ed-film { flex: none; height: 64px; display: flex; justify-content: center; overflow: hidden; clip-path: var(--steps); background: var(--plate); }
& .ed-film canvas { flex: none; width: 128px; height: 64px; opacity: 0; transition: opacity var(--quick); image-rendering: pixelated; }
& .ed-film canvas.ed-drawn { opacity: 1; }
& .ed-called { flex: 1; min-height: 34px; display: grid; align-content: center; gap: 1px; padding: 3px 3px 5px; }
& .ed-tile b { font-size: var(--text-small); line-height: 1.2; font-weight: 500; overflow-wrap: anywhere; text-wrap: balance;
  hyphens: auto; -webkit-hyphens: auto; hyphenate-limit-chars: 13 6 5; -webkit-hyphenate-limit-before: 8; -webkit-hyphenate-limit-after: 5; }   /* (only a word that would fill a line by itself) */
& .ed-tile small { font-size: var(--text-tiny); line-height: 1.2; color: var(--ink-3); text-wrap: balance; }
& .ed-tile i { position: absolute; top: 5px; inset-inline-end: 5px; width: 16px; height: 16px; display: grid; place-items: center; --fill: var(--sheet); --line: var(--ink); color: transparent; }
& .ed-tile.on .ed-film { clip-path: inset(4px); }
& .ed-tiles .ed-tile.on .ed-film { clip-path: inset(4px 4px 0); }   /* keep the floor above the name */
& .ed-tile.on i { --line: var(--ring); color: var(--ink); }
& .ed-tile.ed-stays i { display: none; }
& .ed-tile.ed-gray { --fill: transparent; --under: transparent; color: var(--ink-3); }
& .ed-tile.ed-gray canvas.ed-drawn { opacity: .35; filter: grayscale(1); }
& .ed-tile.ed-gray small { color: var(--ink); font-weight: var(--bold); }
& .ed-tile.ed-gray i { display: none; }
& .ed-tile.ed-waits { outline: 2px dashed var(--off); outline-offset: -2px; }
& .ed-tile:focus-visible { outline-color: var(--focus); outline-offset: var(--focus-gap); }
& .ed-names .ed-film { display: none; }   /* (nothing is drawn yet, or this browser makes no pictures) */
& .ed-names .ed-called { min-height: 44px; padding-inline: 8px; }
& .ed-names .ed-tile:not(.ed-stays, .ed-gray):has(i) .ed-called { padding-inline-end: 25px; }
& .ed-more { grid-column: 1 / -1; justify-self: start; }
/* those somebody drew for it: a line each, its picture beside what can be done with it. The way to one more is over all rows, and in the open one under them */
& .ed-make { display: grid; gap: 5px; justify-items: start; }
& .ed-moves > .ed-make { justify-items: stretch; padding: 2px 2px 7px; text-align: center; }
& .ed-moves > .ed-make .btn { justify-content: center; }
& .ed-moves > .ed-make .btn:not([aria-disabled]) .ic { color: var(--ink); }
& .ed-owns { display: grid; grid-template-columns: repeat(auto-fill, minmax(min(230px, 100%), 1fr)); gap: 6px; padding: 4px 8px 0; }
& .ed-owns[hidden] { display: none; }
& .ed-owns + .ed-tiles { padding-top: 8px; }
& .ed-owns > .ed-make { grid-column: 1 / -1; }
& .ed-own { display: grid; grid-template: minmax(0, 1fr) auto / 72px minmax(0, 1fr); }
& .ed-own > .ed-tile { grid-area: 1 / 1 / -1 / -1; flex-direction: row; text-align: start; }
& .ed-own .ed-film { width: 72px; height: auto; min-height: 66px; display: flex; align-items: center; }
& .ed-own .ed-film canvas { opacity: 1; }
& .ed-own .ed-called { min-width: 0; align-content: start; padding: 7px 9px calc(var(--ctl) + 10px); }
& .ed-own > .ed-tile:has(i) .ed-called { padding-inline-end: 26px; }
& .ed-own .ed-does { grid-area: 2 / 2; z-index: 1; padding: 0 6px 6px; pointer-events: none; }
& .ed-own .ed-does .btn { pointer-events: auto; }
& .ed-mood { grid-column: 1 / -1; padding-top: 4px; color: var(--ink-3); font-size: var(--text-small); font-weight: var(--bold); }
& .ed-switch .labeled { display: flex; min-height: var(--ctl); color: var(--ink); }
& .ed-switch .labeled-text { line-height: 1.3; }
& .ed-switch small, & .ed-fast small { display: block; font-size: var(--text-small); color: var(--ink-3); }
& .ed-about .note { margin: 0; }
& .ed-choices { display: grid; gap: 4px; }
& .ed-choice { display: flex; align-items: center; gap: 10px; min-height: calc(var(--ctl) + 2px); padding: 4px 12px; --fill: var(--field); color: var(--ink-2); font-size: var(--text-mid); text-align: start; }
& .ed-choice:not(.on):hover { --fill: var(--field-hover); color: var(--ink); }
& .ed-choice i { flex: none; width: 14px; height: 14px; }
& .ed-choice.on i { --line: var(--set); --middle: var(--set); }

${chooser}
/* the colors at hand, by whose they are */
& .ed-hand { flex: 0 1 auto; min-height: 60px; max-height: calc(6 * var(--ctl) + 18px); display: grid; grid-template-columns: minmax(0, 1fr); align-content: start; margin: 0 -14px; padding: 6px 14px 0; border-top: 1px solid var(--rule); overflow: auto; scrollbar-width: thin; scrollbar-color: var(--rule-on-ground) transparent; }
& .ed-hand-of { display: grid; grid-template-columns: 78px minmax(0, 1fr); gap: 4px; }
& .ed-hand-of b { font-size: var(--text-small); font-weight: var(--bold); line-height: var(--ctl); color: var(--ink-3); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
& .ed-hand-of div { display: flex; flex-wrap: wrap; }
& .ed-hand .ed-color { width: 27px; }
@media (pointer: coarse) {
  & .ed-hues { height: var(--ctl); margin-block: 0; }
  & .ed-hand .ed-color { width: var(--ctl); }
}

/* the first question */
& .ed-start { grid-column: 1 / -1; min-height: 0; overflow: auto; display: grid; place-items: center; }
& .ed-start .card { width: min(820px, 100%); padding: 26px 28px 28px; display: grid; gap: 20px; }
& .ed-go-on { justify-self: center; }
& .ed-start h1 { font-size: var(--text-question); font-weight: var(--heavy); letter-spacing: -.01em; text-align: center; }
& :is(.ed-shape, .ed-begin) { --under: var(--key-edge); }
& :is(.ed-shape, .ed-begin):hover { --fill: var(--field-hover); }
& .ed-shape-pic { display: grid; grid-template: 100% / 100%; place-items: end center; }
& .ed-shape[data-kind="floats"] .ed-shape-pic { place-items: center; }
& .ed-start .spr { max-width: 100%; max-height: 100%; object-fit: contain; }
& .ed-shape b { font-size: var(--text); font-weight: var(--bold); }
& .ed-shape small { font-size: var(--text-small); color: var(--ink-3); }
& .ed-shape:hover .spr { animation: ed-hop var(--hop) ease-out; }
@keyframes ed-hop { 35% { transform: translateY(-6px); } 70% { transform: translateY(0); } 85% { transform: translateY(-2px); } }
/* an empty square with its sizes, the button for the templates and, once it's pressed, those */
& .ed-with { display: grid; gap: 10px; }
& .ed-with h2 { font-size: var(--text-mid); font-weight: var(--bold); color: var(--ink-3); text-align: center; }
& .ed-templates { justify-self: center; }
& .ed-templates[aria-expanded="true"] .ic { transform: scaleY(-1); }
/* (all in one row, unless the letters are large) */
& .ed-shapes { display: grid; grid-template-columns: repeat(auto-fit, minmax(5.4em, 1fr)); gap: 8px; }
& .ed-shapes[hidden] { display: none; }
& .ed-shape { display: grid; justify-items: center; align-content: space-between; gap: 8px; padding: 12px 4px 11px; --fill: var(--field); color: var(--ink); }
& .ed-shape .ed-shape-pic { width: 0; min-width: 100%; height: 72px; }       /* (its picture makes it no wider) */
& .ed-empty { justify-self: center; width: min(280px, 100%); display: grid; justify-items: center; --fill: var(--field); --under: var(--key-edge); padding-bottom: 8px; }
& .ed-empty .ed-shape { width: 100%; padding: 18px 8px 6px; gap: 10px; --under: var(--fill); }
& .ed-empty .ed-shape-pic { height: 96px; }
& .ed-empty .seg button { min-width: 32px; padding-inline: 6px; }
& .ed-sizes { padding: 0 8px; }
/* (as many squares as it will have) */
& .ed-blank { width: 96px; height: 96px; box-shadow: 0 0 0 2px var(--rule-on-ground); background: ${dots('calc(96px / var(--n))')}; }

/* What an animation or a companion begins with lies over the rest when that is there already */
&:is(.ed-play, .ed-to-begin) .ed-start { position: absolute; inset: 44px 0 0; z-index: 4; padding: 12px; background: var(--sheet); }
@media (pointer: coarse) { &:is(.ed-play, .ed-to-begin) .ed-start { top: 52px; } }
&.ed-to-begin .ed-body > :not(.ed-start) { visibility: hidden; }
& .ed-play-start .card { width: min(780px, 100%); gap: 18px; }
& .ed-begin-head { display: flex; flex-wrap: wrap; justify-content: center; gap: 10px 16px; }
& .ed-begin-foot { display: flex; flex-wrap: wrap; align-items: center; justify-content: center; gap: 8px 14px; text-align: center; }
/* (what it's for, with a button for another; the moments to choose from have a line of their own under that) */
& .ed-for { display: flex; flex-wrap: wrap; align-items: center; gap: 4px 10px; }
& .ed-for b { font-size: var(--text); font-weight: var(--bold); }
& .ed-for .btn[aria-expanded="true"] .ic { transform: scaleY(-1); }
& .ed-begin-head .ed-for { justify-content: center; }
& .ed-begin-head .ed-for ~ .ed-moments { order: 1; flex: 1 0 100%; }
& .ed-moments { display: flex; flex-wrap: wrap; gap: 4px; min-width: 0; }
& .ed-begin-head .ed-moments { justify-content: center; }
& .ed-moments .ed-choice { padding: 4px 11px; font-size: var(--text-detail); line-height: 1.2; }
& .ed-choice.ed-cant:not(.on) { --fill: transparent; --frame: var(--rule); color: var(--ink-3); }
& .ed-begins { display: flex; flex-wrap: wrap; justify-content: center; gap: 12px; }
& .ed-begin-some { display: grid; grid-auto-rows: max-content; gap: 8px; }   /* (max-content: see .tiles in ui/menu/css/parts.js) */
& .ed-begin-some[hidden], & .ed-begin-head[hidden] { display: none; }
& .ed-begin-part { display: flex; flex-wrap: wrap; align-items: center; justify-content: center; gap: 4px 12px; min-height: var(--ctl); }
& .ed-begin-part h2 { font-size: var(--text-head); font-weight: var(--bold); }
& .ed-begin { flex: 1 1 128px; max-width: 200px; display: grid; justify-items: center; align-content: end; gap: 6px; padding: 8px 8px 9px; --fill: var(--field); color: var(--ink); }
/* (many of them are all as large as each other, four in a row) */
& .ed-begins:has(> :nth-child(6)) > .ed-begin { flex: 0 0 max(128px, calc((100% - 36px) / 4)); }
& .ed-begin-pic { display: grid; place-items: end center; width: 100%; padding: 8px 4px 7px; background: linear-gradient(var(--floor) 0 0) 0 calc(100% - 5px) / 100% 2px no-repeat, var(--stage); clip-path: var(--steps); }
& .ed-begin-pic canvas { display: block; image-rendering: pixelated; }
& .ed-begin b { font-size: var(--text); font-weight: var(--bold); }
& .ed-begin small { font-size: var(--text-small); color: var(--ink-3); }
/* the line over the row, and the row: it goes on to the side, never the page */
& .ed-row-line { display: flex; flex-wrap: wrap; align-items: center; gap: 4px 6px; min-height: var(--ctl); margin-bottom: 4px; }
& .ed-row-line > p { flex: 1 1 100px; min-width: 0; line-height: 1.25; }
& .ed-row-line > .ed-grow { flex: 1 1 0; }
& .ed-pictures { --pic: 52px; position: relative; display: flex; gap: 4px; padding: 2px; overflow-x: auto; scrollbar-width: thin; scrollbar-color: var(--rule-on-ground) transparent; }
& .ed-picture { position: relative; flex: none; min-width: 62px; display: grid; justify-items: center; gap: 3px; padding: 5px 6px 4px; --fill: var(--field); color: var(--ink-2); touch-action: pan-x; user-select: none; -webkit-user-select: none; }
& .ed-picture:hover { --fill: var(--field-hover); color: var(--ink); }
& .ed-picture-pic { height: var(--pic); display: grid; place-items: end center; }
& .ed-picture-pic canvas { display: block; image-rendering: pixelated; pointer-events: none; }
& .ed-picture-of { display: flex; align-items: baseline; gap: 5px; white-space: nowrap; }
& .ed-picture b { font-size: var(--text-caption); font-weight: var(--bold); }
& .ed-picture small { font-size: var(--text-tiny); color: var(--ink-3); }
& .ed-picture.ed-dragged { z-index: 2; opacity: .9; cursor: grabbing; box-shadow: var(--pop-shadow); --fill: var(--pop); }
& .ed-drop { position: absolute; z-index: 3; top: 3px; bottom: 3px; width: 4px; background: var(--set); }
& .ed-drop[hidden], & .ed-row-end[hidden] { display: none; }
& .ed-row-end { flex: none; align-self: center; padding: 0 8px; color: var(--ink-3); font-size: var(--text-small); white-space: nowrap; }
& .ed-row-end.ed-alone { flex: 0 1 auto; min-width: 0; white-space: normal; }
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
/* (the chosen one's name can take two lines, as high as the button beside it: with the arrow keys the list under it stays where it is) */
& .ed-when .ed-for { flex-wrap: nowrap; }
& .ed-when .ed-for b { min-width: 0; line-height: calc(var(--ctl) / 2); }
/* Keep the same line breaks when a moment is chosen, even when the words just fit. */
& .ed-when .ed-moments { display: grid; grid-template-columns: repeat(2, minmax(0, auto)); }
& .ed-when .ed-moments > * { min-width: 0; padding-inline: 6px; font-size: var(--text-small); overflow-wrap: anywhere; }
@container editor (max-width: 399px) { & .ed-when .ed-moments > * { padding-inline: 2px; } }
& .ed-fast, & .ed-times { display: flex; align-items: center; gap: 2px; min-height: var(--ctl); font-size: var(--text-mid); }
& .ed-fast .ed-label { flex: 1; font-size: var(--text-mid); color: var(--ink); }
& .ed-fast .seg { flex: none; }
& .ed-paces { flex: none; display: inline-flex; align-items: center; max-width: 100%; }
/* a time that can be typed, beside the speeds */
& .ed-time { flex: none; display: inline-flex; align-items: center; gap: 4px; margin-inline-start: 4px; color: var(--ink-2); font-size: var(--text-small); }
& .ed-seconds { width: 58px; padding: 0 8px; font-variant-numeric: tabular-nums; }
& .ed-fast { flex-wrap: wrap; }   /* (the speeds go under it where they don't fit beside it) */
& .ed-times > span { flex: 1; }
& .ed-play-more > .btn { display: flex; width: fit-content; }
/* (where there is little room: a button whose picture says enough, a shorter offer, and the row alone says which one is open) */
@container editor (max-width: 1099px) { & .ed-short > span:not(.ic) { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); white-space: nowrap; } & .ed-short { padding: 0 10px; } }
@container editor (min-width: 700px) and (max-width: 1099px) { & .ed-row-line > .ed-label { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); white-space: nowrap; } }
@container editor (min-width: 700px) and (max-width: 1039px) { & .ed-row-line .ed-time { gap: 2px; margin-inline-start: 0; } & .ed-add > span:not(.ic) { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); white-space: nowrap; } & .ed-add { padding: 0 10px; } }
@container editor (max-width: 979px) { & .ed-top .ed-full, & .ed-top .ed-offer .ic { display: none; } & .ed-top .ed-brief { display: inline; } & .ed-top > .ed-offer { padding: 0 11px; } }
@container editor (min-width: 700px) and (max-width: 759px) { & .ed-top:has(.ed-offer) { gap: 4px; } }
@container editor (max-width: 759px) { & .ed-larger > .ic { display: none; } & .ed-larger { padding: 0 11px; } & .ed-top:has(.ed-larger) { flex-wrap: nowrap; gap: 6px; } }
@container editor (min-width: 700px) {
  & .ed-start > .ed-itself { --one: 116px; }
  /* (all of its moves lie over the whole column. What is under them stays in its place, out of reach. While a color is chosen there they keep to the card) */
  & .ed-beside:has(> .ed-preview > .ed-all):not(:has(> .ed-chooser)) { position: relative; }
  & .ed-beside:has(> .ed-preview > .ed-all):not(:has(> .ed-chooser)) > .ed-preview { position: static; overflow: visible; }
  & .ed-beside:has(> .ed-preview > .ed-all):not(:has(> .ed-chooser)) > :not(.ed-preview) { visibility: hidden; }
}
/* (where the preview's card is low the first few still fit: with less sky, and the button has just said what they are) */
@container editor (max-width: 899px) or (max-height: 560px) {
  & .ed-preview > .ed-itself { --film: 46px; --called: 30px; }
  & .ed-preview > .ed-itself h2 { position: absolute; width: 1px; height: 1px; padding: 0; overflow: hidden; clip-path: inset(50%); white-space: nowrap; }
  & .ed-preview > .ed-itself .ed-called { padding: 2px 3px 3px; }
}
/* (and where it's lower still, with names of two lines. All of them stay as large while one of them plays, so the list is where it was afterwards) */
@container itself (max-height: 182px) { & .ed-preview > .ed-itself .ed-itself-moves:not(:has(> .ed-itself-all)) { --film: 36px; --sunk: 5px; } }
@container itself (max-height: 162px) { & .ed-preview > .ed-itself .ed-itself-moves:not(:has(> .ed-itself-all)) { --film: 28px; } }
@container editor (min-height: 740px) and (min-width: 900px) { & .ed-pictures { --pic: 64px; } }
@container editor (min-height: 704px) and (min-width: 980px) { & .ed-play-start .card { width: min(940px, 100%); } & .ed-begin { max-width: 230px; } }
@container editor (max-height: 560px) { & .ed-pictures { --pic: 38px; } & .ed-picture { min-width: 56px; padding: 3px 5px 2px; gap: 1px; } }
/* (six of them stand side by side whatever the language calls how long one stays: its number is in the corner over that, and what is over the row takes one line) */
@container editor (min-width: 700px) and (max-width: 899px) {
  & .ed-row-line { gap: 4px 1px; } & .ed-row-line .seg button { padding-inline: 6px; } & .ed-row-line .seg button:lang(ru) { padding-inline: 2px; font-size: var(--text-small); }   /* (the longest words) */
  & .ed-row-line .ed-seconds { width: 40px; padding: 0 4px; } & .ed-row-line .ed-small { width: 24px; } & .ed-row-line .ed-add { padding: 0 7px; }
  & .ed-pictures { gap: 2px; } & .ed-picture { min-width: 54px; padding-inline: 3px; }
  & .ed-picture b { position: absolute; top: 3px; inset-inline-end: 4px; padding-inline: 2px; line-height: 14px; background: var(--fill); }
}

/* a lower window, then a small one */
@container editor (max-height: 730px) { & .ed-body { --stage-high: 200px; } }
@container editor (min-width: 700px) and ((max-width: 899px) or (max-height: 560px)) {
  & .ed-body { --beside: 320px; --stage-high: 130px; gap: 10px; padding: 8px 10px 8px 6px; }
  & .ed-beside { gap: 8px; }
  & .ed-tool { width: calc(var(--ctl) + 4px); height: calc(var(--ctl) + 4px); }
  & .ed-work { gap: 8px; }
  & .ed-top { gap: 7px; }
  & .ed-colors { flex-wrap: nowrap; height: var(--ctl); scrollbar-width: none; }
  & .ed-gap { align-self: center; width: 1px; height: 18px; margin: 0 6px; background: var(--rule-on-ground); }
  & .ed-colors { padding-inline-end: 34px; -webkit-mask-image: linear-gradient(to right, currentColor calc(100% - 36px), transparent); mask-image: linear-gradient(to right, currentColor calc(100% - 36px), transparent); }
  &:dir(rtl) .ed-colors { -webkit-mask-image: linear-gradient(to left, currentColor calc(100% - 36px), transparent); mask-image: linear-gradient(to left, currentColor calc(100% - 36px), transparent); }
  & .ed-plus { position: sticky; inset-inline-start: 0; z-index: 1; background: var(--sheet); }
  & .ed-asks > .seg, & .ed-asks > .ed-count { display: none; }
  & .ed-palette { padding: 2px 0 0; }
  & .ed-plays { padding: 2px 6px 1px; } & .ed-plays .btn { gap: 5px; padding: 0 8px 0 6px; }
  & .ed-preview > .ed-itself { --line: calc(var(--ctl) + 3px); }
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
  & .ed-hand { grid-area: 2 / 2 / -1 / 3; min-height: 0; max-height: none; margin: 0 -12px 0 0; padding: 0 8px 0 10px; border: 0; border-inline-start: 1px solid var(--rule); }
  & .ed-hand-of { display: block; } & .ed-hand-of b { display: block; line-height: 18px; }
  & .ed-start .card { padding: 14px 20px 18px; gap: 12px; }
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
  & .ed-beside > .ed-on-others { min-height: 0; margin: -4px; padding: 4px; overflow: auto; }
  & .ed-beside:has(> .ed-chooser) > .ed-on-others { display: none; }   /* (the colors need the room) */
  /* (a companion with animations of its own always has the place for the line about them, or the tabs below it would move when it comes and goes) */
  & .ed-preview > .ed-placed { min-height: calc(var(--ctl) + 14px); }
  & .ed-preview > .ed-placed:empty { border-color: transparent; }
}
@container editor (min-width: 700px) and (min-height: 456px) { &.ed-animated .ed-tabbed { min-height: 220px; } }
/* narrow: one under the other */
@container editor (max-width: 699px) {
  & .ed-bar { height: auto; min-height: calc(var(--ctl) + 12px); flex-wrap: wrap; gap: 4px; padding: 6px 8px 6px 4px; }
  & .ed-name { flex: 1 1 60px; max-width: 220px; }
  & .ed-bar .ed-grow { flex: none; margin-inline-start: auto; }
  &:is(.ed-play, .ed-to-begin) .ed-body:has(.ed-start) { position: relative; overflow: clip; }
  &:is(.ed-play, .ed-to-begin) .ed-start { inset: 0; overflow: auto; }
  & .ed-use .btn { height: auto; min-height: var(--ctl); white-space: normal; overflow-wrap: anywhere; }
  & .ed-state.ed-bad { order: 1; flex: 1 0 100%; max-height: 30cqh; overflow: auto; white-space: normal; overflow-wrap: anywhere; }
  & .ed-state { flex: none; }   /* (the name makes room for it) */
  & .ed-back span:not(.ic) { position: absolute; clip-path: inset(50%); }
  & .ed-state:not(.ed-bad) .ed-state-words { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); }
  & .ed-body { --stage-high: 112px; display: flex; flex-direction: column; gap: 10px; padding: 10px 12px 24px; overflow: auto; }
  & .ed-body > * { flex: none; }
  & .ed-work, & .ed-beside { display: contents; }
  & .ed-preview { order: 1; position: relative; }
  & .ed-plays { flex-wrap: nowrap; }   /* (what stays on top of the page has one height, however wide its letters are) */
  & .ed-plays .btn { flex: 0 1 auto; min-width: 0; }
  & .ed-plays .btn > span:not(.ic) { min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  & .ed-preview > .ed-words { position: absolute; top: 8px; inset-inline: 8px; padding: 6px 10px; border: 0; background: var(--pop); box-shadow: var(--pop-shadow); }   /* (over it, so that what is below stays where it is) */
  & .ed-preview > .ed-placed:empty { display: none; }
  & .ed-preview > .ed-words:has(.ed-carries, .ed-carried) { width: fit-content; max-width: calc(100% - 16px); margin-inline: auto; padding: 6px 10px; }
  & .ed-preview > .ed-words:has(.ed-carries) { padding: 0; box-shadow: none; }
  & .ed-carries, & .ed-left { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); white-space: nowrap; }   /* (a screen reader still says it) */
  & .ed-carry .ed-full, & .ed-see { display: none; } & .ed-carry .ed-brief { display: inline; }
  & .ed-top { order: 2; flex-wrap: wrap; }
  & .ed-asks > .seg, & .ed-asks > .ed-count, & .ed-asks > .ed-grow, & .ed-top > .ed-label, & .ed-top > p ~ .ed-grow, & .ed-chosen ~ .ed-count { display: none; }
  & .ed-top > p { flex: 1 1 0; min-width: 0; line-height: 1.25; }   /* (beside the views, in two lines if need be) */
  & .ed-asks > p { flex: 0 1 auto; }
  & .ed-grid { order: 3; flex: none; height: min((100cqw - 56px) * var(--rows, 1) / var(--cols, 1) + 16px, 520px, max(304px, 100cqh - 296px - 2 * var(--ctl)) - var(--more-bar, 0px)); margin: 0 8px; }
  &.ed-hat-maker .ed-grid { --more-bar: calc(var(--ctl) + 4px); }   /* (its bar has a second line) */
  & .ed-body:has(.ed-itself-way) { --way: calc(var(--ctl) + 8px); --more-bar: var(--way); }   /* (the way to how the companion does it, under the preview) */
  & .ed-rail { order: 4; flex-direction: row; justify-content: center; flex-wrap: wrap; gap: 4px; }
  & .ed-line { width: 1px; height: 22px; margin: 0 5px; }
  & .ed-palette { order: 5; padding: 0; }
  & .ed-colors { height: auto; }
  & .ed-under { order: 7; }
  & .ed-hues-own { order: 3; padding: 0 8px; }
  & .ed-on-others { order: 8; }
  & .ed-bar > .ed-whose { flex: 1 1 calc(100% - 180px); margin-inline-start: 8px; }   /* (on a line of its own, beside the button at the end, which is never wider than what is left of it) */
  &.ed-hat-maker .ed-use { max-width: 160px; }
  /* (the hats to begin with: three beside each other, each at least as wide as its word. Over the grid they stand in one row, without words) */
  &.ed-first .ed-starts { display: grid; grid-template-columns: repeat(auto-fit, minmax(max(6.5em, 30%), 1fr)); gap: 8px; }
  &.ed-first .ed-starts .ed-begin { padding: 10px 6px 9px; overflow-wrap: anywhere; }
  &.ed-first .ed-starts canvas { max-height: 96px; }
  & .ed-tabbed, & .ed-chooser { order: 6; flex: none; overflow: visible; }
  &.ed-play .ed-under { order: 3; }   /* (the row belongs to the grid) */
  & .ed-row-line > p { flex-basis: 180px; }
  & .ed-top:has(.ed-offer) { flex-wrap: nowrap; gap: 6px; }   /* (what is offered never moves the grid) */
  & .ed-about { overflow: visible; }
  & .ed-shades { flex: none; height: 104px; min-height: 0; }
  & .ed-hand { flex: none; max-height: 86px; }
  & .ed-start { order: 1; place-items: start stretch; overflow: visible; grid-template-columns: minmax(0, 1fr); }
  & .ed-start .card { padding: 14px; gap: 14px; grid-template-columns: minmax(0, 1fr); overflow-wrap: anywhere; }
  /* (at least as wide as its word) */
  & .ed-shapes { grid-template-columns: repeat(auto-fit, minmax(min(100%, 6.5em), 1fr)); gap: 8px; }
  & .ed-empty { width: 100%; }
}
@container editor (max-width: 399px) { & .ed-plays .btn > .ic { display: none; } & .ed-plays .btn { padding: 0 10px; } }
/* the first question in a low window */
@container editor (max-height: 455px) {
  & .ed-start .card { padding: 12px 14px; gap: 10px; }
}
/* and wide enough */
@container editor (min-width: 700px) and (max-height: 455px) {
  & .ed-start .card { width: 100%; }
  & .ed-start h1 { font-size: var(--text-short); }
  & .ed-play-start .card { grid-template-columns: minmax(0, 1fr); gap: 6px; padding-block: 8px; }
  & .ed-begin-head { align-items: center; }
  & .ed-begin-head .ed-moments { flex: 1 1 0; }
  & .ed-begin-head .seg { flex: none; }
  & .ed-begin-head .ed-choice { padding-inline: 7px; }
  & .ed-begin { padding-block: 6px; gap: 4px; }
}
/* while its animations are open the preview stays on top, so that a click on one is seen; the whole grid still fits below it */
@container editor (max-width: 699px) and (min-height: 520px) {
  &.ed-animated .ed-body { scroll-padding-top: calc(var(--stage-high) + var(--ctl) + 13px); }
  &.ed-animated .ed-preview { position: sticky; top: -10px; z-index: 3; }
}
/* the preview, and under it the line with the views, stay on top when the whole grid fits below them */
@container editor (max-width: 699px) and (min-height: 640px) {
  & .ed-body, &.ed-animated .ed-body { --stage-high: 140px; --over: calc(var(--stage-high) + var(--ctl) + 13px + var(--way, 0px)); scroll-padding-top: calc(var(--over) + 2 * var(--ctl) + 36px); }   /* (that line can be two) */
  & .ed-preview { position: sticky; top: -10px; z-index: 3; }
  & .ed-top { position: sticky; top: calc(var(--over) - 10px); z-index: 2; margin: -10px -12px; padding: 10px 12px; background: var(--sheet); }
  /* (with a suggestion in it that line is two or three high, and the grid wouldn't fit any more: then it scrolls along) */
  & .ed-top.ed-suggest { position: static; }
  & .ed-body:has(.ed-suggest) { scroll-padding-top: calc(var(--over) + 6px); }
}
`;
export const EDITOR_CSS = `.companion-editor { ${EDITOR_VALUES} }\n${rules.replaceAll('&', '.companion-editor')}`;
