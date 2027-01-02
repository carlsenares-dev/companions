import test from 'node:test';
import assert from 'node:assert/strict';
import { live, designs } from './lib/live.mjs';
import { leaningOf, madeId } from './lib/our-plays.mjs';
import { airBeside, outline } from '../engine/bodies.js';
import { actionsFor, attackStyle, can } from '../engine/catalog.js';
import { clockNow } from '../engine/clock.js';
import { rigOf, spanOf, spotPoint } from '../engine/companion.js';
import { env } from '../engine/core.js';
import { PAINT_LETTERS } from '../engine/design-check.js';
import { duelOn } from '../engine/duel.js';
import { rangeOf } from '../engine/fights.js';
import { cleanAnimation } from '../engine/own-file.js';
import { colorOf } from '../engine/pixels.js';
import { playName } from '../engine/play-pictures.js';

const DESK = { id: 'desk', kind: 'edge', x1: 60, x2: 1540, y: 540, sit: false };
const SHELF = { id: 'shelf', kind: 'edge', x1: 890, x2: 1490, y: 330, sit: false };
const CLOSE = 14;                         // screen-size pixels between the standing bodies
const prefix = '#f135';

function animation(id, { n = 1, count = 3, hit = count - 1, view = 'front', shape = 'body',
  ms = 240, back = false } = {}) {
  const file = leaningOf(designs[id], 'attack', { view, n });
  assert.ok(file, `${id} has a ${view} picture`);
  const art = file.play.pictures[0].art;
  const letters = [...PAINT_LETTERS].filter(ch => !Object.hasOwn(file.colors, ch)).slice(0, count);
  assert.equal(letters.length, count, 'each picture has a color of its own');
  const marks = Object.fromEntries(letters.map((letter, i) =>
    [letter, prefix + (n * 16 + i).toString(16).padStart(2, '0')]));
  const pictures = letters.map((mark, i) => {
    let rows = art.map(row => row.replace(/[^.]/g, mark));
    if (shape === 'tiny') rows = ['.' + mark.repeat(2) + '.', '.' + mark.repeat(2) + '.'];
    if (shape === 'wide') {
      rows = rows.map((row, r) =>
        '.'.repeat(8) + row + (i === hit && r === rows.length - 3 ? mark.repeat(8) : '.'.repeat(8)));
    }
    if (i === hit && shape === 'high') {
      rows = rows.map((row, r) => r === 0 ? mark.repeat(row.length) : '.'.repeat(row.length));
    }
    return { art: rows, ms: Array.isArray(ms) ? ms[i] : ms };
  });
  const animation = { ...file, colors: { ...file.colors, ...marks }, play: {
    id: madeId(n), name: `Step ${n}`, as: 'fight', view, hit, pictures, ...(back && { back }),
  } };
  const clean = cleanAnimation({ for: id, ...animation });
  assert.ok(clean && !clean.left, `the ${shape} pictures are a complete animation file`);
  return { colors: clean.colors, follows: clean.follows, on: clean.on, play: clean.play };
}

function pixels(me) {
  const now = clockNow();
  return rigOf(me, now).px.map(([x, y, letter, layer]) => [x, y, colorOf(letter, x, y, now, me.look, layer)]);
}
function picture(me, file) {
  const colors = new Set(pixels(me).map(([, , color]) => color));
  return file.play.pictures.findIndex(({ art }) => art.some(row =>
    [...row].some(letter => colors.has(file.colors[letter]) && file.colors[letter]?.startsWith(prefix))));
}
function resting(me) {
  return {
    size: me.s, tilt: me.rot, lift: me.jump, sink: me.sink, opacity: me.alpha,
    pictures: [...new Set(pixels(me).map(([, , color]) => color).filter(color => color?.startsWith(prefix)))],
    onSurface: !!me.anchor && !me.moving,
    atAnchor: me.anchor && !!spotPoint(me, me.anchor) && Math.abs(me.y - spotPoint(me, me.anchor).y) < 1,
  };
}
const wide = me => Math.max(...spanOf(me).map(Math.abs)) * me.s;
const gap = (a, b) => (Math.abs(a.x - b.x) - wide(a) - wide(b)) / env.S;
const sameSurface = (a, b) => !!a.anchor?.ledge && a.anchor.ledge.id === b.anchor?.ledge?.id;
function air(me, foe) {
  const now = clockNow(), a = outline(me, now), b = outline(foe, now);
  return (me.x < foe.x ? airBeside(a, b) : airBeside(b, a)) / env.S;
}

async function scene(ids, seed, files, run, { side = 1, distant = false, settings = {} } = {}) {
  const world = await live(ids, { seed, surfaces: [DESK, SHELF], size: 5, options: { gatherings: 'never' } });
  try {
    await world.until(() => ids.every(id => world.me(id)?.idle && world.me(id).jump === 0), 4000);
    const pair = ids.map(world.me);
    for (const id of ids) {
      if (files[id]) world.runtime.setOwn(id, { animations: files[id] });
      if (settings[id]) world.runtime.setCompanion(id, settings[id]);
    }
    world.place(ids[0], DESK.id, 640);
    world.place(ids[1], distant ? SHELF.id : DESK.id, distant ? 1250 : 640 + side * (wide(pair[0]) + wide(pair[1]) + 25));
    await world.play(160);
    await world.until(() => pair.every(me => me.idle && me.jump === 0), 4000);
    return await run(world, pair, pair.map(resting));
  } finally { await world.close(); }
}

function attempts(pair, files) {
  const records = new Map();
  const expected = new Map(pair.map(me => [me, new Map((files[me.design.id] ?? []).flatMap(file =>
    [[file.play.id, file], [playName(me.design, file.play), file]]))]));
  let duel;
  return {
    get duel() { return duel; },
    get all() { return [...records.values()]; },
    for: me => [...records.values()].filter(one => one.me === me),
    sample() {
      duel ??= duelOn();
      if (!duel || duel.result) return;
      for (const [i, me] of pair.entries()) {
        const foe = pair[1 - i], fighter = duel.f.get(me), attack = fighter.attack;
        if (!attack || records.has(attack)) continue;
        const id = attack.id, file = expected.get(me).get(id);
        const one = { me, id, drawn: !!file, attack, gap: gap(me, foe), same: sameSurface(me, foe), struck: [],
          soon: /^quick/.test(fighter.doing) };
        records.set(attack, one);
        if (!file) continue;
        const { get, set } = Object.getOwnPropertyDescriptor(attack, 'hit');
        Object.defineProperty(attack, 'hit', { configurable: true, enumerable: true, get, set(value) {
          const prior = duel.f.get(foe).hp;
          const gap = value && !get.call(this) ? air(me, foe) : null;
          const contact = gap === null ? null : { frame: picture(me, file), air: Number.isFinite(gap) ? gap : 'no shared row' };
          set.call(this, value);
          if (contact) one.struck.push({ ...contact, cost: prior - duel.f.get(foe).hp });
        } });
      }
    },
  };
}

async function battle(world, pair, files, tick = () => {}) {
  const seen = attempts(pair, files), began = world.now;
  let wasClose = false;
  world.runtime.commands.startDuel(...pair);
  do {
    await world.frame(48);
    seen.sample();
    wasClose ||= sameSurface(...pair) && gap(...pair) <= CLOSE;
    if (seen.duel) tick(seen);
    assert.ok(world.now - began < 90000, 'the duel finishes within 90 game seconds');
  } while (world.now - began < 1500 || !pair.every(me => me.idle));
  assert.ok(seen.duel?.result, 'the duel reached a result');
  return { seen, wasClose };
}

// (One that shoots uses a drawn attack only when the other one is right in front of it, so it needs somebody who comes that close: Ferris.)
for (const [id, foe, kind] of [
  ['clawd', 'terminal', 'several attacks'], ['duck', 'terminal', 'one attack'], ['robin-hood', 'ferris', 'ranged attacks'],
]) test(`A companion with ${kind} uses its new attack regularly and still uses the attacks it came with`, async t => {
  const files = { [id]: [animation(id)], [foe]: [animation(foe, { n: 2, count: 1 })] };
  const count = process.env.CI ? 200 : 32;
  const bad = new Map(), remember = (why, seed, detail) => { if (!bad.has(why)) bad.set(why, `seed ${seed}, ${detail}`); };
  let eligible = 0, used = 0, native = 0, closeDrawn = 0, shots = 0, single = 0, opposing = 0;
  for (let seed = 0; seed < count; seed++) await scene([id, foe], `own fights:${kind}:${seed}`, files, async (world, pair, before) => {
    const { seen, wasClose } = await battle(world, pair, files), [me, other] = pair;
    const all = seen.for(me), drawn = all.filter(one => one.drawn), theirs = seen.for(other).filter(one => one.drawn);
    const haveOwn = all.filter(one => one.id === 'own' || one.id === attackStyle(me.design) ||
      (!one.drawn && !one.attack.hits));
    native += haveOwn.length;
    opposing += !!drawn.length && !!theirs.length;
    if (all.length >= 3 && wasClose) { eligible++; used += !!drawn.length; }
    for (const fighter of pair) {
      const their = seen.for(fighter), number = their.filter(one => one.drawn).length;
      // (Of one attack or three, one more than half: a duel can be over after its first.)
      if (number > Math.ceil(their.length / 2)) remember(`${fighter.design.id} began more than half drawn attacks`, seed, `${number}/${their.length}`);
    }
    if (kind === 'one attack' && all.length >= 3) {
      single++;
      const place = all.indexOf(haveOwn[0]);
      // (The third thing at the latest. The fourth when the third had to hit soon, right after a miss of the other one: that is no time for it,
      // with a drawn one or without.)
      const last = all[2].soon ? 3 : 2;
      if ((place < 0 && all.length > last) || place > last || haveOwn.length > 2) remember('the single attack loses its place or comes more than twice', seed,
        all.map(one => one.id).join(', '));
    }
    if (kind === 'ranged attacks') {
      assert.equal(rangeOf(me), 'far');
      for (const one of drawn) {
        closeDrawn++;
        if (!one.same || one.gap > CLOSE) remember('a shooter starts the drawn attack from out of reach', seed,
          `same surface ${one.same}, gap ${one.gap.toFixed(2)}`);
      }
      shots += haveOwn.filter(one => one.gap > CLOSE).length;
    }
    for (const one of [...drawn, ...theirs]) {
      const landed = one.struck.filter(strike => strike.cost > 0);
      if (landed.length > 1 || landed.some(strike => !(strike.air <= 2))) remember(
        'a picture strikes twice or from too far away', seed, `${one.me.design.id} ${one.id}: ${JSON.stringify(landed)}`);
    }
    await world.play(250);
    const after = pair.map(resting);
    if (!after.every((state, i) => JSON.stringify(state) === JSON.stringify(before[i]))) {
      remember('the fighters do not stand as they did before', seed, JSON.stringify({ before, after }));
    }
    if (world.errors.length) remember('the duel reports an error', seed, world.errors.map(String).join(', '));
  }, { distant: seed % 4 === 3 });
  t.diagnostic(`${count} seeds, ${used}/${eligible} eligible duels used the new attack, ${native} native attacks, ${opposing} duels with both using a new one`);
  assert.ok(eligible >= 5 && native > 0 && opposing > 0 && (kind !== 'one attack' || single > 0) &&
    (kind !== 'ranged attacks' || (shots > 0 && closeDrawn > 0)), 'the sample exercises both kinds of attack');
  if (used / eligible < 0.70) bad.set('the new attack is too rare', `${used}/${eligible} eligible duels, expected at least 70%`);
  assert.deepEqual(Object.fromEntries(bad), {});
});

async function show(world, pair, file, { change, each, files = [file] } = {}) {
  const [me, foe] = pair, id = me.design.id, name = playName(me.design, file.play), seen = attempts(pair, { [id]: files });
  let answer;
  const pictures = new Set();
  world.runtime.showMe.play(id, name, { with: foe.design.id }).then(value => { answer = value; }, error => { answer = { error: String(error) }; });
  change?.();
  const began = world.now;
  do {
    await world.frame();
    seen.sample();
    const frame = picture(me, file);
    if (frame >= 0) pictures.add(frame);
    each?.(frame, seen);
    assert.ok(world.now - began < 20000, 'Show me finishes within 20 game seconds');
  } while (!answer);
  return { answer, pictures: [...pictures], seen };
}

for (const [caption, id, options, sides] of [
  ['one tiny picture', 'bit', { count: 1, shape: 'tiny' }, [1]],
  ['the first of twelve pictures', 'bit', { count: 12, hit: 0, ms: 100 }, [1]],
  ['the last of twelve pictures with a wide reach', 'bit', { count: 12, ms: 100, shape: 'wide' }, [1]],
  ['a profile drawn facing one way', 'duck', { view: 'side' }, [1, -1]],
  ['the strike picture on the way out and back', 'bit', { hit: 1, back: true }, [1]],
]) test(`Show me lands once on ${caption} and leaves both companions standing`, async () => {
  const file = animation(id, options), ids = [id, 'terminal'];
  for (const side of sides) await scene(ids, `show:${caption}:${side}`, { [id]: [file] }, async (world, pair, before) => {
    const run = await show(world, pair, file);
    assert.deepEqual(run.answer, { played: true, reason: null }, JSON.stringify(world.runtime.getOwn(id)));
    assert.ok(run.pictures.includes(file.play.hit), `picture ${file.play.hit} is visible`);
    const strikes = run.seen.for(pair[0]).flatMap(one => one.struck).filter(strike => strike.cost > 0);
    assert.deepEqual(strikes.map(({ frame }) => frame), [file.play.hit], 'exactly one blow lands on the marked picture');
    assert.ok(strikes.every(strike => strike.air <= 2), JSON.stringify(strikes));
    assert.ok(!run.seen.duel?.result?.winner, 'nobody wins');
    await world.play(250);
    assert.deepEqual(pair.map(resting), before);
    assert.deepEqual(world.errors.map(String), []);
  }, { side });
});

test('A strike drawn above the other companion only lands if it reaches its outline', async () => {
  const id = 'bit', foe = 'terminal', file = animation(id, { shape: 'high' });
  await scene([id, foe], 'show: raised picture', { [id]: [file] }, async (world, pair, before) => {
    const run = await show(world, pair, file);
    assert.ok(run.pictures.includes(file.play.hit), 'the raised picture is visible');
    const strikes = run.seen.for(pair[0]).flatMap(one => one.struck);
    assert.ok(strikes.every(strike => strike.cost === 0 || strike.air <= 2), JSON.stringify(strikes));
    await world.play(250);
    assert.deepEqual(pair.map(resting), before);
  });
});

test('Moving the other companion out of reach during the wind-up prevents the blow', async () => {
  const id = 'bit', foe = 'terminal', file = animation(id, { ms: [800, 200, 200] });
  await scene([id, foe], 'show: out of reach', { [id]: [file] }, async (world, pair, before) => {
    let moved = false;
    const run = await show(world, pair, file, { each(frame) {
      if (frame >= 0) {
        moved = true;
        world.place(foe, SHELF.id, 1350);
      }
    } });
    assert.ok(moved, 'the other companion moves after seeing the wind-up');
    assert.equal(run.seen.for(pair[0]).filter(one => one.attack.connected).length, 0);
    assert.equal(run.seen.duel?.hits ?? 0, 0);
    await world.play(250);
    assert.deepEqual(pair.map(resting), before);
  });
});

test('An attack has its own switch and Show me still plays it when switched off or set to Still', async () => {
  const id = 'bit', foe = 'terminal', file = animation(id), alternate = animation(id, { n: 2 });
  for (const activity of [null, 'still']) await scene([id, foe], `switch:${activity}`,
    { [id]: [file, alternate] }, async (world, pair) => {
      const { runtime } = world, [me] = pair, name = playName(me.design, file.play);
      assert.ok(actionsFor(me.design).some(action => action.id === name && action.own));
      assert.ok(runtime.showMe.list(id).some(action => action.key === name && action.partner));
      assert.equal(can(me, name), false);
      if (!activity) {
        assert.equal(can(me, playName(me.design, alternate.play)), true);
        const { seen } = await battle(world, pair, { [id]: [file, alternate] });
        assert.ok(seen.for(me).length, 'it begins attacks during the duel');
        assert.ok(seen.for(me).every(one => one.id !== name && one.id !== file.play.id));
      }
      const run = await show(world, pair, file, { files: [file, alternate] });
      assert.deepEqual(run.answer, { played: true, reason: null });
      assert.equal(run.seen.for(me).filter(one => one.attack.connected).length, 1);
    }, { settings: { [id]: { activity, does: { [playName({ id }, file.play)]: false } } } });
});

for (const gone of [true, false]) test(`Show me strikes nobody if the requested attack ${gone ? 'was removed' : 'became a different kind of animation'}`, async () => {
  const id = 'bit', foe = 'terminal', file = animation(id), other = animation(id, { n: 2 });
  await scene([id, foe], `show changed:${gone}`, { [id]: [file, other] }, async (world, pair, before) => {
    const replacement = { ...file, play: { ...file.play, as: 'attack' } };
    const run = await show(world, pair, file, { files: [file, other], change() {
      world.runtime.setOwn(id, { animations: gone ? [other] : [replacement, other] });
    } });
    assert.equal(run.answer.played, false);
    assert.deepEqual(run.pictures, []);
    assert.deepEqual(run.seen.for(pair[0]).map(one => one.id), []);
    assert.equal(run.seen.duel?.hits ?? 0, 0);
    await world.play(500);
    assert.deepEqual(pair.map(resting), before);
  });
});

test('A slow attack costs half a hit more and gives the other fighter more time to dodge', async t => {
  const id = 'bit', foe = 'terminal', totals = [];
  // (One that takes 1.4 seconds is dodged only once in twenty more often: too little to be seen in so many duels. One of 2.4 seconds is, at the most.)
  for (const windup of [480, 2400]) {
    const file = animation(id, { ms: [windup, 200, 200], hit: 1 }), files = { [id]: [file] };
    const tally = { tried: 0, dodged: 0, costs: new Set() };
    for (let seed = 0; seed < 160; seed++) await scene([id, foe], `slow:${seed}`, files, async (world, pair, before) => {
      const { seen } = await battle(world, pair, files);
      for (const one of seen.for(pair[0]).filter(one => one.drawn)) {
        tally.tried++;
        tally.dodged += !!one.attack.way && one.attack.way !== 'block' && !one.attack.connected;
        for (const strike of one.struck) if (strike.cost > 0) tally.costs.add(strike.cost);
      }
      await world.play(250);
      assert.deepEqual(pair.map(resting), before);
      assert.deepEqual(world.errors.map(String), []);
    });
    totals.push(tally);
    t.diagnostic(`${windup} ms: ${tally.dodged}/${tally.tried} dodged, costs ${[...tally.costs].join(', ')}`);
  }
  assert.ok(totals.every(({ tried }) => tried >= 10), 'both speeds get enough tries');
  assert.ok(totals[0].costs.has(1) && totals[1].costs.has(1.5), 'unblocked hits cost 1 at speed and 1.5 after 1.2 seconds');
  assert.ok(totals[1].dodged / totals[1].tried > totals[0].dodged / totals[0].tried, 'more slow attacks are dodged');
});

for (const [label, change] of [
  ['the animation is removed', (world, id) => world.runtime.setOwn(id, { animations: [] })],
  ['the companion changes skin', (world, id) => world.runtime.setCompanion(id, { skin: 'subpixels' })],
  ['its next picture cannot be read', (world, id, filed) => {
    const me = world.me(id), art = me.design.body.variants[filed.steps[1][0]];
    Object.defineProperty(art, 'art', { configurable: true, get() { throw new Error('Picture unavailable'); } });
  }],
]) test(`The duel continues and an unfinished blow does not land when ${label}`, async () => {
  const id = 'bit', foe = 'terminal', file = animation(id, { ms: [480, 300, 240] }), files = { [id]: [file] };
  let exercised = false;
  for (let seed = 0; seed < 12 && !exercised; seed++) await scene([id, foe], `cut:${seed}`, files, async (world, pair, before) => {
    const [me] = pair;
    let interrupted, begunAtCut;
    const { seen } = await battle(world, pair, files, observed => {
      if (interrupted || picture(me, file) !== 0) return;
      interrupted = observed.for(me).findLast(one => one.drawn);
      if (!interrupted) return;
      begunAtCut = observed.all.length;
      const filed = me.design.plays.find(play => play.id === file.play.id);
      change(world, id, filed);
    });
    if (!interrupted) return;
    exercised = true;
    assert.equal(!!interrupted.attack.connected, false, `seed ${seed}: the blow had not reached its strike picture`);
    assert.ok(seen.all.length > begunAtCut, `seed ${seed}: an attack should begin after the interruption`);
    if (label === 'its next picture cannot be read') assert.ok(world.errors.some(error => String(error).includes('Picture unavailable')));
    else assert.deepEqual(world.errors.map(String), []);
    await world.play(250);
    assert.deepEqual(pair.map(resting), before);
  });
  assert.ok(exercised, 'a seeded duel reaches a visible wind-up');
});

test('Taking the companion out of Show me before or after its strike clears the picture and keeps only a blow that already landed', async () => {
  const id = 'bit', foe = 'terminal', file = animation(id, { ms: [320, 320, 320], hit: 1 });
  for (const at of [0, 1, 2]) await scene([id, foe], `show: cut at ${at}`, { [id]: [file] }, async (world, pair, before) => {
    let cut = false;
    const run = await show(world, pair, file, { each(frame) {
      if (cut || frame !== at) return;
      cut = true;
      world.runtime.commands.run(pair[0], async () => {});
    } });
    assert.ok(cut, `picture ${at} was on screen`);
    assert.equal(run.seen.for(pair[0]).filter(one => one.attack.connected).length, Number(at >= 1));
    await world.play(500);
    assert.deepEqual(pair.map(resting), before);
    assert.deepEqual(world.errors.map(String), []);
  });
});
