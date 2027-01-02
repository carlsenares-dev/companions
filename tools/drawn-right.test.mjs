// What a drawing got wrong once and nobody saw for a while: letters and hands the wrong way round, things held in thin air, eyes
// run together, black on black. Each is looked for in every companion, so a new one can't bring it back.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { live, WINDOW } from './lib/live.mjs';   // (a page to draw on: first)
import { buildCompanion, shapesOf } from '../engine/rig.js';
import { armsKind } from '../engine/arms.js';
import { ITEMS, ZED, itemAt } from '../engine/props.js';
import { chairBreak } from '../engine/acts.js';
import { middleRow } from '../engine/companion.js';
import { evilLook, lookFor, skinsFor } from '../engine/skins.js';
import { LIGHT_GLASSES, eyeColorsIn } from '../engine/sunglasses.js';
import { apart } from '../engine/color.js';
import { colorOf } from '../engine/pixels.js';
import { travelTo } from '../engine/travel.js';
import { discoverLedges, FLOOR } from '../engine/world.js';
import scramble from '../engine/abilities/scramble.js';

const at = name => new URL(`../companions/${name}`, import.meta.url);
const designs = JSON.parse(readFileSync(at('index.json'), 'utf8')).map(id => ({ ...JSON.parse(readFileSync(at(`${id}/design.json`), 'utf8')), id }));
const drawn = designs.filter(({ body }) => body.kind === 'art'), named = id => designs.find(design => design.id === id);
const draw = (design, pose, shape = pose.view === 'side' ? 'side' : 'normal') => buildCompanion(design, { view: 'front', face: 1, ...shapesOf(design)[shape], armL: 'side', armR: 'side', legs: 'stand', time: 0, ...pose }, 0);
const squares = ({ px }) => new Map(px.map(([c, r, tag]) => [`${c},${r}`, tag]));
const light = hex => [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16) / 255).map(v => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)).reduce((sum, v, i) => sum + v * [0.2126, 0.7152, 0.0722][i], 0);
const contrast = (a, b) => { const [high, low] = [light(a), light(b)].sort((p, q) => q - p); return (high + 0.05) / (low + 0.05); };

test("a sleeper's z's show on white, on cream and on dark", () => {
  for (const [, , tone] of ZED) for (const ground of ['#FFFFFF', '#F3EEE6', '#1E1E1E']) assert.ok(contrast(tone, ground) >= 3, `${tone} on ${ground}: ${contrast(tone, ground).toFixed(2)}`);
});

test('whoever has no arms never hangs from an edge by its hands', async t => {
  const world = await live(['raccoon'], { surfaces: [WINDOW] });
  t.after(() => world.close());
  await world.frame();
  const raccoon = world.me('raccoon'), window = discoverLedges().find(({ id }) => id === WINDOW.id), spot = { ledge: FLOOR, dx: 60, rest: 'stand' };
  // (Close to the end of a window it goes down to the floor beside it: there whoever has hands swings itself over the edge.)
  const goes = design => scramble.goes({ ...raccoon, design, shapes: shapesOf(design), shape: shapesOf(design).normal, x: WINDOW.x1 + 40, y: WINDOW.y }, spot, window);
  assert.equal(goes(raccoon.design), true);
  const armless = drawn.filter(({ body }) => armsKind(body) === 'none');
  assert.ok(armless.some(({ id }) => id === 'ziggy'));
  assert.deepEqual(armless.filter(goes).map(({ id }) => id), []);
});

test("what the left side says reads from left to right: Notion's N", () => {
  for (const shape of ['side', 'sideSquash']) for (const face of [1, -1]) {
    const rows = new Map();
    for (const [c, r, tag] of draw(named('notion'), { view: 'side', face }, shape).px) if (tag === '@K') rows.set(r, [...rows.get(r) ?? [], c]);
    const letter = [...rows].sort(([a], [b]) => a - b).map(([, cols]) => cols.sort((a, b) => a - b)), [left, right] = [letter[0][0], letter[0].at(-1)];
    // The stroke between its two posts goes down from the left one to the right one.
    const stroke = letter.slice(1, -1).map(cols => cols.filter(c => c !== left && c !== right)).flat();
    assert.ok(stroke.length >= 3, `${shape} ${face}`);
    assert.deepEqual(stroke, [...stroke].sort((a, b) => a - b), `${shape} ${face}: ${stroke}`);
  }
});

test("the clock tells the same time whichever way it's turned", () => {
  // Three o'clock: one hand up, the other to the right.
  for (const pose of [{ view: 'front' }, { view: 'side', face: 1 }, { view: 'side', face: -1 }]) {
    const clock = named('clock'), bare = { ...clock, body: { ...clock.body, eyes: { ...clock.body.eyes, style: 'none' } } };
    const hands = draw(bare, { ...pose, handTurns: [3 / 12, 0] }).px.filter(([, , tag]) => tag === '@K'), low = Math.max(...hands.map(([, r]) => r));
    const [hub] = hands.filter(([, r]) => r < low).map(([c]) => c), along = hands.filter(([, r]) => r === low).map(([c]) => c);
    assert.equal(Math.min(...along), hub, JSON.stringify(pose));
    assert.ok(Math.max(...along) > hub, JSON.stringify(pose));
  }
});

// Every look of somebody without arms: seen from the front and from the side, both ways, squashed, stretched, sitting, walking, and
// with every drawing of its own.
function* looksOf(design) {
  const { body } = design, shapes = shapesOf(design), none = id => armsKind(body) === 'none' || id?.arms === false;
  for (const view of ['front', 'side']) for (const face of [1, -1]) {
    const names = Object.entries((view === 'side' ? body.side : body)?.variants ?? {});
    if (none()) for (const shape of view === 'side' ? ['side', 'sideSquash'] : ['normal', 'squash', 'tall']) if (shapes[shape]) yield [shape, { view, face, ...shapes[shape] }];
    if (none()) for (const pose of [{ sit: true }, { legs: 'walk', stride: 1 }, { legs: 'walk', stride: 2 }]) yield [JSON.stringify(pose), { view, face, ...pose }];
    for (const [variant, its] of names) if (none(its) && its.art) yield [variant, { view, face, variant, bw: its.art[0].length, bh: its.art.length }];
  }
}
// The squares a turned part of it lies on.
const cellsOf = ({ px, pivot: [x, y], ox, oy, angle }) => px.map(([c, r]) => [c + 0.5 + ox, r + 0.5 + oy]).map(([a, b]) => [Math.floor(x + a * Math.cos(angle) - b * Math.sin(angle) + 1e-9), Math.floor(y + a * Math.sin(angle) + b * Math.cos(angle) + 1e-9)]);
test('what somebody without arms holds is right beside all that is drawn of it at that height, and over none of it', () => {
  const wrong = [];
  for (const design of drawn) for (const [look, pose] of looksOf(design)) for (const arm of ['R', 'L']) for (const hold of Object.keys(ITEMS)) {
    // (Its tail wags: that goes by behind what it holds. Wings that beat count in all their beats together.)
    const drawnIn = cycleFrame => draw(design, { ...pose, armR: 'hold', hold, holdArm: arm, cycleFrame }), rig = drawnIn(), beats = design.body.cycle ? [...new Set(design.body.cycle.variants)].map(drawnIn) : [rig];
    const its = squares({ px: beats.flatMap(({ layers }) => layers.filter(({ limb, of = limb }) => of?.kind !== 'tail').flatMap(({ px, limb }) => px ?? cellsOf(limb))) });
    const held = itemAt(hold, rig.hand[arm], pose.view === 'side' ? pose.face : arm === 'L' ? -1 : 1), over = held.filter(([c, r]) => its.has(`${c},${r}`)).length;
    const beside = held.some(([c, r]) => its.has(`${c - 1},${r}`) || its.has(`${c + 1},${r}`)) || ![...its.keys()].some(key => held.some(q => q[1] === +key.split(',')[1]));
    if (over || !beside) wrong.push(`${design.id} ${pose.view} ${pose.face} ${look}: ${hold} in ${arm} ${over ? `covers ${over}` : 'is in the air'}`);
  }
  assert.equal(wrong.length, 0, `${wrong.length}: ${wrong.filter((_, i) => i % Math.ceil(wrong.length / 12) === 0).join('; ')}`);
});

test('what they hold stays where it is while wings beat, legs walk and a tail wags', () => {
  for (const design of drawn) if (armsKind(design.body) === 'none') for (const view of ['front', 'side']) for (const arm of ['R', 'L']) for (const hold of ['file', null]) {
    const at = new Set(Array.from({ length: 24 }, (_, i) => buildCompanion(design, { view, face: 1, ...shapesOf(design)[view === 'side' ? 'side' : 'normal'], armL: 'side', armR: 'hold', hold, holdArm: arm, legs: 'walk', stride: i / 4, tail: Math.sin(i), time: 0 }, i * 130).hand[arm][0]));
    assert.equal(at.size, 1, `${design.id} ${view}, ${hold} in ${arm}: ${[...at]}`);
  }
});

test('in the deck chair, too, its drink covers nothing of it', async t => {
  for (const id of ['dog', 'hedgehog', 'baku', 'neko']) {
    const world = await live([id], { width: 1200, height: 900, size: 4, surfaces: [] });
    t.after(() => world.close());
    const me = world.me(id);
    await world.until(() => me.anchor && !me.moving);
    world.place(id, 'floor', 550);
    world.runtime.commands.run(me, g => chairBreak(g));
    await world.until(() => me.pose.hold === 'drink', 18000);
    await world.frame();
    const its = squares(me.rig), drink = itemAt('drink', me.rig.hand.R, 1);
    assert.deepEqual(drink.filter(([c, r]) => its.has(`${c},${r}`)), [], id);
    assert.ok(drink.some(([c, r]) => its.has(`${c - 1},${r}`)), `${id}: in the air`);
    await world.close();
  }
});

test('turned without a side view of its own, its eyes stay two and on its face', () => {
  for (const design of drawn) {
    const { body, moves } = design;
    if (body.side || body.eyes.style === 'none' || body.eyes.at.length < 2) continue;
    for (const shape of ['side', 'sideSquash', ...(moves?.no?.includes('lean') ? [] : ['lean'])]) {
      const pose = { view: 'side', eyes: 'center', armL: 'none', armR: 'none' }, face = squares(draw({ ...design, body: { ...body, eyes: { ...body.eyes, style: 'none' } } }, pose, shape));
      const all = squares(draw(design, pose, shape)), eyes = new Set([...all.keys()].filter(key => all.get(key) !== face.get(key)));
      assert.deepEqual([...eyes].filter(key => !face.has(key)), [], `${design.id} ${shape}: beside its face`);
      let parts = 0;
      while (eyes.size) {
        parts++;
        for (const next = [[...eyes][0]]; next.length;) {
          const key = next.pop(), [c, r] = key.split(',').map(Number);
          if (eyes.delete(key)) next.push(...[[c + 1, r], [c - 1, r], [c, r + 1], [c, r - 1]].map(String));
        }
      }
      assert.ok(parts >= 2, `${design.id} ${shape}: run together`);
    }
  }
});

// What lies around its sunglasses, on the face as that look draws it: whether it stands out from them, of each square beside them.
function aroundGlasses(design, look, view, now) {
  const figure = look.design || design, pose = { view, glasses: true, extra: look.extra }, shape = view === 'side' ? 'side' : 'normal';
  const marked = squares(draw(figure, { ...pose, eyeColors: { shades: '#FE01FE' } }, shape)), isGlass = key => ['#FE01FE', '#C4E8FF'].includes(marked.get(key)), around = [];
  const seen = new Map(draw(figure, { ...pose, eyeColors: eyeColorsIn(look, design, true) }, shape).px.map(([c, r, tag, ink]) => [`${c},${r}`, colorOf(tag, c, r, now, look, ink).slice(0, 7)]));
  for (const [key, tag] of marked) if (tag === '#FE01FE') {
    const [c, r] = key.split(',').map(Number);
    for (const beside of [[c + 1, r], [c - 1, r], [c, r + 1], [c, r - 1]].map(String)) if (seen.has(beside) && !isGlass(beside)) around.push(apart(seen.get(key), seen.get(beside)) >= 0.15);
  }
  return around.length < 4 ? [] : around;                  // (fewer are no face: a snail's are up on its stalks)
}
// A third of it, from the front and from the side together, and never next to nothing.
const share = around => (around.length ? around.filter(Boolean).length / around.length : 1);
const hidden = (design, look) => [0, 700, 1900].flatMap(now => {
  const both = ['front', 'side'].map(view => aroundGlasses(design, look, view, now)), shares = [both.flat(), ...both].map(share);
  return shares[0] < 1 / 3 || Math.min(...shares) < 0.2 ? [`${design.id} ${look.key} at ${now}: ${shares.map(n => n.toFixed(2))}`] : [];
});
const wearers = designs.filter(({ moves }) => !moves?.no?.includes('sunglasses'));

test('sunglasses show on every face, in every skin', () => {
  assert.deepEqual(wearers.flatMap(design => skinsFor(design).flatMap(key => { const look = lookFor(design, key); return [...hidden(design, look), ...hidden(design, evilLook(design, look))]; })), []);
});

test('sunglasses show on a face somebody painted, too, and are black wherever black shows', () => {
  const black = '#121212', made = eyes => eyes?.shades ?? black;
  for (const design of wearers) for (const [tone, shade] of [['#0B0B10', false], ['#101626', false], ['#F4E9D8', true], ['#C0392B', true]]) {
    const { body } = design, letters = Object.keys(body.palette ?? {}), key = 'my-painted00001', mine = skin => lookFor({ ...design, skins: { ...design.skins, [key]: { label: 'Mine', ...skin } } }, key);
    // All of it in one color, chosen; and the same painted square by square.
    const all = Object.fromEntries(letters.map(letter => [letter, tone])), looks = letters.length ? [mine({ colors: all })] : [];
    if (body.art) {
      const painted = ({ art }) => art.map(row => row.replace(/[^.]/g, 'a')), side = body.side?.art && { side: painted(body.side) };
      looks.push(mine({ ink: { colors: { a: tone }, plain: all, drawings: { front: painted(body), ...side } } }));
    }
    for (const look of looks) {
      assert.deepEqual(hidden(design, look), [], tone);
      if (['front', 'side'].some(view => aroundGlasses(design, look, view, 0).length)) assert.equal(made(eyeColorsIn(look, design, true)) === black, shade, `${design.id} ${tone}`);
    }
  }
  assert.equal(made(eyeColorsIn(lookFor(named('hannah'), 'red'), named('hannah'), true)), black);
  assert.notEqual(made(eyeColorsIn(lookFor(named('tux')), named('tux'), true)), black);
});

test('on screen it wears those its face asks for, also after another skin is put on', async t => {
  const world = await live(['hannah'], { surfaces: [] });
  t.after(() => world.close());
  const me = world.me('hannah'), lenses = () => new Set(me.rig.px.map(([, , tag]) => tag).filter(tag => tag === '#121212' || tag === LIGHT_GLASSES));
  await world.until(() => me.anchor && !me.moving);
  for (const [skin, tone] of [['original', LIGHT_GLASSES], ['red', '#121212'], ['original', LIGHT_GLASSES]]) {
    world.runtime.setCompanion('hannah', { skin });
    me.pose.glasses = true;
    await world.frame();
    assert.deepEqual([...lenses()], [tone], skin);
  }
});

test('a head that is tipped up leaves no gap at its neck', () => {
  const design = named('unicorn'), { neck } = design.body.side, [[c0, c1, row]] = neck.head, up = squares(draw(design, { view: 'side', nod: -0.45 })), level = squares(draw(design, { view: 'side' }));
  const top = Math.min(...[...level.keys()].map(key => +key.split(',')[1])), left = -Math.floor(shapesOf(design).side.bw / 2);
  for (let c = left + c0; c <= left + c1; c++) if (level.has(`${c},${top + row}`) && level.has(`${c},${top + row + 1}`)) assert.ok(up.has(`${c},${top + row}`), `column ${c}`);
});

test('a nightcap lies over no eye on a stalk', () => {
  const design = named('mantis-shrimp'), { body } = design;
  for (const view of ['front', 'side']) for (const capDown of [false, true]) {
    const { art } = view === 'side' ? body.side : body, worn = squares(draw(design, { view, capDown, outfit: { body: 'none', head: 'nightcap' } }));
    const { bw, bh, leg } = shapesOf(design)[view === 'side' ? 'side' : 'normal'];
    // (Its eyes are the squares with the letters 1 to 8, which change color all the time.)
    art.forEach((row, r) => [...row].forEach((ch, c) => { if (/[1-8]/.test(ch)) assert.match(worn.get(`${c - Math.floor(bw / 2)},${r - bh - leg}`), /^@/, `${view} ${c},${r}`); }));
  }
});

test('whoever sits has its tail on the ground, not in it', () => {
  for (const design of drawn) {
    const { side } = design.body, sit = side?.variants?.sit;
    if (!side?.tail || !sit || sit.tail === false) continue;
    const { layers } = buildCompanion(design, { view: 'side', face: 1, variant: 'sit', bw: sit.art[0].length, bh: sit.art.length, leg: 0, legs: 'stand', armL: 'side', armR: 'side', time: 0 }, 0);
    for (const { limb } of layers) if (limb?.kind === 'tail') {
      const low = Math.max(...limb.px.flatMap(([c, r]) => [[0, 0], [1, 0], [0, 1], [1, 1]].map(([a, b]) => limb.pivot[1] + (c + a + limb.ox) * Math.sin(limb.angle) + (r + b + limb.oy) * Math.cos(limb.angle))));
      assert.ok(low <= 0.3, `${design.id}: ${low.toFixed(2)} squares into the ground`);
    }
  }
});

test("Dracula crawls over the ground with all he has on, whichever way", async t => {
  for (const [from, to] of [[770, 365], [365, 770]]) for (const head of ['nightcap', 'none']) {
    const world = await live(['dracula'], { width: 1200, height: 900, size: 6, surfaces: [] });
    t.after(() => world.close());
    const me = world.me('dracula');
    await world.until(() => me.anchor && !me.moving);
    world.runtime.setCompanion('dracula', { outfit: { head } });
    world.place('dracula', 'floor', from);
    let crawls = false, there = false, deepest = 0;
    world.runtime.commands.run(me, async g => { crawls = true; await travelTo({ ledge: FLOOR, dx: to, rest: 'stand' }, g, 'facedown'); there = true; });
    for (let k = 0; k < 600 && !there; k++) {
      await world.frame();
      if (!crawls || !me.pose.variant) continue;
      const { s, rig, rot } = me, middle = middleRow(rig);
      for (const [c, r] of rig.px) for (const [x, y] of [[c, r], [c + 1, r], [c, r + 1], [c + 1, r + 1]]) deepest = Math.max(deepest, (middle + x * Math.sin(rot) + (y - middle) * Math.cos(rot)) * s - me.jump);
    }
    assert.ok(there && deepest <= 1, `to ${to} in ${head}: ${deepest.toFixed(1)} pixels into the ground`);
    await world.close();
  }
});
