// rig-changes.mjs notices when an engine draws a companion differently, moves a mark on it or asks
// for other room, and says nothing when it does the same. What can't be drawn fails it.
import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { test } from 'node:test';
import { BoundsCanvas } from './lib/bounds-canvas.mjs';
import { compareEngines, loadEngine } from './rig-changes.mjs';

globalThis.document ??= { createElement: () => new BoundsCanvas() };
globalThis.window ??= { devicePixelRatio: 1 };
const ROOT = path.resolve(import.meta.dirname, '..');
const engine = await loadEngine(ROOT);
const designs = ['bit', 'duck'].map(id => JSON.parse(fs.readFileSync(path.join(ROOT, 'companions', id, 'design.json'), 'utf8')));
const changes = other => Object.fromEntries([...compareEngines(engine, { ...engine, ...other }, designs).changed].map(([id, what]) => [id, [...what]]));

test('the same engine draws the same, however much time goes by between two drawings, and everything could be drawn', t => {
  let at = 0; t.mock.method(performance, 'now', () => (at += 397));
  const { drawings, marks, broken, changed } = compareEngines(engine, engine, designs);
  assert.ok(drawings > 100 && marks > 100);
  assert.deepEqual([broken.size, changed.size], [0, 0]);
});

test('the time that passes between two drawings changes nothing', () => {
  const now = performance.now;
  let time = 0;
  performance.now = () => (time += 40);                       // (a busy computer: the duck bobs, so it was somewhere else in the second one)
  try { assert.deepEqual(compareEngines(engine, engine, designs).changed.size, 0); } finally { performance.now = now; }
});

test('one pixel in one shape, a mark or the room is noticed, for the companion it happens to', () => {
  const only = (id, make) => (design, ...rest) => { const result = engine.buildCompanion(design, ...rest); return design.id === id ? make(result, ...rest) : result; };
  const flat = engine.shapesOf(designs[0]).squash;
  const pixel = changes({ buildCompanion: only('bit', (drawn, p) => (p.bh === flat.bh && p.bw === flat.bw ? { ...drawn, px: drawn.px.slice(1) } : drawn)) });
  assert.deepEqual(Object.keys(pixel), ['bit']);
  assert.ok(pixel.bit.length && pixel.bit.every(what => what.includes('squash')), pixel.bit.join('; '));
  assert.ok(changes({ pointOf: (me, cell) => { const p = engine.pointOf(me, cell); return { ...p, x: p.x + 1 }; } }).bit.every(what => what.startsWith('a mark: ')));
  assert.deepEqual(changes({ reachOf: me => engine.reachOf(me) + 1 }), { bit: ['the room it asks for'], duck: ['the room it asks for'] });
  // Something new beside what was there changes no drawing.
  assert.deepEqual(changes({ buildCompanion: (...all) => ({ ...engine.buildCompanion(...all), extra: 1 }) }), {});
});

test('what can\'t be worked out is named with its pose, also when it never could be', () => {
  const no = { buildCompanion: (design, p, now) => { if (design.id === 'duck' && p.sit && p.face < 0) throw new Error('no such leg'); return engine.buildCompanion(design, p, now); } };
  const never = compareEngines({ ...engine, ...no }, { ...engine, ...no }, designs), now = compareEngines(engine, { ...engine, ...no }, designs);
  for (const { broken, changed } of [never, now]) {
    assert.deepEqual([[...broken.keys()], changed.size], [['duck'], 0]);
    assert.ok([...broken.get('duck')].every(what => /facing left, \w+, sitting \(no such leg\)$/.test(what)));
  }
  // One that could not be drawn before and can be now is drawn differently.
  assert.deepEqual([...compareEngines({ ...engine, ...no }, engine, designs).changed.keys()], ['duck']);
  const mark = { cellPoint: () => { throw new Error('nowhere'); } };
  assert.ok([...compareEngines({ ...engine, ...mark }, { ...engine, ...mark }, designs).broken.get('bit')].every(what => /^a mark: .*\(nowhere\)$/.test(what)));
});

test('run on a repository: broken fails, different and not compared only warn', t => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'rig-changes-test-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const git = (...args) => execFileSync('git', ['-C', dir, '-c', 'user.name=t', '-c', 'user.email=t@example.invalid', ...args], { stdio: ['ignore', 'pipe', 'ignore'] });
  const write = (file, text) => { fs.mkdirSync(path.dirname(path.join(dir, file)), { recursive: true }); fs.writeFileSync(path.join(dir, file), text); };
  for (const file of ['rig-changes.mjs', 'lib/bounds-canvas.mjs']) write(`tools/${file}`, fs.readFileSync(path.join(import.meta.dirname, file)));
  // A stand-in for the engine that draws one pixel, or fails.
  write('package.json', '{ "type": "module" }');
  write('companions/index.json', '["dot"]'); write('companions/dot/design.json', '{ "id": "dot", "body": { "art": ["B"] } }');
  write('engine/clock.js', 'export const useClock = () => {};');
  write('engine/skins.js', 'export const skinsFor = () => []; export const lookFor = () => ({});');
  write('engine/companion.js', 'export const makeCompanion = design => ({ design, pose: {} }); export const pointOf = () => ({ x: 0, y: 0 }); export const reachOf = () => 1; export const heightOf = () => 1;');
  write('engine/abilities/heads.js', 'export const cellPoint = () => ({ x: 0, y: 0 });');
  const commit = drawn => { write('engine/rig.js', `export const shapesOf = () => ({ normal: { bw: 1, bh: 1, leg: 0 } }); export const buildCompanion = () => { ${drawn} };`); git('add', '-A'); git('commit', '-q', '--allow-empty', '-m', 'x'); };
  const run = base => { const { status, stdout, stderr } = spawnSync(process.execPath, [path.join(dir, 'tools/rig-changes.mjs'), '--base', base], { encoding: 'utf8', env: { ...process.env, GITHUB_ACTIONS: '1', GITHUB_STEP_SUMMARY: '' } }); return [status, stdout + stderr]; };
  const says = (base, status, text) => { const [code, out] = run(base); assert.equal(code, status, out); assert.match(out, text); };
  git('init', '-q', '-b', 'main');
  commit('return { px: [1] };'); commit('return { px: [1] };');
  says('HEAD^1', 0, /all the same/);
  says('', 0, /NOT COMPARED[^]*::warning title=Drawings not compared/);
  commit('return { px: [2] };');
  says('HEAD^1', 0, /1 companions are drawn differently[^]*- dot: front, normal[^]*::warning title=Drawings changed/);
  commit('throw new Error("no head");');
  says('HEAD^1', 1, /can't be drawn[^]*- dot: front, normal \(no head\)[^]*::error title=Drawings broken/);
  commit('throw new Error("no head");');
  says('HEAD^1', 1, /can't be drawn[^]*- dot: front, normal \(no head\)/);
});
