import { readFileSync, writeFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
const cuts = spawnSync(process.execPath, ['tools/ultra-bystanders.test.mjs', '--attack=bastet'], { stdio: 'inherit' });
if (cuts.status !== 0) process.exitCode = 1;
const file = 'engine/abilities/greatpaw.js', parts = 'engine/abilities/pawparts.js';
const changes = [
  ['first bat reaches the body', 'everyone is struck once', 'await move(95, at(contact, first.y, 0)', 'await move(95, at(contact, first.y - 200, 0)'],
  ['reach the row', 'everyone is struck once', 'along(paw.x) + 10 * u >= along(toy.x)', 'true'],
  ['ask before carrying', 'refused at first contact', 'hit === false || !spot', '!spot'],
  ['claim', 'everyone is struck once', 'strike.claim?.(foe);', ''],
  ['no hit effects', 'refused at first contact', 'if (lone && !left()) { await goes();', 'if (lone && !left()) { cracks(me, first.x, ground); await goes();'],
  ['withdraw', 'refused at first contact', 'if (lone && !left()) { await goes();', 'if (lone && !left()) {'],
  ['ledge', 'the paw misses a leap', 'at(q - 5 * u, -u, 0)', 'at(q - 5 * u, empty.y, 0)'],
  ['trail', 'the trail stops', 'toy.band && toy.own', 'toy.band'],
  ['leave eyes alone', 'no startle', 'cracks(me, toy.x, ground);', 'cracks(me, toy.x, ground); startle(me, 84);', file, "import { startle } from './warcry.js';\n"],
  ['room', 'three and eight', 'row[i - 1].half + toy.half + gap : 0));', 'S : 0));'],
  ['leap', 'hop back from a distant edge', 'along(me.x) + 230 * S', 'env.W'],
  ['return', 'three and eight', 'const spots = lineUp(back2, along(me.x), along(me.x) + 230 * S, 13 * S);', 'const spots = back2.map(() => env.W - 13 * S);'],
  ['edge', 'first bat at either edge', 'toy.first = along(previous);', 'toy.first = along(Math.min(previous, W - 12 * S));'],
  ['floor', 'every particle belongs', "kind: 'cracks', owner: me, aboveFloor: true", "kind: 'cracks', owner: me, aboveFloor: false"],
  ['ownership', 'every particle belongs', 'owner: me, aboveFloor: true, kind:', 'kind:'],
  ['visible rows', 'only visible rows', 'Math.min(arm.h, Math.ceil((reach + bottom + 2) / u) * u)', 'arm.h', parts],
  ['visible trail', 'only visible rows', 'y + at.size * side < -1', 'paw.y < -30 * u', parts],
  ['fast displays', 'only visible rows', 't - been.at(-1).at >= 15', 'true', parts],
  ['density', 'it paints less', 'c1 === WIDE && u >= 4 ? 1 : density()', 'density()', parts],
  ['arm', 'it paints less', 'Math.max(z0, top - 15)', 'z0', parts],
  ['canvases', 'it paints less', 'yield;', '', parts],
  ['departure', 'one that has begun', 'const hit = strike(foe), spot = toy.seen;', 'const spot = toy.seen, hit = spot && strike(foe);'],
  ['outfit', 'the turn clears', 'room * foe.s < radius', 'false'],
  ['evil', 'an evil opponent', 'if (fighter) fighter.heldBy', 'if (fighter && D.friendly) fighter.heldBy'],
];
for (const [name, pattern, from, to, target = file, pre = ''] of changes) {
  const before = readFileSync(target, 'utf8');
  if (!before.includes(from)) throw new Error('missing ' + name);
  try {
    writeFileSync(target, pre + before.replace(from, to));
    const suite = name === 'evil' ? 'tools/ultra-bastet-duel.test.mjs' : 'tools/ultra-bastet.test.mjs';
    const result = spawnSync(process.execPath, ['--test', '--test-reporter=spec', '--test-concurrency=1', '--test-timeout=60000', '--test-name-pattern=' + pattern, suite], { encoding: 'utf8', timeout: 80000 });
    const output = result.stdout + result.stderr;
    console.log('CHANGE', name, result.status, output.split('\n').filter(l => /✖|Error|fail |pass /.test(l)).slice(0, 6).join(' ').slice(0, 450));
    if (result.status !== 1 || !output.includes('AssertionError')) process.exitCode = 1;
  } finally { writeFileSync(target, before); }
}
