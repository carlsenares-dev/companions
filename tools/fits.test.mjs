// What somebody wears, sits on, goes through or gets from another fits whoever it is, however small: clothes stay below the face, a hat
// leaves an eye to see, the Cheshire Cat's grin goes under the eyes, who visits sits on the back and not over the face, Nessie's
// water is as wide as her head that goes through it, and the snake never leaves the ground with all of it.
//   node --test tools/fits.test.mjs
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { live, ids, designs, WINDOW } from './lib/live.mjs';
import { eyeSquares } from './lib/eye-squares.mjs';
import { SeenCanvas } from './lib/seen-canvas.mjs';
import { buildCompanion, shapesOf } from '../engine/rig.js';
import { OUTFITS } from '../engine/outfits.js';
import { env } from '../engine/core.js';
import { makeCompanion, drawCompanion, snapShape, hatAbove } from '../engine/companion.js';
import { discoverLedges } from '../engine/world.js';
import { props } from '../engine/stage.js';
import * as grins from '../engine/abilities/vanishing.js';
import * as anybody from '../engine/abilities/anybody.js';
import { mad } from '../engine/abilities/allmad.js';
import { company } from '../engine/abilities/company.js';
import { filed } from '../engine/abilities/filefriend.js';
import { ride, seat } from '../engine/abilities/hitchhike.js';
import { sleep } from '../engine/acts.js';
import { travelTo } from '../engine/travel.js';

const REST = { sit: false, tilt: 0, legs: 'stand', armL: 'side', armR: 'side', eyes: 'center', nod: 0, tail: 0, pace: 0, holdArm: 'R', wrist: 0 };
const VIEWS = { front: 'normal', side: 'side' };
// A design as it stands there with that on: its squares ("column,row" -> what they are drawn with) and its landmarks.
function dressed(design, view, outfit = {}) {
  const rig = buildCompanion(design, { ...REST, ...shapesOf(design)[VIEWS[view]], view, face: 1, outfit: { head: 'none', body: 'none', ...outfit } }, 0);
  return { rig, squares: new Map(rig.px.map(([c, r, tag]) => [`${c},${r}`, tag])) };
}
const covered = (which, bare, worn) => which.filter(square => bare.get(square) !== worn.get(square));

// The mouths of those whose design doesn't name one: from the front, [column, row] of the middle.
const MOUTHS = { bat: [[6, 9], [7, 10]], bit: [[6, 8], [7, 8]], corner: [[5, 6], [6, 6]], cursor: [[5, 11], [6, 11]], ferris: [[7, 8], [8, 8]], hamster: [[7, 7]], hedgehog: [[7, 9]], 'jack-o-lantern': [[5, 9], [5, 10]],
  'kasa-obake': [[6, 9]], mine: [[7, 10]], packet: [[5, 7], [6, 7]], qubit: [[6, 8], [7, 8]], rgb: [[1, 6], [6, 6], [11, 6]], robot: [[4, 8], [5, 8]], spark: [[7, 10]], 'sticky-note': [[5, 7]], usb: [[4, 11], [5, 11]],
  voxel: [[3, 7], [4, 7]], yoyo: [[5, 8], [6, 8]] };
test('clothes stay below the eyes and the mouth, on everybody', () => {
  const over = [];
  for (const id of ids) for (const view of ['front', 'side']) {
    const design = designs[id], { rig, squares } = dressed(design, view), drawing = view === 'side' && design.body.side ? design.body.side : design.body;
    // (Their last row is always the clothes', or there'd be none: the spider's mouth is in it.)
    const named = drawing === design.body && view === 'side' ? [] : drawing.mouths || (view === 'front' && MOUTHS[id]) || [];
    // (The middle of one can be between two squares.)
    const mouth = named.flatMap(([c, r]) => [Math.floor(r), Math.ceil(r)].flatMap(y => [Math.floor(c), Math.ceil(c)].map(x => [x, y]))).filter(([, r]) => rig.top + r < rig.bottom).map(([c, r]) => `${rig.L0 + c},${rig.top + r}`);
    const face = [...eyeSquares(design, { view }).keys(), ...mouth];
    for (const body of Object.keys(OUTFITS.body)) if (covered(face, squares, dressed(design, view, { body }).squares).length) over.push(`${id} ${view} ${body}`);
  }
  assert.deepEqual(over, []);
});

test('whoever can be dressed keeps the eyes free in clothes, squashed and lying down too', () => {
  const MARK = '#010203', over = [];
  for (const design of Object.values(designs).filter(d => d.outfits.includes('body'))) for (const shape of ['normal', 'squash', 'stretch', 'tall', 'lie']) for (const variant of [null, ...(shape === 'lie' ? [] : Object.keys(design.body.variants || {}))]) {
    // (The block's eyes are squares of their own kind, everybody else's have their own colors.)
    const drawn = (body, eyeColors) => new Map(buildCompanion(design, { ...REST, ...shapesOf(design)[shape], variant, view: 'front', face: 1, eyeColors, outfit: { head: 'none', body } }, 0).px.map(([c, r, tag]) => [`${c},${r}`, tag]));
    const eyes = [...drawn('none', { white: MARK, iris: MARK })].filter(([, tag]) => tag === MARK || tag === 'E').map(([square]) => square), bare = drawn('none');
    for (const body of Object.keys(OUTFITS.body)) if (covered(eyes, bare, drawn(body)).length) over.push(`${design.id} ${shape}${variant ? ` ${variant}` : ''} ${body}`);
  }
  assert.deepEqual(over, []);
});

test('a suit is on the body only, not on the gills beside it', () => {
  const { squares } = dressed(designs.axolotl, 'front'), worn = dressed(designs.axolotl, 'front', { body: 'suit' }).squares;
  const gills = [...squares].filter(([, tag]) => ['@o', '@G', '@g'].includes(tag)).map(([square]) => square);
  assert.ok(gills.length > 20, `its gills: ${gills.length}`);
  assert.deepEqual(covered(gills, squares, worn), []);
});

test('no hat hides both eyes', () => {
  const blind = [];
  for (const id of ids) {
    const design = designs[id], { squares } = dressed(design, 'front'), eyes = [...eyeSquares(design).keys()];
    if (eyes.length) for (const head of Object.keys(OUTFITS.head)) if (covered(eyes, squares, dressed(design, 'front', { head }).squares).length > eyes.length / 2) blind.push(`${id} ${head}`);
  }
  assert.deepEqual(blind, []);
});

test('the room above the head is measured where the hat really sits', () => {
  Object.assign(env, { S: 4, ctx: document.createElement('canvas').getContext() });
  for (const id of ['snail', 'clawd', 'capybara']) for (const head of ['tophat', 'party']) {
    const me = makeCompanion(designs[id], 4);
    me.outfit.head = head;
    const { rig } = dressed(designs[id], 'front', { head });
    assert.equal(hatAbove(me), Math.max(0, rig.top - Math.min(...rig.px.map(q => q[1]))), `${id} ${head}`);
  }
});

test('the Cheshire Cat\'s grin leaves everybody their eyes, and is still as wide as its own', () => {
  Object.assign(env, { S: 4, ctx: document.createElement('canvas').getContext() });
  const hidden = [];
  for (const id of ids.filter(one => one !== 'cheshire-cat')) {
    const F = makeCompanion(designs[id], 4);
    Object.assign(F, { x: 400, y: 400, steady: true });      // (nobody hovers up and down meanwhile)
    drawCompanion(F, 1000);
    // (One that hovers goes up and down by the clock, and the grin with it.)
    const q = grins.grinIn(F), px = grins.grinPx(0, q.flat), left = Math.round((q.x - F.x) / q.s - 0.5), top = Math.round((q.y - F.y - anybody.liftOf(F)) / q.s), eyes = eyeSquares(designs[id]);
    if (px.some(([c, r]) => eyes.has(`${left + c},${top + r}`))) hidden.push(id);
    assert.equal(Math.max(...px.map(p => p[0])) - Math.min(...px.map(p => p[0])), 10, `${id}: a smaller grin`);
    assert.ok(top + Math.max(...px.map(p => p[1])) <= Math.max(-1, F.rig.bottom + 1), `${id}: under its feet`);
  }
  assert.deepEqual(hidden, []);
});

// Where everybody's drawing is on screen, by columns: { l, r } of the squares that `which` picks.
const span = (me, which = () => true) => {
  const xs = me.rig.px.filter(which).map(([c]) => me.x + c * me.s);
  return { l: Math.min(...xs), r: Math.max(...xs) + me.s };
};
// What a prop paints now: from where to where on screen, or null for nothing.
function painted(prop, now) {
  const real = env.ctx, { ctx } = new SeenCanvas();
  env.ctx = ctx;
  try { prop.drawFront(now); } finally { env.ctx = real; }
  const at = ctx.list.flatMap(one => one.at), xs = at.filter((v, i) => i % 2 === 0), ys = at.filter((v, i) => i % 2);
  return at.length ? { l: Math.min(...xs), r: Math.max(...xs), t: Math.min(...ys), b: Math.max(...ys) } : null;
}
test('as long as Clawd has the grin both of his eyes show, wherever he looks', async () => {
  const world = await live(['cheshire-cat', 'clawd']);
  try {
    world.place('cheshire-cat', 'window', 700);
    world.place('clawd', 'window', 800);
    await world.play(100);
    const [me, F] = ['cheshire-cat', 'clawd'].map(world.me), s = F.s;
    let over = false, seen = 0, there = null;
    world.runtime.commands.runPair(me, F, async (g, gF) => { try { await mad([g, gF]); } finally { over = true; } });
    await world.until(() => {
      const it = [...props].find(p => p.kind === 'cheshire')?.list[0];
      // It's his from when his eyes aren't wide any more until it goes off to the side again. (Tilted, it goes along with his face.)
      if (!it || it.show.eyes > 0 || F.pose.eyes === 'wide' || F.rot) return over;
      const x = me.x + (grins.GRIN.x + it.off.grin.x) * me.s, y = me.y + (grins.GRIN.y + it.off.grin.y) * me.s;
      there ??= x;
      if (x !== there) return over;
      const eyes = F.rig.px.filter(([, , tag]) => tag === 'E').map(([c, r]) => `${c},${r}`), left = Math.round((x - F.x) / s - 0.5), top = Math.round((y - F.y + F.jump) / s);
      assert.deepEqual(grins.grinPx(it.jaw, it.grin?.flat).map(([c, r]) => `${left + c},${top + r}`).filter(q => eyes.includes(q)), [], `he looks ${F.pose.eyes}, ${seen} frames on`);
      seen++;
      return over;
    });
    assert.ok(seen > 60, `the grin was seen on him ${seen} times`);
    assert.deepEqual(world.errors, []);
  } finally { await world.close(); }
});

// The capybara lies down with friends from this side, and somebody looks at where everybody is as they sit there.
async function visited(friends, side, look) {
  const world = await live(['capybara', ...friends]);
  try {
    world.place('capybara', 'window', 800);
    friends.forEach((id, i) => world.place(id, 'window', 800 + side * (140 + 90 * i)));
    await world.play(100);
    const me = world.me('capybara');
    world.runtime.commands.runGroup([me, ...friends.map(world.me)], company);
    await world.until(() => me.pose.eyes === 'closed' && friends.some(id => world.me(id).anchor?.ledge.kind === 'top'));
    await world.play(300);
    look(me, friends.map(world.me));
    assert.deepEqual(world.errors, []);
  } finally { await world.close(); }
}
// How far over its face somebody sits (its pixels): from the neck on, as far as any of their squares are in front of one of its own.
function overFace(me, o) {
  const { side } = me.design.body, { art, head } = side.variants.loaf, neck = -Math.floor(art[0].length / 2) + (head || side.head).cols[0], s = me.s;
  const own = new Set(me.rig.px.map(([c, r]) => `${c},${r}`)), at = o.rig.px.map(([c, r]) => [(o.x - me.x) / s + c, (o.y - me.y) / s + r].map(Math.round));
  return Math.max(0, ...at.filter(q => own.has(q.join())).map(([c]) => me.face * c - neck + 1));
}
for (const side of [1, -1]) {
  test(`who visits the capybara from the ${side > 0 ? 'right' : 'left'} sits on its back, not over its face, and a second one without room there stays beside it`, async () => {
    await visited(['clawd'], side, (me, [clawd]) => {
      assert.equal(clawd.anchor.ledge.kind, 'top');
      assert.ok(overFace(me, clawd) <= 3, `${overFace(me, clawd)} pixels over its face`);
      assert.ok(me.face * (me.x - clawd.x) > 0, 'on its back');
    });
    await visited(['clawd', 'duck'], side, (me, both) => {
      const up = both.filter(o => o.anchor.ledge.kind === 'top'), [a, b] = both.map(o => span(o));
      assert.equal(up.length, 1);
      assert.ok(a.r <= b.l || b.r <= a.l, 'they stand in one another');
      for (const o of up) assert.ok(overFace(me, o) <= 3, `${o.design.id}: ${overFace(me, o)} pixels over its face`);
    });
  });
}

test('Nessie goes under in water as wide as her head', async () => {
  const world = await live(['nessie']);
  try {
    world.place('nessie', 'window', 500);
    await world.play(100);
    const me = world.me('nessie'), ledge = discoverLedges().find(l => l.id === 'window');
    let through = 0, there = false;
    world.runtime.commands.run(me, async g => { await travelTo({ ledge, dx: 700, rest: 'stand' }, g, 'dipaway'); there = true; });
    await world.until(() => {
      const loch = [...props].find(p => p.kind === 'loch' && p.owner === me);
      if (!loch || loch.x !== null || loch.w < 1 || !(me.sink > 0.25 && me.sink < 0.8)) return there;
      // What of her is in the water: the squares in its lower rows, as deep as she is by now.
      const water = painted(loch, world.now), down = Math.round(me.sink * (me.shape.bh + me.shape.leg)), head = span(me, ([, r]) => r + down >= -3 && r + down <= -1);
      assert.ok(water.l <= head.l && water.r >= head.r, `at ${me.sink.toFixed(2)}: water ${water.l}..${water.r}, head ${head.l}..${head.r}`);
      through++;
      return there;
    });
    assert.ok(through > 5, `her head was seen in the water ${through} times`);
    assert.deepEqual(world.errors, []);
  } finally { await world.close(); }
});

test('the snake has a square on the ground at every step, going off and curling up, whichever way it lies', async () => {
  for (const form of [null, 'turned']) for (const what of [1, -1, 'sleep']) {
    const world = await live(['snake']);
    try {
      world.place('snake', 'window', 800);
      const me = world.me('snake'), up = [];
      me.pose.form = form;
      snapShape(me);
      await world.play(100);
      const ledge = discoverLedges().find(l => l.id === 'window');
      let steps = 0, there = false;
      world.runtime.commands.run(me, async g => { if (what === 'sleep') await sleep(g, () => false); else await travelTo({ ledge, dx: 700 + what * 200, rest: 'stand' }, g, 'walk'); there = true; });
      await world.until(() => {
        const line = [...props].find(p => p.kind === 'snakeline' && p.owner === me);
        if (line) {
          steps++;
          const low = Math.max(...[line.place(line.head), ...Array.from({ length: line.long }, (_, i) => line.square(i)).filter(Boolean)].map(q => q[1]));
          if (low < WINDOW.y - 2 * me.s) up.push(steps);
        }
        return there || me.pose.variant === 'curl';
      });
      assert.ok(steps > 5, `${form} ${what}: it never was a line`);
      assert.deepEqual(up, [], `${form} ${what}: all of it in the air`);
      assert.deepEqual(world.errors, []);
    } finally { await world.close(); }
  }
});

test('one that hovers settles down on the head it rides on', async () => {
  const world = await live(['clawd', 'camelia']);
  try {
    world.place('camelia', 'window', 700);
    world.place('clawd', 'window', 780);
    await world.play(100);
    const [S, H] = ['camelia', 'clawd'].map(world.me);
    assert.ok(S.design.body.legs.style === 'none' && S.shape.leg > 0, 'she hovers');
    world.runtime.commands.runPair(S, H, (g, gF) => ride(g, gF, { ledge: discoverLedges().find(l => l.id === 'window'), dx: 1200, rest: 'stand' }));
    await world.until(() => S.carrier?.has() && H.moving);
    await world.play(400);
    const off = [];
    for (let k = 0; k < 20 && H.moving; k++) {
      await world.frame();
      const lowest = S.y - S.jump + S.bob + (Math.max(...S.rig.px.map(q => q[1])) + 1) * S.s;
      off.push((seat(H).y - lowest) / S.s);
    }
    assert.ok(off.length > 5 && Math.max(...off) <= 1, `off its head by ${Math.max(...off).toFixed(1)}`);
    assert.deepEqual(world.errors, []);
  } finally { await world.close(); }
});

test('the lampshade on somebody low leaves both eyes to see', async () => {
  const world = await live(['explorer', 'clawd']);
  try {
    world.place('explorer', 'window', 700);
    world.place('clawd', 'window', 790);
    await world.play(100);
    const F = world.me('clawd');
    let over = false, seen = 0;
    world.runtime.commands.runGroup([world.me('explorer'), F], async gs => { try { await filed(gs); } finally { over = true; } });
    await world.until(() => {
      const prop = [...props].find(p => p.kind === 'lampshade');
      if (!prop || F.sink > 0.2 || F.alpha < 1 || F.moving && F.sink === 0) return over;
      const hat = painted(prop, world.now), eyes = F.rig.px.filter(([, , tag]) => tag === 'E').map(([, r]) => r);
      if (!hat || !eyes.length || Math.abs((hat.l + hat.r) / 2 - F.x) > 2 * F.s) return over;     // (its eyes are shut, or it's off its head)
      const at = F.y - F.jump + F.sink * (F.shape.bh + F.shape.leg) * F.s + Math.min(...eyes) * F.s;
      assert.ok(hat.b <= at + 1, `the lampshade ends at ${hat.b}, its eyes begin at ${at}`);
      seen++;
      return over;
    });
    assert.ok(seen > 5, `the lampshade was seen ${seen} times`);
    assert.deepEqual(world.errors, []);
  } finally { await world.close(); }
});
