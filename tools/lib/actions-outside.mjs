// A companion somebody drew, with its animations and choices, and a person who works on all of it: in the pixel editor, in the editor of
// animations and on its page. For tests that know only what is promised (actions-outside.test.mjs, actions-chance-outside.test.mjs).
//
// Every state somebody has on the screen has a number, which is the color of one pixel: on the head in a drawing, in a corner of the first
// picture in an animation. So each can be found again, wherever it is by then.
//
//   const { w, one } = await start('app');            the companion ID with five animations and two skins, in one window. start(kind, pebble(names)): with
//                                                     names for all of its colors, some or none
//   const walk = await animate(one, { of: WALK });    the editor of animations, for that one. as: a new one for that moment
//   await walk.keeps(); await walk.uses();            one more step in it, and "Use it"
//   const body = await draw(one);                     the pixel editor, the same way: body.keeps(), body.uses()
//   sourceOf(w)                                       the drawing in the companion's file, or null
//   differences(before, after)                        what is another one, in words: ['31: name', 'choice: walk', …]
//   repainted(before, after)                          pixels in pictures that have another color, and what they are on the companion hasn't
//   placesOf(w)                                       Map number -> where it is: ['companion', 'unfinished', 'deleted']
//
// drawings are plain data (engine/made-source.js). Nothing in here says how anything is kept.
import { mock } from 'node:test';
import assert from 'node:assert/strict';
import { world } from './skin-hosts.mjs';                     // (first: it brings what the engine needs of a page while it loads)
import { settle } from './skin-windows.mjs';
import { seen } from './carry-outside.mjs';
import { drawing as rows, drawnIn, marked, unnamed } from './drawn-sources.mjs';
import { withNames } from './made-skins.mjs';
import { limbColors } from '../../engine/arms.js';
import { withoutPlays } from '../../engine/lay-plays.js';
import { readDraft, readKept } from '../../engine/made-file.js';
import { same } from '../../engine/made-source.js';
import { isSwitched, MOMENTS } from '../../engine/play-moments.js';
import { openColoring } from '../../maker/coloring.js';
import { createPlayWork } from '../../maker/editor/play-work.js';
import { build } from '../../maker/plans/free.js';
import { addSkin, begun, changeColor, keepPlay, paint, playToOpen, shownColors } from '../../maker/source.js';

export { settle };
export const HOSTS = ['preview', 'app'], NAME = 'Pebble', idAt = n => `my-${String(n).padStart(12, '0')}`, ID = idAt(1);
export const [WALK, SLEEP, HOP, BOW, DANCE] = [31, 32, 33, 34, 35].map(idAt), OURS = ['peekaboo', 'topple', 'colorcycle'];   // (the last: what one with legs does now and then by itself)
export const short = id => (/^my-0+\d+$/.test(id) ? String(Number(id.slice(3))) : id);

// ---------- waiting ----------
// What it answers, however long the page waits before it writes. null: it never does.
export async function until(asked, tries = 10) {
  const state = { done: false };
  Promise.resolve(asked).then(value => Object.assign(state, { done: true, value }), threw => Object.assign(state, { done: true, threw }));
  for (let i = 0; i < tries && !state.done; i++) { await settle(8); if (!state.done) mock.timers.tick(900); }
  await settle(4);
  assert.equal(state.threw, undefined, `it answers, and never throws: ${state.threw?.message}`);
  return state.done ? state.value : null;
}
export const ok = answer => { assert.ok(answer, 'it answers'); assert.equal(answer.refused, undefined, JSON.stringify(answer.refused)); return answer; };
export function says(answer, what = 'it says why') { const text = answer?.refused?.text ?? answer?.text; assert.match(String(text ?? ''), /\p{L}.*\s+.*\p{L}/u, what); return text; }

// ---------- numbers ----------
const hex = n => n.toString(16).padStart(4, '0');
const starOf = n => `#a1${hex(n)}`, hatOf = n => `#b1${hex(n)}`;
const numberIn = (color, start) => (color?.toLowerCase().startsWith(start) ? parseInt(color.slice(3), 16) : null);
const numbersOf = (arts, colors, start) => [...new Set(arts.flatMap(art => [...art.join('').replaceAll('.', '')]))].map(ch => numberIn(colors[ch], start)).filter(n => n !== null);
const only = all => { assert.ok(all.length < 2, `there is one number: ${all}`); return all[0] ?? null; };
export const starIn = ({ play, colors }) => only(numbersOf(play.pictures.map(({ art }) => art), colors, '#a1'));
export const hatIn = source => only(numbersOf([source.front.art], source.colors, '#b1'));
const STAR = [1, 1], HAT = [[5, 1]];

// ---------- the companion ----------
const PEBBLE = ['............', '............', '...BBBBBB...', '..BBBBBBBB..', '..BKWBBKWB..', '..BKKBBKKB..', '..BBBBBBBB..', '.LBBPPPPBBL.', '.LBBBBBBBBL.', '..BBBBBBBB..', '...DD..DD...', '...DD..DD...'];
export const BELLY = '#ff8fb0', BODY = '#3db4f5';
const designs = new WeakMap();
const madeOf = source => { if (!designs.has(source)) designs.set(source, build(source, { name: NAME })); return designs.get(source); };
export const designOf = (source, name = NAME) => (name === NAME ? madeOf(source) : build(source, { name })).design;
export const letterOf = (source, color) => Object.keys(source.colors).find(ch => drawnIn(source).has(ch) && source.colors[ch].toLowerCase() === color) ?? assert.fail(`nothing is ${color}`);

function withAnimation(source, id, as, number, { name, way = 'still', on = true } = {}) {
  const work = createPlayWork({ ...playToOpen(source, designOf(source), null), id, as, name });
  work.begin(work.ways().some(one => one.id === way) ? way : 'still');
  work.show(0); work.choose(starOf(number)); work.press(STAR);
  const { source: next, problem } = keepPlay(source, work.result().out, { pick: on });
  assert.equal(problem, null);
  return next;
}
function skinned(source, id, does) {
  const it = openColoring(withNames(withoutPlays(designOf(source)), source), { id, name: `Skin ${short(id)}` });
  does(it);
  return addSkin(source, it.result());
}
// names: which of its colors have one. "all": as it's drawn today. "new": those of the drawing have none, as in a companion from before there were names, that
// got its animations since. "none": it's all from before. "twins": the same, with two colors in the drawing that are equal.
const begins = new Map();
export function pebble(names = 'all') {
  if (!begins.has(names)) begins.set(names, grown(names));
  return begins.get(names);
}
function grown(names) {
  const isTwin = names === 'twins', art = isTwin ? PEBBLE.map((row, r) => (r === 8 ? row.replaceAll('B', 'C') : row)) : PEBBLE;
  let source = (names === 'all' ? begun : one => one)(rows(art, { ...(isTwin && { colors: { B: BODY, C: BODY, K: '#1b2a40', W: '#ffffff', L: '#8b5a2b', P: BELLY, D: '#1f78c2' } }), kind: 'legs', eyes: marked([3, 4, 4, 5], [7, 4, 8, 5]), legs: marked([3, 10, 4, 11], [7, 10, 8, 11]), arms: marked([1, 7, 1, 8], [10, 7, 10, 8]) }));
  source = skinned(source, idAt(21), it => { it.choose(letterOf(source, BODY), '#7a3fd0'); it.choose(letterOf(source, BELLY), '#ffd43b'); });
  source = skinned(source, idAt(22), it => { it.choose(letterOf(source, BODY), '#2f9e44'); it.paint('front', [[4, 3], [5, 3]], '#ffd43b'); });
  source = withAnimation(source, WALK, 'walk', 1, { name: 'Stroll' });
  source = withAnimation(source, SLEEP, 'sleep', 2, { name: 'Nap' });
  source = withAnimation(source, HOP, 'idle', 3, { name: 'Hop', way: 'hop' });
  source = withAnimation(source, BOW, 'idle', 4, { name: 'Bow', on: false });
  source = withAnimation(source, DANCE, 'dance', 5, { name: 'Twist' });
  return /^(none|twins)$/.test(names) ? unnamed(source) : source;
}
export async function start(kind, source = pebble(), how) {
  const w = world(kind, how), { open } = w;
  w.book = new Map();                                         // number -> { from: the one it was made of, kind, screen }
  w.next = 100;
  w.sure = new Set();                                         // every number that was answered as kept
  w.open = async () => { const window = await open(); await window.animations.ready; await settle(); return window; };
  w.restart = async () => { for (const window of [...w.windows]) window.close(); w.app?.restart(); return w.open(); };
  const one = await w.open();
  if (source) { ok(await until(one.made.addDrawn(ID, { design: designOf(source), source, name: NAME }))); await settle(); }
  return { w, one };
}
export function done(w) { for (const window of [...w.windows]) window.close(); }

// ---------- what is there ----------
export const companionOf = (w, id = ID) => {
  const text = w.made().get(id);
  if (!text) return null;
  const { design, source, problem, locked } = readKept(text, { source: true });
  assert.ok(!problem && !locked, 'its file can be read, and written again');
  return { name: design.name, design, source };
};
export const sourceOf = (w, id = ID) => companionOf(w, id)?.source ?? null;
export const playIn = (source, id) => source.plays?.find(play => play.id === id) ?? null;
export const isOn = (source, play) => [source.picks[play.as] ?? []].flat().includes(play.id);
// The unfinished ones: { id, name, kind, source, … } as readDraft says it, id: of the draft.
export const unfinished = (w, kind = null) => [...w.drafts()].map(([id, text]) => ({ id, ...readDraft(text) })).filter(one => !one.problem && (one.kind ?? null) === kind);
export const unfinishedAnimations = w => unfinished(w, 'animation').filter(({ source }) => source).map(({ name, source }) => ({ of: source.id, for: source.for, as: source.play.as, name, number: starIn(source), source }));
// The number of a draft: of its hat, or of the animation it's for.
export function numberOf(text) { const { kind, source } = readDraft(text); return !source ? null : kind === 'animation' ? starIn(source) : hatIn(source); }
const inCompanion = source => [hatIn(source), ...(source.plays ?? []).map(play => starIn({ play, colors: source.colors }))].filter(n => n !== null);
export async function placesOf(w) {
  const places = new Map(), add = (n, where) => { if (n !== null) places.set(n, [...places.get(n) ?? [], where]); };
  const kept = (text, where) => { const { source } = readKept(text, { source: true }); if (source?.plan === 'free') for (const n of inCompanion(source)) add(n, where); };
  // (A drawing that isn't finished has a copy of the animations. Only what was done to them in there is found nowhere else.)
  const draft = (text, where) => { const { kind, source } = readDraft(text); if (kind === 'animation') add(starIn(source), where); else if (!kind && source) for (const n of inCompanion(source)) add(n, n === hatIn(source) ? where : `${where} copy`); };
  for (const text of w.made().values()) kept(text, 'companion');
  for (const text of w.drafts().values()) draft(text, 'unfinished');
  const gone = await w.gone();
  for (const text of gone.made) kept(text, 'deleted');
  for (const text of gone.drafts) draft(text, 'deleted');
  return places;
}

// The animations in “Recently deleted”, as a window reads it now: [{ row, id, number, isWhole }]. isWhole: the animation itself was deleted. Else it's
// what was unfinished of it.
export const rowsOf = async window => (await window.drafts.deleted()).rows.filter(({ source }) => source?.play).map(row => ({ row, id: row.id, number: starIn(row.source), isWhole: !!row.source.deleted }));

// ---------- what is another one ----------
const itself = ({ plays, picks, pointerOn, follows, colors, names, skins, ...rest }) => rest;
export const bodyOf = source => { const drawn = [...drawnIn(source)].sort(); return { ...itself(source), colors: drawn.map(ch => [ch, source.colors[ch].toLowerCase(), source.names?.[ch] ?? null]) }; };
const lettersOf = play => [...new Set(play.pictures.flatMap(({ art }) => [...art.join('').replaceAll('.', '')]))].sort();
// A picture in letters says little by itself: what they are goes with it.
const toTheLetter = (source, { name, ...play }) => ({ play, letters: lettersOf(play).map(ch => [ch, source.colors[ch], source.names?.[ch] ?? null, source.follows?.[ch] ?? null]) });
// The pictures in the colors they show.
export function shown(source, play) {
  const colors = shownColors(source, designOf(source));
  return play.pictures.map(({ art, ...more }) => ({ ...more, art: art.map(row => [...row].map(ch => (ch === '.' ? '.' : colors[ch].slice(0, 7).toLowerCase())).join(' ')) }));
}
const plain = ({ name, pictures, ...rest }) => rest;
export const choices = (source, as) => source.picks[as] ?? null;

// exact: false, what somebody sees; else to the letter.
export function differences(before, after, { exact = true } = {}) {
  const out = [], [were, are] = [before, after].map(one => one.plays ?? []), wrong = (what, is) => { if (is) out.push(what); };
  wrong('body', !same(bodyOf(before), bodyOf(after)));
  wrong('skins', !same(before.skins ?? [], after.skins ?? []));
  for (const play of were) {
    const now = playIn(after, play.id), id = short(play.id);
    if (!now) { out.push(`${id}: gone`); continue; }
    wrong(`${id}: name`, now.name !== play.name);
    wrong(`${id}: pictures`, exact ? !same(toTheLetter(before, play), toTheLetter(after, now)) : !same(plain(play), plain(now)) || !same(shown(before, play), shown(after, now)));
  }
  for (const play of are) wrong(`${short(play.id)}: new`, !playIn(before, play.id));
  const both = (all, others) => all.map(({ id }) => id).filter(id => others.some(one => one.id === id));
  wrong('order', !same(both(were, are), both(are, were)));
  for (const as of [...MOMENTS, 'no']) wrong(`choice: ${as}`, !same(choices(before, as), choices(after, as)));
  wrong('pointer', !!before.pointerOn !== !!after.pointerOn);
  wrong('colors nothing has', Object.keys(after.colors).some(ch => !drawnIn(after).has(ch) && !are.some(play => lettersOf(play).some(one => one === ch || after.follows?.[one] === ch))));
  return out;
}

// What the squares in its pictures go along with, seen by trying: for each animation and each color of the drawing (but the pixel with its number) the squares that
// are another color once that one is changed. id -> { letter: ['picture: column,row', ...] }.
const tied = new WeakMap(), TELL = '#0f0e0d';
export function tiesOf(source) {
  if (tied.has(source)) return tied.get(source);
  const { plays = [] } = source, all = new Map(plays.map(({ id }) => [id, {}])), were = new Map(plays.map(play => [play.id, shown(source, play)]));
  for (const letter of [...drawnIn(source)].filter(ch => numberIn(source.colors[ch], '#b1') === null).sort()) {
    const next = changeColor(source, letter, TELL);
    for (const play of next.plays ?? []) {
      const was = were.get(play.id).map(({ art }) => art.map(row => row.split(' ')));
      all.get(play.id)[letter] = shown(next, play).flatMap(({ art }, i) => art.flatMap((row, r) => row.split(' ').flatMap((color, c) => (color !== was[i][r][c] ? [`${i}: ${c},${r}`] : []))));
    }
  }
  tied.set(source, all);
  return all;
}
// A pixel in a picture shows what it showed, or what it is on the companion has another color by now, and it has that one.
export function repainted(before, after, but = []) {
  const faults = [], [then, now] = [before, after].map(source => limbColors(designOf(source).body)), [had, has] = [before, after].map(source => shownColors(source, designOf(source)));
  for (const play of before.plays ?? []) {
    const it = but.includes(play.id) ? null : playIn(after, play.id);
    if (!it) continue;
    play.pictures.forEach(({ art }, i) => art.forEach((row, r) => [...row].forEach((ch, c) => {
      const to = it.pictures[i]?.art[r]?.[c];
      if (ch === '.' || to === '.' || to === undefined) { if (ch !== to) faults.push(`${short(play.id)}: picture ${i} has other pixels`); return; }
      const [was, is] = [had[ch], has[to]].map(color => color.slice(0, 7).toLowerCase());
      if (was === is) return;
      const goal = before.follows?.[ch] ?? ch, name = before.names?.[goal], letter = goal.length === 1 ? Object.keys(after.colors).find(one => (name ? after.names?.[one] === name : one === goal && !after.names?.[one])) : null;
      const [first, color] = goal.length > 1 ? [then[goal], now[goal]] : [before.colors[goal], after.colors[letter]];
      if (!color || color.slice(0, 7).toLowerCase() !== is || first === color) faults.push(`${short(play.id)}: picture ${i}, ${c},${r} was ${was} and is ${is}`);
    })));
  }
  return [...new Set(faults)].slice(0, 6);
}
// The same in each skin that is there before and after, as the engine draws it, where the body and the skin are the same.
export function wornOtherwise(before, after, but = []) {
  const faults = [], alone = (source, play) => designOf({ ...source, plays: [play], picks: { [play.as]: isSwitched(play.as) ? [play.id] : play.id } });
  for (const play of before.plays ?? []) {
    const it = but.includes(play.id) ? null : playIn(after, play.id);
    if (!it) continue;
    const [then, now] = [alone(before, play), alone(after, it)];
    for (const { id } of before.skins ?? []) if (now.skins?.[id]) play.pictures.forEach((_, i) => {
      const [had, has] = [[then, play], [now, it]].map(([design]) => seen(design, play.view, { key: id, play: design.plays[0], i }));
      if ([...had].some(([at, color]) => has.get(at) !== color)) faults.push(`${short(play.id)}: picture ${i} in skin ${short(id)}`);
    });
  }
  return faults;
}

// ---------- a person ----------
// What both editors have. last: the promise of the last keep. sure: the last number that was answered as kept.
function person(window, its) {
  const { w } = its, it = Object.assign(its, { window, last: null, note(from) { w.book.set(it.n, { from, kind: it.kind, id: it.id, screen: it.screen() }); } });
  // (A window can hear later that what it works on goes on as one of its own.)
  its.stop = (it.kind === 'body' ? window.drafts : window.animations).on((whose, answer) => { if (answer?.became === 'as-new' && answer.from === it.id && answer.id) it.id = answer.id; });
  it.step = () => { const from = it.n; it.n = w.next++; it.press(it.n); it.note(from); return it; };
  const heard = n => answer => { if (['kept', 'as-new'].includes(answer?.became)) { it.id = answer.id ?? it.id; w.sure.add(n); it.sure = Math.max(n, it.sure ?? 0); } return answer; };
  it.sends = () => (it.last = Promise.resolve(it.keep()).then(heard(it.n)));
  // One more step, kept.
  it.keeps = async () => { it.step(); const asked = it.sends(); await settle(2); window.drafts.flush(); return until(asked); };
  it.presses = () => Promise.resolve(it.use()).then(heard(it.n));
  it.uses = () => until(it.presses());
  return it;
}

// The editor of animations. of: the one to go on with, as: a new one for that moment. opened: what open has answered already. byId: each call has the
// id that was answered last, and not the visit `open` gave (w.byId: for all of them).
export async function animate(window, { of, as, w, companion = ID, name = of ? undefined : 'Fresh', opened = null, byId = !!w.byId } = {}) {
  opened ??= ok(await until(window.animations.open(companion, of ? { animation: of } : { as })));
  const work = createPlayWork(opened.editor);
  if (!opened.editor.play) work.begin('still');
  const first = opened.editor.play ? starIn({ play: opened.editor.play, colors: opened.editor.colors }) : null;
  const it = { w, kind: 'animation', id: opened.id, from: opened.from, editor: opened.editor, work, n: first, name: name ?? opened.editor.name };
  it.press = n => {                                            // (over the one before it. The editor can have more paper than before)
    work.show(0);
    const { art, colors } = work.picture(), was = art.flatMap((row, r) => [...row].flatMap((ch, c) => (numberIn(colors[ch], '#a1') !== null ? [[c, r]] : [])));
    work.choose(starOf(n)); work.press(was[0] ?? STAR);
    assert.equal(starIn(it.out()), n, 'its number can be seen');
  };
  it.out = () => { const { out, problem } = work.result(); assert.ok(out, `it can be kept: ${problem}`); return out; };
  it.screen = () => { const { play, colors } = it.out(); return { as: play.as, name: it.name, pictures: play.pictures.map(({ art }) => art.map(row => [...row].map(ch => (ch === '.' ? '.' : colors[ch].toLowerCase())).join(' '))) }; };
  const its = () => (byId ? it.id : opened.visit ?? it.id);
  it.keep = () => window.animations.keep(companion, its(), it.out(), it.name);
  it.use = () => window.animations.use(companion, its(), { ...it.out(), name: it.name });
  return person(window, it);
}

// The pixel editor. does(change): something besides the hat.
export async function draw(window, { w, id = ID, opened = null } = {}) {
  const { source, name, from, ...more } = opened ?? ok(await until(window.drafts.open(id))), it = { w, kind: 'body', id, from, source, name, more, n: hatIn(source) };
  it.press = n => { it.source = paint(it.source, 'front', HAT, hatOf(n)); };
  it.does = change => { it.source = change(it.source); return it; };
  it.screen = () => it.source;
  it.keep = () => window.drafts.keep(it.id, it.source, it.name, more);
  it.use = () => window.drafts.use(it.id, { ...more, design: designOf(it.source, it.name), source: it.source, name: it.name });
  return person(window, it);
}

// Whether that state is there, or one somebody made of it later. places: from placesOf.
export function isKept(w, places, n) {
  const comesFrom = one => { for (let now = one, i = 0; now !== null && now !== undefined && i < 100; now = w.book.get(now)?.from, i++) if (now === n) return true; return false; };
  return [...places.keys()].some(comesFrom);
}
export const listIn = (window, id = ID) => window.animations.list(id);
export { same };
