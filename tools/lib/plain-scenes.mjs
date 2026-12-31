// Animations with things in them, for tests.
//   fileOf('bench')            the `scene` in tools/scenes/bench.scene.json
//   as(scene, n, more)         the same under the id of that number, and with these fields
//   plainScene(seed, most)     one made up by chance (made-up-scenes.mjs), in which nothing turns or grows, and without the pictures of the companion: those are
//                              of nobody there is (drawn-scenes.mjs has some of ours)
//   turningScene(seed, most)   the same with things that turn and get larger and smaller
//   FLIP                       one in which the companion itself turns over in the air, gets wide and thin, and tips on its feet
import { readFileSync } from 'node:fs';
import { madeUpScene } from './made-up-scenes.mjs';

export const idOf = n => `my-${String(n).padStart(12, '0')}`;
export const fileOf = name => JSON.parse(readFileSync(new URL(`../scenes/${name}.scene.json`, import.meta.url), 'utf8')).scene;
export const as = (scene, n, more = {}) => ({ ...structuredClone(scene), id: idOf(n), ...more });

export const FLIP = { id: idOf(1), name: 'Turns', as: 'idle', times: 1, rows: [{ is: 'self', steps: [{ ms: 200 }, { ms: 500, glide: 'soft', side: true }, { ms: 300, at: [4, 12], turn: 3.3, side: true, left: true, glide: 'falls' },
  { ms: 300, at: [6, 0], turn: 6.283, size: [2, 1], glide: 'even' }, { ms: 300, at: [6, 0], size: [0.5, 1.5], by: 'feet', turn: 0.4 }, { ms: 200 }] }] };

const upright = ({ turn, size, joints, by, ...step }) => step, itself = step => { const { pic, ...its } = upright(step); return its; };
const made = (seed, turns, most, thing) => {
  const { scene } = madeUpScene(seed, { turns, ...(most && { most }) });
  return { ...scene, rows: scene.rows.map(({ uses, front, side, ...row }) => ({ ...row, steps: row.steps.map(row.is === 'self' ? itself : thing) })) };
};
export const plainScene = (seed, most) => made(seed, false, most, upright);
export const turningScene = (seed, most) => made(seed, true, most, step => step);
