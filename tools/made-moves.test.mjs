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
import { BoundsCanvas, BoundsContext } from './lib/bounds-canvas.mjs';
import { RecordingClock, loadAbilities } from './lib/idle-recording.mjs';   // (sets up a page without a browser first)
import { seedOf } from '../preview/gallery/random.js';

const { env, startRun, tick, Cancelled } = await import('../engine/core.js');
const { useClock } = await import('../engine/clock.js');
const { makeCompanion, drawCompanion, morph, setShape, resetPose, snapShape, spotPoint, reachOf, cast } = await import('../engine/companion.js');
const { initWorld, discoverLedges, FLOOR } = await import('../engine/world.js');
const { arrive, travelTo, fallDown } = await import('../engine/travel.js');
const { props, drawStage, drawStageFront, clearProps } = await import('../engine/stage.js');
const fx = await import('../engine/particles.js');
const { ability, registerAbilities } = await import('../engine/abilities.js');
const { lookFor } = await import('../engine/skins.js');
const { ITEMS } = await import('../engine/props.js');
const { sleep, pestFight } = await import('../engine/acts.js');
const { attackOnce } = await import('../engine/fights.js');
const { pointerInput, resetPointer, play: playPointer } = await import('../engine/pointer.js');
const { WALKS, ATTACKS, SLEEPS } = await import('../ui/content.js');
const { mouthOf } = await import('../engine/abilities/anybody.js');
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
const ask = (what, there) => { run.asked.add(what); if (!there && !run.drawing) run.lacks.add(what); };
const BODY = { neck: 'marks', tail: 'marks', horn: 'marks', stem: 'marks', hat: 'marks' };
// What any drawing may have or not and every move copes with: not one move's business.
const PLAIN = new Set(['art', 'fit', 'kind', 'eyes', 'legs', 'arms', 'main', 'palette', 'variants', 'sized', 'side', 'head', 'bob', 'gap', 'aura', 'cycle', 'opacity', 'paint', 'keep', 'tones', 'colors', 'toJSON', 'then']);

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
      const step = Math.abs(me.x - x), here = me.alpha >= 0.5 && me.sink < 1, walks = /^walk/.test(me.pose.legs);
      if (step > 8 * me.s && solid && here) signs.floats = 'is there at once, without going';
      x = me.x; solid = here;
      if (walks) way += step;
      if (!drawn) return;
      const picture = JSON.stringify([me.rig.px, me.rot, me.jump, me.alpha, me.sink]), whole = `${picture} ${me.x} ${me.y}`;
      changed ||= whole !== (first ??= whole);
      if (step && walks) stepped ||= picture !== (step1 ??= picture);
      const squashed = me.shape.bh < me.shapes[me.view === 'side' ? 'side' : 'normal'].bh, tilted = Math.abs(me.rot) > 0.08;
      if (hovers && (squashed || tilted) && grounds().some(y => Math.abs(y - me.y) < 1) && gap() > 1.5) signs.floats = 'pushes off, lands or rocks on ground it hovers over';
    },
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
const WORK = [14000, 19000], GONE = 24000, SOON = 8000;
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

// Cuts short what `me` does, as the runtime does (settle): the run stops at its next frame and its props go. What is
// still there three seconds later nobody would take away, and a form or an outfit would stay on.
async function leftBehind(me, stopped, clock, draw) {
  const { outfit, tint } = me;
  await stopped();
  for (const c of cast) clearProps(c);
  Object.assign(me, { jump: 0, bob: 0, sink: 0, alpha: 1 });
  resetPose(me); setShape(me, 'normal', 'front'); snapShape(me);
  for (let n = 0; n < 90; n++) { await clock.step(STEP); if (n % 3 === 0) draw(); }
  const left = [...props].map(p => `leaves a ${p.kind} behind`);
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
  if (other) { arrive(other, spot('floor', SPOTS.floor + 45)); snapShape(other); other.look = lookFor(foe); cast.push(other); }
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
    attack: g => (other ? attackOnce(g, startRun(other), { area: { x1: 0, x2: env.W }, ledges: () => [FLOOR] }) : pestFight(g, me.anchor, seed % 2 ? 'glitch' : 'bug')),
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
  let done = false, action = null, ms = 0, end = null;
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
    }
    if (!done && cut < LONGEST) wrong.push(...await leftBehind(me, stopped, clock, draw));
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
  const result = { lacks: run.lacks, asked: run.asked, wrong, ms, end, ...(film && { signs: watched.end(), film: run.film }) };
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
  for (const [id, entry] of PLAYED) for (const list of entry.as.filter(l => ['attack', 'idle', 'pointer'].includes(l))) {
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

test('an attack works on another companion too, and nothing stays behind when a move is cut short', async () => {
  const problems = new Set(), foe = { ...drawing('legs', 'normal', {}), id: 'plain-foe', moves: { attack: 'stomp' } };
  for (const [id, entry] of PLAYED) for (const list of entry.as.filter(l => ['attack', 'sleep', 'pointer'].includes(l))) {
    for (const kind of Object.keys(KINDS).filter(k => fitsKind(entry, k))) {
      const design = designOf(id, entry, list, kind, 'normal', entry.needs || {});
      for (const against of list === 'attack' ? [null, foe] : [null]) {
        const { wrong, ms } = await play(design, list, id, { foe: against });
        for (const w of wrong) problems.add(`${id}: ${list} on ${design.id}${against ? ' in a duel' : ''}: ${w}`);
        for (const part of [0.25, 0.5, 0.75]) {
          const { wrong: w2 } = await play(design, list, id, { foe: against, cut: ms * part });
          for (const w of w2) problems.add(`${id}: ${list} on ${design.id}${against ? ' in a duel' : ''}: ${w}`);
        }
      }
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
// What it lies or sits in and what it rides is at least as wide as a large one, and leaves the top of a tiny one to see.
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
        const all = extent(() => { drawStage(now); drawStageFront(now); }), front = extent(() => drawStageFront(now));
        if (all[2] - all[0] >= me.bbox.r - me.bbox.l) holds = true;
        if (front[1] > me.bbox.t + 0.5 * S || front[0] > me.bbox.l + 0.5 * S || front[2] < me.bbox.r - 0.5 * S) shows = true;
      };
      await play(on(size), list, id, { see });
      if (!holds) problems.push(`${id}: narrower than a ${size} one (${kind})`);
      if (!shows) problems.push(`${id}: hides a ${size} one (${kind})`);
    }
    if (LEANS[id]) {
      let most = 0;
      await play(on('normal'), list, id, { see: me => { most = Math.max(most, Math.abs(me.rot)); } });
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

test('a wrong entry is noticed', async () => {
  registerAbilities({ endless: { label: 'Never stops', async idle(g) { for (;;) await tick(g); } },
    lettered: { label: 'Shows its color', async idle(g) { const { me } = g; fx.burst(me.x, me.y, me.s, [me.look.color('@ɀ', 0, 0, 0)], 4, 4, 0, 400); for (let k = 0; k < 6; k++) await tick(g); } } });
  const wrong = [
    ['sword', { as: ['attack'] }, /asks for arms/],                                    // the sword would hang beside it
    ['swing', { ...MADE_MOVES.swing, uses: { side: true } }, /asks for items weapon/],
    ['bite', { as: ['attack'], uses: { side: true } }, /asks for sideLooks bite/],
    ['liedown', { ...MADE_MOVES.liedown, uses: { side: true, sideLooks: ['lie'], marks: ['tail'] } }, /asks for marks neck/],
    ['dig', { as: ['sleep'], uses: { looks: ['twitch', 'yawn'] } }, /never asks for looks yawn/],
    ['wish', { as: ['idle'] }, /asks for letters A/],
    ['pinch', { as: ['attack'], uses: { side: true } }, /throws/],                      // (it needs arms)
    ['endless', { as: ['idle'] }, /still going/],
    ['fly', { ...MADE_MOVES.fly, needs: { floats: true } }, /needs floats, but nothing is wrong without it/],
    ['bite', { ...MADE_MOVES.bite, needs: { arms: true } }, /needs arms, but nothing is wrong without it/],
    ['teleport', { ...MADE_MOVES.teleport, letters: { 'ɀ': '#3366CC' } }, /letter ɀ: nothing it draws has that color/],
  ];
  await abilitiesOf({ wish: wrong[5][1], pinch: wrong[6][1] });
  for (const [id, entry, expected] of wrong) assert.match((await problemsOf(id, entry)).join('\n'), expected, id);
  assert.deepEqual(await problemsOf('lettered', { as: ['idle'], letters: { 'ɀ': '#3366CC' } }), []);
});
