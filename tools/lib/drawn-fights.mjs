// Attacks somebody drew for a companion's duels ("fight" animations), for tests: { for, colors, follows, on, play } as their files have it.
//   fightOf(design, { n, view, times, hit, arm, to, main, back, art })
//     n        its id (madeId), 1
//     view     'side' where it has a drawing from there, else 'front'
//     times    how long each of its pictures shows, [200, 200, 200]
//     hit      the one that hits, 1. Only that one is another picture: with an arm so many squares long (arm, 5) at half its height,
//     to       ... forward ('front', which is to the right in the drawing), backward ('behind'), both ways ('both'), or nowhere ('none')
//     main     true: that arm has the color there is most of, not that of the square it goes on from
//     art      what else changes a picture: art(rows, i) → rows
//   nameOf(design, file)      the name of its switch and of its Show me
import { mainOf } from '../../engine/at-rest.js';
import { cleanAnimation } from '../../engine/own-file.js';
import { playName } from '../../engine/play-pictures.js';
import { leaningOf, madeId } from './our-plays.mjs';

export function fightOf(design, { n = 1, view = mainOf(design, 'side') ? 'side' : 'front', times = [200, 200, 200], hit = 1, arm = 5, to = 'front', main = false, back = false, name = `My blow ${n}`, art = rows => rows } = {}) {
  const { play: { pictures: [{ art: stands, ms: _, ...rest }], ...play }, ...file } = leaningOf(design, 'fight', { view, n });
  const wide = stands.map(row => '.'.repeat(arm) + row + '.'.repeat(arm)), half = wide.length >> 1;
  const squares = [...wide.join('').replace(/\./g, '')], often = ch => squares.filter(one => one === ch).length, ink = main ? [...new Set(squares)].reduce((a, b) => (often(b) > often(a) ? b : a)) : null;
  const at = [half, half - 1, half + 1, half - 2, half + 2].find(r => /[^.]/.test(wide[r] ?? ''));
  const reaches = wide.with(at, wide[at].replace(/^\.+/, gap => (to === 'behind' || to === 'both' ? (ink ?? wide[at].trim().replace(/\./g, '')[0]).repeat(gap.length) : gap))
    .replace(/\.+$/, gap => (to === 'front' || to === 'both' ? (ink ?? wide[at].replace(/\./g, '').at(-1)).repeat(gap.length) : gap)));
  const pictures = times.map((ms, i) => ({ ...rest, art: art(i === hit ? reaches : wide, i), ms }));
  const got = cleanAnimation({ for: design.id, ...file, play: { ...play, id: madeId(n), name, hit, pictures, ...(back && { back }) } });
  if (!got || got.left) throw new Error(`${design.id}, ${name}: not a clean file`);
  return { colors: got.colors, follows: got.follows, on: got.on, play: got.play };
}
export const nameOf = (design, { play }) => playName(design, play);
