// Persephone's flower. The petals turn about the calyx, in two whorls with the passenger between them.
// The same few small pictures serve every size, both sides and every flower in the field.
import { env, lerp } from '../core.js';
import { keeps } from '../lost.js';
import { blendHex } from '../color.js';
import { bloomOf } from './blossoms.js';

const PETAL = [
  '.....hh......hh.....',
  '...hhpph....hophh...',
  '..hppppphhhhopppph..',
  '.hwwwppppooppprrrph.',
  '.hwpprrppppprrrrsph.',
  'hppprrrrppprrrrssrph',
  'hpprrrrrrprrrrrssrrh',
  'hprrrrrrrrrrrrssssrp',
  'prrrrsrrrrrrrrsssssR',
  'prrrrssrrrrrrssssssR',
  'prrrrsssrrrrrsssssRR',
  'prrrrsssrrrrssssssRR',
  '.rrrrrsssrrrsssssRR.',
  '.rrsrrsssrrssssssRR.',
  '.rssrrsssrrssRssRRR.',
  '..sssrsssssssRsRRR..',
  '..RssrsssggssRRRRR..',
  '...RssssgGGgsRRRR...',
  '...RRsssgGGgRRRRR...',
  '....RRsssggRRRRB....',
  '....BRsRsRRRRRBB....',
  '.....BRRRRRRRBB.....',
  '......BRRgRRBB......',
  '......BBRggRBB......',
  '.......BBggBB.......',
  '........BggB........',
  '.........BB.........',
];
// The outer petals have a raised seam and a pale, curled lip.
const FOLD = [
  '.............hhh....',
  '..........hhhwwph...',
  '.......hhhwwppprph..',
  '....hhhwwppprrrrph..',
  '..hhwwppprrrrrsrrph.',
  '.hppppprrrrrrrssrph.',
  'hprpprrrrrrrrssssrp.',
  'pprrrrsrrrrrrrsssrrp',
  'prrrrssrrrrrrsssssrp',
  'rrrsssrrrrrrrsssssss',
  'rssssrrprrrrssssssRs',
  '.sssrpprrrrssssssRRR',
  '.RsrpprrrrsssssssRRR',
  '.RrprrrrssssssRsRRB.',
  '..prrrrsssssssRRRRB.',
  '..rrrsssggsssRRRRB..',
  '...rsssgGGgsRRRRRB..',
  '...ssRsgGGgRRRRRB...',
  '....RsRsggRRRRBB....',
  '....RRRRggRRRBB.....',
  '.....RRRgRRRBB......',
  '......BRgRRBB.......',
  '.......BgRBB........',
  '........BBB.........',
];
const LEAF = [
  '........................ll',
  '....................lllllV',
  '................llllVVVVVv',
  '.............lllVVVVVVVvv.',
  '..........lllVVVVVVVVvvvd.',
  '........llVVVVVVVVVvvvvdd.',
  '......llVVVVVVVllllvvvdd..',
  '.....lVVVVVVlllVvvvvvddd..',
  '....lVVVVlllVVvvvvvvddd...',
  '...lVVVllVVvvvvvvvdddd....',
  '..lVVllVvvvvvvvvdddd......',
  '.lVllvvvvvvvvddddd........',
  '.Vlvvvvvvdddddd...........',
  'llvddddddd................',
  'vddd......................',
];
const CUP = [
  'l......................l',
  'Vl....................lV',
  'VVll.......ll.......llVV',
  '.VVVll....lVVl....llVVV.',
  '..VVVVllllVVVVllllVVVV..',
  '...vvVVVvvVVVVvvVVVvv...',
  '....ddvvvvvVVvvvvvdd....',
  '......ddvvvvvvvvdd......',
  '........dddvvddd........',
  '..........dddd..........',
];
const SEED = ['.pp.', 'pWrs', 'prrs', '.sR.'];
const ANTHER = ['.GG.', 'GWGg', 'GGgg', '.gg.'];
const RAY = [
  '..g..', '..g..', '..G..', '.gGg.', '.gGg.', '.gWg.', 'gGWGg', 'gGWGg',
  'gGWGg', '.gWg.', '.gWg.', '.gGg.', '.gGg.', '..G..', '..G..', '..g..',
];
const BULGE = ['..vvv..', '.lVVvvd', 'lVVVvvd', 'VVvvvdd', '.vvvdd.', '..ddd..'];
const mix = (a, b, amount) => b.startsWith('#') ? blendHex(a, b.slice(0, 7), amount) : b;
export const unit = () => Math.min(env.H / 79, env.W / 95);

export function flowerArt(me) {
  const b = bloomOf(me), winter = me.look.key === 'winterqueen', gold = me.look.key === 'golden';
  const base = winter ? '#5088CD' : gold ? '#EA8A20' : '#E22048';
  const ink = { W: '#FFFFFF', G: '#FFF8AF', g: '#FFBD32', h: '#FFE494', w: b.I, o: b.O, p: mix('#FF9384', b.A, 0.6),
    r: mix(base, b.A, 0.26), s: base, R: mix('#760F36', base, 0.45), B: mix('#430F35', base, 0.18),
    l: mix('#FFE992', b.V, 0.48), V: mix('#14705A', b.V, 0.7), v: mix('#07544C', b.v, 0.62), d: mix('#122C44', b.v, 0.24) };
  const pictures = new Map(), release = keeps(() => pictures.clear());
  function stamp(rows, colors = ink) {
    if (!pictures.has(colors)) pictures.set(colors, new Map());
    const set = pictures.get(colors);
    if (!set.has(rows)) {
      const canvas = document.createElement('canvas');
      canvas.width = rows[0].length; canvas.height = rows.length;
      const ctx = canvas.getContext('2d');
      rows.forEach((row, y) => {
        for (let x = 0, to; x < row.length; x = to) {
          to = x + 1;
          while (row[to] === row[x]) to++;
          if (row[x] !== '.') { ctx.fillStyle = colors[row[x]]; ctx.fillRect(x, y, to - x, 1); }
        }
      });
      set.set(rows, canvas);
    }
    return set.get(rows);
  }
  const shade = { ...ink, r: ink.s, s: ink.R, R: ink.B, p: ink.r, h: ink.p, w: ink.h };
  // One small canvas per frame during winter. On a slow clock stamp() also works on demand.
  const waiting = [SEED, LEAF, PETAL, FOLD, CUP, ANTHER, BULGE, RAY];
  function prepare() {
    if (waiting.length) stamp(waiting.pop());
    else if (!pictures.has(shade)) stamp(PETAL, shade);
  }
  function piece(rows, x, y, size, angle = 0, side = 1, colors = ink) {
    const { ctx } = env, pic = stamp(rows, colors);
    ctx.save();
    ctx.translate(x, y); ctx.rotate(angle); ctx.scale(side * size, size);
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(pic, rows === LEAF ? 0 : -pic.width / 2, -pic.height);
    ctx.restore();
  }
  function stem(x, y, root, size, grow, gulp = 0, flex = 0) {
    const { ctx } = env, tall = Math.hypot(x - root.x, root.y - y) / size;
    ctx.save();
    ctx.translate(root.x, root.y); ctx.rotate(Math.atan2(x - root.x, root.y - y)); ctx.scale(size, size);
    for (const [left, width, color] of [[-3, 6, ink.d], [-3, 4, ink.v], [-2, 1, ink.V]]) {
      ctx.fillStyle = color; ctx.fillRect(left, -tall, width, tall + 1);
    }
    for (const side of [-1, 1]) {
      piece(LEAF, 0, -tall * (side < 0 ? 0.43 : 0.26), grow * 0.94, 0.12 + side * (0.85 * (1 - grow) + flex), side);
      piece(LEAF, 0, 1, grow * 0.54, side * 0.2, side);
    }
    if (gulp > 0 && gulp < 1) {
      const k = Math.sin(gulp * Math.PI);
      piece(BULGE, 0, -tall * (1 - 0.68 * k) + 5, 1.94 * k);
    }
    ctx.restore();
  }
  // Drawn in flower pixels, with (0,0) at the joint with the stem.
  function head(x, y, size, tilt, open, bite, front) {
    const { ctx } = env;
    ctx.save();
    ctx.translate(Math.round(x), Math.round(y)); ctx.rotate(tilt); ctx.scale(size, size);
    if (!front) {
      piece(PETAL, 0, -1, 1.07, 0, 1, shade);
      for (const side of [-1, 1]) {
        piece(PETAL, side, -1, 1.04, side * (0.16 + 0.51 * open + 0.27 * bite), side);
        piece(PETAL, 2 * side, 0, 1, side * (0.35 + 0.87 * open + 0.58 * bite), side, shade);
        piece(PETAL, side, 0, 0.94 + 0.2 * bite, side * (0.26 + 1.29 * open + 1.1 * bite), side);
        // Gold anthers on fine filaments, spreading to either side of the seat.
        if (open > 0) for (let i = 0; i < 3; i++) {
          ctx.save(); ctx.rotate(side * (0.54 + 0.28 * i) * open);
          const length = 20 - i * 2;
          ctx.fillStyle = ink.g; ctx.fillRect(-0.5, -length, 1, length);
          piece(ANTHER, 0, -length + 1.5, 1);
          ctx.restore();
        }
      }
      ctx.fillStyle = ink.g; ctx.fillRect(-8, -6, 16, 5);
      ctx.fillStyle = ink.G; ctx.fillRect(-6, -7, 12, 2);
    } else {
      for (const side of [-1, 1]) {
        piece(PETAL, 2 * side, 1, 0.91, side * lerp(0.35 + 0.74 * bite, 1.73, open), side, shade);
        piece(FOLD, side, 1, lerp(1, 0.78, open), side * lerp(0.09 + 0.38 * bite, 2.04, open), side);
      }
      piece(CUP, 0, 6, 1);
    }
    ctx.restore();
  }
  return { ink, release, prepare, head, stem, seed: (x, y, s, a = 0) => piece(SEED, x, y, s, a),
    ray: (x, y, s, a) => piece(RAY, x, y, s, a),
    petal: (x, y, s, a) => piece(PETAL, x, y, s, a) };
}
