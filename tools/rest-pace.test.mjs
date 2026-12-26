// What companions have with them says how often it has to be drawn (`redraw`, desktop/app/pacing.js): it changes no more often
// than that. (Everybody's: node tools/rest-pace.mjs --check.)
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { design, everyone, forNothing, late, overlooked, watch } from './lib/rest-watch.mjs';
import { animated } from './lib/animated.mjs';
import { ownIdle } from '../engine/catalog.js';
import { withPlays } from '../engine/plays.js';
import { env } from '../engine/core.js';
import { changesBy, nextChange, setTo } from '../engine/changes.js';
import { props } from '../engine/stage.js';
import sleeper from '../engine/abilities/sleeper.js';

for (const id of ['athena', 'cerberus', 'clippy', 'excel', 'hamster', 'lisp-alien', 'packet', 'raccoon', 'zombie']) {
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

// (A light that flickers asks for each of its steps, also where it doesn't show: runtime/steps.js.)
test('nobody asleep is drawn more often for nothing than now and then, and what says when it changes (changesBy) says it all', async () => {
  const telling = [];
  for (const id of everyone) {
    const one = { designs: { [id]: design(id) }, asleep: [id], seconds: 20 }, { frames, errors } = await watch(one);
    assert.deepEqual(errors, [], id);
    const share = forNothing(frames).length / frames.length;
    assert.ok(share < 0.25 || design(id).body.flicker, `${id}: ${Math.round(share * 100)} % of its frames came sooner than calm ones and showed nothing new (changesBy?)`);
    if (!frames.some(f => f.props.some(p => p.picture))) continue;
    telling.push(id);
    const missed = late((await watch({ ...one, steady: true, night: true })).frames).map(({ part }) => part.kind);
    assert.deepEqual([...new Set(missed)], [], `${id}: changes more often than its changesBy says`);
  }
  assert.ok(telling.length > 15, `${telling}`);
});

test('when a thing looks another next is found to the millisecond, and what moves all the time is due at once', () => {
  const steps = nextChange(now => Math.floor(now / 450));
  for (const now of [10000, 10100, 10340, 10349, 10351, 10700]) {
    const next = Math.ceil((now + 0.001) / 450) * 450, at = steps(now);
    assert.ok(Math.abs(at - next) <= 1, `at ${now}: ${at}, not ${next}`);
  }
  assert.equal(nextChange(() => 'the same')(5000), Infinity);
  assert.ok(nextChange(now => now)(5000) <= 5000 + 1000 / 30);
  assert.equal(setTo(now => Math.floor(now / 100), 1010), '10|9', 'what is set shows a frame later');
  assert.equal(changesBy({ redraw: 'drift' }, now => now).redraw, 'drift', 'without an owner it says what it said');
});

test('what says by the clock when it looks another is drawn soon then, and one that keeps it to itself is found', async () => {
  for (const every of [270, 700, 1900]) for (const says of [true, false]) {
    const lamp = { kind: 'lamp', alpha: 1, draw(now) { env.ctx.fillStyle = '#FFD23F'; env.ctx.fillRect(40 + 5 * (Math.floor(now / every) % 2), 40, 5, 5); } };
    const seen = await watch({ designs: { bit: design('bit') }, asleep: ['bit'], seconds: 20, night: true, steady: !says, look(now, list, [me]) {
      if (lamp.owner || !me.sleeping) return;
      lamp.owner = me;
      props.add(changesBy(lamp, now => says && Math.floor(now / every)));
    } });
    props.delete(lamp);
    assert.deepEqual(seen.errors, []);
    if (!says) { assert.ok(late(seen.frames).some(one => one.part === lamp), `every ${every} ms, kept to itself`); continue; }
    const came = seen.frames.filter(f => f.asleep && f.parts.has(lamp)).slice(1);
    assert.ok(came.length > 15000 / every, `every ${every} ms: ${came.length} times`);
    assert.ok(came.every(f => f.t % every < 70), `every ${every} ms: ${came.map(f => Math.round(f.t % every))} ms late`);
  }
});

test('a sleeper that says itself when it looks another next waits for nothing once it is up', async () => {
  let it = null, said = false;
  const { errors } = await watch({ designs: { ghost: design('ghost') }, asleep: ['ghost'], seconds: 10, night: true, look(now, list, [me]) { it = me; said ||= me.sleeping && Number.isFinite(me.nextPicture); } });
  assert.deepEqual(errors, []);
  assert.ok(said && !it.sleeping);
  assert.equal(it.nextPicture, Infinity);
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
test("Lull's wax flows on while a move has it, and nothing of it stays on stage", async () => {
  for (const how of ['lookintoit', 'eyesapart', 'waxportrait']) {
    let left = false;                                     // (whether what the wax has on stage was there without it)
    const at = [], seen = await watch({ designs: { lull: design('lull') }, awake: ['lull'], seconds: 30, script: runtime => runtime.showMe.play('lull', how),
      look(now, list, [me]) { if (typeof me.pose.swap === 'function') at.push(now); else left ||= [...props].some(p => p.kind === 'wax'); } });
    assert.deepEqual(seen.errors, []);
    assert.ok(at.length > 60, `${how}: ${at.length} pictures`);
    const gaps = at.slice(1).map((t, i) => t - at[i]);
    assert.ok(Math.max(...gaps) < 70, `${how}: ${Math.max(...gaps)} ms between two pictures`);
    assert.ok(!left, `${how}: nothing of it stays`);
  }
});

// (A picture that comes while the app draws calmly shows up to 200 ms late, any other up to 67. A few of the first kind are Lull's breath.)
test("Lull's wax flows on while it sleeps, and the moons and the pot of gold rise and sink also in another size than they came in", async () => {
  for (const [id, what, size] of [['lull', 'body', 5], ['artemis', 'moon', 4], ['cow', 'moon', 4], ['leprechaun', 'body', 4]]) {
    const { frames, errors } = await watch({ designs: { [id]: design(id) }, asleep: [id], seconds: 20, steady: true, script: runtime => { runtime.setOptions({ size }); return new Promise(() => {}); } });
    assert.deepEqual(errors, []);
    const came = frames.filter(f => [...f.parts.keys()].some(part => (part.kind ?? part) === what)), late = came.filter(f => f.level === 'calm');
    assert.ok(came.length > 15 && late.length < came.length / 10, `${id}: ${late.length} of ${came.length} pictures come late`);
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
