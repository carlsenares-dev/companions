// The pixels of a heap's picture (heaps.js), one for each that the canvas has, worked out column by column: from what the heap says just then (how high it is, and how far down the light goes) come one
// soft edge and the shade under it. No line is ever drawn: what a pixel at the edge has of the snow is as clear as it is much, so a slope has no steps, and snow that rises by a tenth of a pixel looks a tenth of a pixel higher.
//
// It is put into the picture in pieces, all of them made in the same small one: nothing is made for a drawing, and nothing large is kept beside the picture.
import { clamp } from '../core.js';
import { hexToRgb } from '../color.js';

const PIECE = 512;                                         // so many pixels of it at once
const STEPS = 64;                                          // so many shades between two of the colors: more than one could tell apart
let piece = null, pixels = null;                           // that small picture, and its pixels, a number each

// The colors from the light into the shade, in a row: its very edge, the top, what is under that, and what is far down, where the drift in front begins. The same row for as long as they stay the same. (Little of the machine's memory begins with a number's highest digits
// any more, and no browser runs where it does: red comes first.)
const rows = new WeakMap();
function shadesOf(colors) {
  let row = rows.get(colors);
  if (row) return row;
  const stops = [colors.edge, colors.top, colors.body, colors.front].map(rgbOf);
  rows.set(colors, row = new Uint32Array((stops.length - 1) * STEPS + 1));
  for (let i = 0; i < row.length; i++) {
    const at = Math.min(stops.length - 2, Math.floor(i / STEPS)), t = i / STEPS - at, [r, g, b] = stops[at].map((v, k) => Math.round(v + (stops[at + 1][k] - v) * t));
    row[i] = r | (g << 8) | (b << 16);
  }
  return row;
}
// (A page can bring colors of its own, written in any way there is: scene.js.)
function rgbOf(color) {
  if (/^#[0-9a-f]{6}/i.test(color)) return hexToRgb(color);
  const canvas = document.createElement('canvas'), ctx = canvas.getContext('2d', { willReadFrequently: true });   // (readback.js)
  canvas.width = canvas.height = 1;
  ctx.fillStyle = color; ctx.fillRect(0, 0, 1, 1);
  return [...ctx.getImageData(0, 0, 1, 1).data].slice(0, 3);
}

// Paints all of it. The picture is `up` rows high over the edge and `down` below it, and has `q` of them a unit, and `across` pixels a unit from side to side; the edge begins `lips[0]` units in, and has n columns. there: which of those have any snow to be seen.
// In its strip: fine and light, `m` a unit (heaps.js). `sides`: how far it is from either end of the edge to the window's side, in units, 0: that isn't round there.
export function paint(ctx, { fine, light, lips, m, up, q, across }, there, n, sides, { corner, over, rim }, colors) {
  const { width, height } = ctx.canvas, shades = shadesOf(colors), last = shades.length - 1;
  if (!piece || piece.height < height) { piece = ctx.createImageData(PIECE, height); pixels = new Uint32Array(piece.data.buffer); }
  for (let from = 0; from < width; from += PIECE) {
    const wide = Math.min(PIECE, width - from);
    pixels.fill(0);
    for (let x = 0; x < wide; x++) {
      const at = (from + x + 0.5) / across - lips[0], own = clamp(Math.floor(at), 0, n - 1);
      let tall = 0, lit = 0, low = 0, blunt = 1;
      if (there[own]) {
        // Between two of its places the line is as straight as it is short. (Not on to one that is behind a window.)
        const place = clamp(at * m - 0.5, m * own - (own > 0 && there[own - 1] ? 1 : 0), m * own + m - 1 + (own < n - 1 && there[own + 1] ? 1 : 0)), a = Math.floor(place), b = Math.min(a + 1, m * n - 1), t = place - a;
        tall = (fine[a] + (fine[b] - fine[a]) * t) / m; lit = (light[a] + (light[b] - light[a]) * t) / m;
        blunt = 1 / Math.max(1, Math.abs(fine[b] - fine[a]) * q / across);      // (over so much more of a row does its edge go where that is steep)
      }
      if (tall > 0) {
        // Over the window's round corner it goes down as far as that does, and a hair further, so that nothing shows between them; and beside the edge it gets lower, round, until it ends.
        const left = at + sides[0], right = n - at + sides[1], far = sides[0] && left < right ? left : sides[1] && right <= left ? right : Infinity;
        if (far < corner) low = Math.min(over, corner - Math.sqrt(corner * corner - (corner - Math.max(0, far)) ** 2) + 0.5 / q) * Math.min(1, 2 * tall);
        const beside = at < 0 ? -at / lips[0] : at > n ? (at - n) / lips[1] : 0;
        if (beside) {
          const round = Math.sqrt(Math.max(0, 1 - beside * beside)), more = (1 - beside) * (at < 0 ? lips[0] : lips[1]), was = tall;
          tall *= round; if (more < 1) low *= Math.sqrt(1 - (1 - more) ** 2);
          blunt = Math.min(blunt, round / (was * beside / (at < 0 ? lips[0] : lips[1]) + round));
        }
        // (Out there it is white, and gets so over its last columns.)
        const inside = clamp((Math.min(sides[0] ? at : Infinity, sides[1] ? n - at : Infinity)) / 3, 0, 1);
        lit += (1 - inside) * 3 * (tall + over);
      }
      if (!(tall > 0)) continue;
      const top = tall * q, bottom = low * q, ends = Math.min(height, Math.ceil(up + bottom));
      for (let row = Math.max(0, Math.floor(up - top - 0.5 / blunt)), k = x + PIECE * row; row < ends; row++, k += PIECE) {
        const high = up - row - 0.5, clear = Math.min(clamp((top - high) * blunt + 0.5, 0, 1), clamp(high + bottom + 0.5, 0, 1)), y = high / q;
        if (clear > 0) pixels[k] = shades[clamp(Math.round(STEPS * shadeAt(Math.max(0, tall - y), lit, rim)), 0, last)] | (Math.round(255 * clear) << 24);
      }
    }
    ctx.putImageData(piece, from, 0, 0, 0, wide, height);
  }
}
// How far in the shade it is so `deep` under its line, where the light goes down as far as `light` says: 0 at its very edge, 1 where it is white, about 2 below that and toward 3 far down. Nowhere does it jump from one to the next.
function shadeAt(deep, light, rim) {
  const white = Math.min(1, deep / rim), part = deep / light;
  return white + (part < 1 ? 0.6 * part ** 3 : 2 - 1.4 / (1 + 0.64 * (part - 1)) ** 2);
}
