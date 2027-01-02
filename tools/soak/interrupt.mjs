// Cuts a companion's moves short at random moments and looks for what stays behind.
// It runs the real runtime (runtime/index.js) in node on a pretend clock, without a browser: a canvas
// that takes everything and draws nothing, a desktop of three windows and a floor, seeded random
// numbers, so a line of the report can be played again with the same --seed.
//
//   node tools/soak/interrupt.mjs [<id>,<id>...] [options]      (no id: everyone, in an order the seed decides)
//     --moves a,b     only these (keys of Show me: near, far, nap, pests:bug, fight.duel, or an ability's name)
//     --all           every key Show me has for it (dances, lean, chair, file basketball...), not only its own moves
//                     (turning evil only by its name: --moves fight.evil)
//     --kinds a,b     how it's cut short (default: all of KINDS below)
//     --times 4       random moments per move and kind
//     --sample 12     only that many cuts per companion, at random over its moves, kinds and moments (for a quick look)
//     --for 540       stop after about that many real seconds, and say what wasn't reached (default: no limit)
//     --seed 1        another seed, other moments and another sample
//     --with a,b      who else is on screen (default: clawd and duck, plus the friends its abilities name)
//     --verbose       a line for every run, also the good ones
//
// Each move is first played whole (does it end, does it leave anything?), then cut short:
//   picked     it's picked up by the pointer, carried a bit and let go
//   window     the window it's on goes away
//   startwindow  the window it was on when the move began goes away, also when it's on its way elsewhere
//   walking    what it's on or going to goes away at a random moment while it is under way
//   removed    it's taken off screen
//   partner    a friend that takes part is taken off screen
//   friend     a friend that takes part is picked up
//   friendwin  a friend that takes part loses its window (everyone else's stays)
//   clicked    it's clicked: a new move of its own
//   friendclicked  a friend that takes part is clicked
//   renamed    every window's edge begins further left or right and has another name (a line in an app, whose text got longer): that ends
//              nothing. Nobody whose place is still there may fall, or leap to the side where it doesn't in the whole move (in a duel one
//              may leap that far: one that is hit in the middle of its attack comes to rest on the new line, and the attack ends on the old)
// Afterwards everyone rests for a while. Reported: things in the world that weren't there before (props),
// effects that never end, a pose, look, size, opacity, hat, skin or turn that differs from before the move,
// anything else on the companion that changed for good, a friend that never gets free again, someone
// standing in the air, and every error or unhandled rejection. A move that crashes is a finding too, and isn't cut.
//
// A run counts as a test only when the move could be shown, and a cut only when it happened while the move
// was still going; the last lines say how many did, and why the others didn't. Exit code 1 with a finding, or
// when no move was cut short at all; 2 for an option it doesn't know.
//
// What stays on purpose isn't a finding: what says until when it does (until: a painted egg left lying, a hat from
// a friend, a coat of paint) gets that long, and is one only if it's there even then; what a companion wears on its
// drawing for good (KEPT below), and the season it's in.
//
// "remembers" lists fields of its own a whole move changes (what it said last), "note" a field that still
// points to a prop that's gone: neither counts as a finding, look only whether a later move reads it.
//
// Not seen by it: how it looks (render it for that), text surfaces, undersides, the pointer play unless
// asked for with --moves pointer. A form (pose.form) a companion keeps on purpose is reported as "form"
// only when the uninterrupted move doesn't change it.
import { readFile } from 'node:fs/promises';
import { isDeepStrictEqual } from 'node:util';
import path from 'node:path';
import { setImmediate as breathe } from 'node:timers/promises';
import { fileURLToPath } from 'node:url';
import { readOptions, refuse } from './options.mjs';

const ROOT = new URL('../../', import.meta.url);
const KINDS = ['picked', 'window', 'startwindow', 'walking', 'removed', 'partner', 'friend', 'friendwin', 'clicked', 'friendclicked', 'renamed'];
const FRAME = 25;                        // ms a frame
const LONGEST = 150000;                  // ms after which a move counts as never ending
const REST = 9000, SAMPLES = 6;          // ms everyone rests before the first look, and looks 700 ms apart
const AFTER = 6000;                      // ms something that stays for a while may take to go when its time is over (a chick hatches)
const VIEW = { width: 1600, height: 1000 }, FLOOR_Y = 960;

// ---------- a page without a page ----------
function fakeCanvas() {
  const known = { globalAlpha: 1, fillStyle: '#000', filter: 'none', imageSmoothingEnabled: false };
  const ctx = new Proxy(known, {
    get(o, k) {
      if (k in o) return o[k];
      if (k === 'createLinearGradient' || k === 'createRadialGradient') return () => ({ addColorStop() {} });
      if (k === 'measureText') return text => ({ width: 6 * text.length });
      if (k === 'getImageData') return (x, y, w, h) => ({ width: w, height: h, data: new Uint8ClampedArray(4 * w * h) });
      if (k === 'createImageData') return (w, h) => ({ width: w, height: h, data: new Uint8ClampedArray(4 * w * h) });
      return () => {};
    },
    set(o, k, v) { o[k] = v; return true; },
  });
  return { width: 300, height: 150, style: {}, getContext: () => ctx, addEventListener() {} };
}

// Time only moves in step(): timers first, then one frame, then everything that waited for it.
const START = 100000;                    // the pretend clock's first moment: any number this big on a companion is a time
const pretend = { t: START, frames: [], timers: [], n: 0 };
function installPage() {
  globalThis.document = { createElement: fakeCanvas };
  globalThis.window = { devicePixelRatio: 1 };
  globalThis.setTimeout = (cb, ms = 0, ...args) => { pretend.timers.push({ id: ++pretend.n, at: pretend.t + ms, cb: () => cb(...args) }); return pretend.n; };
  globalThis.clearTimeout = id => { pretend.timers = pretend.timers.filter(t => t.id !== id); };
  Date.now = () => new Date(2026, 0, 1, 10, 10).getTime() + pretend.t;
}
async function step(ms = FRAME) {
  pretend.t += ms;
  for (;;) {
    const due = pretend.timers.filter(t => t.at <= pretend.t).sort((a, b) => a.at - b.at || a.id - b.id)[0];
    if (!due) break;
    pretend.timers = pretend.timers.filter(t => t !== due);
    due.cb();
  }
  const frames = pretend.frames; pretend.frames = [];
  for (const cb of frames) cb(pretend.t);
  await breathe();                       // drains the promise chains
}

// ---------- the repo's engine ----------
export async function open() {
  installPage();
  const at = p => import(new URL(p, ROOT));
  const read = async p => JSON.parse(await readFile(new URL(p, ROOT), 'utf8'));
  const [{ createRuntime }, { loadAbilities, ability, abilityNames }, companion, catalog, { props }, fx, travel, world, seasons, { seedOf, randomFrom }] = await Promise.all([
    at('runtime/index.js'), at('engine/abilities.js'), at('engine/companion.js'), at('engine/catalog.js'), at('engine/stage.js'),
    at('engine/particles.js'), at('engine/travel.js'), at('engine/world.js'), at('engine/abilities/seasons.js'), at('preview/gallery/random.js')]);
  const ids = await read('companions/index.json'), designs = {};
  const bring = async id => { designs[id] ??= await read(`companions/${id}/design.json`); };
  await Promise.all(ids.map(bring));
  return { goo: await at('engine/abilities/goo.js'), core: await at('engine/core.js'), createRuntime, loadAbilities, ability, abilityNames, companion, catalog, props, fx, travel, world, seasons, seedOf, randomFrom, designs, bring, ids };
}

// A runtime with these companions standing on the middle window, the first one in its middle.
export async function stage(E, list, seed, first, lost = () => {}, options = {}, floorRest) {
  Math.random = E.randomFrom(E.seedOf(seed));
  pretend.frames = []; pretend.timers = [];
  let windows = [
    { id: 'mid', l: 200, r: 1400, t: 640, b: 900, z: 1 },
    { id: 'left', l: 60, r: 560, t: 330, b: 520, z: 2 },
    { id: 'right', l: 980, r: 1560, t: 300, b: 520, z: 3 },
  ];
  const own = [];                        // a window of a companion's own, put under it when only it shall lose its place
  let off = 0;                           // how much further right its edge begins than the window
  const surfaceOf = w => ({ id: `${w.id}:top${off ? `+${off}` : ''}`, kind: 'edge', ownerId: w.id, x1: w.l + off, x2: w.r, y: w.t });
  const world = { snapshot: () => ({ viewport: VIEW, floor: { x1: 0, x2: VIEW.width, y: FLOOR_Y, rest: floorRest },
    surfaces: [...windows, ...own].map(surfaceOf), occluders: windows.map(w => ({ ...w })) }) };
  const at = i => 0.5 + [0, 0.13, -0.13, 0.27, -0.27, 0.38, -0.38][i % 7];
  let feed = null;
  const rt = await E.createRuntime({ canvas: fakeCanvas(), designs: Object.fromEntries(list.map(id => [id, E.designs[id]])), world,
    input: { subscribe(fn) { feed = fn; return () => { feed = null; }; } },
    clock: { now: () => pretend.t, requestFrame: cb => { pretend.frames.push(cb); return cb; }, cancelFrame: cb => { pretend.frames = pretend.frames.filter(f => f !== cb); } },
    options: { companions: list, alive: false, size: 5, place: (me, why, spot) => { if (why === 'lost') lost(me, spot); return false; }, initialSpots: Object.fromEntries(list.map((id, i) => [id, { surfaceId: 'mid:top', at: i ? at(i) : first }])), ...options } });
  rt.start();
  return { rt, input: e => feed?.(e), rename: by => { off += by; }, removeWindow: id => { windows = windows.filter(w => w.id !== id); }, windows: () => windows };
}
// Every key Show me has for a companion on such a screen, whoever else is there.
export async function everyKey(E, id) {
  const { rt } = await stage(E, [id], id, 0.5), keys = rt.showMe.list(id).map(entry => entry.key), gone = rt.destroy();
  let over = false;
  gone.then(() => { over = true; });
  await run(5000, () => over);
  return keys;
}
export const run = async (ms, until = () => false) => { for (const end = pretend.t + ms; pretend.t < end;) { if (until()) return true; await step(); } return until(); };

// ---------- what a companion is like when it rests ----------
// What one keeps on its drawing on purpose, through everything it does. (A form is a look kept that way too; a move
// may change it only now and then, so a cut one can be the first that does.)
const KEPT = {
  hedgehog: /^pose\.form: \w+ -> (0|leaf|apple)$/,        // what sticks to its spines
  // (Letters it wears for good, all of them at once: one or two others are what a move left.)
  unread: /^pose\.swap: \S+ -> \{(.,){34}.\}$/,           // its number, on the 35 cells of its belly
  robot: /^pose\.swap: \S+ -> \{([1-4Vv](,[1-4Vv])*)?\}$/,  // its battery (none while it's full) and its wheel
  'hermit-crab': /^pose\.swap: \S+ -> \{[1-7](,[1-7])*\}$/,  // the number its dice shows, when it lives in one
  clock: /^alarmDue: 0 -> true$/,                         // an alarm it was woken before: its next nap forgets it
};
// Changes all the time, or is the runtime's own bookkeeping.
const LIVELY = new Set(['x', 'y', 'gen', 'nextMorph', 'nextBlink', 'nextVis', 'bbox', 'rig', 'lastX', 'lastDir', 'babyCache', 'running', 'anchor', 'dest', 'gaze', 'idle', 'lost', 'bob',
  'depart', 'target', 'design', 'shapes', 'pose', 'look', 'outfit', 'shape', 'face', 'wakeRequest', 'waryAt', 'view',
  'lastForms', 'lastSummon']);                            // (and what it showed last, to show something else next time)
// Drawing functions are compared separately, even when they return nothing.
const plain = v => (v === undefined || v === null || v === false || v === 0 ? 0 : typeof v === 'object' ? (Array.isArray(v) ? `[${v.length}]` : `{${Object.keys(v)}}`) : typeof v === 'function' ? 'a function' : typeof v === 'number' ? Math.round(v * 1000) / 1000 : v);
const isTime = v => typeof v === 'number' && v >= START;       // (when it last did something, to wait with the next one)
const BLINKS = new Set(['blink', 'breath', 'stride']);
const UNKNOWN = "can't be shown: unknown";
const OLD = 'a prop that is gone';           // a field that still points to one: a note, it matters only if a later move reads it
function drawing(me) {
  return { swap: me.pose.swap, patch: me.pose.patch, tint: me.tint };
}
function checkDrawing(found, me, was) {
  for (const [field, value] of Object.entries(drawing(me))) {
    if (typeof value === 'function' && value !== was.raw[field]) found.add(`${me.design.id} still has a ${field} function`);
  }
}
// All finds use the same 28 keys. Compare their letters with the find it remembers.
function missingFind(E, me) {
  const expected = { pose: {} }, name = E.goo.findOf(me), swap = me.pose.swap;
  E.goo.show(expected, name);
  return (!swap && name === 'duck') || isDeepStrictEqual(swap, expected.pose.swap) ? 0 : JSON.stringify(swap) || 'missing';
}
function lookAt(E, me) {
  const s = {}, put = (k, v) => { s[k] = plain(v); };
  for (const [k, v] of Object.entries(me)) if (!LIVELY.has(k)) put(k, v?.kind && v.owner && !E.props.has(v) ? OLD : v);
  if (typeof me.tint === 'function' && me.tint('#808080') === '#808080') put('tint', null);   // (a flash that's over)
  for (const [k, v] of Object.entries(me.pose)) if (!BLINKS.has(k)) put('pose.' + k, (k === 'swap' || k === 'patch') && typeof v === 'function' ? v() : v);
  Object.defineProperty(s, 'raw', { value: drawing(me) });
  if (me.design.id === 'slime') s['pose.swap'] = missingFind(E, me);
  const turned = !!me.design.winter && me.look?.season === 'winter' && me.look === E.seasons.lookIn(me, 'winter');   // (the same skin in another season)
  put('season', turned ? me.look.season : null); s.look = turned ? me.look.spring : me.look; s.design = me.design;
  for (const [k, v] of Object.entries(me.outfit)) put('outfit.' + k, v);
  put('shape', `${me.shape.bw}x${me.shape.bh}+${me.shape.leg}`); put('view', me.view);
  return s;
}
// Where it should be, given what it stands on.
function place(E, me) {
  if (me.atHome) return null;
  if (!me.anchor) return 'has no spot';
  if (me.anchor.ledge?.kind === 'top') return 'still sits on somebody';     // (only during a meeting: ontop.js)
  const pt = E.companion.spotPoint(me, me.anchor);
  if (!pt) return 'its spot is gone';
  return Math.hypot(pt.x - me.x, pt.y - me.y) > 2 ? `is ${Math.round(me.x - pt.x)},${Math.round(me.y - pt.y)} from its spot` : null;
}

// What is left behind. A thing that says how long it stays (`until`: a painted egg, a coat of paint) has that long,
// and is looked at once that's over; everything else right away.
async function leftBehind(E, S, before) {
  const { cast } = S.rt.inspect;
  const due = new Map(), found = new Set();
  // Give cancelled work time to unwind, but catch a stalled coat before it fades.
  const wet = new Map();
  for (const me of before.who.keys()) {
    const coat = me.look?.coat;
    if (coat?.progress < 1) wet.set(coat, coat.progress);
  }
  await run(350);
  for (const [me, was] of before.who) {
    const id = me.design.id, coat = me.look?.coat;
    if (coat && wet.has(coat) && wet.get(coat) === coat.progress) found.add(`${id} has an unfinished coat`);
    const gone = !cast.includes(me);
    if (gone && id === 'slime' && missingFind(E, me)) found.add('slime.pose.swap lost its find off screen');
    if (gone && (me.moving || me.sleeping || me.held || me.carrier || me.s !== E.companion.scaleOf(me))) found.add(`${id} is still active off screen`);
    if (gone || me.idle) checkDrawing(found, me, was);
  }
  await run(REST - 350);
  await run(60000, () => cast.every(o => o.idle));
  const stays = thing => {
    const end = Number.isFinite(thing?.until) ? thing.until + AFTER : 0;
    if (end > pretend.t) due.set(thing, end);
    return end > pretend.t;
  };
  const overdue = thing => {                   // (what differences() says of it)
    if (Number.isFinite(thing.until) && thing.until + AFTER > pretend.t) return;                  // (it got more time)
    if (S.rt.inspect.props.has(thing)) found.add(left(thing));
    for (const o of cast) if (o.look?.coat === thing) found.add(`${o.design.id}: another look`);
  };
  // (One can leave another in its place, a chick out of its egg, which has its own time. A few times, not for ever.)
  for (let round = 1; ; round++) {
    due.clear();
    for (const f of await differences(E, S, before, round < 4 ? stays : () => false)) found.add(f);
    if (!due.size) return [...found];
    while (due.size) {
      await step(4 * FRAME);
      for (const [thing, end] of due) if (pretend.t >= end) {
        due.delete(thing);
        overdue(thing);
      }
    }
  }
}

const left = p => `a prop stays: ${p.kind || 'unnamed'}${p.owner?.design ? ` of ${p.owner.design.id}` : ''}`;

// What differs from `before` in every one of some looks over a few seconds (so a glance or a blink doesn't count),
// without what `stays` for now.
async function differences(E, S, before, stays) {
  const { rt } = S, found = new Map();
  for (let k = 0; k < SAMPLES; k++) {
    const now = new Set();
    for (const p of rt.inspect.props) if (!before.props.has(p) && !stays(p)) now.add(left(p));
    if (E.fx.count() && !before.effects) now.add(`${E.fx.count() > 6 ? 'many' : 'some'} effects`);
    for (const me of rt.inspect.cast) {
      const id = me.design.id, was = before.who.get(me), is = lookAt(E, me);
      if (!me.idle) now.add(`${id} never gets free`);
      const off = place(E, me);
      if (off) now.add(`${id} ${off}`);
      if (!was) continue;
      // (Resting another way than before is fine: what a rest sets is compared only when it's the same rest.)
      const same = me.anchor?.rest === before.rest.get(me);
      checkDrawing(now, me, was);
      for (const k2 of new Set([...Object.keys(was), ...Object.keys(is)])) {
        if ((was[k2] ?? 0) === (is[k2] ?? 0) || isTime(was[k2]) || isTime(is[k2])) continue;
        // (One that wore a swap of letters before wears it on purpose, like the colors of the last edge it hit.)
        if (k2 === 'pose.swap' && typeof was.raw.swap === 'function' && was.raw.swap === is.raw.swap) continue;
        if (k2 === 'look' && stays(me.look?.coat)) continue;
        if (!same && /^(pose\.(sit|legs|arm|glasses|eyes)|shape|view|rot)/.test(k2)) continue;
        const what = `${k2}: ${was[k2] ?? 0} -> ${is[k2] ?? 0}`;
        if (!KEPT[id]?.test(what)) now.add(k2 === 'look' ? `${id}: another look (${was.look?.key} -> ${is.look?.key}${me.look?.coat ? ', a coat' : ''})` : k2 === 'design' ? `${id}: another design` : `${id}.${what}`);
      }
    }
    for (const f of now) found.set(f, (found.get(f) || 0) + 1);
    await run(700);
  }
  return [...found].filter(([, n]) => n === SAMPLES).map(([f]) => f);
}

// Whether there is still a line of that window where this spot was, whatever it is called, and one under the feet of whoever isn't up in the air.
function stillFree(E, me, spot) {
  const on = spot && E.travel.baseOf(spot), has = (l, x) => x >= l.x1 && x <= l.x2;
  const lines = E.world.discoverLedges({ again: false }).filter(l => l.ownerId), under = lines.filter(l => Math.abs(me.y - l.y) <= 2);
  return lines.some(l => l.ownerId === on?.ownerId && has(l, on.x1 + spot.dx)) && (!under.length || under.some(l => has(l, me.x)));
}

// ---------- one run ----------
// Gives { left, errors, took, helpers, tested, note }: what stays behind, what went wrong, how long the move took,
// who took part, whether it tested anything (see above), and what to say about it, mostly why it didn't.
const spotId = me => (me.dest || me.anchor) && (me.dest || me.anchor).ledge?.id;
// `at`: where on its window it starts, 0 to 1.
export async function trial(E, id, key, { kind = null, when = 0.5, length = 0, company, seed, at = 0.5, floorRest }) {
  const errors = [], say = console.error, warn = console.warn;
  console.error = (...a) => errors.push(a.map(x => x?.stack?.split('\n').slice(0, 3).join(' | ') || String(x)).join(' '));
  const rejected = e => errors.push('unhandled: ' + (e?.stack?.split('\n').slice(0, 3).join(' | ') || e));
  process.on('unhandledRejection', rejected);
  let S = null, note = null, tested = true, left = [], took = 0, helpers = new Set();
  const fell = new Set();                // who lost its ground under way
  const walks = [];                      // from when to when it was under way, ms into the move
  const leaps = {};                      // how far each went sideways in one frame, at most, while it showed
  try {
    S = await stage(E, [id, ...company], `${id}:${key}:${seed}`, at, (o, spot) => { if (kind === 'renamed' ? stillFree(E, o, spot) : o.moving) fell.add(`${o.design.id} (${spot?.ledge?.id ?? spot?.ledge?.kind ?? 'nothing'})`); }, {}, floorRest);
    const { rt } = S, me = rt.inspect.all[id], cast = rt.inspect.cast;
    let effects = false;                 // (embers, smoke or sparkles some have about them at rest too)
    const settled = () => { effects ||= E.fx.count() > 0; return false; };
    await run(20000, () => cast.every(o => o.idle));
    await run(4000, settled);
    if (key === 'pointer') S.input({ type: 'move', x: me.x + 160, y: me.y - 60, pointerId: 9, pointerType: 'mouse', pressed: false });
    const before = { props: new Set(rt.inspect.props), who: new Map(cast.map(o => [o, lookAt(E, o)])), rest: new Map(cast.map(o => [o, o.anchor?.rest])), effects };
    const t0 = pretend.t, began = spotId(me);
    let over = null;                     // how the Show me went, once it is over: { played, reason }
    const shown = rt.showMe.play(id, key).then(how => { over = how; });
    const unplayed = () => (over.reason === 'failed' ? 'it failed' : `can't be shown: ${over.reason}`);
    let under = false;
    const was = new Map();
    const busy = () => {
      for (const o of cast) {
        const { x } = o, shows = o.alpha > 0 && o.sink < 1 && !o.atHome, from = was.get(o);
        if (shows && from !== undefined) leaps[o.design.id] = Math.max(leaps[o.design.id] ?? 0, Math.abs(x - from));
        if (shows) was.set(o, x); else was.delete(o);
      }
      for (const o of cast) if (o !== me && !o.idle) helpers.add(o);
      if (me.moving && !under) walks.push([pretend.t - t0, Infinity]);
      if (!me.moving && under) walks.at(-1)[1] = pretend.t - t0;
      under = me.moving;
    };
    if (!kind) {
      await run(LONGEST, () => { busy(); return over; });
      took = pretend.t - t0;
      for (const who of fell) left.push(`loses its ground under way, and nothing closed: ${who}`);
      if (!over) left.push(`still going after ${LONGEST / 1000} s`);
      else if (!over.played) { tested = false; note = unplayed(); }
    } else {
      await run(Math.max(FRAME, when * length), () => { busy(); return over; });
      const friend = () => [...helpers].filter(o => cast.includes(o)).sort((a, b) => a.idle - b.idle)[0]
        ?? cast.find(o => o !== me && (plain(o.pose.eyes) !== before.who.get(o)?.['pose.eyes'] || o.look?.coat || o.bob));
      const alone = () => { tested = false; note = 'nobody else in it then'; };
      const grab = async o => {
        const b = o?.bbox, x = b ? (b.l + b.r) / 2 : 0, y = b ? (b.t + b.b) / 2 : 0;
        let held = false;
        if (b && S.input({ type: 'down', x, y, pointerId: 1 })) {
          for (let k = 1; k <= 24; k++) { S.input({ type: 'move', x: x + 5 * k, y: y - 4 * k, pointerId: 1, pressed: true }); held ||= !!o.held; await step(); }
          if (o.held && !o.anchor && o.s !== E.companion.scaleOf(o)) left.push(`${o.design.id} is size ${o.s} in the hand instead of ${E.companion.scaleOf(o)}`);
          S.input({ type: 'up', x: x + 120, y: y - 96, pointerId: 1 });
        }
        if (!held) { tested = false; note = "couldn't be picked up then"; return; }      // (not in sight, or behind someone else)
        if (cast.includes(o) && o.dest === null && !o.anchor && !o.held && !o.moving) note = 'odd';
      };
      const lose = (o, spot = o && spotId(o)) => {
        const w = S.windows().find(q => spot?.startsWith(q.id + ':'));
        if (w) S.removeWindow(w.id); else { tested = false; note = 'on the floor then, or in the air'; }
      };
      // (Free again, it's over, and the Show me says so with the next frame. An evil one is free before it hunts.)
      if (over || (me.idle && !(key === 'fight.evil' && me.evil))) { tested = false; note = over && !over.played ? unplayed() : 'over already'; }
      else switch (kind) {
        case 'picked': await grab(me); break;
        case 'window': lose(me); break;
        case 'walking': if (me.moving) lose(me, spotId(me) ?? me.along?.id); else { tested = false; note = 'not under way then'; } break;
        case 'startwindow': lose(me, began); break;
        case 'removed': rt.setOnScreen(id, false); break;
        case 'partner': { const o = friend(); if (o) rt.setOnScreen(o.design.id, false); else alone(); break; }
        case 'friend': { const o = friend(); if (o) await grab(o); else alone(); break; }
        case 'friendwin': { const o = friend(); if (o) lose(o); else alone(); break; }
        case 'renamed': S.rename(when * 1000 % 2 < 1 ? 90 : -90); await run(LONGEST, () => { busy(); return over; }); break;
        case 'clicked': rt.commands.run(me, async () => {}); break;
        case 'friendclicked': {
          const o = friend();
          if (!o) { alone(); break; }
          // A replacement may choose the very same gaze. Watch it while the old move winds down.
          rt.commands.run(o, async g => {
            const eyes = o.pose.eyes === 'up' ? 'up' : 'wide';
            o.pose.eyes = eyes;
            o.rot = 0.4; o.bob = 20;
            try {
              for (const end = pretend.t + 4000; pretend.t < end;) {
                await E.core.tick(g);
                if (o.pose.eyes !== eyes) { left.push(`${o.design.id} lost its new gaze`); break; }
                if (o.rot !== 0.4 || o.bob !== 20) { left.push(`${o.design.id} lost its new pose`); break; }
              }
            } finally {
              if (E.core.isCurrent(g)) { o.pose.eyes = 'center'; o.rot = o.bob = 0; }
            }
          });
          break;
        }
        default: throw new Error('Unknown kind: ' + kind);
      }
    }
    if (kind === 'renamed') for (const who of fell) left.push(`loses its ground, which is still there: ${who}`);
    left.push(...await leftBehind(E, S, before));
    if (!over) await run(LONGEST, () => over);
    if (!over) left.push('the Show me never ends'); else await shown;
    if (over?.reason === 'failed' && !errors.length) errors.push('it failed, and nothing says why');
  } catch (e) { errors.push('thrown: ' + (e.stack?.split('\n').slice(0, 4).join(' | ') || e)); }
  finally {
    if (S) { const gone = S.rt.destroy(); let done = false; gone.then(() => { done = true; }, () => { done = true; }); await run(5000, () => done); }
    await breathe();
    process.off('unhandledRejection', rejected); console.error = say; console.warn = warn;
  }
  return { left, errors: [...new Set(errors)], took, note, tested, walks, leaps, helpers: [...helpers].map(o => o.design.id) };
}

// ---------- the report ----------
const LOOKS = new Set('jump alpha tint rot rotAround sink chute think typing sleeping dancing held moving stand chair bed speaker evil hurry s'.split(' '));
const COUNTS = new Set(['corner.edge']);                                 // goes on with every trip and fall, on purpose
const plainly = f => f.split(': ')[0];                                   // "lag.alpha: 1 -> 0.3" without its values
const memory = f => /^[\w-]+\.pose\.form: /.test(f) || /^[\w-]+\.\w+: /.test(f) && !LOOKS.has(f.match(/\.(\w+)/)[1]);
// Plays all of it. ids: who (none: everyone); options as on the command line. Gives { runs, wholes, cuts, bad,
// wasted: { why: how many runs }, unreached }.
export async function soak(E, { names: ids = [], moves = null, kinds = KINDS, times = 4, sample = 0, seed = 1, for: seconds = Infinity, with: others = null, all = false, verbose = false } = {}, say = console.log) {
  const order = E.randomFrom(E.seedOf(`order:${seed}`));
  const who = ids.length ? ids : E.ids.map(id => [order(), id]).sort((a, b) => a[0] - b[0]).map(([, id]) => id);
  for (const id of who) if (!E.designs[id]) await E.bring(id);      // (one that isn't in index.json yet)
  await E.loadAbilities(E.designs);
  const got = { runs: 0, wholes: 0, cuts: 0, bad: 0, wasted: {}, unreached: [] };
  const until = performance.now() + 1000 * seconds, late = () => performance.now() > until;
  const finding = text => { say(`      ${text}`); got.bad++; };
  const known = new Set(), unasked = new Set();   // which of the moves asked for somebody has, and which a sample left out
  const waste = r => { got.wasted[r.note] = (got.wasted[r.note] || 0) + 1; };
  for (const id of who) {
    if (late()) { got.unreached.push(id); continue; }
    const design = E.designs[id], own = E.abilityNames(design), friends = own.flatMap(a => E.ability(a)?.partners || []);
    const company = (others || [...new Set([...friends.filter(f => E.designs[f]).slice(0, 2), 'clawd', 'duck'])]).filter(o => o !== id);
    const mine = ['near', 'far', ...E.catalog.ownTravel(design), ...E.catalog.ownIdle(design), 'pests:bug', 'pests:glitch', 'fight.duel', 'nap', ...(design.moves?.pointer ? ['pointer'] : [])];
    let keys = moves || [...new Set(mine)];
    if (all) keys = [...new Set([...keys, ...(await everyKey(E, id)).filter(key => key !== 'fight.evil')])];
    // Every kind, `times` times over the length of each move, or a few of these at random.
    let planned = keys.flatMap(key => kinds.flatMap(kind => Array.from({ length: times }, (_, k) => ({ key, kind, k }))));
    if (sample) {
      const draw = E.randomFrom(E.seedOf(`${id}:sample:${seed}`));
      planned = planned.map(c => [draw(), c]).sort((a, b) => a[0] - b[0]).slice(0, sample).map(([, c]) => c);
      const drawn = keys.filter(key => planned.some(c => c.key === key));
      for (const key of keys) if (!drawn.includes(key)) unasked.add(key);
      keys = drawn;
    }
    say(`\n${id} (with ${company.join(', ')})`);
    const told = new Set();              // what a whole move leaves is said once: something it keeps after every move, such as Unread's number
    for (const key of keys) {
      if (late()) { got.unreached.push(`${id} ${key}`); continue; }
      const random = E.randomFrom(E.seedOf(`${id}:${key}:when:${seed}`));
      const at = [0.5, 0.5, 0.04, 0.96][Math.floor(E.randomFrom(E.seedOf(`${id}:${key}:at:${seed}`))() * 4)];   // (often near an end: many moves first make room)
      const whole = await trial(E, id, key, { company, seed, at });
      got.runs++;
      say(`  ${key}: ${(whole.took / 1000).toFixed(1)} s${whole.helpers.length ? `, with ${whole.helpers.join(', ')}` : ''}${whole.note ? ` (${whole.note})` : ''}`);
      for (const e of whole.errors) finding(`whole: ${e}`);
      // What the whole move leaves behind too: its looks are a finding, a field of its own is a memory
      // (what it said last, how many dreams it had), which a cut one may change as well.
      // A form it changes into is kept on purpose.
      const usual = new Set([...COUNTS, ...whole.left.filter(f => !memory(f)).map(plainly)]), keeps = [...new Set(whole.left.filter(memory).map(plainly))];
      if (whole.note !== UNKNOWN) known.add(key);
      if (keeps.length) say(`      remembers ${keeps.join(', ')}`);
      for (const f of whole.left) if (!memory(f) && !told.has(f)) { told.add(f); finding(`whole: ${f}`); }
      if (!whole.tested) { waste(whole); continue; }          // (it failed, or it's another companion's move, named with --moves)
      got.wholes++;
      for (const kind of kinds) {
        const found = new Map(); let tried = 0, skipped = 0;
        for (let k = 0; k < times; k++) {
          let when = (k + random()) / times;                  // spread over the move, at a random moment of each part
          if (kind === 'walking') {                           // (the first walks more often than the later ones)
            const walks = whole.walks.filter(([, to]) => to < Infinity), [from, to] = walks[Math.floor(walks.length * random() ** 2)] || [];
            if (!walks.length) continue;
            when = (from + (to - from) * random()) / whole.took;
          }
          if (!planned.some(c => c.key === key && c.kind === kind && c.k === k)) continue;
          if (late()) { got.unreached.push(`${id} ${key} ${kind}`); continue; }
          const r = await trial(E, id, key, { kind, when, length: whole.took, company, seed, at });
          if (kind === 'renamed' && !key.startsWith('fight.')) for (const [who, far] of Object.entries(r.leaps)) if (far > Math.max(45, 1.5 * (whole.leaps[who] ?? 0))) r.left.push(`${who} leaps ${Math.round(far)} px to the side (in the whole move ${Math.round(whole.leaps[who] ?? 0)} at most)`);
          got.runs++; tried++;
          if (r.tested) got.cuts++; else { waste(r); skipped++; }
          // (An error the whole move has too, word for word, was said already.)
          const news = [...r.left.filter(f => !usual.has(plainly(f)) && !keeps.includes(plainly(f))), ...r.errors.filter(e => !whole.errors.includes(e))];
          for (const f of news) (found.get(f) || found.set(f, []).get(f)).push(`${(when * whole.took / 1000).toFixed(2)} s`);
          if (verbose) say(`      ${kind} at ${(when * whole.took / 1000).toFixed(2)} s: ${[...r.left, ...r.errors].join('; ') || 'clean'}${r.note ? ` (${r.note})` : ''}`);
        }
        for (const [f, at] of found) { const text = `${kind} at ${at.join(', ')}: ${f}`; if (f.endsWith(OLD)) say(`      note, ${text}`); else finding(text); }
        if (tried && skipped === tried && verbose) say(`      ${kind}: never possible`);
      }
    }
  }
  if (!got.unreached.length) for (const key of moves || []) if (!known.has(key)) (unasked.has(key) ? say(`  ${key}: not in the sample`) : finding(`--moves ${key}: none of them has it`));
  return got;
}

// The last lines, and whether it's all right: nothing found, and something tested.
export function verdict({ runs, wholes, cuts, bad, wasted, unreached }) {
  const lines = [], idle = Object.entries(wasted), n = idle.reduce((sum, [, k]) => sum + k, 0);
  if (unreached.length) lines.push(`Out of time before: ${[...new Set(unreached)].join('; ')}`);
  lines.push(`${runs} runs: ${wholes} moves played whole, ${cuts} cut short${n ? `; ${n} tested nothing (${idle.map(([why, k]) => `${k} ${why}`).join(', ')})` : ''}`);
  if (!cuts) lines.push('No move was cut short, so nothing was tested.');
  lines.push(bad ? `${bad} findings` : cuts ? 'nothing left behind' : 'no findings either');
  return { lines, ok: !bad && cuts > 0 };
}

async function main() {
  const usage = `node tools/soak/interrupt.mjs [<id>,<id>...] [--moves a,b] [--all] [--kinds ${KINDS}] [--times 4] [--sample 12] [--for seconds] [--seed 1] [--with a,b] [--verbose]`;
  const options = readOptions(usage, { moves: 'list', all: 'flag', kinds: 'list', times: 'count', sample: 'count', for: 'seconds', seed: 'seed', with: 'list', verbose: 'flag' }, process.argv.slice(2), { names: true });
  const odd = options.kinds?.find(k => !KINDS.includes(k));
  if (odd) refuse(`--kinds ${odd}: there is no such kind.`, usage);
  const { lines, ok } = verdict(await soak(await open(), options));
  console.log(`\n${lines.join('\n')}`);
  process.exitCode = ok ? 0 : 1;
}
if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) await main();
