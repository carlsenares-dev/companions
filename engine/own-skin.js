// Fits a skin somebody colored to its companion as it is drawn today. The file holds what the person saw: each drawing
// as it was, and the paint on it. Since then we may have drawn the companion anew or given it more looks.
//
//   fitSkin(skin, design) → { skin, again }
//
//   skin     as cleanOwnSkin (own-file.js) gives it; design: one of ours, or a made companion's, checked
//   → skin   what goes into design.skins under its id (skins.js, "ink": ink.js), or null: the companion has become
//            another character, in which even the plain colors would mean other parts
//   → again  what the person should look at: the keys of today's drawings that aren't the ones that were colored, and
//            "from" when the skin it was started from is gone
//
// A drawing that is still the same has its paint square for square. For a changed or a new one, carry.js brings the
// paint of the kept drawing it is most like, and it's used when at least 80 % of the paint landed and 80 % of the
// drawing was found. A drawing without paint shows the plain colors. Nothing is left half painted:
//   - the main drawings are judged first and each by itself. Without its front the whole skin is plain, without its side
//     (or its left side) all drawings of that view are
//   - drawings shown quickly one after the other are judged together: all of them have their paint, or none. Those that a
//     painted main drawing is one of always keep what landed
// A drawing the person left plain stays plain, one they didn't paint stays unpainted.
//
// Started from a skin of the companion's own ("from"), it has all that one has: drawings, things, effect, season. What the
// person chose lies over it: "under" names the colors that came along, so that whatever has colors knows them from the
// person's (skins.js: chosen, painted, that skin's, ours; seasons.js: a winter changes only what is ours). What would
// cover a choice stays behind: see uncovered.
//
// Pure: nothing given to it is changed, and the same skin and design always give the same result, also when it's cut
// short: how much is compared is counted in squares, not in time (WORK).

import { limbColors } from './arms.js';
import { carry, likeness, matchOf } from './carry.js';
import { keyShown } from './ink.js';
import { LOOK_GROUPS } from './look-groups-data.js';
import { SKINS, lookFor } from './skins.js';

const SIGN = 0.8, ANOTHER = 0.1;        // when paint is used, and when it's another character
const ASKED = 4;                        // of how many kept drawings a drawing's paint may come
const WORK = 90000;                     // how many squares may be compared, all matches together (see Matches)
const VIEWS = ['front', 'side', 'left'];

export function fitSkin(skin, design) {
  const again = [], base = startOf(skin, design);
  if (skin.from !== undefined && !base) again.push('from');
  const drawn = base && lookFor(design, skin.from).design || design, { body } = drawn;
  const today = drawingsOf(body), kept = new Map(Object.entries(skin.drawings)), matches = new Matches(today);
  if (!sameCompanion(kept, today)) return { skin: null, again };

  for (const [key, rows] of today) if (!kept.has(key) || !sameRows(kept.get(key).on, rows)) again.push(key);
  const colors = colorsOf(skin, drawn, design, base), out = { ...base, label: skin.name, ...colors.chosen };
  if (today.size) out.ink = { colors: { ...skin.inks }, plain: plainOf(skin, kept, colors.known), drawings: paintOf(kept, today, stepsOf(body, today), groupsOf(design, body, today), matches) };
  return { skin: base ? uncovered(out, skin.colors, today) : out, again };
}

// ---------- the companion as it is today ----------

// The companion's own skin it was started from, if it still has that one.
function startOf({ from }, { skins }) {
  const own = from !== undefined && !Object.hasOwn(SKINS, from) && !from.startsWith('my-') && Object.hasOwn(skins ?? {}, from) ? skins[from] : null;
  return own?.label ? own : null;
}

const sameRows = (a, b) => a.length === b.length && a.every((row, r) => row === b[r]);
const hasPaint = ink => ink.some(row => /[^.]/.test(row));
const blankOf = rows => rows.map(row => '.'.repeat(row.length));
// The main drawing a drawing belongs to: its view's, or what that view shows when it has none (rig.js: a left side shows the
// right one's, a side view the front).
export function mainOf(key, today) {
  const view = /^[a-z]+/.exec(key)[0];
  return VIEWS.slice(0, VIEWS.indexOf(view) + 1).findLast(one => today.has(one)) ?? view;
}

// All drawings of a body by their keys, each view's main one first. (An empty square can be a space in ours.)
export function drawingsOf(body) {
  const all = new Map(), add = (key, drawing) => { if (drawing?.art?.length) all.set(key, drawing.art.map(row => row.replaceAll(' ', '.'))); };
  if (body.kind !== 'art') return all;
  for (const [view, part] of [['front', body], ['side', body.side], ['left', body.side?.left]]) {
    add(view, part);
    for (const [look, drawing] of Object.entries(part?.variants ?? {})) add(`${view}.${look}`, drawing);
    for (const [size, drawing] of Object.entries(part?.sized ?? {})) add(`${view}@${size}`, drawing);
  }
  return all;
}

// What its idle animation shows one after the other, for each view: the keys of its steps as the rig finds them. (Its main
// drawing can be one drawn for just that size.)
function stepsOf(body, today) {
  if (!body.cycle) return [];
  return VIEWS.map(view => [view, [...new Set(body.cycle.variants.flatMap(look => [keyShown(body, view, look), ...(look ? [] : [...today.keys()].filter(key => key.startsWith(`${view}@`)))]))]]);
}

// Lists of keys: the drawings that are judged together. Each drawing is in one list at most.
const PICTURE = /^([a-z]+\.my-[a-z0-9]{12})-\d+$/;                  // a look that is a picture of somebody's own animation
export function groupsOf(design, body, today) {
  // The steps of its idle animation, and the looks that go on under.
  const lists = [], plays = new Map();
  if (body.cycle) for (const view of VIEWS) {
    const keys = [...body.cycle.variants, ...(body.cycle.under ?? [])].map(look => `${view}.${look}`);
    if (keys.some(key => today.has(key))) lists.push(keys.map(key => (today.has(key) ? key : mainOf(view, today))));
  }
  for (const key of today.keys()) {
    const [, play] = PICTURE.exec(key) ?? [];
    if (play) { if (!plays.has(play)) plays.set(play, []); plays.get(play).push(key); }
  }
  if (Object.hasOwn(LOOK_GROUPS, design.id)) lists.push(...LOOK_GROUPS[design.id]);
  const groups = new Map();                                         // key -> its list
  for (const list of [...lists, ...plays.values()]) {
    const whole = new Set();
    for (const key of list) if (today.has(key)) for (const one of groups.get(key) ?? [key]) whole.add(one);
    for (const key of whole) groups.set(key, whole);
  }
  return [...new Set(groups.values())].map(group => [...group]);
}

// ---------- how alike two drawings are ----------

const count = rows => rows.reduce((sum, row) => sum + row.replaceAll('.', '').length, 0);

// How often each letter is in a drawing.
const letters = new WeakMap();
function lettersOf(rows) {
  if (!letters.has(rows)) {
    const counts = new Map();
    for (const row of rows) for (const ch of row) if (ch !== '.') counts.set(ch, (counts.get(ch) ?? 0) + 1);
    letters.set(rows, counts);
  }
  return letters.get(rows);
}
// They can't be more alike than this: a square is only found where its letter is.
function atMost(from, to) {
  let n = 0;
  for (const [letter, there] of lettersOf(from)) n += Math.min(there, lettersOf(to).get(letter) ?? 0);
  return n / (count(from) || 1);
}

// Finds the places of squares, but not of any number: comparing 40 large drawings in every way takes seconds. Each of
// today's drawings can always ask one kept drawing (`must`), more of them only as long as WORK lasts.
class Matches {
  constructor(today) { this.left = WORK - [...today.values()].reduce((sum, rows) => sum + rows.length * rows[0].length, 0); }
  lasts(to) { return to.length * to[0].length <= this.left; }
  // The match, and how alike they are: the share of the squares of one that are found in the other, for both, and the
  // smaller of the two. (likeness in carry.js looks for each in the other. That's twice the time and hardly ever another
  // order.) Null when there's no more time for it.
  of(from, to, must = false) {
    if (!must) { if (!this.lasts(to)) return null; this.left -= to.length * to[0].length; }
    const match = matchOf(from, to), places = match.filter(place => place >= 0);
    return { match, like: Math.min(places.length / (count(to) || 1), new Set(places).size / (count(from) || 1)) };
  }
}

// By its front, or by the first main drawing both have when there's none of it. Without any there is nothing to compare.
function sameCompanion(kept, today) {
  const view = VIEWS.find(view => kept.has(view) && today.has(view));
  return !view || sameRows(kept.get(view).on, today.get(view)) || likeness(kept.get(view).on, today.get(view)) >= ANOTHER;
}

// How many squares have the same letter in the same place.
function samePlaces(a, b) {
  let n = 0;
  for (let r = Math.min(a.length, b.length) - 1; r >= 0; r--) {
    const x = a[r], y = b[r];
    for (let c = Math.min(x.length, y.length) - 1; c >= 0; c--) if (x.charCodeAt(c) === y.charCodeAt(c) && x.charCodeAt(c) !== 46) n++;
  }
  return n;
}

// ---------- the paint ----------

// The grid for each of today's drawings that gets paint. steps, groups: see stepsOf, groupsOf.
function paintOf(kept, today, steps, groups, matches) {
  // (Main drawings first, then by their keys: which of two that are as much alike counts isn't for the file's order to say.)
  const rank = key => (VIEWS.includes(key) ? VIEWS.indexOf(key) : VIEWS.length), first = (a, b) => rank(a) - rank(b) || (a < b ? -1 : 1);
  const painted = [...kept].filter(([, { ink }]) => ink && hasPaint(ink)).sort(([a], [b]) => first(a, b)), given = new Map();
  const ask = key => given.get(key) ?? given.set(key, askFor(key, today, kept.get(key), painted, matches)).get(key);
  const isPainted = key => !!ask(key).ink && hasPaint(ask(key).ink);

  // The main drawings. `plain`: the views without paint.
  const mains = VIEWS.filter(view => today.has(view)), plain = new Set(mains.filter(view => !clears([ask(view)])));
  if (plain.has('front')) return {};

  // Then all others, each with those it is judged with.
  const others = [...today.keys()].filter(key => !mains.includes(key) && !plain.has(mainOf(key, today))).sort(first), together = new Map(groups.flatMap(group => group.map(key => [key, group]))), done = new Set();
  for (const key of others) {
    if (done.has(key)) continue;
    const group = together.get(key) ?? [key], members = others.filter(one => group.includes(one));
    const counts = members.map(ask), anchored = group.some(one => mains.includes(one) && !plain.has(one) && isPainted(one));
    if (!anchored && !clears(counts)) for (const one of members) given.set(one, NONE);
    for (const one of members) done.add(one);
  }
  // (In today's order, so that the same skin always reads the same.)
  const out = Object.fromEntries([...today.keys()].filter(key => !plain.has(mainOf(key, today)) && given.get(key)?.ink).map(key => [key, given.get(key).ink]));

  // Last, what is seen all day: an idle animation of which some steps have a grid and others lost theirs would go on and off
  // between paint and plain colors. Its view is plain then, and all of it when that isn't enough: a view can also show
  // drawings of another one. (A step somebody left plain is as they want it.)
  const flashes = keys => keys.some(key => out[key]) && keys.some(key => !out[key] && !kept.get(key)?.plain);
  for (const [view, keys] of steps) {
    if (!flashes(keys)) continue;
    for (const key of Object.keys(out)) if (/^[a-z]+/.exec(key)[0] === view) delete out[key];
    if (view === 'front' || flashes(keys)) return {};
  }
  return out;
}

// ink: the grid, or null for plain colors. The counts are carry's; without any there is nothing to judge.
const NONE = { ink: null, painted: 0, landed: 0, squares: 0, placed: 0 };
function clears(all) {
  const sum = part => all.reduce((n, one) => n + one[part], 0);
  return sum('landed') >= SIGN * sum('painted') && sum('placed') >= SIGN * sum('squares');
}
const asKept = (ink, rows) => {
  const painted = count(ink), squares = count(rows);
  return { ink: [...ink], painted, landed: painted, squares, placed: squares };
};

// What one of today's drawings would get. own: the kept drawing with its key, if there is one.
function askFor(key, today, own, painted, matches) {
  const rows = today.get(key);
  if (own?.plain) return NONE;
  if (own && sameRows(own.on, rows)) return asKept(own.ink, rows);
  if (own && !hasPaint(own.ink)) return { ...NONE, ink: blankOf(rows) };
  const best = mostLike([key, mainOf(key, today)], rows, painted, matches);
  if (!best) return NONE;
  const got = best.match ? carry(best.on, best.ink, rows, best.match) : asKept(best.ink, rows);
  return got.landed ? got : { ...got, ink: null };                  // (nothing landed: the plain colors are nearer to it)
}

// The kept painted drawing most like it, with the match: { on, ink, match }, no match when they are the same.
// Asked are the one with its key, the main one of its view, and those with most squares in the same place.
function mostLike(names, rows, painted, matches) {
  const first = names.flatMap(name => painted.filter(([one]) => one === name));
  const same = [...first, ...painted].find(([, { on }]) => sameRows(on, rows));
  if (same) return { ...same[1] };
  const more = matches.lasts(rows) ? painted.filter(one => !first.includes(one)) : first.length ? [] : painted;
  const rest = more.map(one => ({ one, n: samePlaces(one[1].on, rows) })).sort((a, b) => b.n - a.n);
  const asked = [...new Set(first), ...rest.slice(0, 2).map(({ one }) => one)].slice(0, ASKED);
  let best = null;
  asked.forEach(([, { on, ink }], i) => {
    if (best && atMost(on, rows) <= best.like) return;
    const got = matches.of(on, rows, i === 0);
    if (got && (!best || got.like > best.like)) best = { on, ink, ...got };
  });
  return best;
}

// ---------- the colors ----------

// known: the letters and limbs with a color today. chosen: the person's choices for those, over the skin it was started
// from; under: which of its colors are that one's.
const EYES = ['white', 'iris', 'lid'], NAMES = new Set(['palette', 'main', 'keep', 'paint', 'under', 'tones', 'opacity', 'reads', 'style', 'kind']);
function colorsOf(skin, { body, items }, design, base) {
  const limbs = Object.keys(limbColors(body)), block = body.kind !== 'art', drawn = block ? new Set(['body']) : lettersIn([body, items, base?.extra]);
  const known = new Set([...limbs, ...Object.keys({ ...body.palette, ...design.body.palette, ...base?.colors }).filter(key => drawn.has(key)), ...(block ? drawn : [])]);
  const mine = Object.fromEntries(Object.entries(skin.colors).filter(([key]) => known.has(key))), under = Object.keys(base?.colors ?? {}).filter(key => !Object.hasOwn(mine, key));
  const colors = { ...base?.colors, ...mine }, eyes = { ...base?.eyes }, seen = body.eyes && body.eyes.style !== 'none', { eye, iris } = skin.colors;
  if (seen) for (const key of EYES) if (Object.hasOwn(skin.colors, key)) eyes[key] = skin.colors[key];
  // The dark of its eyes is one color, "eye", where our design has no "iris" beside it: one from the skin it was started
  // from doesn't go over it. And a second square on top of an eye ("glow") goes with the rest of it.
  if (seen && eye && !iris && !design.body.eyes?.iris) eyes.iris = eye;
  if (seen && (iris ?? eye) && (eyes.glow ?? body.eyes.glow)) eyes.glow = iris ?? eye;
  return { known, chosen: { colors, ...(under.length && { under }), ...(seen && eye && { eye }), ...(Object.keys(eyes).length && { eyes }) } };
}

// The skin without what came along from ours and would hide what the person chose: sunglasses over eyes in a color of their
// choice, and the colors it turns to by itself ("edges": edgecolors.js) when a letter they chose or painted would turn.
function uncovered({ wear, edges, ...skin }, chosen, today) {
  if (wear?.glasses && ['eye', 'iris', 'white'].some(key => Object.hasOwn(chosen, key))) { const { glasses, ...rest } = wear; wear = Object.keys(rest).length ? rest : null; }
  if (edges) {
    const { drawings = {}, plain = {} } = skin.ink ?? {}, touched = new Set([...Object.keys(chosen), ...Object.keys(plain)]);
    for (const [key, ink] of Object.entries(drawings)) today.get(key).forEach((row, r) => [...row].forEach((letter, c) => { if (ink[r][c] !== '.') touched.add(letter); }));
    if (edges.some(swap => Object.keys(swap).some(letter => touched.has(letter)))) edges = null;
  }
  return { ...skin, ...(wear && { wear }), ...(edges && { edges }) };
}

// The letters something is drawn with: those in rows, and in every field that names one ("letter": "R", "colors": ["@R"]).
// (Rather one too many: a choice for a letter nobody sees does no harm.)
function lettersIn(value, out = new Set()) {
  for (const [key, inner] of Object.entries(value ?? {})) {
    if (NAMES.has(key) || (key === 'variants' && Array.isArray(inner))) continue;
    if (typeof inner === 'object') lettersIn(inner, out);
    else if (typeof inner === 'string' && inner[0] !== '#' && (Array.isArray(value) || inner.length === 1)) for (const ch of inner.replace(/^@/, '')) out.add(ch);
  }
  return out;
}

// A letter's color where there is no paint square by square: the paint on more than half of its squares in front, as the
// person saw them; from the side for letters the front doesn't have.
function plainOf(skin, kept, known) {
  const plain = {}, seen = new Set();
  for (const view of ['front', 'side']) {
    const counts = new Map(), drawing = kept.get(view);
    drawing?.on.forEach((row, r) => [...row].forEach((letter, c) => {
      if (letter === '.' || seen.has(letter)) return;
      if (!counts.has(letter)) counts.set(letter, new Map());
      const ink = drawing.ink?.[r][c] ?? '.', of = counts.get(letter);
      of.set(ink, (of.get(ink) ?? 0) + 1);
    }));
    for (const [letter, of] of counts) {
      seen.add(letter);
      const all = [...of.values()].reduce((sum, n) => sum + n, 0), [ink] = [...of].find(([, n]) => 2 * n > all) ?? ['.'];
      if (ink !== '.' && known.has(letter)) plain[letter] = skin.inks[ink];
    }
  }
  return plain;
}
