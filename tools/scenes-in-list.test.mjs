// The animations with things in them in one list with a person's other ones (maker/own-animations.js, maker/scenes-in-list.js): each call reaches the one it's
// about, also where a drawing has an animation with the id of such a file, and also when it's gone. On both hosts.
//   node --test tools/scenes-in-list.test.mjs
import { settle } from './lib/skins-page.mjs';
import test, { mock } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { tracked } from '../desktop/app/tracked.js';
import { readKept } from '../engine/made-file.js';
import { sceneId } from '../engine/play-pictures.js';
import { writeScene } from '../engine/scene-file.js';
import { t } from '../ui/strings.js';
import { copyOf } from '../maker/copy.js';
import { build } from '../maker/plans/free.js';
import { begun } from '../maker/source.js';
import { ID, put, ROWS, small } from './lib/drawn-skins.mjs';
import { flat, given } from './lib/made-plays.mjs';
import { skinId } from './lib/made-skins.mjs';
import { quietly, world } from './lib/skin-hosts.mjs';

mock.timers.enable({ apis: ['setTimeout'] });
const { scene: BLOCK } = JSON.parse(readFileSync(new URL('./scenes/up-on-a-block.scene.json', import.meta.url), 'utf8')), A = skinId(1), S = sceneId(A);
const turns = (times, more = {}) => ({ ...structuredClone(BLOCK), id: A, times, ...more });
async function sent(answer) { await settle(); mock.timers.tick(1000); await settle(); return answer; }
const both = (name, run) => { for (const host of ['preview', 'app']) test(`${name} (${host})`, () => quietly(async () => {
  const w = world(host);
  try { await run(w, await w.open()); } finally { for (const window of [...w.windows]) window.close(); }
})); };
async function having(window, whose = 'bit', scene = turns(1, { name: 'Tower' })) { await window.host.save(scene.id, writeScene({ for: whose, scene }), 0); await window.animations.ready; await settle(); }
const sceneIn = w => (w.made().has(A) ? readKept(w.made().get(A)).scene : null);
const rows = (window, id) => window.animations.list(id).animations.filter(one => one.isScene).map(({ id, file, for: whose, name, as, on, draft, locked }) => ({ id, file, whose, name, as, on, draft, locked }));

both('it is a row of the list, and is switched, renamed, deleted and brought back there', async (w, window) => {
  await having(window);
  const { animations } = window, row = { id: S, file: A, whose: 'bit', name: 'Tower', as: BLOCK.as, on: true, draft: false, locked: false };
  assert.deepEqual([rows(window, 'bit'), animations.whose()], [[row], ['bit']]);
  assert.deepEqual([(await animations.turn('bit', S, false)).on, sceneIn(w).off, rows(window, 'bit')[0].on], [false, true, false]);
  assert.equal((await animations.turn('bit', S, true)).id, S);
  assert.deepEqual([(await animations.rename('bit', S, 'Castle')).id, sceneIn(w).name], [S, 'Castle']);
  const kept = w.made().get(A), gone = await animations.remove('bit', S);
  assert.deepEqual([gone.id, sceneIn(w), rows(window, 'bit')], [S, null, []]);
  assert.deepEqual([(await animations.restore('bit', S, gone.rev)).id, w.made().get(A)], [S, kept]);
  // By the id of its file alone it's no animation of this list.
  for (const call of ['turn', 'rename', 'remove']) assert.equal((await animations[call]('bit', A, call === 'rename' ? 'No' : false)).refused.code, 'gone', call);
  for (const call of ['copy', 'pick', 'replace']) assert.ok((await (call === 'pick' ? animations.pick('bit', 'walk', S) : animations[call]('bit', S, S))).refused, call);
  assert.equal(w.made().get(A), kept);
});

both('what is unfinished of it: opened, kept, discarded, back, and used, all by its id in the list', async (w, window) => {
  await having(window);
  const { animations } = window, heard = [], { id, visit, editor } = await animations.open('bit', { animation: S });
  animations.on((whose, answer, its) => { if (its) heard.push([whose, its === visit, its.id]); });
  assert.deepEqual([id, visit.id, editor.name], [S, S, 'Tower']);
  assert.equal((await sent(animations.keep('bit', visit, turns(2), 'Tower'))).id, S);
  assert.deepEqual([rows(window, 'bit')[0].draft, w.drafts().size], [true, 1]);
  assert.deepEqual([(await animations.discard('bit', S)).id, w.drafts().size], [S, 0]);
  assert.deepEqual([(await animations.undoDiscard('bit', S)).id, w.drafts().size], [S, 1]);
  const answer = await animations.use('bit', visit, { scene: turns(3), name: 'Tower' });
  assert.deepEqual([answer.id, answer.became, sceneIn(w).times, w.drafts().size], [S, 'kept', 3, 0]);
  assert.ok(heard.every(([whose, isIt, its]) => whose === 'bit' && isIt && its === S), JSON.stringify(heard));
});

both('a scene that no longer fits has the reason given by the player', async (w, window) => {
  await having(window, 'ghost');
  assert.deepEqual(window.runtime.getOwn('ghost').rests, [{ id: S, why: 'redrawn' }]);
  const { animations } = window;
  assert.equal(animations.list('ghost').animations.find(({ id }) => id === S).rests, 'redrawn');
  assert.equal(animations.byItself('ghost', S).why, 'redrawn');
});

both('a companion somebody made has them in its list, and an animation in its drawing with the same id is another one', async (w, window) => {
  await put(window, begun(given(small(), { play: flat('sleep', [ROWS], { name: 'Nap', id: A }), name: 'Nap', colors: small().colors, follows: {} })));
  await having(window, ID);
  const { animations } = window, before = w.made().get(ID), others = () => animations.list(ID).animations.filter(one => !one.isScene).map(one => one.id);
  const mine = others();
  assert.deepEqual(mine, [A]);
  assert.deepEqual([rows(window, ID).map(one => [one.id, one.whose]), !!animations.list(ID).moments, animations.whose().includes(ID)], [[[S, ID]], true, true]);
  const shown = animations.list(ID);
  assert.deepEqual([(await animations.turn(ID, S, false, shown)).on, (await animations.rename(ID, S, 'Castle', shown)).id, sceneIn(w).name, sceneIn(w).off], [false, S, 'Castle', true]);
  const gone = await animations.remove(ID, S, shown);
  assert.deepEqual([gone.id, sceneIn(w), w.made().get(ID), others()], [S, null, before, mine], 'its own file is as it was');
  assert.equal((await animations.restore(ID, S, gone.rev)).id, S);
  assert.deepEqual([sceneIn(w).name, w.made().get(ID)], ['Castle', before]);
});

both('without its companion an unfinished one is named once', async (w, window) => {
  await put(window, small());
  await window.animations.ready;
  const { id, visit } = await window.scenes.open(ID);
  await sent(window.scenes.keep(ID, visit, { ...turns(1), id }, 'Half'));
  assert.deepEqual(window.animations.list(ID).drafts.map(one => [one.id, one.name, one.isScene]), [[sceneId(id), 'Half', true]]);
  await window.drafts.remove(ID);
  await settle();
  assert.deepEqual([window.animations.list(ID).drafts, window.animations.draftsOf(ID).map(one => one.id), window.drafts.animationsAlone().map(one => one.name)], [[], [sceneId(id)], ['Half']]);
});

both('the settings window names it by its name, whatever is done to it', async (w, window) => {
  await having(window);
  const names = [], { calls } = tracked(window.animations, { kind: 'companion-animation', list: 'animations', unnamed: 'made.myAnimation' }, { track: (about, job, of) => { names.push([about, of]); return job; }, text: t });
  await calls.turn('bit', S, false);
  const { rev } = await calls.remove('bit', S);
  await calls.restore('bit', S, rev);
  assert.deepEqual(names, [1, 2, 3].map(() => ['Tower', `bit ${S}`]));
});

both('a new companion made by copying has none of the original’s scenes or scene drafts', async (w, window) => {
  const { scene } = JSON.parse(readFileSync(new URL('./scenes/ball-plain.scene.json', import.meta.url), 'utf8'));
  await having(window, 'bit', { ...scene, id: A });
  const { animations, drafts, scenes } = window, { visit } = await scenes.open('bit', { scene: A });
  await sent(scenes.keep('bit', visit, { ...scene, id: A, times: 3 }, 'Longer'));
  const { design } = animations.byItself('bit', S);
  assert.ok(design.plays.some(one => one.id === S));
  const before = [...w.made()], unfinished = [...w.drafts()], id = skinId(2), name = 'Bit copy';
  const { source } = copyOf(design);
  const answer = await drafts.use(id, { source, design: build(source, { name }).design, name });
  assert.equal(answer.id, id);
  assert.deepEqual([[...w.made()].filter(([one]) => one !== id), [...w.drafts()]], [before, unfinished]);
  assert.deepEqual(scenes.list(id), { scenes: [], drafts: [] });
  assert.ok(!readKept(w.made().get(id)).design.plays?.some(one => one.scene));
});

both('keeping a companion file under a new id leaves its scenes with the original id', async (w, window) => {
  await put(window, small());
  await having(window, ID, turns(1, { name: 'Tower', off: true }));
  const { made, scenes } = window, { visit } = await scenes.open(ID, { scene: A });
  await sent(scenes.keep(ID, visit, turns(2), 'Tall tower'));
  const before = [...w.made()], unfinished = [...w.drafts()];
  const copy = await made.takeIn(w.made().get(ID), { how: 'both' });
  assert.equal(copy.kind, 'companion');
  assert.notEqual(copy.id, ID);
  assert.deepEqual([[...w.made()].filter(([id]) => id !== copy.id), [...w.drafts()]], [before, unfinished]);
  assert.deepEqual(scenes.list(copy.id), { scenes: [], drafts: [] });
  assert.deepEqual(scenes.list(ID).scenes.map(({ id, on, draft }) => [id, on, draft]), [[A, false, true]]);
});
