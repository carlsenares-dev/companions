// Beginnings for an animation somebody makes of a companion: a few pictures of it that already move, to change squares
// from. And what goes with the pictures and nobody should have to say: how long it takes, how far it goes, where a hat
// sits.
//
//   beginnings(figure, { design, view, floats, more }) → [{ id, as, view }], those this body can have, in the order they are
//                                                    offered. as: the moments each suits, of those the companion has
//   begin(id, figure, { design, view, floats, as }) → a play as cleanPlay (engine/own-file.js) takes it, only without its
//                                                    "id" and "name", or null: it can't be made on this body
//   headOn(figure, design, view)                   → where a hat sits on the figure: { cols: [c, c], top }
//   headIn(figure, head, art)                      → where it sits in a picture, or null: there is nothing to see
//   withHeads(play, figure, head)                  → the play with that in every picture that says nothing about it
//   retimed(play, { design, floats, as, set })     → { play, less }: its numbers after its pictures or its moment changed, or
//                                                    { play: null, less: [], why }: it can't be for that moment
//   readyPictures(design, view, { colors, more })  → every picture those beginnings can have, one after the other, to know which square
//                                                    is which in an animation that began with one (engine/play-paint.js)
//   hasMoment(as, design, floats)                  → whether the companion ever does that at all
//
//   figure   the companion as it stands (standingFigure in standing.js), from that view. null: no beginnings
//   design   the one the figure was made of, and `view` the one it was made for: which square lies over which is asked of
//            the rig. From the side it faces right, and what is made from it is mirrored for the other way
//   floats   whether it's one that hovers: then it flies, else it walks (not one that never does: Corner). For flying the view
//            it flies in is the right one
//
//   hop      idle, dance, pointer, win, fight, attack    down, up into the air and down again (the landing hits)
//   bump     fight, attack       where the view can mirror: back and down, forward to hit, then back to standing
//   breathe  idle, dance, sleep, fly    two pictures, the second a row lower
//   wave     idle, dance         the arm furthest to the right goes up and waves twice
//   step     walk                from the side: its legs go forward and back in turn. With two legs or more to be seen
//                                (What moves has to be seen moving. An arm of which hardly anything shows once it's raised
//                                doesn't wave, and legs whose feet can't be told apart, or that look the same in both
//                                halves, don't step.)
//   still    all it has          it as it stands, to do it all by hand
//
//   more     Also offer the movements in MORE below. begin knows them by name either way. Only ask for their paint
//            maps for animations made with them: even a close match can change the paint of an older animation.
//            These beginnings include the head in each picture. Its movement can differ from that of the eyes.
//
// Down is, for one with legs, all of it but these a row lower. Where that can't be (it has none, nothing of them would be
// left, or an arm or a staff stands on the ground already) one row of its body goes and what is above comes down.
//
// All pictures of a play have one size: the figure's and the room the movement needs, its middle in the middle and its
// ground the lowest row. Where they would be larger than a picture can be it moves less, and one of which nothing is left
// isn't offered. Flying they have the size and place of the main drawing: for one with something that reaches out of that
// (wings, arms) there is no beginning to fly, since it couldn't be in it whole.
// What is made keeps together: nothing comes off that wasn't off before, and its eyes stay as they are, all moved alike. Only
// an arm that lies over a corner of an eye is behind it here, or the engine couldn't blink in that picture.
//
// A beginning is made of the companion's own look. What somebody colored in a skin of their own, down to a single square,
// isn't in it yet: the pictures are of the companion as it came, whatever it wears. And where a companion has a left side
// drawn by itself (Marigold's bowl), a picture from the side shows the right side mirrored when it goes left: there is one
// list of pictures for both ways.
//
// Pure: nothing from the browser, and neither the design nor the figure is changed.

import { laidFlat, mainOf, squareOf, underLimb } from './at-rest.js';
import { asDrawing } from './block.js';
import { eyeSize } from './careful.js';
import { possible, walks, walkStyle } from './catalog.js';
import { toLab } from './color.js';
import { LARGEST } from './made-source.js';
import { LONGEST } from './play-moments.js';
import { mirrors, roundMs as roundOfSteps } from './play-pictures.js';
import { withPlaces } from './play-paint.js';
import { buildCompanion } from './rig.js';
import { lookFor } from './skins.js';
import { eyePlaces, figureOf, standingFigure } from './standing.js';

const LEAST = 4;                                               // squares to be seen: with fewer there is no animation
const PAIRED = ['walk', 'fly'];                                // (they want two pictures)
const REACH = 3;                                              // squares, as far aside as lay-plays.js looks for eyes
const WAYS = {                                                 // (as: the first it has is the one it's for when nobody says which)
  bump: { as: ['fight', 'attack'], make: bump },
  hop: { as: ['idle', 'dance', 'pointer', 'win', 'fight', 'attack'], make: hop },
  breathe: { as: ['idle', 'dance', 'sleep', 'fly', 'travel'], make: breathe },
  wave: { as: ['idle', 'dance', 'pointer', 'win'], make: wave },
  step: { as: ['walk'], make: step },
  still: { as: ['idle', 'dance', 'walk', 'fly', 'sleep', 'attack', 'hop', 'travel', 'pointer', 'win', 'lose', 'fight'], make: still },
};
const MORE = {
  crouch: { as: ['idle', 'dance', 'pointer'], make: crouch },
  sit: { as: ['idle', 'sleep', 'lose'], make: sit },
  nod: { as: ['idle', 'pointer'], make: nod },
  shake: { as: ['idle', 'pointer', 'lose'], make: shake },
  look: { as: ['idle', 'pointer', 'fly'], make: look },
  stretch: { as: ['idle', 'dance', 'win'], make: stretch },
  shiver: { as: ['idle', 'pointer', 'lose'], make: shiver },
  cheer: { as: ['win', 'dance', 'idle'], make: cheer },
  clap: { as: ['win', 'dance', 'idle'], make: clap },
  point: { as: ['pointer', 'idle'], make: point },
  kick: { as: ['fight', 'attack'], make: kick },
  punch: { as: ['fight', 'attack'], make: punch },
  duck: { as: ['pointer', 'idle'], make: duck },
  land: { as: ['idle', 'pointer', 'lose'], make: land },
};
export function hasMoment(as, design, floats) {
  if (as === 'walk') return !floats && walks(design);
  if (as === 'fly') return floats;
  if (as === 'hop') return !floats && walks(design) && walkStyle(design) !== 'fly';
  if (as === 'travel') return !floats;
  if (as === 'pointer') return possible(design, 'pointer');
  if (['win', 'lose', 'fight'].includes(as)) return possible(design, 'fight.duel');
  return true;
}

export function beginnings(figure, { design, view, floats = false, more = false } = {}) {
  const list = Object.keys(WAYS).flatMap(id => {
    const as = WAYS[id].as.filter(as => begin(id, figure, { design, view, floats, as }));
    return as.length ? [{ id, as, view }] : [];
  });
  if (!more || !list.length) return list;
  const it = laidOut(figure, design, view), extra = [];
  for (const [id, way] of Object.entries(MORE)) {
    // Only flying changes the frame. Sleep can use a subset of the same pictures.
    const as = way.as.filter(one => hasMoment(one, design, floats));
    if (!as.length || !movement(it, way, as[0])) continue;
    if (as.includes('fly') && !movement(it, way, 'fly')) as.splice(as.indexOf('fly'), 1);
    extra.push({ id, as, view });
  }
  list.splice(list.length - 1, 0, ...extra);
  return list;
}

export function begin(id, figure, { design, view, floats = false, as } = {}) {
  const extra = Object.hasOwn(MORE, id), way = extra ? MORE[id] : Object.hasOwn(WAYS, id) ? WAYS[id] : null, moment = as ?? way?.as.find(one => hasMoment(one, design, floats));
  if (!figure || !way?.as.includes(moment) || !hasMoment(moment, design, floats)) return null;
  const it = laidOut(figure, design, view);
  if (!it || it.squares.size < LEAST) return null;
  if (extra) return movement(it, way, moment);
  // Each way gives its pictures with the most movement first, then with less.
  for (const { shows, back, hit } of way.make(it, moment)) {
    const arts = shows.every(([shown, , dc]) => isWhole(it, shown, dc)) && inOneFrame(it, shows.map(([shown, , dc]) => withOpenEyes(it, shown, dc)), moment);
    if (!arts) continue;
    const pictures = arts.map((art, i) => ({ art, ms: shows[i][1] }));
    return { as: moment, view, ...(back && { back }), ...numberOf(moment, pictures, back, hit), pictures };
  }
  return null;
}

// ---------- which square is which ----------
// Each: { by, squares, colors, others }.
//   by       [columns, rows] its eyes moved from where they are at rest
//   squares  a Map, its values { c, r, ch, tag, place }, counted as at rest. place: the square of a drawing it shows, { key, r, c }
//            (withPlaces), none for a limb without a drawing
//   colors   letter (ch) -> the color it has in the picture, "#rrggbb" in small letters
//   others() the same picture with other squares: where a row went and one beside it looks the same, that one can be gone as well
// colors: as for standingFigure, those the beginnings were made with. (Also those with less movement than what is offered: the companion
// can have changed a little since. What it does as it breathes is in a hop too.)
export function* readyPictures(design, view, { colors, more = false } = {}) {
  const figure = standingFigure(design, view, { colors }), it = figure && laidOut(figure, withPlaces(more ? asDrawing(design) : design), view), seen = new Set();
  if (!it) return;
  const solid = Object.fromEntries(Object.entries(figure.colors).map(([ch, color]) => [ch, color.slice(0, 7).toLowerCase()]));
  for (const make of [still, hop, step, wave, bump]) for (const { shows } of make(it)) for (const [shown, , dc] of shows) {
    if (seen.has(shown)) continue;
    const by = eyesIn(it, shown, dc);
    if (!by) continue;
    seen.add(shown);
    yield { by, squares: openEyesAt(it, shown, by), colors: solid, others: () => (alike.get(shown)?.() ?? []).map(one => withOpenEyes(it, one, dc)) };
  }
  if (!more || it.squares.size < LEAST) return;
  for (const way of Object.values(MORE)) for (const { shows } of way.make(it)) {
    if (!soundMovement(it, shows)) continue;
    for (const [shown, , dc, dr] of shows) {
      if (seen.has(shown)) continue;
      seen.add(shown);
      const by = [dc, dr], open = one => openEyesAt(it, one, by);
      yield { by, squares: open(shown), colors: solid, others: () => (alike.get(shown)?.() ?? []).map(open) };
    }
  }
}

// ---------- the figure, layer by layer ----------
// What the rig lays over each other when it stands, with its squares named by the figure's letters. A picture in the
// making is a Map as laidFlat gives it, each square with `ch`, its letter, and `place`, what the design says of that square
// (withPlaces, else nothing).
//   layers   [{ px: [[column, row, tag, place]], leg: the number of the leg it is, or missing }], the lowest first
//   bare     what shows of it without its legs
//   covered  what an arm lies over of the eyes the engine draws, as it is without the arm
//   legs     those that can be seen, from the left to the right: { layer, top, foot }: the rows it shows from and to
function laidOut(figure, design, view) {
  const rest = figureOf(design, view);
  if (!rest) return null;
  // (unmoved: the design in its own look, with nothing in it that moves by itself. No skin comes into a beginning, as said above.)
  const { art } = figure, { lowest, squares, pose, design: unmoved } = rest, left = -Math.floor(art[0].length / 2), top = lowest - art.length + 1, look = lookFor(design);
  const letterOf = lettersOf(figure, squares, q => art[q.r - top][q.c - left]);
  const show = layers => { const shown = laidFlat({ layers }, look); for (const q of shown.values()) { const { px } = layers[q.layer]; q.ch = letterOf(q, px); q.place = px[q.at][3]; } return shown; };
  const drawn = more => buildCompanion(unmoved, { ...pose, ...more }, 0).layers.map(flat);
  // It with an arm in another pose. without: the same with that arm gone, and then what this pose adds lies over it all.
  const turned = (more, without) => {
    const all = drawn(more), [first, last] = without ? added(all, drawn(without)) : [0, 0];
    return show(asLayers([...all.slice(0, first), ...all.slice(last), ...all.slice(first, last)]));
  };
  const plain = drawn({}), layers = withLegs(plain, drawn({ legs: 'none' })), stands = show(layers), bare = show(layers.filter(({ leg }) => leg === undefined));
  const all = rest.parts.eyes.flat(), eyes = all.map(({ c, r }) => stands.get(squareOf(c, r)));
  // (The engine's eyes lie in one layer, on the body.)
  const under = all.find(q => q.engine), hidden = under ? rest.lies.flatMap(own => [...own]).filter(at => !squares.get(at)?.engine) : [];
  const face = hidden.length ? show(asLayers([plain[under.layer]])) : null, covered = hidden.flatMap(at => face.get(at) ?? []);
  const legs = layers.flatMap(({ px, leg }, layer) => {
    if (leg === undefined) return [];
    const seen = [...stands.values()].filter(q => q.layer === layer), rows = px.filter(([c, r]) => !bare.has(squareOf(c, r)) || seen.some(q => q.c === c && q.r === r)).map(([, r]) => r);
    return seen.length ? [{ layer, from: Math.min(...seen.map(q => q.c)), top: Math.min(...rows), foot: Math.max(...rows) }] : [];
  }).sort((a, b) => a.from - b.from);
  return { design, view, figure, squares: stands, lowest, left, top, layers, bare, legs, eyes, covered, parts: rest.parts, bottom: rest.rig.bottom, loose: piecesIn(stands), show, turned, drawn };
}
const asLayers = all => all.map(px => ({ px }));
const flat = ({ px, limb }) => (px ? px.map(([c, r, tag, place]) => [c, r, tag, place]) : underLimb(limb).map(([c, r, at]) => [c, r, ...limb.px[at].slice(2, 4)]));

// Which layers `all` has more than `fewer`: they lie one over the other. [the first, the one after the last]
function added(all, fewer) {
  const first = all.length > fewer.length ? all.findIndex((px, i) => JSON.stringify(px) !== JSON.stringify(fewer[i])) : 0;
  return [first, first + all.length - fewer.length];
}
// Which layers are legs: those that aren't there without them. Thin legs lie in the body's own layer, one in each column:
// here each gets one of its own over it.
function withLegs(all, none) {
  const [first, last] = added(all, none);
  if (last > first) return all.map((px, i) => (i >= first && i < last ? { px, leg: i - first } : { px }));
  return all.flatMap(px => {
    const thin = px.filter(([, , tag]) => tag === '@legs'), cols = [...new Set(thin.map(([c]) => c))];
    return [{ px: px.filter(([, , tag]) => tag !== '@legs') }, ...cols.map((col, leg) => ({ px: thin.filter(([c]) => c === col), leg }))];
  });
}

// The letter of a square, also of one that doesn't show while it stands: that of the same thing in the figure, else of its
// color or one the eye can't tell from it. A color that nothing in the figure has can't be in a picture either (the upper end
// of an arm that is behind the body until it's raised): it gets the letter of what is nearest to it in its own layer (px), so
// an arm stays in the colors of that arm, and only without that the letter of the color that looks most like it.
function lettersOf({ colors }, squares, drawn) {
  const seen = new Map(), alike = new Map();
  for (const q of squares.values()) seen.set(q.tag, drawn(q));
  const like = color => { if (!alike.has(color)) { const ch = nearest(color, colors); alike.set(color, Object.keys(colors).find(ch => colors[ch].toLowerCase() === color) ?? (looksLike(color, colors[ch]) ? ch : null)); } return alike.get(color); };
  const beside = ({ c, r }, px) => px.filter(([, , tag]) => seen.has(tag)).map(([x, y, tag]) => [Math.hypot(x - c, y - r), tag]).sort(([a], [b]) => a - b)[0]?.[1];
  return (q, px) => seen.get(q.tag) ?? like(q.color) ?? seen.get(beside(q, px)) ?? nearest(q.color, colors);
}
const apart = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);   // how different two colors look (color.js)
const looksLike = (one, other) => apart(toLab(one), toLab(other)) < 0.1;     // so little that the eye can't tell them apart
function nearest(color, colors) {
  const lab = toLab(color), far = ch => apart(lab, toLab(colors[ch]));
  return Object.keys(colors).reduce((best, ch) => (far(ch) < far(best) ? ch : best));
}

// ---------- the ways ----------
// Each yields { shows: [[picture, ms, columns (0 by default)], ...], back, hit }, the pictures as Maps.
function shifted(shown, dr, dc = 0) {
  const out = new Map();
  for (const q of shown.values()) {
    const c = q.c + dc, r = q.r + dr;
    out.set(squareOf(c, r), { ...q, c, r });
  }
  return out;
}

function canShift(it) {
  const { body } = asDrawing(it.design);
  if (body.fit === 'careful') {
    // At rest the rig clips eyes at the edge. A wider frame would bring the clipped pixels into view.
    const art = mainOf(it.design, it.view), def = { ...body.eyes, ...(it.view === 'side' && body.side.eye) };
    const [wide] = eyeSize(def);
    if (eyePlaces(body, it.view).some(([c]) => c < 0 || c + wide > art[0].length)) return false;
  }
  return true;
}
function* bump(it) {
  if (!mirrors(it, it.design) || !canShift(it)) return;
  const down = lowered(it) || it.squares, windup = shifted(down, 0, -1), near = shifted(it.squares, 0, 1);
  if (alike.has(down)) alike.set(windup, () => alike.get(down)().map(one => shifted(one, 0, -1)));
  const stand = [it.squares, 180];
  for (let far = REACH; far > 0; far--) {
    const dart = far === 1 ? near : shifted(it.squares, 0, far);
    const recover = far === 1 ? [it.squares, 100] : [near, 100, 1];
    yield { shows: [stand, [windup, 160, -1], [dart, 100, far], recover, stand], hit: 2 };
  }
}

function* hop(it) {
  const down = lowered(it), air = { 1: shifted(it.squares, -1), 2: shifted(it.squares, -2) };
  for (const high of [2, 1]) {
    const jump = [[air[1], 80], [air[high], 130], [air[1], 80]];
    const shows = down ? [[it.squares, 180], [down, 110], ...jump, [down, 90]] : [[it.squares, 220], ...jump, [it.squares, 160]];
    yield { shows, hit: shows.length - 1 };
  }
}

const BREATH = { idle: 500, dance: 500, sleep: 1200, fly: 400, travel: 400 };   // ms a picture
function* breathe(it, as) {
  const down = lowered(it);
  if (down) yield { shows: [[it.squares, BREATH[as]], [down, BREATH[as]]], back: true };
}

// Its arm as the rig turns it, with what it holds: held out, then straight up. The rig draws an arm behind the body, where
// a large head can hide it when it's up: then it goes over that.
function* wave(it) {
  const arm = it.parts.arms.at(-1), poses = ['armR', 'armL'], less = arm && poses.map(which => it.turned({ [which]: 'none' }));
  const at = arm ? less.findIndex(without => arm.some(q => without.get(squareOf(q.c, q.r))?.tag !== q.tag)) : -1;
  if (at < 0) return;
  // It has to have gone somewhere else, for the eye too: an arm in the color of the belly it lies on waves in vain. And there
  // half of it has to stand out from what is behind it, or as much as at rest where that is less (a hand on an arm in the
  // color of the body): not one that ends up behind its head.
  const enough = Math.max(3, arm.length / 2), changed = (one, other) => differing(one, other, it.figure.colors), moved = (one, other) => changed(one, other) >= enough;
  const least = Math.max(2, Math.min(arm.length / 2, changed(it.squares, less[at]))), seen = shown => changed(shown, less[at]) >= least;
  const turned = pose => [false, true].map(over => it.turned({ [poses[at]]: pose }, over ? { [poses[at]]: 'none' } : null)).find(shown => seen(shown) && moved(shown, it.squares) && isWhole(it, shown));
  const out = turned('hold'), up = turned('up');
  if (out && up && moved(out, up)) yield { shows: [[it.squares, 200], [out, 120], [up, 200], [out, 140], [up, 200], [out, 140]] };
  for (const one of [up, out]) if (one) yield { shows: [[it.squares, 250], [one, 250], [it.squares, 250], [one, 250]] };
}
// How many squares two pictures don't have alike. colors: those of its letters, to count only what the eye can tell apart.
function differing(one, other, colors) {
  const same = (a, b) => a === b || (!!colors && !!b && looksLike(colors[a], colors[b]));
  return [...one].filter(([at, q]) => !same(q.ch, other.get(at)?.ch)).length + [...other.keys()].filter(at => !one.has(at)).length;
}

const PACE = 150;                                              // ms a picture (walking only their proportions count)
function* step(it) {
  if (it.view !== 'side' || it.legs.length < 2) return;
  const long = Math.max(...it.legs.map(({ top, foot }) => foot - top + 1)), ways = [];
  for (const low of [1, 0]) {
    const together = onLegs(it, low);
    if (!together) continue;
    for (let far = Math.min(3, Math.ceil(long * 0.6)); far > 0; far--) {
      const [one, other] = [far, -far].map(by => onLegs(it, low, i => (i % 2 ? -by : by)));
      if (one && other && isStep(it, one, other)) ways.push({ one, other, shows: Math.min(differing(one, together), differing(other, together)) });
    }
    if (ways.length) break;
  }
  // (Legs that go past each other can end where the others stood: then it's another stride that shows.)
  for (const { one, other } of ways.sort((a, b) => b.shows - a.shows)) yield { shows: [one, it.squares, other, it.squares].map(shown => [shown, PACE]) };
}

// Whether a step can be seen: its two halves don't look the same, and in one of them the feet can be told apart: each stands
// by itself, still between the same two as at rest, but for one pair at most that met on its way. (With four legs the two in
// the middle often do. Where there are so many so close together that more of them meet, nobody can say which foot went
// where, and of two feet that never part nobody sees a step.)
function isStep({ legs, figure: { colors } }, one, other) {
  // The first and the last column of a foot, or none where its leg is behind another.
  const footOf = (shown, { layer }) => { const its = [...shown.values()].filter(q => q.layer === layer), low = Math.max(...its.map(q => q.r)), cols = its.filter(q => q.r === low).map(q => q.c); return cols.length ? [[Math.min(...cols), Math.max(...cols)]] : []; };
  const alone = shown => legs.flatMap(leg => footOf(shown, leg)).filter(([from], i, feet) => !i || from > feet[i - 1][1] + 1).length;
  return differing(one, other, colors) >= legs.length && Math.max(alone(one), alone(other)) >= Math.max(2, legs.length - 1);
}

function* still(it, as) {
  const one = [it.squares, as === 'sleep' ? BREATH.sleep : 200];
  yield { shows: PAIRED.includes(as) ? [one, one] : [one] };
}

// ---------- more movements ----------
// [squares, ms, eye column and row offsets, head offset]. Unlike a guess from matching letters these offsets
// also describe a face with two eyes the same color as a neighboring square.
const frame = (shown, ms, dc = 0, dr = 0, head = [dc, dr]) => [shown, ms, dc, dr, head];
const restFor = (it, ms) => frame(it.squares, ms);
function soundPose(it, shown, dc, dr) {
  if (shown.size < LEAST || Math.abs(dc) > REACH || (it.eyes.length && Math.abs(dr) > REACH)) return false;
  if (!it.eyes.every(q => shown.get(squareOf(q.c + dc, q.r + dr))?.ch === q.ch)) return false;
  const open = openEyesAt(it, shown, [dc, dr]);
  return (dr < 0 || edgesOf(open.values()).bottom === it.lowest) && piecesIn(open) <= it.loose;
}
function soundMovement(it, shows) {
  const checked = new Set();
  for (const [shown, , dc, dr] of shows) {
    if (checked.has(shown)) continue;
    checked.add(shown);
    if (!soundPose(it, shown, dc, dr)) return false;
  }
  return true;
}
function movement(it, way, as) {
  const head = headOn(it.figure, it.design, it.view);
  for (const { shows, back, hit } of way.make(it)) {
    if (!soundMovement(it, shows)) continue;
    const arts = inOneFrame(it, shows.map(([shown, , dc, dr]) => openEyesAt(it, shown, [dc, dr])), as);
    if (!arts || arts.some((art, i) => i && art.every((row, r) => row === arts[i - 1][r]))) continue;
    let pictures = arts.map((art, i) => {
      const [, ms, , , [dc, dr]] = shows[i], right = dc + (art[0].length - it.figure.art[0].length) / 2;
      const top = head.top + dr + art.length - it.figure.art.length + (as === 'fly' ? it.figure.under : 0);
      return { art, ms, head: inside({ cols: head.cols.map(c => c + right), top }, art) };
    });
    // Sleep loops for the whole nap. Keep only the seated pose, in the same frame.
    if (way.make === sit && as === 'sleep') pictures = pictures.slice(-1);
    return { as, view: it.view, ...(back && { back }), ...numberOf(as, pictures, back, hit), pictures };
  }
  return null;
}

// Shorten the legs first. Then take whole rows out of quiet bands, choosing again after each cut
// so a thin detail cannot disappear. Keep the face together, including the row under the eyes.
function shorter(it, { shown: base, dr, hat }, depth, deep) {
  const { top, lowest, left, figure: { art }, design: { body } } = it;
  const rows = new Map(), kept = new Set([lowest, top + depth]);
  const eyes = [...it.eyes, ...it.covered].map(q => q.r + dr), first = Math.min(...eyes), last = Math.max(...eyes);
  const crown = top + headOn(it.figure, it.design, it.view).top + hat;
  // On a deep crouch share the cuts between forehead and belly. Even if the
  // engine cannot locate the head, the eyes stay within its search at rest.
  const above = depth - dr, forehead = deep && dr > above;
  const leg = Math.min(lowest, ...it.legs.map(one => one.top + depth));
  for (const q of base.values()) {
    if (!rows.has(q.r)) rows.set(q.r, Array(art[0].length).fill('.'));
    rows.get(q.r)[q.c - left] = q.ch;
    if (q.tag.length === 2 && body.hat?.letters.includes(q.tag[1])) kept.add(q.r);
  }
  const choices = [], spare = [];
  for (const [r, row] of rows) {
    if (kept.has(r) || r >= leg || (r >= first && r <= last + 1)) continue;
    if (eyes.length && (r < first ? above >= (deep ? REACH : 1) : dr >= REACH)) continue;
    const before = rows.get(r - 1), after = rows.get(r + 1);
    if (!before || !after) continue;
    const changes = other => row.filter((ch, c) => ch !== other[c]).length;
    const change = Math.min(changes(before), changes(after));
    const different = row.map((ch, c) => ch !== '.' && ch !== before[c] && ch !== after[c] ? c : -1).filter(c => c >= 0);
    if (different.length) {
      // On a rounded hem or wheel the same shade may continue diagonally or
      // reappear across a highlight. Allow one such cut, well below the face,
      // only when there is no plain band. Never lose a color or the end of an arm.
      if (depth || r <= last + 2 || change > 3 || it.parts.arms.flat().some(q => q.r === r)) continue;
      const nearby = c => [-2, -1, 1, 2].some(d => rows.get(r + d)?.slice(Math.max(0, c - 1), c + 2).includes(row[c]));
      if (different.every(nearby)) spare.push({ r, cost: change + different.length });
      continue;
    }
    if (r < first && above && change) continue;
    const cost = change + (eyes.length && (r < first) !== forehead ? row.length : 0);
    choices.push({ r, cost });
  }
  const without = gone => {
    const out = new Map();
    for (const q of base.values()) if (q.r !== gone) {
      const r = q.r + (q.r < gone ? 1 : 0);
      out.set(squareOf(q.c, r), { ...q, r });
    }
    return out;
  };
  const candidates = choices.length ? choices : spare;
  for (const { r } of candidates.sort((a, b) => a.cost - b.cost || b.r - a.r)) {
    const shown = without(r), down = dr + (r > last ? 1 : 0);
    if (!soundPose(it, shown, 0, down)) continue;
    alike.set(shown, () => {
      const same = [];
      for (const by of [-1, 1]) for (let i = r + by; rows.get(i)?.join('') === rows.get(r).join(''); i += by) same.push(i);
      return same.slice(0, OTHERS).map(without);
    });
    return { shown, dr: down, hat: hat + (r >= crown ? 1 : 0), lastCut: candidates === spare };
  }
}
function dips(it) {
  if (it.dips) return it.dips;
  const depth = Math.min(it.eyes.length ? 2 * REACH : 8, Math.max(1, Math.round(it.figure.art.length * 0.18))), poses = [];
  const low = Math.min(depth, it.eyes.length ? REACH : depth, ...it.legs.map(({ top, foot }) => foot - top));
  if (it.legs.length) for (let dr = 1; dr <= low; dr++) {
    const shown = onLegs(it, dr);
    if (!shown) break;
    poses.push({ shown, dr, hat: dr });
  }
  while (poses.length < depth) {
    const previous = poses.at(-1) ?? { shown: it.squares, dr: 0, hat: 0 };
    const next = shorter(it, previous, poses.length, depth > 4);
    if (!next) break;
    poses.push(next);
    if (next.lastCut) break;
  }
  // Cutting only above the eyes shortens ears or a hat while the body stands still.
  return (it.dips = poses.at(-1)?.dr ? poses : []);
}
function lowFrame(poses, ms, dc = 0) {
  const { shown, dr, hat } = poses.at(-1), pose = dc ? shifted(shown, 0, dc) : shown;
  if (dc && alike.has(shown)) alike.set(pose, () => alike.get(shown)().map(one => shifted(one, 0, dc)));
  return frame(pose, ms, dc, dr, [dc, hat]);
}
function onTheWay(poses) {
  const steps = [];
  for (let n = 2; n < poses.length; n += 2) steps.push(lowFrame(poses.slice(0, n), 90));
  return steps;
}
function* crouch(it) {
  const poses = dips(it);
  if (!poses.length) return;
  const between = onTheWay(poses);
  // With several steps down, play those steps in reverse instead of asking
  // somebody to change each of them twice.
  if (between.length > 1) yield { shows: [restFor(it, 440), ...between, lowFrame(poses, 650)], back: true };
  else yield { shows: [restFor(it, 200), ...between, lowFrame(poses, 650), ...between.reverse(), restFor(it, 240)] };
}
function* land(it) {
  const poses = dips(it);
  if (!poses.length) return;
  const air = [2, 1].map(up => frame(shifted(it.squares, -up), 90, 0, -up)), between = onTheWay(poses);
  for (const above of [air, air.slice(1)]) yield { shows: [...above, ...between, lowFrame(poses, 140), ...between.slice().reverse(), restFor(it, 420)] };
}
function* duck(it) {
  const poses = dips(it);
  if (!poses.length || !canShift(it)) return;
  const between = onTheWay(poses);
  for (const dc of [-2, -1]) {
    yield { shows: [restFor(it, 180), ...between, lowFrame(poses, 260, dc), lowFrame(poses, 100), ...between.slice().reverse(), restFor(it, 250)] };
  }
}
function* shiver(it) {
  if (!canShift(it)) return;
  const left = frame(shifted(it.squares, 0, -1), 80, -1), right = frame(shifted(it.squares, 0, 1), 80, 1);
  yield { shows: [restFor(it, 180), left, right, left, right, left, right, restFor(it, 350)] };
}

// Lengthen a quiet band of the body below the face. Keep the whole row together, including its paint.
function* stretch(it) {
  const { art, parts } = it.figure, last = Math.max(0, ...parts.eyes.flat().map(([, r]) => r));
  const hips = Math.min(art.length, ...parts.legs.flat().map(([, r]) => r));
  const rows = [];
  for (let r = last + 1; r < hips; r++) {
    if (!/[^.]/.test(art[r])) continue;
    const cost = by => [...art[r]].filter((ch, c) => ch !== art[r + by]?.[c]).length;
    const change = Math.min(cost(-1), cost(1));
    if (it.view === 'side' && (change || /[^.]\.+[^.]/.test(art[r]))) continue;
    rows.push({ r, cost: change });
  }
  const best = rows.sort((a, b) => a.cost - b.cost || b.r - a.r)[0];
  if (!best) return;
  const taller = (row, n) => {
    const out = new Map();
    for (const q of it.squares.values()) {
      const from = q.r <= row + it.top ? q.r - n : q.r, to = q.r === row + it.top ? q.r : from;
      for (let r = from; r <= to; r++) out.set(squareOf(q.c, r), { ...q, r });
    }
    return out;
  };
  const poses = [];
  for (let n = 1; n <= Math.min(2, LARGEST - art.length, Math.ceil(art.length / 8)); n++) {
    const shown = taller(best.r, n);
    alike.set(shown, () => rows.filter(({ r }) => r !== best.r && art.slice(Math.min(r, best.r), Math.max(r, best.r) + 1).every(row => row === art[r])).slice(0, OTHERS).map(({ r }) => taller(r, n)));
    poses.push(frame(shown, 130, 0, -n));
  }
  while (poses.length) {
    const high = poses.pop();
    yield { shows: [restFor(it, 200), ...poses, frame(high[0], 480, 0, high[3]), ...poses.slice().reverse(), restFor(it, 250)] };
  }
}

function canBlink(it) {
  if (!it.eyes.length || it.covered.length || !canShift(it)) return false;
  if (it.parts.eyes.length > 2 || eyePlaces(asDrawing(it.design).body, it.view).length > 2) return false;
  if (it.blinks === undefined) {
    const shut = it.turned({ blink: true });
    it.blinks = it.eyes.some(q => q.color !== shut.get(squareOf(q.c, q.r))?.color);
  }
  return it.blinks;
}

// Without a neck, look for a plain field around the eyes. Follow it down to the
// mouth and cheeks. A patterned face or marks running into the body are ambiguous.
function plainFace(it) {
  const { left, right, top, bottom } = edgesOf(it.eyes);
  const eyes = new Map(it.eyes.map(q => [squareOf(q.c, q.r), q]));
  const limbs = new Set([it.parts.arms, it.parts.legs, it.parts.tail, it.parts.hanging].flat(2).map(q => squareOf(q.c, q.r)));
  const at = (c, r) => limbs.has(squareOf(c, r)) ? undefined : it.squares.get(squareOf(c, r));
  const plain = at(left - 1, top);
  if (!plain) return;
  const clear = c => {
    for (let r = top; r <= bottom; r++) if (!eyes.has(squareOf(c, r)) && at(c, r)?.ch !== plain.ch) return false;
    return true;
  };
  for (let c = left - 1; c <= right + 1; c++) if (!clear(c)) return;
  const reach = Math.max(2, bottom - top), marks = new Map(eyes);
  let from = left - 1, to = right + 1;
  while (left - from < reach && clear(from - 1)) from--;
  while (to - right < reach && clear(to + 1)) to++;
  for (let r = bottom + 1; r <= bottom + Math.max(2, bottom - top); r++) {
    const row = Array.from({ length: to - from + 1 }, (_, i) => at(from + i, r));
    if (row.some(q => !q) || row.filter(q => q.ch === plain.ch).length < row.length / 2) {
      if (r === bottom + 1) return;
      break;
    }
    if (row[0].ch !== plain.ch && at(from - 1, r)?.ch === row[0].ch) break;
    if (row.at(-1).ch !== plain.ch && at(to + 1, r)?.ch === row.at(-1).ch) break;
    for (const q of row) if (q.ch !== plain.ch) marks.set(squareOf(q.c, r), q);
  }
  return (dc, dr, ms) => {
    const shown = new Map(it.squares);
    for (const [key, { c, r }] of marks) {
      const dest = at(c + dc, r + dr);
      if (!dest) return;
      // Only a cheek can reach the shaded rim. Eyes stay on the face.
      if (!marks.has(squareOf(dest.c, dest.r)) && dest.ch !== plain.ch && (eyes.has(key) || !dc || c !== from && c !== to)) return;
      shown.set(key, { ...plain, c, r, place: undefined });
    }
    return frame(new Map([...shown, ...shifted(marks, dr, dc)]), ms, dc, dr, [0, 0]);
  };
}

// Where a neck is marked move the entire head, including the place for a hat.
function headPart(it) {
  const { body } = asDrawing(it.design), { neck } = it.view === 'side' ? body.side : body;
  if (!canBlink(it)) return;
  if (!neck) return plainFace(it);
  const { left, top } = placeOfMain(it);
  const inside = q => neck.head.some(([a, b, last]) => q.c >= left + a && q.c <= left + b && q.r <= top + last);
  if (!it.eyes.every(inside)) return;
  const limbs = new Set([it.parts.arms, it.parts.legs, it.parts.tail, it.parts.hanging].flat(2).map(q => squareOf(q.c, q.r)));
  const head = new Map(), trunk = new Map();
  for (const [at, q] of it.squares) (inside(q) && !limbs.has(at) ? head : trunk).set(at, q);
  if (trunk.size < head.size / 5 || edgesOf(trunk.values()).bottom !== it.lowest) return;
  return (dc, dr, ms) => frame(new Map([...trunk, ...shifted(head, dr, dc)]), ms, dc, dr);
}
function* nod(it) {
  const move = headPart(it);
  if (move) {
    const dip = move(0, 1, 150) ?? move(0, -1, 150);
    if (dip) yield { shows: [restFor(it, 200), dip, restFor(it, 130), dip, restFor(it, 350)] };
  }
}
function* shake(it) {
  const move = headPart(it);
  if (!move || mirrors(it, it.design)) return;
  const left = move(-1, 0, 100), right = move(1, 0, 100);
  if (!left || !right) return;
  yield { shows: [restFor(it, 200), left, right, left, right, restFor(it, 300)] };
}

// Slide both eyes on a plain stretch of face. The newly exposed strip has the face color, without borrowing
// a painted square from the other side. The head stays put.
function* look(it) {
  if (!canBlink(it)) return;
  const at = (q, dc = 0) => squareOf(q.c + dc, q.r), eyes = new Set(it.eyes.map(q => at(q)));
  const face = new Map(), arms = new Set(it.parts.arms.flat().map(q => at(q)));
  for (const q of it.eyes) {
    for (const dc of [-1, 1]) for (const [x, y] of BESIDE) {
      const beside = squareOf(q.c + dc + x, q.r + y);
      if (!it.squares.has(beside) || arms.has(beside)) return;
    }
    const next = dc => {
      let n = dc;
      while (eyes.has(at(q, n))) n += dc;
      if (!arms.has(at(q, n))) return it.squares.get(at(q, n));
    };
    const l = next(-1), r = next(1);
    if (!l || !r || l.ch !== r.ch || l.ch === q.ch) return;
    face.set(at(q), { ...l, c: q.c, place: undefined });
  }
  const glance = dc => {
    const shown = new Map([...it.squares, ...face]);
    for (const q of it.eyes) shown.set(at(q, dc), { ...q, c: q.c + dc });
    return frame(shown, 450, dc, 0, [0, 0]);
  };
  const left = glance(-1), right = glance(1);
  if (differing(left[0], right[0], it.figure.colors) >= 2) yield { shows: [restFor(it, 200), left, restFor(it, 120), right, restFor(it, 300)] };
}

// Use the rig's right angle turns. The hand must stick out past the body, even if the sleeve is the same color.
function reaches(it) {
  if (!it.parts.arms.length || it.design.body.arms?.grip || it.design.body.arms?.gripL) return;
  const out = it.turned({ armR: 'hold' }), right = edgesOf(it.squares.values()).right;
  if (edgesOf(out.values()).right <= right || differing(it.squares, out, it.figure.colors) < 3) return;
  return out;
}
function* point(it) {
  if (!mirrors(it, it.design)) return;
  if (it.view === 'front') {
    const out = reaches(it);
    if (out) yield { shows: [restFor(it, 220), frame(out, 1050)] };
    return;
  }
  // Only the arm moves. Where it has room, ease it out and back over the chest.
  const { out, halfway } = extendedArm(it) ?? {}, start = restFor(it, 300), end = restFor(it, 320);
  if (out) {
    const hold = frame(out, 1050);
    if (halfway) {
      const near = frame(halfway(), 180);
      yield { shows: [start, near, hold, near, end] };
    }
    yield { shows: [start, hold, end] };
  }
  // A shorter reach from the original shoulder can still fit at the edge of the frame.
  if (it.design.body.arms?.style === 'block') {
    const short = reaches(it);
    if (short && (!out || differing(short, out))) yield { shows: [start, frame(short, 1050), end] };
  }
}
// In profile the shoulder can be in the middle of the chest. Let the fist come out
// in front of it with the first column of the sleeve still over the shoulder.
function extendedArm(it) {
  const { arms } = it.design.body;
  if (!it.parts.arms.length || arms?.grip || arms?.gripL) return;
  if (arms?.style !== 'block') {
    const out = it.turned({ armR: 'hold' });
    if (edgesOf(out.values()).right > edgesOf(it.squares.values()).right) return { out };
  } else if (it.view === 'front') return { out: reaches(it) };
  else {
    const plain = it.drawn({ armR: 'none' }), held = it.drawn({ armR: 'hold', armsFront: true });
    const [first, end] = added(held, plain);
    if (end !== first + 1) return;
    const base = it.show(asLayers(plain)), arm = it.show([{ px: held[first] }]);
    const { left, right, top, bottom } = edgesOf(arm.values());
    if (right - left < 2 || right - left <= bottom - top) return;
    const edge = edgesOf([...base.values()].filter(q => q.r >= top && q.r <= bottom)).right;
    if (!Number.isFinite(edge)) return;
    const across = dc => new Map([...base, ...shifted(arm, 0, dc)]);
    const distance = Math.max(0, edge - left), out = across(distance);
    if (differing(it.squares, out, it.figure.colors) < 3) return;
    const back = Math.min(distance, Math.floor((right - left) / 2));
    return { out, halfway: back ? () => across(distance - back) : null };
  }
}
function* punch(it) {
  if (!mirrors(it, it.design) || !canShift(it)) return;
  const out = extendedArm(it)?.out;
  if (!out) return;
  const ready = frame(shifted(it.squares, 0, -1), 180, -1);
  for (const dc of [2, 1]) {
    const strike = frame(shifted(out, 0, dc), 110, dc);
    yield { shows: [restFor(it, 160), ready, strike, restFor(it, 260)], hit: 2 };
  }
}
function bothArms(it, pose) {
  const { arms } = it.parts;
  if (it.view !== 'front' || arms.length !== 2) return;
  const both = it.turned({ armL: pose, armR: pose }), ends = [];
  for (const [i, arm] of arms.entries()) {
    const without = it.turned(i ? { armL: pose, armR: 'none' } : { armL: 'none', armR: pose });
    const visible = [...both.values()].filter(q => q.ch !== without.get(squareOf(q.c, q.r))?.ch);
    if (visible.length < Math.max(2, arm.length / 2)) return;
    if (pose === 'up' && Math.min(...visible.map(q => q.r)) >= Math.min(...arm.map(q => q.r))) return;
    if (pose === 'crossed') ends.push(visible.filter(q => q.c === i - 1));
  }
  if (pose === 'crossed' && !ends[0].some(q => ends[1].some(other => other.r === q.r))) return;
  if (differing(it.squares, both, it.figure.colors) >= 4) return both;
}
function* cheer(it) {
  const up = bothArms(it, 'up');
  if (!up) return;
  const high = frame(up, 240), down = restFor(it, 180);
  yield { shows: [down, high, down, high, restFor(it, 300)] };
}
function* clap(it) {
  const { arms } = it.design.body;
  if (arms?.style !== 'block' || arms.grip || arms.gripL) return;
  const meet = bothArms(it, 'crossed');
  if (!meet) return;
  const closed = frame(meet, 100), apart = restFor(it, 160);
  yield { shows: [apart, closed, apart, closed, restFor(it, 300)] };
}

// The legs in their entirety, even when one stands exactly behind the other.
function straightLegs(it) {
  const legs = it.layers.filter(one => one.leg !== undefined && one.px.length);
  if (legs.length !== 2 || it.design.body.legs?.splay || (it.view === 'side' && it.design.body.side?.splay)) return;
  return legs.map(({ px }) => ({ px, ...edgesOf(px.map(([c, r]) => ({ c, r }))) })).sort((a, b) => a.left - b.left);
}
function* sit(it) {
  const legs = straightLegs(it), rise = it.lowest - edgesOf(it.bare.values()).bottom;
  if (!legs || rise < 2 || rise > REACH) return;
  const turned = new Map(), base = shifted(it.bare, rise);
  for (const [i, { px, left, right, top, bottom }] of legs.entries()) {
    if (bottom !== it.lowest || top !== bottom - rise + 1 || right - left > rise) return;
    const sign = i || mirrors(it, it.design) ? 1 : -1, start = sign > 0 ? right : left;
    const across = px.map(([c, r, ...its]) => [start + sign * (r - top), bottom - sign * (c - start) - (right - left), ...its]);
    const foot = it.show([{ px: across }]);
    // From the front both feet must show beyond their former edges.
    if (!mirrors(it, it.design) && ![...foot.values()].some(q => sign * (q.c - start) >= 2 && !base.has(squareOf(q.c, q.r)))) return;
    for (const [at, q] of foot) turned.set(at, q);
  }
  const toe = edgesOf(turned.values()).right;
  if (toe <= legs[1].right || ![...turned.values()].some(q => q.c === toe && !base.has(squareOf(q.c, q.r)))) return;
  const low = dips(it).slice(0, 1);
  yield { shows: [restFor(it, 200), ...(low.length ? [lowFrame(low, 150)] : []), frame(new Map([...turned, ...base]), 1650, 0, rise)] };
}
function* kick(it) {
  if (!mirrors(it, it.design) || !canShift(it)) return;
  const legs = straightLegs(it);
  if (!legs || legs.some(({ top, bottom }) => bottom !== it.lowest || bottom - top < 2)) return;
  const [standing, { px, left, right, top }] = legs;
  const planted = it.show([{ px: standing.px }]), base = new Map([...planted, ...it.bare]);
  // Turn every square through a right angle, starting clear of the supporting leg.
  const start = Math.max(right, standing.right + 1), row = Math.min(it.lowest - 1, top + right - left);
  const across = px.map(([c, r, ...its]) => [start + r - top, row - (c - left), ...its]);
  const out = it.show([{ px: across }]);
  const joins = q => BESIDE.some(([dc, dr]) => base.has(squareOf(q.c + dc, q.r + dr)));
  if (pieces(out, BESIDE).length !== 1 || ![...out.values()].some(q => q.c === start && joins(q))) return;
  if (![...out.values()].some(q => q.c === start && [1, 2].every(n => out.has(squareOf(start + n, q.r)) && !base.has(squareOf(start + n, q.r))))) return;
  const low = dips(it).slice(0, 1);
  if (!low.length) return;
  const strike = frame(new Map([...base, ...out]), 150);
  // Recover over the same feet if both hips still meet the body. Otherwise step back with it.
  const torso = shifted(it.bare, 0, -1);
  const supported = legs.every(({ px, top }) => px.some(([c, r]) => r === top && torso.has(squareOf(c, r - 1))));
  const feet = it.show(it.layers.filter(one => one.leg !== undefined));
  const back = frame(supported ? new Map([...feet, ...torso]) : shifted(it.squares, 0, -1), 110, -1);
  yield { shows: [restFor(it, 180), lowFrame(low, 150), strike, back, restFor(it, 300)], hit: 2 };
}

// ---------- down ----------
const lowered = it => (it.legs.length && onLegs(it, 1)) || squeezed(it)?.shown || null;

// It with all but its legs `low` rows further down, over them, and with the foot of each visible leg moved by swing(its
// number from the left) columns: its hip stays, and between the two it goes along in proportion. null: something would
// be under the ground, nothing of a leg would be left (when they swing one can be behind another), or it would come apart.
function onLegs(it, low, swing) {
  if ([...it.bare.values()].some(q => q.r + low > it.lowest)) return null;
  const body = shifted(it.bare, low), layers = it.layers.map(({ px, leg }) => ({ px: leg === undefined ? px.map(([c, r, ...its]) => [c, r + low, ...its]) : px }));
  it.legs.forEach(({ layer, top, foot }, i) => {
    const far = swing?.(i) ?? 0, hip = top + low;
    const aside = r => (r < hip ? 0 : foot === hip ? far : Math.sign(far) * Math.round(Math.abs(far) * (r - hip) / (foot - hip)));
    // (Where the body comes down on it the leg is behind it, unless it lay over the body before.)
    layers[layer].px = layers[layer].px.filter(([c, r]) => it.bare.has(squareOf(c, r)) || !body.has(squareOf(c + aside(r), r))).map(([c, r, ...its]) => [c + aside(r), r, ...its]);
  });
  const shown = it.show(layers), left = new Set([...shown.values()].map(q => q.layer)), seen = it.legs.filter(({ layer }) => left.has(layer)).length;
  if (seen < it.legs.length / (swing ? 2 : 1)) return null;
  if (low > 1) return soundPose(it, shown, 0, low) ? shown : null;
  return isWhole(it, shown) ? shown : null;
}

// It with one row less: that row goes and all above comes down by one. Never a row with an eye in it or between two (they
// would be pulled apart), one of its hat's, one of a leg's, or the lowest. Of the others the one that shows least, rather
// under its eyes than over them. null: there is none.
function squeezed(it) {
  const { squares, eyes, lowest, left, figure: { art }, top, design: { body } } = it, rows = eyes.map(q => q.r), first = Math.min(...rows), last = Math.max(...rows), w = art[0].length;
  const kept = new Set([lowest, ...[...squares.values()].filter(q => body.hat?.letters.includes(q.tag[1]) && q.tag.length === 2).map(q => q.r), ...it.legs.flatMap(({ top, foot }) => Array.from({ length: foot - top + 1 }, (_, i) => top + i))]);
  const at = (r, c) => art[r - top]?.[c] ?? '.', cols = Array.from({ length: w }, (_, c) => c), middle = (Math.max(top, rows.length ? last : top) + lowest) / 2;
  const cost = r => {
    const changes = by => cols.filter(c => at(r, c) !== at(r + by, c)).length, only = cols.filter(c => at(r, c) !== at(r - 1, c) && at(r, c) !== at(r + 1, c)).length;
    return 2 * only + Math.min(changes(-1), changes(1)) + (r < first ? w : 0) + (r === top ? 2 * w : 0) + Math.abs(r - middle) / 100;
  };
  const all = Array.from({ length: lowest - top }, (_, i) => top + i).filter(r => !kept.has(r) && !(r >= first && r <= last)).sort((a, b) => cost(a) - cost(b));
  const without = gone => new Map([...squares.values()].filter(q => q.r !== gone).map(q => { const r = q.r < gone ? q.r + 1 : q.r; return [squareOf(q.c, r), { ...q, r }]; }));
  for (const gone of all) {
    const shown = without(gone), beside = by => { const rows = []; for (let r = gone + by; art[r - top] === art[gone - top]; r += by) rows.push(r); return rows; };
    if (!isWhole(it, shown) || holesIn(shown) > holesIn(squares)) continue;
    alike.set(shown, () => [...beside(-1), ...beside(1)].sort((a, b) => Math.abs(a - gone) - Math.abs(b - gone)).slice(0, OTHERS).map(without));
    return { shown, gone };
  }
  return null;
}

// A picture with one row less -> what gives it with another row gone, for the next few that look the same (readyPictures).
const alike = new WeakMap(), OTHERS = 5;

// ---------- whether a picture is sound ----------
// Nothing came off, and its eyes are all there, moved alike and as far as the engine looks for them (lay-plays.js).
const isWhole = (it, shown, dc) => shown.size >= LEAST && piecesIn(shown) <= it.loose && !!eyesIn(it, shown, dc);
// The template knows how far it moved sideways. Look for its eyes in that column, as far as the engine can find them.
function eyesIn({ eyes }, shown, dc = 0) {
  if (Math.abs(dc) > REACH) return;
  const dr = [0, 1, -1, -2].find(dr => eyes.every(q => shown.get(squareOf(q.c + dc, q.r + dr))?.ch === q.ch));
  if (dr !== undefined) return [dc, dr];
}
// The engine blinks in a picture by drawing the eyes itself, and it draws them over all of it. An eye an arm lies over
// couldn't be drawn like that, and it would stare in all of the pictures: so there the eye lies over the arm.
function withOpenEyes(it, shown, dc) {
  return it.covered.length ? openEyesAt(it, shown, eyesIn(it, shown, dc)) : shown;
}
function openEyesAt(it, shown, [dc, dr]) {
  if (!it.covered.length) return shown;
  return new Map([...shown, ...it.covered.map(q => {
    const c = q.c + dc, r = q.r + dr;
    return [squareOf(c, r), { ...q, c, r }];
  })]);
}
const AROUND = [[-1, -1], [0, -1], [1, -1], [-1, 0], [1, 0], [-1, 1], [0, 1], [1, 1]], BESIDE = AROUND.filter(([c, r]) => !c || !r);
// Its squares by the pieces they hang together in, also at a corner.
function pieces(squares, beside = AROUND) {
  const left = new Map(squares), out = [];
  for (const [at, first] of left) {
    const piece = [first];
    left.delete(at);
    for (const { c, r } of piece) for (const [dc, dr] of beside) { const next = squareOf(c + dc, r + dr), q = left.get(next); if (q) { left.delete(next); piece.push(q); } }
    out.push(piece);
  }
  return out;
}
// How many of them there are. (Asked of every picture there could be, so it's counted on a grid with an empty edge around it.)
function piecesIn(shown) {
  const { left, right, top, bottom } = edgesOf(shown.values()), wide = right - left + 3, grid = new Uint8Array(wide * (bottom - top + 3)), beside = AROUND.map(([c, r]) => r * wide + c), next = [];
  for (const { c, r } of shown.values()) grid[(r - top + 1) * wide + c - left + 1] = 1;
  const take = at => { if (grid[at]) { grid[at] = 0; next.push(at); } };
  let n = 0;
  for (let first = 0; first < grid.length; first++) if (grid[first]) {
    n++;
    take(first);
    while (next.length) { const at = next.pop(); for (const by of beside) take(at + by); }
  }
  return n;
}
// How many empty squares are closed in.
function holesIn(shown) {
  const { left, right, top, bottom } = edgesOf(shown.values()), empty = new Map();
  for (let r = top - 1; r <= bottom + 1; r++) for (let c = left - 1; c <= right + 1; c++) if (!shown.has(squareOf(c, r))) empty.set(squareOf(c, r), { c, r });
  return empty.size - pieces(empty, BESIDE).find(piece => piece.some(q => q.c < left)).length;
}
const edgesOf = squares => [...squares].reduce(({ left, right, top, bottom }, { c, r }) => ({ left: Math.min(left, c), right: Math.max(right, c), top: Math.min(top, r), bottom: Math.max(bottom, r) }),
  { left: Infinity, right: -Infinity, top: Infinity, bottom: -Infinity });

// ---------- the frame ----------
// The pictures as rows of letters, all of one size, or null when that would be too large.
function inOneFrame(it, shows, as) {
  const room = edgesOf(shows.flatMap(shown => [...shown.values()])), main = placeOfMain(it);
  let { left, top } = as === 'fly' ? main : it, w = as === 'fly' ? main.w : it.figure.art[0].length;
  if (as !== 'fly') { top = Math.min(top, room.top); while (left > room.left || left + w - 1 < room.right) { w += 2; left--; } }
  const h = as === 'fly' ? main.h : it.lowest - top + 1;
  if (w > LARGEST || h > LARGEST || room.left < left || room.right >= left + w || room.top < top || room.bottom >= top + h) return null;
  return shows.map(shown => Array.from({ length: h }, (_, r) => Array.from({ length: w }, (_, c) => shown.get(squareOf(c + left, r + top))?.ch ?? '.').join('')));
}
// Whether pictures of that size go with a main drawing (as own-file.js and lay-plays.js ask it): flying they are as large as
// it, else as wide in odd or even, so its middle stays the middle.
const goesWith = (main, art, as) => !!main && (as === 'fly' ? art.length === main.length && art[0].length === main[0].length : art[0].length % 2 === main[0].length % 2);
function placeOfMain({ design, view, bottom }) {
  const art = mainOf(design, view), w = art[0].length, h = art.length;
  return { left: -Math.floor(w / 2), top: bottom - h + 1, w, h };
}

// ---------- its numbers ----------
const FILLS = 2000, SHORTEST = 80, FURTHEST = 96;              // ms, and squares a round
const roundMs = (pictures, back) => roundOfSteps({ steps: pictures.map(({ ms }) => [null, ms]), back });
const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));

// The number that goes with a moment: as many rounds as fill about two seconds, one and a half squares for each picture
// that shows in a round, the template's hit picture or the last picture by default. (Flying, sleeping and dancing have none.)
function numberOf(as, pictures, back, hit = pictures.length - 1) {
  if (as === 'idle') return { times: clamp(Math.round(FILLS / roundMs(pictures, back)), 1, 20) };
  if (as === 'walk') return { stride: clamp(Math.round(1.5 * (pictures.length + (back ? Math.max(0, pictures.length - 2) : 0))), 2, FURTHEST) };
  return as === 'attack' || as === 'fight' ? { hit } : {};
}

// as: another moment it's for now (without it, the one it has). set: which of its numbers a person chose ("times",
// "stride", "hit"): those stay, and are made smaller only where they would be too much. So is the time its pictures show
// when one round alone is longer than the moment may take, all in proportion. less: what was made smaller, also "ms".
// Walking and flying want two pictures: a single one is there twice.
// play is null where its pictures can't be used for that moment, and why says what is in the way: "kind" (a walk for one
// that never walks, flying for one that doesn't float) or "size" (they don't go with its main drawing: flying they have to be exactly
// as large, so a hop, which needs room above it, can't fly).
export function retimed(play, { design, floats = false, as = play.as, set = [] }) {
  const why = !hasMoment(as, design, floats) ? 'kind' : !goesWith(mainOf(design, play.view), play.pictures[0].art, as) ? 'size' : null;
  return why ? { play: null, less: [], why } : numbered(play, { as, set });
}
// The same without asking whether that companion can play it: for one that is only kept.
export function numbered(play, { as = play.as, set = [] } = {}) {
  const { times, stride, hit, pictures: given, ...rest } = play, { back } = play, most = LONGEST[as] ?? Infinity, less = [];
  let pictures = PAIRED.includes(as) && given.length === 1 ? [given[0], given[0]] : given;
  const long = roundMs(pictures, back);
  if (long > most) {
    const shown = roundMs(pictures.map(() => ({ ms: SHORTEST })), back), part = (most - shown) / (long - shown);
    pictures = pictures.map(one => ({ ...one, ms: SHORTEST + Math.floor((one.ms - SHORTEST) * part) }));
    less.push('ms');
  }
  const number = numberOf(as, pictures, back), [name] = Object.keys(number);
  if (name && set.includes(name) && play[name] !== undefined) {
    const top = { times: Math.min(20, Math.floor(most / roundMs(pictures, back))), stride: FURTHEST, hit: pictures.length - 1 }[name];
    number[name] = Math.min(play[name], top);
    if (number[name] < play[name]) less.push(name);
  } else if (name === 'times') number.times = Math.min(number.times, Math.floor(most / roundMs(pictures, back)));
  return { play: { ...rest, as, ...number, pictures }, less };
}

// ---------- where a hat sits ----------
// The place its main drawing says, in the squares of the figure, which is wider and higher than that. Without one a hat
// sits on the drawing's top row, as wide as that is (rig.js).
export function headOn({ art, under }, design, view) {
  const main = mainOf(design, view), w = main[0].length, { body } = asDrawing(design), { cols, top = 0 } = (view === 'side' ? body.side : body).head || { cols: [0, w - 1] };
  const right = Math.floor(art[0].length / 2) - Math.floor(w / 2), down = art.length - under - main.length;
  return inside({ cols: cols.map(c => c + right), top: top + down }, art);
}
const inside = ({ cols, top }, art) => ({ cols: cols.map(c => clamp(c, 0, art[0].length - 1)), top: clamp(top, 0, art.length - 1) });

// head: its place in the figure (headOn). The head's squares, from there down to its eyes, are looked for in the picture,
// first where they are, then further and further away, in every direction up to half of how wide or high they are, whichever
// is more: a flat head (a frog's is two rows from there to its eyes) hops as high as any other. With them goes what is right
// above them, mostly nothing: else a head in the color of the body would be found inside that. Where most is found, and at
// least 60 in 100 of its squares, is the head. One that is nowhere whole can have lost a row, as in a body that comes down a
// row (squeezed): where all the rest of it is, the rows above that one and those below it, is the head. Else a hat sits on top
// of the largest piece there is, where that is at least three wide.
export function headIn({ art: stands, parts }, head, art) {
  const eyes = parts.eyes.flat().map(([, r]) => r).filter(r => r >= head.top), legs = new Set(parts.legs.flat().map(String));
  const body = stands.length - 1 - [...stands].reverse().findIndex((row, i) => [...row].some((ch, c) => ch !== '.' && !legs.has(String([c, stands.length - 1 - i]))));
  const last = eyes.length ? Math.max(...eyes) : head.top + Math.ceil((body - head.top + 1) / 3) - 1, [from, to] = head.cols, wide = to - from + 1;
  const row = r => Array.from({ length: wide }, (_, i) => [from + i, r, stands[r]?.[from + i] ?? '.']), above = row(head.top - 1);
  const rows = Array.from({ length: last - head.top + 1 }, (_, i) => row(head.top + i).filter(([, , ch]) => ch !== '.')), squares = rows.flat(), enough = Math.max(1, squares.length * 0.6);
  // (Both stand on their lowest row, with their middles over each other.)
  const right = Math.floor(art[0].length / 2) - Math.floor(stands[0].length / 2), down = art.length - stands.length;
  const found = (list, [dc, dr]) => list.filter(([c, r, ch]) => (art[r + down + dr]?.[c + right + dc] ?? '.') === ch).length;
  const far = Math.max(3, Math.floor(Math.max(last - head.top + 1, wide) / 2)), reach = Array.from({ length: 2 * far + 1 }, (_, i) => i - far);
  const steps = reach.flatMap(dr => reach.map(dc => [dc, dr])).sort((a, b) => Math.hypot(...a) - Math.hypot(...b));
  const sits = ([dc, dr]) => inside({ cols: head.cols.map(c => c + right + dc), top: head.top + down + dr }, art);
  const [best, count] = steps.reduce((best, step) => { const n = found(squares, step) + found(above, step); return n > best[1] ? [step, n] : best; }, [[0, 0], 0]);
  if (count < squares.length + above.length) {
    const whole = (list, step) => found(list, step) === list.length;
    const without = gone => ([dc, dr]) => squares.length - rows[gone].length >= enough && rows.every((one, i) => i === gone || whole(one, [dc, i < gone ? dr : dr - 1]));
    const step = steps.find(step => whole(above, step) && rows.some((_, gone) => without(gone)(step)));
    if (step) return sits(step);
  }
  return count - found(above, best) >= enough ? sits(best) : topOf(art);
}
function topOf(art) {
  const cells = new Map(art.flatMap((row, r) => [...row].flatMap((ch, c) => (ch === '.' ? [] : [[squareOf(c, r), { c, r }]]))));
  if (!cells.size) return null;
  const piece = pieces(cells).reduce((most, one) => (one.length > most.length ? one : most)), rows = new Map();
  for (const { c, r } of piece) rows.set(r, [...(rows.get(r) || []), c]);
  // The longest stretch of each row without a gap, [first, last].
  const stretches = [...rows].sort(([a], [b]) => a - b).map(([r, cols]) => [r, cols.sort((a, b) => a - b).reduce((all, c) => { const now = all.at(-1); if (now && now[1] === c - 1) now[1] = c; else all.push([c, c]); return all; }, []).reduce((long, one) => (one[1] - one[0] > long[1] - long[0] ? one : long))]);
  const [top, cols] = stretches.find(([, [c0, c1]]) => c1 - c0 >= 2) || stretches[0];
  return { cols, top };
}

export function withHeads(play, figure, head) {
  return { ...play, pictures: play.pictures.map(one => { const at = !one.head && headIn(figure, head, one.art); return at ? { ...one, head: at } : one; }) };
}
