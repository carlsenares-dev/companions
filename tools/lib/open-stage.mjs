// The live preview without its frame (maker/stage-show.js) and with the real runtime on a pretend clock, for tests.
//   const { show, put, shown, play, loop, me, told } = await open(t, [340, 220]);
// put(design, begins, scenes) shows one and gives its number, shown(n) waits until it's drawn, play(key) and loop(id) ask for a move and for an
// animation over and over, and give the answer. told: all it says to the editor.
import { PaintedCanvas, design, pretendClock } from '../live-runtime.mjs';
import { randomFrom, seedOf } from '../../preview/gallery/random.js';
import { createShow } from '../../maker/stage-show.js';

export const SIZES = [[340, 220], [340, 200], [320, 130]];

export async function open(t, [width, height] = SIZES[0], { unit = 1, check = async (d, scenes) => ({ design: d, notes: [], scenes }), away = [], slow = null } = {}) {
  const { clock, step, until } = pretendClock(), told = [], random = Math.random, consoleError = console.error;
  Math.random = randomFrom(seedOf(`${t.name}${width}`));
  console.error = () => {};
  const space = { width, height, dpr: 1, unit }, last = type => told.findLast(m => m.type === type);
  let fit = null, arrow = null, calls = 0, count = 0;
  const show = createShow({ canvas: new PaintedCanvas(), clock, check, view: () => space, scenery: now => { fit = now; }, pretend: at => { arrow = at; },
    tell: (type, data) => told.push({ type, ...data }), bring: async ids => { await slow; if (ids.some(id => away.includes(id))) throw new Error('away'); return Object.fromEntries(ids.map(id => [id, design(id)])); } });
  t.after(async () => {
    const gone = show.destroy();
    await step(20); await gone;
    Object.assign(console, { error: consoleError }); Math.random = random;
  });
  const me = () => show.runtime()?.inspect.cast.find(c => c.design.id === 'stage');
  return { show, step, until, told, last, me, space, fit: () => fit, arrow: () => arrow,
    put: (d, begins, scenes) => { show.show(++count, JSON.stringify(d), begins, scenes && JSON.stringify(scenes)); return count; },
    shown: n => until(() => last('shown')?.design === n),
    async play(key) { const call = ++calls; show.play(key, call); await until(() => told.some(m => m.call === call), 3000); return told.find(m => m.call === call); },
    // n: the design it is asked with (missing: the newest). picture: the one to begin with. asks: the same without waiting; it gives the number of the call.
    asks(id, n = count, picture) { const call = ++calls; show.loop(id, n, call, picture); return call; },
    async loop(id, n = count, picture) { const call = ++calls; show.loop(id, n, call, picture); await until(() => told.some(m => m.call === call), 3000); const { played, reason } = told.find(m => m.call === call); return played ? 'played' : reason; } };
}
