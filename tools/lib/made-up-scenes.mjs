// Animations with things in them, made up by chance, for tests: whole files as engine/scene-file.js describes them.
//   madeUpScene(seed, { turns, most })   the object in such a file. The same seed always gives the same one.
//        turns: false: nothing turns on its way (it can be turned all the time). most: how many rows and steps a row at most
//   rowsAt(scene, ms)                    what is there then: [{ row, step, place, picture }], picture null for the companion's own figure
import { placeAt } from '../../engine/scene-times.js';
import { randomFrom, seedOf } from '../../preview/gallery/random.js';

const PARTS = { front: ['armL', 'armR', 'leg0', 'leg3', 'held'], side: ['armR', 'leg0', 'leg7', 'tail', 'held'] };

export function madeUpScene(seed, { turns = true, most = { rows: 4, steps: 5 } } = {}) {
  const random = randomFrom(seedOf(`scene ${seed}`)), between = (lo, hi) => lo + random() * (hi - lo), whole = (lo, hi) => Math.floor(between(lo, hi + 1));
  const maybe = odds => random() < odds, one = list => list[whole(0, list.length - 1)], list = (n, make) => Array.from({ length: n }, make);
  const number = (lo, hi) => (maybe(0.5) ? whole(Math.ceil(lo), Math.floor(hi)) : between(lo, hi));
  const colors = () => Object.fromEntries('abZ7'.slice(0, whole(1, 4)).split('').map(ch => [ch, `#${whole(0x100000, 0xffffff).toString(16)}`]));
  function picture(letters) {
    const large = maybe(0.03), w = large ? 48 : whole(1, 12), h = large ? 48 : whole(1, 12), signs = [...letters, '.'];
    const art = list(h, () => list(w, () => one(signs)).join(''));
    return { art: art.with(0, letters[0] + art[0].slice(1)) };
  }
  // What a step of any row can say of its place. angle: that of all of its row, when nothing turns on its way.
  const place = angle => ({
    ...(maybe(0.8) && { at: [number(-80, 80), number(-8, 60)] }),
    ...(turns ? maybe(0.5) && { turn: number(-26, 26) } : angle && { turn: angle }),
    ...(maybe(0.3) && { by: 'feet' }),
    ...(maybe(0.5) && { size: maybe(0.5) ? between(0.25, 2.5) : [between(0.25, 2.5), between(0.25, 4)] }),
    ...(maybe(0.7) && { glide: one(['even', 'soft', 'soft', 'falls']) }),
    ...(maybe(0.1) && { plane: one(['behind', 'front']) }),
  });
  const ms = () => (maybe(0.2) ? 80 : whole(80, 500)), angleOf = () => (maybe(0.5) ? between(-3, 3) : 0);
  function thing() {
    const its = colors(), pictures = list(whole(1, 3), () => picture(Object.keys(its))), angle = angleOf(), { art: [first] } = pictures[0];
    return { is: 'thing', name: 'Thing', colors: its, pictures, ...(maybe(0.3) && { places: { stand: [whole(0, first.length - 1), 0] } }),
      steps: list(whole(1, most.steps), () => (maybe(0.2) ? { ms: ms(), gone: true } : { ms: ms(), pic: whole(0, pictures.length - 1), ...place(angle) })) };
  }
  function self() {
    const angle = angleOf(), views = Object.fromEntries(['front', 'side'].filter(() => maybe(0.6)).map(view => {
      const its = colors(), [letter] = Object.keys(its);
      return [view, { on: { palette: { B: its[letter] }, art: ['BB', 'B.'] }, colors: its, follows: { [letter]: 'B' }, pictures: list(whole(1, 3), () => picture(Object.keys(its))) }];
    }));
    const steps = list(whole(1, most.steps), () => {
      const side = maybe(0.5), drawn = views[side ? 'side' : 'front'], own = !drawn || maybe(0.6);
      const joints = own && maybe(0.6) && Object.fromEntries(list(whole(1, 3), () => [one(PARTS[side ? 'side' : 'front']), number(-26, 26)]));
      return { ms: ms(), ...(own ? { ...(maybe(0.2) && { sit: true }), ...(joints && { joints }) } : { pic: whole(0, drawn.pictures.length - 1) }), ...(side && { side: true }), ...(maybe(0.3) && { left: true }), ...place(angle) };
    });
    const uses = {};
    for (const { side, joints = {} } of steps) for (const part of Object.keys(joints)) (uses[side ? 'side' : 'front'] ??= {})[part] = [between(-48, 48), between(-48, 48), between(-7, 7)];
    return { is: 'self', ...views, ...(Object.keys(uses).length && { uses }), steps };
  }
  const rows = list(whole(0, most.rows - 1), thing);
  rows.splice(whole(0, rows.length), 0, self());
  return { format: 'companion-scene', version: 1, for: maybe(0.8) ? 'gingerbread' : 'my-000000000001',
    scene: { id: 'my-000000000002', name: 'Made up', as: 'idle', times: 1, ...(maybe(0.2) && { off: true }), rows } };
}

export const rowsAt = ({ rows }, ms) => rows.map(row => {
  const place = placeAt(row, ms), step = row.steps[place.step], pictures = (row.is === 'self' ? row[step.side ? 'side' : 'front'] : row)?.pictures;
  return { row, step, place, picture: step.pic === undefined ? null : pictures[step.pic] };
}).filter(({ place }) => !place.gone);

// As much as fits in one: 24 rows with 20 steps each that all begin at another time, a picture of its own for every step of every thing, and nearly as
// many squares at once as there may be. large: how many pictures the first thing has, of 48 x 48.
export function fullScene({ large = 20 } = {}) {
  const name = `\u0e01${'\u0e38'.repeat(15)}`.repeat(24), colors = { a: '#ffffff', b: '#000000' };        // (the longest a name can be)
  // (Checkered, with the number of the picture in its first row.)
  const art = (size, n) => Array.from({ length: size }, (_, r) => Array.from({ length: size }, (_, c) => (r === 0 && c < 5 ? n >> c : r + c) % 2 ? 'b' : 'a').join(''));
  const rows = Array.from({ length: 23 }, (_, i) => ({ is: 'thing', name, colors, pictures: Array.from({ length: i ? 20 : large }, (_, n) => ({ art: art(i ? 11 : 48, n) })),
    steps: Array.from({ length: 20 }, (_, n) => ({ ms: n ? 1000 : 976 + i, pic: n, at: [0, 70], ...(i < 3 && { turn: n % 2 ? 6.25 : 0, glide: 'even' }) })) }));
  const self = { is: 'self', steps: Array.from({ length: 20 }, (_, n) => ({ ms: n ? 1000 : 975 })) };
  return { format: 'companion-scene', version: 1, for: 'ares', scene: { id: 'my-000000000004', name, as: 'idle', times: 1, rows: [self, ...rows] } };
}
