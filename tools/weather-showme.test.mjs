// What a Show me does for its snow (engine/weather/above.js, lent.js): where too little lies a lot comes down at once, the companion plays in it, and then that snow is gone again, wherever it was. In the real runtime with the real snow.
//   node --test tools/weather-showme.test.mjs
import assert from 'node:assert/strict';
import { afterEach, test } from 'node:test';
import { designs, ids } from './lib/live.mjs';
import { snowballDesk } from './lib/snowball-desk.mjs';
import { ability } from '../engine/abilities.js';
import { possible } from '../engine/catalog.js';
import { hooks } from '../engine/hooks.js';
import { props } from '../engine/stage.js';
import { baseOf } from '../engine/travel.js';
import { FLOOR } from '../engine/world.js';
import { fightsBegun } from '../engine/abilities/snowballfight.js';
import { SNOW_WEATHER } from '../engine/weather/snow.js';

const SECOND = 1000, S = 4, TOP = 520, WINDOW = [200, 1400, TOP], { playing } = SNOW_WEATHER, PLAYED = { played: true, reason: null };
const SOON = 2 * SECOND;                                  // from when they are where they play until they do
const can = ids.filter(id => possible(designs[id], 'weather'));
let desk = null, start = 7e10;
const closes = async () => { const wrong = desk?.errors ?? []; await desk?.close(); desk = null; assert.deepEqual(wrong.map(String), []); };
afterEach(closes);

// A page on which no snow lies, with these standing there: on the window, or (`on`: 'floor') at the bottom of the screen, where none is to lie, with no window over it. `choice`: what somebody chose of the weather.
async function page(who, { on = 'w0:top', at = [760, 900], choice = { kind: 'off', bottom: false }, ...more } = {}) {
  await closes();
  desk = await snowballDesk(who, { windows: on === 'floor' ? [] : [WINDOW], snow: false, lies: null, start: start += 1e8, ...more });
  desk.choose(choice);
  await desk.until(() => who.every(id => desk.me(id).idle));
  who.forEach((id, i) => desk.world.place(id, on, at[i]));
  await desk.play(100);
}
function asks(id, options = {}) { const it = { answer: null }; desk.runtime.showMe.play(id, 'weather', options).then(answer => { it.answer = answer; }, error => { it.answer = error; }); return it; }
const { depthAt = () => 0, drawnAt = () => 0 } = {}, snow = () => hooks.weather ?? { depthAt, drawnAt };
const deep = me => (me.anchor ? snow().depthAt(baseOf(me.anchor), me.x) : 0), drawn = me => (me.anchor ? Math.max(...[-S, 0, S].map(off => snow().drawnAt(baseOf(me.anchor), me.x + off))) : 0);
const floorNow = () => Array.from({ length: 400 }, (_, k) => snow().depthAt?.(FLOOR, S * k + 2) ?? 0), windowNow = () => Array.from({ length: 296 }, (_, k) => desk.depth(WINDOW[0] + 8 + S * k));
const worst = list => Math.max(...list), median = list => [...list].sort((a, b) => a - b)[list.length >> 1];

// When somebody's own way with the snow begins (abilities are there once a page is): `own.me` is who does it then.
const own = { me: null }, ways = new Set();
function tellsOfOwn(id) {
  for (const way of (designs[id].moves?.weather ?? []).map(ability)) if (way?.snow && !ways.has(way)) {
    const was = way.snow;
    ways.add(way);
    way.snow = async function (g) { own.me = g.me; const did = await was.call(this, g); if (did === false) own.me = null; return did; };
  }
}
// Until these play (and `then` to the end): { waits: how long after the last of them stood where it does, all: since it was asked for, lies: how high the snow is drawn under the lowest of them then, answer }.
async function shows(id, options, { sees = () => {}, whole = true } = {}) {
  const all = [id, ...(options?.with ? [options.with] : [])].map(desk.me), fights = fightsBegun(), men = () => snow().snowmen?.().men.length ?? 0, had = men();
  tellsOfOwn(id); own.me = null;
  const it = asks(id, options), asked = desk.world.now, seen = { waits: null };
  let there = asked;
  for (const end = asked + 90 * SECOND; !it.answer && desk.world.now < end;) {
    await desk.world.frame(16);
    const now = desk.world.now, both = fightsBegun() > fights || men() > had;
    if (seen.waits === null && all.some(me => me.moving)) there = now;
    if (seen.waits === null && (both || own.me === all[0] || [...props].some(p => p.kind === 'snowball' && p.owner === all[0]))) {
      Object.assign(seen, { waits: now - there, all: now - asked, lies: Math.min(...(both ? all : all.slice(0, 1)).map(drawn)) });
      if (!whole) return seen;
    }
    sees(seen.waits !== null);
  }
  return Object.assign(seen, { answer: it.answer });
}

for (const [where, on] of [['on a window', 'w0:top'], ['at the bottom of the screen, where none is to lie', 'floor']]) test(`every companion that can plays in snow one sees, about two seconds after it was asked to at the latest, ${where}`, async t => {
  const waits = [], lies = [], without = [];
  for (const id of can) {
    await page([id], { on });
    const saw = await shows(id, {}, { whole: false });
    if (saw.waits === null || saw.all > SOON + 300 || saw.lies < playing.shows) without.push([id, saw]);
    else { waits.push(saw.all); lies.push(saw.lies); }
  }
  assert.deepEqual(without, []);
  t.diagnostic(`${can.length} companions: ${worst(waits)} ms at most until it plays, ${median(waits)} in the middle; the snow is ${Math.min(...lies).toFixed(2)} units high at least, ${median(lies).toFixed(2)} in the middle`);
});

test('a fight, a snowman of one\'s own and one that two build begin as soon, in snow for all of them, on a window and at the bottom where none is to lie', async () => {
  for (const on of ['w0:top', 'floor']) for (const [id, options] of [['clawd', { what: 'fight', with: 'bit' }], ['ghost', { what: 'fight', with: 'dog' }], ['ghost', { what: 'snowman' }], ['tux', { what: 'snowman' }], ['clawd', { what: 'snowman', with: 'bit' }], ['ghost', { with: 'cat' }]]) {
    await page([id, ...(options.with ? [options.with] : [])], { on });
    const why = `${on}: ${id}, ${JSON.stringify(options)}`, saw = await shows(id, options);
    assert.deepEqual(saw.answer, PLAYED, why);
    assert.ok(saw.waits <= SOON && saw.lies >= playing.shows, `${why}: ${saw.waits} ms, ${saw.lies} units`);
  }
});

test('two who are asked for a fight and stand far from each other at the bottom meet halfway', async () => {
  await page(['clawd', 'bit'], { on: 'floor', at: [60, 1540] });
  const saw = await shows('clawd', { what: 'fight', with: 'bit' }, { whole: false }), [a, b] = ['clawd', 'bit'].map(id => desk.me(id).x);
  assert.ok(saw.lies >= playing.shows, `${saw.lies} units`);
  assert.ok(Math.abs((a - 60) - (1540 - b)) < 200, `at ${a} and ${b}`);
});

test('two who stand at the bottom, where none is to lie, go up onto a window for a fight, where some may', async () => {
  await page(['clawd', 'bit'], { on: 'floor', at: [1100, 1300], windows: [[200, 800, TOP]] });
  const saw = await shows('clawd', { what: 'fight', with: 'bit' }, { whole: false });
  assert.deepEqual(['clawd', 'bit'].map(id => baseOf(desk.me(id).anchor).id), ['w0:top', 'w0:top']);
  assert.ok(saw.lies >= playing.shows && saw.waits <= SOON, `${saw.waits} ms, ${saw.lies} units`);
});

test('what it begins with a friend who stands in snow beside it, or who was named, has its snow until that is over', async () => {
  const { matchMedia } = globalThis;
  let together = 0;
  for (const calm of [false, true]) for (const named of [false, true]) for (const id of ['clawd', 'ghost', 'duck', 'midas']) {
    if (calm) globalThis.matchMedia = query => ({ matches: query.includes('reduced-motion'), addEventListener() {}, removeEventListener() {} });
    try {
      await page([id, 'bit'], { at: [700, 860], choice: { kind: 'snow', often: 'rarely', started: 1, balls: false } });
      for (let x = 800; x < 1000; x += S) hooks.weather.put({ id: 'w0:top', ownerId: 'w0', geom: () => desk.screen.surfaces[0] }, x, 2, Date.now());
      const begun = fightsBegun(), me = desk.me(id), near = () => { let sum = 0; for (let x = me.x - 60; x <= me.x + 60; x += S) sum += desk.depth(x) / 31; return sum; };
      let least = Infinity;
      const saw = await shows(id, named ? { with: 'bit' } : {}, { sees: () => { if (fightsBegun() > begun || snow().snowmen().men.some(man => man.site)) least = Math.min(least, near()); } });
      if (least < Infinity) together++;
      assert.deepEqual(saw.answer, PLAYED);
      assert.ok(least > playing.deep, `${id}, ${JSON.stringify({ calm, named })}: ${least} units around it`);
    } finally { globalThis.matchMedia = matchMedia; }
  }
  assert.ok(together > 8, `${together} did something together`);
});

test('those who need a longer stretch of it have one: it lies as far as they go', async () => {
  for (const id of ['dog', 'tux', 'dino', 'fox']) {
    const { wide } = designs[id].moves.weather.map(ability).find(way => way?.snow);
    await page([id], { on: 'floor' });
    await shows(id, {}, { whole: false });
    const me = desk.me(id);
    for (const part of [-0.7, 0.7]) assert.ok(snow().depthAt(FLOOR, me.x + part * wide * me.s) >= playing.deep, `${id}, ${part}`);
    assert.equal(snow().depthAt(FLOOR, me.x + 1.1 * wide * me.s), 0, `${id}: no farther`);
  }
});

test('what comes down is seen coming down, and lies there until the play is over; then it is gone, and nothing else at the bottom ever had any', async () => {
  for (const id of ['ghost', 'clawd', 'tux']) {
    await page([id], { on: 'floor' });
    const me = desk.me(id), wide = (designs[id].moves.weather ?? []).map(ability).find(way => way?.wide)?.wide ?? 0, far = Math.max(wide * me.s, SNOW_WEATHER.above.least * S / 2, SNOW_WEATHER.above.bodies * me.shape.bw * me.s / 2) + 2 * S, x = me.x;
    let last = 0, jumps = 0, least = Infinity, elsewhere = 0;
    const saw = await shows(id, {}, { sees: plays => {
      const now = floorNow();
      if (!plays) { jumps = Math.max(jumps, deep(me) - last); last = deep(me); }
      if (plays && id === 'ghost') least = Math.min(least, deep(me));
      elsewhere = Math.max(elsewhere, ...now.filter((_, k) => Math.abs(S * k + 2 - x) > far));
    } });
    assert.deepEqual(saw.answer, PLAYED, id);
    assert.ok(jumps > 0 && jumps < 0.4, `${id}: it grows by ${jumps} units from one frame to the next`);
    if (id === 'ghost') assert.ok(least >= playing.deep, `${id}: ${least} units while it plays`);
    assert.equal(elsewhere, 0, id);
    await desk.play(3 * SECOND);
    assert.equal(worst(floorNow()), 0, `${id}: all of it is gone`);
    assert.equal(snow().mayLie?.(FLOOR, x) ?? 0, 0, `${id}: and none may lie there`);
  }
});

test('it is gone as well where that is broken off: by another thing it is asked to do, as it only just comes down and in the middle of the play', async () => {
  for (const on of ['w0:top', 'floor']) for (const after of [500, 1800]) {
    await page(['ghost'], { on, choice: { kind: 'snow', often: 'rarely', started: 1, bottom: false } });
    const it = asks('ghost');
    await desk.play(after);
    assert.ok(deep(desk.me('ghost')) > 0.2, `${on}, ${after} ms: some lies there`);
    desk.runtime.commands.run(desk.me('ghost'), async () => {});
    await desk.until(() => it.answer, SECOND);
    await desk.play(3 * SECOND);
    // (On the window lies what the snowfall that came with it has brought in these few seconds.)
    if (on === 'floor') assert.equal(worst(floorNow()), 0, `${on}, ${after} ms`); else assert.ok(worst(windowNow()) < 0.2, `${on}, ${after} ms: ${worst(windowNow())}`);
  }
});

test('what lay there before lies there afterwards, and what falls meanwhile has come to lie there as if nobody had played', async () => {
  // (The second row: in the middle of a snowfall, as it grows.)
  for (const ago of [20 * SECOND, 60 * SECOND]) {
    const ends = [], begins = [];
    for (const played of [false, true]) {
      await page(['ghost'], { choice: { kind: 'snow', often: 'rarely', started: 1, bottom: true, balls: false } });
      desk.choose({ started: Date.now() - ago });
      await desk.play(200);
      const since = desk.world.now;
      begins.push(windowNow());
      if (played) assert.deepEqual((await shows('ghost', {})).answer, PLAYED);
      await desk.play(since + 12 * SECOND - desk.world.now);
      ends.push(windowNow());
    }
    assert.deepEqual(begins[1], begins[0], 'the same page twice');
    assert.ok(worst(ends[0].map((h, c) => h - begins[0][c])) > 0.05, 'more came to lie there meanwhile');
    const off = worst(ends[0].map((h, c) => Math.abs(h - ends[1][c])));
    assert.ok(off < 0.25, `${ago} ms: up to ${off} units more or less than without it`);
  }
});

test('where enough lies already it begins at once, and none is brought', async () => {
  for (const units of [1.2, 3]) for (const id of ['ghost', 'clawd', 'dog']) {
    await page([id], { lies: units, choice: { kind: 'snow', often: 'rarely', started: 1, balls: false } });
    await desk.lie();
    let came = false;
    const me = desk.me(id), high = deep(me), saw = await shows(id, {}, { whole: false, sees: () => { came ||= hooks.weather.comes({ me }); } });
    assert.ok(high >= playing.deep && saw.all < 0.7 * SECOND, `${id}, ${high} units: ${saw.all} ms`);
    assert.ok(!came && deep(me) <= high + 0.01, `${id}, ${high} units: ${deep(me)}`);
  }
});

test('a Show me saves nothing: what somebody chose for the weather is as it was, whichever play it is', async () => {
  for (const choice of [{ kind: 'off', bottom: false }, { kind: 'off', bottom: true }, { kind: 'snow', often: 'rarely', started: 1, bottom: false }]) for (const options of [{}, { what: 'snowman' }, { what: 'fight', with: 'bit' }]) {
    await page(['clawd', 'bit'], { choice });
    const had = desk.runtime.getOptions(), told = [];
    desk.runtime.on('change', change => { if (change.type === 'options') told.push(change); });
    assert.deepEqual((await shows('clawd', options)).answer, PLAYED);
    await desk.play(SECOND);
    assert.deepEqual([desk.runtime.getOptions(), told], [had, []], JSON.stringify([choice, options]));
  }
});

test('with less motion it doesn\'t come down, it lies there', async () => {
  const { matchMedia } = globalThis;
  globalThis.matchMedia = query => ({ matches: query.includes('reduced-motion'), addEventListener() {}, removeEventListener() {} });
  try {
    await page(['ghost'], { on: 'floor' });
    const it = asks('ghost');
    await desk.until(() => deep(desk.me('ghost')) > 0, SECOND);
    assert.ok(drawn(desk.me('ghost')) >= 1, 'all of it from the first frame on');
    await desk.until(() => it.answer);
    assert.deepEqual(it.answer, PLAYED);
    await desk.play(100);
    assert.equal(worst(floorNow()), 0);
  } finally { globalThis.matchMedia = matchMedia; }
});
