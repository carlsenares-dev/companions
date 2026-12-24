// Any number of player skins made up by chance, the same ones every time: randomSkin(n) gives the
// picture and the choices a person could have made for it. A third are noise in every pixel or a few
// colors thrown together, the rest one of the six test skins with other colors, spots and holes.
// They go further than real ones, so that every field of a design is seen at its limits.
import { randomFrom } from '../../preview/gallery/random.js';
import { TEST_SKINS } from './test-skins.mjs';

const drawn = Object.values(TEST_SKINS).map(skin => skin.draw());

export function randomSkin(n) {
  const chance = randomFrom(n * 7919 + 1), below = k => Math.floor(chance() * k), color = () => [below(256), below(256), below(256)];
  const base = drawn[below(drawn.length)], kind = below(6), height = kind < 2 ? 64 : base.height;
  const data = kind < 2 ? new Uint8ClampedArray(64 * 64 * 4) : base.data.slice();
  if (kind < 2) {
    const few = kind === 0 && !below(12) ? null : Array.from({ length: 1 + below(40) }, color), holes = chance();   // (null: every pixel its own color; seldom, as it takes long)
    for (let i = 0; i < 64 * 64; i++) {
      const x = i % 64, y = i >> 6, over = (y < 16 && x >= 32) || (y >= 32 && y < 48) || (y >= 48 && (x < 16 || x >= 48));
      data.set([...(few ? few[below(few.length)] : color()), over && chance() < holes ? 0 : 255], i * 4);
    }
  } else {
    // Its colors turned into others, all of them the same way; then spots, also see-through ones.
    const [a, b, c] = [[0, 1, 2], [2, 0, 1], [1, 2, 0], [2, 1, 0]][below(4)], shift = below(3) ? 0 : below(120) - 60;
    for (let i = 0; i < data.length; i += 4) data.set([data[i + a] + shift, data[i + b] + shift, data[i + c] + shift], i);
    for (let spots = below(12); spots > 0; spots--) {
      const x0 = below(60), y0 = below(height - 4), w = 1 + below(5), h = 1 + below(5), one = [...color(), [255, 255, 255, 128, 0][below(5)]];
      for (let y = y0; y < Math.min(height, y0 + h); y++) for (let x = x0; x < Math.min(64, x0 + w); x++) data.set(one, (y * 64 + x) * 4);
    }
  }
  const w = 1 + below(3), h = 1 + below(4), placed = { c: below(5 - w), r: below(9 - h), w, h };
  return { picture: { width: 64, height, data }, eyes: ['auto', 'auto', 'none', placed, placed][below(5)], arms: ['auto', 'wide', 'slim'][below(3)] };
}
