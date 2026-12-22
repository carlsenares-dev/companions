import test from 'node:test';
import assert from 'node:assert/strict';
import { hexToRgb, hslToHex, mixHex, blendHex, lightness } from '../engine/color.js';

test('a color with a see-through part reads the same as without it', () => {
  assert.deepEqual(hexToRgb('#EBDCFF'), [235, 220, 255]);
  assert.deepEqual(hexToRgb('#EBDCFFD9'), [235, 220, 255]);
  assert.deepEqual(hexToRgb('#00000000'), [0, 0, 0]);
});

test('mixing, blending and measuring a see-through color give its own color, opaque', () => {
  assert.equal(blendHex('#C6A2F7', '#EBDCFFD9', 0.6), '#DCC5FC');
  assert.equal(mixHex('#EBDCFFD9', 0.8), mixHex('#EBDCFF', 0.8));
  assert.equal(lightness('#EBDCFFD9'), lightness('#EBDCFF'));
});

test('hue, saturation and lightness as hex, whatever turn the hue is on', () => {
  assert.equal(hslToHex(0, 100, 50), '#FF0000');
  assert.equal(hslToHex(210, 50, 40), '#336699');
  assert.equal(hslToHex(-150, 50, 40), '#336699');
  assert.equal(hslToHex(570, 50, 40), '#336699');
  assert.equal(hslToHex(77, 0, 100), '#FFFFFF');
});
