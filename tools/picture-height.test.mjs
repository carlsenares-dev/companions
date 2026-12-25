// Where a picture of an animation stands (heightUnder in engine/play-pictures.js): the body of a companion doesn't jump
// when one begins, also when it floats and something of it reaches below its body, or under the ground.
//   node --test tools/picture-height.test.mjs                200 made ones by chance
//   DRAWINGS=5000 node --test tools/picture-height.test.mjs  more of them
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { laidFlat } from '../engine/at-rest.js';
import { standingFigure } from '../engine/standing.js';
import { layPlays } from '../engine/lay-plays.js';
import { edgesOf, heightUnder, shapeIn } from '../engine/play-pictures.js';
import { buildCompanion, shapesOf } from '../engine/rig.js';
import { lookFor } from '../engine/skins.js';
import { build } from '../maker/plans/free.js';
import { anySource, anyWalker } from './lib/drawn-sources.mjs';

const read = path => JSON.parse(readFileSync(new URL(`../${path}`, import.meta.url))), VIEWS = ['front', 'side'], ID = 'my-000000000001';
const POSE = { face: 1, legs: 'stand', armL: 'side', armR: 'side', eyes: 'center', pace: 0 };
// (What shows of a rig on its squares, with the limbs that turn: laidFlat.)
const flat = (rig, look) => ({ layers: [{ px: [...laidFlat(rig, look).values()].map(({ c, r, tag }) => [c, r, tag]) }] });
const rowsOf = ({ layers }) => layers.flatMap(({ px }) => px || []).map(([, r]) => r), highest = rig => Math.min(...rowsOf(rig)), lowest = rig => Math.max(...rowsOf(rig));
// One view of it at rest (its main drawing, not a step of its idle animation), and the same as the only picture of an animation, as plays.js puts it on.
function both(design, view, as = 'idle', pose = {}) {
  const { art, colors, follows, under } = standingFigure(design, view), play = { id: ID, name: 'Still', as, view, ...(as === 'idle' && { times: 1 }), pictures: [{ art, ms: 200 }] };
  const laid = layPlays(design, [play], { colors, follows }).design, one = laid.plays[0], shape = shapeIn(laid, one, 0), { bw, bh, leg } = shapesOf(design)[view === 'side' ? 'side' : 'normal'];
  return { under, laid, one, shape, still: buildCompanion({ ...design, body: { ...design.body, cycle: undefined } }, { ...POSE, view, bw, bh, leg, ...pose }, 0), shown: buildCompanion(laid, { ...POSE, view, ...shape, variant: one.steps[0][0], ...pose }, 0) };
}

const HOVER = 3, BODY = ['.KKKK.', 'KKKKKK', 'KKKKKK', 'KKKKKK'];
const floating = (more = {}, art = BODY) => ({ name: 'Test', body: { kind: 'art', art, palette: { K: '#208040', h: '#30c0c0' }, eyes: { style: 'pupil', at: [[1, 1], [3, 1]], color: '#101010' }, legs: { style: 'none', length: HOVER }, side: { art, eyes: [[3, 1]], legs: [], armCol: 2 }, ...more } });
// An arm that hangs down so many rows further than the drawing.
const arms = far => ({ arms: { style: 'block', row: 2, width: 1, length: 2 + far, color: '#10602c' } });
// The same with parts that hang from it, painted under its body: the drawing has empty rows for them.
const threads = far => floating({ hanging: { parts: [{ at: [1, 3], art: Array(1 + far).fill('h') }, { at: [4, 3], art: Array(far).fill('h') }] } }, [...BODY, ...Array(far).fill('......')]);

test('what hangs from it is shorter than it hovers, as long, or longer: its body stays where it is', () => {
  for (const view of VIEWS) for (const far of [1, HOVER, HOVER + 2]) {
    const { under, shape, still, shown } = both(threads(far), view);
    assert.deepEqual([under, shape.leg], [0, HOVER], `${view} ${far}`);              // (its drawing goes down as far as they do)
    assert.deepEqual([highest(shown), lowest(shown)], [highest(still), lowest(still)], `${view} ${far}`);
  }
});

test('an arm that reaches below it, too: under the ground as far as it does at rest', () => {
  for (const view of VIEWS) for (const far of [1, 2, HOVER, HOVER + 1, HOVER + 2]) {
    const { under, shape, still, shown } = both(floating(arms(far)), view), at = `${view} ${far}`;
    assert.deepEqual([under, shape.leg], [far, HOVER - far], at);
    assert.deepEqual([highest(shown), lowest(shown)], [highest(still), lowest(still)], at);
  }
});

test('all of ours and made ones by chance: no jump, in both views, whether they stand, float or have no legs there', () => {
  const made = Array.from({ length: Number(process.env.DRAWINGS) || 200 }, (_, seed) => (seed % 2 ? anySource : anyWalker)(seed)).flatMap(source => build(source).design ?? []), ours = read('companions/index.json').map(id => read(`companions/${id}/design.json`)).filter(({ body }) => body.kind === 'art');
  const up = new Map(), sunk = new Set();                        // (how high above the ground: how many)
  let seen = 0, below = 0;
  for (const design of [...ours, ...made]) for (const view of VIEWS) {
    if (!standingFigure(design, view)) continue;
    const { shape, laid, one, ...rigs } = both(design, view), still = flat(rigs.still, lookFor(design)), shown = flat(rigs.shown, lookFor(laid));
    seen++; below += shape.leg < 0; if (shape.leg < 0 && design.id) sunk.add(`${design.id} ${view} ${shape.leg}`); up.set(shape.leg, (up.get(shape.leg) || 0) + 1);
    assert.deepEqual([highest(shown), lowest(shown)], [highest(still), lowest(still)], `${design.id ?? 'made'} ${view}`);
    const [top] = (view === 'side' ? laid.body.side : laid.body).variants[`${ID}-0`].art;
    if (/[^.]/.test(top)) assert.equal(edgesOf(one, laid).up, -highest(shown));     // (an eye that sticks out over nothing isn't in the art)
    assert.equal(heightUnder(laid, view), shape.leg);
  }
  assert.deepEqual([...sunk], []);                               // (none of ours: only made ones)
  assert.ok(seen > 100 && below > 1, `${seen} seen, ${below} of them reach below the ground: ${[...up].sort(([a], [b]) => a - b).map(([n, all]) => `${n} (${all})`).join(', ')}`);
});

test('from the side a body without legs there stays in the air', () => {
  const legs = { cols: [1, 4], length: 4, color: '#0a3018' }, bare = floating({ legs }), { under, shape, still, shown } = both(bare, 'side');
  assert.deepEqual([under, shape.leg, highest(shown) - highest(still), lowest(shown), both(bare, 'front').shape.leg], [0, 4, 0, -5, 0]);
});

test('one that stands has the lowest row on the ground, one that floats is never taken for it', () => {
  const legs = { cols: [1, 4], length: 2, color: '#0a3018' }, stands = floating({ legs, side: { art: BODY, eyes: [[3, 1]], legs: [1, 4], armCol: 2 } });
  for (const view of VIEWS) assert.equal(both(stands, view).shape.leg, 0);
  // A hat goes by the head of the main drawing when a picture doesn't say where it is: it is as far from the lowest row.
  const head = { cols: [1, 4], top: 0 }, hat = (design, view = 'front') => { const { still, shown } = both({ ...design, body: { ...design.body, head, side: { ...design.body.side, head } } }, view, 'idle', { outfit: { head: 'tophat', body: 'none' } }); return highest(shown) - highest(still); };
  for (const design of [stands, floating({ legs }), threads(1), threads(HOVER), threads(HOVER + 2), floating(arms(1)), floating(arms(HOVER))]) for (const view of VIEWS) assert.equal(hat(design, view), 0);
  for (const view of VIEWS) assert.equal(hat(floating(arms(HOVER + 2)), view), 0);
});

test('in the air it is drawn as high as the way there has it: that size, that height', () => {
  const design = threads(2), art = design.body.art.map(row => row.replaceAll('.', 'K')), colors = { K: '#208040' }, one = { id: ID, name: 'Up', as: 'fly', view: 'front', pictures: [{ art, ms: 100 }, { art: [...art].reverse(), ms: 100 }] };
  const { design: laid, left } = layPlays(design, [one], { colors });
  assert.deepEqual(left, []);
  for (const leg of [0, 1, HOVER, 7]) { const rig = buildCompanion(laid, { ...POSE, view: 'front', bw: art[0].length, bh: art.length, leg, fly: () => laid.plays[0].steps[0][0] }, 0); assert.equal(lowest(rig), -(leg + 1)); }
});
