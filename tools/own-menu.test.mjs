// The menu's list with skins somebody made (ui/menu/pics.js): its small pictures are drawn again when a companion has got
// another design under the same names, and only then. On a page that is only remembered.
//   node --test tools/own-menu.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { openPage } from './lib/pretend-page.mjs';
import { design as read, startLive } from './live-runtime.mjs';

const paints = [];
globalThis.IntersectionObserver = class { constructor(see) { this.see = see; } observe(target) { paints.push(target); this.see([{ target, isIntersecting: true }]); } unobserve() {} };
const { draw } = await import('../ui/menu/tree.js'), { side } = await import('../ui/menu/side.js'), { createPlace } = await import('../ui/menu/place.js');

const ID = 'my-000000000001', PINK = '#ff5fa2', BLUE = '#2a6fff';

test('the list has a new picture of one whose skins changed, and keeps those of the others', async () => {
  const live = await startLive({ designs: { bit: read('bit'), duck: read('duck') }, options: { alive: false, companions: ['bit', 'duck'] } });
  try {
    const { runtime } = live, base = read('bit'), place = createPlace(), { body } = openPage();
    const does = { runtime, has: {}, look: {}, known: { isNew: () => false }, around: { onScreen: () => ({ on: true }) },
      onScreen: () => ['bit', 'duck'], unfinished: () => new Set(), isNarrow: () => false, isHidden: () => false };
    const now = () => {
      draw(body, side(place, does));
      return ['bit', 'duck'].map(id => body.querySelector(`[data-focus="roster:${id}"] canvas`));
    };
    const sunset = color => ({ id: ID, name: 'Sunset', palette: { ...base.body.palette }, colors: {}, inks: { a: color }, drawings: { front: { on: base.body.art, ink: base.body.art.map(row => row.replace(/[^.]/g, 'a')) } } });
    runtime.setCompanion('bit', { skin: ID });
    runtime.setOwn('bit', { skins: [sunset(PINK)] });
    const [bit, duck] = now(), colors = canvas => canvas.getContext('2d').colors;
    assert.ok(colors(bit).has(PINK) && !colors(duck).has(PINK));
    paints.length = 0;
    const again = now();
    assert.ok(again[0] === bit && again[1] === duck);
    assert.equal(paints.length, 0);
    // The same skin in another color, under the same id.
    runtime.setOwn('bit', { skins: [sunset(BLUE)] });
    const then = now();
    assert.ok(then[0] === bit && then[1] === duck);
    assert.ok(paints.length === 1 && paints[0] === bit);
    assert.ok(colors(bit).has(BLUE) && !colors(bit).has(PINK) && !colors(duck).has(BLUE));
  } finally { await live.stop(); }
});
