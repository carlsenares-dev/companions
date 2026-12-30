// "This one flashes a lot.": whether something in a file that somebody opens swaps light and dark over most of its drawing more than
// three times in a second: an animation, or what changes by itself in how a companion looks, in each of its skins. It names the plain
// case and promises nothing about any other: a pattern whose light and dark squares change places isn't named, since stripes do the
// same in a hop, nor one whose squares come and go, for what is behind them is up to the screen.
// "This one can flash a lot when it moves.": whether a player skin is one hard pattern all over (isHardPattern).
// Nothing is shown for any of it: the pictures are only counted.
import { atRest, standsAtRest } from '../engine/at-rest.js';
import { asDrawing } from '../engine/block.js';
import { hexToRgb, opaque, toLinear } from '../engine/color.js';
import { fitSkin } from '../engine/own-skin.js';
import { colorOf } from '../engine/pixels.js';
import { roundMs, roundOf } from '../engine/play-pictures.js';
import { applyPlan } from '../engine/plans.js';
import { buildCompanion } from '../engine/rig.js';
import { lookFor } from '../engine/skins.js';

const SWAP = 0.1;                             // how much lighter or darker, from black (0) to white (1): what counts as a flash in WCAG 2.2
const CHANGES = 7, SECOND = 1000;             // there and back three times are six changes
const OFTEN = 40, LONG = 5000;                // ms: nothing in a file changes faster by itself (engine/design-check.js), and so long that is looked at (a light flickers by chance)
const seen = new Map();                       // a color -> { light: from 0 to 1, isRed: whether it is a strong red, pure: how much red is in it that nothing else has }
function seenAs(color) {
  if (!seen.has(color)) {
    const [r, g, b] = hexToRgb(color.slice(0, 7)).map(v => toLinear(v / 255));
    if (seen.size > 5000) seen.clear();
    seen.set(color, { light: 0.2126 * r + 0.7152 * g + 0.0722 * b, isRed: r > 0.2 && r >= 0.8 * (r + g + b), pure: Math.max(0, r - g - b) });
  }
  return seen.get(color);
}

// file: what readKept gave of a companion, a skin or an animation (engine/made-file.js). of: the design of the companion that a skin is for.
export function flashesALot({ design, play, colors, skin }, of) {
  if (play) return isFlashing(picturesOf(play.pictures.map(({ art, ms }) => [art, ms]), play, colors));
  if (skin) return !!of && changesALot({ ...of, skins: { ...of.skins, [skin.id]: fitSkin(skin, of).skin } }, skin.id);
  if (!design) return false;                  // (nothing of a color, a block or a hat moves)
  const its = asDrawing(applyPlan(design)), { body, plays = [] } = its, looksOf = view => (view === 'side' ? body.side?.variants : body.variants);
  return plays.some(play => isFlashing(picturesOf(play.steps.map(([look, ms]) => [looksOf(play.view)?.[look]?.art ?? [], ms]), play, body.palette)))
    || ['original', ...Object.keys(its.skins ?? {})].some(key => !its.skins?.[key]?.off && changesALot(its, key));
}

// ---------- what changes light and dark ----------
// The pictures of an animation one after the other: [how light each square is, by its place from the middle of the feet; ms]. One round
// and a second more: then every second there can be was seen. One that plays a number of rounds ("times") is over after those.
function* picturesOf(steps, { back, times = Infinity }, colors) {
  const pictures = steps.map(([art]) => new Map(art.flatMap((row, r) => [...row].flatMap((letter, c) => (/^#[\da-f]{6}/i.test(colors[letter]) ? [[`${c - (row.length >> 1)},${r - art.length}`, seenAs(colors[letter]).light]] : [])))));
  const round = roundOf({ steps, back }), ms = roundMs({ steps, back }), end = Math.min(times * ms, ms + SECOND);
  for (let at = 0, n = 0; at < end; n++) { const i = round[n % round.length]; yield [pictures[i], steps[i][1]]; at += steps[i][1]; }
}
// Whether it does in that skin while the companion only stands there: its body's own pictures ("cycle"), a light that flickers
// ("flicker"), and the colors of a skin that move. As the engine draws it, from the front and from the side.
export function changesALot(design, key) {
  const look = lookFor(design, key), its = asDrawing(look.design || design);
  if (!its.body.cycle && !its.body.flicker && !look.fx) return false;
  return ['front', 'side'].some(view => { const rest = standsAtRest(its, view); return !!rest && isFlashing(momentsOf(its, { ...rest.pose, pace: 1, extra: look.extra, eyeColors: look.eyes }, look)); });
}
function* momentsOf(design, pose, look) {
  for (let now = 0; now < LONG; now += OFTEN) {
    const picture = new Map();
    for (const [c, r, tag, ink] of buildCompanion(design, pose, now).px) { const color = colorOf(tag, c, r, now, look, ink); if (opaque(color)) picture.set(c * 1024 + r, seenAs(color).light); }
    yield [picture, OFTEN];
  }
}
function isFlashing(pictures) {
  const changes = [];
  let before = null, at = 0, way = 0;         // way: where most of it went last: 1 lighter, -1 darker
  for (const [picture, ms] of pictures) {
    const now = before ? wayFrom(before, picture) : 0;
    if (now && now !== way) {
      if (at - changes.at(1 - CHANGES) < SECOND) return true;
      changes.push(at);
      way = now;
    }
    before = picture;
    at += ms;
  }
  return false;
}
// Whether more than half of a picture gets lighter (1) or darker (-1) with the next one, less what goes the other way; else 0.
function wayFrom(before, after) {
  let sum = 0;
  for (const [place, is] of after) if (before.has(place) && Math.abs(is - before.get(place)) >= SWAP) sum += Math.sign(is - before.get(place));
  return Math.abs(sum) > after.size / 2 ? Math.sign(sum) : 0;
}

// ---------- a hard pattern ----------
// A check, or stripes one square wide, looks harmless as long as it stands still, and flashes when a move swings it about. The still
// drawing tells it: how many neighbors differ hard, side by side or one above the other, whichever are more. Of such patterns it is
// 84 % and more, of ordinary skins 51 % at most. (Known: broad stripes aren't told from a striped shirt.)
const HARD = 0.5, TOO_MANY = 0.67, APART = 1 / 16;   // HARD: apart in light. APART: or only one of them is a strong red, and by so much
const differHard = (a, b) => Math.abs(a.light - b.light) >= HARD || (a.isRed !== b.isRed && Math.abs(a.pure - b.pure) > APART);
export function hardShare(design) {
  const { squares } = atRest(applyPlan(design), 'front') ?? { squares: new Map() }, at = new Map([...squares.values()].map(({ c, r, color }) => [`${c},${r}`, { c, r, ...seenAs(color) }]));
  return Math.max(...[[1, 0], [0, 1]].map(([right, down]) => {
    const pairs = [...at.values()].flatMap(one => { const next = at.get(`${one.c + right},${one.r + down}`); return next ? [differHard(one, next)] : []; });
    return pairs.filter(Boolean).length / (pairs.length || 1);
  }));
}
export const isHardPattern = design => hardShare(design) >= TOO_MANY;
