// The snow that falls off a window which moves or is gone, or over the end of one's edge: lumps, as field.js hands them out, each a chunk with a few crumbs around it. One that
// has come down is handed back, so that the field can put some of it there, and a few specks jump up. Nothing here happens often: these are plain objects.
import { env, hash } from '../core.js';

// What a chunk looks like, by its size: white (T) at the upper left, bluish (B), shaded (S) at the lower right.
const LOOKS = [
  [['TT.', 'TBB', '.BS'], ['.TT', 'TTB', 'BS.']],
  [['.TT.', 'TTBB', 'TBBS'], ['TTT.', 'TBBB', '.BBS']],
  [['.TTT.', 'TTBBB', 'TBBBS', '.BBS.'], ['..TT.', 'TTTBB', 'TBBBB', '.BBSS']],
  [['..TTT..', '.TTTBB.', 'TTBBBBB', 'TBBBBBS', '.BBBSS.'], ['.TTTT..', 'TTTBBB.', 'TBBBBBB', '.BBBBSS', '..BBS..']],
];

export const createClumps = kind => ({ kind, chunks: [], crumbs: [], specks: [], landed: [] });
export const anyClumps = clumps => clumps.chunks.length + clumps.crumbs.length + clumps.specks.length > 0;
export function endClumps(clumps) { clumps.chunks.length = clumps.crumbs.length = clumps.specks.length = clumps.landed.length = 0; }

const number = (lump, which) => hash(Math.round(lump.x * 8), Math.round(lump.y * 8), which);     // (each lump's own, the same on every run)

// These come off now, not all in the same moment; the crumbs of each lie between it and the next one.
export function drop({ kind: { chunks: { lets, crumbs: sizes, aside } }, kind, chunks, crumbs }, lumps, S) {
  const apart = lumps.length > 1 ? (Math.max(...lumps.map(one => one.x)) - Math.min(...lumps.map(one => one.x))) / (lumps.length - 1) : 6 * S;
  for (const lump of lumps) {
    chunks.push({ lump, x: lump.x, y: lump.y, vx: 0, vy: 0, wait: number(lump, 0) * lets, look: lookOf(kind, lump) });
    sizes.forEach((size, i) => {
      const x = lump.x + (number(lump, 10 + i) - 0.5) * 1.4 * apart;
      if (lump.shows && !lump.shows(x)) return;            // (nothing lay there that could be seen, a window is in front)
      crumbs.push({ x, y: lump.y - number(lump, 20 + i) * 2 * S, toY: lump.toY, size,
        vx: (number(lump, 30 + i) - 0.5) * 2 * aside * S, vy: 0, wait: number(lump, 40 + i) * 1.5 * lets, light: lightOf(kind, lump, i) });
    });
  }
}
// And these slide out over the end of an edge now (ends.js): from `from`, on the slope there, until they are past the window's side, at lump.x, and from there straight down. Their crumbs get off with them, a little further out.
export function slideOut({ kind: { chunks: { crumbs: sizes, aside }, slips: { out, down } }, kind, chunks, crumbs }, lumps, S) {
  for (const lump of lumps) {
    const { from, y } = lump, vx = (lump.x - from) / out * 1000, vy = down * S;
    chunks.push({ lump, x: from, y, vx, vy, wait: 0, look: lookOf(kind, lump), stops: true });
    sizes.forEach((size, i) => {
      const back = number(lump, 10 + i);                   // (this far behind it or before it on its way)
      crumbs.push({ x: from + (back - 0.7) * (lump.x - from), y: y - number(lump, 20 + i) * 2 * S, toY: lump.toY, size,
        vx: vx * (1 - 0.4 * back) + Math.sign(vx) * number(lump, 30 + i) * aside * S, vy, wait: number(lump, 40 + i) * out / 2, light: lightOf(kind, lump, i) });
    });
  }
}
const lookOf = ({ chunks: { bigger } }, lump) => { const looks = LOOKS[bigger.filter(units => lump.units >= units).length]; return looks[Math.floor(number(lump, 1) * looks.length)]; };
const lightOf = ({ chunks: { lighter: [light, heavy] } }, lump, i) => light + number(lump, 50 + i) * (heavy - light);

// `dt` ms further. Returns the lumps that came down in it.
export function stepClumps({ kind: { lumps: { gravity }, chunks: { splash, splashes, up: [least, most], out } }, chunks, crumbs, specks, landed }, S, H, dt) {
  landed.length = 0;
  // (The way it falls in that time, not one that depends on the frames.)
  const moves = (one, ms, heavy) => {
    if (one.wait > 0) { one.wait -= ms; if (one.wait > 0) return; ms = -one.wait; }
    const seconds = ms / 1000, pull = gravity * heavy * S;
    one.x += one.vx * seconds; one.y += (one.vy + pull * seconds / 2) * seconds; one.vy += pull * seconds;
  };
  for (const one of chunks) {
    moves(one, dt, 1);
    if (one.stops && (one.lump.x - one.x) * one.vx <= 0) { one.x = one.lump.x; one.vx = 0; }
    if (one.y < one.lump.toY) continue;
    landed.push(one.lump); one.gone = true;
    if (one.lump.toY < H || one.lump.to) for (let i = 0; i < splash; i++) specks.push({ x: one.x + (i - (splash - 1) / 2) * S, y: one.lump.toY - S, age: 0, whole: i % 2 === 0,
      vx: (i - (splash - 1) / 2 + (number(one.lump, 60 + i) - 0.5) * 0.7) * out * S, vy: -(least + number(one.lump, 70 + i) * (most - least)) * S });
  }
  for (const one of crumbs) { moves(one, dt, one.light); if (one.y >= one.toY) one.gone = true; }
  for (const one of specks) { one.age += dt; moves(one, dt, 0.5); if (one.age >= splashes) one.gone = true; }
  for (const list of [chunks, crumbs, specks]) keep(list);
  return landed;
}
function keep(list) { let n = 0; for (const one of list) if (!one.gone) list[n++] = one; list.length = n; }

// Each chunk and crumb with a faint shadow to the right and below, like the flakes: on a white window that is what shows it.
export function drawClumps({ kind: { colors, chunks: { splashes, shadow } }, chunks, crumbs, specks }, S) {
  const { ctx } = env, half = Math.max(1, Math.round(S / 2)), off = Math.max(1, Math.round(S / 4));
  ctx.save();
  ctx.fillStyle = colors.under; ctx.globalAlpha = shadow;
  for (const { x, y, look } of chunks) {
    const left = Math.round(x - look[0].length * S / 2) + off, top = Math.round(y) - look.length * S + off;
    look.forEach((row, r) => { const from = row.search(/[^.]/), to = row.search(/\.*$/); ctx.fillRect(left + from * S, top + r * S, (to - from) * S, S); });
  }
  for (const { x, y, size } of crumbs) { const wide = Math.max(1, Math.round(size * S)); ctx.fillRect(Math.round(x) + off, Math.round(y) - wide + off, wide, wide); }
  ctx.globalAlpha = 1;
  const paint = { T: colors.top, B: colors.body, S: colors.shade };
  for (const { x, y, look } of chunks) {
    const left = Math.round(x - look[0].length * S / 2), top = Math.round(y) - look.length * S;
    look.forEach((row, r) => { for (let c = 0; c < row.length; c++) if (row[c] !== '.') { ctx.fillStyle = paint[row[c]]; ctx.fillRect(left + c * S, top + r * S, S, S); } });
  }
  ctx.fillStyle = colors.top;
  for (const { x, y, size } of crumbs) { const wide = Math.max(1, Math.round(size * S)); ctx.fillRect(Math.round(x), Math.round(y) - wide, wide, wide); }
  ctx.fillStyle = colors.body;
  for (const { x, y, size } of crumbs) if (size > 1) ctx.fillRect(Math.round(x), Math.round(y) - S, size * S, S);
  ctx.fillStyle = colors.top;
  for (const { x, y, whole, age } of specks) {
    const size = whole ? S : half;
    ctx.globalAlpha = Math.min(1, 2 * (1 - age / splashes));
    ctx.fillRect(Math.round(x), Math.round(y) - size, size, size);
  }
  ctx.restore();
}
