// The styles of the two other ways to begin (from-companion.js, from-picture.js) and of their tiles under the first question.
// As in styles.js every rule is inside the editor, and it lays itself out by the editor's own size.

const rules = String.raw`
/* the tiles under the first question */
& .ed-froms { display: grid; grid-template-columns: 1fr 1fr; gap: 10px; }
& .ed-from { display: flex; align-items: center; gap: 14px; min-width: 0; padding: 12px 14px; border: 0; --fill: var(--field); --under: var(--key-edge); color: var(--ink); text-align: start; }
& .ed-from:hover { --fill: var(--field-hover); }
& .ed-way-pic { flex: none; height: 44px; display: flex; align-items: end; gap: 6px; }
& .ed-way-pic .ic { align-self: center; width: 44px; height: 44px; color: var(--ink-2); }
& .ed-way-pic .ic svg { width: var(--sign); height: var(--sign); }
& .ed-from-words { display: grid; gap: 2px; min-width: 0; }
& .ed-from b { font-size: var(--text); font-weight: var(--bold); }
& .ed-from small { font-size: var(--text-small); color: var(--ink-3); }

/* a page of its own, in the same place */
& .ed-start.ed-at-way { grid-template-rows: minmax(0, 1fr); }
& .ed-start .ed-way { width: min(980px, 100%); height: min(720px, 100%); padding: 14px 20px 20px; grid-template-rows: auto minmax(0, 1fr); gap: 12px; }
& .ed-way-head { display: grid; grid-template-columns: 1fr auto 1fr; align-items: center; gap: 12px; }
& .ed-way-head h1 { grid-column: 2; }
& .ed-way-head .btn { grid-column: 3; justify-self: end; }
& .ed-way h2 { display: flex; align-items: center; gap: 10px; font-size: var(--text-mid); font-weight: var(--bold); color: var(--ink-3); }
& .ed-way-does { display: flex; flex-wrap: wrap; align-items: center; gap: 8px; }
& .ed-says { max-width: 44ch; font-size: var(--text); line-height: 1.45; text-align: center; }
& .ed-why { font-size: var(--text-mid); line-height: 1.4; font-weight: var(--bold); color: var(--ink); min-width: 0; overflow-wrap: anywhere; }

/* one of our companions: the list, and beside it the one that's picked */
& .ed-ours { min-height: 0; display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 1fr); gap: 20px; }
& .ed-ours-list { min-height: 0; display: flex; flex-direction: column; gap: 4px; }
& .search { display: flex; align-items: center; gap: 9px; height: 38px; padding: 0 12px; color: var(--ink-3); --fill: var(--field); margin: 1px; flex: none; }
& .search:focus-within { outline: var(--focus-wide) solid var(--focus); outline-offset: var(--focus-gap); }
& .search input { flex: 1; min-width: 0; border: 0; outline: 0; background: none; color: var(--ink); }
& .search input::placeholder { color: var(--ink-3); opacity: 1; }
& .list { flex: 1; min-height: 72px; overflow: auto; padding: 0; padding-inline-end: 6px; padding-bottom: 8px; scrollbar-width: thin; scrollbar-color: var(--off) transparent; }
& .group h3 { position: sticky; top: 0; z-index: 2; display: flex; justify-content: space-between; align-items: center; margin: 0; padding: 12px 8px 4px; padding-inline-start: 10px;
  font-size: var(--text-detail); font-weight: var(--bold); color: var(--ink-2); background: var(--sheet); }
& .tile-pick { scroll-margin: 38px 0 8px; }   /* clear of its group's name, which stays at the top */
& .list button:focus-visible { outline-offset: 0; }   /* the list cuts off what goes past its edge */
& .tiles { display: grid; grid-template-columns: repeat(auto-fill, minmax(84px, 1fr)); gap: 6px; padding: 2px 2px 4px; }
& .tile-pick { width: 100%; display: grid; justify-items: center; gap: 3px; padding: 8px 2px 7px; color: var(--ink-2); }
& .tile-pick:hover { --fill: var(--field-hover); }
& .tile-pic { display: grid; place-items: end center; }
& .tile-name { font-size: var(--text-caption); line-height: 1.2; min-height: 2.4em; max-width: 100%; padding: 0 3px; text-align: center;
  display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden; overflow-wrap: break-word; }
& .empty { color: var(--ink-3); padding: 10px; }
& .empty p { margin: 0 0 10px; overflow-wrap: break-word; }
& .ed-picked { min-height: 0; overflow: auto; display: grid; align-content: safe center; justify-items: center; gap: 18px; padding: 16px; --fill: var(--field); text-align: center; }
& .ed-none { max-width: 26ch; color: var(--ink-3); font-size: var(--text); line-height: 1.45; }
& .ed-pair { width: 100%; display: grid; grid-template-columns: minmax(0, 1fr) auto minmax(0, 1fr); align-items: center; gap: 10px; }
& .ed-shows { min-width: 0; margin: 0; display: grid; gap: 12px; justify-items: center; }
& .ed-shows-pic { width: 100%; height: 168px; display: grid; grid-template: 100% / 100%; place-items: end center; }
& .ed-shows-pic .ed-hint { align-self: center; }
& .ed-shows figcaption { font-size: var(--text); font-weight: var(--bold); overflow-wrap: anywhere; }
& .ed-becomes { width: 22px; color: var(--ink-3); margin-bottom: 30px; }
& [dir="rtl"] .ed-becomes, &:dir(rtl) .ed-becomes { transform: scaleX(-1); }
& .ed-lost { min-height: 2.8em; max-width: 40ch; color: var(--ink-2); font-size: var(--text-mid); line-height: 1.4; }
& .ed-ours .ed-cant { color: var(--ink); font-weight: var(--bold); }

/* a picture: the place for one, then the picture and its drawing */
& .ed-from-picture { min-height: 0; display: grid; grid-template: minmax(0, 1fr) / minmax(0, 1fr); }
& .ed-file { position: absolute; width: 1px; height: 1px; opacity: 0; pointer-events: none; }
& .ed-picture-in { min-height: 0; display: grid; grid-template: minmax(0, 1fr) / minmax(0, 1fr); }
& .drop { display: grid; align-content: center; justify-items: center; gap: 12px; padding: 30px 16px 28px; border: 2px dashed var(--off); text-align: center; }
& .drop p { margin: 0; }
& .drop-ic, & .drop-here .ic { width: var(--sign); }
& .drop-ic svg, & .drop-here .ic svg { width: var(--sign); height: var(--sign); }
& .drop-here { position: absolute; inset: 10px; z-index: 60; display: grid; place-items: center; border: 2px dashed var(--set); text-align: center; pointer-events: none;
  background: color-mix(in srgb, var(--sheet) 88%, transparent); }
& .drop-here > div { display: grid; justify-items: center; gap: 5px; padding: 24px 36px 26px; --fill: var(--sheet); }
& .drop-here .ic { margin-bottom: 4px; }
& .drop-here b { font-size: var(--text-big); font-weight: var(--heavy); }
& .drop-here b + span { color: var(--ink-3); }
& .ed-is-skin { display: grid; align-content: center; justify-items: center; gap: 14px; padding: 16px; text-align: center; }
& .ed-is-skin .ed-hint { max-width: 46ch; }
& .ed-is-skin .ed-says { font-size: var(--text-input); font-weight: var(--bold); }
& .ed-skin-pic { width: 192px; padding: 10px; background: var(--squares); clip-path: var(--steps); }
& .ed-skin-pic canvas { display: block; width: 100%; image-rendering: pixelated; }
& .ed-picture-work { min-height: 0; display: grid; grid-template: auto minmax(0, 1fr) auto auto / minmax(0, 1fr) minmax(0, 1fr); grid-auto-flow: column; gap: 10px 24px; }
& .ed-picture-work > .ed-way-does { grid-area: 4 / 1 / 5 / 3; padding-top: 12px; border-top: 1px solid var(--rule); }
& .ed-busy { font-weight: 500; color: var(--ink); }
& .ed-busy[hidden] { display: none; }
& .ed-view { container-type: size; min-height: 0; position: relative; display: grid; place-items: center; margin: 0 6px; }
/* (as large as fits, in its own shape) */
& .ed-crop, & .ed-view > .spr { width: min(100cqw, 100cqh * var(--ratio)); aspect-ratio: var(--ratio); max-width: none; max-height: none; }
& .ed-view > .spr, & .ed-crop { background: var(--stage); }
& .ed-view > .spr { transition: opacity var(--quick); }
& .ed-view > .spr.ed-old { opacity: .5; }
& .ed-view > [hidden] { display: none; }
& .ed-crop { position: relative; touch-action: none; user-select: none; -webkit-user-select: none; }
& .ed-photo { display: block; width: 100%; height: 100%; }
& .ed-crop-shade { position: absolute; inset: 0; overflow: hidden; pointer-events: none; }
& .ed-crop-shade b { position: absolute; box-shadow: 0 0 0 4000px color-mix(in srgb, var(--shade-end) 55%, transparent); }
& .ed-frame-part { position: absolute; border: 2px solid var(--set); box-shadow: 0 0 0 1px var(--set-ink), inset 0 0 0 1px var(--set-ink); outline: 0; }
& .ed-frame-part:focus-visible { box-shadow: 0 0 0 1px var(--set-ink), inset 0 0 0 1px var(--set-ink), 0 0 0 4px var(--focus); }
& .ed-frame-part i { position: absolute; width: 12px; height: 12px; margin: -7px; background: var(--set-ink); border: 2px solid var(--set); box-shadow: 0 0 0 1px var(--set-ink); }
& .ed-frame-part i[data-at*="n"] { top: 0; } & .ed-frame-part i[data-at*="s"] { bottom: 0; } & .ed-frame-part i[data-at*="w"] { inset-inline-start: 0; } & .ed-frame-part i[data-at*="e"] { inset-inline-end: 0; }
& .ed-frame-part i:is([data-at="n"], [data-at="s"]) { left: 50%; } & .ed-frame-part i:is([data-at="w"], [data-at="e"]) { top: 50%; }
/* (as high whatever is in it, so that the picture stays where it is while its frame is dragged) */
& .ed-beneath { min-height: 122px; display: grid; align-content: start; justify-items: start; gap: 8px; }
& .ed-beneath > [hidden] { display: none; }
& .ed-beneath > .ed-hint { font-size: var(--text-mid); line-height: 1.4; }
& .ed-behind { min-height: 24px; display: flex; align-items: center; }
& .ed-slides { width: 100%; display: grid; gap: 4px; }
& .ed-slide { display: grid; grid-template-columns: minmax(52px, auto) minmax(0, 1fr) 3ch; align-items: center; gap: 12px; min-height: var(--ctl); font-size: var(--text-mid); color: var(--ink-2); }
& .ed-slide output { text-align: end; font-weight: var(--bold); font-variant-numeric: tabular-nums; color: var(--ink); }
& .ed-slide input { width: 100%; height: var(--ctl); margin: 0; appearance: none; cursor: pointer;
  background: linear-gradient(var(--to, to right), var(--set) var(--at), var(--track) 0) center / 100% 4px no-repeat; }
& .ed-slide input:dir(rtl) { --to: to left; }
& .ed-slide input::-webkit-slider-thumb { appearance: none; width: var(--thumb); height: 18px; background: var(--set); }
& .ed-slide input::-moz-range-thumb { border: 0; border-radius: 0; width: var(--thumb); height: 18px; background: var(--set); }

/* smaller places */
@container editor (max-width: 899px) or (max-height: 560px) {
  & .ed-start .ed-way { padding: 10px 14px 14px; gap: 10px; }
  & .ed-ours { gap: 14px; }
  & .ed-from { padding: 9px 12px; gap: 12px; }
}
@container editor (max-width: 699px) {
  & .ed-froms { grid-template-columns: 1fr; }
  & .ed-start.ed-at-way { grid-template-rows: none; }
  & .ed-start .ed-way { height: auto; grid-template-rows: none; }
  & .ed-way-head { grid-template-columns: minmax(0, 1fr) auto; }
  & .ed-way-head h1 { grid-column: 1; font-size: var(--text-narrow); text-align: start; }
  & .ed-way-head .btn { grid-column: 2; }
  & .ed-ours { grid-template-columns: minmax(0, 1fr); }
  & .ed-ours .list { max-height: 300px; }
  & .ed-shows-pic { height: 120px; }
  & .ed-picture-work { grid-template-rows: auto auto auto auto; gap: 10px 14px; }
  & .ed-view { height: min(58cqw, 300px); margin: 0 7px; }
  & .ed-slide { grid-template-columns: minmax(0, 1fr) auto; gap: 0 8px; }
  & .ed-slide input { grid-area: 2 / 1 / 3 / 3; }
}
/* the first question in a lower window: smaller */
@container editor (max-height: 730px) {
  & .ed-start .card:not(.ed-way) { gap: 12px; padding: 14px 18px 18px; }
  & .ed-empty .ed-shape { padding-top: 10px; gap: 6px; }
  & .ed-empty .ed-shape-pic { height: 64px; } & .ed-blank { width: 64px; height: 64px; }
}
@container editor (min-width: 700px) and (max-height: 730px) { & .ed-shapes .ed-shape-pic { height: 60px; } }
/* and in a low one: the empty square with its words and sizes beside it, then the button for the templates */
@container editor (min-width: 700px) and (max-height: 610px) {
  & .ed-start .card:not(.ed-way) { grid-template-columns: minmax(0, 1fr) auto auto minmax(0, 1fr); }
  & .ed-start .card:not(.ed-way) > * { grid-column: 1 / -1; }
  & .ed-start .card > .ed-empty { grid-column: 2; width: auto; grid-auto-flow: column; align-items: center; padding: 2px 14px 4px 6px; }
  & .ed-start .card > .ed-templates { grid-column: 3; align-self: center; }
  & .ed-empty .ed-shape { width: auto; grid-auto-flow: column; align-items: center; gap: 12px; padding: 6px 8px; }
  & .ed-empty .ed-shape-pic { width: auto; min-width: 0; }
}
@container editor (min-width: 700px) and (max-height: 455px) {
  & .ed-start .card:not(.ed-way) { padding: 8px 14px 10px; gap: 8px; }
  & .card:not(.ed-way) > .ed-with { gap: 6px; }
  & .card:not(.ed-way) .ed-shape { padding-block: 6px; }
  & .ed-empty .ed-shape-pic { height: 40px; } & .ed-blank { width: 40px; height: 40px; }
  & .ed-from { padding: 6px 12px; }
}
/* a page of its own in a low window: smaller pictures, and what is under them in a column beside them */
@container editor (min-width: 700px) and (max-height: 500px) {
  & .ed-start .ed-way { width: 100%; height: auto; min-height: 100%; grid-template-columns: none; gap: 8px; }
  & .ed-start .ed-way-companion { height: 100%; }
  & .ed-way-head h1 { font-size: var(--text-short); }
  & .ed-picked { gap: 8px; padding: 10px; }
  & .ed-shows { gap: 8px; }
  & .ed-shows-pic { height: 92px; }
  & .ed-lost { min-height: 0; }
  & .ed-skin-pic { width: 100px; padding: 6px; }
  & .ed-is-skin { gap: 10px; padding: 0; }
  & .ed-picture-work { grid-template: auto auto minmax(0, 1fr) auto / minmax(0, 1fr) minmax(0, 1fr) minmax(0, 1.2fr); gap: 8px 16px; }
  & .ed-picture-work > .ed-view { grid-row: 2 / 5; min-height: 150px; }
  & .ed-picture-work > .ed-beneath { grid-column: 3; min-height: 0; }
  & .ed-picture-work > .ed-view + .ed-beneath { grid-row: 1 / 3; }
  & .ed-picture-work > .ed-view:nth-child(5) + .ed-beneath { grid-row: 3; }
  & .ed-picture-work > .ed-way-does { grid-area: 4 / 3 / 5 / 4; padding-top: 8px; }
  & .ed-picture-work .ed-grow { display: none; }
}
`;

export const WAYS_CSS = rules.replace(/&/g, '.companion-editor');
