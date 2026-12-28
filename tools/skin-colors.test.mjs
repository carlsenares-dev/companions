import test from 'node:test';
import assert from 'node:assert/strict';
import { live, designs, ids } from './lib/live.mjs';
import { lookFor, evilLook, skinsFor } from '../engine/skins.js';
import { GLITCH_SCHEMES, BUG_LOOKS, makePest } from '../engine/pestkinds.js';
import { blit } from '../engine/pixels.js';
import { env } from '../engine/core.js';

const HEX = /^#[\dA-F]{6}([\dA-F]{2})?$/i;

// Every other glitch stays away while fn runs, so this is the one that turns up.
async function onlyGlitch(look, fn) {
  const weights = Object.entries(GLITCH_SCHEMES).map(([k, scheme]) => [scheme, scheme.w, k]);
  for (const [scheme, , k] of weights) scheme.w = k === look ? 1 : 0;
  try { return await fn(); } finally { for (const [scheme, w] of weights) scheme.w = w; }
}

// One Show me, start to end, in a skin: the screen has to go on being drawn all the way.
async function playsOn(id, key, { skin = 'rainbow', others = [] } = {}) {
  const world = await live([id, ...others]);
  try {
    world.runtime.setCompanion(id, { skin });
    await world.play(1500);
    [id, ...others].forEach((who, k) => world.place(who, 'window', 600 + k * 160));
    let drawn = 0, over = null;
    world.runtime.on('frame', () => { drawn++; });
    world.runtime.showMe.run(id, key).then(played => { over = played; });
    for (let last = -1; over === null && drawn > last && world.now < 1e6;) { last = drawn; await world.play(200); }
    assert.deepEqual(world.errors.map(String), [], `${id}: ${key}`);
    assert.equal(over, true, `${id}: ${key} stopped the drawing`);
  } finally { await world.close(); }
}

test('a slime swallows a rainbow glitch', () => onlyGlitch('rainbow', () => playsOn('slime', 'pests:glitch', { skin: 'original' })));
test('a rainbow jellyfish dazzles a bug', () => playsOn('jellyfish', 'pests:bug'));
test('a rainbow hut hatches a little one', () => playsOn('chicken-hut', 'littlehut'));
test('a rainbow fox taps a friend', () => playsOn('fox', 'tailtap', { others: ['bit'] }));

test('every color of every skin and pest is a hex color', () => {
  const odd = new Set(), check = (color, where) => { if (!HEX.test(color)) odd.add(`${where}: ${color}`); };
  for (const id of ids) {
    const design = designs[id], body = design.body, limbs = ['arms', 'legs', 'hands', 'feet', 'body', 'main'];
    const keys = [...Object.keys(body.palette || {}), ...limbs];
    for (const skin of skinsFor(design)) {
      for (const look of [lookFor(design, skin), evilLook(design, lookFor(design, skin))]) {
        for (const k of ['main', 'eye', 'closed']) check(look[k], `${id} ${skin} ${k}`);
        for (const role of ['', '^', '_', '~', '+']) for (const k of keys) for (const now of [0, 1234, 98765]) check(look.color(`@${role}${k}`, 3, -5, now), `${id} ${skin} @${role}${k}`);
      }
    }
  }
  for (const [type, looks] of [['bug', BUG_LOOKS], ['glitch', GLITCH_SCHEMES]]) {
    for (const look of Object.keys(looks)) for (const color of makePest(type, { look, seed: 7 }).colors) check(color, `${type} ${look}`);
  }
  assert.deepEqual([...odd].slice(0, 12), []);
});

test('a drawing takes any CSS color, with or without a look', () => {
  const filled = [], ctx = { set fillStyle(c) { filled.push(c); }, fillRect() {} }, before = env.ctx;
  const colors = ['#123456', '#12345678', 'hsl(120 82% 60%)', 'rgba(1, 2, 3, 0.5)', 'white'];
  env.ctx = ctx;
  try {
    for (const look of [null, lookFor(designs.bit, 'rainbow')]) {
      filled.length = 0;
      blit(colors.map((c, i) => [i, 0, c]), 0, 0, 1, 0, look);
      assert.deepEqual(filled, colors);
    }
  } finally { env.ctx = before; }
});
