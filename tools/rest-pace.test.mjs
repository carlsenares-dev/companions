// What companions have with them says how often it has to be drawn (`redraw`, desktop/app/pacing.js): it changes no more often
// than that. (Everybody's: node tools/rest-pace.mjs --check.)
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { design, late, overlooked, watch } from './lib/rest-watch.mjs';
import { animated } from './lib/animated.mjs';
import { ownIdle } from '../engine/catalog.js';
import { withPlays } from '../engine/plays.js';
import { env } from '../engine/core.js';
import { props } from '../engine/stage.js';
import sleeper from '../engine/abilities/sleeper.js';

for (const id of ['athena', 'cat', 'cerberus', 'clippy', 'excel', 'hamster', 'lisp-alien', 'midas', 'packet', 'raccoon', 'zombie']) {
  test(`what ${id} has with it changes no more often than it says, asleep and awake`, async () => {
    const { missed, errors } = await overlooked(design(id));
    assert.deepEqual(errors, []);
    assert.deepEqual([...missed].map(([kind, list]) => `${kind}: ${list.length} times`), []);
  });
}

test('one that says it is still, or calm, and moves on by itself is found', async () => {
  for (const [redraw, every, found] of [['still', 900, true], ['calm', 100, true], ['calm', 900, false], ['drift', 100, false], [undefined, 100, false]]) {
    const lamp = { kind: 'lamp', redraw, draw(now) { env.ctx.fillStyle = '#FFD23F'; env.ctx.fillRect(40 + 5 * (Math.floor(now / every) % 2), 40, 5, 5); } };
    const seen = await watch({ designs: { bit: design('bit') }, awake: ['bit'], seconds: 6, steady: true, look: () => props.add(lamp) });
    assert.deepEqual(seen.errors, []);
    assert.equal(late(seen.frames).some(one => one.part === lamp), found, `${redraw}, another picture every ${every} ms`);
    props.delete(lamp);
  }
});

test('embers that rise off a design are drawn 15 times a second, rain that falls off one 30 times', async () => {
  for (const [id, worn, level] of [['hades', {}, 'drift'], ['poseidon', { skin: 'storm' }, 'active']]) {
    const { frames, errors } = await watch({ designs: { [id]: design(id) }, awake: [id], seconds: 10, clothes: { [id]: worn } });
    assert.deepEqual(errors, []);
    const falling = frames.filter(f => f.why === 'effects');
    assert.ok(falling.length > 100, `${id}: ${falling.length} frames for its effects`);
    assert.deepEqual([...new Set(falling.map(f => f.level))], [level], id);
  }
});

// (The letters of such a drawing are read as it is drawn: a function in pose.swap.)
test("Lull's wax flows on while a move has it, and while it sleeps, and nothing of it stays on stage", async () => {
  for (const [id, how, most] of [['lull', 'lookintoit', 70], ['lull', 'eyesapart', 70], ['lull', 'waxportrait', 70], ['lull', 'asleep', 110]]) {
    let left = false;                                     // (whether what the wax has on stage was there without it)
    const at = [], seen = await watch({ designs: { [id]: design(id) }, look(now, list, [me]) { left ||= typeof me.pose.swap !== 'function' && [...props].some(p => p.kind === 'wax'); if (typeof me.pose.swap === 'function' && me.sleeping === (how === 'asleep')) at.push(now); },
      ...(how === 'asleep' ? { asleep: [id], seconds: 10 } : { awake: [id], seconds: 30, script: runtime => runtime.showMe.play(id, how) }) });
    assert.deepEqual(seen.errors, []);
    assert.ok(at.length > 60, `${id}, ${how}: ${at.length} pictures`);
    const gaps = at.slice(1).map((t, i) => t - at[i]);
    assert.ok(Math.max(...gaps) < most, `${id}, ${how}: ${Math.max(...gaps)} ms between two pictures`);
    assert.ok(id !== 'lull' || how === 'asleep' || !left, `${id}, ${how}: nothing of it stays`);
  }
});

test('a drawing whose letters change by themselves is drawn while they do', async () => {
  const { frames, errors } = await watch({ designs: { almost: design('almost') }, asleep: ['almost'], seconds: 21 });       // (its bar, up and down with four breaths)
  assert.deepEqual(errors, []);
  const changed = frames.filter(f => f.parts.has('body')).length;
  assert.ok(changed > 150 && frames.length < 400, `${changed} other pictures of it in ${frames.length} frames`);
});

test('the octopus is drawn while its color changes, or shimmers where nobody knows the color behind it', async () => {
  const at = [], seen = await watch({ designs: { octopus: design('octopus') }, awake: ['octopus'], seconds: 30, script: runtime => runtime.showMe.play('octopus', 'camouflage'),
    look(now, list, [me]) { if (me.look.camo) at.push(now); } });
  assert.deepEqual(seen.errors, []);
  const gaps = at.slice(1).map((t, i) => t - at[i]);
  assert.ok(at.length > 150 && Math.max(...gaps) < 70, `${at.length} pictures, ${Math.max(...gaps)} ms between two`);
});

test('each picture of an animation somebody drew comes at its time', async () => {
  for (const ms of [100, 200, 250, 400]) {
    const drawn = animated(design('bit'), ['idle', { change: play => ({ ...play, pictures: play.pictures.map(one => ({ ...one, ms })) }) }]), bit = withPlays(drawn), [play] = drawn.plays;
    assert.deepEqual([...new Set(play.steps.map(([, its]) => its))], [ms]);
    let its = null;
    const came = [], seen = await watch({ designs: { bit }, awake: ['bit'], seconds: 30, script: runtime => runtime.showMe.play('bit', ownIdle(bit).find(key => key.includes('my-'))),
      look(now, list, [me]) { its = me; if (me.pose.variant !== came.at(-1)?.look) came.push({ look: me.pose.variant, now }); } });
    assert.deepEqual(seen.errors, []);
    assert.equal(its.nextPicture, Infinity, 'and none is waited for afterwards');
    const pictures = came.filter(one => one.look), gaps = pictures.slice(1).map((one, i) => one.now - pictures[i].now);
    assert.equal(pictures.length, play.times * play.steps.length, `${ms} ms each`);
    assert.ok(gaps.every(gap => Math.abs(gap - ms) < 60), `${ms} ms each: ${gaps.map(Math.round).join(' ')}`);
  }
});

test('the yoyo turns as quickly asleep, however often it is drawn', () => {
  const turned = every => {
    const me = { s: 5, jump: 0, rot: 0, napGear: { last: 0 } };
    for (let now = 1000; now <= 4000; now += every) sleeper.sleep.sleeping(me, now);
    return me.rot;
  };
  for (const every of [1000 / 15, 200]) assert.ok(Math.abs(turned(every) - turned(1000 / 60)) < 0.3, `every ${every} ms: ${turned(every)}, not ${turned(1000 / 60)}`);
});
