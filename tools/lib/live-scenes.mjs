// A companion that stands on a window and plays an animation with things in it, in the real runtime (live-runtime.mjs), for tests.
//   await onWindow(async live => { … }, { id, scenes, size, dpr, windows, floor, x })     designs: ids of others that are there, too
//     live.me            the companion, standing on the first window at x
//     live.put(id, x, rest)   puts it on the window of that name
//     await live.begins(scene)   shows that animation, and waits until it is on
//     live.t()           how long that has been on, ms, as the last frame shows it: what is worked out in one is drawn in the next
//     live.things        what was put down in the last frame, in its order: { x, y, w, h, alpha } of each thing, 'self' for the companion
//   placesOf(scene, ms, { x, ground, s, dpr })   where all of it belongs then, in the same form; x, ground: where it began, on the screen
import { design, startLive } from '../live-runtime.mjs';
import { fileOf, as, idOf, plainScene, turningScene } from './plain-scenes.mjs';
import { clockNow } from '../../engine/clock.js';
import { arrive } from '../../engine/companion.js';
import { discoverLedges } from '../../engine/world.js';
import { placeAt, pointAt } from '../../engine/scene-times.js';
export { as, fileOf, idOf, plainScene, turningScene, design };

export const OWN = { id: 'own', z: 1, l: 100, t: 400, r: 1100, b: 700 };
const edge = ({ id, l, r, t, s }) => ({ id: `${id}:top`, ownerId: id, kind: 'edge', x1: l, x2: r, y: t, weight: 2, ...(s && { s }) });
export const nameOf = (id, scene) => `${id}.scene-${scene.id}`;

export async function onWindow(job, { id = 'ares', designs = [], scenes = [], size = 3, dpr = 1, windows = [OWN], floor = { x1: 0, x2: 1200, y: 790, z: 90 }, x = 500, options = {}, errors = 0, ...more } = {}) {
  const live = await startLive({ designs: Object.fromEntries([id, ...designs].map(one => [one, design(one)])), dpr, ...more, options: { gatherings: 'never', alive: false, size, companions: [id, ...designs], ...options } });
  const me = live.all[id], { ctx } = live.canvas;
  const show = (...list) => Object.assign(live.screen, { occluders: list, surfaces: list.map(edge) });
  const put = (owner, at, rest = 'stand') => live.runtime.commands.run(me, async () => { const ledge = discoverLedges().find(l => l.ownerId === owner); arrive(me, { ledge, dx: at - ledge.geom().x1, rest }); });
  // What is painted by whom: a thing comes as one picture, the companion as squares or as pictures of its limbs.
  const { drawImage, fillRect, clearRect } = ctx;
  let first = 0, before = 0, colors = [], last = [];
  const self = () => { if (last.at(-1) !== 'self') last.push('self'); };
  ctx.clearRect = (...box) => { last = []; before = shown; shown = clockNow(); clearRect.apply(ctx, box); };
  ctx.fillRect = (...box) => { self(); fillRect.apply(ctx, box); };
  ctx.drawImage = (canvas, ...to) => {
    if (to.length === 4 && colors.some(color => canvas.getContext('2d').colors.has(color))) last.push({ x: to[0], y: to[1], w: to[2], h: to[3], alpha: ctx.globalAlpha }); else self();
    drawImage.call(ctx, canvas, ...to);
  };
  let shown = 0;
  const all = Object.defineProperty(Object.assign(live, { me, put, show, t: () => before - first }), 'things', { get: () => last });
  try {
    Object.assign(live.screen, { layered: true, floor });
    show(...windows);
    await live.step(3);
    put(windows[0]?.id, x);
    await live.step(12);
    all.begins = async (scene, most = 300) => {
      colors = scene.rows.flatMap(({ colors = {} }) => Object.values(colors));
      live.runtime.showMe.play(id, nameOf(id, scene));
      const is = await live.until(() => me.around, most);
      first = clockNow();
      return is;
    };
    if (scenes.length) live.runtime.setOwn(id, { scenes });
    await job(all);
    if (live.errors.length !== errors) throw live.errors[0] ?? new Error(`${errors} errors expected, there were none`);
  } finally { await live.stop(); }
}

export function placesOf({ rows }, ms, { x, ground, s, dpr }) {
  const on = v => Math.round(v * dpr) / dpr, plane = { behind: 0, front: 2 };
  const all = rows.map(row => ({ row, place: placeAt(row, ms) })).filter(({ place }) => !place.gone).map(({ row, place }) => {
    const step = row.steps[place.step], at = plane[step.plane] ?? 1;
    if (row.is === 'self') return { at, is: 'self' };
    const { art } = row.pictures[step.pic], w = art[0].length, h = art.length, [left, top] = pointAt(0, h, { w, h, at: place.at });
    return { at, is: { x: on(x + left * s), y: on(on(ground) - top * s), w: Math.ceil(w * s * dpr) / dpr, h: Math.ceil(h * s * dpr) / dpr } };
  });
  return [0, 1, 2].flatMap(n => all.filter(({ at }) => at === n)).map(({ is }) => is);
}
