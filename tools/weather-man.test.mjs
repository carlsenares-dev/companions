// The snowman that companions build (engine/weather/building.js, snowman.js, manlook.js): who builds one, when and where, how that can end, how it stands on its
// window, melts and comes down, and what the person's snowball does to it. In the real runtime with the real snow, and with what a person or the page really does.
//   node --test tools/weather-man.test.mjs
import assert from 'node:assert/strict';
import { afterEach, test } from 'node:test';
import { snowballDesk } from './lib/snowball-desk.mjs';
import { leftOn } from './lib/left-on.mjs';
import { only } from './lib/snow-sizes.mjs';
import { designs, ids } from './lib/live.mjs';
import { env } from '../engine/core.js';
import { FLOOR as GROUND } from '../engine/world.js';
import { distanceFrom } from '../engine/clickable.js';
import { apart } from '../engine/color.js';
import { holdIdle } from '../engine/companion.js';
import { hooks } from '../engine/hooks.js';
import { baseOf } from '../engine/travel.js';
import { EMPTY } from '../engine/abilities/weapons.js';
import { SNOW_WEATHER } from '../engine/weather/snow.js';
import { shareOf } from '../engine/weather/field.js';
import { STAGES, ballsOf, dressFor, dressOf, manSquares, partSquares } from '../engine/weather/manlook.js';

const SECOND = 1000, MINUTE = 60 * SECOND, S = 4, TOP = 520;
const { snowman: own, building, playing, ball: { throws, gravity, tick }, melting, clearing } = SNOW_WEATHER;
const LATE = building.late;
building.late = 0;                                       // (each snowfall has a time of its own for it: here they all have the same)
const WINDOW = [200, 1400, TOP], OTHER = [20, 180, 200, 400];       // the one they build on, and one that is still there when that closes
const LEDGE = { id: 'w0:top', ownerId: 'w0', geom: () => desk.screen.surfaces.find(s => s.ownerId === 'w0') };
let desk = null, start = 1e10;
const closes = async () => { holdIdle(false); const wrong = desk?.errors ?? []; await desk?.close(); desk = null; assert.deepEqual(wrong.map(String), []); };
afterEach(closes);

// A desktop where these stand on the first window, and it has snowed for so long. (And enough lies everywhere.) `size`: of the snowmen they build, a big one for two and a small one for one alone if not said; null: any, by chance.
async function snowy(who, { at = [690, 910], snowed = building.first + 10 * SECOND, windows = [WINDOW, OTHER], later = 0, size = who.length > 1 ? 'big' : 'small', ...more } = {}) {
  await closes();
  only(...(size ? [size] : []));
  desk = await snowballDesk(who, { windows, snow: false, start: start += 1e8, ...more });
  await desk.until(() => who.every(id => desk.me(id).idle));
  who.forEach((id, i) => { if (at[i] !== undefined) desk.world.place(id, 'w0:top', at[i]); });
  if (later) desk.world.pass(later);
  desk.snows();
  await desk.until(() => hooks.weather);
  await desk.play(50);
  desk.world.pass(snowed);
  await desk.play(100);
  await desk.lie();
}
const men = () => hooks.weather?.snowmen() ?? { men: [], air: [], claimed: 0 }, man = () => men().men[0];
const idle = (...who) => who.every(id => desk.me(id).idle);
// How this one would build one now with these: a script, or null. asked: as in Show me.
const plan = (id, friend = null, asked = 'any') => hooks.weather.builds(desk.me(id), friend && desk.me(friend), asked);
// They begin, by the runtime's own ways.
function begins(id, friend = null, asked = 'any') {
  const script = plan(id, friend, asked);
  assert.ok(script, `${id} and ${friend} can build one`);
  desk.runtime.commands.run(desk.me(id), async g => { await script(g); });
}
async function builds(id, friend = null, asked = 'any') {
  const was = men().finished;
  begins(id, friend, asked);
  await desk.until(() => men().finished > was, 40 * SECOND);
  await desk.until(() => idle(...[id, friend].filter(Boolean)), 10 * SECOND);
  await desk.play(300);
  return man();
}
const whole = it => it.site === null && it.balls.length === ballsOf(it.look).length && dressOf(it.look).every(part => it.has.has(part));
// All the snow of a heap, what was trodden down in it as well; and how high it lies. (What is put into a print fills that up.)
const lies = heap => heap.h.reduce((sum, h, c) => sum + h + heap.trod[c], 0), high = heap => heap.h.reduce((sum, h) => sum + h, 0);
const holds = ({ snow }) => snow.reduce((sum, { units }) => sum + units, 0);
const near = (a, b, by = 1e-6) => Math.abs(a - b) <= by;

// ---------- building it ----------
test('two build one in about a quarter of a minute: from both sides each with its ball before it, the larger one first, one lifted on the other, a head, and its dress, held and put on, ending with the hat', async () => {
  await snowy(['clawd', 'bit']);
  const seen = [], see = word => { if (seen.at(-1) !== word && !seen.includes(word)) seen.push(word); }, from = desk.world.now, last = new Map();
  begins('clawd', 'bit');
  await desk.until(() => men().men.length);
  const it = man();
  while (it.site) {
    for (const one of it.site.rolling) {
      see(`rolls ${one.i}`);
      if (one.held) { see(`holds ${one.i}`); continue; }
      const was = last.get(one.i);
      last.set(one.i, { ...one });
      if (!one.front || !was) continue;
      // It touches whoever pushes it, goes one way only, and turns by as much as it goes.
      const dir = Math.sign(one.to - one.from), R = one.across / 2 * it.s;
      assert.ok((one.x - was.x) * dir >= 0, `ball ${one.i} goes back`);
      assert.ok(Math.abs(one.x - one.front() - dir * R) <= 1.5 * it.s || (one.x - one.front()) * dir < R, `ball ${one.i} is ${one.x - one.front()} before it`);
      assert.ok(near(Math.abs(one.angle - was.angle), Math.abs(one.x - was.x) / (was.across / 2 * it.s), 0.02), `ball ${one.i} turns by ${one.angle - was.angle} over ${one.x - was.x}`);
      assert.ok(one.across >= was.across);
    }
    if (it.n) see(`${it.n} there`);
    for (const { part } of it.site.things) see(part.replace(/^arm-?1$/, 'arm'));
    // What is held is in somebody's reach, never on its own way through the air.
    for (const { x, y } of it.site.things) assert.ok(['clawd', 'bit'].some(id => Math.hypot(x - desk.me(id).x, y - desk.me(id).y) < 30 * it.s), 'a thing far from both');
    // Nobody is in it, or on the other side.
    if (it.n) assert.ok(desk.me('clawd').x < it.x && desk.me('bit').x > it.x);
    await desk.world.frame();
    if (men().finished) break;
  }
  assert.deepEqual(seen, ['rolls 0', 'rolls 1', '1 there', 'holds 1', '2 there', 'coal', 'rolls 2', 'holds 2', '3 there', 'scarf', 'carrot', 'stick', 'hat']);
  const took = desk.world.now - from;
  assert.ok(took > 12 * SECOND && took < 18 * SECOND, `${took} ms`);
  assert.ok(whole(it) && men().men.length === 1);
  await desk.until(() => idle('clawd', 'bit'), 5 * SECOND);
  await desk.play(300);
  for (const id of ['clawd', 'bit']) assert.deepEqual(leftOn(desk.me(id)), [], id);
  assert.notEqual(it.look.scarf, it.look.cap);
});

test('one without a friend builds one alone, and so does one where nobody gets together: no scarf', async () => {
  for (const [who, options] of [[['bit'], {}], [['bit', 'clawd'], { gatherings: 'never' }]]) {
    await snowy(who, { at: [800, 1300], options, size: 'small' });
    const it = await builds('bit', who[1] ?? null);
    assert.ok(whole(it) && it.balls.length === 2);
    assert.deepEqual([it.look.scarf ?? null, partSquares(it.look, 'scarf')], [null, []]);
    assert.equal(it.who.length, 1);
    assert.deepEqual(leftOn(desk.me('bit')), []);
  }
});

// So close to the top of the screen that there is room for one of two balls, not of three.
const LOW = [200, 1400, 30 * S];
test('two build a small one together: the higher one its body, the other its head, which is pushed right; and both dress it, by turns, with a scarf and the hat last', async () => {
  assert.ok(LOW[2] >= building.sizes.small.high * S && LOW[2] < building.sizes.big.high * S);
  for (const pair of [['clawd', 'bit'], ['snail', 'zeus'], ['ghost', 'fox'], ['duck', 'cactus']]) {
    await snowy(pair, { windows: [LOW, OTHER], size: 'small' });
    const seen = [], see = word => { if (!seen.includes(word)) seen.push(word); }, from = desk.world.now, brings = new Map();
    begins(...pair);
    await desk.until(() => men().men.length);
    const it = man();
    while (it.site) {
      for (const one of it.site.rolling) { see(`${one.held ? 'holds' : 'rolls'} ${one.i}`); assert.ok(one.y - one.tall / 2 * it.s >= 0, `${pair}: a ball over the top of the screen, by ${one.tall / 2 * it.s - one.y}`); }
      if (it.n) see(`${it.n} there`);
      if (it.shift) see('beside its place');
      for (const { part, x } of it.site.things) { see(part); if (!brings.has(part)) brings.set(part, Math.sign(x - it.x)); }
      if (it.n) assert.ok(desk.me(pair[0]).x < it.x && desk.me(pair[1]).x > it.x, 'nobody is in it, or on the other side');
      await desk.world.frame();
    }
    const took = desk.world.now - from, order = [...seen];
    assert.deepEqual(order, ['rolls 0', 'rolls 1', '1 there', 'holds 1', 'coal', '2 there', 'beside its place', 'scarf', 'carrot', 'stick', 'hat'], pair.join());
    // (Each from its own side: the scarf and the arms by the one who rolled the body, the carrot and the hat by the other.)
    assert.ok(brings.get('scarf') === brings.get('stick') && brings.get('carrot') === brings.get('hat') && brings.get('scarf') === -brings.get('hat'), JSON.stringify([...brings]));
    assert.ok(took > 9 * SECOND && took < 17 * SECOND, `${pair}: ${took} ms`);
    assert.ok(whole(it) && it.balls.length === 2 && it.look.scarf && it.who.length === 2);
    await desk.until(() => idle(...pair), 5 * SECOND);
    await desk.play(300);
    for (const id of pair) assert.deepEqual(leftOn(desk.me(id)), [], id);
  }
});

// (Those whose front faces a way are mirrored on the right side.)
const facing = ids.filter(id => designs[id].body.faces);
test('everybody builds one with somebody, pushing its ball along the ground with nothing else in its hand: it stands, both are free, upright and beside it', async () => {
  const wrong = [];
  for (let i = 0; i < ids.length + 2 * facing.length; i += 2) {
    const k = (i - ids.length) >> 1, pair = i < ids.length ? [ids[i], ids[(i + 1) % ids.length]] : k % 2 ? ['clawd', facing[k]] : ['bit', facing[k]];
    await snowy(pair);
    const [left, right] = pair.map(desk.me), was = new Map();
    begins(...pair);
    while (!men().finished) {
      for (const me of [left, right]) {
        const pushes = man()?.site.rolling.some(one => one.front && one.across > 4 && (one.from < one.to) === (me === left));
        if (pushes && me.jump > 2.2 * me.s) wrong.push(`${me.design.id} is ${me.jump / me.s} up with its ball`);
        if (pushes && was.has(me) && Math.abs(me.x - was.get(me)) > 3.1 * me.s) wrong.push(`${me.design.id} leaps ${(me.x - was.get(me)) / me.s} with its ball`);
        if (pushes && me.design.body.arms?.grip && me.pose.grip !== EMPTY) wrong.push(`${me.design.id} carries its ${me.design.body.arms.grip} while it pushes`);
        if (pushes && me.design.body.faces && me.face !== (me === left ? 1 : -1)) wrong.push(`${me.design.id} pushes with its back`);
        if (pushes) was.set(me, me.x); else was.delete(me);
      }
      await desk.world.frame();
    }
    const it = man();
    await desk.until(() => idle(...pair), 10 * SECOND); await desk.play(300);
    for (const me of [left, right]) {
      const said = leftOn(me), off = Math.abs(me.x - it.x) - (me.shape.bw / 2 + ballsOf(it.look)[0].across / 2) * me.s;
      if (said.length) wrong.push(`${me.design.id}: ${said}`);
      if (off < 0) wrong.push(`${me.design.id} stands in it by ${off}`);
      const covers = ballsOf(it.look)[0].across / 2 - (me === left ? it.x - me.bbox.r : me.bbox.l - it.x) / it.s;
      if (covers > 1) wrong.push(`${me.design.id} covers ${covers} pixels of it`);
    }
    if (!(left.x < it.x && right.x > it.x)) wrong.push(`${pair} went over to the other side`);
    if (apart(it.look.scarf, it.look.cap) < 0.1) wrong.push(`${pair}: scarf and hat in ${it.look.scarf} and ${it.look.cap}`);
    if (!whole(it) || men().men.length !== 1 || it.balls.length !== 3) wrong.push(`${pair} left it like that`);
  }
  assert.deepEqual(wrong, []);
});

test('the snowman is as large as the smaller one of the two makes it', async () => {
  await snowy(['zeus', 'tux'], { at: [650, 930] });
  desk.runtime.setCompanion('zeus', { size: 2 }); desk.runtime.setCompanion('tux', { size: -2 });
  await desk.play(100);
  const it = await builds('zeus', 'tux');
  assert.deepEqual([it.s, desk.me('zeus').s > it.s], [desk.me('tux').s, true]);
});

// ---------- the snow in it ----------
test('what is in it is what was really taken: with it the snow is as much as before, no column gave more than one and a half, and broken off it comes back', async () => {
  // (It doesn't snow any more, and doesn't melt yet.)
  for (const until of [it => it.n === 0 && it.site.rolling.some(one => one.across > 9), it => it.n === 2, null]) {
    await snowy(['clawd', 'bit'], { snowed: 6 * MINUTE });
    begins('clawd', 'bit');
    await desk.until(() => men().men.length);
    const it = man(), all = lies(it.heap) + holds(it), was = Float64Array.from(it.heap.h, (h, c) => h + it.heap.trod[c]);
    const same = () => assert.ok(near(lies(it.heap) + holds(it), all, 1e-3), `${lies(it.heap) + holds(it)} of ${all}`);
    while (men().men.length && it.site && !until?.(it)) { same(); await desk.world.frame(); if (!until && men().finished) break; }
    const its = holds(it);
    assert.ok(its > 5, `${its} units`);
    was.forEach((h, c) => assert.ok(h - it.heap.h[c] - it.heap.trod[c] <= building.takes + 1e-3, `column ${c} gave ${h - it.heap.h[c] - it.heap.trod[c]}`));
    if (!until) { same(); continue; }
    const before = Float64Array.from(it.heap.h);
    desk.runtime.setOnScreen('bit', false);
    await desk.world.frame();
    assert.equal(men().men.length, 0);
    // (What a column can't hold is lost: then that one is full.)
    const back = high(it.heap) - before.reduce((sum, h) => sum + h, 0), full = it.heap.h.filter((h, c) => h > before[c] + 1e-3 && h > it.heap.cap[c] - 1e-3).length;
    assert.ok(back <= its + 1e-3 && back > 5 && (full || near(back, its, 0.05 * its)), `${back} of ${its} came back, ${full} columns are full`);

  }
});
test('on hills that go on settling all the while the same: none is lost or won while it is built, and what crumbles is all there again', async () => {
  for (const until of [null, it => it.n === 2]) {
    await snowy(['clawd', 'bit'], { snowed: 6 * MINUTE, lies: null });
    begins('clawd', 'bit');
    await desk.until(() => men().men.length);
    const it = man(), all = lies(it.heap) + holds(it), same = what => assert.ok(near(lies(it.heap) + holds(it), all, 1e-3), `${what}: ${lies(it.heap) + holds(it)} of ${all}`);
    assert.ok(new Set(it.heap.h.map(h => Math.round(4 * h))).size > 6, 'there are hills');
    while (it.site && !until?.(it)) { same('as it is built'); await desk.world.frame(); }
    assert.ok(holds(it) > 5, `${holds(it)} units`);
    if (!until) { same('built'); continue; }
    desk.runtime.setOnScreen('bit', false);
    await desk.play(3 * SECOND);
    assert.equal(men().men.length, 0);
    assert.ok(near(lies(it.heap), all, 1e-3), `${lies(it.heap)} of ${all} lie there again`);
  }
});

// ---------- when and where ----------
test('from its first moment on, once in a snowfall on the whole page, and only when it has begun', async () => {
  await snowy(['clawd', 'bit'], { snowed: building.first - 5 * SECOND, size: null });
  assert.equal(plan('clawd', 'bit', false), null);
  await desk.play(6 * SECOND);
  assert.ok(plan('clawd', 'bit', false));
  // Planned, but it never comes to that: it is still to be had.
  desk.runtime.commands.run(desk.me('clawd'), plan('clawd', 'bit', false));
  desk.runtime.setOnScreen('bit', false);
  await desk.play(3 * SECOND);
  assert.equal(men().claimed, 0);
  desk.runtime.setOnScreen('bit', true);
  await desk.until(() => desk.runtime.inspect.cast.includes(desk.me('bit')) && desk.me('bit').idle);
  desk.world.place('clawd', 'w0:top', 690); desk.world.place('bit', 'w0:top', 910);
  await desk.play(100);
  // Begun and broken off, it was the one of this snowfall.
  begins('clawd', 'bit', false);
  await desk.until(() => men().claimed === 1);
  desk.mouse.press({ x: desk.me('bit').x, y: desk.me('bit').bbox.b - 8 }); await desk.play(50); desk.mouse.up();
  await desk.play(3 * SECOND);
  assert.equal(men().men.length, 0);
  desk.world.place('clawd', 'w0:top', 690); desk.world.place('bit', 'w0:top', 910);
  // (Alone, where the page's pace for getting together has no say.)
  desk.runtime.setOptions({ gatherings: 'never' });
  await desk.play(100);
  assert.equal(plan('clawd', null, false), null, 'a second one in this snowfall');
  assert.ok(plan('clawd', null, true), 'but somebody who wants to see it does');
});

test('each snowfall has a time of its own for it, but whoever wants to see one has it from the first on', async () => {
  building.late = LATE;
  try {
    const waits = [];
    for (let k = 0; k < 5; k++) {
      await snowy(['clawd', 'bit'], { snowed: building.first - 2 * SECOND, later: k * 7 * SECOND });
      assert.equal(plan('clawd', 'bit', true), null);
      await desk.play(2 * SECOND);
      assert.ok(plan('clawd', 'bit', true));
      let more = 0;
      while (!plan('clawd', 'bit', false)) { desk.world.pass(SECOND); await desk.play(50); more++; assert.ok(more <= LATE / SECOND + 1, `${more} s later`); }
      waits.push(more);
    }
    assert.ok(Math.max(...waits) - Math.min(...waits) > 20, `${waits} s after the first moment`);
  } finally { building.late = 0; }
});

test('four windows with room, four snowfalls: one a snowfall, three at most', async () => {
  const windows = [[100, 700, 300, 420], [900, 1500, 300, 420], [100, 700, 700, 840], [900, 1500, 700, 840]];
  // (A big one would get a tiny one beside it: weather-beside.test.mjs.)
  await snowy(['clawd', 'bit'], { at: [310, 490], windows, size: 'small' });
  const goes = w => { const mid = (windows[w][0] + windows[w][1]) / 2; desk.world.place('clawd', `w${w}:top`, mid - 90); desk.world.place('bit', `w${w}:top`, mid + 90); };
  for (const [k, stands] of [[0, 1], [1, 2], [2, 3], [3, 3]]) {
    if (k) { desk.world.pass(6 * MINUTE); await desk.play(200); desk.mouse.to({ x: 5, y: 5 + k }); desk.snows(); await desk.play(100); desk.world.pass(building.first + 5 * SECOND); await desk.play(100); }
    // (One stands on the first window, there would be room for another one there, and on the page.)
    if (k === 1) { goes(0); await desk.play(100); assert.equal(plan('clawd', 'bit'), null, 'a second one on a window'); }
    for (const w of [k, (k + 1) % 4]) {
      goes(w); await desk.play(100);
      if (plan('clawd', 'bit', false)) await builds('clawd', 'bit', false);
      assert.equal(men().men.length, stands, `snowfall ${k}, window ${w}`);
    }
    assert.equal(men().claimed, stands);
  }
  assert.equal(new Set(men().men.map(({ heap }) => heap)).size, 3);
  // Not even when somebody wants to see it, nor on a window with one.
  for (const w of [0, 1, 2, 3]) { goes(w); await desk.play(100); assert.equal(plan('clawd', 'bit'), null, `window ${w}`); }
});

test('not where there is too little snow, no room beside, above or before them, one stands already, or a snowball lies', async () => {
  const no = async (why, more, change = () => {}, who = ['clawd', 'bit']) => { await snowy(who, more); await change(); await desk.play(100); assert.equal(plan(...who.slice(0, 2)), null, why); };
  await snowy(['clawd', 'bit']);
  assert.ok(plan('clawd', 'bit'), 'here they can');
  await no('too little snow', {}, () => { for (let x = 502; x < 1100; x += S) desk.take(x, desk.depth(x) - building.sizes.big.deep + 0.2); });
  await no('no way for the balls', { windows: [[690, 940, TOP], OTHER], at: [720, 905] });
  await no('the end of the edge', { windows: [[655, 1400, TOP], OTHER], at: [690, 780] });
  await no('no room above', { windows: [WINDOW, [200, 1400, 330, TOP - 20 * S]] });
  await no('somebody else between them', { at: [690, 910, 800] }, () => {}, ['clawd', 'bit', 'tux']);
  await no('somebody else on both sides', { at: [760, 850, 700, 910] }, () => {}, ['clawd', 'bit', 'tux', 'fox']);
  // A ball that the person has put down between them; and one that lies elsewhere doesn't matter.
  await snowy(['clawd', 'bit'], { at: [1200, 1350], snowed: 100 * SECOND });
  await desk.aBall(); await desk.grab();
  await desk.mouse.moves([{ x: 700, y: 300, ms: 400 }, { x: 700, y: TOP - 40, ms: 600 }]); await desk.play(300);
  desk.mouse.up(); desk.mouse.to({ x: 5, y: 5 });
  await desk.until(() => desk.one().state === 'lying');
  desk.world.pass(5 * SECOND); await desk.play(100);
  const { x, y, state } = desk.one();
  assert.ok(state === 'lying' && near(y, TOP, 10 * S));
  desk.world.place('clawd', 'w0:top', x - 110); desk.world.place('bit', 'w0:top', x + 110); await desk.play(100);
  assert.equal(plan('clawd', 'bit'), null, 'a snowball lies there');
  const off = x > 800 ? x - 400 : x + 400;
  desk.world.place('clawd', 'w0:top', off - 110); desk.world.place('bit', 'w0:top', off + 110); await desk.play(100);
  assert.ok(plan('clawd', 'bit'), 'a snowball lies somewhere else');
  // Looked at once more when it begins: by then the ball is there.
  const script = plan('clawd', 'bit');
  desk.world.place('clawd', 'w0:top', x - 110); desk.world.place('bit', 'w0:top', x + 110);
  desk.runtime.commands.run(desk.me('clawd'), async g => { await script(g); });
  await desk.play(2 * SECOND);
  assert.equal(men().claimed, 0);
});

test('where one is built and where it stands afterwards none of the snowballs that companions have ever lies', async () => {
  await snowy(['clawd', 'bit'], { snowed: building.first, alive: true, host: { idle: () => 0 } });
  // (Whoever has gone somewhere else meanwhile is brought back.)
  for (const [id, x] of [['clawd', 690], ['bit', 910]]) desk.world.place(id, 'w0:top', x);
  begins('clawd', 'bit');
  await desk.until(() => man()?.site?.rolling.some(one => one.across > 6), 20 * SECOND);
  while (man()?.site) { await desk.play(100); assert.equal(desk.ball(), null); }
  assert.ok(man(), 'it stands');
  for (const end = desk.world.now + 60 * SECOND; desk.world.now < end; await desk.play(100)) assert.ok((desk.ball()?.state ?? 'offered') === 'offered', desk.ball()?.state);
});

test('with those who may and want to: not at Still, not with "Plays in snow" off, and the weight of playing is shared evenly, but for one on its own', async () => {
  await snowy(['clawd', 'bit'], { size: null });
  const things = id => hooks.weather.things(desk.me(id)).map(([, share]) => share);
  assert.deepEqual(things('clawd'), Array(3).fill(playing.falling / 3));
  for (const [change, back] of [[{ activity: 'still' }, { activity: null }], [{ does: { weather: false } }, { does: {} }]]) {
    // (The friend can't: one builds one alone.)
    desk.runtime.setCompanion('bit', change); await desk.play(50);
    desk.world.place('bit', 'w0:top', 910); await desk.play(50);
    // (Nobody else would ever build this snowfall's one: it is the likelier of the two.)
    assert.deepEqual(things('clawd'), [playing.falling / 2, playing.falling / 2 * SNOW_WEATHER.up.eager]);
    desk.runtime.commands.run(desk.me('clawd'), hooks.weather.things(desk.me('clawd'))[1][2]);
    await desk.until(() => men().claimed);
    assert.deepEqual([man().who.length, man().site.gs.length], [1, 1]);
    desk.choose({ kind: 'off' }); await desk.play(12 * SECOND);
    await snowy(['clawd', 'bit'], { size: null });
    desk.runtime.setCompanion('bit', back);
  }
  // The page's pace: where getting together is rarer, the next one of two is not there yet in the next snowfall.
  await builds('clawd', 'bit');
  desk.choose({ kind: 'off' }); await desk.play(12 * SECOND);
  desk.snows(); await desk.play(100);
  desk.world.pass(Math.max(building.first, building.again) + 5 * SECOND); await desk.play(100);
  desk.world.place('clawd', 'w0:top', 690); desk.world.place('bit', 'w0:top', 910);
  desk.runtime.setOptions({ gatherings: 'rarely' }); await desk.play(100);
  assert.equal(plan('clawd', 'bit', false), null);
  assert.ok(plan('clawd', 'bit', true), 'who wants to see it doesn\'t wait for that');
  desk.runtime.setOptions({ gatherings: 'normal' }); await desk.play(100);
  assert.ok(plan('clawd', 'bit', false));
});

test('Show me: half of the time a snowman where one can be built, else what it was before', async () => {
  const seen = { man: 0, other: 0 };
  for (let k = 0; k < 14; k++) {
    await snowy(['clawd', 'bit'], { seed: `show ${k}` });
    desk.runtime.showMe.run('clawd', 'weather');
    await desk.play(2500);
    seen[men().claimed ? 'man' : 'other']++;
  }
  assert.ok(seen.man >= 3 && seen.other >= 3, JSON.stringify(seen));
  for (let k = 0; k < 5; k++) {
    await snowy(['clawd', 'bit'], { seed: `show ${k}`, snowed: building.first - 10 * SECOND });
    desk.runtime.showMe.run('clawd', 'weather');
    await desk.play(2500);
    assert.equal(men().claimed, 0, 'too early');
  }
});

// ---------- cut short ----------
const rolls = (it, i, fits = () => true) => it.site?.rolling.some(one => one.i === i && fits(one)), brings = (it, part) => it.site?.things.some(thing => thing.part === part);
const PHASES = {
  'they look at each other': () => true, 'the first ball begins': it => it.site.rolling.length > 0, 'both roll': it => it.site.rolling.length > 1,
  'they are large': it => it.site.rolling.some(one => one.across > 9), 'the first is there': it => it.n === 1, 'the second is lifted': it => rolls(it, 1, one => one.held),
  'the second is there': it => it.n === 2, 'a head is made': it => rolls(it, 2), 'the head is lifted': it => rolls(it, 2, one => one.held),
  'the head is on': it => it.n === 3, 'the head is pushed right': it => it.n === 3 && it.shift === 0, 'a coal is held': it => brings(it, 'coal'), 'the scarf is held': it => brings(it, 'scarf'),
  'the carrot is held': it => brings(it, 'carrot'), 'the stick is held': it => brings(it, 'stick'), 'the hat is held': it => brings(it, 'hat'), 'the hat is on': it => it.has.has('hat'),
};
const middle = id => { const { l, r, t, b } = desk.me(id).bbox; return { x: (l + r) / 2, y: (t + b) / 2 }; };
const CUTS = {
  async 'picked up'(a, b) { desk.mouse.press(middle(b)); await desk.play(20); desk.mouse.to({ x: desk.mouse.at.x + 20, y: desk.mouse.at.y - 60 }); await desk.play(200); },
  async clicked(a, b) { desk.mouse.press(middle(a)); await desk.play(20); desk.mouse.up(); await desk.play(40); },
  async 'sent off'(a, b) { desk.runtime.setOnScreen(b, false); await desk.play(40); },
  async 'a duel'(a, b) { desk.runtime.commands.startDuel(desk.me(a), desk.me(b)); await desk.play(40); },
  async 'the window closed'() { desk.let([[], OTHER]); await desk.play(40); },
  async 'the window moved'() { desk.let([[230, 1430, TOP - 40], OTHER]); await desk.play(40); },
  async 'the snow off'() { desk.choose({ kind: 'off' }); await desk.play(40); },
};
const BODIES = [['clawd', 'bit'], ['ghost', 'snail'], ['docker', 'fox'], ['slonik', 'clippy'], ['jellyfish', 'cactus'], ['spark', 'zeus'], ['frog', 'cursor'], ['voxel', 'snowman']];
BODIES.forEach((pair, k) => test(`cut short at each border between two parts, by what a person or the page does: ${pair.join(' and ')}`, async () => {
  for (const [p, [phase, isThere]] of Object.entries(PHASES).entries()) {
    const [cut, does] = Object.entries(CUTS)[(3 * k + p) % 7], why = `${phase}, ${cut}`;
    await snowy(pair);
    begins(...pair);
    await desk.until(() => men().men.length);
    await desk.until(() => isThere(man()), 20 * SECOND);
    const it = man(), stands = it.n === 3, { claimed } = men();
    await does(...pair);
    assert.equal(it.site, null, why);
    if (!stands) assert.deepEqual([men().men.length, men().finished], [0, 0], why);
    else if (cut !== 'the snow off') assert.ok(men().finished === 1 && whole(it), `${why}: a whole one stands`);
    if (cut === 'the window closed') await desk.play(2 * SECOND);
    if (cut === 'the window closed' && stands) assert.equal(men().men.length, 0, why);
    desk.mouse.up();
    // Whoever is still there is free then, and nothing of it is left on them.
    const there = () => pair.filter(id => desk.runtime.inspect.cast.includes(desk.me(id)) && !desk.me(id).atHome);
    // (A duel goes on, and whoever has lost it goes somewhere else first.)
    await desk.until(() => idle(...there()) && there().every(id => !desk.me(id).moving && (cut !== 'a duel' || !leftOn(desk.me(id)).length)), 90 * SECOND);
    if (cut !== 'a duel') await desk.play(300);
    for (const id of there()) if (cut !== 'sent off' || id === pair[0]) assert.deepEqual(leftOn(desk.me(id)), [], `${why}: ${id}`);
    assert.equal(men().claimed, claimed);
    if (stands && cut === 'the window moved') assert.deepEqual([man() === it, near(it.heap.y, TOP - 40)], [true, true], why);
  }
}));

// (Nobody else's end sees to one alone: it has to put everything back itself.)
for (const id of ['clawd', 'docker', 'slonik']) test(`one alone, cut short at each border between two parts: ${id}`, async () => {
  const phases = Object.entries({ ...PHASES, 'a head is made': it => rolls(it, 1), 'the head is lifted': it => rolls(it, 1, one => one.held), 'the head is on': it => it.n === 2 })
    .filter(([phase]) => !['both roll', 'the second is lifted', 'the second is there', 'the head is pushed right', 'the scarf is held'].includes(phase));
  for (const [phase, isThere] of phases) for (const cut of ['the window moved', 'the snow off', 'picked up']) {
    const why = `${phase}, ${cut}`;
    await snowy([id], { at: [800] });
    begins(id);
    await desk.until(() => men().men.length);
    await desk.until(() => isThere(man()), 20 * SECOND);
    const it = man(), stands = it.n === 2;
    await CUTS[cut](id, id);
    assert.equal(it.site, null, why);
    if (cut !== 'the snow off') assert.equal(men().men.length, stands ? 1 : 0, why);
    desk.mouse.up();
    await desk.until(() => idle(id) && !desk.me(id).moving, 30 * SECOND);
    await desk.play(300);
    const { pose: { armL, armR, eyes } } = desk.me(id);
    assert.deepEqual([leftOn(desk.me(id)), armL, armR, eyes], [[], 'side', 'side', 'center'], why);
  }
});

// Not only between two parts: any frame can be the last one. (A frame here and there over all of it, each cut in another way.)
for (const [who, size, window = WINDOW] of [[['clawd'], 'small'], [['clawd', 'bit'], 'big'], [['clawd', 'bit'], 'small', LOW], [['chrome'], 'big'], [['fox'], 'big'], [['bit'], 'tiny'], [['ghost'], 'tiny'], [['zeus', 'chrome'], 'tiny'], [['jellyfish', 'snail'], 'tiny']]) test(`cut short at any frame leaves nothing: a ${size} one of ${who.join(' and ')}`, async () => {
  const page = { at: who.length > 1 ? [690, 910] : [800], windows: [window, OTHER], size };
  await snowy(who, page);
  const from = desk.world.now;
  await builds(...who);
  const takes = desk.world.now - from, cuts = Object.entries(CUTS).filter(([cut]) => who.length > 1 || !['a duel', 'sent off'].includes(cut)), N = 26;
  for (let k = 0; k < N; k++) {
    // (Never the same phase of a movement twice: the steps between them are no round number of frames.)
    const after = takes * (k + 0.37) / N, [cut, does] = cuts[k % cuts.length], why = `${Math.round(after)} ms, ${cut}`;
    await snowy(who, page);
    begins(...who);
    await desk.world.play(after, 1000 / 60);
    const it = man(), stood = !!it && it.n === ballsOf(it.look).length;
    await does(...(who.length > 1 ? who : [who[0], who[0]]));
    // Of the snowman: no site, nothing held, nothing beside its place; it stands whole, or isn't there.
    if (it) {
      assert.equal(it.site, null, why);
      if (men().men.includes(it)) assert.ok(stood && (cut === 'the snow off' || whole(it)) && it.shift === 0, `${why}: half a snowman stands`);
      else assert.ok(!stood || cut === 'the window closed' || cut === 'the snow off', `${why}: a whole one is gone`);
    }
    assert.ok(men().men.every(one => !one.site), why);
    if (cut === 'the window closed') await desk.play(2 * SECOND);
    desk.mouse.up();
    const there = () => who.filter(id => desk.runtime.inspect.cast.includes(desk.me(id)) && !desk.me(id).atHome);
    await desk.until(() => idle(...there()) && there().every(id => !desk.me(id).moving && (cut !== 'a duel' || !leftOn(desk.me(id)).length)), 90 * SECOND);
    if (cut !== 'a duel') await desk.play(300);
    // Of them: free, upright, in their own shape, nothing in a hand, their eyes their own again.
    for (const id of there()) if (cut !== 'sent off' || id === who[0]) {
      const me = desk.me(id), { pose: { armL, armR, eyes } } = me;
      assert.deepEqual([leftOn(me), armL, armR, eyes, me.view], [[], 'side', 'side', 'center', 'front'], `${why}: ${id}`);
      await desk.until(() => me.shape.bw === me.shapes.normal.bw && me.shape.bh === me.shapes.normal.bh && me.shape.leg === me.shapes.normal.leg, 2 * SECOND);
    }
    // Whatever was in the air has come down, and it is quiet: nothing of it asks for frames.
    await desk.until(() => men().air.length === 0, 10 * SECOND);
    await desk.play(own.looks + 500);
    assert.ok(men().men.every(one => one.clears !== null || one.sinks !== null || (!one.landed && !one.watches && one.shift === 0)), `${why}: it still moves`);
  }
});

test('over before it began: one or both are gone in the frame in which it would have', async () => {
  for (const off of [['clawd'], ['bit'], ['clawd', 'bit']]) for (const waits of [0, 1, 2]) {
    await snowy(['clawd', 'bit']);
    begins('clawd', 'bit');
    for (let k = 0; k < waits; k++) await desk.world.frame();
    for (const id of off) desk.runtime.setOnScreen(id, false);
    await desk.play(4 * SECOND);
    assert.equal(men().men.length, 0, `${off} after ${waits}`);
    for (const id of ['clawd', 'bit']) if (!off.includes(id)) assert.deepEqual(leftOn(desk.me(id)), []);
  }
});

test('its site is over with its script, also of one alone whose turn goes on, and ending it again changes nothing', async () => {
  await snowy(['bit'], { at: [800] });
  const script = plan('bit');
  let ended = false;
  desk.runtime.commands.run(desk.me('bit'), async g => { await script(g); ended = true; assert.equal(man().site, null); });
  await desk.until(() => man()?.has.has('hat'), 30 * SECOND);
  await desk.until(() => ended, 10 * SECOND);
  assert.deepEqual([men().finished, men().men.length], [1, 1]);
  // Hit while it is built by a ball and by whoever is hit in the same moment: broken off once, its snow given back once.
  await snowy(['clawd', 'bit'], { snowed: 6 * MINUTE });
  begins('clawd', 'bit');
  await desk.until(() => man()?.n === 2, 20 * SECOND);
  const it = man(), before = lies(it.heap) + holds(it);
  desk.runtime.setOnScreen('bit', false); desk.runtime.setOnScreen('clawd', false); desk.choose({ balls: false });
  await desk.play(100);
  assert.equal(men().men.length, 0);
  assert.ok(lies(it.heap) <= before + 1e-3, 'not more snow than there was');
});

test('its window moves while they are still on their way to the place for it: they stay on that edge, each where it is on it by then', async () => {
  for (const [x, y] of [[0, 25], [0, -12], [12, 0], [-40, 60]]) {
    const who = ['clawd', 'bit'];
    await snowy(who, { snowed: 6 * MINUTE, at: [500, 1100] });
    const all = who.map(desk.me);
    begins(...who);
    await desk.until(() => all.some(me => me.along), 5 * SECOND);
    for (let k = 0; k < 9; k++) await desk.world.frame();
    assert.ok(all.some(me => me.along), 'one of them walks there');
    const walks = all.filter(me => me.along), were = walks.map(me => me.x);
    desk.let([[200 + x, 1400 + x, TOP + y], OTHER]);
    for (let k = 0; k < 6; k++) { await desk.world.frame(); for (const me of walks) assert.ok(near(me.y, TOP + y, 0.5), `${me.design.id}, moved by ${x},${y}: ${me.y - TOP - y} px off the edge in frame ${k}`); }
    walks.forEach((me, i) => assert.ok(near(me.x, were[i] + x, 6 * me.s), `${me.design.id}, moved by ${x},${y}: ${me.x - were[i] - x} px along the edge`));
    await desk.until(() => all.every(me => me.anchor && !me.moving), 60 * SECOND);
    for (const me of all) assert.ok(near(me.y, TOP + y, 0.5) && baseOf(me.anchor).ownerId === 'w0', `${me.design.id}, moved by ${x},${y}: on ${baseOf(me.anchor).id} at ${me.y}`);
  }
});

// ---------- how it stands ----------
// One that two have built, with the two of them somewhere else.
async function stood({ who = ['clawd', 'bit'], away = true, ...more } = {}) {
  await snowy(who, more);
  const it = await builds(...who);
  if (away) who.forEach((id, i) => desk.world.place(id, 'w1:top', 60 + 80 * i));
  await desk.play(200);
  return it;
}
test('it goes along with its window and wobbles once for each time that is moved', async () => {
  const it = await stood(), { x, y } = it, wobbles = [];
  const drags = async (from, to) => { for (let k = 1; k <= 20; k++) { desk.let([[200 + from + (to - from) * k / 20, 1400 + from + (to - from) * k / 20, TOP], OTHER]); await desk.world.frame(); if (it.wobble && it.wobble !== wobbles.at(-1)) wobbles.push(it.wobble); assert.ok(near(it.x - x, from + (to - from) * k / 20, 1.01), `${it.x - x} with ${from + (to - from) * k / 20}`); } };
  await drags(0, 60);
  assert.equal(wobbles.length, 1);
  assert.equal(desk.weather.level(), 'active');
  await desk.play(own.wobbles + 700);
  assert.equal(it.wobble, null);
  await drags(60, -40);
  assert.equal(wobbles.length, 2);
  desk.let([[160, 1360, TOP + 30], OTHER]); await desk.play(100);
  assert.ok(near(it.y - y, 30, 2 * S) && near(it.x - x, -40, 1.01) && men().men.length === 1);
  // Another window that moves is none of its business.
  await desk.play(3 * SECOND);
  desk.let([[160, 1360, TOP + 30], [60, 220, 200, 400]]); await desk.play(50);
  assert.equal(it.wobble, null);
});

test('covered it isn\'t drawn and stays, and is there again when what covers it is gone', async () => {
  const it = await stood();
  for (const over of [[700, 900, 400, 600], [it.x - 10, it.x + 10, TOP - 30 * S, TOP - 8 * S]]) {
    assert.equal(it.shown, true);
    desk.let([WINDOW, OTHER, over]); await desk.play(100);
    assert.deepEqual([it.shown, men().men.length], [false, 1], `${over}`);
    desk.let([WINDOW, OTHER, []]); await desk.play(100);
  }
  assert.deepEqual([it.shown, whole(it)], [true, true]);
  // It stands as high as before, whatever covered its foot for a while.
  it.units = 2; await desk.play(50);
  const { y } = it;
  assert.ok(it.units > 0);
  desk.let([WINDOW, OTHER, [700, 900, 400, 600]]); await desk.play(300);
  desk.let([WINDOW, OTHER, []]); await desk.play(100);
  assert.deepEqual([it.shown, it.y], [true, y]);
  // One beside it, or one behind the window, hides nothing.
  desk.let([WINDOW, OTHER, [it.x + 60, it.x + 300, 300, 600]]); await desk.play(100);
  assert.equal(it.shown, true);
});

test('the window made narrower: it stands as long as there is edge under all of its foot, then it comes down', async () => {
  for (const side of ['left', 'right']) {
    const it = await stood(), half = it.balls[0].across / 2 * it.s, to = d => (side === 'left' ? [it.x - d, 1400, TOP] : [200, it.x + d, TOP]);
    desk.let([to(half + 6), OTHER]); await desk.play(300);
    assert.deepEqual([men().men.length, it.shown], [1, true], side);
    desk.let([to(half - 6), OTHER]); await desk.play(50);
    assert.equal(men().men.length, 0, side);
    assert.ok(men().air.length >= 3, side);
    await desk.play(10 * SECOND);
    assert.equal(men().air.length, 0);
  }
});

test('its window closed, it hangs a moment, then its balls come down one after the other and the hat last, and their snow lies there', async () => {
  const it = await stood({ snowed: 6 * MINUTE }), its = holds(it);
  desk.let([[], OTHER]); await desk.play(100);
  assert.deepEqual([men().men.length, it.shown, desk.weather.level()], [1, true, 'active']);
  await desk.until(() => !men().men.length, 3 * SECOND);
  const air = [...men().air], down = [];
  assert.deepEqual(air.map(one => !!one.hat), [false, false, false, true]);
  assert.ok(near(air.reduce((sum, { snow }) => sum + (snow?.units ?? 0), 0), its, 1e-6));
  while (men().air.length) { await desk.world.frame(); for (const one of air) if (!down.includes(one) && (!men().air.includes(one) || one.lies)) down.push(one); assert.equal(men().air.length ? desk.weather.level() : 'active', 'active'); }
  assert.deepEqual(down, air);
  // A gap, or a page where nothing moves by itself: just gone from there.
  for (const how of ['gap', 'still']) {
    await stood();
    if (how === 'still') holdIdle(true);
    desk.let([[], OTHER]); await desk.world.frame(); if (how === 'gap') desk.world.pass(4 * SECOND);
    await desk.play(3 * SECOND);
    // (After a gap its snow is kept, as all of it is, for when the window comes back.)
    assert.deepEqual([men().men.some(one => one.shown), men().air.length], [false, 0], how);
    holdIdle(false);
  }
});

test('all windows put away and back: it is back with its own; the same window opened anew has none', async () => {
  const it = await stood();
  desk.let([[], []]); await desk.play(20 * SECOND);
  assert.deepEqual([men().men.length, it.shown], [1, false]);
  desk.let([[300, 1500, 600], OTHER]); await desk.play(100);
  assert.deepEqual([man() === it, it.shown, it.heap.y], [true, true, 600]);
  await desk.play(2 * SECOND);                             // (one gone while the others only just come back is put away again)
  desk.let([[], OTHER]); await desk.play(12 * SECOND);
  assert.equal(men().men.length, 0);
  desk.let([[300, 1500, 600], OTHER]); await desk.play(500);
  assert.equal(men().men.length, 0);
});

test('its window comes back small, out of the strip at the side of the screen, and grows to its size: it is there again as soon as there is edge under it', async () => {
  const it = await stood(), { x, y } = it;
  desk.let([[], []]); await desk.play(5 * SECOND);
  for (let k = 0; k <= 30; k++) { const part = k / 30; desk.let([[200 * part, 268 + (1400 - 268) * part, 500 + (TOP - 500) * part].map(Math.round), OTHER]); await desk.world.frame(); assert.ok(man() === it && !it.wobble, `frame ${k}`); }
  await desk.play(SECOND);
  assert.deepEqual([man() === it, it.shown, men().air.length], [true, true, 0]);
  assert.ok(near(it.x, x, 1.01) && near(it.y, y, 2 * S));
  // It shows as well when the window then has the very size and place it was seen in before.
  desk.let([[], []]); await desk.play(5 * SECOND);
  for (const part of [1, 0.3, 1]) { desk.let([[200 * part, 268 + (1400 - 268) * part, 500 + (TOP - 500) * part].map(Math.round), OTHER]); await desk.play(100); }
  await desk.play(SECOND);
  assert.deepEqual([man() === it, it.shown], [true, true]);
  // But one that stays small has no place for it.
  desk.let([[], []]); await desk.play(5 * SECOND);
  desk.let([[0, 268, 500], OTHER]); await desk.play(2 * SECOND);
  assert.equal(men().men.length, 0);
});

test('switched off it is gone when the snow is, and doesn\'t come back; another size of the page or of everybody, and it is gone at once', async () => {
  const it = await stood(), stages = new Set(), from = desk.world.now;
  desk.choose({ kind: 'off' });
  while (men().men.length) { await desk.world.frame(); stages.add(it.stage); assert.ok(!men().men.length || !desk.weather.over()); }
  assert.ok(near(desk.world.now - from, clearing.heaps, 1.5 * SECOND), `${desk.world.now - from} ms`);
  assert.ok(stages.size >= STAGES - 1);
  await desk.play(2 * SECOND);
  desk.snows(); await desk.play(500);
  assert.equal(men().men.length, 0);
  // Switched on again while it goes, it goes on going.
  const next = await stood();
  desk.choose({ kind: 'off' }); await desk.play(3 * SECOND);
  desk.snows(); await desk.play(200);
  assert.ok(next.stage > 0);
  await desk.play(clearing.heaps);
  assert.equal(men().men.length, 0);
  await stood();
  desk.runtime.setOptions({ size: 6 }); await desk.world.frame(); await desk.world.frame();
  assert.deepEqual([men().men.length, men().air.length], [0, 0]);
});

test('at the bottom of the screen its building ends when snow may no longer lie there, and what was built of it is gone', async () => {
  await snowy(['clawd', 'bit'], { at: [], windows: [OTHER] });
  desk.world.place('clawd', 'floor', 690); desk.world.place('bit', 'floor', 910);
  begins('clawd', 'bit');
  await desk.until(() => man()?.n >= 1, 20 * SECOND);
  desk.choose({ bottom: false });
  await desk.play(300);
  assert.deepEqual([men().men.length, men().finished], [0, 0]);
  await desk.until(() => idle('clawd', 'bit'), 5 * SECOND);
  for (const id of ['clawd', 'bit']) assert.deepEqual(leftOn(desk.me(id)), [], id);
});

test('Stop snow melts a standing snowman and ends a snowman that is still being built', async () => {
  const it = await stood();
  assert.equal(desk.runtime.commands.stopSnow(), true);
  await desk.play(3 * SECOND);
  assert.ok(it.stage > 0);
  await desk.play(clearing.heaps - 2 * SECOND);
  assert.equal(men().men.length, 0);
  assert.equal(desk.runtime.getOptions().weather.kind, 'snow');

  await snowy(['clawd', 'bit']);
  begins('clawd', 'bit');
  await desk.until(() => man()?.site && man().n >= 1, 20 * SECOND);
  assert.equal(desk.runtime.commands.stopSnow(), true);
  await desk.play(SECOND);
  assert.equal(men().men.length, 0);
});

test('snow at the bottom of the screen switched off, a snowman there melts with it; on again before that is over, what is left of it stands', async () => {
  await snowy(['clawd', 'bit'], { at: [], windows: [OTHER] });
  desk.world.place('clawd', 'floor', 690); desk.world.place('bit', 'floor', 910);
  const it = await builds('clawd', 'bit');
  desk.choose({ bottom: false }); await desk.play(4 * SECOND);
  const { stage } = it;
  assert.ok(stage > 0 && stage < STAGES - 1, `stage ${stage}`);
  desk.choose({ bottom: true }); await desk.play(20 * SECOND);
  assert.deepEqual([men().men.length, it.stage], [1, stage]);
  desk.choose({ bottom: false }); await desk.play(clearing.heaps + SECOND);
  assert.equal(men().men.length, 0);
});

test('new snow comes up around it and doesn\'t lift it; and where its snow is gone it begins to melt, unless it snows', async () => {
  const it = await stood({ snowed: 190 * SECOND }), under = () => { for (let x = it.x - 30 * S; x <= it.x + 30 * S; x += S) desk.take(x, 9); };
  under(); await desk.play(300);
  assert.equal(it.units, 0, 'it sinks with what is under it');
  assert.equal(it.on.thaws, null, 'it snows');
  await desk.world.play(80 * SECOND, 250);
  let lies = 0;
  for (let k = -10; k <= 10; k++) lies += desk.depth(it.x + k * S) / 21;
  assert.ok(lies > 0.25, `${lies} units around it`); assert.equal(it.units, 0);
  await desk.world.play(6 * MINUTE, 250);
  assert.equal(it.on.thaws, null, 'there is snow under it');
  under(); await desk.play(300);
  assert.ok(it.on.thaws !== null);
});

test('it melts from when the snow under it does, in twenty minutes and eight pictures down to the hat, and never back', async () => {
  const it = await stood(), stages = [], from = desk.world.now;
  let begun = null;
  while (men().men.length) {
    await desk.world.play(5 * SECOND, SECOND);
    if (begun === null && it.on.thaws) { begun = it.on.thaws; assert.ok(desk.depth(it.x) > 1, `${desk.depth(it.x)} units still lie there`); }
    if (men().men.length && stages.at(-1) !== it.stage) { assert.ok(it.stage === (stages.at(-1) ?? -1) + 1); stages.push(it.stage); }
    assert.ok(desk.world.now - from < 3 * 60 * MINUTE);
  }
  assert.deepEqual(stages, [...Array(STAGES).keys()]);
  assert.ok(begun - (Date.now() - (desk.world.now - from)) > melting.lies - 6 * MINUTE, 'not before that');
  assert.ok(near(Date.now() - begun, own.melts * STAGES / (STAGES - 1), 10 * SECOND) || near(Date.now() - begun, own.melts, 10 * SECOND), `${(Date.now() - begun) / MINUTE} minutes`);
});

test('a thaw and then a new shower: it goes on melting, step by step the same as in one gap; and hours away it is gone', async () => {
  const at = {};
  for (const how of ['stepped', 'gap']) {
    const it = await stood(), goes = async ms => { if (how === 'gap') { desk.world.pass(ms); await desk.play(50); } else await desk.world.play(ms, SECOND); };
    const began = Date.now();
    await goes(melting.lies + 6 * MINUTE);
    const before = it.stage;
    desk.snows();
    await goes(8 * MINUTE);
    at[how] = [before, it.stage, Math.round((it.on.thaws - began) / 10 / SECOND)];
    assert.ok(it.stage > before && before > 0, `${how}: ${at[how]}`);
    // The clock set back changes nothing of it.
    const was = it.stage, now = Date.now;
    Date.now = () => now() - 30 * MINUTE;
    await desk.play(200);
    assert.equal(it.stage, was);
    Date.now = now;
    desk.world.pass(5 * 60 * MINUTE); await desk.play(100);
    assert.deepEqual([men().men.length, men().air.length], [0, 0]);
  }
  assert.deepEqual(at.gap.slice(0, 2), at.stepped.slice(0, 2));
  assert.ok(near(at.gap[2], at.stepped[2], 1), JSON.stringify(at));
});

test('a snowman nobody can see melts too, and one on a window that is away', async () => {
  const it = await stood();
  desk.let([[], []]); await desk.play(100);
  desk.world.pass(melting.lies + 12 * MINUTE); await desk.play(100);
  desk.let([WINDOW, OTHER]); await desk.play(100);
  assert.ok(it.stage > 0 && man() === it && it.shown);
});

test('standing and melting it asks for nothing, and its picture is made once and then only when it changes', async () => {
  const it = await stood();
  await desk.world.play(6 * MINUTE, SECOND);
  await desk.play(20 * SECOND);
  const pictures = men().pictures;
  for (let k = 0; k < 200; k++) { await desk.world.frame(); assert.equal(desk.weather.level(), 'still'); }
  assert.equal(men().pictures, pictures);
  let last = it.stage;
  while (men().men.length) {
    const was = men().pictures;
    await desk.world.play(10 * SECOND, SECOND);
    if (!men().men.length) break;
    assert.equal(desk.weather.level(), 'still');
    // (Its face is a picture of its own.)
    const made = men().pictures - was, steps = it.stage - last;
    assert.ok(made >= steps && made <= 2 * steps, `stage ${it.stage}: ${made} pictures`);
    last = it.stage;
  }
});

test('once in a snowfall it winks, with one eye and for a moment, when nobody is near and flakes fall; and asks for no frame for it', async () => {
  const it = await stood({ snowed: 190 * SECOND });
  let winks = 0, was = null;
  const looks = async ms => { for (const end = desk.world.now + ms; desk.world.now < end;) { await desk.world.frame(33); if (it.winks !== null && was === null) { winks++; assert.equal(desk.weather.level(), 'drift'); } was = it.winks; } };
  await looks(40 * SECOND);
  assert.equal(winks, 0, 'not in its first minute');
  await looks(50 * SECOND);
  assert.equal(winks, 1);
  assert.equal(it.winks, null);
  // In the next snowfall somebody stands beside it.
  await desk.world.play(6 * MINUTE, 250);
  desk.world.place('bit', 'w0:top', it.x + 80);
  desk.mouse.to({ x: 5, y: 9 }); desk.snows();
  await looks(30 * SECOND);
  assert.equal(winks, 1, 'somebody is near');
  desk.world.place('bit', 'w1:top', 100);
  await looks(5 * SECOND);
  assert.equal(winks, 2);
  // (The picture of that eye belongs to the ones it was made with.)
  assert.ok(it.wink);
  it.on.thaws = Date.now() - SECOND;
  await desk.play(6 * SECOND);
  assert.deepEqual([it.stage, it.wink], [1, null]);
});

// ---------- the person's snowball ----------
// A ball in the hand. (The first one of a snowfall lies there; there is a next one in the next.)
async function inHand() {
  const every = desk.every;
  desk.every = 100;
  if (desk.ball()?.state !== 'lying') { if (men().men.length && Date.now() - 0) { await desk.play(6 * MINUTE); desk.mouse.to({ x: 5, y: 9 }); desk.snows(); } await desk.aBall(); }
  desk.every = every;
  await desk.grab();
}
// Thrown so that it comes past a point, from `far` pixels to the left of that (the right: dir -1), so large, and until it's at the point or gone.
async function throwsAt(x, y, r, { dir = 1, far = 360, falls = 90, before = () => {} } = {}) {
  const high = y - falls, went = dir * far / Math.sqrt(2 * falls / (gravity * env.S)) * throws.over / 1000, from = x - dir * far - went;
  await desk.mouse.moves([{ x: desk.mouse.at.x, y: 160, ms: 160 }, { x: from, y: 160, ms: 400 }, { x: from, y: high, ms: 240 }]);
  await desk.play(160);
  desk.ball().r = r;
  await before();
  await desk.mouse.moves([{ x: from + went, y: high, ms: throws.over }]);
  desk.mouse.up();
}
const flying = () => desk.ball()?.state === 'flying' || desk.ball()?.state === 'rolling';
const upper = it => [it.x, it.y - 14 * it.s];

test('a small one bursts on it: snow stays on it, it wobbles and the hat jumps', async () => {
  const it = await stood();
  await inHand();
  await throwsAt(...upper(it), 4);
  await desk.until(() => !flying());
  assert.ok(it.wobble && it.hop && it.snowed.length > 5 && whole(it) && !it.headless);
  const squares = manSquares(it.look, 0, { n: 3, has: () => true }), on = new Set(squares.map(([c, r]) => `${c},${r}`));
  assert.ok(it.snowed.every(([c, r]) => on.has(`${c},${r}`)));
  await desk.play(2 * SECOND);
  assert.deepEqual([it.wobble, it.hop, men().men.length], [null, null, 1]);
});

test('what comes down of its snow, or of a ball, is as much as there was, over however many columns', async () => {
  for (let n = 1; n <= 40; n++) {
    const parts = Array.from({ length: n }, (_, i) => shareOf(i, n));
    assert.ok(near(parts.reduce((a, b) => a + b, 0), 1), `${n} columns`);
    assert.ok(parts.every(part => part > 0) && parts[n >> 1] >= parts[0]);
  }
});

test('only one that is near is dismayed, and the hat comes down after all the rest', async () => {
  const it = await stood({ snowed: 190 * SECOND });
  desk.world.place('clawd', 'w0:top', it.x + (own.near + 6) * S);
  await inHand();
  await throwsAt(...upper(it), 8);
  await desk.until(() => it.headless);
  const [head, hat] = [men().air.find(one => !one.hat), men().air.find(one => one.hat)], down = {};
  await desk.play(60);
  assert.deepEqual([desk.me('clawd').idle, it.mourned], [true, false]);
  await desk.until(() => { if (!men().air.includes(head)) down.head ??= desk.world.now; if (hat.lies) down.hat ??= desk.world.now; return down.head && down.hat; }, 10 * SECOND);
  assert.ok(down.hat - down.head > 400, `${down.hat - down.head} ms after the head`);
});

test('a middle one takes its head off and bursts, the next one tears it down; its snow comes down again, and one who built it is dismayed', async () => {
  const it = await stood({ snowed: 190 * SECOND });
  desk.world.place('clawd', 'w0:top', it.x + 160);
  await inHand();
  const its = holds(it);
  await throwsAt(...upper(it), 8);
  await desk.until(() => it.headless);
  assert.equal(desk.ball(), null);
  assert.deepEqual([it.balls.length, men().air.length, it.has.has('face'), it.has.has('hat'), it.has.has('arms')], [2, 2, false, false, true]);
  assert.ok(near(holds(it) + men().air.reduce((sum, { snow }) => sum + (snow?.units ?? 0), 0), its));
  assert.ok(men().air[0].vx > 0, 'where the ball went');
  await desk.play(60);
  assert.deepEqual([desk.me('clawd').pose.eyes, desk.me('clawd').pose.armL, desk.me('bit').idle], ['wide', 'up', true]);
  await desk.until(() => desk.me('clawd').idle); await desk.play(300);
  assert.deepEqual(leftOn(desk.me('clawd')), []);
  await inHand();
  await throwsAt(it.x, it.y - 8 * it.s, 4);
  await desk.until(() => !flying());
  assert.deepEqual([men().men.length, it.balls.length], [1, 2], 'a small one doesn\'t');
  await inHand();
  await throwsAt(it.x, it.y - 8 * it.s, 8);
  await desk.until(() => !men().men.length);
  assert.equal(desk.ball(), null);
  await desk.play(200);
  assert.equal(desk.me('clawd').idle, true, 'only once for each snowman');
});

test('its head knocked off while it still looks at one of those who built it, it looks at nobody a moment later', async () => {
  const it = await stood({ snowed: 190 * SECOND });
  await inHand();
  it.born = desk.world.now; it.watches = desk.me('bit');
  await throwsAt(...upper(it), 8);
  await desk.until(() => it.headless);
  await desk.play(3 * SECOND);
  assert.deepEqual([men().men.length, it.watches], [1, null]);
});

test('a large one goes on over it, a little slower: it comes apart, its snow flies and comes down, the hat sails after it; also with somebody in the ball', async () => {
  for (const rides of [false, true]) {
    const it = await stood({ who: ['clawd', 'bit'], snowed: 190 * SECOND });
    if (rides) desk.world.place('clawd', 'w0:top', it.x - 170); else desk.world.place('bit', 'w0:top', it.x + 150);
    await inHand();
    await throwsAt(it.x - (rides ? 170 : 0), it.y - (rides ? 6 : 14) * it.s, 14);
    let before = null, seat = null;
    await desk.until(() => { const b = desk.ball(); if (men().men.length) { before = { vx: b.vx, x: b.x }; seat = b.seat; } return !men().men.length; }, 6 * SECOND);
    const b = desk.ball();
    assert.ok(b && flying(), 'it goes on');
    assert.ok(b.vx > 0 && b.vx < before.vx && b.vx > 0.4 * before.vx, `from ${before.vx} to ${b.vx}`);
    assert.ok(b.x - before.x < 60);
    assert.ok(men().air.filter(one => !one.hat).length === 3 && men().air.some(one => one.hat));
    // (Who is in its way sees it come: that one isn't dismayed about the snowman.)
    if (!rides) assert.deepEqual([desk.me('bit').idle, it.mourned], [true, false]);
    if (rides) { assert.ok(seat && b.seat === seat, 'with the same one in it'); assert.equal(desk.me('clawd').idle, false); }
    await desk.until(() => !men().air.length, 15 * SECOND);
    await desk.until(() => idle('clawd', 'bit'), 20 * SECOND); await desk.play(300);
    for (const id of ['clawd', 'bit']) assert.deepEqual(leftOn(desk.me(id)), []);
  }
});

test('one that is let go gently, or comes too slowly, does nothing to it', async () => {
  const it = await stood();
  await inHand();
  // (The hand is taken away from it in the middle of the way, right over its head.)
  await desk.mouse.moves([{ x: it.x, y: 160, ms: 400 }, { x: it.x, y: it.y - 40 * it.s, ms: 400 }]);
  await desk.play(300);
  desk.hears({ type: 'cancel', pointerId: 1 });
  assert.equal(desk.ball().let, 'gently');
  await desk.play(3 * SECOND);
  assert.deepEqual([whole(it), it.wobble, it.snowed.length], [true, null, 0]);
});

test('one that hits what is being built, or somebody at it, ends the building; and does with them what it always does', async () => {
  for (const [at, r] of [['it', 4], ['it', 8], ['it', 14], ['bit', 4], ['bit', 14]]) {
    await snowy(['clawd', 'bit'], { snowed: 150 * SECOND });
    await inHand();
    desk.world.pass(35 * SECOND); await desk.play(50);
    let it = null;
    const target = { it: () => [750, TOP - 10 * S], bit: () => [880, TOP - 6 * S] }[at]();
    await throwsAt(...target, r, { dir: at === 'it' ? 1 : -1, far: at === 'it' ? 300 : 260, before: async () => { begins('clawd', 'bit'); await desk.until(() => man()?.n === 2, 20 * SECOND); it = man(); if (at === 'it') { const x = it.x - desk.mouse.at.x; void x; } } });
    await desk.until(() => !it.site, 3 * SECOND);
    assert.equal(men().men.length, 0, `${at}, ${r}`);
    assert.equal(men().finished, 0);
    desk.mouse.to({ x: 5, y: 5 });
    await desk.until(() => idle('clawd', 'bit') && !flying(), 30 * SECOND); await desk.play(300);
    for (const id of ['clawd', 'bit']) assert.deepEqual(leftOn(desk.me(id)), [], `${at}, ${r}: ${id}`);
  }
});

test('one at work and what it builds touched in one piece of the way by a large ball: it comes apart once', async () => {
  await snowy(['clawd', 'bit'], { snowed: 190 * SECOND });
  await inHand();
  begins('clawd', 'bit');
  await desk.until(() => man()?.site?.rolling.length > 1 && man().site.rolling.every(one => one.across > 8), 20 * SECOND);
  const it = man(), { x, y } = it.site.rolling[0], b = desk.ball(), me = it.who.find(one => Math.abs(one.x - x) < 25 * S), its = men();
  b.r = 14;
  desk.mouse.up();
  await desk.until(() => flying(), SECOND);
  // Down it comes between the two, from where it touches neither to where it touches both.
  const R = 14 * S, falls = throws.most * S * tick / SECOND, far = (px, py) => [distanceFrom(me.hit, px, py), Math.hypot(px - x, py - y) - it.site.rolling[0].across / 2 * it.s];
  let from = null;
  for (let px = Math.min(x, me.x); !from && px < Math.max(x, me.x); px += 0.5) for (let py = y - 40 * it.s; py < y; py += 0.5) if (Math.min(...far(px, py)) > R + 0.1 && Math.max(...far(px, py + falls)) < R - 0.1) { from = { x: px, y: py }; break; }
  assert.ok(from, 'a place where it touches both at once');
  Object.assign(b, from, { vx: 0, vy: throws.most * S, let: 'thrown', met: new Set(), rest: 0 });
  await desk.until(() => !men().men.length, SECOND);
  assert.ok(b.met.has(me) && b.met.has(it), 'both of them');
  assert.equal(its.air.length + men().air.length, 0, 'no ball of it flies: it has crumbled');
});

test('a companion and it touched in one piece of the way: the nearer one first, whichever that is', async () => {
  for (const first of ['man', 'bit']) {
    const it = await stood({ snowed: 190 * SECOND });
    // (Bit is close beside it on the right.)
    desk.world.place('bit', 'w0:top', it.x + 60);
    await inHand();
    await throwsAt(it.x, it.y - 60 * it.s, 8);
    const b = desk.ball(), R = 8 * S, me = desk.me('bit'), falls = throws.most * S * tick / SECOND;
    assert.ok(flying());
    // The ball comes down between the two, from where it touches neither to where it touches both.
    const far = (x, y) => ({ bit: distanceFrom(me.hit, x, y), man: Math.min(...it.balls.map(({ top, across, tall, dc }) => Math.hypot(x - it.x - dc * it.s, y - it.y - (top + tall / 2) * it.s) - across / 2 * it.s)) }), other = first === 'man' ? 'bit' : 'man';
    let from = null;
    for (let x = it.x; !from && x < me.x; x += 0.5) for (let y = it.y - 60 * it.s; y < it.y; y += 0.5) {
      const was = far(x, y), d = far(x, y + falls);
      if (Math.min(was.bit, was.man) > R + 0.1 && d[other] < R - 0.1 && d[first] < d[other] - 0.5) { from = { x, y }; break; }
    }
    assert.ok(from, `a place nearer to ${first}`);
    Object.assign(b, from, { vx: 0, vy: throws.most * S, rest: 0 });
    await desk.until(() => !flying(), 2 * SECOND);
    // (A middle one stops at the first.)
    assert.deepEqual([it.headless, it.mourned], first === 'man' ? [true, it.mourned] : [false, false], `nearer to ${first}`);
    if (first === 'bit') assert.equal(me.idle, false);
    desk.mouse.to({ x: 5, y: 5 });
    await desk.until(() => idle('clawd', 'bit'), 30 * SECOND);
  }
});

test('nothing of it takes a click: what stands there behind it does, and else the window', async () => {
  const it = await stood();
  assert.ok(!desk.mouse.press({ x: it.x, y: it.y - 14 * it.s }), 'the page has it');
  desk.mouse.up();
  assert.ok(whole(it) && it.wobble === null);
  desk.world.place('bit', 'w0:top', it.x); await desk.play(100);
  const got = desk.mouse.press({ x: it.x, y: middle('bit').y });
  assert.equal(got, 'bit');
  desk.mouse.up();
});

// ---------- its look ----------
test('all of its looks: whole pixels, each once, from the ground up, and a dozen of them are ones of their own', async () => {
  const looks = new Set();
  for (let k = 0; k < 60; k++) {
    const look = dressFor({ scarf: '#3D86E0', cap: '#D97757', size: ['big', 'small', 'tiny'][k % 3], rows: k % 5 % 3 - 1, face: k % 2 ? 1 : -1 });
    looks.add(JSON.stringify(look));
    for (let stage = 0; stage < STAGES; stage++) for (const squares of [manSquares(look, stage), partSquares(look, 'hat', stage)]) {
      assert.ok(squares.every(([c, r, color]) => Number.isInteger(2 * c) && Number.isInteger(r) && r < 1 && /^#[0-9A-F]{6}$/i.test(color)), `stage ${stage}`);
    }
  }
  assert.ok(looks.size >= 12, `${looks.size}`);
});

// ---------- asked for by name (a Show me) ----------
// A desktop where it has snowed for a while (as it falls, in hills), and these stand at the bottom of the screen: the two at either end of it.
async function page(who, { at = [60, 1540], snowed = 3 * MINUTE, windows = [WINDOW, OTHER], ...more } = {}) {
  await closes(); only();
  desk = await snowballDesk(who, { windows, snow: false, lies: null, start: start += 1e8, ...more });
  await desk.until(() => idle(...who));
  who.forEach((id, i) => { if (at[i] !== undefined) desk.world.place(id, 'floor', at[i]); });
  if (snowed !== null) desk.choose({ kind: 'snow', often: 'rarely', started: Date.now() - snowed, balls: false });
  await desk.play(100);
}
function asks(id, options) { const it = { answer: null }; desk.runtime.showMe.play(id, 'weather', options).then(answer => { it.answer = answer; }, error => { it.answer = error; }); return it; }
const answers = async (id, options, most) => { const it = asks(id, options); await desk.until(() => it.answer, most); return it.answer; };
const PLAYED = { played: true, reason: null }, no = reason => ({ played: false, reason });
const builtBy = it => it.who.map(me => me.design.id).sort().join();

test('asked for a snowman with a friend: they come to the same snow from either end of the screen and build it together, whoever stood there steps aside; and there is one on each edge at most', async () => {
  for (const [a, b] of [['clawd', 'bit'], ['ghost', 'snail'], ['docker', 'cat']]) {
    await page([a, b, 'duck', 'spark']);
    for (const [id, x] of [['duck', 500], ['spark', 900]]) desk.world.place(id, 'w0:top', x);
    desk.mouse.to({ x: 700, y: TOP - 40 });
    assert.deepEqual(await answers(a, { with: b, what: 'snowman' }, 60 * SECOND), PLAYED);
    assert.deepEqual([men().finished, builtBy(man()), whole(man()), man().look.size], [1, [a, b].sort().join(), true, 'big'], a);
    await desk.play(300);
    for (const id of [a, b]) assert.deepEqual(leftOn(desk.me(id)), [], id);
    if (a !== 'clawd') continue;
    assert.deepEqual(await answers(a, { with: b, what: 'snowman' }, SECOND), no('room'));
    assert.deepEqual([men().finished, men().men.map(builtBy)], [1, ['bit,clawd']]);
  }
});

test('asked for a snowman where there is only just room for one: somebody who stands in the middle steps aside, and the pointer there keeps nobody away', async () => {
  for (const options of [{ with: 'bit', what: 'snowman' }, { what: 'snowman' }]) {
    await page(['clawd', 'bit', 'duck'], { windows: [options.with ? [500, 840, TOP] : [500, 740, TOP]] });
    desk.world.place('duck', 'w0:top', options.with ? 670 : 620);
    desk.mouse.to({ x: 650, y: TOP - 30 });
    assert.deepEqual([await answers('clawd', options, 60 * SECOND), isOn('duck') === 'w0:top'], [PLAYED, false]);
    assert.equal(builtBy(man()), options.with ? 'bit,clawd' : 'clawd');
  }
});

test('asked for a snowman without a friend it is built alone, also by one that has a way of its own with snow and with others about', async () => {
  for (const who of [['cat'], ['cat', 'bit', 'clawd']]) {
    await page(who, { at: [60, 900, 1200] });
    if (who.length > 1) desk.world.place('bit', 'w0:top', 700);
    assert.deepEqual(await answers('cat', { what: 'snowman' }, 60 * SECOND), PLAYED);
    assert.deepEqual([builtBy(man()), whole(man()), man().look.size, isOn('cat')], ['cat', true, 'small', 'w0:top']);
  }
});
const isOn = id => { const { anchor } = desk.me(id); return anchor && baseOf(anchor).id; };

test('asked for a snowman with one that is off the screen: that one comes for it, and goes again', async () => {
  await page(['clawd', 'bit']);
  desk.runtime.setOnScreen('bit', false); await desk.play(100);
  assert.deepEqual(await answers('clawd', { with: 'bit', what: 'snowman' }, 60 * SECOND), PLAYED);
  assert.deepEqual([builtBy(man()), desk.runtime.getOptions().companions], ['bit,clawd', ['clawd']]);
  await desk.until(() => !desk.runtime.inspect.cast.includes(desk.me('bit')), 60 * SECOND);
});

test('asked for a snowman that can\'t be: nothing else is done instead, and the answer says why', async () => {
  // No edge has room for one with both beside it, or above it, and they catch all that would come down at the bottom of the screen.
  const narrow = wide => Array.from({ length: 1600 / wide }, (_, i) => [wide * i, wide * (i + 1), TOP + 60 * (i % 2)]);
  for (const [windows, options] of [[narrow(200), { with: 'bit' }], [narrow(100), {}], [[[0, 1600, 60]], { with: 'bit' }], [[[0, 1600, 60]], {}]]) {
    await page(['clawd', 'bit'], { windows });
    assert.deepEqual(await answers('clawd', { what: 'snowman', ...options }, 5 * SECOND), no('room'), JSON.stringify([windows, options]));
  }
  await page(['clawd', 'bit']);
  desk.runtime.setCompanion('bit', { activity: 'still' });
  assert.deepEqual(await answers('clawd', { with: 'bit', what: 'snowman' }, SECOND), no('partner'));
  assert.equal(men().claimed, 0);
});

test('asked for before any snow lies, or where it only snows for this, they build the largest one all the same: as much as that needs comes down there', async () => {
  for (const snowed of [0, null]) for (const [options, size] of [[{ with: 'bit' }, 'big'], [{}, 'small']]) {
    await page(['clawd', 'bit'], { snowed });
    assert.deepEqual([await answers('clawd', { what: 'snowman', ...options }), man().look.size], [PLAYED, size], `${snowed}, ${size}`);
  }
});

test('asked for as it is on the website, together with the snow or a little later: they set out while that settles, and it is built in what lies there then', async () => {
  for (const [wide, size, screen] of [[460, 4, { width: 1100, height: 620 }], [365, 3, { width: 390, height: 700 }]]) for (const later of [0, 200, 4000]) for (const what of ['snowman', 'fight']) {
    const left = Math.round((screen.width - wide) / 2);
    await page(['clawd', 'bit'], { ...screen, size, windows: [[left, left + wide, 280, 560]], snowed: null, at: [40, screen.width - 40] });
    desk.choose({ kind: 'snow' });
    if (later) await desk.play(later);
    desk.runtime.commands.startShower({ ago: 150 * SECOND });
    const from = desk.world.now;
    assert.deepEqual(await answers('clawd', { with: 'bit', what }, 60 * SECOND), PLAYED, `${wide}, ${later}, ${what}`);
    assert.ok(desk.world.now - from < 32 * SECOND, `${desk.world.now - from} ms`);
    if (what === 'snowman') assert.deepEqual([builtBy(man()), man().look.size], ['bit,clawd', 'big']);
    assert.deepEqual(['clawd', 'bit'].map(isOn), ['w0:top', 'w0:top'], 'up where snow may lie, not at the bottom');
  }
});

const MOMENTS = {
  'on their way': () => ['clawd', 'bit'].some(id => desk.me(id).moving), 'both roll': it => !!it && [0, 1].every(i => rolls(it, i)), 'the second is lifted': it => !!it && rolls(it, 1, one => one.held),
  'the head is on': it => it?.n === 3, 'the hat is held': it => !!it && brings(it, 'hat'),
};
for (const [moment, isThere] of Object.entries(MOMENTS)) test(`asked for a snowman, ended in the middle by whatever may: ${moment}`, async () => {
  const pair = ['clawd', 'bit'], ends = { ...Object.fromEntries(['picked up', 'sent off', 'the window closed', 'the snow off'].map(cut => [cut, () => CUTS[cut](...pair)])),
    'another Show me': async () => { desk.runtime.showMe.play('bit', 'poppixel'); await desk.play(40); } };
  for (const [why, does] of Object.entries(ends)) {
    await page(pair);
    const it = asks('clawd', { with: 'bit', what: 'snowman' });
    await desk.until(() => isThere(man()), 40 * SECOND);
    const begun = men().claimed > 0, stands = man()?.n === 3;
    await does();
    await desk.until(() => it.answer, 60 * SECOND);
    desk.mouse.up();
    if (why === 'another Show me') assert.deepEqual(it.answer, no('replaced'), why);
    else if (begun || why === 'the snow off') assert.deepEqual(it.answer, PLAYED, why);
    else assert.ok(!it.answer.played && ['nothing', 'room'].includes(it.answer.reason), `${why}: ${JSON.stringify(it.answer)}`);
    const there = () => pair.filter(id => desk.runtime.inspect.cast.includes(desk.me(id)) && !desk.me(id).atHome);
    // (Twice: the snow of the window that closed can come down on one of them a moment later, and it has to dig itself out.)
    for (let i = 0; i < 2; i++) { await desk.until(() => idle(...there()) && there().every(id => !desk.me(id).moving), 60 * SECOND); await desk.play(300); }
    for (const id of there()) { const me = desk.me(id); assert.deepEqual([leftOn(me), me.pose.armL, me.pose.armR, me.pose.eyes], [[], 'side', 'side', 'center'], `${why}: ${id}`); }
    assert.ok(men().men.every(one => one.site === null && (one.n === 3 || one.clears !== null)), `${why}: no half one stands`);
    if (begun && !stands && why !== 'the snow off') assert.equal(men().men.length, 0, why);
  }
  await page(pair);
  const it = asks('clawd', { with: 'bit', what: 'snowman' });
  await desk.until(() => isThere(man()), 40 * SECOND);
  await closes();
  assert.ok(it.answer, 'it answers when the runtime goes');
});
