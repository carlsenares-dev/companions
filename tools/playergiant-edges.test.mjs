// The two sets of edges the giant of the player skins has (engine/abilities/playergiantbody.js: soft ones on the move, crisp ones at rest),
// with what is painted followed through all of its canvases: how it goes from one to the other, and what is kept for it.
//   node --test tools/playergiant-edges.test.mjs
import assert from 'node:assert/strict';
import test from 'node:test';

const load = name => import(new URL('../' + name, import.meta.url));
const canvases = [];
function canvas() {
  let x = 0, y = 0, sx = 1, sy = 1;
  const stack = [], rects = [], draws = [];
  const ctx = {
    globalAlpha: 1, rects, draws,
    save() { stack.push([x, y, sx, sy, this.globalAlpha]); },
    restore() { [x, y, sx, sy, this.globalAlpha] = stack.pop(); },
    translate(dx, dy) { x += dx * sx; y += dy * sy; },
    scale(kx, ky) { sx *= kx; sy *= ky; },
    setTransform(kx, _a, _b, ky, dx, dy) { [sx, sy, x, y] = [kx, ky, dx, dy]; },
    rotate() {}, beginPath() {}, rect() {}, clip() {},
    clearRect() { rects.length = 0; draws.length = 0; },
    fillRect(l, t, w, h) { rects.push({ l: x + l * sx, t: y + t * sy, w: w * sx, h: h * sy, color: this.fillStyle, alpha: this.globalAlpha }); },
    drawImage(source, l, t, w, h) { draws.push({ source, l: x + l * sx, t: y + t * sy, w: w * sx, h: h * sy, alpha: this.globalAlpha }); }
  };
  const out = { width: 0, height: 0, getContext: () => ctx };
  canvases.push(out);
  return out;
}
globalThis.document = { createElement: canvas };
let now = 1000;
performance.now = () => now;
const { env } = await load('engine/core.js');
const { initWorld } = await load('engine/world.js');
const { props } = await load('engine/stage.js');
const { makeCompanion } = await load('engine/companion.js');
const { giantOf, takeApart } = await load('engine/abilities/playergiantbody.js');
const { drawBlock, BLOCKS } = await load('engine/abilities/playerblocks.js');
const { toLinear } = await load('engine/color.js');
const { testDesign } = await load('tools/skin/test-design.mjs');

function setup(u = 4, dpr = 1) {
  canvases.length = 0; props.clear(); now = 1000;
  Object.assign(env, { W: 3400, H: 1600, S: u, dpr, ctx: canvas().getContext() });
  initWorld({ snapshot: () => ({ surfaces: [], floor: { y: 1450, x1: 0, x2: 3400 }, viewport: { width: 3400, height: 1600 } }) });
  return Object.assign(makeCompanion(testDesign('gardener'), u), { x: 900, y: 1450, block: 'own' });
}
const over = (source, dest) => source + dest * (1 - source);
function opacityAt(ctx, x, y) {
  let result = 0;
  for (const { l, t, w, h, color, alpha } of ctx.rects) {
    if (x >= l && x < l + w && y >= t && y < t + h) result = over(alpha * (color.length === 9 ? parseInt(color.slice(7), 16) / 255 : 1), result);
  }
  for (const { source, l, t, w, h, alpha } of ctx.draws) {
    assert.ok(source.width && source.height, 'drawn source must still have a backing size');
    if (x >= l && x < l + w && y >= t && y < t + h) result = over(alpha * opacityAt(source.getContext(), (x - l) * source.width / w, (y - t) * source.height / h), result);
  }
  return result;
}
const draw = (giant, delta) => { now += delta; env.ctx.draws.length = 0; giant.draw(now); return env.ctx.draws.slice(); };
function built(me, at, u = me.s, made = takeApart(me)) {
  const giant = giantOf(me, () => at, u, 1, made, { fly: 100, takes: 100 });
  draw(giant, 205); draw(giant, 16);
  assert.equal(giant.phase, 'stands');
  return giant;
}

// Until its edges are crisp again.
const rests = (giant, ms = 1200) => { for (let t = 0; t < ms; t += 16) draw(giant, 16); };

test('a see-through block that moves is as bright at its edge as in its middle', () => {
  for (const { id } of BLOCKS) for (const cloth of ['#00000040', '#00000080', '#000000C0', '#00000001']) {
    const me = setup(), ctx = canvas().getContext();
    drawBlock(me, 0, 0, { size: 1 / me.s, kind: id, cloth, soft: true, square: [[-1, -1], [1, 1]], ctx });
    assert.ok(ctx.rects.every(q => q.color === cloth), 'black in every layer, so on white it is as bright as it lets through');
    const on = (x, y) => toLinear(1 - opacityAt(ctx, x, y)), spots = [-6.5, -5.5, -3.5, -0.5].flatMap(y => [-4.5, -3.5, 0, 3.5].map(x => on(x, y)));
    assert.ok(Math.max(...spots) - Math.min(...spots) < 0.1, `${id} in ${cloth}: ${Math.min(...spots).toFixed(3)} to ${Math.max(...spots).toFixed(3)}`);
  }
});

test('a see-through giant lets as much through on the move as at rest, and all the way in between', () => {
  const me = setup();
  const cell = { x: 0, y: -7, color: '#00000080', inner: [] }, cells = [cell];
  const body = { name: 'body', x: 0, y: 0, box: [[-5, -14], [5, -14], [5, -7], [-5, -7]], cells, looks: { closed: cells, center: cells } };
  const at = { x: 900, y: 1450 }, made = { parts: [body], half: 5, tall: 14 };
  const giant = built(me, at, 4, made);
  at.x += 32; draw(giant, 16);
  const samples = [];
  for (const dt of [0, 100, 100, 59, 1, ...Array(60).fill(16)]) {
    draw(giant, dt);
    samples.push(opacityAt(env.ctx, at.x, at.y - 42));
  }
  for (const opacity of samples) assert.ok(Math.abs(opacity - samples[0]) < 0.001);
});

test('dragged with its window at three pictures a second it stays soft, also in a picture without a move', () => {
  const me = setup(), at = { x: 900, y: 1450 };
  const giant = built(me, at);
  at.x += 48;
  const soft = draw(giant, 16).at(-1).source;
  const mode = [];
  for (const dx of [48, 0, 48, 0, 48, 0, 48, 0]) {
    at.x += dx;
    const frame = draw(giant, 1000 / 3);
    mode.push(frame.at(-1).source === soft ? 'soft' : 'crisp');
  }
  assert.equal(new Set(mode).size, 1);
});

test('a clock that jumps back does not make a moving giant crisp', () => {
  const me = setup(), at = { x: 900, y: 1450 };
  const giant = built(me, at);
  at.y -= 32;
  const soft = draw(giant, 16).at(-1).source;
  at.y -= 32;
  const got = draw(giant, -100).at(-1).source === soft ? 'soft' : 'crisp';
  assert.equal(got, 'soft');
});

test('its canvases are used again from picture to picture, and given up with what they were for', () => {
  const me = setup(9, 2), at = { x: 900, y: 1450 };
  const original = me.look;
  me.look = { ...original, color: (tag, x, y) => tag === '@?' ? original.color(tag, x, y, now) : '#' + (0x4f0000 + ((y * 17 + x) % 48 + 48) % 48 * 0x010355).toString(16).padStart(6, '0') };
  const made = takeApart(me);
  const giant = giantOf(me, () => at, 9, 1, made);
  const pixels = () => canvases.reduce((sum, item) => sum + item.width * item.height, 0);
  for (let i = 0; i < 85; i++) draw(giant, 16);
  const moving = pixels();
  for (const eye of ['closed', 'left', 'right', 'center']) {
    giant.pose.eyes = eye;
    rests(giant);
  }
  const standing = pixels(), warmed = canvases.length;
  for (let i = 0; i < 30; i++) draw(giant, 16);
  assert.equal(canvases.length, warmed, 'steady drawing reuses warmed canvases');
  const arm = draw(giant, 16)[made.parts.findIndex(p => p.name === 'armL')].source;
  const hand = giant.fist('armL'), all = made.parts.find(p => p.name === 'armL').cells.length;
  assert.equal(giant.knock(hand.x, hand.y, 30, all, () => [-30, -40]), all);
  draw(giant, 16);
  const afterLoss = arm.width * arm.height;
  giant.crumble(0, () => [0, env.W]);
  for (let i = 0; i < 75; i++) { draw(giant, 16); giant.drawFront(now); }
  const heap = pixels();
  giant.end();
  const ended = pixels();
  assert.equal(ended, 0);
  assert.equal(afterLoss, 0, 'the crisp sheet of an arm with other blocks is no longer usable or needed');
});

test('where four blocks meet, the hole between them opens little by little', () => {
  const me = setup(), at = { x: 900, y: 1450 };
  const cell = (x, y, corner) => ({ x, y, color: '#808080', inner: [corner] });
  const cells = [cell(0, -7, [1, 1]), cell(9, -7, [-1, 1]), cell(0, 0, [1, -1]), cell(9, 0, [-1, -1])];
  const body = { name: 'body', x: 0, y: 0, box: [[-5, -14], [14, -14], [14, 0], [-5, 0]], cells, looks: { closed: cells, center: cells } };
  const giant = built(me, at, 4, { parts: [body], half: 14, tall: 14 });
  at.x += 32; draw(giant, 16);
  const samples = [];
  for (let t = 0; t < 1200; t += 16) { draw(giant, 16); samples.push(opacityAt(env.ctx, at.x + 18, at.y - 30)); }
  assert.ok(samples[0] === 1 && samples.at(-1) === 0, `closed on the move, open at rest: ${samples[0]} to ${samples.at(-1)}`);
  samples.forEach((v, i) => assert.ok(!i || samples[i - 1] - v < 0.2 && v <= samples[i - 1], `it opens little by little: ${samples[i - 1]} to ${v}`));
});

test('both sets of edges have its eyes as they are, and lose the block an arm loses', () => {
  const me = setup(), at = { x: 900, y: 1450 }, made = takeApart(me);
  const giant = built(me, at, me.s, made);
  const body = made.parts.at(-1), armIndex = made.parts.findIndex(p => p.name === 'armL'), arm = made.parts[armIndex];
  const eye = body.looks.left.find(q => body.looks.closed.some(c => c.x === q.x && c.y === q.y && c.color !== q.color));
  assert.ok(eye);
  function colorAt(draw, x, y) {
    const { source, l, t, w, h } = draw;
    assert.ok(source.width && source.height);
    const sx = (x - l) * source.width / w, sy = (y - t) * source.height / h;
    return source.getContext().rects.findLast(q => sx >= q.l && sx < q.l + q.w && sy >= q.t && sy < q.t + q.h)?.color;
  }
  giant.pose.eyes = 'left';
  let fade = [];
  for (let k = 0; k < 60 && fade.length <= made.parts.length; k++) fade = draw(giant, 16);
  assert.equal(fade.length, 2 * made.parts.length);
  for (const layer of fade.slice(-2)) assert.equal(colorAt(layer, at.x + eye.x * me.s, at.y + (eye.y - 3.5) * me.s), eye.color);
  rests(giant);
  const crispArm = draw(giant, 16)[armIndex].source;
  const off = [...arm.cells].sort((a, b) => b.y - a.y || a.x - b.x)[0];
  const tip = [at.x + (arm.x + off.x) * me.s, at.y + (arm.y + off.y - 3.5) * me.s];
  assert.equal(giant.knock(...tip, 4, 1, () => [0, -30]), 1);
  assert.equal(crispArm.width, 0);
  assert.equal(colorAt(draw(giant, 16)[armIndex], ...tip), undefined, 'soft');
  rests(giant);
  assert.equal(colorAt(draw(giant, 16)[armIndex], ...tip), undefined, 'crisp');
});
