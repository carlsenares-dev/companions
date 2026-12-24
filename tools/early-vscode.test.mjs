// Codi's, Maili's and Clippy's own moves: what they put into the world goes again, nothing of theirs stands past the
// end of a short window, and what needs somebody else has a way of its own when nobody is there.
// Runs on the real runtime (tools/lib/live.mjs): node --test tools/early-vscode.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { live, WINDOW } from './lib/live.mjs';
import { ability } from '../engine/abilities.js';
import { props } from '../engine/stage.js';
import { travelTo } from '../engine/travel.js';

const kinds = () => [...props].map(p => p.kind);
const upright = me => { assert.equal(me.rot, 0); assert.equal(me.jump, 0); assert.equal(me.alpha, 1); assert.ok(!me.pose.variant, `it kept the look ${me.pose.variant}`); };
// A world for one test, closed whatever happens.
async function inWorld(ids, options, play) {
  const world = await live(ids, options);
  try { await world.play(1500); await play(world); assert.deepEqual(world.errors, []); } finally { await world.close(); }
}
// It does its idle `name` once, to the end, while look() watches every frame.
async function whole(world, id, name, look = () => {}) {
  const me = world.me(id);
  world.runtime.on('frame', () => look(me));
  world.runtime.commands.run(me, g => ability(name).idle(g));
  await world.play(300);
  return world.until(() => me.idle, 40000);
}

// ---------- Codi ----------
test('the others of itself stand on its window, also near its ends, and go again', async () => {
  const SHORT = { id: 'short', kind: 'edge', x1: 300, x2: 620, y: 500 };
  for (const x of [340, 460, 580]) await inWorld(['vscode'], { surfaces: [SHORT], seed: `copies ${x}` }, async world => {
    world.place('vscode', 'short', x);
    const at = world.me('vscode').x, seen = [];
    const look = () => { for (const p of props) if (p.kind === 'lookalike') seen.push(p.c.x); };
    for (const name of ['mergeconflict', 'multicursor']) {
      seen.length = 0;
      await whole(world, 'vscode', name, look);
      assert.ok(seen.length, `${name} at ${x}: never another one of it`);
      assert.ok(Math.min(...seen) >= SHORT.x1 + 20 && Math.max(...seen) <= SHORT.x2 - 20, `${name}: from ${Math.min(...seen)} to ${Math.max(...seen)}`);
      assert.deepEqual(kinds(), []);
      upright(world.me('vscode'));
      assert.equal(world.me('vscode').x, at);
    }
  });
});

test('with no room for another one of it, it does it by itself', async () => {
  await inWorld(['vscode'], { surfaces: [{ id: 'narrow', kind: 'edge', x1: 400, x2: 490, y: 500 }], seed: 'narrow' }, async world => {
    world.place('vscode', 'narrow', 445);
    const looks = new Set();
    for (const name of ['mergeconflict', 'multicursor', 'straighten']) await whole(world, 'vscode', name, me => { looks.add(me.pose.variant); assert.ok(!kinds().includes('lookalike')); });
    assert.ok(looks.has('both') && looks.has('tidy'), `its looks were ${[...looks]}`);
    upright(world.me('vscode'));
  });
});

test('a friend it straightens up is free and upright again when Codi is picked up, and the other way round', async () => {
  for (const [who, name] of [['vscode', 'straighten'], ['clawd', 'straighten'], ['vscode', 'multicursor'], ['clawd', 'multicursor']]) {
    await inWorld(['vscode', 'clawd'], { seed: `${name} ${who}` }, async world => {
      world.place('vscode', 'window', 600); world.place('clawd', 'window', 720);
      const A = world.me('vscode'), F = world.me('clawd');
      world.runtime.commands.run(A, g => ability(name).idle(g));
      await world.until(() => Math.abs(F.rot) > 0.15, 20000);
      const drop = world.pickUp(who);
      await world.play(700);
      const other = who === 'vscode' ? F : A;
      assert.equal(other.rot, 0); assert.equal(other.jump, 0); assert.ok(!other.moving);
      assert.deepEqual(kinds().filter(k => ['guideline', 'lid', 'cursors', 'lookalike'].includes(k)), []);
      drop();
      await world.until(() => A.idle && F.idle && A.anchor && F.anchor, 20000);
      upright(A); upright(F);
    });
  }
});

test('the jump with the red dots ends where it was going, and falls when that is gone', async () => {
  const HIGH = { id: 'high', kind: 'edge', x1: 900, x2: 1300, y: 300 };
  await inWorld(['vscode'], { surfaces: [WINDOW, HIGH], seed: 'dots' }, async world => {
    const me = world.me('vscode'), to = { ledge: null, dx: 200, rest: 'stand' };
    world.place('vscode', 'high', 1100); to.ledge = me.anchor.ledge;
    world.place('vscode', 'window', 500);
    world.runtime.commands.run(me, g => travelTo(to, g, 'stepthrough'));
    await world.until(() => me.rot > Math.PI - 0.001, 8000);
    const x = me.x;
    await world.play(500);
    assert.equal(me.x, x, 'at a dot it hangs still');
    await world.until(() => me.idle, 10000);
    assert.equal(me.y, 300); assert.equal(me.x, 1100); upright(me); assert.deepEqual(kinds(), []);
    world.place('vscode', 'window', 500);
    world.runtime.commands.run(me, g => travelTo(to, g, 'stepthrough'));
    await world.until(() => me.rot > 3, 8000);
    world.screen.surfaces.pop();
    await world.until(() => me.idle && me.anchor, 10000);
    assert.equal(me.anchor.ledge.id, 'window'); upright(me); assert.deepEqual(kinds(), []);
  });
});

// ---------- Maili ----------
test('the heap of post and the run after a letter stay on its window', async () => {
  const SHORT = { id: 'short', kind: 'edge', x1: 300, x2: 460, y: 500 };
  for (const x of [335, 380, 425]) await inWorld(['mail'], { surfaces: [SHORT], seed: `post ${x}` }, async world => {
    world.place('mail', 'short', x);
    const at = world.me('mail').x, lay = [], ran = [];
    await whole(world, 'mail', 'postpile', () => { for (const p of props) if (p.kind === 'postheap') lay.push(...p.letters.map(l => at + l.dx)); });
    assert.ok(new Set(lay).size > 8, `only ${new Set(lay).size} letters`);
    assert.ok(Math.min(...lay) - 12 >= SHORT.x1 && Math.max(...lay) + 16 <= SHORT.x2, `letters from ${Math.min(...lay)} to ${Math.max(...lay)}`);
    await whole(world, 'mail', 'unsend', me => ran.push(me.x));
    assert.ok(Math.min(...ran) >= Math.min(at, SHORT.x1 + 28) && Math.max(...ran) <= Math.max(at, SHORT.x2 - 28), `it ran from ${Math.min(...ran)} to ${Math.max(...ran)}`);
    assert.ok(Math.max(...ran) > Math.min(...ran), 'it never ran');
    assert.equal(world.me('mail').x, at); upright(world.me('mail')); assert.deepEqual(kinds(), []);
  });
});

test('whoever is clipped on is free again when one of them is picked up, and the moth does when nobody is there', async () => {
  for (const who of ['mail', 'clawd']) await inWorld(['mail', 'clawd'], { seed: `clip ${who}` }, async world => {
    world.place('mail', 'window', 600); world.place('clawd', 'window', 720);
    const A = world.me('mail'), F = world.me('clawd');
    world.runtime.commands.run(A, g => ability('attachment').idle(g));
    await world.until(() => kinds().includes('bigclip') && F.rot, 20000);
    const drop = world.pickUp(who);
    await world.play(700);
    const other = who === 'mail' ? F : A;
    assert.equal(other.rot, 0); assert.equal(other.jump, 0); assert.ok(!other.moving); assert.equal(other.y, 500);
    assert.ok(!kinds().includes('bigclip') && !kinds().includes('moth'), `${kinds()}`);
    drop();
    await world.until(() => A.idle && F.idle && A.anchor && F.anchor, 20000);
    upright(A); upright(F);
  });
  await inWorld(['mail'], { seed: 'moth' }, async world => {
    let up = 0;
    world.place('mail', 'window', 700);
    await whole(world, 'mail', 'attachment', me => { up = Math.max(up, me.jump); });
    assert.ok(up > 8 * 4, `the moth took it ${up} px up`);
    upright(world.me('mail')); assert.equal(world.me('mail').x, 700); assert.deepEqual(kinds(), []);
  });
});

test('posted, it gets there with its stamps off again, also when a window closes on the way', async () => {
  const LOW = { id: 'low', kind: 'edge', x1: 200, x2: 600, y: 600 }, HIGH = { id: 'high', kind: 'edge', x1: 900, x2: 1300, y: 300 };
  for (const gone of [null, 'low', 'high']) await inWorld(['mail'], { surfaces: [LOW, HIGH], seed: `posted ${gone}` }, async world => {
    const me = world.me('mail');
    world.place('mail', 'high', 1100);
    const to = { ledge: me.anchor.ledge, dx: 200, rest: 'stand' }, looks = new Set();
    world.place('mail', 'low', 400);
    world.runtime.on('frame', () => looks.add(me.pose.variant));
    world.runtime.commands.run(me, g => travelTo(to, g, 'postage'));
    await world.until(() => me.pose.legs === 'none' && Math.abs(me.rot) > 1, 8000);
    if (gone) world.screen.surfaces.splice(gone === 'low' ? 0 : 1, 1);
    await world.until(() => me.idle && me.anchor, 20000);
    if (gone !== 'high') { assert.equal(me.anchor.ledge.id, 'high'); assert.equal(looks.has('overstamped'), !gone); }     // (with nothing left to come back to it flies on)
    upright(me); assert.deepEqual(kinds(), []);
  });
});

// ---------- Clippy ----------
test('whoever sits on Clippy is free and on the ground again when one of them is picked up, and a bird comes when nobody is there', async () => {
  for (const who of ['clippy', 'clawd']) await inWorld(['clippy', 'clawd'], { seed: `stool ${who}` }, async world => {
    world.place('clippy', 'window', 600); world.place('clawd', 'window', 720);
    const A = world.me('clippy'), F = world.me('clawd'), looks = new Set();
    world.runtime.commands.run(A, g => ability('wireseat').idle(g));
    await world.until(() => { looks.add(A.pose.variant); return A.pose.variant === 'flat'; }, 20000);
    assert.ok(looks.has('stool') && looks.has('sagging'));
    assert.equal(F.jump, A.shape.bh * A.s, 'it sits on top of it');
    const drop = world.pickUp(who);
    await world.play(1200);
    const other = who === 'clippy' ? F : A;
    assert.equal(other.y - other.jump, 500, 'on the ground'); upright(other); assert.ok(!other.moving);
    drop();
    await world.until(() => A.idle && F.idle && A.anchor && F.anchor, 20000);
    upright(A); upright(F); assert.deepEqual(kinds(), []);
  });
  await inWorld(['clippy'], { seed: 'bird' }, async world => {
    let birds = 0;
    world.place('clippy', 'window', 700);
    await whole(world, 'clippy', 'wireseat', () => { birds += kinds().includes('bird'); });
    assert.ok(birds > 100, 'a bird sat on it');
    upright(world.me('clippy')); assert.deepEqual(kinds(), []);
  });
});

test('the sheets lie down inside the ends of its window, and it is a paperclip again after its shapes', async () => {
  const SHORT = { id: 'short', kind: 'edge', x1: 300, x2: 560, y: 500 };
  for (const x of [330, 430, 530]) await inWorld(['clippy'], { surfaces: [SHORT], seed: `sheets ${x}` }, async world => {
    world.place('clippy', 'short', x);
    const me = world.me('clippy'), ends = [], looks = new Set();
    await whole(world, 'clippy', 'loosesheets', () => {
      for (const p of props) if (p.kind === 'sheets') for (const sheet of p.loose) if (sheet.at !== undefined) ends.push(sheet.x - 6 * me.s * Math.cos(sheet.rot), sheet.x + 14 * me.s * Math.sin(sheet.rot));
    });
    assert.ok(ends.length > 100, 'they slipped off');
    assert.ok(Math.min(...ends) >= SHORT.x1 - 8 && Math.max(...ends) <= SHORT.x2 + 8, `sheets from ${Math.min(...ends)} to ${Math.max(...ends)}`);
    assert.ok(me.x >= SHORT.x1 + 20 && me.x <= SHORT.x2 - 20, `it walked to ${me.x}`);
    await whole(world, 'clippy', 'bendwire', () => looks.add(me.pose.variant));
    assert.ok(['heart', 'swan', 'bike', 'wire', 'zigzag', 'spiral', 'knot'].every(look => looks.has(look)), `${[...looks]}`);
    upright(me); assert.equal(me.shape.bw, me.shapes.normal.bw); assert.deepEqual(kinds(), []);
  });
});

test('the magnet brings it where it was going, also when a window closes on the way', async () => {
  const LOW = { id: 'low', kind: 'edge', x1: 200, x2: 600, y: 600 }, HIGH = { id: 'high', kind: 'edge', x1: 900, x2: 1300, y: 300 };
  for (const gone of [null, 'low', 'high']) for (const when of [0.2, 3]) await inWorld(['clippy'], { surfaces: [LOW, HIGH], seed: `magnet ${gone} ${when}` }, async world => {
    const me = world.me('clippy');
    world.place('clippy', 'high', 1100);
    const to = { ledge: me.anchor.ledge, dx: 200, rest: 'stand' };
    world.place('clippy', 'low', 400);
    world.runtime.commands.run(me, g => travelTo(to, g, 'magnet'));
    await world.until(() => Math.abs(me.rot) > when, 8000);
    if (gone) world.screen.surfaces.splice(gone === 'low' ? 0 : 1, 1);
    await world.until(() => me.idle && me.anchor, 20000);
    if (!gone || (gone === 'low' && when > 1)) { assert.equal(me.anchor.ledge.id, 'high'); assert.equal(me.x, 1100); }
    upright(me); assert.deepEqual(kinds(), []);
  });
});
