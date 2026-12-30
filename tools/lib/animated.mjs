// A companion with animations somebody made for it, for tests of whatever plays them: each from one of the beginnings that the
// editor offers, and laid in as the editor does it.
//   animated(design('bit'), 'walk')                     with the first beginning for that moment, of the first few where one of them can be that
//   animated(design('bit'), ['walk', { way, view, id, change }], ['idle', { id: MY_OTHER }])
//     way: that beginning (engine/beginnings.js); change(play): the play to lay in, when it is to be another
//   dotted(play, n)   the same after a click on one more square: the n-th that is colored in its first picture
import assert from 'node:assert/strict';
import { airborne } from '../../engine/catalog.js';
import { layPlays } from '../../engine/lay-plays.js';
import { standingFigure } from '../../engine/standing.js';
import { begin, beginnings } from '../../engine/beginnings.js';

export const MY = 'my-000000000001', MY_OTHER = 'my-000000000002';
const VIEWS = { walk: 'side', attack: 'side' };

export function animated(design, ...wanted) {
  const all = wanted.map(one => {
    const [as, { view = VIEWS[as] ?? 'front', id = MY, way, change = play => play } = {}] = [one].flat();
    const figure = standingFigure(design, view), about = { design, view, floats: airborne(design) };
    const first = way ?? beginnings(figure, about).filter(one => one.as.includes(as)).sort((a, b) => !!a.more - !!b.more)[0]?.id, play = first && begin(first, figure, { ...about, as });
    assert.ok(play, `${design.name} has no beginning for "${as}" from the ${view}`);
    return { figure, play: change({ ...play, id, name: 'Mine' }) };
  });
  const { design: laid, left } = layPlays(design, all.map(({ play }) => play), { colors: Object.assign({}, ...all.map(({ figure }) => figure.colors)), follows: Object.assign({}, ...all.map(({ figure }) => figure.follows)) });
  assert.deepEqual(left, [], design.name);
  return laid;
}

export function dotted(play, n = 0) {
  const [{ art, ...first }, ...rest] = play.pictures, own = [...art.join('')].filter(ch => ch !== '.'), other = own.find(ch => ch !== own[n]) ?? '.';
  let at = -1;
  return { ...play, pictures: [{ ...first, art: art.map(row => [...row].map(ch => (ch !== '.' && ++at === n ? other : ch)).join('')) }, ...rest] };
}
