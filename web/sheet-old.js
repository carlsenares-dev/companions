// The settings menu there was before (ui/panel.js) in the website's sheet, with a head in its colors: sheet.js shows this one or
// sheet-new.js, by the name in its import. Each gives the same: mountSettings, CSS, dress and icon.
import { icon as drawn } from '../ui/dom.js';
import { THEME_CSS, applyTheme, readLook } from '../ui/theme.js';

export { mountSettings } from '../ui/menu-old.js';
export const dress = (dialog, runtime) => applyTheme(dialog, readLook(runtime));
export const icon = which => drawn(which);

export const CSS = THEME_CSS + `
.sheet {
  pointer-events: auto; box-sizing: border-box;
  width: min(1040px, calc(100vw - 32px)); max-width: none; height: min(744px, calc(100vh - 32px)); height: min(744px, calc(100dvh - 32px)); max-height: none;
  margin: auto; padding: 0; overflow: hidden; border: 0; border-radius: 18px; background: var(--frame); color: var(--ink);
  box-shadow: 0 24px 70px rgba(0, 0, 0, .35), 0 0 0 1px var(--line-2);
  font: 13.5px/1.45 "Segoe UI Variable Text", "Segoe UI", system-ui, -apple-system, sans-serif;
}
.sheet[open] { display: flex; flex-direction: column; }
.sheet::backdrop { background: rgba(12, 16, 24, .32); pointer-events: auto; }
.sheet-head { z-index: 40; flex: none; display: flex; align-items: center; gap: 10px; padding: 10px 10px 4px 18px; }
.sheet-head h2 { flex: 1; margin: 0; font-size: 15px; font-weight: 700; }
.motion { display: inline-flex; gap: 2px; padding: 3px; border-radius: 11px; background: var(--top-seg); box-shadow: 0 0 0 1px var(--line); }
.motion label { position: relative; display: block; cursor: pointer; }
.motion input { position: absolute; inset: 0; width: 100%; height: 100%; margin: 0; opacity: 0; cursor: pointer; }
.motion span { display: block; padding: 5px 11px; border-radius: 8px; font-size: 12.5px; color: var(--muted); white-space: nowrap; }
.motion label:hover span { color: var(--ink); }
.motion input:checked + span { color: var(--acc-text); font-weight: 600; background: var(--acc-soft); box-shadow: 0 0 0 1px var(--acc-line); }
.motion input:focus-visible + span { outline: 2px solid var(--acc); outline-offset: 1px; }
.icon-btn { flex: none; display: inline-flex; align-items: center; gap: 6px; height: 32px; padding: 0 8px; margin: 0; border: 0; border-radius: 10px;
  background: none; color: var(--muted); font-family: inherit; font-size: 12px; font-weight: 600; cursor: pointer; }
.icon-btn:hover, .icon-btn[aria-expanded="true"] { color: var(--ink); background: var(--hover); }
.icon-btn:focus-visible { outline: 2px solid var(--acc); outline-offset: 2px; }
.icon-btn .ic { display: inline-grid; }
.languages { position: absolute; right: 50px; top: 46px; box-sizing: border-box; width: min(340px, calc(100vw - 24px)); max-height: calc(100% - 56px); overflow-y: auto; overscroll-behavior: contain; padding: 12px; display: grid; gap: 8px; border-radius: 14px;
  background: var(--popover); box-shadow: var(--shadow-pop), 0 0 0 1px var(--line-2); }
.languages[hidden] { display: none; }
.languages h3 { margin: 0; font-size: 13px; font-weight: 650; }
.languages .langs { display: grid; grid-template-columns: 1fr 1fr; gap: 6px; }
.languages .lang-system { grid-column: 1 / -1; }
.languages .lang { width: 100%; display: flex; align-items: center; gap: 9px; padding: 8px 10px; border: 0; border-radius: 10px; color: var(--ink-2); font-family: inherit; font-size: 13px; text-align: left;
  background: var(--pop-well); cursor: pointer; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.languages .lang i { flex: none; width: 14px; height: 14px; border-radius: 50%; box-shadow: inset 0 0 0 1.5px var(--dim); }
.languages .lang.on { color: var(--ink); font-weight: 600; background: var(--acc-soft); box-shadow: 0 0 0 1px var(--acc-line); }
.languages .lang.on i { box-shadow: inset 0 0 0 4px var(--acc); }
.languages .lang:focus-visible { outline: 2px solid var(--acc); outline-offset: 2px; }
.sheet-body { flex: 1; min-height: 0; display: flex; flex-direction: column; }
.sheet-loading { margin: 24px 20px; color: var(--muted); }
@media (max-width: 640px) {
  .sheet { width: 100%; max-width: 100%; height: 88vh; height: 88dvh; margin: auto 0 0; border-radius: 18px 18px 0 0; }
  .sheet-head { gap: 6px; padding: 10px 8px 6px 14px; }
  .sheet-head h2 { display: none; }
  .motion { flex: 1; }
  .motion label { flex: 1; }
  .motion span { padding: 5px 6px; text-align: center; }
  .languages { right: 8px; }
}
`;
