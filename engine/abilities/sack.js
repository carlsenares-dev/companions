// Santa's sack and the presents in it: where the sack's mouth is (his design's "sack" point, from
// the front and side-on), wrapped presents (paper and ribbon in a few colors) as props he holds,
// sets down and that are opened, and the little toys inside. Not an ability itself: for his
// presents (present.js) and for anyone who helps fill his sack (an elf brings him presents:
// sackPoint() is where they go in).

import { rand, pick } from '../core.js';
import { props } from '../stage.js';
import { blit } from '../pixels.js';
import * as fx from '../particles.js';
import { bodyPoint } from './snooze.js';

// The papers and ribbons: [paper, its lid, its shade, ribbon].
export const PAPERS = [
  ['#E23B3B', '#F2605A', '#A82222', '#FFD23F'],
  ['#3FA34D', '#5CC266', '#2A7A36', '#E8343C'],
  ['#3D86E0', '#62A2F0', '#2A5FA8', '#FFFFFF'],
  ['#F2C230', '#FFDD6A', '#B8891A', '#D7262E'],
  ['#9B5DE5', '#B784F0', '#6B3AA8', '#FFD23F'],
];
// A present 5 wide, its bottom middle at (0, 0): the bow, the lid (L) and the box (P, its shade p),
// a ribbon (b) round it both ways. The first LID rows lift off.
const BOX = ['.b.b.', '..b..', 'LLbLL', 'PPbPP', 'bbbbb', 'PPbPP', 'ppbpp'];
const LID = 3;
const boxPx = (paper, rows) => rows.flatMap((row, r) => [...row].flatMap((ch, c) => {
  if (ch === '.') return [];
  const color = { L: paper[1], P: paper[0], p: paper[2], b: paper[3] }[ch];
  return [[c - 2, r - BOX.length, color]];
}));
const BOXES = PAPERS.map(paper => ({ lid: boxPx(paper, BOX.slice(0, LID)), box: boxPx(paper, BOX).filter(([, r]) => r >= LID - BOX.length) }));

// Little toys, their bottom middle at (0, 0).
const TOY_COLORS = { B: '#A0652D', b: '#7A4A1E', l: '#E8C79A', k: '#2A1810', R: '#E23B3B', r: '#A82222', Y: '#FFD23F', y: '#E0A21C',
  U: '#3D86E0', K: '#2E2A2C', W: '#FFFFFF', G: '#3FA34D', o: '#FF8A3D' };
const toy = rows => rows.flatMap((row, r) => [...row].flatMap((ch, c) => (ch === '.' ? [] : [[c - Math.floor(row.length / 2), r - rows.length, TOY_COLORS[ch]]])));
export const TOYS = {
  teddy: toy(['B....B', 'BBBBBB', '.kBBk.', '.BlkB.', 'BBllBB', 'B.BB.B']),
  train: toy(['.K.....', '.K.RRR.', 'UUURWRR', 'UUURRRR', 'RRRRRRR', '.K.K.K.']),
  top: toy(['..k..', '.RYR.', 'RYRYR', 'YRYRY', '.RYR.', '..k..']),
  duck: toy(['..YY..', '.YYkY.', '.YYYYo', 'YYYYY.', 'yYYYy.']),
  horse: toy(['.....Bb', '....BBk', 'BBBBBB.', 'b.BBB..', '.l..l..', 'R.....R', '.RRRRR.']),
  soldier: toy(['.KK.', '.KK.', '.ll.', 'RRRR', 'RYRR', '.UU.', '.UU.', '.KK.']),
};

// Where the mouth of his sack is on screen (where presents come out and go in), from the front or
// side-on, turned with him.
export function sackPoint(me) {
  const body = me.design.body, side = me.view === 'side' && body.side;
  const at = (side ? body.side.sack : body.sack) || [0, 0];
  return bodyPoint(me, at);
}

// A present as a prop in front of everyone: its paper (0..PAPERS.length - 1), its bottom middle at (x, y),
// or held (a function giving that point every frame). lid: how far its lid has lifted (its
// pixels); open: the lid's off; shake: it jiggles.
export function presentProp(owner, { paper = Math.floor(rand(0, PAPERS.length)), x = owner.x, y = owner.y, held = null, s = owner.s } = {}) {
  const p = { kind: 'present', owner, paper, x, y, held, s, lid: 0, open: false, shake: 0, alpha: 1 };
  p.drawFront = now => {
    const q = p.held ? p.held() : p, b = BOXES[p.paper], jig = p.shake ? Math.round(Math.sin(now / 35) * p.shake) * p.s : 0;
    blit(b.box, q.x - p.s / 2 + jig, q.y, p.s, now, null);
    if (!p.open) blit(b.lid, q.x - p.s / 2 + jig, q.y - p.lid * p.s, p.s, now, null);
  };
  props.add(p);
  return p;
}
// Where a present is now (its bottom middle): in the hand that holds it, or where it was put.
export const presentAt = p => (p.held ? p.held() : { x: p.x, y: p.y });

// Bits of wrapping paper and ribbon flying off a present as it's torn open.
export function confetti(x, y, s, paper = pick(PAPERS), n = 10) {
  for (let k = 0; k < n; k++) {
    fx.emit({ kind: 'square', x: x + rand(-2, 2) * s, y: y + rand(-2, 1) * s, vx: rand(-14, 14) * s, vy: -rand(8, 18) * s, g: 45 * s,
      life: rand(500, 800), size: rand(0.45, 0.75), color: pick([paper[0], paper[1], paper[3], paper[3]]), fade: 1 });
  }
}

// Its lid flies up off it, turning over, and falls away fading.
export function lidOff(p) {
  const at = presentAt(p), b = BOXES[p.paper], s = p.s, dir = pick([-1, 1]);
  p.open = true;
  fx.emit({ kind: 'sprite', art: b.lid, x: at.x - s / 2, y: at.y - p.lid * s, vx: dir * rand(10, 16) * s, vy: -rand(16, 22) * s, g: 60 * s, life: 700, scale: s, fade: 1 });
}

// A toy standing on (x, y), drawn in front of everyone; rises out of a present (lift: its pixels).
export function toyProp(owner, { kind = pick(Object.keys(TOYS)), x, y, s = owner.s } = {}) {
  const t = { kind: 'toy', owner, toy: kind, x, y, s, lift: 0, alpha: 1 };
  t.drawFront = now => blit(TOYS[t.toy], t.x - s / 2, t.y - t.lift * s, s, now, null);
  props.add(t);
  return t;
}
// The toy left standing there after its owner is done with it: it stays a while and fades.
export const leaveToy = t => fx.emit({ kind: 'sprite', art: TOYS[t.toy], x: t.x - t.s / 2, y: t.y - t.lift * t.s, life: 5200, scale: t.s, fade: 1 });
