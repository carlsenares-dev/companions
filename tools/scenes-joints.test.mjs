// The limbs a companion moves in an animation with things in it (jointsOf, poseOf and fitScene in engine/fit-scene.js, engine/scenes.js): which can turn, by how
// much they do, when one rests because the companion was drawn anew, and that there is room for what they reach.
//   node --test tools/scenes-joints.test.mjs
import { design as read, fileOf, onWindow } from './lib/live-scenes.mjs';      // (first: it brings what the engine needs of a page while it loads)
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { frozen } from './lib/hostile-designs.mjs';
import { idOf } from './lib/plain-scenes.mjs';
import { mainOf, standsAtRest } from '../engine/at-rest.js';
import { fitScene, jointsOf, poseOf } from '../engine/fit-scene.js';
import { boxIn } from '../engine/plays.js';
import { sceneId } from '../engine/play-pictures.js';
import { buildCompanion } from '../engine/rig.js';
import { sceneParts } from '../engine/scene-file.js';
import { placeAt, stepAt } from '../engine/scene-times.js';
import { effective } from '../runtime/own.js';

const never = error => { throw error; };
const EVERYBODY = JSON.parse(readFileSync(new URL('../companions/index.json', import.meta.url), 'utf8')).map(one => one.id ?? one);
const near = (a, b, says) => assert.ok(Math.abs(a - b) < 1e-6, `${says}: ${a}, not ${b}`);
const limbsAt = (design, view, pose = {}, face = 1) => { const rest = standsAtRest(design, view); return buildCompanion(rest.design, { ...rest.pose, face, ...pose }, 0).layers.flatMap(({ limb, of = limb }) => of ?? []); };
// The limb with that name, among those of a drawing.
function named(limbs, part) {
  const its = kind => limbs.filter(limb => limb.kind === kind);
  if (part.startsWith('arm')) return its('arm').find(({ which }) => which === part.at(-1));
  return part === 'tail' ? its('tail')[0] : its('leg')[part.slice(3)];
}

test('in everybody, from both sides, what can turn turns by the number that is said, the way that is said, and nothing else does', () => {
  const seen = {};
  for (const id of EVERYBODY) {
    const design = read(id);
    for (const view of ['front', 'side'].filter(view => mainOf(design, view))) {
      const parts = jointsOf(design, view), still = limbsAt(design, view);
      for (const part of ['armL', 'armR', 'tail', 'held', ...Array.from({ length: 8 }, (_, i) => `leg${i}`)]) {
        const says = `${id}, ${view}, ${part}`, pose = poseOf(design, view, { [part]: 0.7 }), turned = limbsAt(design, view, pose);
        assert.equal(turned.length, still.length, says);
        const by = still.map((limb, i) => turned[i].angle - limb.angle), moved = by.filter(turn => Math.abs(turn) > 1e-6);
        if (!parts[part]) { assert.deepEqual([pose, moved], [{}, []], says); continue; }
        seen[part] = (seen[part] ?? 0) + 1;
        if (part === 'held') { assert.ok(moved.length === 1 && Math.abs(Math.abs(moved[0]) - 0.7) < 1e-6, says); continue; }
        const limb = named(still, part), at = still.indexOf(limb);
        near(by[at], part === 'armR' ? -0.7 : 0.7, says);
        near(parts[part][0], limb.pivot[0], says); near(parts[part][1], -limb.pivot[1], says); near(parts[part][2], part === 'armR' ? -limb.angle : limb.angle, says);
        // (Only what hangs from it goes along: what an arm holds, and the tip of a tail.)
        still.forEach((other, i) => { if (Math.abs(by[i]) > 1e-6 && i !== at) assert.ok(part.startsWith('arm') ? other.kind === 'item' : part === 'tail' && other.kind === 'tail', `${says}: ${other.kind} turns, too`); });
      }
      assert.deepEqual(poseOf(design, view, { armL: 0, held: 0, leg0: 0 }), {}, 'a 0 says nothing');
    }
  }
  assert.ok(['armL', 'armR', 'tail', 'held', 'leg0', 'leg3'].every(part => seen[part] > 2), JSON.stringify(seen));
});

test('the same number opens both arms alike, also when it looks left', () => {
  for (const id of EVERYBODY) {
    const design = read(id), { armL, armR } = jointsOf(design, 'front');
    if (!armL || !armR) continue;
    for (const face of [1, -1]) {
      const still = limbsAt(design, 'front', {}, face), turned = limbsAt(design, 'front', poseOf(design, 'front', { armL: 1.1, armR: 1.1 }), face);
      const by = which => { const at = still.findIndex(limb => limb.kind === 'arm' && limb.which === which); return turned[at].angle - still[at].angle; };
      near(by('L'), -by('R'), `${id}, ${face}`);
    }
  }
});

test('each leg turns by itself, on top of how all of them turn', () => {
  const design = read('gingerbread'), angles = pose => limbsAt(design, 'front', pose).filter(({ kind }) => kind === 'leg').map(({ angle }) => angle);
  assert.deepEqual(angles({ legsTurn: 0.2 }), angles({ legsTurn: 0.2, legTurns: [] }));
  const [first, second] = angles({ legsTurn: 0.2, legTurns: [undefined, 0.5] });
  near(first, angles({ legsTurn: 0.2 })[0], 'one without a number'); near(second, angles({})[1] + 0.5, 'one with');
});

// ---------- drawn anew ----------
const sceneOf = (design, steps, change = {}) => {
  const uses = {};
  for (const { side, joints = {} } of steps) for (const part of Object.keys(joints)) { const view = side ? 'side' : 'front'; (uses[view] ??= {})[part] = change[part] ?? jointsOf(design, view)[part] ?? [0, 0, 0]; }
  return { id: idOf(1), name: 'Moves', as: 'idle', times: 1, rows: [{ is: 'self', ...(Object.keys(uses).length && { uses }), steps }] };
};
const whyOf = (design, scene) => fitScene(scene, design, () => assert.fail('nothing to lay in')).why;

test('one rests as "redrawn" when a limb that it turns is elsewhere or hangs in another way, and never for one that stays at 0', () => {
  const design = frozen(read('ares')), [x, y, angle] = jointsOf(design, 'front').armR, turns = [{ ms: 200, joints: { armR: 1 } }], stays = [{ ms: 200, joints: { armR: 0 } }];
  const why = (steps, at) => whyOf(design, sceneOf(design, steps, { armR: at }));
  assert.deepEqual([[x, y, angle], [x, y + 0.4, angle], [x - 0.4, y, angle + 0.05], [x, y + 0.6, angle], [x + 0.6, y, angle], [x, y - 2, angle], [x, y, angle + 0.2]].map(at => why(turns, at)),
    [null, null, null, 'redrawn', 'redrawn', 'redrawn', 'redrawn']);
  assert.equal(why(stays, [x, y - 2, angle + 1]), null);
  assert.deepEqual([1, 0].map(turn => whyOf(design, sceneOf(design, [{ ms: 200, joints: { leg7: turn } }]))), ['redrawn', null], 'a part that is gone');
  // From one side only: the other one asks for nothing.
  assert.equal(whyOf(design, sceneOf(design, [{ ms: 200, side: true, joints: { armR: 1 } }])), jointsOf(design, 'side').armR ? null : 'redrawn');
  const bad = sceneOf(design, turns, { armR: [x, y - 2, angle] }), { design: laid, rests } = effective(design, { scenes: [bad] }, never);
  assert.deepEqual([laid, rests], [design, [{ id: sceneId(bad.id), why: 'redrawn' }]]);
});

// ---------- while it plays ----------
test('room for repeated full turns of an arm is measured within one preview update', t => {
  const design = read('medusa'), scene = sceneOf(design, Array.from({ length: 12 }, (_, i) => ({
    ms: 200, glide: 'even', joints: { armR: i % 2 ? 26 : -26 },
  })));
  assert.ok(sceneParts({ for: design.id, scene }));
  return onWindow(async ({ me }) => {
    const entry = me.design.plays.find(play => play.id === sceneId(scene.id));
    const start = performance.now(), box = boxIn(me, entry), ms = performance.now() - start;
    t.diagnostic(`room in ${ms.toFixed(1)} ms`);
    assert.ok(box && ms < 150, `${ms} ms`);
    for (let n = 0; n < 64; n++) {
      const pose = poseOf(design, 'front', { armR: n * Math.PI / 32 });
      const { px } = buildCompanion(design, { ...standsAtRest(design, 'front').pose, ...pose }, 0);
      for (const [c, r] of px) assert.ok(-c <= box.left && c + 1 <= box.right && -r <= box.up && r + 1 <= box.legs);
    }
  }, { id: design.id, scenes: [scene] });
});

const UP = fileOf('up-on-a-block'), selfIn = ({ rows }) => rows.find(({ is }) => is === 'self');

test('up on a block: both arms go up and down again, its pictures come in their time, and afterwards nothing of it is left', () => onWindow(async live => {
  const { me } = live, before = { ...structuredClone(me.pose) }, { design, look } = me, seen = [];
  await live.begins(UP);
  for (; me.around;) {
    await live.step(1, 16);
    if (!me.around) break;
    const ms = live.t(), step = selfIn(UP).steps[stepAt(selfIn(UP), ms)], { joints } = placeAt(selfIn(UP), ms);
    if (step.pic === undefined && !step.side) for (const part of ['armL', 'armR']) {
      const limb = named(me.rig.layers.flatMap(({ limb, of = limb }) => of ?? []), part), [,, rest] = jointsOf(design, 'front')[part];
      near(limb.angle * (part === 'armL' ? 1 : -1), rest + (joints[part] ?? 0), `${part} at ${ms} ms`);
      seen.push(joints[part] ?? 0);
    }
    assert.deepEqual({ ...me.pose, eyes: before.eyes, blink: before.blink }, before);
    assert.ok(me.design === design && me.look === look);
  }
  assert.ok(Math.max(...seen) > 1.3 && seen.some(turn => turn > 0.2 && turn < 1.2) && seen.includes(0), 'all the way up, and on the way');
}, { id: 'gingerbread', scenes: [UP] }));

test('every file here can be played by the companion it is for', () => {
  for (const name of ['up-on-a-block', 'tower', 'bench', 'ball', 'ball-plain', 'spear']) {
    const file = JSON.parse(readFileSync(new URL(`./scenes/${name}.scene.json`, import.meta.url), 'utf8')), { design, rests } = effective(frozen(read(file.for)), { scenes: [sceneParts(file).scene] }, never);
    assert.deepEqual([rests, design.plays.length], [[], 1], name);
  }
});

test('nothing it reaches with its limbs lies outside the room that is asked for, also in the middle of a glide', async () => {
  for (const id of ['ares', 'gingerbread', 'fox', 'dog', 'player'].filter(id => EVERYBODY.includes(id))) for (const view of ['front', 'side']) {
    const design = read(id), parts = Object.keys(jointsOf(design, view));
    if (!parts.length) continue;
    const turned = way => Object.fromEntries(parts.map((part, i) => [part, way * (1.5 + i)])), seen = { ...(view === 'side' && { side: true }) };
    const scene = sceneOf(design, [{ ms: 300, ...seen, joints: turned(-1), glide: 'soft' }, { ms: 300, ...seen, joints: turned(1), at: [3, 2], glide: 'even' }]);
    await onWindow(async live => {
      const { me } = live, box = boxIn(me, me.design.plays.find(({ id }) => id === sceneId(scene.id)));
      for (let ms = 0; ms <= 600; ms += 5) {
        const { at: [x, up], joints } = placeAt(selfIn(scene), ms), rest = standsAtRest(me.design, view);
        for (const { limb, of = limb } of buildCompanion(rest.design, { ...rest.pose, ...poseOf(me.design, view, joints) }, 0).layers) for (const [c, r] of of?.px ?? []) {
          const cos = Math.cos(of.angle), sin = Math.sin(of.angle);
          for (const [dx, dy] of [[0, 0], [1, 0], [0, 1], [1, 1]]) {
            const a = c + dx + of.ox, b = r + dy + of.oy, right = x + of.pivot[0] + a * cos - b * sin, high = up - of.pivot[1] - a * sin - b * cos;
            assert.ok(right <= box.right && -right <= box.left && high <= box.up && -high <= box.legs, `${id}, ${view}, ${of.kind} at ${ms} ms: ${right}, ${high} in ${JSON.stringify(box)}`);
          }
        }
      }
    }, { id, scenes: [scene] });
  }
});
