// The menu's big picture without its frame (maker/scene-show.js) and with the real runtime on a pretend clock, for tests.
//   const { show, put, shows, wear, play, me, cast, told } = await open(t, [866, 284]);
// put(...designs) hands them over. shows(scene, [id | [id, settings], …], more) puts a scene up and gives { missing } once it's there. play(id, key, how)
// asks for a move and gives the answer: { played, reason, moved }. each(): called every frame of it. told: all it says to the menu.
// check, bring: what looks at a design and what brings one of ours, for a test in which they take their time.
import { PaintedCanvas, design, pretendClock } from '../live-runtime.mjs';
import { randomFrom, seedOf } from '../../preview/gallery/random.js';
import { createSceneShow } from '../../maker/scene-show.js';

export async function open(t, [width, height] = [866, 284], { unit = 1, dpr = 1, check = async d => d, bring = async ids => Object.fromEntries(ids.map(id => [id, design(id)])) } = {}) {
  const { clock, step, until } = pretendClock(), told = [], errors = [], random = Math.random, consoleError = console.error;
  Math.random = randomFrom(seedOf(`${t.name}${width}`));
  console.error = e => { errors.push(e); };
  const space = { width: width * unit, height: height * unit, dpr, unit, floorHigh: 18 * unit }, scenery = {}, dark = [];
  let calls = 0, count = 0, arrow = null;
  const show = createSceneShow({ canvas: new PaintedCanvas(), clock, check, view: () => space, scenery: (boxes, floor) => Object.assign(scenery, { boxes, floor }), pretend: at => { arrow = at; }, darkens: on => dark.push(on),
    tell: (type, data) => told.push({ type, ...data }), bring });
  t.after(async () => {
    const gone = show.destroy();
    await step(20); await gone;
    Object.assign(console, { error: consoleError }); Math.random = random;
  });
  const answerTo = call => told.find(m => m.call === call), me = id => show.runtime()?.inspect.all[id];
  const it = { show, step, until, told, errors, space, scenery, dark, me, arrow: () => arrow, cast: () => show.runtime()?.inspect.cast.map(c => c.design.id) ?? [], last: type => told.findLast(m => m.type === type),
    put(...designs) { for (const one of designs) show.design(one.id, ++count, JSON.stringify(one)); },
    asks(scene, cast, more = {}) { const call = ++calls; show.show({ scene, cast: cast.map(one => (Array.isArray(one) ? { id: one[0], settings: one[1] } : { id: one, settings: {} })), ...more, call }); return call; },
    async shows(...wants) { const call = it.asks(...wants); await until(() => answerTo(call)); return answerTo(call); },
    plays(id, key, how) { const call = ++calls; show.play(id, key, how, call); return call; },
    async play(id, key, how, each = () => {}) { const call = it.plays(id, key, how); await until(() => { each(); return answerTo(call); }, 6000); const { played, reason, moved } = answerTo(call) ?? { reason: 'never' }; return { played, reason, moved }; } };
  return it;
}
