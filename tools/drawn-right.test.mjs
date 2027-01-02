// What a drawing got wrong once and nobody saw for a while: letters and hands the wrong way round, things held in thin air, eyes
// run together, black on black. Each is looked for in every companion, so a new one can't bring it back.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { live, WINDOW } from './lib/live.mjs';   // (a page to draw on: first)
import { buildCompanion, shapesOf } from '../engine/rig.js';
import { armsKind } from '../engine/arms.js';
import { ZED } from '../engine/props.js';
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

test('what somebody without arms holds is right beside it', () => {
  for (const design of drawn) {
    if (armsKind(design.body) !== 'none') continue;
    for (const view of design.body.side ? ['front', 'side'] : ['front']) {
      const rig = draw(design, { view, armR: 'hold' }), [c, r] = rig.hand.R, outline = rig.px.filter(q => q[1] === r).map(q => q[0]);
      assert.ok(outline.length && c - Math.max(...outline) <= 1, `${design.id} ${view}: ${c - Math.max(...outline)} squares off at row ${r}`);
    }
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

test('sunglasses show on every face', () => {
  for (const design of designs) {
    if (design.moves?.no?.includes('sunglasses')) continue;
    const { eyes, palette = {} } = design.body, face = squares(draw(design, { eyes: 'closed' })), worn = draw(design, { glasses: true });
    const glasses = new Set(worn.px.filter(([, , tag]) => [eyes.shades ?? '#121212', '#2E2E2E', '#C4E8FF'].includes(tag)).map(([c, r]) => `${c},${r}`)), around = [];
    for (const key of glasses) {
      const [c, r] = key.split(',').map(Number);
      for (const beside of [[c + 1, r], [c - 1, r], [c, r + 1], [c, r - 1]].map(String)) {
        const tag = glasses.has(beside) ? null : face.get(beside), tone = tag?.[0] === '@' ? palette[tag.slice(1)] : tag;
        if (/^#\w{6}$/.test(tone ?? '')) around.push(contrast(tone, eyes.shades ?? '#121212') >= 1.5);
      }
    }
    assert.ok(!around.length || around.filter(Boolean).length >= around.length / 3, `${design.id}: ${around.filter(Boolean).length} of ${around.length} squares around them differ`);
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
