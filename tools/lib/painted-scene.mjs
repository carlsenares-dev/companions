// The same painted skin in the two previews and on screen. Both previews receive skins already fitted to the design.
import assert from 'node:assert/strict';
import { drawnScene } from './drawn-scenes.mjs';
import { paintedOf } from './our-plays.mjs';
import { pictureOn } from '../../engine/fit-scene.js';
import { colorOf } from '../../engine/pixels.js';
import { buildCompanion } from '../../engine/rig.js';
import { lookFor } from '../../engine/skins.js';
import { effective } from '../../runtime/own.js';

export function paintedScene(base) {
  const skin = paintedOf(base, 40), scene = drawnScene(base, { views: ['front'], sizes: [{}] });
  scene.rows[1].steps = [{ pic: 0, ms: 2000 }];
  const fitted = effective(base, { skins: [skin] }).design;
  const screen = effective(base, { skins: [skin], scenes: [scene] }).design;
  function squares(its) {
    const { drawn } = its.plays.find(play => play.scene);
    const { design, look, shape, variant } = pictureOn({ look: lookFor(its, skin.id) }, drawn, 'front', 0);
    const rig = buildCompanion(look.design || design, { ...shape, variant, view: 'front', face: 1, eyes: 'center' }, 0);
    return rig.px.map(([c, r, tag, ink]) => [c, r, colorOf(tag, c, r, 0, look, ink)]);
  }
  const expected = squares(screen);
  assert.ok(expected.some(([, , color]) => color.toLowerCase() === '#12ab34'));
  return { scene, skin: skin.id, fitted, screen, check(its) {
    const actual = squares(its);
    assert.equal(actual.length, expected.length);
    expected.forEach((square, i) => assert.deepEqual(actual[i], square));
  } };
}
