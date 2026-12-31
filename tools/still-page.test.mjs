// On a page where nothing changes nobody has a reason to go, to fidget or to change how it rests, again and again. Played
// here as a whole: the real runtime on a pretend clock, the website's real sampler (web/under.js), and a page of boxes whose
// hit test rounds as browsers do (a control counts from the pixel on that it begins in). Several still pages, companions of
// many shapes, some with a tall hat, living on them for a while and then napping.
//
// What has to hold, whatever the rule for being over a control is:
//   - nobody is sent off from a place (restless in engine/acts.js) without a point that was found near it since it set off
//     for that place;
//   - nobody who sits gets up where it is, with a point found under its legs, more than once on one surface. (Getting up
//     for something of its own is its life: a stopwatch, a letter to deliver.)
//   - a nap that has begun goes on, unless a control really lies under what the companion was drawn with all the time it
//     was at that place (so not under a nightcap or a stretch); and whoever began one sleeps in the end.
// (That one over a control does leave, and how soon: tools/busy-places.test.mjs. With a browser: `stay` in web/test/controls.mjs.)
import test from 'node:test';
import assert from 'node:assert/strict';
import { live, designs } from './lib/live.mjs';
import { make, pageOf } from './lib/small-dom.mjs';
import { reading } from '../web/dom.js';
import { createUnder, CONTROL, STEP, TALL_BODY } from '../web/under.js';
import * as acts from '../engine/acts.js';
import { baseOf } from '../engine/companion.js';
import { wardrobe, hatHeight } from '../engine/outfits.js';

const W = 1600, H = 900, FLOOR_Y = 880, S = 4;
const { restless, restBox, boxesAhead } = acts;     // (boxesAhead: where each is going, if the engine tells)

// A page: boxes [l, t, r, b] that are controls, and the places it offers. (Nothing else is under the floor, so whoever
// comes down on it anywhere may stay.)
const PAGES = {
  // Wide buttons whose tops lie between two pixels; one stands on top of them.
  'buttons at odd heights': {
    controls: [[300, 204.375, 1000, 264.375], [300, 458.75, 1000, 518.75], [300.6, 660.125, 1000.6, 720.125]],
    surfaces: [[300, 1000, 204.375, { sit: false }], [300, 1000, 458.75, { sit: false }], [300.6, 1000.6, 660.125, { sit: false }]] },
  // A card that takes the click wherever it is hit, known only to the hit test: legs over its edge are over it.
  'a card that is a control all over': {
    controls: [[330, 400.5, 1270, 820]], surfaces: [[330, 1270, 400.5], [100, 300, 610.25]] },
  // Plain edges with a control above each, from just over a head to well over it: a stretch, a hat or a nightcap reaches
  // some of them, a body doesn't.
  'controls above a seat': {
    controls: Array.from({ length: 8 }, (_, i) => [120 + 350 * (i % 4), 200 + 330 * (i >> 2), 400 + 350 * (i % 4), 300.5 + 330 * (i >> 2) - 4 * i]),
    surfaces: Array.from({ length: 8 }, (_, i) => [120 + 350 * (i % 4), 400 + 350 * (i % 4), 340.5 + 330 * (i >> 2)]) },
  // Small controls that stand on an edge, with room for a body between them, and one that ends where a body does.
  'a control beside a body': {
    controls: [...Array.from({ length: 8 }, (_, i) => [200.4 + 150 * i, 440, 224.4 + 150 * i, 500]), ...Array.from({ length: 6 }, (_, i) => [150.4 + 220 * i, 690.3, 170 + 220 * i, 750.3]),
      [0, 800, 40.4, 880], [1560.6, 780, 1600, 880]],
    surfaces: [[200, 1400, 500], [100, 1500, 750.3]] },
  // Lines of text with links in them; one only stands on a line.
  'lines of text': {
    controls: Array.from({ length: 6 }, (_, i) => [380.5 + 90 * i, 232.2 + 108.8 * i, 520.5 + 90 * i, 259.4 + 108.8 * i]),
    surfaces: Array.from({ length: 6 }, (_, i) => [300, 1300, 259.4 + 108.8 * i, { kind: 'text', sit: false }]) },
};
const CAST = [
  ['clawd', 'terminal', 'android', 'discord', 'sloth'],
  ['clawd', 'terminal', 'android', 'explorer', 'octopus'],
  ['clawd', 'clock', 'mail', 'zeus', 'kasa-obake'],
  ['teams', 'chrome', 'bit', 'capybara', 'jellyfish'],
  ['cat', 'ghost', 'snowman', 'duck', 'santa'],
];
// The tallest hat a companion can put on (for every second one).
const tallHat = id => (designs[id].outfits?.includes('head')
  ? Object.keys(wardrobe(designs[id], 'head')).filter(k => k !== 'none').sort((a, b) => hatHeight(b) - hatHeight(a))[0] : undefined);

// The page as a world: what the website's own (web/page-world.js, web/embed.js) does with the sampler, without a browser.
function worldOf({ controls, surfaces }) {
  const doc = pageOf(make('main')), button = make('button'), state = { t: 0, cast: [], busy: [], last: -1, floor: null };
  doc.body.append(button);
  // (A browser rounds the point, and a box is there from the pixel it begins in to the one it ends in.)
  doc.elementsFromPoint = (x, y) => {
    const px = Math.round(x), py = Math.round(y);
    if (px < 0 || px >= W || py < 0 || py >= H) return [];
    const hit = controls.some(([l, t, r, b]) => px >= Math.floor(l) && px < Math.ceil(r) && py >= Math.floor(t) && py < Math.ceil(b));
    return [...(hit ? [button] : []), doc.body, doc.documentElement];
  };
  const dom = reading(doc);
  dom.style = () => ({ cursor: 'auto' });
  dom.matches = (el, what) => what === CONTROL && el === button;
  const under = createUnder(doc, dom, () => false, () => state.t);
  const places = surfaces.map(([x1, x2, y, more], i) => ({ id: `s${i}`, kind: 'edge', x1, x2, y, ...more }));
  const stays = me => me.bbox && !me.held && !me.dest && !me.along;
  const drawn = me => (me.anchor ? restBox(me) : { ...me.bbox, b: Math.min(me.bbox.b, me.y) });
  const without = (list, a, b) => list.flatMap(([p, q]) => (b <= p || a >= q ? [[p, q]] : [[p, a], [b, q]].filter(([m, n]) => n > m)));
  state.snapshot = () => {
    if (state.t !== state.last) {
      state.last = state.t;
      const floor = { x1: 0, x2: W, y: FLOOR_Y, rest: [[0, W]] };
      const ahead = boxesAhead ? state.cast.flatMap(me => (me.held ? [] : boxesAhead(me))) : [];
      state.busy = under.frame(state.t, 'still', floor, [...state.cast.filter(stays).map(drawn), ...ahead], places, S);
      for (const { x, y } of state.busy) if (y > floor.y - 2 * TALL_BODY * S) floor.rest = without(floor.rest, x - STEP, x + STEP);
      state.floor = floor;
    }
    return { viewport: { width: W, height: H, dpr: 1 }, surfaces: places, occluders: [], floor: state.floor, busy: state.busy };
  };
  return state;
}

const AWAKE = 60000, ASLEEP = 62000;          // ms of their life with somebody at the computer, then without
Object.entries(PAGES).forEach(([name, page], n) => test(`a still page, ${name}: nobody is sent off, gets up or begins a nap again and again`, async t => {
  const world = worldOf(page), ids = CAST[n];
  const looks = Object.fromEntries(ids.flatMap((id, i) => (i % 2 && tallHat(id) ? [[id, { outfit: { head: tallHat(id) } }]] : [])));
  let send = () => {};
  const w = await live(ids, { alive: true, width: W, height: H, size: S, seed: name, options: { activity: 'lively', gatherings: 'never', looks },
    host: { world: { snapshot: () => world.snapshot() }, input: { subscribe(fn) { send = fn; return () => { send = () => {}; }; } } } });
  try {
    world.cast = ids.map(id => w.me(id));
    const found = new Map(), seen = new Map(world.cast.map(me => [me, { setOff: 0, was: false, restless: false, sat: null, naps: 0, napping: false, drawn: null }]));
    const out = { sent: 0, unasked: [], ups: new Map(), cut: [], early: [], walks: 0, sits: 0 };
    const over = box => !!box && page.controls.some(([l, t, r, b]) => Math.floor(l) < box.r && Math.ceil(r) > box.l && Math.floor(t) < box.b && Math.ceil(b) > box.t);
    const look = () => {
      const t = w.now;
      world.t = t;
      for (const { x, y } of world.busy) if (!found.has(`${x},${y}`)) found.set(`${x},${y}`, { x, y, t });
      for (const me of world.cast) {
        const at = seen.get(me), rests = !!me.anchor && !me.moving && me.alpha > 0, surface = rests ? baseOf(me.anchor).id : null;
        if (at.was && !rests) { at.setOff = t; out.walks++; }
        // Sent off: once for each time it becomes so.
        const sent = rests && !me.sleeping && restless(me);
        if (sent && !at.restless) {
          out.sent++;
          const near = [...found.values()].some(q => q.t >= at.setOff && Math.abs(q.x - me.x) <= 14 * me.s && q.y > me.y - 24 * me.s && q.y < me.y + 6 * me.s);
          if (!near) out.unasked.push(`${me.design.id} on ${surface} at ${Math.round(me.x)}, ${((t - at.setOff) / 1000).toFixed(1)} s after it set off`);
        }
        // It sat, and stands where it was, with a point under its legs.
        const sits = rests && ['sit', 'lounge'].includes(me.anchor.rest);
        if (sits && !at.sat) { at.sat = { surface, x: me.x }; out.sits++; }
        if (!sits && at.sat) {
          const under = [...found.values()].some(q => Math.abs(q.x - me.x) <= 14 * me.s && q.y >= Math.floor(me.y) && q.y < me.y + 6 * me.s);
          if (rests && surface === at.sat.surface && Math.abs(me.x - at.sat.x) < 2 && under) { const key = `${me.design.id} on ${surface}`; out.ups.set(key, (out.ups.get(key) || 0) + 1); }
          at.sat = null;
        }
        at.restless = sent;
        // What it is drawn with all the time it is at a place, and a nap that ends (nobody wakes it here).
        if (rests && me.bbox) {
          const now = restBox(me), was = at.was && at.drawn;
          at.drawn = was ? { l: Math.max(was.l, now.l), r: Math.min(was.r, now.r), t: Math.max(was.t, now.t), b: Math.min(was.b, now.b) } : now;
        }
        if (me.napping && !at.napping) { at.naps++; at.slept = false; }
        at.slept ||= me.sleeping;
        if (!me.napping && at.napping) { at.cut = t; if (!over(at.drawn)) out[at.slept ? 'cut' : 'early'].push(`${me.design.id} at ${Math.round(me.x)}`); }
        at.napping = !!me.napping; at.was = rests;
      }
    };
    for (const end = w.now + AWAKE; w.now < end;) { await w.play(16); look(); if (w.now % 4000 < 16) send({ type: 'idle', ms: 0 }); }
    for (const end = w.now + ASLEEP; w.now < end;) { await w.play(16); look(); }
    const naps = world.cast.map(me => seen.get(me).naps);
    assert.deepEqual(out.unasked, [], `sent off without a point newly found near it (${out.sent} times sent off in all)`);
    assert.deepEqual([...out.ups].filter(([, times]) => times > 1), [], 'got up from over a point more than once on one surface');
    assert.deepEqual(out.cut, [], `a nap was cut short with no control under the one that took it (naps begun: ${naps})`);
    assert.ok(out.early.length < 2, `given up before they slept, with no control under them: ${out.early} (naps begun: ${naps})`);   // (now and then one changes its mind)
    // (One whose nap was cut, over a control, looks for another place first; one may just be lying down.)
    assert.deepEqual(world.cast.filter(me => seen.get(me).naps && !me.sleeping && !me.napping && !(w.now - seen.get(me).cut < 20000)).map(me => me.design.id), [], 'began a nap and does not sleep');
    // (And the page was lived on: walks, controls found, naps.)
    assert.ok(out.walks >= 10 && naps.filter(Boolean).length >= 3, `${out.walks} walks, ${found.size} points, naps ${naps}`);
    t.diagnostic(`${out.walks} walks, ${out.sits} times sat down, ${found.size} points found, sent off ${out.sent} times, got up from over a point ${[...out.ups.values()].reduce((a, b) => a + b, 0)} times, naps ${naps}`);
    assert.deepEqual(w.errors, []);
  } finally { await w.close(); }
}));
