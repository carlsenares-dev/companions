// The Mona Lisa's eyes are on the pointer all the time, whatever she's doing, and she smiles only while nobody looks. The landscape
// behind her is the picture's, and goes with the frame; wherever a move with it is cut short, she has both round her again.
//   node --test tools/mona-lisa.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { makeStage, ability, loadAbilities, props, FLOOR } from './lib/pretend-stage.mjs';

const { pointerInput, resetPointer } = await import('../engine/pointer.js');
const { buildCompanion } = await import('../engine/rig.js');
const { travelTo } = await import('../engine/travel.js');
const { LAND, pictureProp } = await import('../engine/abilities/monaparts.js');
const { cleanDesign } = await import('../engine/design-check.js');
const mona = JSON.parse(readFileSync(new URL('../companions/mona-lisa/design.json', import.meta.url), 'utf8'));
await loadAbilities({ 'mona-lisa': mona });

const DARK = '@s', MOUTH = '@N', CORNER = '@m';
// Her drawing just now: { 'column,row': tag }, rows from her feet up.
const drawn = me => Object.fromEntries(buildCompanion(me.design, { ...me.pose, outfit: me.outfit, view: me.view, face: me.face, ...me.shape }, 0).px.map(([c, r, tag]) => [`${c},${r}`, tag]));
// Where the dark of her eyes is, as columns and rows in her drawing.
const pupils = me => Object.entries(drawn(me)).filter(([, tag]) => tag === DARK).map(([at]) => at.split(',').map(Number)).sort((a, b) => a[0] - b[0]);
const stand = () => { const stage = makeStage({ s: 3, w: 400, h: 200, seed: 'mona' }), me = stage.add(mona, 'floor', 200); resetPointer(); return { stage, me, look: (x, y) => pointerInput({ type: 'move', x: me.x + x, y: me.y + y }, stage.now()) }; };

test('her eyes go to the side the pointer is on, and up and down with it', () => {
  const { stage, me, look } = stand();
  try {
    look(400, -30); const right = pupils(me);
    look(-400, -30); const left = pupils(me);
    look(10, -500); const up = pupils(me);
    look(10, 400); const down = pupils(me);
    assert.equal(right.length, 2);
    assert.deepEqual(left, right.map(([c, r]) => [c - 1, r]));
    assert.deepEqual([up[0][1], down[0][1]], [right[0][1] - 1, right[0][1] + 1]);
    // Shut, they're shut.
    me.pose.eyes = 'closed'; assert.deepEqual(pupils(me), []);
    // Side-on she sees it behind her, too.
    Object.assign(me.pose, { eyes: 'center' }); Object.assign(me, { view: 'side', face: 1, shape: { ...me.shapes.side } });
    look(400, -30); const ahead = pupils(me);
    look(-400, -30); const behind = pupils(me);
    assert.deepEqual(behind, ahead.map(([c, r]) => [c - 1, r]));
  } finally { stage.done(); }
});

test('a look of her own waits until the pointer has been still for a moment', async () => {
  const { stage, me, look } = stand();
  try {
    look(400, -30); const right = pupils(me);
    me.pose.eyes = 'left'; assert.deepEqual(pupils(me), right);
    await stage.play(3000); assert.deepEqual(pupils(me), right.map(([c, r]) => [c - 1, r]));
  } finally { stage.done(); }
});

test('she smiles as long as nobody looks', async () => {
  const { stage, me, look } = stand(), smiles = () => { const tags = Object.values(drawn(me)); assert.ok(tags.includes(MOUTH)); return tags.includes(CORNER); };
  try {
    assert.equal(smiles(), true, 'no pointer');
    look(60, -30); assert.equal(smiles(), false, 'it moves near her');
    await stage.play(3000); assert.equal(smiles(), true, 'it is still');
    look(62, -30); assert.equal(smiles(), false, 'it moves again');
    look(590, -30); assert.equal(smiles(), true, 'it is far away');
  } finally { stage.done(); }
});

test('what she leaves free of the landscape is the same as in the picture without her', () => {
  const { art } = mona.body;
  let seen = 0;
  LAND.forEach((row, r) => [...row].forEach((ch, c) => { const there = art[r + 1][c + 1]; assert.notEqual(there, '.'); if (/\d/.test(there)) { seen++; assert.equal(there, ch, `${c}, ${r}`); } }));
  assert.ok(seen > 20);
  for (const ch of LAND.join('')) assert.ok(mona.body.palette[ch]);
});

test('without her frame she is without the landscape, too', () => {
  const { stage, me } = stand(), has = () => Object.values(drawn(me)).some(tag => /^@[\dGgd]$/.test(tag));
  try {
    assert.equal(has(), true);
    me.frameAt = pictureProp(me, () => null); assert.equal(has(), false);
    props.delete(me.frameAt); assert.equal(has(), true);
  } finally { stage.done(); }
});

test('cut short anywhere, she has her frame round her, and nothing hangs there', async () => {
  const frame = Object.fromEntries([...'Ggd123456'].map(ch => [ch, 0]));
  for (const row of mona.body.art) for (const ch of row) if (ch in frame) frame[ch]++;
  for (const key of ['monaframe', 'monamissing', 'monastill', 'monastolen', 'monapaints']) for (let at = 150; at < 9000; at += 900) {
    const { stage, me } = stand(), what = `${key}, cut short after ${at} ms`;
    try {
      const { idle } = ability(key);
      stage.run(me, g => (idle ? idle(g) : travelTo({ ledge: FLOOR, dx: 900, rest: 'stand' }, g, key)));
      await stage.play(at);
      stage.run(me, async () => {});
      await stage.play(100);
      const tags = Object.values(drawn(me));
      for (const [ch, n] of Object.entries(frame)) assert.equal(tags.filter(t => t === '@' + ch).length, n, what);
      assert.deepEqual([...props].map(p => p.kind), [], what);
      assert.deepEqual([me.alpha, me.jump, me.rot, me.moving, me.pose.legs, me.pose.variant], [1, 0, 0, false, 'stand', null], what);
      assert.deepEqual(stage.errors, [], what);
    } finally { stage.done(); }
  }
});

test('only our own designs name something they do all the time', () => {
  assert.equal(cleanDesign(mona, { made: false }).design.moves.always, 'monaeyes');
  assert.equal(cleanDesign({ ...mona, id: undefined, group: undefined }, { made: true }).design.moves?.always, undefined);
});
