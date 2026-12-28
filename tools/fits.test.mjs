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
import { OUTFITS, wardrobe } from '../engine/outfits.js';
import { lookFor, skinsFor } from '../engine/skins.js';
import { apart } from '../engine/color.js';
import { colorOf } from '../engine/pixels.js';
import { env } from '../engine/core.js';
import { clockNow } from '../engine/clock.js';
import { makeCompanion, drawCompanion, snapShape, hatAbove, highest } from '../engine/companion.js';
import { discoverLedges } from '../engine/world.js';
import { props } from '../engine/stage.js';
import * as grins from '../engine/abilities/vanishing.js';
import * as anybody from '../engine/abilities/anybody.js';
import { mad } from '../engine/abilities/allmad.js';
import { company } from '../engine/abilities/company.js';
import { filed } from '../engine/abilities/filefriend.js';
import { ride, seat } from '../engine/abilities/hitchhike.js';
import { trick } from '../engine/abilities/leaftrick.js';
import { friendToDress, wearAWhile } from '../engine/abilities/wearawhile.js';
import goodasnew, { remade } from '../engine/abilities/goodasnew.js';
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
    for (const body of Object.keys(wardrobe(design, 'body'))) if (covered(face, squares, dressed(design, view, { body }).squares).length) over.push(`${id} ${view} ${body}`);
  }
  assert.deepEqual(over, []);
});

test('whoever can be dressed keeps the eyes free in clothes, squashed and lying down too', () => {
  const MARK = '#010203', over = [];
  for (const design of Object.values(designs).filter(d => d.outfits.includes('body'))) for (const shape of ['normal', 'squash', 'stretch', 'tall', 'lie']) for (const variant of [null, ...(shape === 'lie' ? [] : Object.keys(design.body.variants || {}))]) {
    // (The block's eyes are squares of their own kind, everybody else's have their own colors.)
    const drawn = (body, eyeColors) => new Map(buildCompanion(design, { ...REST, ...shapesOf(design)[shape], variant, view: 'front', face: 1, eyeColors, outfit: { head: 'none', body } }, 0).px.map(([c, r, tag]) => [`${c},${r}`, tag]));
    const eyes = [...drawn('none', { white: MARK, iris: MARK })].filter(([, tag]) => tag === MARK || tag === 'E').map(([square]) => square), bare = drawn('none');
    for (const body of Object.keys(wardrobe(design, 'body'))) if (covered(eyes, bare, drawn(body)).length) over.push(`${design.id} ${shape}${variant ? ` ${variant}` : ''} ${body}`);
  }
  assert.deepEqual(over, []);
});

test('wherever it looks, clothes stay off its eyes, in every shape and from the side as well', () => {
  const MARK = '#010203', over = [];
  let seen = 0;
  for (const design of Object.values(designs).filter(d => d.outfits.includes('body'))) for (const [shape, size] of Object.entries(shapesOf(design))) for (const eyes of ['center', 'down', 'up', 'left', 'right', 'wide', 'closed', 'sleep']) {
    const view = /^(side|lean)/.test(shape) ? 'side' : 'front';
    const drawn = (body, eyeColors) => new Map(buildCompanion(design, { ...REST, ...size, eyes, view, face: 1, eyeColors, outfit: { head: 'none', body } }, 0).px.map(([c, r, tag]) => [`${c},${r}`, tag]));
    const its = [...drawn('none', { white: MARK, iris: MARK })].filter(([, tag]) => tag === MARK || tag === 'E').map(([square]) => square), bare = drawn('none');
    for (const body of Object.keys(wardrobe(design, 'body'))) { seen++; if (covered(its, bare, drawn(body)).length) over.push(`${design.id} ${shape} ${eyes} ${body}`); }
  }
  assert.deepEqual(over, []);
  assert.ok(seen > 5000, `${seen} looked at`);
});

test('a suit is on the body only, not on the gills beside it', () => {
  const { squares } = dressed(designs.axolotl, 'front'), worn = dressed(designs.axolotl, 'front', { body: 'suit' }).squares;
  const gills = [...squares].filter(([, tag]) => ['@o', '@G', '@g'].includes(tag)).map(([square]) => square);
  assert.ok(gills.length > 20, `its gills: ${gills.length}`);
  assert.deepEqual(covered(gills, squares, worn), []);
});

const HATS = Object.keys(OUTFITS.head).filter(head => head !== 'none');
// How a hat sits on that drawing (`how`: a look, a view, the size it's drawn at): the rows between its lowest squares and what it is on, at the nearest and
// under its middle, its squares, where the middle is (`at`, a column of the drawing), on how many columns it stands, and how much of the eyes it hides (0..1; `eyes`: their squares).
function sits(design, how, head, eyes) {
  const rig = on => buildCompanion(design, { ...REST, face: 1, ...how, outfit: { head: on, body: 'none' } }, 0), drawn = ({ px }) => new Map(px.map(([c, r, tag]) => [`${c},${r}`, tag]));
  const own = rig('none'), bare = drawn(own), worn = drawn(rig(head)), hat = [...worn].filter(([square, tag]) => tag[0] === '#' && bare.get(square) !== tag).map(([square]) => square.split(',').map(Number));
  const its = new Set(hat.map(String)), last = Math.max(...hat.map(([, r]) => r)), row = hat.filter(([, r]) => r === last).map(([c]) => c).sort((a, b) => a - b);
  const under = c => { let n = 0; while (n < 99 && (!worn.has(`${c},${last + 1 + n}`) || its.has(`${c},${last + 1 + n}`))) n++; return n; };
  const middle = row.slice(Math.floor(row.length / 2) - 1, Math.floor(row.length / 2) + 1);
  return { hat, at: (row[0] + row.at(-1) + 1) / 2 - own.L0, near: Math.min(...row.map(under)), stands: row.filter(c => !under(c)).length, middle: Math.min(...middle.map(under)), hidden: eyes.length ? eyes.filter(square => its.has(square)).length / eyes.length : 0 };
}
const HATLESS = ['mantis-shrimp'];          // (its eyes are on stalks to both sides of where a hat would be: from the side every hat was before them)
const EYELESS = ['duke', 'lucky-cat'];      // (Duke has none. The cat's are always shut, two arcs in its drawing: those are the squares its design names.)
const hatted = ids.filter(id => designs[id].outfits.includes('head'));

test('a hat sits on the head, from the front and from the side, and leaves an eye to see', () => {
  const wrong = [], eyeless = new Set(), across = new Set(), points = new Set();
  for (const id of hatted) for (const view of ['front', 'side']) {
    const design = designs[id], how = { ...shapesOf(design)[VIEWS[view]], view }, eyes = [...eyeSquares(design, { view }).keys()];
    if (!eyes.length) {
      eyeless.add(id);
      const { rig } = dressed(design, view), at = id === 'duke' ? [] : view === 'side' ? design.body.side.eyes : design.body.eyes.at;
      eyes.push(...at.map(([c, r]) => `${rig.L0 + c},${rig.top + r}`));
    }
    for (const head of HATS) {
      const { near, middle, stands, hidden } = sits(design, how, head, eyes);
      if (near || middle > 1 || hidden > 0.5) wrong.push(`${id} ${view} ${head}: ${near} and ${middle} above it, ${hidden} of the eyes`);
      if (middle) across.add(`${id} ${view}`);
      if (stands < 2) points.add(`${id} ${view}`);
    }
  }
  assert.deepEqual(wrong, []);
  assert.deepEqual(ids.filter(id => !designs[id].outfits.includes('head')), HATLESS);
  assert.deepEqual([...eyeless], EYELESS);
  assert.deepEqual([...points], ['duke front', 'duke side']);     // (whose head comes to a point)
  // Those it lies across, with a row of air under its middle: the folder's tab, the bells of the clock, and a corner.
  assert.deepEqual([...across].sort(), ['clock front', 'clock side', 'explorer front', 'explorer side', 'vscode side']);
});

// The looks in which a hat goes along with a head that is lower, higher or elsewhere than otherwise.
const LOOKS = {
  front: { 'hermit-crab': ['bare'], voxel: ['flat'], glyph: ['cross'], 'loose-shadow': ['flat'], jellyfish: ['out'], clippy: ['knot', 'heart'], 'easter-bunny': ['nap'], duck: ['nod'], sherlock: ['nap'], heinzel: ['capdown'],
    phoenix: ['ashes', 'ashes2'], snail: ['shell', 'peek'], cursor: ['hand', 'point', 'grab', 'ibeam', 'resizeV', 'resizeH', 'hourglass1', 'hourglass2', 'hourglass3'] },
  side: { 'hermit-crab': ['cup', 'dice', 'can', 'cottage', 'gold', 'bare'], 'loose-shadow': ['flat'], jellyfish: ['out'], heinzel: ['capdown'], panda: ['ball'], axolotl: ['curl'], anubis: ['shrine'], wolpertinger: ['curl'],
    hedgehog: ['ball', 'peek'], cerberus: ['sit', 'curl'], snail: ['shell', 'peek'] },
};
test('in every skin with a drawing of its own, and in a look of its own, the hat goes where the head is', () => {
  const wrong = [];
  let seen = 0;
  for (const view of ['front', 'side']) for (const id of hatted) for (const skin of ['original', ...Object.keys(designs[id].skins ?? {}).filter(key => designs[id].skins[key].body)]) for (const variant of [null, ...(LOOKS[view][id] ?? [])]) {
    const design = lookFor(designs[id], skin).design || designs[id], { body } = design, drawing = view === 'side' && body.side?.art ? body.side : body, look = variant ? drawing.variants[variant] : drawing;
    if (body.kind !== 'art') continue;
    // (There is air inside a paper clip. Some are drawn larger or smaller than it is otherwise, and shown so.)
    const [art, own] = [drawing.art, look.art ?? drawing.art], resized = own.length !== art.length || own[0].length !== art[0].length;
    const how = { ...shapesOf(design)[VIEWS[view]], ...(resized && { bw: own[0].length, bh: own.length }), view, variant };
    for (const head of HATS) {
      const { near, middle } = sits(design, how, head, []);
      seen++;
      if (near || middle > (id === 'clippy' ? 2 : 1)) wrong.push(`${id} ${skin} ${variant ?? ''} ${view} ${head}: ${near} and ${middle} above it`);
    }
  }
  assert.deepEqual(wrong, []);
  assert.ok(seen > 900, `only ${seen} looked at`);
});

test('a hat is in the middle of who is rolled up in a ball, over the eyes of the sleeping Wolpertinger, and beside those of the snail', () => {
  const off = [];
  for (const [id, variant, over] of [['panda', 'ball'], ['hedgehog', 'ball'], ['hedgehog', 'peek'], ['wolpertinger', 'curl', 12]]) {
    const design = designs[id], [[...row], ...rest] = design.body.side.variants[variant].art, how = { ...shapesOf(design).side, bw: row.length, bh: rest.length + 1, view: 'side', variant };
    for (const head of HATS) {
      const { at } = sits(design, how, head, []), wanted = over ?? row.length / 2;
      if (Math.abs(at - wanted) > 2) off.push(`${id} ${variant} ${head}: ${at}, not ${wanted}`);
    }
  }
  for (const skin of ['original', 'strawberry', 'cottage', 'golden']) for (const [view, variant] of [['front', null], ['side', null], ['side', 'glide1'], ['side', 'glide2'], ['side', 'glide3']]) {
    const design = lookFor(designs.snail, skin).design || designs.snail, eyes = [...eyeSquares(design, { view }).keys()];
    for (const head of HATS) {
      const its = new Set(sits(design, { ...shapesOf(design)[VIEWS[view]], view, variant }, head, eyes).hat.map(String));
      if (eyes.some(square => { const [c, r] = square.split(',').map(Number); return its.has(square) || its.has(`${c},${r - 1}`); })) off.push(`snail ${skin} ${view} ${variant ?? ''} ${head}`);
    }
  }
  assert.deepEqual(off, []);
});

// What is drawn of its hat just now: squares in the hat's own colors, which its drawing has none of.
const hatShows = (me, squares) => me.rig.px.some(([, , tag]) => squares.has(tag));
const ofHat = (id, head) => { const bare = new Set(dressed(designs[id], 'front').rig.px.map(q => q[2])); return new Set(dressed(designs[id], 'front', { head }).rig.px.map(q => q[2]).filter(tag => tag[0] === '#' && !bare.has(tag))); };
test('the Cheshire Cat\'s hat goes with its ears and comes back with them, and none hangs over the grin alone', async () => {
  for (const cut of [false, true]) {
    const world = await live(['cheshire-cat']);
    try {
      world.place('cheshire-cat', 'window', 800);
      const me = world.me('cheshire-cat'), red = ofHat('cheshire-cat', 'tophat');
      world.runtime.setCompanion('cheshire-cat', { outfit: { head: 'tophat' } });
      await world.play(100);
      assert.ok(red.size && hatShows(me, red), 'it has one on');
      let over = false, grins = 0, hung = 0, awake = false, grin = false;
      world.runtime.commands.run(me, async g => { try { await sleep(g, () => awake, { minMs: 3000 }); } finally { over = true; } });
      await world.until(() => {
        if (grin && hatShows(me, red)) hung++;       // (drawn since it is one)
        grin = /^grin/.test(me.pose.variant);
        if (grin && ++grins > 200) { awake = true; if (cut) world.runtime.commands.run(me, async () => {}); }
        return over;
      });
      await world.play(100);
      assert.ok(grins > 200, `only the grin for ${grins} frames`);
      assert.equal(hung, 0, 'frames with a hat over it');
      assert.ok(me.outfit.head === 'tophat' && me.wornForNow === null && hatShows(me, red), 'it has it on again');
      assert.deepEqual(world.errors, []);
    } finally { await world.close(); }
  }
});

test('while the Kitsune looks like a friend its own hat is gone, and then it is back', async () => {
  for (const cut of [false, true]) {
    const world = await live(['kitsune', 'clawd']);
    try {
      world.place('kitsune', 'window', 700);
      world.place('clawd', 'window', 800);
      const [me, F] = ['kitsune', 'clawd'].map(world.me), red = ofHat('kitsune', 'tophat');
      world.runtime.setCompanion('kitsune', { outfit: { head: 'tophat' } });
      await world.play(100);
      let over = false, copied = 0, hung = 0;
      world.runtime.commands.runPair(me, F, async (g, gF) => { try { await trick(g, gF); } finally { over = true; } });
      await world.until(() => {
        if ([...props].some(p => p.kind === 'leafCopy')) { copied++; if (hatShows(me, red)) hung++; if (cut && copied > 60) world.runtime.commands.run(me, async () => {}); }
        return over;
      });
      await world.play(100);
      assert.ok(copied > 60, `the friend's double for ${copied} frames`);
      assert.equal(hung, 0, 'frames with two hats');
      assert.ok(me.outfit.head === 'tophat' && me.wornForNow === null && hatShows(me, red), 'it has it on again');
      assert.deepEqual(world.errors, []);
    } finally { await world.close(); }
  }
});

// Whether a thing draws anything at all just now.
function shows(thing) {
  const { ctx } = env;
  let count = 0;
  env.ctx = new Proxy({}, { get: (_, key) => () => { if (/^(fill|draw)/.test(key)) count++; }, set: () => true });
  try { thing.drawFront(clockNow()); } finally { env.ctx = ctx; }
  return count > 0;
}
test('what it got from a friend to wear is gone, too, while the Kitsune looks like a friend', async () => {
  for (const [from, give] of [['spider', async (world, me, giver) => wearAWhile(giver, me, [[0, 0, '#123456']], 60000)], ['recycle-bin', async (world, me, giver) => {
    let over = false;
    world.runtime.commands.runPair(giver, me, async (g, o) => { try { await remade([g, o]); } finally { over = true; } });
    await world.until(() => over);
  }]]) for (const chosen of ['none', 'tophat']) {
    const world = await live(['kitsune', 'clawd', from]);
    try {
      world.place('clawd', 'window', 800);
      world.place('kitsune', 'window', 700);
      world.place(from, 'window', 640);
      const [me, F, giver] = ['kitsune', 'clawd', from].map(world.me);
      await world.play(100);
      await give(world, me, giver);
      world.runtime.setCompanion('kitsune', { outfit: { head: chosen } });
      const gift = [...props].find(p => ['worn', 'papercrown'].includes(p.kind) && p.me === me);
      assert.ok(gift, `${from}: it got something`);
      if (chosen === 'none') assert.ok(shows(gift), `${from}: and wears it`);
      let over = false, copied = 0, hung = 0;
      world.runtime.commands.runPair(me, F, async (g, gF) => { try { await trick(g, gF); } finally { over = true; } });
      await world.until(() => { if ([...props].some(p => p.kind === 'leafCopy')) { copied++; if (props.has(gift) && shows(gift)) hung++; } return over; });
      assert.ok(copied > 60, `the friend's double for ${copied} frames`);
      assert.equal(hung, 0, `${from}, ${chosen}: frames with it over the double`);
      assert.deepEqual(world.errors, []);
    } finally { await world.close(); }
  }
});

test('nobody puts a hat on the mantis shrimp, on which it would lie over its eyes', async () => {
  const world = await live(['mantis-shrimp', 'recycle-bin', 'clawd']);
  try {
    world.place('recycle-bin', 'window', 700);
    world.place('mantis-shrimp', 'window', 740);
    world.place('clawd', 'floor', 100);
    const [shrimp, bin, clawd] = ['mantis-shrimp', 'recycle-bin', 'clawd'].map(world.me);
    assert.equal(friendToDress(bin, 200), null);
    let over = false;
    world.runtime.commands.run(bin, async g => { try { await goodasnew.idle(g); } finally { over = true; } });
    let crowned = false;
    await world.until(() => { crowned ||= [...props].some(p => p.kind === 'papercrown'); return over; });
    assert.equal(crowned, false);
    world.place('clawd', 'window', 660);
    assert.equal(friendToDress(bin, 200), clawd, 'the other one is asked, though it stands no nearer');
  } finally { await world.close(); }
});

test('the Phoenix\'s eyes show on its head in every skin', () => {
  const near = {};
  for (const skin of ['original', ...skinsFor(designs.phoenix)]) for (const view of ['front', 'side']) {
    const look = lookFor(designs.phoenix, skin), design = look.design || designs.phoenix, eyes = eyeSquares(design, { view, eyeColors: look.eyes }), { squares } = dressed(design, view), its = (tag, c, r) => colorOf(tag, c, r, 0, look);
    for (const [square, tag] of eyes) {
      const [c, r] = square.split(',').map(Number), around = [[c - 1, r], [c + 1, r], [c, r - 1], [c, r + 1]].filter(at => squares.has(String(at)) && !eyes.has(String(at)));
      for (const at of around) near[skin] = Math.min(near[skin] ?? 1, apart(its(tag, c, r), its(squares.get(String(at)), ...at)));
    }
  }
  assert.deepEqual(Object.entries(near).filter(([, far]) => far < 0.15), []);
  assert.ok(Object.keys(near).length > 10);
});

test('there is room for the whole hat below the top of the screen, in every skin and from the side as well', () => {
  Object.assign(env, { S: 4, ctx: document.createElement('canvas').getContext() });
  const highestRow = (...on) => -Math.min(...dressed(...on).rig.px.map(q => q[1])), wrong = [];
  let seen = 0;
  for (const id of ids) if (designs[id].outfits?.includes('head')) for (const skin of new Set(['original', ...skinsFor(designs[id])])) {
    const look = lookFor(designs[id], skin), design = look.design || designs[id];
    if (skin !== 'original' && !look.design) continue;                     // (only other colors)
    for (const head of ['tophat', 'party', 'nightcap']) {
      const me = Object.assign(makeCompanion(designs[id], 4), { look, outfit: { body: 'none', head } });
      for (const view of Object.keys(VIEWS)) {
        const high = highestRow(design, view, { head }), room = highest(me, 1);
        seen++;
        if (high > highestRow(design, view) && high > room) wrong.push(`${id} ${skin} ${head} ${view}: ${high} rows, room for ${room}`);
      }
    }
  }
  assert.deepEqual(wrong, []);
  assert.ok(seen > 700, `${seen} looked at`);
  // And no more than it takes.
  for (const id of ['snail', 'clawd', 'capybara', 'duo']) for (const head of ['tophat', 'party']) {
    const me = makeCompanion(designs[id], 4), { bh, leg } = me.shapes.normal;
    me.outfit.head = head;
    assert.equal(hatAbove(me), Math.max(0, ...Object.keys(VIEWS).map(view => highestRow(designs[id], view, { head }) - bh - leg)), `${id} ${head}`);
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
