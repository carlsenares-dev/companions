import { test } from 'node:test';
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import { pathToFileURL } from 'node:url';
import path from 'node:path';
import { design, startLive as startHere } from './live-runtime.mjs';
import { answer, website } from './lib/comes-later.mjs';
import { registerAbilities } from '../engine/abilities.js';
import { pointerInput, resetPointer } from '../engine/pointer.js';

const ROOT = new URL('..', import.meta.url).href;
const LOADER = 'data:text/javascript,export const loadPart = name => globalThis.loadPointerPart(name);';
const hook = registerHooks({ resolve(specifier, context, next) {
  if (specifier === './designs.js' && context.parentURL?.startsWith(ROOT + 'web/pointer-later.js?pointerPage=')) {
    return { url: LOADER, format: 'module', shortCircuit: true };
  }
  const found = next(specifier, context), page = context.parentURL && new URL(context.parentURL).search;
  if (!page?.startsWith('?pointerPage=') || !found.url.startsWith(ROOT)) return found;
  return { ...found, url: (found.url === ROOT + 'engine/pointer-play.js' ? ROOT + 'web/pointer-later.js' : found.url) + page };
} });
process.on('exit', () => hook.deregister());

let pages = 0;
const quiet = { nap: false, think: false, chair: false, pests: false, wander: false, pointer: true };
async function page(t, id = 'bit', alive = true) {
  const suffix = '?pointerPage=' + ++pages, asked = [], warnings = [], warn = console.warn;
  const { startLive } = await import('./live-runtime.mjs' + suffix);
  const { clockNow } = await import('../engine/clock.js' + suffix);
  globalThis.loadPointerPart = name => new Promise((resolve, reject) => asked.push({ name, resolve, reject }));
  console.warn = (...words) => warnings.push(words.join(' '));
  t.after(() => { delete globalThis.loadPointerPart; console.warn = warn; });
  const own = design(id);
  const live = await startLive({ designs: { [id]: { ...own, moves: { ...own.moves, idle: [] }, does: { ...own.does, ...quiet } } },
    options: { companions: [id], alive, events: { parties: false, fights: false, bugs: false, evil: false } } });
  t.after(async () => { await live.stop(); assert.deepEqual([live.errors, live.failed()], [[], []]); });
  const me = live.all[id];
  assert.ok(await live.until(() => me.anchor && me.idle));
  const point = (pointerType = 'mouse', offset = 0) => live.input({ type: 'move', x: me.bbox.r + 6 * me.s, y: me.bbox.t + offset, pointerType, pointerId: 1 });
  const out = () => live.input({ type: 'out', pointerId: 1 });
  const arrive = async () => { asked.at(-1).resolve(await import('../engine/pointer-play.js' + suffix)); };
  return { live, me, point, out, asked, warnings, clockNow, arrive, fail: () => asked.at(-1).reject(new Error('404')) };
}

test('only an invitation from a hovering pointer sends for play, once, and the companion rests until a later invitation', async t => {
  const { live, me, point, out, asked, arrive, warnings } = await page(t);
  point('touch');
  await live.step(100);
  assert.equal(asked.length, 0);
  point();
  assert.ok(await live.until(() => asked.length, 300));
  assert.ok(me.idle);
  await live.step(100);
  assert.deepEqual(asked.map(a => a.name), ['pointer']);
  assert.ok(!me.playingPointer);
  out();
  await arrive();
  await live.step(100);
  assert.ok(!me.playingPointer, 'the old invitation is gone');
  point();
  assert.ok(await live.until(() => me.playingPointer, 450), 'a fresh invitation plays');
  assert.deepEqual([asked.length, warnings], [1, []]);
});

test('a failed download leaves the page running and retries after ten minutes', async t => {
  const { live, me, point, asked, warnings, clockNow, arrive, fail } = await page(t, 'neko');
  point();
  assert.ok(await live.until(() => asked.length, 450));
  fail();
  await live.step(1, 0);
  const failed = clockNow(), again = 10 * 60000;
  assert.match(warnings[0], /no pointer play.*404/);
  await live.step(1, again - 12000);
  point('mouse', -20);
  await live.step(300);
  assert.deepEqual([asked.length, !!me.playingPointer, live.errors], [1, false, []]);
  assert.ok(await live.until(() => asked.length === 2, 450));
  assert.ok(clockNow() - failed >= again);
  await arrive();
  point('mouse', -40);
  assert.ok(await live.until(() => me.playingPointer, 450));
  assert.equal(warnings.length, 1);
});

test('Show me waits for pointer play, then plays it', async t => {
  const { live, me, asked, arrive } = await page(t, 'bit', false);
  const shown = live.runtime.showMe.play('bit', 'pointer');
  assert.equal(await answer(live, shown), 'none');
  assert.deepEqual(asked.map(a => a.name), ['pointer']);
  assert.ok(!me.playingPointer);
  await arrive();
  assert.ok(await live.until(() => me.playingPointer, 300));
  let result;
  shown.then(value => { result = value; });
  assert.ok(await live.until(() => result, 600));
  assert.deepEqual(result, { played: true, reason: null });
});

test('the built script keeps the input, downloads the play separately and shares the helpers with the abilities', async t => {
  const { parts, files, script, text, holding, takeModules } = await website(t);
  const fileOf = name => files.find(file => new RegExp('^' + name + '-[A-Z0-9]{8}\\.js$').test(file));
  const play = fileOf('pointer'), moves = fileOf('pointer-moves');
  assert.deepEqual(await holding('engine/pointer-play.js'), ['companions/' + play]);
  assert.deepEqual(await holding('engine/pointer-moves.js'), ['companions/' + moves]);
  assert.deepEqual(await holding('engine/pointer.js'), ['c.js']);
  assert.ok(script.includes('pointer,' + play.slice(-11, -3)));
  assert.ok(text.get(play).includes('./' + moves));
  assert.deepEqual(files.filter(file => file !== play && text.get(file).includes('./' + play)), []);

  await takeModules();
  const load = name => import(pathToFileURL(path.join(parts, name)));
  // Neko's own chase already has the helpers when the first play comes.
  const neko = await load(fileOf('neko'));
  registerAbilities(neko.abilities);
  const live = await startHere({ designs: { neko: neko.design }, options: { companions: ['neko'], alive: false } });
  t.after(async () => { resetPointer(); await live.stop(); assert.deepEqual(live.errors, []); });
  const me = live.all.neko;
  assert.ok(await live.until(() => me.anchor && me.idle));
  pointerInput({ type: 'move', pointerType: 'mouse', x: 100, y: 120 });
  const helpers = await load(moves);
  assert.deepEqual(helpers.target(me), { x: 100, y: 120 });
  const brought = await load(play);
  live.runtime.commands.run(me, g => brought.play(g, { shown: true }));
  assert.ok(await live.until(() => me.playingPointer));
  assert.ok(await live.until(() => !me.playingPointer, 600));
  assert.ok((await load(fileOf('cursor'))).abilities.pointertag.pointer.play);
});
