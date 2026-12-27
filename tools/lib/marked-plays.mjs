// Animations whose pictures can be told apart on the canvas, and a companion of ours that plays them in the real runtime, for
// tests that only look at what somebody sees. Import it first (it brings live-runtime.mjs).
//   marked(file, version)      the same file with a few squares of each picture in a color that nothing else has. Another version is
//                              the same animation with other pictures. (Where a file has no room for so many colors, the last
//                              pictures share one.)
//   markedMoments(design, version)   one for each moment it has: { walk | fly, sleep, attack, idle, dance }
//   picksOf(files)             { walk: id, … } of those that are picked for a moment
//   isSwitched(moment)         whether those for it aren't picked, but on or off: now and then, and dancing
//   stand(ids, run, options)   a runtime with these on the floor, nobody doing anything by itself. run gets the live runtime with:
//     seen(id)                 the pictures on the canvas now, ['walk 1.0', …]: the moment, the version and the number of the picture
//     begin(id, moment, { name })   it does that now (name: the id of the animation, for one that is switched). { over, answer, x }:
//                              whether it is over, what came of it, where it was going
//     told(id)                 its `own` changes so far
//     broken(id, animation, how)   from now on that animation throws: 'asked' whenever the companion looks at it, 'drawn' only while
//                              its picture is drawn, or measured in a duel just before that. (Not where it is only laid in: what a file has in it can't throw there.) Answers a function that makes it whole again
//     looksLike(me)            how it stands there, in words that can be compared: size, turn, pose, colors, where its feet are
import { design as read, startLive } from '../live-runtime.mjs';
import { asDrawing } from '../../engine/block.js';
import { playName } from '../../engine/play-pictures.js';
import { cleanAnimation } from '../../engine/own-file.js';
import { isSwitched } from '../../engine/play-moments.js';
import { PAINT_LETTERS } from '../../engine/design-check.js';
import { travelTo } from '../../engine/travel.js';
import { FLOOR } from '../../engine/world.js';
import { momentsOf } from './our-plays.mjs';

export { isSwitched, read };
export const WIDE = 1200, HIGH = 800;
const NUMBER = { walk: 1, fly: 2, sleep: 3, attack: 4, idle: 5, dance: 6, hop: 7, travel: 8, pointer: 9, win: 10, lose: 11 }, marks = new Map();
const MOST_COLORS = 32;                                      // (in one file: engine/own-file.js)
const hex = (n, digits) => n.toString(16).padStart(digits, '0');

export function marked(file, version = 1) {
  const free = [...PAINT_LETTERS].filter(ch => !Object.hasOwn(file.colors, ch)).slice(0, MOST_COLORS - Object.keys(file.colors).length), colors = { ...file.colors }, { play } = file, n = Number(play.id.slice(3));
  const pictures = play.pictures.map((picture, i) => {
    const at = Math.min(i, free.length - 1), ch = free[at], drawn = picture.art.flatMap((row, r) => [...row].flatMap((was, c) => (was === '.' ? [] : [[c, r]]))), art = picture.art.map(row => [...row]);
    colors[ch] = `#e${hex(NUMBER[play.as], 1)}${hex(n % 16, 1)}${hex(version, 1)}${hex(at, 2)}`;
    marks.set(colors[ch], `${play.as} ${version}.${at}`);
    for (const part of [0.2, 0.4, 0.6, 0.8]) { const [c, r] = drawn[Math.floor(drawn.length * part)]; art[r][c] = ch; }
    return { ...picture, art: art.map(row => row.join('')) };
  });
  const got = cleanAnimation({ for: 'bit', ...file, colors, play: { ...play, pictures } });
  if (!got || got.left) throw new Error(`${play.name}: not a clean file`);
  return { colors: got.colors, follows: got.follows, on: got.on, play: got.play };
}
export const markedMoments = (design, version = 1, options) => Object.fromEntries(Object.entries(momentsOf(design, options)).map(([as, file]) => [as, marked(file, version)]));
export const picksOf = files => Object.fromEntries(Object.values(files).filter(({ play }) => !isSwitched(play.as)).map(({ play }) => [play.as, play.id]));
export const renamed = (file, name = `${file.play.name} again`) => ({ ...file, play: { ...file.play, name } });

// What a companion keeps in its pose that says nothing about an animation: where its eyes go, its breath, how far its legs were.
const LIVELY = new Set(['eyes', 'blink', 'breath', 'stride', 'pace']);
const plain = value => (typeof value === 'function' ? 'a function' : typeof value === 'number' ? Math.round(value * 100) / 100 : value ?? null);

// Whether it is laid in just now: that also happens where another one has thrown and is taken out.
const LAYS = /runtime\/(own|follow-own)\.js/;
// Whether the two of a duel are being kept apart: that looks at the picture first, and then it's drawn as it was kept.
const APART = /engine\/bodies\.js/;
function within(files) {
  const { stackTraceLimit } = Error;
  Error.stackTraceLimit = 60;
  try { return files.test(new Error().stack); } finally { Error.stackTraceLimit = stackTraceLimit; }
}

export async function stand(ids, run, { designs = {}, options = {}, throws = false, ...more } = {}) {
  const live = await startLive({ designs: Object.fromEntries(ids.map(id => [id, designs[id] ?? read(id)])), options: { alive: false, gatherings: 'never', size: 4, companions: ids, ...options }, ...more });
  const { runtime, all, canvas, changes } = live, { showMe, commands } = runtime;
  let drawing = false, gone = false, calls = 0;
  for (const name of ['setOwn', 'setSkins', 'setCompanion', 'replaceDesign']) { const real = runtime[name]; runtime[name] = (...args) => { calls++; try { return real(...args); } finally { calls--; } }; }
  runtime.on('draw', () => { drawing = true; });
  runtime.on('frame', () => { drawing = false; for (const id of ids) delete all[id]?.pose.anew; });   // (one can be sent off meanwhile)
  const watched = promise => { const it = { over: false, answer: null }; promise.then(answer => { it.over = true; it.answer = answer; }, error => { it.over = true; it.answer = String(error); }); return it; };
  const page = { ...live,
    async stop() { if (!gone) { gone = true; await live.stop(); } },
    seen: () => [...canvas.ctx.colors].filter(color => marks.has(color)).map(color => marks.get(color)).sort(),
    told: id => changes.filter(change => change.type === 'own' && change.id === id),
    rests: id => Object.fromEntries((changes.filter(change => change.type === 'own' && change.id === id).at(-1)?.rests ?? []).map(({ id: which, why }) => [which, why])),
    begin(id, as, { name, x, by = 260, key } = {}) {
      const me = all[id];
      if (as === 'walk') {
        const goal = x ?? (me.x > WIDE / 2 ? me.x - by : me.x + by), from = me.x;
        const it = watched(new Promise((done, failed) => { commands.run(me, async g => { try { done(await travelTo({ ledge: FLOOR, dx: goal, rest: 'stand' }, g, 'walk')); } catch (e) { failed(e); throw e; } }); }));
        return Object.assign(it, { x: goal, from });
      }
      const byMoment = { fly: 'far', sleep: 'nap', attack: 'pests:bug', hop: 'hop', pointer: 'pointer', win: 'win', lose: 'lose' };
      return watched(showMe.play(id, key ?? byMoment[as] ?? playName(me.design, { id: name })));
    },
    broken(id, animation, how = 'asked') {
      const { design } = all[id], play = design.plays.find(({ id: which }) => which === animation);
      if (how === 'drawn') all[id].pose.anew = true;         // (its drawing is kept while its pose stays the same: companion.js)
      let on = true;
      const say = () => { if (on && !calls && (how === 'asked' || drawing || within(APART)) && !within(LAYS)) throw new Error(`broken when ${how}`); };
      const quietly = ask => { calls++; try { return ask(); } finally { calls--; } };       // (one that was broken before)
      const spoil = (it, key) => { const value = quietly(() => it[key]); Object.defineProperty(it, key, { configurable: true, enumerable: true, get() { say(); return value; } }); };
      if (how === 'asked') spoil(play, 'steps');
      else {
        const { body } = asDrawing(design), looks = (play.view === 'side' ? body.side : body).variants;
        for (const look of new Set(quietly(() => play.steps).map(([one]) => one))) spoil(looks[look], 'art');
      }
      return () => { on = false; };
    },
    looksLike(me) {
      const { shape, pose, view, s, alpha, jump, rot, sink, chute, bbox } = me, over = ({ l, r, t, b }) => [me.x - l, r - me.x, b - t].map(Math.round);   // (one that floats bobs up and down)
      return JSON.stringify({ shape, view, s, alpha, jump: plain(jump), rot: plain(rot), sink: plain(sink), chute: plain(chute), box: bbox && over(bbox), rest: me.anchor?.rest ?? null, high: Math.round(me.y), sleeping: !!me.sleeping, held: !!me.held, moving: !!me.moving,
        idle: me.idle, pose: Object.fromEntries(Object.entries(pose).filter(([key, value]) => !LIVELY.has(key) && value !== null && value !== undefined).map(([key, value]) => [key, plain(value)]).sort(([a], [b]) => (a < b ? -1 : 1))), look: me.look.key });
    } };
  try {
    if (!await live.until(() => ids.every(id => all[id].idle && !all[id].moving))) throw new Error('They never come to rest');
    await live.step(20);
    const out = await run(page, ...ids.map(id => all[id]));
    if (!throws && (live.errors.length || live.failed().length)) throw new Error(`Something went wrong meanwhile: ${live.errors.map(error => error?.stack ?? error).join(' | ')} ${JSON.stringify(live.failed())}`);
    return out;
  } finally { await page.stop(); }
}
