import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { makeStage, props, ability, loadAbilities } from './lib/pretend-stage.mjs';
import { makeCompanion, rigOf, setShape, snapShape } from '../engine/companion.js';
import { travelTo } from '../engine/travel.js';
import { play } from '../engine/pointer-play.js';
import { pointerInput, resetPointer } from '../engine/pointer.js';
import { evilLook, lookFor, skinsFor } from '../engine/skins.js';

const read = id => JSON.parse(readFileSync(new URL(`../companions/${id}/design.json`, import.meta.url), 'utf8'));
const design = read('lucky-cat'), midas = read('midas');
await loadAbilities([design, midas]);
const coins = () => [...props].filter(p => p.kind === 'kobanCoin');

test('the reaching and file-holding arm pivots inside the porcelain shoulder', () => {
  const cat = makeCompanion(design, 3);
  for (const pose of ['reach', 'hold']) {
    cat.pose.armR = pose;
    if (pose === 'hold') cat.pose.hold = 'file';
    const rig = rigOf(cat, 1000);
    const arms = rig.layers.find(layer => (layer.limb ?? layer.of)?.kind === 'arm');
    const limb = arms.limb ?? arms.of;
    const [col, row] = limb.pivot.map(Math.floor);
    assert.ok(rig.layers.some(layer => !layer.of && layer.px?.some(([c, r]) => c === col && r === row)), pose);
    assert.equal(rig.holder, 'L');
  }
});

test('the raised profile paw is ahead of the face in both directions', () => {
  const cat = makeCompanion(design, 3);
  for (const face of [1, -1]) {
    setShape(cat, 'side', 'side', face);
    snapShape(cat);
    const rig = rigOf(cat, 1000), body = rig.layers.flatMap(layer => layer.px ?? []);
    const front = Math.max(...body.filter(([, r]) => r >= rig.top + 2 && r <= rig.top + 6).map(([c]) => c * face));
    const [col, row] = rig.hand.R;
    assert.ok(col * face >= front + 2);
    assert.ok(row >= rig.top + 2 && row <= rig.top + 5);
  }
});

test('a guest steps back for the biggest coin and gets its place back', async () => {
  for (const cut of [false, true]) {
    const stage = makeStage({ s: 3 }), cat = stage.add(design, 'floor', 100), guest = stage.add(midas, 'floor', 130);
    const start = guest.x;
    try {
      stage.run(cat, g => ability('kobancall').idle(g));
      assert.ok(await stage.play(9000, () => coins().some(p => p.size >= 1.8)));
      const seat = guest.anchor.dx;
      assert.ok(guest.x < start - 3, 'the guest walks over');
      assert.ok(await stage.play(1200, () => guest.anchor.dx > seat + 3), 'the guest steps back');
      if (cut) stage.run(cat, async () => {});
      let was = guest.x, most = 0;
      assert.ok(await stage.play(9000, () => { most = Math.max(most, Math.abs(guest.x - was)); was = guest.x; return !cat.busy && !guest.busy; }));
      if (!cut) assert.ok(most <= 3, `it walks back, and doesn't jump: ${most}`);
      assert.equal(guest.anchor.dx, seat);
      assert.deepEqual([cat.pose.armL, coins(), stage.errors], ['side', [], []]);
    } finally { stage.done(); }
  }
});

test('the coin ride settles on its target shelf after that shelf moves', async () => {
  const stage = makeStage({ s: 3, windows: [{ id: 'target', x1: 120, x2: 180, rise: 35 }] });
  const cat = stage.add(design, 'floor', 95), ledge = stage.ledge('target');
  try {
    stage.run(cat, g => travelTo({ ledge, dx: 90, rest: 'stand' }, g, 'kobanslide'));
    assert.ok(await stage.play(4000, () => coins().some(p => p.flat)));
    stage.wins[0].x1 += 15;
    stage.wins[0].x2 += 15;
    assert.ok(await stage.play(5000, () => !cat.busy));
    assert.equal(cat.anchor.ledge.id, 'target');
    assert.equal(cat.x, ledge.geom().x1 + 90);
    assert.deepEqual([cat.y, cat.jump, coins(), stage.errors], [ledge.geom().y, 0, [], []]);
  } finally { stage.done(); }
});

test('a click cuts the pointer beckon before the coin reaches the paw', async () => {
  const stage = makeStage({ s: 3 }), cat = stage.add(design, 'floor', 100);
  resetPointer();
  try {
    pointerInput({ type: 'move', x: cat.x + 78, y: cat.y - 54 });
    await stage.play(1500);
    stage.run(cat, g => play(g));
    assert.ok(await stage.play(2000, () => coins().some(p => p.alpha > 0.4)));
    pointerInput({ type: 'down', x: cat.x + 78, y: cat.y - 54 });
    assert.ok(await stage.play(180, () => !cat.busy));
    assert.deepEqual([cat.pose.armL, coins(), stage.errors], ['side', [], []]);
  } finally { resetPointer(); stage.done(); }
});

test('it keeps its eyes closed in every skin, and as an evil one it opens them, red', () => {
  const cat = makeCompanion(design, 3);
  for (const key of skinsFor(design)) for (const view of ['normal', 'side']) for (const face of [1, -1]) {
    const look = lookFor(design, key), evil = evilLook(design, look);
    setShape(cat, view, view === 'side' ? 'side' : 'front', face);
    snapShape(cat);
    const squares = rigOf(cat, 1000).layers.flatMap(layer => layer.px ?? []), of = letter => squares.filter(([, , tag]) => tag === `@${letter}`);
    const color = (look, [c, r, tag]) => look.color(tag, c, r, 1000), eyes = view === 'side' ? 1 : 2, where = `${key}, ${view}, ${face}`;
    assert.deepEqual([of('L').length, of('M').length, of('N').length], [3 * eyes, eyes, eyes], where);
    if (!look.design) for (const [mine, like] of [['L', 'D'], ['M', 'J'], ['N', 'J']]) for (const square of of(mine)) assert.equal(color(look, square), color(look, [square[0], square[1], `@${like}`]), `${where}: ${mine}`);
    for (const square of [...of('L'), ...of('M')]) assert.equal(color(evil, square), '#FF3030', where);
    for (const square of of('N')) assert.equal(color(evil, square), '#9E0000', where);
    for (const square of of('D')) assert.equal(color(evil, square), color(look, square), `${where}: its nose stays`);
  }
});
