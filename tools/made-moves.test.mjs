// Every move in engine/made-moves.js, played by the real engine on plain drawings that have exactly
// what the move needs and nothing else: with legs, without, floating, big and tiny, several times
// each. It must not throw, never end, ask for something its entry doesn't say, or leave the companion
// tilted, sunk or invisible. Then again on drawings that also have what it uses: all of that must be
// asked for. And on drawings that lack one of its needs, where it must show what's wrong without it;
// so nothing is held back from a drawing it would work on. Last, a wide one near the end of its
// surface must stay on it, one that sits must play the move like one that stands, an attack must work on
// another companion too, and nothing may stay behind when a move is cut short. Run it after changing the
// table or a move in it:
//   node --test tools/made-moves.test.mjs
// MOVES=peekaboo,topple before it plays just those.

import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { bounds } from '../engine/pixels.js';
import { BoundsCanvas, BoundsContext } from './lib/bounds-canvas.mjs';
import { RecordingClock, loadAbilities } from './lib/idle-recording.mjs';   // (sets up a page without a browser first)
import { seedOf } from '../preview/gallery/random.js';

const { env, startRun, tick, Cancelled } = await import('../engine/core.js');
const { useClock } = await import('../engine/clock.js');
const { makeCompanion, drawCompanion, morph, setShape, resetPose, snapShape, spotPoint, reachOf, groundLift, cast } = await import('../engine/companion.js');
const { initWorld, discoverLedges, FLOOR } = await import('../engine/world.js');
const { arrive, travelTo, fallDown } = await import('../engine/travel.js');
const { props, drawStage, drawStageFront, clearProps } = await import('../engine/stage.js');
const fx = await import('../engine/particles.js');
const { ability, registerAbilities } = await import('../engine/abilities.js');
const { lookFor } = await import('../engine/skins.js');
const { ITEMS } = await import('../engine/props.js');
const { sleep, pestFight } = await import('../engine/acts.js');
const { attackOnce, rangeOf } = await import('../engine/fights.js');
const { pointerInput, resetPointer } = await import('../engine/pointer.js');
const { play: playPointer } = await import('../engine/pointer-play.js');
const { WALKS, ATTACKS, SLEEPS } = await import('../ui/content.js');
const { setLanguage } = await import('../engine/i18n.js');
const { mouthOf } = await import('../engine/abilities/anybody.js');
const { POT_W, RIM } = await import('../engine/abilities/potofgold.js');
const { MADE_MOVES, MADE_DEFAULTS } = await import('../engine/made-moves.js');

// ---------- the table's own words ----------
const KEYS = new Set(['as', 'down', 'needs', 'uses', 'letters', 'partner', 'ownSize', 'more', 'mood']);
const MOODS = ['calm', 'funny', 'magic'];
const LISTS = ['walk', 'hop', 'travel', 'sleep', 'attack', 'idle', 'pointer'];
const yes = v => v === true, bool = v => typeof v === 'boolean';
const names = v => Array.isArray(v) && v.length > 0 && v.every(n => typeof n === 'string' && n);
const PARTS = {
  arms: v => v === true || v === 'block', legs: bool, floats: bool, side: yes, looks: names, sideLooks: names,
  marks: v => names(v) && v.every(m => ['neck', 'tail', 'horn', 'stem', 'hat'].includes(m)), items: names, sized: yes, round: yes,
};
const BUILT_IN = { walk: WALKS, attack: ATTACKS, sleep: SLEEPS };   // the engine's own styles, with their words
const PICKS = 6;                                                    // at most this many choices for each part before "More"
const RESERVED = /^[\u0240-\u024F]$/;                               // the only letters a move may take

// ---------- plain drawings ----------
// Their colors have letters no move reads, so every letter a move asks for is one it lacks.
const palette = { 'Ā': '#3E8E5A', 'ā': '#63C07F' };
const box = (w, h) => Array.from({ length: h }, (_, r) => Array.from({ length: w }, (_, c) => (r && c && r < h - 1 && c < w - 1 ? 'ā' : 'Ā')).join(''));
const SIZES = {
  normal: { w: 11, h: 10, eyes: { style: 'bead', at: [[2, 3], [7, 3]], color: '#1A1A1A' } },
  big: { w: 30, h: 26, eyes: { style: 'bead', at: [[7, 8], [20, 8]], color: '#1A1A1A' } },
  tiny: { w: 5, h: 4, eyes: { style: 'none', at: [] } },            // (eyes painted into the drawing)
  wide: { w: 32, h: 32, eyes: { style: 'none', at: [] } },
  flat: { w: 32, h: 8, eyes: { style: 'none', at: [] } },
  long: { w: 22, h: 9, eyes: { style: 'none', at: [] } },
  tall: { w: 5, h: 26, eyes: { style: 'none', at: [] } },
};
const KINDS = {
  legs: { legs: { cols: [2, 8], color: '#3E8E5A' } },
  noLegs: { legs: { style: 'none', length: 0 } },
  floats: { legs: { style: 'none', length: 3 } },
};
const fitsKind = ({ needs = {} }, kind) => (needs.legs === undefined || needs.legs === (kind === 'legs')) && (needs.floats === undefined || needs.floats === (kind === 'floats'));

// A companion of a kind and size with what `has` lists (an entry's needs, or its needs and uses).
function drawing(kind, size, has, { letters = {}, ownSize = [] } = {}) {
  const { w, h, eyes } = SIZES[size];
  const looks = (list = [], lw = w) => Object.fromEntries(list.map(n => [n, { art: ownSize.includes(n) ? box(lw + 3, Math.max(3, h - 2)) : box(lw, h) }]));
  const body = { kind: 'art', art: box(w, h), palette: { ...palette, ...letters }, eyes, ...KINDS[kind], variants: looks(has.looks) };
  if (kind === 'legs') body.legs = { ...body.legs, cols: [1, w - 2] };
  if (has.arms) body.arms = has.arms === 'block' ? { style: 'block', row: Math.floor(h / 2), width: 2, length: 4, color: '#3E8E5A', hand: '#63C07F' } : { row: Math.floor(h / 2), color: '#3E8E5A' };
  if (has.sized) body.sized = { [`${w + 1}x${h - 1}`]: { art: box(w + 1, h - 1) } };
  const sideMarks = { neck: { head: [[w - 5, w - 1, 3]], pivot: [w - 5, 3], turn: 28, drop: 1 }, tail: { at: [1, 2], angle: 128, art: ['ĀĀ', 'āā', 'āā'] } };
  if (has.side || has.sideLooks || has.marks) {
    body.side = { art: box(w, h), eyes: eyes.at.slice(1), legs: kind === 'legs' ? [1, w - 2] : [], variants: looks(has.sideLooks) };
    for (const m of has.marks || []) body.side[m] = sideMarks[m];
  }
  return { id: `plain-${kind}-${size}`, name: 'Plain', group: 'Yours', about: '', outfits: ['head'], body };
}

// ---------- what a move asks for ----------
const run = { lacks: new Set(), asked: new Set(), drawing: false, film: null };   // film: a number for everything drawn so far, its colors too
// (How wide it is with what it wears is the engine's own question, also when a move puts a nightcap on it.)
const measured = () => new Error().stack.includes('at standingReach ');
const ask = (what, there) => { if (!run.drawing && measured()) return; run.asked.add(what); if (!there && !run.drawing) run.lacks.add(what); };
const BODY = { neck: 'marks', tail: 'marks', horn: 'marks', stem: 'marks', hat: 'marks' };
// What any drawing may have or not and every move copes with: not one move's business.
const PLAIN = new Set(['art', 'fit', 'kind', 'eyes', 'legs', 'arms', 'main', 'palette', 'variants', 'sized', 'side', 'head', 'faces', 'bob', 'gap', 'aura', 'cycle', 'opacity', 'ink', 'paint', 'keep', 'tones', 'colors', 'toJSON', 'then']);

// The design, telling what is asked of it: its looks, its points and parts, its letters and items.
// Any other field of a drawing a move reads and it doesn't have is one its entry can't even name.
function telling(design) {
  const tell = (o, what, skip) => new Proxy(o || {}, { get: (t, k) => {
    if (typeof k === 'string' && !skip?.has(k) && !Object.hasOwn(Object.prototype, k)) ask(`${what(k)} ${k}`, t[k] !== undefined);
    return t[k];
  } });
  const view = (b, side) => tell({ ...b, variants: tell(b.variants, () => (side ? 'sideLooks' : 'looks')),
    ...(b.palette && { palette: tell(b.palette, () => 'letters') }), ...(b.side && { side: view(b.side, true) }) }, k => BODY[k] || 'field', PLAIN);
  return { ...design, body: view(design.body, false),
    moves: new Proxy(design.moves, { get: (t, k) => { if (k === 'weapon') ask('items weapon', t[k]); return t[k]; } }) };
}

// The companion, telling what it is made to hold, show and be colored with.
function listen(me, design) {
  const trap = (o, key, told) => { let v = o[key]; Object.defineProperty(o, key, { get: () => v, set: n => { v = told(n) ?? n; }, enumerable: true, configurable: true }); };
  const { variants = {}, side, arms } = design.body;
  for (const key of ['variant', 'form']) trap(me.pose, key, v => { if (v) ask(`looks ${v}`, variants[v] || side?.variants?.[v]); });
  for (const key of ['grip', 'hold']) trap(me.pose, key, v => { if (!v) return; ask('arms', arms); if (!design.items?.[v]) ask(`items ${v}`, ITEMS[v]); });
  for (const [key, mark] of [['nod', 'neck'], ['tail', 'tail']]) trap(me.pose, key, v => { if (v) ask(`marks ${mark}`, side?.[mark]); });
  trap(me, 'view', v => { if (v === 'side') ask('side', side); });
  const own = new Set(['main', 'arms', 'hands', 'legs', 'feet', ...Object.keys(design.body.palette)]);
  const heard = new WeakSet();
  trap(me, 'look', look => {
    if (heard.has(look)) return look;
    heard.add(look);
    const { color } = look;
    look.color = (tag, ...at) => {
      const letter = tag?.[0] === '@' && tag.replace(/^@[\^_~+]?/, '');
      if (letter && !own.has(letter)) run.lacks.add(`letters ${letter}`);
      return color(tag, ...at);
    };
    return look;
  });
  me.look = me.look;
}
const { paint } = BoundsContext.prototype;
BoundsContext.prototype.paint = function (...a) {
  if (/^#ff00ff/i.test(this.fillStyle)) run.lacks.add('letters (drawn in magenta)');
  if (/undefined|NaN/.test(this.fillStyle)) run.lacks.add(`a color ("${this.fillStyle}")`);
  if (run.film !== null) run.film = seedOf(`${run.film} ${this.fillStyle} ${this.globalAlpha} ${a[0]}`);
  return paint.apply(this, a);
};

// ---------- what shows that a drawing lacks something ----------
// Watches how a move looks, frame by frame, for what goes wrong without a part: its signs, by the
// part that is missing (any: whichever it is). What a move asks for and doesn't have, throwing and
// never ending show on their own.
function watch(me, design, grounds) {
  const signs = {}, { legs } = design.body, hovers = legs?.style === 'none' && legs.length > 0;
  let x = me.x, solid = true, way = 0;                               // way: how far its legs carried it
  let deep = 0;                                                      // how far a corner went into the ground while it was turned, its pixels
  let onEnd = 0, still = 0, turned = 0;                              // how long it stood on its side without turning, frames: the longest, and now
  let first = null, changed = false, step1 = null, stepped = false;  // its first picture, and its first while they do
  // How far above the ground the lowest corner of its drawing is, its pixels.
  const gap = () => {
    const { rig, rot } = me, y0 = me.rotAround === 'center' ? (rig.top + rig.bottom + 1) / 2 : me.rotAround === 'top' ? rig.top : 0;
    let low = -Infinity;
    for (const [c, r] of rig.px) for (const a of [c, c + 1]) for (const b of [r, r + 1]) low = Math.max(low, y0 + a * Math.sin(rot) + (b - y0) * Math.cos(rot));
    return me.jump / me.s - low;
  };
  return {
    frame(drawn) {
      still = Math.abs(me.rot - turned) < 0.01 && Math.abs(Math.sin(me.rot)) > 0.9 ? still + 1 : 0;
      turned = me.rot; onEnd = Math.max(onEnd, still);
      const step = Math.abs(me.x - x), here = me.alpha >= 0.5 && me.sink < 1, walks = /^walk/.test(me.pose.legs);
      if (step > 8 * me.s && solid && here) signs.floats = 'is there at once, without going';
      x = me.x; solid = here;
      if (walks) way += step;
      if (!drawn) return;
      const picture = JSON.stringify([me.rig.px, me.rot, me.jump, me.alpha, me.sink]), whole = `${picture} ${me.x} ${me.y}`;
      changed ||= whole !== (first ??= whole);
      if (step && walks) stepped ||= picture !== (step1 ??= picture);
      if (me.rot && here && grounds().some(y => Math.abs(y - me.y) < 1)) deep = Math.max(deep, -gap());
      const squashed = me.shape.bh < me.shapes[me.view === 'side' ? 'side' : 'normal'].bh, tilted = Math.abs(me.rot) > 0.08;
      if (hovers && (squashed || tilted) && grounds().some(y => Math.abs(y - me.y) < 1) && gap() > 1.5) signs.floats = 'pushes off, lands or rocks on ground it hovers over';
    },
    turns: () => ({ deep, onEnd: onEnd * STEP }),
    end() {
      if (!changed) signs.any = 'does nothing';
      if (way > 10 * me.s && !stepped) signs.legs = 'slides along stiffly: only its legs would move';
      return signs;
    },
  };
}

// ---------- the person's pointer ----------
// What it does at `t` ms of a pointer play: it rests, wanders slowly, rests, is worked with (WORK), rests again
// and leaves (GONE). A play must keep out of its way while they work, and be over soon after it's gone.
const WORK = [16000, 23000], GONE = 28000, SOON = 8000;
function person(t, before, x, y) {
  if (t >= GONE) { if (before < GONE) pointerInput({ type: 'out' }); return; }
  if (t >= WORK[0] && t < WORK[1]) pointerInput({ type: 'key' });
  const way = Math.min(1, Math.max(0, (t - 4000) / 4000));           // 40 of its pixels in four seconds
  if (before < 0 || (way > 0 && way < 1)) pointerInput({ type: 'move', x: x + 40 * S * way, y });
}

// ---------- playing one move ----------
const S = 3, STEP = 32, SEEDS = 2;
const LONGEST = 60000;                                              // 60 s: the longest takes about 15
const TRIPS = { up: ['floor', 'low'], down: ['low', 'floor'], across: ['low', 'high'], along: ['floor', 'floor'], drop: [null, 'floor'] };
const SPOTS = { floor: 190, low: 75, high: 330, short: 190 };       // where on each surface, its pixels
const ENDS = { floor: [0, 420], low: [20, 130], high: [250, 400], short: [170, 210] };   // and where each begins and ends

// Cuts short what `me` does, which looked like `before` as it began: the run stops at its next frame, and has to leave
// it to be seen, in its own colors and clothes. Then as the runtime does (settle): its props go, and it stands
// as ever. What is still there three seconds later nobody would take away.
const looksOf = me => ({ alpha: me.alpha, tint: me.tint, outfit: JSON.stringify(me.outfit), form: me.pose.form, swap: me.pose.swap });
async function leftBehind(me, before, stopped, clock, draw) {
  await stopped();
  const left = [], after = looksOf(me);
  if (me.wornForNow) after.outfit = before.outfit;             // (the runtime gives back what was on its head)
  for (const k of Object.keys(before)) if ((after[k] ?? null) !== (before[k] ?? null)) left.push(`leaves its ${k} changed${k === 'alpha' ? ` (${me.alpha.toFixed(2)})` : ''}`);
  const { outfit, tint } = me;
  for (const c of cast) clearProps(c);
  Object.assign(me, { jump: 0, bob: 0, sink: 0, alpha: 1 });
  resetPose(me); setShape(me, 'normal', 'front'); snapShape(me);
  for (let n = 0; n < 90; n++) { await clock.step(STEP); if (n % 3 === 0) draw(); }
  for (const p of props) left.push(`leaves a ${p.kind} behind`);
  if (me.outfit !== outfit || me.tint !== tint || me.pose.form || me.pose.swap || me.pose.variant) left.push('is changed for good');
  for (const k of ['jump', 'sink', 'rot']) if (me[k]) left.push(`goes on: ${k} ${me[k]}`);
  return left.map(w => `cut short, it ${w}`.replace('it goes', 'it still goes'));
}

// Plays `id` as its `list` ("travel" on a trip): what it lacked, what it asked for, what went wrong, how
// long it took, and where it was and how it rested at the end. at: [surface, x, rest] to start from.
// film: also what looked wrong (signs) and a number for all that was drawn. luck: what its randomness
// follows (two runs with the same luck differ only by what they do). foe: a design it fights instead of a pest.
// cut: after so many ms something else begins, and what is left behind then goes wrong. see(me): looks at each frame.
async function play(design, list, id, { seed = 0, trip = 'along', at = null, film = false, foe = null, cut = LONGEST, see = null, luck = `${design.id}:${list}:${id}:${trip}:${seed}` } = {}) {
  const real = { random: Math.random, now: Date.now }, clock = new RecordingClock(seedOf(luck));
  useClock(clock);
  Date.now = () => new Date(2026, 0, 1, 10, 10).getTime() + clock.now();
  Object.assign(env, { S, W: 420 * S, H: 240 * S, MIN_S: 1, MAX_S: 8, unit: 1 });
  const surfaces = [['low', 120], ['high', 105], ['short', 45]].map(([sid, y]) => ({ id: sid, kind: 'edge', ownerId: `window-${sid}`, x1: ENDS[sid][0] * S, x2: ENDS[sid][1] * S, y: y * S }));
  initWorld({ snapshot: () => ({ viewport: { width: env.W, height: env.H }, surfaces, floor: { y: 210 * S },
    occluders: surfaces.map((q, i) => ({ id: q.ownerId, l: q.x1, r: q.x2, t: q.y, b: q.y + 50 * S, z: i + 1 })) }) });
  const ledges = { floor: FLOOR, ...Object.fromEntries(discoverLedges().map(l => [l.id, l])) };
  const spot = (name, x = SPOTS[name], rest = 'stand') => ({ ledge: ledges[name], dx: x * S - ledges[name].geom().x1, rest });
  props.clear(); fx.clear(); resetPointer();
  Object.assign(run, { lacks: new Set(), asked: new Set(), drawing: true, film: film ? 0 : null });

  const me = makeCompanion(telling(design), S), wrong = [], [from, to] = TRIPS[trip];
  arrive(me, at ? spot(...at) : spot(from || 'floor')); snapShape(me);
  if (!from) { me.anchor = null; me.y -= 90 * S; }                  // let go up in the air
  me.idle = true;
  me.look = lookFor(design);
  listen(me, design);
  cast.splice(0, cast.length, me);
  const other = foe && makeCompanion(foe, S);
  if (other) {                                                      // as far from it as in a duel, with a few pixels between them up close
    const apart = (me.shape.bw + other.shape.bw) / 2 + (rangeOf(me) === 'far' ? 30 : 3);
    arrive(other, spot('floor', SPOTS.floor + apart)); snapShape(other); other.look = lookFor(foe); cast.push(other);
  }
  reachOf(me);                                                      // (measured once, from its drawing)
  env.ctx = new BoundsCanvas().getContext('2d');
  const draw = () => {
    run.drawing = true;
    env.ctx.reset();
    drawStage(clock.now()); for (const c of cast) drawCompanion(c, clock.now()); drawStageFront(clock.now()); fx.draw(clock.now());
    see?.(me, clock.now());
    run.drawing = false;
  };
  const go = {
    walk: g => travelTo(spot('floor', SPOTS.floor - 40), g, 'walk'),
    hop: g => travelTo(spot('floor', SPOTS.floor + 14), g, 'hop'),
    travel: g => (from ? travelTo(spot(to, to === from ? 60 : SPOTS[to]), g, id) : fallDown(g)),
    sleep: g => sleep(g, () => true, { minMs: 4000, bed: true }),
    attack: g => (other ? attackOnce(g, startRun(other), { area: { x1: 0, x2: env.W }, ledges: () => [FLOOR] }).then(n => { hits = n; }) : pestFight(g, me.anchor, seed % 2 ? 'glitch' : 'bug')),
    pointer: g => playPointer(g, { shown: seed % 2 === 1 }),
    idle: g => ability(id).idle(g),
  };
  // The person's pointer, beside it and above (the other times it plays with a pretend one, as in a Show me).
  const theirs = list === 'pointer' && !(seed % 2), px = me.x + 50 * S, py = me.y - 35 * S;
  // Everyone's run ends, each at its next frame (a duel has a few to end).
  const stopped = async () => {
    for (const c of cast) c.gen++;
    await clock.step(STEP);
    for (let n = 0; !done && n < 20; n++) await clock.step(STEP);
    if (!done && action) wrong.push('never stops when it is cut short');
  };
  const t0 = clock.now(), watched = film && watch(me, design, () => Object.values(ledges).map(l => l.geom().y));
  let done = false, action = null, ms = 0, end = null, hits = 0, stood = null;
  const before = looksOf(me);
  try {
    draw();
    if (film) watched.frame(true);
    if (theirs) person(0, -1, px, py);
    const g = startRun(me);
    me.idle = false;                                                // as when it's asked to: a move that waits between its turns plays now
    action = go[list](g).catch(e => { if (!(e instanceof Cancelled)) wrong.push(`throws: ${e.message}`); }).finally(() => { done = true; ms = clock.now() - t0; });
    for (let n = 0; !done && clock.now() - t0 < cut; n++) {
      const t = clock.now() - t0;
      if (theirs) person(t + STEP, t, px, py);
      await clock.step(STEP);
      run.drawing = true;
      for (const c of cast) {
        morph(c, clock.now());
        const pt = c.anchor && !c.moving && spotPoint(c, c.anchor);
        if (pt) { c.x = pt.x; c.y = pt.y; }
      }
      if (n % 3 === 0) draw();
      if (film) watched.frame(n % 3 === 0);
      run.drawing = false;
      // While the person works it doesn't sleep on by the pointer, and doesn't go about.
      if (theirs && t > WORK[0] + 1500 && t < WORK[1]) {
        if (me.sleeping) wrong.push('sleeps on while the person works');
        if (Math.abs(me.x - (stood ??= me.x)) > 2 * S) wrong.push('goes about while the person works');
      }
    }
    if (!done && cut < LONGEST) wrong.push(...await leftBehind(me, before, stopped, clock, draw));
    else if (!done) wrong.push(`still going after ${LONGEST / 1000} s`);
    else if (!wrong.length) {
      const left = { rot: 0, jump: 0, sink: 0, alpha: 1, s: S };
      for (const [k, v] of Object.entries(left)) if (Math.abs((me[k] || 0) - v) > 0.01) wrong.push(`ends with ${k} ${me[k]}`);
      if (me.pose.variant) wrong.push(`ends in the look "${me.pose.variant}"`);
      if (list === 'travel' && me.anchor?.ledge !== ledges[to]) wrong.push(`doesn't get there (${trip})`);
    }
  } catch (e) {
    wrong.push(`throws while it's drawn: ${e.message}`);
  } finally {
    run.drawing = false;
    end = { x: me.x / S, rest: me.anchor?.rest };
    await stopped();
    useClock(null); Date.now = real.now; Math.random = real.random;
    props.clear(); fx.clear(); cast.length = 0;
  }
  if (theirs && ms > GONE + SOON) wrong.push(`plays on ${(ms - GONE) / 1000} s after the pointer is gone`);
  const result = { lacks: run.lacks, asked: run.asked, wrong: [...new Set(wrong)], ms, end, hits, ...(film && { signs: watched.end(), film: run.film, ...watched.turns() }) };
  run.film = null;
  return result;
}

// ---------- judging an entry ----------
// The design's "moves" with this one in its list. (One that floats needs a way to get about.)
const movesWith = (kind, list, id) => ({ ...(kind === 'floats' && { walk: 'none', travel: ['fly'] }), [list]: ['travel', 'idle'].includes(list) ? [id] : id });
const listed = has => Object.entries(has).flatMap(([part, v]) => (Array.isArray(v) ? v.map(n => `${part} ${n}`) : v ? [part] : []));

// The trips a way to travel is played on. (One that floats takes it everywhere.)
const tripsOf = (list, entry, kind) => (list !== 'travel' ? ['along'] : entry.down && kind !== 'floats' ? ['down', 'drop'] : Object.keys(TRIPS));
// The drawing an entry is played on: of a kind and size, with what `has` lists.
function designOf(id, entry, list, kind, size, has) {
  const design = { ...drawing(kind, size, has, entry), moves: movesWith(kind, list, id) };
  if (has.items) { design.moves.weapon = has.items[0]; design.items = { [has.items[0]]: { art: ['Ā', 'Ā', 'Ā'], grip: [0, 2] } }; }
  return design;
}

// Needs that nothing above shows: the move plays without them, and looks out of place.
const LOOKS_WRONG = {
  roll: { floats: 'one that floats would drop to the ground to roll over it' },
  gambol: { floats: 'one that floats would step and spring on ground it hovers over' },
  slowhop: { floats: 'one that floats would push off ground it hovers over; it goes everywhere by its way to travel' },
  squeak: { floats: 'one that floats would hop on ground it hovers over; it goes everywhere by its way to travel' },
  waft: { floats: 'one that stands on the ground would float about like a ghost' },
  swim: { floats: 'one that stands on the ground would swim off through the air' },
  driftdown: { floats: 'one that stands on the ground would come down like a sheet' },
  hover: { floats: 'one that stands on the ground would rise off it to sleep' },
  sting: { floats: 'one that stands on the ground would dart about in the air' },
  liedown: { floats: 'one that floats would come down to lie on the ground; it sleeps in the air' },
};
// The drawings that lack one of an entry's needs and have the others, as [kind, has].
function without(entry, part) {
  const { [part]: need, ...rest } = entry.needs, body = ['legs', 'floats'].includes(part);
  const kinds = Object.keys(KINDS).filter(kind => fitsKind(body ? { needs: { [part]: need } } : entry, kind) !== body);
  return kinds.flatMap(kind => [[kind, rest], ...(need === 'block' ? [[kind, { ...rest, arms: true }]] : [])]);
}
// What shows that a move doesn't suit a drawing without one of its needs, or null: it asks for the part,
// goes or looks wrong, or is the same there as another choice of its list.
async function shows(id, entry, part, kind, has) {
  const fits = ({ needs = {} }) => fitsKind({ needs }, kind) && Object.entries(needs).every(([k, v]) => ['legs', 'floats'].includes(k) || has[k] === v);
  for (const list of entry.as) for (const trip of tripsOf(list, entry, kind)) {
    const luck = `${kind}:${list}:${trip}`, r = await play(designOf(id, entry, list, kind, 'normal', has), list, id, { trip, film: true, luck });
    const lacks = [...r.lacks].filter(what => what.split(' ')[0] === part).map(what => `asks for ${what}`);
    const sign = r.wrong[0] ?? lacks[0] ?? r.signs[part] ?? r.signs.any;
    if (sign) return sign;
    if (list !== 'attack' || LOOKS_WRONG[id]?.[part]) continue;     // (only an attack hands over to another)
    for (const [other, e] of Object.entries(MADE_MOVES)) {
      if (other === id || !e.as.includes(list) || !fits(e)) continue;
      const same = await play(designOf(other, e, list, kind, 'normal', has), list, other, { trip, film: true, luck });
      if (same.film === r.film) return `is the same as ${other}`;
    }
  }
  return null;
}
// Whether anything a move draws changes with the color of a letter.
async function draws(id, entry, letter) {
  const other = { ...entry, letters: { ...entry.letters, [letter]: /^#1E90FF$/i.test(entry.letters[letter]) ? '#FF8C00' : '#1E90FF' } };
  for (const kind of Object.keys(KINDS).filter(k => fitsKind(entry, k))) for (const list of entry.as) for (const trip of tripsOf(list, entry, kind)) {
    const films = [];
    for (const e of [entry, other]) films.push((await play(designOf(id, e, list, kind, 'normal', { ...e.needs, ...e.uses }), list, id, { trip, film: true })).film);
    if (films[0] !== films[1]) return true;
  }
  return false;
}

// Everything wrong with an entry, as lines of text.
async function problemsOf(id, entry) {
  const problems = new Set(), { needs = {}, uses = {}, letters = {} } = entry;
  const may = new Set([...listed(uses), ...listed(needs)]), must = new Set(listed(uses).filter(u => !['sized', 'round', 'legs', 'arms'].includes(u))), asked = new Set();
  const everything = { ...needs, ...uses }, { looks, sideLooks, ...parts } = everything;
  // On drawings with its needs; and with what it uses, first without the looks (a look often stands in for a part).
  const runs = [[needs, ['normal', 'big', 'tiny']], ...(looks || sideLooks ? [[parts, ['normal']]] : []), ...(listed(uses).length ? [[everything, ['normal']]] : [])];
  for (const kind of Object.keys(KINDS).filter(k => fitsKind(entry, k))) {
    for (const [has, sizes] of runs) {
      for (const size of sizes) for (const list of entry.as) {
        const design = designOf(id, entry, list, kind, size, has);
        for (const trip of tripsOf(list, entry, kind)) for (let seed = 0; seed < SEEDS; seed++) {
          const r = await play(design, list, id, { seed, trip });
          for (const w of r.wrong) problems.add(`${list} on ${design.id}: ${w}`);
          for (const what of r.lacks) if (!may.has(what)) problems.add(`${list}: asks for ${what}, which its entry doesn't say`);
          for (const what of r.asked) asked.add(what);
        }
      }
    }
  }
  for (const what of must) if (!asked.has(what)) problems.add(`never asks for ${what}, which its entry says it uses`);
  for (const part of Object.keys(needs)) {
    const looksWrong = LOOKS_WRONG[id]?.[part];
    for (const [kind, has] of without(entry, part)) {
      const sign = await shows(id, entry, part, kind, has);
      if (!sign && !looksWrong) problems.add(`needs ${part}, but nothing is wrong without it (${kind}${has.arms ? ', other arms' : ''})`);
      if (sign && looksWrong) problems.add(`without ${part} it ${sign}: it no longer needs its line in LOOKS_WRONG`);
    }
  }
  for (const [letter, color] of Object.entries(letters)) {
    if (!/^#[\dA-F]{6}$/i.test(color)) problems.add(`letter ${letter}: "${color}" isn't a color`);
    else if (!await draws(id, entry, letter)) problems.add(`letter ${letter}: nothing it draws has that color`);
  }
  return [...problems];
}

globalThis.fetch = async url => ({ ok: true, json: async () => JSON.parse(await readFile(url)) });   // (another companion's design a move draws)
const abilitiesOf = entries => loadAbilities({ made: { id: 'made', body: {}, moves: { idle: Object.entries(entries)
  .filter(([id, { as }]) => !as.every(list => BUILT_IN[list] && Object.hasOwn(BUILT_IN[list], id))).map(([id]) => id) } } });
await abilitiesOf(MADE_MOVES);
const only = process.env.MOVES?.split(',');
const PLAYED = Object.entries(MADE_MOVES).filter(([id]) => !only || only.includes(id));

// ---------- the tests ----------
test('every entry has only known keys, and is a move that exists', () => {
  for (const [id, entry] of Object.entries(MADE_MOVES)) {
    for (const key of Object.keys(entry)) assert.ok(KEYS.has(key), `${id}: unknown key "${key}"`);
    assert.ok(names(entry.as) && entry.as.every(list => LISTS.includes(list)), `${id}: "as" lists where it may stand`);
    for (const has of ['needs', 'uses']) for (const [part, v] of Object.entries(entry[has] || {})) assert.ok(PARTS[part]?.(v), `${id}: ${has}.${part}`);
    const looks = [entry.needs, entry.uses].flatMap(has => [...(has?.looks || []), ...(has?.sideLooks || [])]);
    for (const look of entry.ownSize || []) assert.ok(looks.includes(look), `${id}: ownSize "${look}" is none of its looks`);
    assert.ok(entry.more === undefined || entry.more === true, `${id}: more`);
    assert.ok(entry.as.includes('idle') ? MOODS.includes(entry.mood) : entry.mood === undefined, `${id}: mood "${entry.mood}"`);
    for (const letter of Object.keys(entry.letters || {})) assert.match(letter, RESERVED, `${id}: letter "${letter}" may be a painted color`);
    for (const list of entry.as) {
      const part = ability(id)?.[list];
      assert.ok((BUILT_IN[list] && Object.hasOwn(BUILT_IN[list], id)) || typeof part === 'function' || (typeof part === 'object' && part), `${id}: no such ${list}`);
    }
    if (entry.as.includes('travel')) assert.equal(!!entry.down, !!ability(id).down, `${id}: down`);
  }
});

test('its words fit any companion, and differ within a list', async () => {
  const ids = JSON.parse(await readFile(new URL('../companions/index.json', import.meta.url)));
  const others = await Promise.all(ids.map(async id => JSON.parse(await readFile(new URL(`../companions/${id}/design.json`, import.meta.url))).name));
  const words = list => Object.entries(MADE_MOVES).filter(([, { as }]) => as.includes(list)).map(([id]) => BUILT_IN[list]?.[id] || ability(id).label);
  for (const list of LISTS) {
    const labels = words(list);
    assert.equal(new Set(labels).size, labels.length, `${list}: two choices with the same words: ${labels.join(', ')}`);
    for (const label of labels) {
      const about = others.find(name => ` ${label.replace(/[^\p{L}\p{N}]+/gu, ' ')} `.includes(` ${name} `));
      assert.ok(!about && !/\b(he|she|his|her|him)\b/i.test(label), `"${label}" is about one companion`);
    }
  }
});

// Some of our own say where their mouth is, and so does a painted one as soon as its mouth is known. That is no sign of whose move it is.
test('where a mouth is known, every move goes on just as long as without', async () => {
  const wrong = [], known = ({ body, ...design }) => ({ ...design, body: { ...body, mouths: [[5, 6]], ...(body.side && { side: { ...body.side, mouths: [[9, 6]] } }) } });
  // (One kind of body is enough: which one it is has nothing to do with the mouth. Seed 0 is by itself, with a pointer that is really there.)
  for (const [id, entry] of PLAYED) for (const list of entry.as) {
    const kind = Object.keys(KINDS).find(k => fitsKind(entry, k)), design = designOf(id, entry, list, kind, 'normal', { ...entry.needs, ...entry.uses, side: true });
    const [without, withIt] = [await play(design, list, id, { seed: 0 }), await play(known(design), list, id, { seed: 0 })];
    if (withIt.wrong.length || withIt.ms !== without.ms) wrong.push(`${id} (${list}, ${kind}): ${withIt.ms} ms, not ${without.ms}. ${withIt.wrong}`);
  }
  assert.deepEqual(wrong, []);
});

test('every kind of body can do something in each part, and has at most six choices at first', () => {
  const plain = ({ needs = {} }) => Object.keys(needs).every(part => ['legs', 'floats'].includes(part));
  for (const [kind, defaults] of Object.entries(MADE_DEFAULTS)) {
    const choices = list => Object.entries(MADE_MOVES).filter(([, e]) => e.as.includes(list) && fitsKind(e, kind));
    for (const list of LISTS) {
      const first = choices(list).filter(([, e]) => !e.more).length;
      assert.ok(first <= PICKS, `${kind}: ${first} choices for ${list}`);
    }
    for (const list of ['walk', 'travel', 'sleep', 'attack', 'idle']) assert.ok(choices(list).some(([, e]) => plain(e)), `${kind}: no ${list}`);
    assert.ok(choices('travel').some(([, e]) => plain(e) && !e.down), `${kind}: no way up and across`);
    // What it starts with is among the first, and asks for nothing more than its kind of body.
    for (const [list, picks] of Object.entries(defaults)) for (const id of [picks].flat()) {
      assert.ok(choices(list).some(([other, e]) => other === id && plain(e) && !e.more), `${kind}: starts with the ${list} "${id}"`);
    }
  }
  assert.deepEqual(Object.keys(MADE_DEFAULTS).sort(), Object.keys(KINDS).sort());
  assert.ok(!MADE_MOVES[MADE_DEFAULTS.floats.travel[0]].down, 'one that floats gets everywhere with its first way to travel');
});

test('every move plays on plain drawings that have what it needs', async () => {
  const problems = [];
  for (const [id, entry] of PLAYED) problems.push(...(await problemsOf(id, entry)).map(p => `${id}: ${p}`));
  assert.deepEqual(problems, []);
});

// Its body, from its left to its right side, may stand past the end of its surface by this much (rounding).
const PAST = 0.6;
test('a wide one near the end of its surface is still all on it after a move', async () => {
  const problems = new Set();
  for (const [id, entry] of PLAYED) for (const list of entry.as.filter(l => ['attack', 'idle'].includes(l))) {
    for (const kind of Object.keys(KINDS).filter(k => fitsKind(entry, k))) for (const size of ['wide', 'flat']) for (const on of ['floor', 'low']) {
      const [x1, x2] = ENDS[on], half = SIZES[size].w / 2;
      // As close to the end as a pest still turns up between them, or right at the end for what it does by itself.
      const x = x2 - (list === 'attack' ? 31 : half);
      const { end } = await play(designOf(id, entry, list, kind, size, entry.needs || {}), list, id, { at: [on, x] });
      const past = Math.max(end.x + half - x2, x1 - (end.x - half));
      if (past > PAST) problems.add(`${id}: ${past.toFixed(1)} pixels of it end up past the end (${size}, ${kind}, on ${on})`);
    }
  }
  assert.deepEqual([...problems], []);
});

// These go into the ground on purpose.
const DIGS = new Set(['burrow', 'popup', 'dig', 'grave']);
const DEEP = SIZES.flat.w / 4, LONG = 600;                          // a corner dips a little where it only leans; on end for a moment (ms) is a fall
test('a long one that turns goes over its corners, not into the ground, and doesn\'t stay on its nose', async () => {
  const problems = new Set();
  for (const [id, entry] of PLAYED.filter(([id]) => !DIGS.has(id))) for (const list of entry.as) {
    for (const kind of Object.keys(KINDS).filter(k => k !== 'floats' && fitsKind(entry, k))) for (const trip of tripsOf(list, entry, kind)) {
      const { deep, onEnd } = await play(designOf(id, entry, list, kind, 'flat', entry.needs || {}), list, id, { trip, film: true });
      if (deep > DEEP) problems.add(`${id}: ${deep.toFixed(1)} pixels of it go into the ground (${list}, ${kind}, ${trip})`);
      if (onEnd > LONG) problems.add(`${id}: stands on its nose for ${onEnd} ms (${list}, ${kind}, ${trip})`);
    }
  }
  assert.deepEqual([...problems], []);
});

test('a ball turns by the way it goes, side-on too and fresh from a landing, and what isn\'t one rolls on the ground', async () => {
  // How far it turned for each pixel of its way, and how far it was from the ground at most (its pixels).
  const roll = async (design, how) => {
    let started = false, first = null, last = null, off = 0;
    const { wrong } = await play({ ...design, moves: { ...design.moves, walk: 'roll' } }, 'walk', 'roll', { see: me => {
      if (!started && how === 'side') { setShape(me, 'side', 'side', -1); snapShape(me); setShape(me, 'normal', 'front'); }   // (turning back as it sets off)
      if (!started && how === 'landed') { me.shape = { ...me.shape, bw: me.shape.bw + 1, bh: me.shape.bh - 1 }; me.target = { ...me.shape }; }     // (still squashed)
      started = true;
      if (me.rotAround !== 'center') return;
      if (me.rot) off = Math.max(off, Math.abs(me.jump / S - groundLift(me, me.rot)));
      if (me.x === last?.x) return;                                   // (there, and settling upright)
      last = { x: me.x, rot: me.rot }; first ??= last;
    } });
    assert.deepEqual(wrong, []);
    return { turn: (last.rot - first.rot) / (last.x - first.x) * S, off };
  };
  for (const id of ['chrome', 'firefox', 'yoyo']) {
    const design = JSON.parse(await readFile(new URL(`../companions/${id}/design.json`, import.meta.url), 'utf8'));
    const front = await roll(design), side = await roll(design, 'side'), landed = await roll(design, 'landed'), half = design.body.art.length / 2;
    assert.ok(Math.abs(front.turn * half - 1) < 0.02, `${id} turns ${(front.turn * half).toFixed(3)} times as far as it goes`);
    assert.ok(Math.abs(side.turn - front.turn) < 0.002, `${id} turns ${side.turn.toFixed(3)} from the side, ${front.turn.toFixed(3)} from the front`);
    assert.ok(Math.abs(landed.turn - front.turn) < 0.002, `${id} turns ${landed.turn.toFixed(3)} fresh from a landing, ${front.turn.toFixed(3)} else`);
  }
  for (const size of ['normal', 'big', 'tiny', 'flat', 'tall']) {
    const { off } = await roll(designOf('roll', MADE_MOVES.roll, 'walk', 'noLegs', size, {}));
    assert.ok(off <= 1, `a ${size} one is ${off.toFixed(1)} pixels off the ground`);
  }
});

test('an attack works on another companion too, and nothing stays behind when a move is cut short', async () => {
  const problems = new Set(), foe = { ...drawing('legs', 'normal', {}), id: 'plain-foe', moves: { attack: 'stomp' } };
  for (const [id, entry] of PLAYED) for (const list of entry.as) for (const kind of Object.keys(KINDS).filter(k => fitsKind(entry, k))) {
    const design = designOf(id, entry, list, kind, 'normal', entry.needs || {});
    for (const against of list === 'attack' ? [null, foe] : [null]) for (const trip of tripsOf(list, entry, kind)) {
      const say = w => problems.add(`${id}: ${list} on ${design.id}${against ? ' in a duel' : ''}: ${w}`);
      const { wrong, ms, hits } = await play(design, list, id, { foe: against, trip });
      wrong.forEach(say);
      if (against && !hits) say('never hits it');
      for (const part of [0.25, 0.5, 0.75]) (await play(design, list, id, { foe: against, trip, cut: ms * part })).wrong.forEach(say);
    }
  }
  assert.deepEqual([...problems], []);
});

// How far what is drawn goes: [left, top, right, bottom].
function extent(draws) {
  const ctx = env.ctx, own = new BoundsCanvas().getContext('2d');
  env.ctx = own; draws(); env.ctx = ctx;
  return own.bounds;
}
// Whether at least a fifth of it can be seen behind what is painted over it, pixel by pixel (a moon is open between
// its horns). See-through paint and thin lines hide nothing.
function canBeSeen(me, now) {
  const ctx = env.ctx, own = new BoundsCanvas().getContext('2d'), over = [], { l, t, r, b } = me.bbox;
  const { paint, stroke } = BoundsContext.prototype;                // (a context itself takes no new methods)
  BoundsContext.prototype.paint = function (box, ...a) { if (this === own && this.globalAlpha > 0.5) over.push(box); return paint.call(this, box, ...a); };
  BoundsContext.prototype.stroke = () => {};
  env.ctx = own;
  try { drawStageFront(now); } finally { env.ctx = ctx; Object.assign(BoundsContext.prototype, { paint, stroke }); }
  let all = 0, seen = 0;
  for (let x = l + S / 2; x < r; x += S) for (let y = t + S / 2; y < b; y += S) {
    all++;
    if (!over.some(([x1, y1, x2, y2]) => x > x1 && x < x2 && y > y1 && y < y2)) seen++;
  }
  return seen >= all / 5;
}
// What it lies or sits in and what it rides is at least as wide as a large one, and doesn't hide a tiny one.
const HOLDS = ['armchair', 'coinnap', 'webhammock', 'petalbed', 'moonnap', 'boxnap', 'bathwave'];
// One without arms does these with its whole body, and doesn't aim at a pointer as an arrow would.
const LEANS = { stormcloud: [0.08, 0.3], blownkiss: [0.08, 0.3], pointertag: [0.03, 0.12] };
test('a move fits the size and the parts of the one that plays it', async () => {
  const problems = [];
  for (const [id, entry] of PLAYED) for (const kind of Object.keys(KINDS).filter(k => fitsKind(entry, k))) {
    const [list] = entry.as, on = size => designOf(id, entry, list, kind, size, {});
    if (HOLDS.includes(id)) for (const size of ['big', 'wide', 'flat', 'tiny']) {
      let holds = false, shows = false;
      const see = (me, now) => {
        if (list === 'sleep' && !me.sleeping) return;
        const all = extent(() => { drawStage(now); drawStageFront(now); });
        if (all[2] - all[0] >= me.bbox.r - me.bbox.l) holds = true;
        shows ||= canBeSeen(me, now);
      };
      const { wrong } = await play(on(size), list, id, { see });
      for (const w of wrong) problems.push(`${id} on a ${size} one (${kind}): ${w}`);
      if (!holds) problems.push(`${id}: narrower than a ${size} one (${kind})`);
      if (!shows) problems.push(`${id}: hides a ${size} one (${kind})`);
    }
    if (LEANS[id]) {
      let most = 0;
      const { wrong } = await play(on('normal'), list, id, { see: me => { most = Math.max(most, Math.abs(me.rot)); } });
      for (const w of wrong) problems.push(`${id} (${kind}): ${w}`);
      if (most < LEANS[id][0] || most > LEANS[id][1]) problems.push(`${id}: leans by ${most.toFixed(2)} (${kind})`);
    }
  }
  assert.deepEqual(problems, []);
});

test('a long one lies along the ground as it sleeps, and doesn\'t stand on its nose', async () => {
  const problems = [];
  for (const [id, entry] of PLAYED) if (entry.as.includes('sleep')) for (const kind of Object.keys(KINDS).filter(k => fitsKind(entry, k))) {
    let steepest = 0;
    await play(designOf(id, entry, 'sleep', kind, 'flat', entry.needs || {}), 'sleep', id, { see: me => { if (me.sleeping) steepest = Math.max(steepest, Math.abs(Math.sin(me.rot))); } });
    if (steepest > 0.5) problems.push(`${id} (${kind})`);
  }
  assert.deepEqual(problems, []);
});

test('a drawing breathes and blows from the front of it, a little under its eyes', () => {
  Object.assign(env, { S, W: 420 * S, H: 240 * S, MIN_S: 1, MAX_S: 8, unit: 1 });
  env.ctx = new BoundsCanvas().getContext('2d');
  for (const kind of Object.keys(KINDS)) for (const size of Object.keys(SIZES)) for (const face of [-1, 1]) for (const view of ['side', 'front']) {
    const me = makeCompanion({ ...drawing(kind, size, { side: true }), moves: movesWith(kind, 'attack', 'stomp') }, S);
    me.look = lookFor(me.design); Object.assign(me, { x: 200 * S, y: 200 * S });
    setShape(me, 'normal', view, face); snapShape(me);
    drawCompanion(me, 0);
    const { x, y } = mouthOf(me), { l, t, r, b } = me.bbox, name = `${me.design.id} (${view}, ${face})`;
    assert.ok(y > t && y < b, `${name}: ${y} is above or below it (${t} to ${b})`);
    const off = view === 'front' ? Math.abs(x - (l + r) / 2) : Math.abs(x - (face < 0 ? l : r));
    assert.ok(off <= 1.5 * S, `${name}: ${off / S} pixels off the ${view === 'front' ? 'middle' : 'edge'}`);
  }
  // Side-on with only its back (or its front) at that height, or nothing at all: still on a filled pixel. (Its eyes
  // are painted into it: one drawn on would be a filled pixel there.)
  const { w, h } = SIZES.wide;
  const under = row => Array.from({ length: h }, (_, r) => (r < h / 4 ? 'Ā'.repeat(w) : r < h - 1 ? row : 'ā'.repeat(w)));
  for (const art of [under('ā'.repeat(8).padEnd(w, '.')), under('ā'.repeat(8).padStart(w, '.')), under('.'.repeat(w))]) for (const face of [-1, 1]) {
    const design = { ...drawing('noLegs', 'wide', { side: true }), moves: movesWith('noLegs', 'attack', 'stomp') };
    design.body.side = { ...design.body.side, art };
    const me = makeCompanion(design, S);
    me.look = lookFor(design); Object.assign(me, { x: 200 * S, y: 200 * S });
    setShape(me, 'normal', 'side', face); snapShape(me);
    drawCompanion(me, 0);
    const { x, y } = mouthOf(me), c = (x - me.x) / S - 0.5, r = (y - me.y) / S - 0.5;
    assert.ok(me.rig.px.some(([a, b]) => Math.abs(a - c) < 0.6 && Math.abs(b - r) < 1.6), `a mouth at ${c}, ${r}, beside the drawing (${face})`);
  }
});

test('a move plays the same for one that sits, or not at all where there is no room', async () => {
  const problems = [];
  for (const [id, entry] of PLAYED) for (const list of entry.as.filter(l => ['attack', 'idle'].includes(l))) {
    for (const kind of Object.keys(KINDS).filter(k => fitsKind(entry, k))) {
      const design = designOf(id, entry, list, kind, 'normal', entry.needs || {});
      const ms = {};
      for (const rest of ['stand', 'sit']) ms[rest] = (await play(design, list, id, { at: ['low', SPOTS.low, rest], luck: `${id}:${kind}` })).ms;
      if (ms.sit < ms.stand * 0.75) problems.push(`${id} (${kind}): over after ${ms.sit} ms sitting, ${ms.stand} ms standing`);
    }
  }
  assert.deepEqual(problems, []);
  const popup = await play(designOf('popup', MADE_MOVES.popup, 'idle', 'legs', 'normal', {}), 'idle', 'popup', { at: ['short', SPOTS.short, 'sit'] });
  assert.ok(popup.ms <= STEP && popup.end.rest === 'sit', `popup without room: ${popup.ms} ms, then it ${popup.end.rest}s`);
});

test('what comes with a way to go fits the size of the drawing', async () => {
  const there = kind => [...props].find(q => q.kind === kind);
  const watching = async (id, list, kind, size, each, trip = 'along') => {
    const { wrong } = await play(designOf(id, MADE_MOVES[id], list, kind, size, {}), list, id, { trip, see: each });
    assert.deepEqual(wrong, [], `${id} on a ${size} one`);
  };
  const big = SIZES.big, small = SIZES.tiny;
  // All of it is inside the bubble, its corners too.
  let r = 0;
  await watching('bubble', 'travel', 'noLegs', 'big', () => { r = Math.max(r, there('bubble')?.r ?? 0); }, 'across');
  assert.ok(r >= Math.hypot(big.w, big.h) / 2, `a bubble of ${r}`);
  // It looks out of the pot of gold, and a big one fits in.
  for (const size of ['normal', 'big', 'long', 'tiny']) {
    const { w, h } = SIZES[size];
    let wide = 0, shown = 1;
    await watching('rainbowslide', 'travel', 'noLegs', size, me => {
      const pot = there('potOfGold');
      if (!pot || me.sink < 0.13) return;
      wide = pot.s / S * POT_W;
      shown = Math.min(shown, 1 - me.sink - (me.y - (pot.y - (RIM + 1) * pot.s)) / (h * S));   // (its rim and the gold before it)
    }, 'across');
    assert.ok(wide >= w && shown > 0.35, `${size}: ${shown} of it shows over a pot ${wide} wide`);
  }
  // What a wide one lands on is bigger.
  for (const [id, prop, trip] of [['lilypads', 'lilypad', 'across'], ['flowerlift', 'bigflower', 'down']]) {
    let s = 0;
    await watching(id, 'travel', 'noLegs', 'big', () => { s = there(prop)?.s ?? s; }, trip);
    assert.equal(s, 2 * S, id);
  }
  // The crane's hook takes hold of its back where that's lower than its head.
  const dog = designOf('cranelift', MADE_MOVES.cranelift, 'travel', 'noLegs', 'long', {});
  dog.body.art = dog.body.art.map((row, r) => (r < 4 ? '.'.repeat(16) + row.slice(16) : row));
  let hook = null;
  const { wrong } = await play(dog, 'travel', 'cranelift', { trip: 'across', see: me => { const crane = there('crane'); if (crane?.held) hook ??= (crane.y - me.y) / S; } });
  assert.deepEqual([wrong, hook], [[], -(9 - 4) - 6], 'the hook on its back');
  // Slinking draws nobody out further than twice as long, or thinner than half.
  let long = 0, thin = Infinity;
  await watching('slink', 'walk', 'noLegs', 'tiny', me => { long = Math.max(long, me.shape.bw); });
  await watching('slink', 'hop', 'noLegs', 'normal', me => { thin = Math.min(thin, me.shape.bw); });
  assert.ok(long <= 2 * small.w && thin >= SIZES.normal.w / 2, `slinks ${long} long, ${thin} thin`);
  // A squeak comes out of the top of one without a bill: the first note shows over it, not on it.
  const { paint } = BoundsContext.prototype;
  let low = -Infinity, over = null;
  BoundsContext.prototype.paint = function (...a) { if (/^#(FFB13D|FF7A3E|FFD23F)$/i.test(this.fillStyle)) low = Math.max(low, a[0][3]); return paint.apply(this, a); };
  try {
    await watching('squeak', 'hop', 'noLegs', 'big', me => { if (low > -Infinity) over ??= (me.y - me.jump - me.shape.bh * S - low) / S; low = -Infinity; });
  } finally { BoundsContext.prototype.paint = paint; }
  assert.ok(over > -1, `the first note is ${over} over it`);
  // The flowers come up behind it, not under it; and one without legs rocks as it goes.
  const flowers = new Set(), near = [];
  let rocks = 0;
  await watching('bloomwalk', 'walk', 'legs', 'big', me => {
    for (const f of there('meadow')?.flowers ?? []) if (!flowers.has(f)) { flowers.add(f); near.push(Math.abs(there('meadow').where(f).x - me.x) / S - me.shapes.side.bw / 2); }
  });
  await watching('bloomwalk', 'walk', 'noLegs', 'normal', me => { rocks = Math.max(rocks, Math.abs(me.rot)); });
  assert.ok(near.length > 2 && Math.min(...near) > -4.5 && rocks > 0.1, `flowers ${near} past its back, rocks ${rocks}`);
});

test('what only the first owner of a move says, nobody else does', async () => {
  const says = async group => {
    let said = false;
    // (Its luck: always the rare thing.)
    const each = () => { Math.random = () => 0.05; said ||= [...props].some(q => q.kind === 'speech'); };
    const { wrong } = await play({ ...designOf('dash', MADE_MOVES.dash, 'walk', 'legs', 'normal', {}), group }, 'walk', 'dash', { at: ['floor', SPOTS.high], see: each });
    assert.deepEqual(wrong, []);
    return said;
  };
  assert.deepEqual([await says('Holidays'), await says('Yours')], [true, false]);
});

test('a wrong entry is noticed', async () => {
  registerAbilities({ endless: { label: 'Never stops', async idle(g) { for (;;) await tick(g); } },
    lettered: { label: 'Shows its color', async idle(g) { const { me } = g; fx.burst(me.x, me.y, me.s, [me.look.color('@ɀ', 0, 0, 0)], 4, 4, 0, 400); for (let k = 0; k < 6; k++) await tick(g); } } });
  const wrong = [
    ['sword', { as: ['attack'] }, /asks for arms/],                                    // the sword would hang beside it
    ['swing', { ...MADE_MOVES.swing, uses: { side: true } }, /asks for items weapon/],
    ['bite', { as: ['attack'], uses: { side: true } }, /asks for sideLooks bite/],
    ['liedown', { ...MADE_MOVES.liedown, uses: { side: true, sideLooks: ['lie'], marks: ['tail'] } }, /asks for marks neck/],
    ['dig', { as: ['sleep'], uses: { looks: ['twitch', 'yawn'] } }, /never asks for looks yawn/],
    ['lettered', { as: ['idle'] }, /asks for letters ɀ/],
    ['pinch', { as: ['attack'], uses: { side: true } }, /throws/],                      // (it needs arms)
    ['endless', { as: ['idle'] }, /still going/],
    ['fly', { ...MADE_MOVES.fly, needs: { floats: true } }, /needs floats, but nothing is wrong without it/],
    ['bite', { ...MADE_MOVES.bite, needs: { arms: true } }, /needs arms, but nothing is wrong without it/],
    ['teleport', { ...MADE_MOVES.teleport, letters: { 'ɀ': '#3366CC' } }, /letter ɀ: nothing it draws has that color/],
  ];
  await abilitiesOf({ pinch: wrong[6][1] });
  for (const [id, entry, expected] of wrong) assert.match((await problemsOf(id, entry)).join('\n'), expected, id);
  assert.deepEqual(await problemsOf('lettered', { as: ['idle'], letters: { 'ɀ': '#3366CC' } }), []);
});

// What the props of a move cover, by their kind: [left, top, right, bottom] of all its pictures together, in its
// pixels from the middle of its feet.
async function covers(id, size, kind = 'noLegs') {
  const boxes = {}, known = new WeakSet(), none = () => [Infinity, Infinity, -Infinity, -Infinity];
  const wider = (a, b) => a.map((v, i) => (i < 2 ? Math.min : Math.max)(v, b[i]));
  const see = me => {
    for (const q of props) for (const key of known.has(q) ? [] : ['draw', 'drawFront']) {
      const draw = q[key];
      if (!draw) continue;
      q[key] = function (...a) {
        const { ctx } = env, before = ctx.bounds;
        ctx.bounds = none();
        try { return draw.apply(this, a); } finally {
          const b = ctx.bounds;
          if (b[0] < b[2]) boxes[q.kind] = wider(boxes[q.kind] ?? none(), b.map((v, i) => (v - (i % 2 ? me.y : me.x)) / S));
          ctx.bounds = wider(before, b);
        }
      };
    }
    for (const q of props) known.add(q);
  };
  for (let seed = 0; seed < SEEDS; seed++) {
    const { wrong } = await play(designOf(id, MADE_MOVES[id], 'idle', kind, size, {}), 'idle', id, { seed, see });
    assert.deepEqual(wrong, [], `${id} on a ${size} one`);
  }
  return boxes;
}

test('what comes with a move at rest fits the size of the drawing', async () => {
  const off = [];
  for (const size of ['normal', 'big', 'tiny', 'flat']) {
    const { w, h } = SIZES[size], wide = ([l, , r]) => r - l, out = ([l, , r]) => Math.max(-l, r) - w / 2;   // out: how far past its side
    const all = {                                               // what has to be so, by the move and its prop
      rainshower: { cloud: b => wide(b) >= Math.min(w, 26) && b[1] < -h - 6 && b[1] > -h - 6 - Math.max(18, w) / 2 },   // (its rain is part of it)
      onsen: { pond: b => wide(b) > 1.7 * w && wide(b) < 3 * w + 3 },
      moonrise: { moon: b => wide(b) > Math.min(w, 2.5 * h) && b[1] < -h && b[1] > -2 * h - 5 },
      company: { bird: b => Math.abs(b[3] + h) < 2 },
      voxelbuild: { voxelBuild: b => out(b) <= 12 + Math.min(w, h) / 4 },
      olivetree: { olive: b => out(b) > 11 },
      clover: { clover: b => out(b) > 6 },
      paintegg: { paintedEgg: b => out(b) > 6 },
      hamsterwheel: { wheel: b => wide(b) > w && b[1] < -h },
      mudbath: { mud: b => wide(b) > w + 3, mudspots: b => wide(b) <= 1.6 * w + 4 },
      gumbubble: { goobubble: b => wide(b) > 0.7 * Math.min(w, h) && wide(b) < 2 * Math.min(w, h) + 4 },
      proudegg: { egg: b => Math.abs(out(b) - 10.5) < 1 },
      weatherfrog: { ladder: b => b[1] > -h - 4, cloud: b => wide(b) > w, sun: b => out(b) > 8 },
      mirrortwin: { mirror: b => wide(b) > w && wide(b) < 2 * w + 20 },
      rainbow: { rainbow: b => wide(b) > w && b[1] < -h - 1 },
      rainbowribbon: { startail: b => wide(b) < 3 * w + 24 },
      fountain: { pool: b => Math.abs(out(b) - 14) < 1 },
      cloudthrone: { cloud: b => wide(b) > w },
      flowerring: { meadow: b => wide(b) > w },
      softshoe: { cane: b => b[3] <= 2.5 },
      wisp: { wisp: b => wide(b) > w + 4 && Math.abs(b[0] + b[2]) < 3 && b[1] > -1.5 * h - 5 },
      minibits: { minibits: b => wide(b) < 1.5 * w + 16 },
    };
    for (const [id, kinds] of Object.entries(all)) {
      const boxes = await covers(id, size);
      for (const [kind, fits] of Object.entries(kinds)) {
        if (!boxes[kind] || !fits(boxes[kind])) off.push(`${id}, ${size}: ${kind} ${boxes[kind]?.map(v => v.toFixed(1))} of ${Object.keys(boxes)}`);
      }
    }
    // The bubble of one that nods off comes out of the front of its face, whichever way it's turned.
    for (let seed = 0; seed < 4; seed++) {
      const at = new Set();
      await play(designOf('nodoff', MADE_MOVES.nodoff, 'idle', 'noLegs', size, {}), 'idle', 'nodoff', { seed, see: (me, now) => {
        if (![...props].some(q => q.kind === 'bubble')) return;
        const [l, , r] = extent(() => drawStageFront(now));
        if (l < r) at.add(Math.sign((l + r) / 2 - me.x) * me.face);
      } });
      if ([...at].join() !== '1') off.push(`nodoff, ${size}: its bubble is at ${[...at]}`);
    }
  }
  assert.deepEqual(off, []);
});

test('what only the first owner of a resting move says or shows, nobody else does', async () => {
  const says = async (id, group) => {
    const said = new Set();
    setLanguage('de', new Proxy({}, { getOwnPropertyDescriptor: (_, key) => { said.add(key); } }));
    try { await play({ ...designOf(id, MADE_MOVES[id], 'idle', 'legs', 'normal', {}), group }, 'idle', id); } finally { setLanguage('en'); }
    return [...said].filter(k => k.startsWith('say.')).map(k => k.slice(4));
  };
  assert.deepEqual([await says('proudegg', 'Yours'), await says('proudegg', 'Animals')], [['Ta-da!'], ['Bok bok bok...', 'BGAWK!']]);
  assert.deepEqual((await says('mirrortwin', 'Yours')).filter(text => /stripes|Righty/.test(text)), []);
  // Neither among the stars nor in cubes does somebody else draw Bit.
  const drawn = new Set(), { paint } = BoundsContext.prototype;
  BoundsContext.prototype.paint = function (...a) { drawn.add(this.fillStyle); return paint.apply(this, a); };
  try {
    for (const id of ['constellation', 'voxelbuild']) for (let seed = 0; seed < 24; seed++) {
      await play(designOf(id, MADE_MOVES[id], 'idle', 'noLegs', 'normal', {}), 'idle', id, { seed, see: me => { if (me.lastForms?.constellation) drawn.add(me.lastForms.constellation); } });
    }
  } finally { BoundsContext.prototype.paint = paint; }
  assert.ok(drawn.has('heart') && drawn.has('#FF6F9C'), 'it draws hearts');
  assert.deepEqual(['bit', '#3DB4F5'].filter(one => drawn.has(one)), []);
});

// A plain one of any size, as `id` would be played on it.
const plainOne = (id, w, h) => {
  const one = designOf(id, MADE_MOVES[id], 'idle', 'noLegs', 'tiny', {});
  return { ...one, id: `plain-${w}x${h}`, body: { ...one.body, art: box(w, h) } };
};

test('friends come up on one at rest only where they have room, and visit beside it otherwise', async () => {
  const { hooks } = await import('../engine/hooks.js'), before = hooks.playWith, off = [];
  // A visit from start to end, as the runtime plays one for a few (playWith).
  registerAbilities({ visited: { label: 'Is visited', async idle(g) {
    let together = null;
    hooks.playWith = (host, friends, script) => { together = script([g, ...friends.map(f => startRun(f))]); return true; };
    try { await ability('company').idle(g); await together; } finally { hooks.playWith = before; }
  } } });
  // The host's size, where it stands, its friends as [width, how far from it], and how each visits it.
  for (const [w, h, at, friends, expected] of [
    [5, 4, ['floor', 190], [[17, -40], [17, 45]], ['beside', 'beside']],
    [5, 4, ['floor', 190], [[17, -40], [17, -65]], ['beside', 'beside']],
    [11, 10, ['floor', 190], [[17, -40], [17, 45]], ['up', 'beside']],
    [11, 10, ['floor', 190], [[17, -40], [11, -65]], ['up', 'beside']],
    [30, 26, ['floor', 190], [[17, -40], [14, 45]], ['up', 'up']],
    [30, 26, ['floor', 190], [[14, 40], [17, 65]], ['up', 'up']],
    [11, 10, ['low', 124], [[17, -40], [17, -65]], ['up', 'away']],
    [5, 4, ['low', 127], [[17, -40], [17, -65]], ['beside', 'away']],
  ]) {
    const name = `${friends.map(([fw]) => fw).join(' and ')} on ${w}x${h} at ${at}`, how = friends.map(() => 'away'), added = [], starts = [];
    const { wrong } = await play(plainOne('company', w, h), 'idle', 'visited', { at: [...at, 'stand'], see: me => {
      if (!added.length) for (const [fw, dx] of friends) {
        const design = plainOne('company', fw, 12), one = makeCompanion(design, S), { ledge } = me.anchor;
        arrive(one, { ledge, dx: me.x + dx * S - ledge.geom().x1, rest: 'stand' }); snapShape(one);
        one.look = lookFor(design);
        added.push(one); starts.push(one.x); cast.push(one);
      }
      for (const [i, one] of added.entries()) if (!one.moving && one.anchor) {
        if (one.anchor.ledge?.kind === 'top') how[i] = 'up';
        else if (how[i] === 'away' && Math.abs(one.x - starts[i]) > S) how[i] = 'beside';
      }
      // Nobody at rest stands or sits in somebody else.
      const still = [me, ...added].filter(one => !one.moving && one.bbox);
      for (const [i, a] of still.entries()) for (const b of still.slice(i + 1)) {
        const across = Math.min(a.bbox.r, b.bbox.r) - Math.max(a.bbox.l, b.bbox.l), down = Math.min(a.bbox.b, b.bbox.b) - Math.max(a.bbox.t, b.bbox.t);
        if (across > S && down > 2 * S) off.push(`${name}: ${a.design.id} and ${b.design.id} share ${(across / S).toFixed(1)} x ${(down / S).toFixed(1)} pixels`);
      }
    } });
    off.push(...wrong.map(what => `${name}: ${what}`));
    if (how.join() !== expected.join()) off.push(`${name}: ${how}, not ${expected}`);
  }
  assert.deepEqual([...new Set(off)].slice(0, 20), []);
});

test('the little ones it splits into stand side by side on its surface, near its end too', async () => {
  const off = [], { short } = ENDS, bit = JSON.parse(await readFile(new URL('../companions/bit/design.json', import.meta.url), 'utf8'));
  // Each with how far apart its little ones stand: one of their own pixels, and for Bit two of its own.
  const all = [[5, 4], [11, 10], [18, 12], [22, 9], [30, 26], [32, 8]].map(([w, h]) => [plainOne('minibits', w, h), one => one]);
  const armed = plainOne('minibits', 11, 10);
  all.push([{ ...armed, id: `${armed.id}-arms`, body: { ...armed.body, arms: { row: 5, color: '#3E8E5A' } } }, one => one]);
  // (One that is narrow in the first frame of its idle animation and wider in the next.)
  const breathing = plainOne('minibits', 14, 10), thin = box(8, 10).map(row => `...${row}...`);
  const cycle = { every: 400, variants: ['thin', 'wide'] }, variants = { thin: { art: thin }, wide: { art: box(14, 10) } };
  all.push([{ ...breathing, id: `${breathing.id}-breathing`, body: { ...breathing.body, cycle, variants } }, one => one, 14]);
  all.push([bit, () => 2 * S]);
  ENDS.short = [170, 216];                                            // (just wide enough to split at all)
  try {
    for (const [design, gap, widest = 0] of all) for (const on of ['low', 'short']) {
      const [x1, x2] = ENDS[on], half = design.body.art[0].length / 2, h = design.body.art.length;
      for (const x of [x1 + half, (x1 + x2) / 2, x2 - half]) {
        let inRow = false, past = 0, w = widest;                          // (w: how wide it's drawn, with its arms)
        const { wrong } = await play(design, 'idle', 'minibits', { at: [on, x, 'stand'], see: (me, now) => {
          const crowd = [...props].find(q => q.kind === 'minibits');
          if (!w && me.rig) { const own = bounds(me.rig.px); w = own.c1 - own.c0 + 1; }
          if (!crowd) return;
          const [l, t, r, b] = extent(() => crowd.draw(now)), one = (b - t) / h;      // one: a little one's pixel, when none of them is up in the air
          if (Math.abs(r - l - 4 * w * one - 3 * gap(one)) > 1.5) return;
          inRow = true;
          past = Math.max(past, x1 - l / S, r / S - x2);
        } });
        const name = `${design.id} on ${on} at ${x}`;
        if (!inRow) off.push(`${name}: never four in a row, side by side`);
        if (past > PAST) off.push(`${name}: ${past.toFixed(1)} pixels past the end`);
        off.push(...wrong.map(what => `${name}: ${what}`));
      }
    }
  } finally { ENDS.short = short; }
  assert.deepEqual(off, []);
});
