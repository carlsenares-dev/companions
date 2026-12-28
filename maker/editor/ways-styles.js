// The styles of the two other ways to begin (from-companion.js, from-picture.js) and of their tiles under the first question.
// As in styles.js every rule is inside the editor, and it lays itself out by the editor's own size.
import { checks } from './styles.js';

const rules = String.raw`
/* the tiles under the first question */
& .ed-froms { display: grid; grid-template-columns: 1fr 1fr; gap: 10px; }
& .ed-from { display: flex; align-items: center; gap: 14px; min-width: 0; padding: 12px 14px; border: 0; border-radius: 14px; background: var(--well); color: var(--ink); text-align: start; }
& .ed-from:hover { box-shadow: 0 0 0 1px var(--line-2); }
& .ed-way-pic { flex: none; height: 44px; display: flex; align-items: end; gap: 6px; }
& .ed-way-pic .ic { align-self: center; width: 44px; height: 44px; border-radius: 12px; background: var(--card); color: var(--acc-text); box-shadow: 0 0 0 1px var(--line); }
& .ed-way-pic .ic svg { width: 26px; height: 26px; }
& .ed-from-words { display: grid; gap: 2px; min-width: 0; }
& .ed-from b { font-size: 14px; font-weight: 650; }
& .ed-from small { font-size: 12px; color: var(--muted); }

/* a page of its own, in the same place */
& .ed-start.ed-at-way { grid-template-rows: minmax(0, 1fr); }
& .ed-start .ed-way { width: min(980px, 100%); height: min(720px, 100%); padding: 14px 20px 20px; grid-template-rows: auto minmax(0, 1fr); gap: 12px; }
& .ed-way-head { display: grid; grid-template-columns: 1fr auto 1fr; align-items: center; gap: 12px; }
& .ed-way-head .btn { justify-self: start; margin-inline-start: -8px; }
& .ed-way h2 { display: flex; align-items: center; gap: 10px; font-size: 13px; font-weight: 600; color: var(--muted); }
& .ed-way-does { display: flex; flex-wrap: wrap; align-items: center; gap: 8px; }
& .ed-says { max-width: 44ch; font-size: 14px; line-height: 1.45; text-align: center; }
& .ed-why { font-size: 13px; line-height: 1.4; font-weight: 600; color: var(--ink); min-width: 0; overflow-wrap: anywhere; }

/* one of our companions: the list, and beside it the one that's picked */
& .ed-ours { min-height: 0; display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 1fr); gap: 20px; }
& .ed-ours-list { min-height: 0; display: flex; flex-direction: column; gap: 4px; }
& .ed-ours .search { margin: 1px; background: var(--well); }
& .ed-ours .list { padding: 0 6px 8px 0; }
& .ed-ours .list[hidden], & .ed-ours .empty[hidden] { display: none; }
& .ed-ours .group h3 { background: var(--card); }
& .ed-ours .tiles { grid-template-columns: repeat(auto-fill, minmax(84px, 1fr)); }
& .ed-ours .tile .spr { max-width: none; max-height: none; }
& .ed-picked { min-height: 0; overflow: auto; display: grid; align-content: safe center; justify-items: center; gap: 18px; padding: 16px; border-radius: 14px; background: var(--well); text-align: center; }
& .ed-none { max-width: 26ch; color: var(--muted); font-size: 14px; line-height: 1.45; }
& .ed-pair { width: 100%; display: grid; grid-template-columns: minmax(0, 1fr) auto minmax(0, 1fr); align-items: center; gap: 10px; }
& .ed-shows { min-width: 0; margin: 0; display: grid; gap: 12px; justify-items: center; }
& .ed-shows-pic { width: 100%; height: 168px; display: grid; grid-template: 100% / 100%; place-items: end center; }
& .ed-shows-pic .ed-hint { align-self: center; }
& .ed-shows figcaption { font-size: 14px; font-weight: 650; overflow-wrap: anywhere; }
& .ed-becomes { color: var(--dim); margin-bottom: 30px; }
& .ed-becomes svg { width: 22px; height: 22px; }
& [dir="rtl"] .ed-becomes, &:dir(rtl) .ed-becomes { transform: scaleX(-1); }
& .ed-lost { min-height: 2.8em; max-width: 40ch; color: var(--ink-2); font-size: 13px; line-height: 1.4; }
& .ed-cant { color: var(--ink); font-weight: 600; }

/* a picture: the place for one, then the picture and its drawing */
& .ed-from-picture { min-height: 0; display: grid; grid-template: minmax(0, 1fr) / minmax(0, 1fr); }
& .ed-file { position: absolute; width: 1px; height: 1px; opacity: 0; pointer-events: none; }
& .ed-picture-in { min-height: 0; display: grid; grid-template: minmax(0, 1fr) / minmax(0, 1fr); }
& .ed-from-picture .drop { margin: 0; align-content: center; }
& .ed-from-picture .drop .hint { font-size: 12.5px; }
& .ed-is-skin { display: grid; align-content: center; justify-items: center; gap: 14px; padding: 16px; text-align: center; }
& .ed-is-skin .ed-hint { max-width: 46ch; }
& .ed-is-skin .ed-says { font-size: 16px; font-weight: 650; }
& .ed-skin-pic { width: 192px; padding: 10px; border-radius: 12px; background: var(--well); }
& .ed-skin-pic canvas { display: block; width: 100%; image-rendering: pixelated; }
& .ed-picture-work { min-height: 0; display: grid; grid-template: auto minmax(0, 1fr) auto auto / minmax(0, 1fr) minmax(0, 1fr); grid-auto-flow: column; gap: 10px 24px; }
& .ed-picture-work > .ed-way-does { grid-area: 4 / 1 / 5 / 3; padding-top: 12px; border-top: 1px solid var(--line); }
& .ed-busy { font-weight: 500; color: var(--acc-text); }
& .ed-busy[hidden] { display: none; }
& .ed-view { container-type: size; min-height: 0; position: relative; display: grid; place-items: center; margin: 0 6px; }
/* (as large as fits, in its own shape) */
& .ed-crop, & .ed-view > .spr { width: min(100cqw, 100cqh * var(--ratio)); aspect-ratio: var(--ratio); max-width: none; max-height: none; }
& .ed-view > .spr, & .ed-crop { border-radius: 2px; background: ${checks('color-mix(in srgb, var(--ink-2) 9%, var(--card))', 'var(--card)')} 0 0 / 16px 16px; }
& .ed-view > .spr { box-shadow: 0 0 0 1px var(--line-2); transition: opacity .15s; }
& .ed-view > .spr.ed-old { opacity: .5; }
& .ed-view > [hidden] { display: none; }
& .ed-crop { position: relative; touch-action: none; user-select: none; -webkit-user-select: none; }
& .ed-photo { display: block; width: 100%; height: 100%; }
& .ed-crop-shade { position: absolute; inset: 0; overflow: hidden; pointer-events: none; }
& .ed-crop-shade b { position: absolute; box-shadow: 0 0 0 4000px rgba(10, 14, 22, .55); }
& .ed-frame-part { position: absolute; border: 2px solid var(--acc); box-shadow: 0 0 0 1px #fff, inset 0 0 0 1px #fff; outline: 0; }
& .ed-frame-part:focus-visible { box-shadow: 0 0 0 1px #fff, inset 0 0 0 1px #fff, 0 0 0 4px var(--acc); }
& .ed-frame-part i { position: absolute; width: 12px; height: 12px; margin: -7px; border-radius: 50%; background: #fff; border: 2.5px solid var(--acc); box-shadow: 0 1px 3px rgba(0, 0, 0, .35); }
& .ed-frame-part i[data-at*="n"] { top: 0; } & .ed-frame-part i[data-at*="s"] { bottom: 0; } & .ed-frame-part i[data-at*="w"] { left: 0; } & .ed-frame-part i[data-at*="e"] { right: 0; }
& .ed-frame-part i:is([data-at="n"], [data-at="s"]) { left: 50%; } & .ed-frame-part i:is([data-at="w"], [data-at="e"]) { top: 50%; }
/* (as high whatever is in it, so that the picture stays where it is while its frame is dragged) */
& .ed-beneath { min-height: 122px; display: grid; align-content: start; justify-items: start; gap: 8px; }
& .ed-beneath > [hidden] { display: none; }
& .ed-beneath > .ed-hint { font-size: 13px; line-height: 1.4; }
& .ed-behind { min-height: 24px; display: flex; align-items: center; }
& .ed-slides { width: 100%; display: grid; gap: 4px; }
& .ed-slide { display: grid; grid-template-columns: minmax(52px, auto) minmax(0, 1fr) 3ch; align-items: center; gap: 12px; min-height: var(--ctl); font-size: 13px; color: var(--ink-2); }
& .ed-slide output { text-align: end; font-weight: 650; font-variant-numeric: tabular-nums; color: var(--ink); }
& .ed-slide input { width: 100%; height: var(--ctl); margin: 0; background: none; accent-color: var(--acc); cursor: pointer; }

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
  & .ed-way-head { grid-template-columns: auto minmax(0, 1fr); }
  & .ed-way-head h1 { font-size: 17px; text-align: start; }
  & .ed-ours { grid-template-columns: minmax(0, 1fr); }
  & .ed-ours .list { max-height: 300px; }
  & .ed-shows-pic { height: 120px; }
  & .ed-picture-work { grid-template-rows: auto auto auto auto; gap: 10px 14px; }
  & .ed-view { height: min(58cqw, 300px); margin: 0 7px; }
  & .ed-slide { grid-template-columns: minmax(0, 1fr) auto; gap: 0 8px; }
  & .ed-slide input { grid-area: 2 / 1 / 3 / 3; }
}
/* the first question where all of it doesn't fit under one another: what it can begin with stands beside the kinds of body */
@container editor (min-width: 700px) and (max-height: 640px) {
  & .ed-start .card:not(.ed-way) { width: min(820px, 100%); grid-template-columns: 190px minmax(0, 1fr); gap: 12px 18px; padding: 14px 18px 18px; }
  & .ed-start .card:not(.ed-way) > h1 { grid-column: 1 / -1; font-size: 18px; }
  & .card:not(.ed-way) > .ed-kinds { grid-row: 2 / span 2; grid-template-columns: none; gap: 8px; }
  & .card:not(.ed-way) .ed-kind { grid-template-columns: 56px 1fr; align-content: center; align-items: center; padding: 8px 10px; }
  & .card:not(.ed-way) .ed-kind-pic { height: 48px; }
  & .card:not(.ed-way) .ed-kind-words { justify-items: start; justify-self: start; text-align: start; }
}
@container editor (min-width: 700px) and (max-width: 899px) and (max-height: 640px) {
  & .ed-start .card:not(.ed-way) { grid-template-columns: 170px minmax(0, 1fr); gap: 10px 14px; padding: 12px 14px 14px; }
  & .ed-shapes { gap: 8px; } & .ed-shape { width: 70px; } & .ed-shape .ed-shape-pic { height: 66px; } & .ed-empty .ed-shape-pic { height: 40px; } & .ed-blank { width: 40px; height: 40px; }
}
@container editor (min-width: 700px) and (max-height: 455px) {
  & .ed-start .card:not(.ed-way) { padding: 8px 14px 10px; gap: 6px 14px; }
  & .card:not(.ed-way) > .ed-with { gap: 6px; }
  & .card:not(.ed-way) .ed-shape { padding-block: 6px; }
  & .ed-from { padding: 6px 12px; }
}
/* a page of its own in a low window: smaller pictures, and what is under them in a column beside them */
@container editor (min-width: 700px) and (max-height: 500px) {
  & .ed-start .ed-way { width: 100%; height: auto; min-height: 100%; grid-template-columns: none; gap: 8px; }
  & .ed-start .ed-way-companion { height: 100%; }
  & .ed-way-head h1 { grid-column: auto; font-size: 18px; }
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
