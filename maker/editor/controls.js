// The menu and the editor have different layouts, but draw a button and a switch the same way.
import { plates } from '../../ui/menu/css/look.js';
import { SWITCH } from '../../ui/menu/css/parts.js';

const PRESSED = '.btn, .seg button, .ed-small, .ed-tool, .ed-count, .ed-choice, .ed-tab, .ed-kind, .ed-shape, .ed-from, .ed-begin, .ed-pose, .ed-edge button, .tile-pick';
const PLATES = PRESSED + ', .name-field, .search, .note, .ed-known, .ed-known-head, .ed-tile, .ed-picture, .ed-pose-card, .ed-empty, .ed-picked, .ed-plus .ic, .ed-mark-x, .drop-here > div';
// Choices share the frame of the pictures. The squares of color have their own.
const CHOSEN = ':is(.seg:where(:not(.ed-grounds)) button.on, .ed-choice.on, .ed-kind.on, .ed-tile.on, .tile:where(.chosen) .tile-pick, ' +
  '.btn[aria-pressed="true"], .ed-small[aria-pressed="true"], .ed-count[aria-pressed="true"], .ed-tool:where([data-name="mirror"])[aria-pressed="true"], ' +
  '.ed-pose[aria-pressed="true"], .ed-picture[aria-pressed="true"]):where(:not([aria-disabled="true"]))';
const SMALL = '.sw, .ed-choice i, .ed-tile i';
const BUTTONS = '.btn, .ed-shape, .ed-begin, .ed-from, .ed-empty, .ed-plus .ic';
export const CONTROLS = `
&, & *, & ::before, & ::after { box-sizing: border-box; }
& [hidden] { display: none !important; }
&:lang(ko) { word-break: keep-all; overflow-wrap: anywhere; }
&:lang(ja), &:lang(zh-Hans) { line-break: strict; }
&:dir(rtl) { --dir: -1; }
& button, & input { font: inherit; color: inherit; }
& button { border: 0; background: none; padding: 0; cursor: pointer; }
& input { border-radius: 0; }
& :focus-visible { outline: var(--focus-wide) solid var(--focus); outline-offset: var(--focus-gap); }
& .ic { display: inline-grid; place-items: center; flex: none; width: var(--icon); }
& .ic svg { width: var(--icon); height: var(--icon); }
& .ed-plays [data-name="play"] svg, & .ed-plays [data-name="stop"] svg { width: var(--icon-small); height: var(--icon-small); }
& .spr { display: block; flex: none; image-rendering: pixelated; }
& .said { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); white-space: nowrap; }
& .card { position: relative; }
& .hint { margin: 0; color: var(--ink-3); font-size: var(--text-detail); }
& .name-field { width: 100%; max-width: 280px; height: var(--ctl); padding: 0 11px; border: 0; --fill: var(--field); color: var(--ink); font-weight: var(--bold); }
& .btn { display: inline-flex; align-items: center; gap: var(--space-2); height: var(--ctl); padding: 0 15px; --fill: var(--field); --under: var(--key-edge);
  color: var(--ink); font-size: var(--text-mid); font-weight: var(--bold); white-space: nowrap; }
& .btn:hover { --fill: var(--field-hover); }
& .btn.quiet { padding-inline: 9px 13px; gap: 5px; font-weight: 500; --fill: transparent; --under: transparent; color: var(--ink-2); }
& .btn.quiet:hover { --fill: var(--hover-on-ground); color: var(--ink); }
& .btn.primary { --fill: var(--set); --under: var(--ink-3); color: var(--set-ink); }
& .btn.primary:where(:hover) { --fill: var(--set-hover); }
& .labeled { display: inline-flex; align-items: center; gap: 10px; color: var(--ink); cursor: pointer; }
& .seg { display: flex; padding: 3px; gap: 2px; }
& .seg button { flex: 1 0 auto; min-height: calc(var(--ctl) - 6px); padding: 2px 11px; color: var(--ink-2); font-size: var(--text-detail); white-space: nowrap; }
& .seg button:hover { --fill: var(--field-hover); color: var(--ink); }
& ${CHOSEN} { --fill: var(--field); --frame: var(--ring); --under: var(--frame); color: var(--ink); }
& :is(.ed-tab[aria-selected="true"], .ed-tool:not([data-name="mirror"])[aria-pressed="true"]) { --fill: var(--set); --under: var(--set); color: var(--set-ink); }
& :is(.btn, .ed-small, .ed-tool):is(:disabled, [aria-disabled="true"]) { --fill: transparent; color: var(--ink-3); cursor: default; }
& button:is(:disabled, [aria-disabled="true"]) .ic { opacity: var(--off-pale); }
& .btn:is(:disabled, [aria-disabled="true"]) { --fill: var(--sheet); --frame: var(--rule); --under: var(--rule); }
& .btn.primary[aria-busy] { --fill: var(--set); --frame: var(--set); --under: var(--ink-3); color: var(--set-ink); }
& .note { display: grid; gap: 9px; justify-items: start; padding: 10px 13px 11px; --fill: var(--field); color: var(--ink-2); font-size: var(--text-mid); overflow-wrap: anywhere; }
& .note-does { display: flex; flex-wrap: wrap; gap: var(--space-2); }
${SWITCH}
${plates(PLATES, SMALL, PRESSED)}
@media (forced-colors: active) {
  &, & * { forced-color-adjust: none; }
  & :is(${BUTTONS}), & ${CHOSEN} { position: relative; }
  & :is(${BUTTONS})::before, & ${CHOSEN}::before { content: ""; position: absolute; inset: 0; pointer-events: none; }
  & :is(${BUTTONS})::before, & ${CHOSEN}::before { clip-path: var(--steps); }
  & :is(${BUTTONS})::before { border-bottom: var(--ring-wide) solid var(--under); }
  & ${CHOSEN}::before { border: var(--ring-wide) solid var(--ring); }
  & :focus-visible { outline-style: dashed; }
  & button:is(:disabled, [aria-disabled="true"]):not([aria-busy]) { --off-pale: 1; color: var(--rule); }
  & :is(.search, .name-field, .note) { --frame: var(--ink); }
}
@media (prefers-reduced-motion: reduce) {
  & * { transition: none !important; animation: none !important; }
  & :is(${PRESSED}):active { transform: none !important; }
}
`;
