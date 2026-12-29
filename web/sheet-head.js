// The settings menu (ui/menu/) in the website's sheet, with a head that is made as the menu is: of the same pixels and on the ground of its
// side bar, so that the two are one frame around the page.
import { h } from '../ui/dom.js';
import { LOOK_CSS, PLATE } from '../ui/menu/css/look.js';
import { ICONS } from '../ui/menu/icons.js';
import { svgFrom } from '../ui/svg.js';
import { readLook } from '../ui/theme.js';

export { mountSettings } from '../ui/menu.js';

// (The menu does this itself for whatever stands around it, but it comes only after the designs, and the head is there before.)
export function dress(dialog, runtime) {
  const { theme, color, density } = readLook(runtime);
  dialog.classList.add('companions-look');
  Object.assign(dialog.dataset, { theme, color, density });

  // Safari can move the visible part of the window as well as shorten it for the keyboard. It stays like that until the keyboard has
  // really gone, and not only until the field loses the focus: that is in the middle of a press on a result, which would miss it.
  const view = window.visualViewport;
  if (!view) return;
  function fit() {
    const above = Math.abs(view.scale - 1) < .01 && view.height < innerHeight - 60;
    dialog.toggleAttribute('data-keyboard', above);
    dialog.style.top = above ? `${view.offsetTop}px` : '';
    dialog.style.height = above ? `${view.height}px` : '';
  }
  function stop() {
    for (const type of ['resize', 'scroll']) view.removeEventListener(type, fit);
    dialog.removeAttribute('data-keyboard');
    dialog.style.top = dialog.style.height = '';
  }
  dialog.addEventListener('focusin', e => {
    if (!e.target.matches('input[type=text], input[type=search], textarea')) return;
    for (const type of ['resize', 'scroll']) view.addEventListener(type, fit);
    fit();
  });
  dialog.addEventListener('close', stop);
}

const NAMES = { close: 'away' };             // (what it's called there)
export const icon = which => h('span', { class: 'ic', 'aria-hidden': 'true' }, svgFrom(`<svg viewBox="0 0 16 16" focusable="false">${ICONS[NAMES[which] ?? which]}</svg>`));

// Every color, size and space is a value of the menu's look (ui/menu/css/look.js), and what can be pressed is a plate as there.
export const CSS = LOOK_CSS + `
.sheet {
  pointer-events: auto; box-sizing: border-box;
  width: min(1040px, calc(100vw - 32px)); max-width: none; height: min(744px, calc(100vh - 32px)); height: min(744px, calc(100dvh - 32px)); max-height: none;
  margin: auto; padding: 0; overflow: hidden; border: 0; background: var(--ground); color: var(--ink); box-shadow: var(--pop-shadow);
  font: var(--text)/1.4 var(--font); text-align: start;
}
.sheet[open] { display: flex; flex-direction: column; }
.sheet::backdrop { background: rgba(0, 0, 0, .4); pointer-events: auto; }
.sheet-head { z-index: 40; flex: none; display: flex; align-items: center; gap: var(--space-1); padding: var(--space-2); padding-inline-start: var(--space-4); }
.sheet-head * { box-sizing: border-box; }
.sheet-head h2 { flex: 1; min-width: 0; margin: 0; font-size: var(--text-head); font-weight: var(--heavy); }
.sheet-head .ic { display: inline-flex; flex: none; }
.sheet-head .ic svg { width: var(--icon); height: var(--icon); }
.sheet-head button { border: 0; margin: 0; font: inherit; color: inherit; cursor: pointer; }
.sheet-head :focus { outline: none; }
.sheet-head :is(:focus-visible, input:focus-visible + span) { outline: var(--focus-wide) solid var(--focus); outline-offset: var(--focus-gap); }
.sheet-head :where(.motion span, .icon-btn, .lang) { --fill: transparent; --frame: var(--fill); --under: var(--frame); }
.sheet-head :is(.motion span, .icon-btn, .lang) { background: ${PLATE}; }
.motion { display: flex; gap: var(--space-1); margin-inline-end: var(--space-1); }
.motion label { position: relative; display: block; cursor: pointer; }
.motion input { position: absolute; inset: 0; width: 100%; height: 100%; margin: 0; opacity: 0; cursor: pointer; }
.motion span { display: grid; place-items: center; min-height: var(--control-high); padding: 0 var(--space-3); white-space: nowrap; }
.motion label:hover span { --fill: var(--hover-on-ground); }
.motion input:checked + span { --fill: var(--set); color: var(--set-ink); }
.icon-btn { flex: none; display: inline-flex; align-items: center; justify-content: center; gap: var(--space-1); min-width: var(--control-high); height: var(--control-high); padding: 0 var(--space-2); }
.icon-btn > span:not(.ic) { font-size: var(--text-small); font-weight: var(--bold); }
.sheet-head .icon-btn:is(:hover, [aria-expanded="true"]) { --fill: var(--hover-on-ground); }
.sheet-head :is(.icon-btn, .motion label, .lang):active { transform: translateY(2px); }
/* (Its place is the sheet's, right under the head: so it's never higher than what there is of the sheet, and scrolls on a phone that lies on its side.) */
.languages { --from: calc(var(--control-high) + 2 * var(--space-2) - var(--space-1));
  position: absolute; inset-inline-end: calc(var(--space-2) + var(--control-high) + var(--space-1)); top: var(--from); width: min(340px, calc(100% - 2 * var(--space-2)));
  box-sizing: border-box; max-height: calc(100% - var(--from) - var(--space-2)); overflow-y: auto; overscroll-behavior: contain; scrollbar-width: thin; scrollbar-color: var(--off) transparent;
  display: grid; gap: var(--space-1); padding: var(--space-3) var(--space-2) var(--space-2); background: var(--pop); box-shadow: var(--pop-shadow); }
.languages[hidden] { display: none; }
.languages h3 { margin: 0; padding: 0 var(--space-2); font-size: var(--text-small); font-weight: var(--bold); color: var(--ink-3); }
.languages .langs { display: grid; grid-template-columns: 1fr 1fr; gap: 0 var(--space-1); }
.languages .lang-system { grid-column: 1 / -1; }
.languages .lang { width: 100%; display: flex; align-items: center; gap: var(--space-2); min-height: var(--control-high); padding: 0 var(--space-2); text-align: start; white-space: nowrap; overflow: hidden; }
.languages .lang:hover { --fill: var(--hover); }
.languages .lang.on { font-weight: var(--heavy); }
.languages .lang:focus-visible { outline-offset: calc(-1 * var(--focus-wide)); }
.languages .lang i { flex: none; width: 12px; height: 12px; box-shadow: inset 0 0 0 2px var(--off); }
.languages .lang.on i { background: linear-gradient(var(--set) 0 0) center / 4px 4px no-repeat; box-shadow: inset 0 0 0 2px var(--set); }
.sheet-body { flex: 1; min-height: 0; display: grid; grid-template: minmax(0, 1fr) / minmax(0, 1fr); }
.sheet-loading { margin: var(--space-5) var(--space-4); color: var(--ink-3); }
@media (max-width: 640px) {
  .sheet { width: 100%; max-width: 100%; height: 88vh; height: 88dvh; margin: auto 0 0; box-shadow: 0 -2px 0 var(--ink); }
  .sheet-head { padding-inline-start: var(--space-2); }
  .sheet-head h2 { display: none; }
  .motion { flex: 1; }
  .motion label { flex: 1; }
  .motion span { padding: 0 var(--space-1); font-size: var(--text-mid); line-height: 1.15; text-align: center; white-space: normal; }   /* (two words under each other where one line has no room) */
  .languages { inset-inline-end: var(--space-2); }
}
.sheet[data-keyboard] { bottom: auto; margin-block: 0; overflow-y: auto; }
.sheet[data-keyboard] .sheet-body { min-height: 120px; }
@container menu (height < 300px) {
  .sheet[data-keyboard] .page:has(> .kinds) { overflow-y: auto; }
  .sheet[data-keyboard] .page > .kinds ~ .body { flex: none; overflow: visible; mask-image: none; }
}
@media (pointer: coarse) { .sheet-head { --control-high: 40px; } }
@media (forced-colors: active) { .sheet { forced-color-adjust: none; } }
`;
