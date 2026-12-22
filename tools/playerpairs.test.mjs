// The player skins' moves for two: sharing the bed (engine/abilities/playerbed.js) and hiding as a
// cushion (playerhide.js): node --test tools/playerpairs.test.mjs

import test from 'node:test';
import assert from 'node:assert/strict';
import { S, scene, pass, interrupt, kinds } from './lib/playerstage.mjs';

const { startRun, Cancelled } = await import('../engine/core.js'), { hooks } = await import('../engine/acts.js');
const { default: bed, guardBed, bedSpot } = await import('../engine/abilities/playerbed.js'), { default: hide, hideAndSeek, rowSpot } = await import('../engine/abilities/playerhide.js');
const { partnerFor } = await import('../engine/abilities/playerbox.js');
const MOVES = [['the bed', guardBed, bedSpot, 'cushionbed'], ['hiding', hideAndSeek, rowSpot, 'cushionrow']];

function play(script, all) {
  const P = { over: false };
  script(all.map(me => startRun(me))).then(() => { P.over = true; }, e => { if (!(e instanceof Cancelled)) throw e; });
  return P;
}
const asEver = (me, when) => {
  const p = me.pose;
  assert.ok(me.alpha === 1 && !me.jump && !me.moving && !p.sit && p.legs === 'stand' && p.armL === 'side' && p.armR === 'side' && me.target.leg === me.shapes.normal.leg, `${when}: ${me.design.id} stands there as ever`);
};

test('there has to be room for all of it, on the side the other one is, or on the other', () => {
  for (const [name, , spotFor] of MOVES) {
    const where = opts => { const [me, o] = scene(opts); return spotFor(me, o); };
    assert.deepEqual([where({ others: [130] }).d, where({ others: [70] }).d], [1, -1], name);
    assert.equal(where({ x: 185, others: [195] }).x < 185 * S, true, `${name}: in from the edge`);
    assert.equal(where({ x1: 80, x2: 120, x: 90, others: [110] }), null, `${name}: a narrow window`);
    assert.equal(where({ y: 20, others: [130] }), null, `${name}: at the top of the screen`);
    assert.equal(where({ kind: 'text', others: [130] }), null, `${name}: on a line of text`);
    const [me, o, third] = scene({ x1: 60, x2: 140, others: [130, 112] });
    assert.equal(spotFor(me, o), null, `${name}: not on top of ${third.design.id}`);
  }
});

test('played to the end, both stand there as ever and nothing is left', async () => {
  for (const [name, script, , kind] of MOVES) {
    const all = scene({ others: [135] }), P = play(script, all);
    let seen = false;
    await pass(24000, () => { seen ||= kinds().includes(kind); });
    assert.ok(P.over && seen, `${name}: played`);
    for (const me of all) asEver(me, name);
    assert.deepEqual(kinds(), [], `${name}: left behind`);
  }
});

test('either is called away at any moment: all of it comes down, and the other is fine', async () => {
  for (const [name, script, , kind] of MOVES) for (let cut = 1500, k = 0; cut < 15000; cut += 1100, k++) {
    const all = scene({ others: [135] }), away = all[k % 2], stays = all[1 - k % 2], when = `${name}, ${cut} ms, ${k % 2 ? 'the other one' : 'its builder'} called away`;
    play(script, all);
    await pass(cut);
    await interrupt(away);
    assert.ok(!kinds().includes(kind), `${when}: it still stands`);
    await pass(400);
    if (!stays.dest) asEver(stays, when);
    asEver(away, when);
    await pass(3200);
    assert.deepEqual(kinds(), [], `${when}: left behind`);
  }
});

test('it asks the nearest one that is free; on its own only seldom, and never in the middle of something', async () => {
  for (const [name, move] of [['the bed', bed], ['hiding', hide]]) {
    const [me, far, near] = scene({ x: 60, others: [150, 110] }), asked = [];
    hooks.playWith = (_, others) => { asked.push(...others); return true; };
    const idle = more => move.idle(Object.assign(startRun(me), more));
    me.idle = false;
    await idle();
    assert.deepEqual(asked, [near], `${name}: asked to`);
    me.idle = true;
    await idle();
    assert.equal(asked.length, 1, `${name}: not again right away`);
    me.idle = false;
    await idle({ together: true });
    assert.equal(asked.length, 1, `${name}: not in the middle of something`);
    near.sleeping = true;
    await idle();
    assert.deepEqual(asked, [near, far], `${name}: the sleeper is left alone`);
    me.idle = true;
    assert.equal(partnerFor(me, () => true), undefined, 'on its own it asks nobody far off');
  }
});
