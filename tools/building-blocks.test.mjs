import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { setFlagsFromString } from 'node:v8';
import { runInNewContext } from 'node:vm';
import { scene, time, pass, interrupt } from './lib/playerstage.mjs';
import { bringBlocks } from '../engine/own-blocks.js';
import { blockKey } from '../engine/building.js';
import { blockChoice } from '../engine/made-name.js';
import { blockOf } from '../engine/own-file.js';

const { kindOf, drawBlock, blockWork } = await import('../engine/abilities/playerblocks.js');
const { env, startRun, Cancelled } = await import('../engine/core.js');
const { props } = await import('../engine/stage.js');
const { blockPicture } = await import('../ui/blocks.js');
const { fort } = await import('../engine/abilities/playerfort.js');
const stripe = JSON.parse(readFileSync(new URL('./blocks/stripe.json', import.meta.url))).block;
const choice = blockChoice(stripe.id);
const made = color => blockOf({ ...stripe, colors: { ...stripe.colors, a: color } });
const canvas = () => {
  const calls = [];
  const ctx = { setTransform() {}, scale() {}, clearRect() {}, save() {}, restore() {}, rotate(a) { calls.push(a); }, translate(...xy) { calls.push(xy); },
    fillRect(...rect) { calls.push([this.fillStyle, ...rect]); }, drawImage(...args) { calls.push(args); } };
  return { calls, ctx, getContext: () => ctx };
};
function picture(me, options = {}) {
  const { ctx, calls } = canvas();
  drawBlock(me, 50, 40, { ctx, ...options });
  return calls;
}
test.beforeEach(t => {
  const old = document.createElement;
  document.createElement = canvas;
  t.after(() => { bringBlocks([]); document.createElement = old; });
});

test('a fresh list checks copies from outside and takes a snapshot of their pixels', () => {
  const [me] = scene(), incoming = structuredClone(stripe);
  me.block = choice;
  bringBlocks([incoming]);
  const first = kindOf(me);
  incoming.rows[0] = '..........';
  assert.deepEqual(first, stripe);
  bringBlocks([incoming]);
  assert.notEqual(kindOf(me), first);
  bringBlocks([null, 'bad', choice, { ...incoming, rows: [] }]);
  assert.equal(kindOf(me), 'own');
});

test('one transparent tile per height, in order, even pressed, stretched, tiny and turned', () => {
  const [me] = scene(), block = blockOf({ ...stripe, rows: Array.from({ length: 7 }, (_, i) => 'a'.repeat(i + 4).padEnd(10, '.')) });
  bringBlocks([block]);
  me.block = choice;
  assert.equal(kindOf(me), block);
  const seen = new Set();
  for (const flat of [-40, -3, -2, -1, 0, 0.5, 1, 2, 3, 4, 4.5, 30]) {
    const high = Math.max(3, Math.min(10, 7 - flat)), h = Math.round(high), { ctx, calls } = canvas();
    drawBlock(me, 50, 40, { ctx, rot: 1, size: 0.125, flat });
    assert.equal(ctx.imageSmoothingEnabled, false);
    const tile = calls[3][0];
    assert.deepEqual(calls, [[50, 38.25], 1, [0, 1.75], [tile, -2.5, -high / 2, 5, high / 2]]);
    assert.equal(tile, picture(me, { kind: choice, flat: 7 - h, mood: 'falls' })[1][0]);
    assert.deepEqual([tile.width, tile.height], [10, h]);
    assert.deepEqual(tile.calls, Array.from({ length: h }, (_, r) => Array.from({ length: 4 + Math.round(6 * r / (h - 1)) }, (_, c) => [stripe.colors.a, c, r, 1, 1])).flat());
    seen.add(tile);
  }
  assert.equal(seen.size, 8);
  for (const size of [0, -1]) assert.deepEqual(picture(me, { size }), []);
});

test('unknown names draw its own colors everywhere, gifts draw the friend, giant pixels stay plain', () => {
  const [me, friend] = scene({ others: [120] }), own = picture(me, { kind: 'own' });
  assert.ok(own.length > 2);
  for (const kind of ['outside', 'constructor', '__proto__', 'toString', choice, {}, null]) {
    me.block = kind;
    assert.equal(kindOf(me), 'own');
    assert.deepEqual(picture(me), own);
    assert.deepEqual(picture(me, { kind }), own);
    assert.deepEqual(blockPicture(me, kind).canvas.calls, blockPicture(me, 'own').canvas.calls);
  }
  bringBlocks([blockOf(stripe)]);
  me.block = friend.block = choice;
  assert.equal(blockPicture(me, choice).canvas.calls[1][0], picture(me)[1][0]);
  assert.equal(blockPicture(me, choice).canvas.calls[1][0].width, 10);
  friend.look = { ...friend.look, color: () => '#0088CC' };
  assert.deepEqual(picture(me, { of: friend }), picture(friend, { kind: 'own' }));
  assert.notDeepEqual(picture(me, { of: friend }), own);
  const cloth = '#CC8833';
  assert.deepEqual(picture(me, { cloth }), picture(me, { kind: 'linen', cloth }));
});

test('a bridge keeps each block through edits, deletion and the fall', () => {
  const [me] = scene(), work = blockWork(me, () => ({ x: 200, y: 120 }));
  me.block = choice;
  const missing = work.put(-10, 7), a = made('#FA0000'), b = made('#FB0000');
  bringBlocks([a]);
  const first = work.put(0, 7), was = blockKey(choice);
  bringBlocks([b]);
  assert.notEqual(was, blockKey(choice));
  assert.equal(blockKey(first.kind), was);
  work.put(10, 7);
  bringBlocks([]);
  assert.equal(missing.kind, 'own');
  assert.equal(kindOf(me), 'own');
  const ctx = env.ctx, tiles = [];
  try {
    env.ctx = { ...canvas().ctx, drawImage(tile) { tiles.push(tile.calls[0][0]); } };
    work.draw(time() + 200);
    work.loosen(first);
    work.draw(time() + 216);
    assert.deepEqual(tiles, ['#FA0000', '#FB0000', '#FA0000', '#FB0000']);
  } finally { env.ctx = ctx; props.clear(); }
});

test('the bed stays a bed and the wall sheet distinguishes two pictures with the same id', async () => {
  const { makeBed, bedOfOne, makeWall, wallPlaces } = await import('../engine/abilities/playerbedparts.js');
  const [me] = scene(), at = { ledge: me.anchor.ledge, x: me.x }, plan = bedOfOne(), before = env.ctx;
  me.block = choice;
  const first = blockOf(stripe), second = made('#123456');
  bringBlocks([first]);
  const bed = makeBed(me, at, plan), wall = makeWall(me, at, wallPlaces(plan));
  bed.stands(); wall.stands();
  const drawn = [];
  try {
    env.ctx = new Proxy({ drawImage: tile => drawn.push(tile) }, { get: (o, k) => o[k] ?? before[k] });
    bed.draw?.(time()); bed.drawFront?.(time());
    assert.ok(!drawn.some(tile => tile.width === 10 && tile.height === 7));
    wall.drawFront(time());
    const sheet = drawn.at(-1), n = sheet.calls.length;
    bringBlocks([second]);
    wall.drawFront(time());
    assert.equal(sheet.calls.length, n);
    assert.ok(wall.blocks.every(b => b.kind === first));
    wall.blocks[0].kind = kindOf(me);
    bringBlocks([]);
    wall.drawFront(time());
    const colors = sheet.calls.slice(n).flatMap(([tile]) => tile?.calls ? [tile.calls[0][0]] : []);
    assert.ok(colors.includes('#123456') && colors.includes(first.colors.a));
  } finally { env.ctx = before; props.clear(); }
});

test('a sleeping fort and its falling pieces keep the first picture', async () => {
  const [me] = scene(), first = blockOf(stripe);
  me.block = choice;
  bringBlocks([first]);
  fort.sleep.fallAsleep(startRun(me)).catch(error => { if (!(error instanceof Cancelled)) throw error; });
  await pass(14000);
  const standing = [...props].find(p => p.kind === 'cushionfort');
  for (const list of [[made('#345678')], []]) {
    bringBlocks(list);
    await pass(100);
    assert.ok(props.has(standing));
    for (const c of [...standing.walls, ...standing.top]) assert.equal(c.kind, first);
  }
  standing.falls();
  const loose = [...props].find(p => p.kind === 'blocks');
  assert.ok(loose.list.length && loose.list.every(b => b.kind === first));
  await interrupt(me);
  await pass(3500);
});

test('after the last use, neither the block nor its cached picture is kept', async () => {
  setFlagsFromString('--expose-gc');
  const gc = runInNewContext('gc');
  const refs = (() => {
    const block = blockOf(stripe);
    bringBlocks([block]);
    const tile = picture({ s: 1, block: choice })[1][0];
    bringBlocks([]);
    return [new WeakRef(block), new WeakRef(tile)];
  })();
  await new Promise(done => setImmediate(done));
  gc();
  assert.ok(refs.every(ref => !ref.deref()));
});
