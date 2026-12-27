// Shared controls for the editor and its chooser, inside .companion-settings.
import { THEME_CSS } from './theme.js';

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
& .hint { margin: 0; color: var(--muted); font-size: 12.5px; }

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
& .labeled { display: inline-flex; align-items: center; gap: 10px; color: var(--muted); cursor: pointer; }
& .labeled.on { color: var(--ink); }
& .seg { display: flex; flex-wrap: wrap; padding: 3px; gap: 2px; border-radius: 11px; background: var(--well); min-width: 0; }
& .seg button { flex: 1 0 auto; border: 0; background: none; color: var(--muted); padding: 5px 11px; border-radius: 8px; font-size: 12.5px; white-space: nowrap; }
& .seg button:hover { color: var(--ink); }
& .seg button.on { color: var(--acc-text); font-weight: 600; background: var(--acc-soft); box-shadow: 0 0 0 1px var(--acc-line); }
& .search { display: flex; align-items: center; gap: 9px; height: 38px; padding: 0 12px; border-radius: 12px; color: var(--dim); background: var(--raise); box-shadow: 0 0 0 1px var(--line); margin-right: 4px; flex: none; }
& .search:focus-within { box-shadow: 0 0 0 2px var(--acc); }
& .search input { flex: 1; min-width: 0; border: 0; outline: 0; background: none; color: var(--ink); }
& .search input::placeholder { color: var(--dim); }
& .list { flex: 1; min-height: 72px; overflow: auto; padding: 0 4px 18px 0; scrollbar-width: thin; scrollbar-color: var(--line-2) transparent; }
& .group h3 { position: sticky; top: 0; z-index: 2; display: flex; justify-content: space-between; align-items: center; margin: 0; padding: 12px 8px 6px 10px;
  font-size: 12.5px; font-weight: 600; color: var(--ink-2); background: var(--frame); }
& .tile-pick { scroll-margin: 38px 0 8px; }   /* clear of its group's name, which stays at the top */
& .list button:focus-visible { outline-offset: -2px; }   /* the list cuts off what goes past its edge */
& .tiles { display: grid; grid-template-columns: repeat(3, 1fr); gap: 6px; padding: 0 2px 4px; }
& .tile { position: relative; border-radius: 12px; }
& .tile:hover { background: var(--hover); }
& .tile.chosen { background: var(--acc-soft); box-shadow: 0 0 0 1px var(--acc-line); }
& .tile-pick { width: 100%; display: grid; justify-items: center; gap: 3px; padding: 8px 2px 7px; border: 0; background: none; color: var(--ink-2); border-radius: 12px; }
& .tile-pic { display: grid; place-items: end center; }
& .tile-name { font-size: 11.5px; line-height: 1.2; min-height: 2.4em; max-width: 100%; padding: 0 3px; text-align: center;
  display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden; overflow-wrap: break-word; }
& .tile.chosen .tile-name { color: var(--acc-text); font-weight: 600; }
& .empty { color: var(--muted); padding: 10px; }
& .empty p { margin: 0 0 10px; overflow-wrap: break-word; }

& .card { position: relative; background: var(--card); border-radius: var(--radius); box-shadow: var(--shadow), 0 0 0 1px var(--line); padding: 14px var(--pad) 16px; }
& .said { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); white-space: nowrap; }   /* only for screen readers */
/* a line that says what is the matter, with the button that helps */
& .note { display: grid; gap: 9px; justify-items: start; margin: 12px 0 0; padding: 10px 13px 11px; border-radius: 11px; background: var(--well); color: var(--ink-2); font-size: 13px; }
& .note p { margin: 0; }
& .note:not(.one-line) p { overflow-wrap: anywhere; }
& .note b { color: var(--ink); font-weight: 650; }
& .note-does { display: flex; flex-wrap: wrap; gap: 8px; }
& .drop { display: grid; justify-items: center; gap: 12px; padding: 30px 16px 28px; margin-bottom: 14px; border: 1.5px dashed var(--line-2); border-radius: 13px; background: var(--well); text-align: center; }
& .drop p { margin: 0; }
& .drop-ic { color: var(--acc-text); }
& .drop-ic svg { width: 30px; height: 30px; }
/* pictures */
& .drop-here { position: absolute; inset: 10px; z-index: 60; display: grid; place-items: center; border: 2px dashed var(--acc); border-radius: 16px; text-align: center; pointer-events: none;
  background: color-mix(in srgb, var(--page) 88%, transparent); }
& .drop-here > div { display: grid; justify-items: center; gap: 5px; padding: 24px 36px 26px; border-radius: 16px; background: var(--card); box-shadow: var(--shadow-pop); }
& .drop-here .ic { color: var(--acc-text); margin-bottom: 4px; }
& .drop-here .ic svg { width: 34px; height: 34px; }
& .drop-here b { font-size: 19px; font-weight: 700; }
& .drop-here b + span { color: var(--muted); }

& .name-field { width: 100%; max-width: 280px; height: 32px; padding: 0 11px; border: 0; border-radius: 10px; background: var(--well); box-shadow: 0 0 0 1px var(--line-2); color: var(--ink); font-weight: 600; }
& .btn[aria-pressed="true"] { color: var(--acc-text); background: var(--acc-soft); border-color: var(--acc-line); }
@container menu (max-width: 699px) {
  & .card { padding: 12px 12px 14px; }
}
`;

export const css = THEME_CSS + '\n' + rules.replace(/&/g, '.companion-settings');
