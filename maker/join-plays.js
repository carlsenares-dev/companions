// The body of a drawing with the skins, animations and choices of its companion. Both are free sources.
// { source } or { problem }: colors (no letter left), most (too many animations), large (file full),
// unsure (can't establish what the pictures will show). Nothing is written, even on success.
import { limbColors } from '../engine/arms.js';
import { standsAtRest } from '../engine/at-rest.js';
import { markOf } from '../engine/made-file.js';
import { same } from '../engine/made-source.js';
import { LIMBS } from '../engine/own-file.js';
import { colorOf } from '../engine/pixels.js';
import { isSwitched } from '../engine/play-moments.js';
import { shapeIn } from '../engine/play-pictures.js';
import { buildCompanion } from '../engine/rig.js';
import { lookFor } from '../engine/skins.js';
import { build } from './plans/free.js';
import { drawingMarks } from './drawing-marks.js';
import { hasRoom } from './room.js';
import { MOST, cleanSource, freeLetter, inPlayLetters, keepPlay, lettersByName, lettersPlayed, lettersUsed, shownColors, withSkins } from './source.js';

export function joinPlays(body, page, name) {
  if (page?.plays?.length > MOST.plays) return { problem: 'most' };
  if (!body || !page || !same(cleanSource(body), body) || !same(cleanSource(page), page)) return { problem: 'unsure' };
  // As in "Use it", build with the companion's skins, including for a copy we can keep.
  body = withSkins(body, page.skins ?? []);
  // withSkins treats an empty list and an absent one alike. Keep the page's spelling.
  if (!!body.skins !== !!page.skins) {
    const { skins, ...bare } = body;
    body = page.skins ? { ...bare, skins: page.skins } : bare;
  }
  if (same(body, page)) return { source: body };
  // Nothing of the body has changed: then the companion as it is now has all there is, each color still tied as it was.
  if (drawingMarks(body).body === drawingMarks(page).body) return hasRoom(page, name) ? { source: page } : { problem: 'large' };
  const { plays, follows, picks, pointerOn, ...drawing } = body;
  const choices = { picks: page.picks, ...(page.pointerOn && { pointerOn: true }) };
  const bare = { ...drawing, ...choices };
  const before = build(page).design, after = build(bare).design;
  if (page.plays?.length && (!before || !after)) return { problem: 'unsure' };

  const colors = colorsFor(body, page, before, after);
  if (!colors) return { problem: 'unsure' };
  const old = lettersPlayed(plays, follows);
  // An untouched copy can still have old, nameless colors. Don't reletter it.
  // A stroke elsewhere can change where the engine places skin paint, so check it too.
  if (same(plays, page.plays) && same(follows, page.follows) && same(picks, page.picks) && pointerOn === page.pointerOn &&
      [...old].every(ch => body.colors[ch] === page.colors[ch] && body.names?.[ch] === page.names?.[ch]) &&
      same(body.front.arms, page.front.arms) && same(body.front.legs, page.front.legs) &&
      (!plays?.length || picturesAgree(page, body, before, build(body).design, colors))) {
    return hasRoom(body, name) ? { source: body } : { problem: 'large' };
  }
  const palette = lettersFor(bare, page, colors, old);
  if (!palette) return { problem: 'colors' };
  const { to, ...answer } = palette;

  // One assignment for all pictures. Give keepPlay the whole palette each time: it drops letters
  // needed only by later animations. It never has to mint a name or decide a pick.
  let next = bare;
  for (const play of page.plays ?? []) {
    const kept = keepPlay(withColors(next, answer), { ...answer, play: inPlayLetters(play, to) }, { pick: false });
    if (kept.problem) return { problem: kept.problem === 'wrong' ? 'unsure' : kept.problem };
    next = kept.source;
  }
  next = withColors(next, answer);
  if (page.plays && !page.plays.length) next.plays = [];
  if (!hasRoom(next, name)) return { problem: 'large' };
  if (page.plays?.length && !picturesAgree(page, next, before, build(next).design, colors)) return { problem: 'unsure' };
  return { source: same(body, next) ? body : next };
}

function withColors({ names, ...source }, palette) {
  return { ...source, colors: palette.colors, ...(palette.names && { names: palette.names }) };
}

export function limbsOf(source, design) {
  const colors = limbColors(design?.body ?? {});
  return Object.fromEntries(LIMBS.map(k => {
    const part = source.front[/^(feet|legs)$/.test(k) ? 'legs' : 'arms'];
    return [k, { mark: markOf([part, colors[k]]), how: part.how, color: colors[k] ?? null }];
  }));
}

// An animation draft carries just its own palette, connections and the
// limbs it saw. Reserve every other picture and its goals. Only the
// private letters of the animation being replaced can be reclaimed.
export function joinPlay(source, draft, id, pick) {
  const design = build(source).design;
  if (!design || !draft?.play || !draft.colors || !draft.limbs) return null;
  const page = { ...draft, plays: [draft.play] };
  const plan = colorsFor(source, page, null, design, draft.body === drawingMarks(source).body);
  if (!plan) return null;
  const others = (source.plays ?? []).filter(one => one.id !== id);
  const old = lettersPlayed(source.plays, source.follows);
  for (const ch of lettersPlayed(others, source.follows)) old.delete(ch);
  const palette = lettersFor(source, page, plan, old, lettersPlayed(others));
  if (!palette) return null;
  const play = { ...inPlayLetters(draft.play, palette.to), id };
  const got = keepPlay(source, { ...palette, play }, { pick, exact: true });
  if (got.problem || !same(got.source.plays.find(one => one.id === id), play)) return null;
  const next = withColors(got.source, palette), after = build(next).design;
  if (!after || !same(cleanSource(next), next)) return null;
  const shown = shownColors(next, after);
  return Object.entries(plan).every(([ch, { color }]) => shown[palette.to[ch]]?.toLowerCase() === color) ? next : null;
}

// A letter alone proves nothing. A ready limb keeps its identity when moved or
// recolored. When lost, keep what it shows on the page, even if the stored color differs.
function colorsFor(body, page, before, after, sameBody = false) {
  const names = lettersByName(body), drawn = lettersUsed(body), had = before && lettersUsed(page), old = shownColors(page, before), out = {};
  if (names.size !== Object.keys(body.colors).length || lettersByName(page).size !== Object.keys(page.colors).length) return null;
  const from = before ? limbsOf(page, before) : page.limbs, limbs = limbsOf(body, after);
  for (const ch of lettersPlayed(page.plays)) {
    const goal = page.follows?.[ch], limb = LIMBS.includes(goal);
    if (!old[ch] || (limb && !from[goal])) return null;
    const ready = limb && from[goal].how === 'added' && from[goal].color;
    const was = (ready || old[ch]).toLowerCase();
    let to, sleeping;
    if (limb) {
      if (ready && limbs[goal].how === 'added' && limbs[goal].color) to = goal;
      else if (!before && from[goal].mark === limbs[goal].mark) sleeping = goal;
    } else {
      // On an unchanged body the original letter and color together
      // identify an unnamed ink, even in a picture just begun.
      const ink = goal ?? ch, name = page.names?.[ink];
      let letter = name && names.get(name);
      if (!name && sameBody && !body.names?.[ink] && body.colors[ink]?.toLowerCase() === was) letter = ink;
      if (drawn.has(letter) && page.colors[ink].toLowerCase() === was) to = letter;
    }
    const color = (body.colors[to] ?? limbs[to]?.color)?.toLowerCase() ?? was;
    // A picture-only color with no connection has nothing to lose. If guessed
    // skin paint on it changes, refuse just as for an unchanged body color.
    const changed = !drawn.has(ch) || page.names?.[ch] !== body.names?.[ch] || body.colors[ch]?.toLowerCase() !== was;
    const lost = !to && (goal !== undefined || (had?.has(ch) && changed));
    out[ch] = { was, color, to, goal, lost, sleeping };
  }
  return out;
}

// Only the old pictures' private letters can go. Keep even unused body colors. First
// reserve every letter that can stay, then place the rest without taking one twice.
function lettersFor(body, page, plan, old, shared) {
  const drawn = lettersUsed(body), colors = {}, names = {}, follows = {}, to = {};
  for (const [ch, color] of Object.entries(body.colors)) if (drawn.has(ch) || !old.has(ch)) {
    colors[ch] = color;
    if (body.names?.[ch]) names[ch] = body.names[ch];
  }
  const taken = new Set(Object.keys(colors));
  for (const [ch, { to: target, goal, color, sleeping }] of Object.entries(plan)) {
    const link = (goal && target) || sleeping;
    const sharedHere = shared?.has(ch);
    const matches = sharedHere && names[ch] && names[ch] === page.names?.[ch] && colors[ch].toLowerCase() === color;
    if (sharedHere && (body.follows?.[ch] !== link || (!matches && target !== ch))) continue;
    if (!taken.has(ch) || target === ch || matches) { to[ch] = ch; taken.add(ch); }
  }
  for (const [ch, { color, to: target, goal, sleeping }] of Object.entries(plan)) {
    const letter = to[ch] ??= freeLetter(body, one => taken.has(one));
    if (!letter) return null;
    taken.add(letter);
    if (!colors[letter]) {
      colors[letter] = page.colors[ch].toLowerCase() === color ? page.colors[ch] : color;
      const name = page.names?.[ch];
      if (name && !Object.values(names).includes(name)) names[letter] = name;
    }
    if (target && (goal || target !== letter)) follows[letter] = target;
    else if (sleeping) follows[letter] = sleeping;
  }
  return { colors, ...(Object.keys(names).length && { names }), follows, to };
}

// A skin can give a square its paint by resemblance alone. Check what the engine
// actually draws, including the eyes, with the picture's top left as the origin.
function picture(design, play, i, skin) {
  const look = lookFor(design, skin), rest = standsAtRest(look.design ?? design, play.view);
  const { px, top, L0 } = buildCompanion(rest.design, { ...rest.pose, ...shapeIn(design, play, i), variant: play.steps[i][0], eyeColors: look.eyes }, 0);
  const squares = new Map();
  for (const [x, y, tag, ink] of px) squares.set(`${x - L0},${y - top}`, colorOf(tag, x, y, 0, look, ink).slice(0, 7).toLowerCase());
  return squares;
}

// Also try a switched-off animation on its own. One that can't play with this kind
// or size of body still has its pictures and its pick, as in the editor.
function playing(source, design, play) {
  if (!design.plays?.some(one => one.id === play.id)) {
    const picks = { [play.as]: isSwitched(play.as) ? [play.id] : play.id };
    design = build({ ...source, plays: [play], picks }).design;
  }
  return { design, play: design.plays?.find(one => one.id === play.id) };
}

function picturesAgree(page, next, before, after, plan) {
  const shown = shownColors(next, after);
  for (const [n, play] of page.plays.entries()) {
    const kept = next.plays[n];
    for (const [i, { art }] of play.pictures.entries()) {
      const rows = kept.pictures[i].art;
      if (art.some((row, y) => [...row].some((ch, x) => ch === '.' ? rows[y][x] !== '.' : shown[rows[y][x]]?.toLowerCase() !== plan[ch].color))) return false;
    }
    const a = playing(page, before, play), b = playing(next, after, kept);
    if (!b.play) continue;
    const skins = Object.keys(b.design.skins ?? {});
    if (a.play && Object.keys(a.design.skins ?? {}).some(id => !skins.includes(id))) return false;
    for (const [i, { art }] of play.pictures.entries()) for (const skin of ['original', ...skins]) {
      const plain = skin === 'original', now = picture(b.design, b.play, i, skin);
      const old = !plain && a.play && a.design.skins?.[skin] && picture(a.design, a.play, i, skin);
      for (const [y, row] of art.entries()) for (let x = 0; x < row.length; x++) {
        const ch = row[x], at = `${x},${y}`;
        if (ch === '.') { if (now.has(at)) return false; continue; }
        const { was, color, lost } = plan[ch], painted = old && old.get(at);
        // Even without a connection the engine can place the very same skin
        // paint by resemblance. Accept it only where this square already showed it.
        const wanted = painted && painted !== was ? painted : color, actual = now.get(at);
        if (actual !== wanted && !(lost && actual === color)) return false;
      }
    }
  }
  return true;
}
