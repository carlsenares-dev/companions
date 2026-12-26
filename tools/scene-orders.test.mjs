// The menu's big picture in random orders of all a menu can ask of it: another page, another skin, moves, their end, a rest, a
// companion that isn't right. Afterwards it is quiet, and then exactly what was asked for last is there. The orders are the same ones
// every time, forty in which many a mistake has shown; which came out wrong is named, and ORDERS=<first>-<last> before it tries others
// (1-1500 take a minute), or only that one.
//   node --test tools/scene-orders.test.mjs
import { design } from './live-runtime.mjs';
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { open } from './lib/open-scene-ends.mjs';

const [FIRST, LAST = FIRST] = (process.env.ORDERS ?? '61-100').split('-').map(Number);
const STEPS = 14, QUIET = 160;                                 // things asked for in one order, and frames until all of it has to be over
const BIT = design('bit'), FOX = design('fox'), CHROME = design('chrome'), CLAWD = design('clawd'), FOXES = [FOX, FOX, FOX, { ...FOX, name: 'Fox two' }, { ...FOX, name: 'Bad' }, { ...FOX, name: 'Refused' }];
const ALONE = ['near', 'walk', 'jetpack', 'fight.duel', 'parachute', 'attack', 'tailtap', 'pointer', 'think', 'babies', 'nothing-like-it'], TOGETHER = ['parties', 'fights', 'bugs', 'evil'];
const SETTINGS = [{}, { skin: 'gold' }, { outfit: { head: 'crown' } }, { skin: 'galaxy', outfit: { head: 'tophat', body: 'none' } }, { size: 1 }];

// One order. menu: as the menu does it, which ends a move before it leaves the page; else anything goes.
async function order(picture, menu) {
  const { scene, run, pick, upTo, chance } = picture, asked = [];
  let wants = null, covered = false, playing = null;
  const one = design => ({ id: design.id, design, settings: pick(SETTINGS) });
  const next = () => {
    if (chance() < 0.3) return { scene: pick(['close', 'chute', 'wide']), cast: [one(pick([pick(FOXES), BIT, CLAWD]))], size: 5 };
    const cast = [BIT, pick(FOXES), CHROME, CLAWD].filter(() => chance() < 0.6).map(one);
    return cast.length ? { scene: 'line', cast, size: pick([2, 4, 5]), hidden: chance() < 0.15 } : null;
  };
  const show = now => { wants = now; scene.show(now); }, halt = () => { playing = null; scene.halt(); }, leaves = () => { if (menu && playing) halt(); };
  const play = () => {
    const key = pick(wants?.scene === 'line' ? TOGETHER : ALONE), mine = { key, answers: 0 };
    leaves();
    if (menu && !wants) return;
    playing = mine; asked.push(mine);
    scene.play(wants?.scene === 'line' ? null : wants?.cast[0].id ?? 'bit', key).then(() => { mine.answers++; if (playing === mine) playing = null; });
  };
  const again = () => show(wants && { ...wants, cast: wants.cast.map(one => ({ ...one, settings: pick(SETTINGS) })) });
  show(next()); await run(upTo(40));
  for (let i = 0; i < STEPS; i++) {
    const what = chance();
    if (what < 0.24) { leaves(); show(next()); } else if (what < 0.34) again(); else if (what < 0.65) play(); else if (what < 0.77) halt();
    else if (what < 0.82) { covered = !covered; scene.rest(covered); } else if (what < 0.86) { leaves(); show(null); }
    else if (what < 0.9) scene.snow(chance() < 0.5); else scene.points(chance() < 0.7 ? [upTo(865), upTo(283)] : null);
    await run(pick([0, 1, 2, 4, 9, 25, 60]));
  }
  scene.rest(false); scene.snow(false); scene.points(null);
  if (!wants) show({ scene: 'close', cast: [{ id: 'bit', design: BIT, settings: {} }], size: 5 });
  halt(); await run(QUIET);
  return { wants, asked };
}

// What isn't as it was asked for last, in words.
function wrongIn({ states, errors, scenery, cast, me }, { wants, asked }) {
  const wrong = [], here = cast(), them = wants.cast.filter(({ design }) => !['Bad', 'Refused'].includes(design.name)), say = (is, what) => { if (is) wrong.push(what); };
  say(states.at(-1).state !== 'shown', `it stays ${states.at(-1).state}`);
  say(here.toSorted().join() !== them.map(({ id }) => id).toSorted().join(), `there: ${here}, wanted: ${them.map(({ id }) => id)}`);
  say(them.length && (scenery.boxes ?? []).some(({ kind }) => kind === 'window') !== (wants.scene === 'wide'), 'another scene');
  for (const { id, design, settings } of them) {
    const it = me(id), hangs = wants.scene === 'chute', its = (is, what) => say(is, `${id} ${what}`);
    if (!here.includes(id)) continue;
    its(it.evil, 'is evil'); its(it.babies.length, 'has little ones'); its(it.pose.form || it.look.laid, 'looks as in a move'); its(it.activity !== 'still', `is at ${it.activity}`);
    its(it.look.id !== (settings.skin ?? 'original') || it.outfit.head !== (settings.outfit?.head ?? 'none'), 'wears something else');
    its(it.design.name !== design.name, 'has an older design');
    its(Math.abs(it.alpha - (wants.hidden ? 0.28 : 1)) > 0.01, `is ${it.alpha} there`);
    its(it.held || it.sleeping || (!hangs && (it.moving || Math.abs(it.rot) > 0.01)), 'is still at something');
    its(hangs !== it.chute > 0, hangs ? 'has no parachute' : 'has a parachute');
    its(wants.scene === 'close' && Math.abs(it.x - 433) > 2 * it.s, `stands at ${Math.round(it.x)}`);
    its(wants.scene === 'line' && !it.anchor, 'stands nowhere');
  }
  for (const { key, answers } of asked) say(answers !== 1, `${answers} answers for ${key}`);
  say(errors.length, `error: ${errors[0]?.split('\n')[0]}`);
  return wrong;
}

test('whatever is asked for in whatever order: in the end what was asked for last is there, and every move had one answer', async t => {
  const { picture } = open(t), found = [];
  for (let n = FIRST; n <= LAST; n++) {
    const it = await picture(n);
    try { const wrong = wrongIn(it, await order(it, n % 2 === 0)); if (wrong.length) found.push(`order ${n}: ${wrong.join('; ')}`); } catch (e) { found.push(`order ${n}: ${e.stack}`); }
    await it.done();
  }
  assert.deepEqual(found, []);
});
