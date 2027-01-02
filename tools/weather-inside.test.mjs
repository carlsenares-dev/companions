// Somebody sits in a snowball (engine/weather/inside.js): whoever it is and however it rolls, a person sees their eyes and their mouth, their hands and feet stick out of it, and several in one don't cover one another's faces.
// In the real runtime with the real snow, on a canvas that knows what is on top at a point. (When it catches somebody, how that moves and how it ends: weather-caught.test.mjs and weather-big.test.mjs.)
//   node --test tools/weather-inside.test.mjs
import './lib/point-page.mjs';                            // (before anything makes a canvas)
import assert from 'node:assert/strict';
import { afterEach, test } from 'node:test';
import { PointCanvas } from './lib/point-canvas.mjs';
import { snowballDesk } from './lib/snowball-desk.mjs';
import { eyeSquares } from './lib/eye-squares.mjs';
import { leftOn } from './lib/left-on.mjs';
import { designs, ids } from './lib/live.mjs';
import { block } from './lib/plain-blocks.mjs';
import { env } from '../engine/core.js';
import { clockNow } from '../engine/clock.js';
import { armsKind } from '../engine/arms.js';
import { drawCompanion, makeCompanion, rigOf } from '../engine/companion.js';
import { insideOf, middleOf } from '../engine/weather/inside.js';
import { SNOW_WEATHER } from '../engine/weather/snow.js';

const { ball: own, riding, inside: { opens } } = SNOW_WEATHER, S = 4, TOP = 520, SECOND = 1000;
let desk = null, sees = null;
const closes = async () => { sees = null; const wrong = desk?.errors ?? []; await desk?.close(); desk = null; assert.deepEqual(wrong.map(String), []); };
afterEach(closes);
const ball = () => desk.ball(), R = () => Math.round(2 * ball().r) * S / 2;
const within = () => ball()?.riders?.filter(one => one.since !== null) ?? [];
// They have been in it for so long that it is open.
const isOpen = () => within().length > 0 && within().every(one => clockNow() - one.since > opens.from + opens.within + 40);

async function page(who, { at = 800, apart = 200, size = 0, left = false, ...more } = {}) {
  await closes();
  const all = [].concat(who);
  desk = await snowballDesk(all, { every: 50, lies: 1.4, seed: 'within', windows: [[200, 1400, TOP]], options: { activity: 'background', gatherings: 'never' }, ...more });
  env.ctx = new PointCanvas().getContext('2d');            // (what the page is drawn on from now on)
  desk.runtime.on('drawn', () => sees?.());               // (what is asked about a frame, as soon as that is drawn: right after it somebody may already have another pose)
  all.forEach((id, i) => { if (size) desk.runtime.setCompanion(id, { size }); desk.world.place(id, 'floor', 60 + 90 * i); });
  await desk.aBall(); desk.every = 16; await desk.grab();
  await desk.mouse.moves([{ x: desk.mouse.at.x, y: 180, ms: 160 }]); await desk.play(200);
  all.forEach((id, i) => {
    desk.world.place(id, 'w0:top', at + apart * i);
    // (Until it is caught: it looks about by itself.)
    if (left) desk.runtime.on('draw', () => { if (!within().length) desk.me(id).face = -1; });
  });
  await desk.play(50);
}
async function drops(id, r = 7) {
  const { x, bbox } = desk.me(id);
  await desk.mouse.moves([{ x, y: Math.max(20, Math.min(180, bbox.t - 120)), ms: 300 }, { x, y: Math.max(20, bbox.t - r * S - 40), ms: 200 }]);
  await desk.play(160);
  ball().r = r;
  desk.mouse.up();
}
async function throws(id, speed, r, from = -300) {
  const { x } = desk.me(id), y = TOP - r * S - 8, x0 = x + from, went = speed * own.throws.over / SECOND * S;
  await desk.mouse.moves([{ x: x0, y: 180, ms: 300 }, { x: x0, y, ms: 200 }]);
  await desk.play(160);
  ball().r = r;
  await desk.mouse.moves([{ x: x0 + went, y, ms: own.throws.over }]);
  desk.mouse.up();
}

// ---------- what is seen ----------
// The squares of its eyes and the one its design has its mouth in; of many heads those of the middle one.
function faceOf({ design }) {
  const { eyes, mouths = [], kind } = design.body, at = kind === 'art' ? eyes.at : [], some = at.length >= 6 ? at.slice(at.length / 2 - 1, at.length / 2 + 1) : null;
  const { L0, top } = rigOf({ ...desk.me(design.id), pose: { ...desk.me(design.id).pose } }, clockNow()), all = [...eyeSquares(design, { face: desk.me(design.id).face }).keys()].map(key => key.split(',').map(Number));
  const mine = some ? all.filter(([c]) => c >= L0 + some[0][0] && c <= L0 + some[1][0] + 1) : all, mid = mine.reduce((sum, [c]) => sum + c, 0) / mine.length;
  const mouth = mouths.toSorted((a, b) => Math.abs(L0 + a[0] - mid) - Math.abs(L0 + b[0] - mid))[0];
  // (Looking the other way it's drawn mirrored.)
  const turned = design.body.faces === 'right' && desk.me(design.id).face < 0;
  // (A mouth two rows high has its middle between them: there it is as much one color as the other, so its lower square is looked at.)
  return [...mine, ...(mouth ? [[turned ? -1 - L0 - mouth[0] : L0 + mouth[0], top + Math.round(mouth[1])]] : [])];
}
const onScreen = (me, [c, r]) => { const cos = Math.cos(me.rot), sin = Math.sin(me.rot); return [Math.round(me.x) + ((c + 0.5) * cos - (r + 0.5) * sin) * me.s, Math.round(me.y - me.jump) + ((c + 0.5) * sin + (r + 0.5) * cos) * me.s]; };
// How many squares of its face are hidden in the frame that is there now: another color is on top there than when it is drawn alone.
function hidden(me) {
  const { ctx } = env, alone = new PointCanvas().getContext('2d'), { hit, bbox, rig } = me;
  env.ctx = alone;
  try { drawCompanion(me, clockNow()); } finally { env.ctx = ctx; Object.assign(me, { hit, bbox, rig }); }
  return faceOf(me).filter(square => { const at = onScreen(me, square), color = alone.colorAt(...at); return color && ctx.colorAt(...at) !== color; }).length;
}
// Everybody there is, and once more looking the other way whoever is drawn facing right.
const BODIES = ids.flatMap(id => (designs[id].body.faces === 'right' ? [[id, false], [id, true]] : [[id, false]]));
// Where the squares of a limb are that is turned about its joint.
const turnedOf = ({ px, pivot, angle, ox, oy }) => px.map(([c, r]) => { const x = c + ox, y = r + oy, cos = Math.cos(angle), sin = Math.sin(angle); return [pivot[0] + (x + 0.5) * cos - (y + 0.5) * sin - 0.5, pivot[1] + (x + 0.5) * sin + (y + 0.5) * cos - 0.5]; });
// Of its arms and legs, how many come out of the ball, and out of that and not beside it, of how many it has: { arms: [out, all], legs: [...] }.
function limbsOut(me) {
  const { x, y } = ball(), at = clockNow(), look = pose => rigOf({ ...me, pose: { ...me.pose, ...pose } }, at), drawn = R(), rig = look({});
  const far = px => Math.max(-Infinity, ...px.map(q => { const [a, b] = onScreen(me, q); return Math.hypot(a - x, b - (y - ball().lift)); })), of = pose => { const without = new Set(look(pose).px.map(([c, r]) => `${c},${r}`)); return look({}).px.filter(([c, r]) => !without.has(`${c},${r}`)); };
  const isArm = (l, k) => (l.of ?? l.limb)?.kind === 'arm' && (l.of ?? l.limb).which === k, thin = armsKind(me.design.body) === 'stick', hands = thin ? Object.values(rig.hand).map(q => [q]) : ['L', 'R'].map(k => rig.layers.filter(l => isArm(l, k)).flatMap(l => l.px ?? turnedOf(l.limb)));
  const all = armsKind(me.design.body) === 'none' ? [] : hands.filter(px => px.length), legs = of({ legs: 'none' });
  const near = px => Math.min(...px.map(q => { const [a, b] = onScreen(me, q); return Math.hypot(a - x, b - (y - ball().lift)); }));
  // (Between the ball and legs that are where they always are there is more of it: a skirt, a skeleton's hips.)
  const outs = (list, held) => [list.filter(px => far(px) > drawn && (!held || near(px) < drawn + (thin ? 3.6 : 2) * me.s)).length, list.length];
  return { arms: outs(all, true), legs: outs(legs.length ? [legs] : [], me.pose.apart?.legs > 0) };
}

test('(the canvas of these tests: a face under a ball is hidden, one in front of it isn\'t)', async () => {
  await page('bit');
  const me = desk.me('bit');
  let most = 0;
  sees = () => { most = Math.max(most, hidden(me)); };
  await desk.play(300);
  assert.ok(faceOf(me).length >= 4 && most === 0, 'as it stands there');
  await drops('bit');
  await desk.until(() => within().length);
  await desk.play(60);
  assert.ok(most > 0, 'the snow has just closed over it');
});

// ---------- everybody ----------
test('the ball round each of them is no larger than it may get, and covers most of how wide they are, and all of them down to where their legs begin', () => {
  const wrong = [], { most, shows } = SNOW_WEATHER.inside;
  for (const id of ids) {
    const me = makeCompanion(designs[id], S), { r, x, y } = insideOf(me, SNOW_WEATHER), { L0, R0, bottom } = rigOf({ ...me, pose: { ...me.pose, legs: 'none' } }, 0);
    const wide = (Math.min(R0 + 1, x + r) - Math.max(L0, x - r)) / (R0 + 1 - L0);
    // (In the smallest one that takes somebody along, too, the opening is in it, wherever there is room for that.)
    const it = insideOf(me, SNOW_WEATHER), small = Math.min(r, Math.max(SNOW_WEATHER.hits.large, it.size + 0.4)), at = middleOf(it, small, 0), over = Math.hypot(it.face.x - at.x, it.face.y - at.y) + it.size - small;
    if (!it.stalks && over > 0) wrong.push(`${id}: its opening reaches ${over} over the rim of one of ${small}`);
    if (r > most || wide < 0.6 || bottom + 1 - y - r > shows + 0.01) wrong.push(`${id}: ${r} in radius, over ${wide} of its width, ${bottom + 1 - y - r} of its body under it`);
  }
  assert.deepEqual(wrong, []);
});
// (In three parts, so that none of them takes long.)
const comesOut = (name, out) => (out ? Object.entries(out).filter(([, [n, all]]) => n < all).map(([what, [n, all]]) => `${name}: ${n} of ${all} ${what} come out`) : [`${name}: never seen in it`]);
for (const part of [0, 1, 2]) {
  test(`stuck in one, whoever it is: eyes and mouth show in every frame once it is open, and hands and feet come out (${part + 1} of 3)`, async () => {
    const wrong = [];
    for (const [id, left] of BODIES.filter((_, i) => i % 3 === part)) {
      const name = left ? `${id}, looking left` : id;
      await page(id, { left });
      await drops(id);
      await desk.until(() => ball()?.shell, 3 * SECOND);
      const me = desk.me(id);
      let covered = 0, frames = 0, out = null;
      sees = () => {
        if (ball()?.state !== 'stuck' || !isOpen()) return;
        frames++;
        covered = Math.max(covered, hidden(me));
        if (ball().stuck.how?.what === 'looks') out ??= limbsOut(me);
        if (left && me.face > 0) covered = 'it looks the other way, none of the';
      };
      while (ball()?.state === 'stuck') await desk.play(48);
      sees = null;
      if (covered || frames < 60) wrong.push(`${name}: ${covered} squares of its face are hidden, in ${frames} frames`);
      wrong.push(...comesOut(name, out));
      wrong.push(...desk.errors.splice(0).map(String));
    }
    assert.deepEqual(wrong, []);
  });

  test(`rolling along in a large one, whoever it is: eyes and mouth show all the way round, and hands and feet come out (${part + 1} of 3)`, async () => {
    const wrong = [];
    for (const [id, left] of BODIES.filter((_, i) => i % 3 === part)) {
      const name = left ? `${id}, looking left` : id;
      await page(id, { at: 700, left });
      await throws(id, 420, 14);
      await desk.until(isOpen, 5 * SECOND).catch(() => {});
      const me = desk.me(id), sides = new Set();
      let covered = 0, out = null;
      sees = () => {
        const side = (Math.round(me.rot / (Math.PI / 2)) % 4 + 4) % 4;
        if (!isOpen() || sides.has(side)) return;
        sides.add(side); covered = Math.max(covered, hidden(me)); out ??= limbsOut(me);
      };
      for (let k = 0; within().length && k < 60 && sides.size < 4; k++) await desk.play(32);
      sees = null;
      if (covered || sides.size < 4) wrong.push(`${name}: ${covered} squares of its face are hidden, seen from ${sides.size} sides`);
      wrong.push(...comesOut(name, out));
      wrong.push(...desk.errors.splice(0).map(String));
    }
    assert.deepEqual(wrong, []);
  });
}

// Eyes of the drawing itself, larger than the place that its design says they are at, to every side of that.
const LARGE_EYES = block('large-eyes', 15, 12);
Object.assign(designs[LARGE_EYES].body, { art: designs[LARGE_EYES].body.art.map((row, r) => (r >= 2 && r <= 6 ? 'BEEEEBBBBBEEEEB' : row)), eyes: { style: 'none', at: [[2, 4], [11, 4]], closed: { E: 'B' } } });
designs[LARGE_EYES].body.palette.E = '#1B2A40';
test('however large eyes are that are part of the drawing: all of them shows, stuck in one and rolling along', async () => {
  for (const [how, r] of [[drops], [(id, r) => throws(id, 420, r), 14]]) {
    await page(LARGE_EYES, { at: 700 });
    await how(LARGE_EYES, r);
    await desk.until(isOpen, 5 * SECOND);
    const me = desk.me(LARGE_EYES);
    let covered = 0, frames = 0;
    assert.equal(faceOf(me).length, 40);
    sees = () => { if (isOpen()) { frames++; covered = Math.max(covered, hidden(me)); } };
    for (let k = 0; within().length && k < 40; k++) await desk.play(32);
    sees = null;
    assert.ok(covered === 0 && frames > 20, `${covered} squares of its eyes are hidden, in ${frames} frames`);
  }
});

test('as it falls in two, whoever was in it is in front of the halves, with their hands and feet where they belong', async () => {
  for (const id of ['bit', 'ghost', 'docker']) {
    await page(id);
    await drops(id);
    await desk.until(() => ball()?.state === 'stuck');
    const me = desk.me(id);
    let covered = 0, frames = 0, apart = false;
    sees = () => { if (ball()) return; frames++; covered = Math.max(covered, hidden(me) / faceOf(me).length); apart ||= !!me.pose.apart; };
    await desk.until(() => !ball(), 5 * SECOND);
    await desk.play(200);
    sees = null;
    // (A little of the snow that stuck to it may still be on its face.)
    assert.ok(frames > 8 && covered < 0.35, `${id}: ${covered} of its face is hidden`);
    assert.ok(!apart, `${id}: its hands and feet are where they belong again`);
  }
});

// ---------- several in one ----------
// (Made up, so that it doesn't go by how large one of ours is: each has room for its face in a ball of 11.2 units alone, two of them don't.)
const BROAD = ['broad-1', 'broad-2', 'broad-3'].map(id => block(id, 18, 10));
test('two and three in a large one each have a side of their own, and all their faces show, also while the others make room; whoever has none for theirs is bowled over', async () => {
  for (const [who, r, most] of [[['bit', 'clawd'], 14, 2], [['snail', 'docker'], 16, 2], [['fox', 'tux', 'clawd'], 16, 3], [['ghost', 'snail', 'chrome'], 17, 3], [['cerberus', 'clippy', 'bit', 'tux'], 18, 3], [BROAD, 11.2, 1]]) {
    await page(who, { at: 640, apart: 110 });
    await throws(who[0], 420, r);
    let covered = '', deep = 0, together = 0;
    sees = () => { if (isOpen()) for (const { rider: { me } } of within()) if (hidden(me)) covered ||= `${me.design.id}, ${within().length} in it`; };
    for (let k = 0; k < 400 && !(together && !within().length); k++) {
      await desk.play(1);
      together = Math.max(together, within().length);
      // (Each with its head to another side.)
      if (within().length > 1 && within().every(one => clockNow() - one.since > riding.shifts + 50)) {
        const heads = within().map(({ rider: { me } }) => me.rot), apart = Math.min(...heads.flatMap((a, i) => heads.slice(i + 1).map(b => Math.abs(Math.atan2(Math.sin(a - b), Math.cos(a - b))))));
        assert.ok(Math.abs(apart - 2 * Math.PI / heads.length) < 0.02, `${who}: ${heads}`);
        deep++;
      }
    }
    assert.equal(covered, '', `${who}: a face is covered`);
    assert.equal(together, most, `${who}, in one of ${r} units`);
    assert.ok(most === 1 || deep > 5, `${who}: they share it for ${deep} frames`);
    await desk.until(() => who.every(id => desk.me(id).idle), 60 * SECOND);
  }
});

test('one of two is taken out of it: the other one has it for itself, and rolls on', async () => {
  let alone = 0;
  for (const out of ['bit', 'tux']) {
    await page(['bit', 'tux'], { at: 600, apart: 110 });
    await throws('bit', 420, 15);
    await desk.until(() => within().length === 2 && isOpen(), 5 * SECOND);
    const stays = desk.me(out === 'bit' ? 'tux' : 'bit'), { l, r, t, b } = desk.me(out).bbox, at = { x: (l + r) / 2, y: (t + b) / 2, pointerId: 1 };
    desk.runtime.commands.hold(out, at);
    await desk.play(1);
    assert.deepEqual(within().map(({ rider: { me } }) => me), [stays]);
    let last = stays.rot, turned = 0, covered = 0;
    sees = () => { if (isOpen()) covered = Math.max(covered, hidden(stays)); };
    for (let k = 0; k < 25 && within().length; k++) { await desk.play(1); turned = Math.max(turned, Math.abs(Math.atan2(Math.sin(stays.rot - last), Math.cos(stays.rot - last)))); last = stays.rot; }
    assert.equal(covered, 0);
    // (It rolls, so its middle is a little further by now than where it was drawn.)
    if (within().length) {
      const { x, y } = insideOf(stays, SNOW_WEATHER), [a, b] = onScreen(stays, [x - 0.5, y - 0.5]);
      assert.ok(Math.hypot(a - ball().x, b - (ball().y - ball().lift)) < 2 * S, 'it sits in the middle of it again');
      alone++;
    }
    assert.ok(turned < 0.35, `turned by ${turned} in a frame`);
    desk.hears({ type: 'up', ...at });
    await desk.until(() => desk.me('bit').idle && desk.me('tux').idle, 60 * SECOND);
    assert.ok(!desk.me(out).pose.apart && !stays.pose.apart, 'their arms and legs are where they were');
  }
  assert.equal(alone, 2);
});

const ENDS = {
  'the weather goes': () => desk.choose({ kind: 'off' }),
  'balls are switched off': () => desk.choose({ balls: false }),
  'the page gets smaller': () => { desk.screen.width = 1200; desk.let([[200, 1000, TOP]]); },
  'its window closes': () => desk.let([]),
  'one of them gets another size': () => desk.runtime.setCompanion('fox', { size: 2 }),
  'one of them gets something else to do': () => desk.runtime.commands.run(desk.me('tux'), async () => {}),
};
for (const [how, ends] of Object.entries(ENDS)) test(`three in one, and ${how}, at any moment: all of them are themselves again after that, upright and on something`, async () => {
  const three = ['fox', 'tux', 'clawd'];
  for (const after of [0, 60, 200, 700]) {
    await page(three, { at: 640, apart: 90 });
    await throws('fox', 420, 16);
    await desk.until(() => within().length === 3, 6 * SECOND);
    await desk.play(after);
    ends();
    await desk.until(() => three.every(id => desk.me(id).idle && !leftOn(desk.me(id)).length), 60 * SECOND).catch(() => {});
    for (const id of three) { const me = desk.me(id); assert.deepEqual([...leftOn(me), me.pose.apart, me.rot, !!me.anchor], [null, 0, true], `${id}, ${after} ms after the third got in`); }
  }
});
