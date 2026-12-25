// What the places in a page are worth to a person who looks at it: how many are on a line that can be seen, how many of
// the lines that can be seen have one, and where a companion lands that is let go somewhere over the page.
import { encodePng } from './png.mjs';
import { linesIn, longLines, seenAlong } from './lines.mjs';

// As the rules have them, in a companion's pixels (spots.rs: MIN_SPAN, MIN_BODY).
const SPAN = 18, BODY = 7;
// A line is seen when this much of the stretch has one.
const ENOUGH = 0.7;

// (The live check asks for the same picture several times a second.)
const known = new WeakMap(), linesOf = picture => known.get(picture) ?? known.set(picture, linesIn(picture)).get(picture);

export function measure(page, picture, places, size) {
  const lines = linesOf(picture), [left, top, right, bottom] = page.view;
  // (The top of the page itself is the end of the browser's toolbar: it isn't in the picture.)
  const inside = places.filter(p => p.y > top + 1 && p.y < bottom && p.x2 > left && p.x1 < right);
  const judged = inside.map(p => ({ ...p, seen: seenAlong(lines, p.x1, p.x2, p.y) >= ENOUGH }));
  const long = longLines(lines, { long: SPAN * size, room: BODY * size });
  const has = (l, p) => Math.abs(p.y - l.y) <= 3 && Math.min(p.x2, l.x2) - Math.max(p.x1, l.x1) >= SPAN * size;
  return { places: judged, lines: long.map(l => ({ ...l, has: judged.some(p => has(l, p)) })), seenAt: (x1, x2, y) => seenAlong(lines, x1, x2, y) >= ENOUGH };
}

// A place only for who is let go right at it, since nobody can say that anything is drawn there.
export const guessed = p => p.kind === 'guess';

export const counts = ({ places, lines }) => {
  const of = list => [list.filter(p => p.seen).length, list.length];
  return { free: of(places.filter(p => !p.byHand)), hand: of(places.filter(p => p.byHand && !guessed(p))), guess: of(places.filter(guessed)), lines: [lines.filter(l => l.has).length, lines.length] };
};

// The page with what was found: places on a line green, the others red (free ones thick, those by hand thin), and the
// lines without a place blue.
export function drawn(picture, { places, lines }, drops = []) {
  const { width, height } = picture, data = new Uint8Array(picture.data);
  for (let i = 0; i < data.length; i += 4) for (let k = 0; k < 3; k++) data[i + k] = 255 - (255 - data[i + k]) * 0.55;
  const box = (x1, y1, x2, y2, [r, g, b]) => {
    for (let y = Math.max(0, y1); y < Math.min(height, y2); y++) for (let x = Math.max(0, x1); x < Math.min(width, x2); x++) data.set([r, g, b, 255], (y * width + x) * 4);
  };
  for (const l of lines) if (!l.has) box(l.x1, l.y, l.x2, l.y + 2, [30, 80, 255]);
  for (const p of places) {
    const color = p.seen ? [0, 150, 40] : [230, 0, 0], thick = p.byHand ? 2 : 5;
    if (guessed(p)) { for (let x = p.x1; x < p.x2; x += 12) box(x, p.y - 2, x + 4, p.y, color); continue; }
    box(p.x1, p.y - thick, p.x2, p.y, color);
    for (const x of [p.x1, p.x2 - 2]) box(x, p.y - 8, x + 2, p.y, color);
  }
  for (const d of drops) box(d.x - 1, d.y - 1, d.x + 2, d.y + 2, d.seen === null ? [150, 150, 150] : d.seen ? [0, 150, 40] : [230, 0, 0]);
  return encodePng({ width, height, data });
}
