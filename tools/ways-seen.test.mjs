// From where a companion is seen on its own ways through the air (maker/ways-seen.js), measured: each of ours that flies, and
// one somebody made for each way there is, flies in the live preview with six pictures. Where the editor offers a view, all
// six are seen, one after the other. Where it offers none, they aren't.
//   node --test tools/ways-seen.test.mjs
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { design } from './live-runtime.mjs';
import { MY } from './lib/animated.mjs';
import { drawing, marked } from './lib/drawn-sources.mjs';
import { SIZES, open } from './lib/open-stage.mjs';
import { airborne, ownTravel } from '../engine/catalog.js';
import { layPlays } from '../engine/lay-plays.js';
import { MADE_MOVES } from '../engine/made-moves.js';
import { createPlayWork } from '../maker/editor/play-work.js';
import { build } from '../maker/plans/free.js';
import { goesUpright, seenOn, wayFor } from '../maker/ways-seen.js';

const FRAME = 33, MS = 200, PICTURES = 6, WITHIN = 24000;      // ms: each of its pictures, and by when all have been seen
const ART = ['..BBBBBB..', '.BBBBBBBB.', '.BWKBBWKB.', '.BBBBBBBB.', '..BBBBBB..'], ASIDE = { art: ['..BBBBB...', '.BBBBBBB..', '.BBBBWKB..', '.BBBBBBB..', '..BBBBB...'] };
const made = (way, side) => ({ ...build(drawing(ART, { eyes: marked([2, 2, 3, 2], [6, 2, 7, 2]), kind: 'floats', picks: { travel: [way] }, ...(side && { side }) }), { name: 'Made' }).design, id: 'my-000000000009' });
const OURS = JSON.parse(readFileSync(new URL('../companions/index.json', import.meta.url), 'utf8')).map(id => [id, design(id)]).filter(([, d]) => airborne(d));
const WAYS = Object.keys(MADE_MOVES).filter(way => MADE_MOVES[way].as.includes('travel') && MADE_MOVES[way].needs?.floats !== false);

// Six pictures as large as its drawing, each of one color.
const LETTERS = 'ABCDEF', colors = Object.fromEntries([...LETTERS].map((ch, i) => [ch, `#ff00${(i * 40).toString(16).padStart(2, '0')}`]));
function flown(d, view) {
  const { art } = view === 'side' ? d.body.side : d.body, play = { id: MY, name: 'Mine', as: 'fly', view, back: false, pictures: [...LETTERS].map(ch => ({ art: art.map(row => ch.repeat(row.length)), ms: MS })) };
  return { play, laid: layPlays(d, [play], { colors }).design };
}
// What the editor offers for it when it flies.
const offered = d => createPlayWork({ design: d, id: MY, play: flown(d, 'front').play, colors }).views();

// How long each picture was to be seen at a stretch, at most, in ms.
async function seen(t, d, size, frames) {
  const it = await open(t, size), longest = Array(PICTURES).fill(0);
  it.show.tour(false);
  assert.ok(await it.shown(it.put(d)));
  await it.step(30);
  let on = null, ms = 0;
  await it.loop(MY);
  it.show.runtime().on('frame', () => {
    const c = it.me(), look = it.told.findLast(m => m.type === 'picture')?.look, i = look && c.alpha > 0.5 && c.bbox.r > 0 && c.bbox.l < size[0] && c.bbox.b > 0 ? Number(look.split('-').at(-1)) : null;
    ms = i === on ? ms + FRAME : FRAME; on = i;
    if (i !== null) longest[i] = Math.max(longest[i], ms);
  });
  await it.until(() => longest.every(ms => ms >= MS / 2), frames);
  return longest;
}
const all = longest => longest.every(ms => ms >= MS / 2);

for (const [who, d] of [...OURS, ...WAYS.flatMap(way => [[`one somebody made, ${way}`, made(way, ASIDE)], [`one somebody made without a side, ${way}`, made(way)]])]) {
  test(`${who}: from where it's offered, all of its pictures are seen as it flies, and from elsewhere they aren't`, async t => {
    const from = offered(d), views = d.body.side ? ['front', 'side'] : ['front'];
    assert.ok(from.length && from.every(view => views.includes(view)), `${from}`);
    for (const view of from) for (const size of SIZES) await t.test(`${view}, ${size.join('x')}`, async t => {
      const longest = await seen(t, flown(d, view).laid, size, WITHIN / FRAME);
      assert.ok(all(longest), `at a stretch: ${longest} ms`);
    });
    for (const view of views.filter(view => !from.includes(view))) await t.test(`${view}, which isn't offered`, async t => assert.ok(!all(await seen(t, flown(d, view).laid, SIZES[0], 300))));
  });
}

test('the way that is taken for a view is the first it can be seen on', () => {
  assert.deepEqual([wayFor(['fly', 'driftdown'], 'side', true), wayFor(['fly', 'driftdown'], 'front', true), wayFor(['fly', 'driftdown'], 'front', false)], ['fly', 'driftdown', 'fly']);
  assert.deepEqual([wayFor(['beeline'], 'front', true), wayFor(['flutterdown'], 'front', false), wayFor([], 'front', true)], [undefined, undefined, undefined]);
  assert.deepEqual([seenOn('waft', true), seenOn('waft', false), seenOn('swim', true), seenOn('flutterdown', false)], [['side', 'front'], ['front'], ['front'], []]);
  assert.deepEqual([goesUpright('waft', 'front'), goesUpright('waft', 'side'), goesUpright('swim', 'front')], [true, false, false]);
});
