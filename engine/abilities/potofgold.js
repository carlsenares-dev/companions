// The leprechaun's pot of gold (rainbowslide.js, potnap.js, countgold.js, goldcoin.js): a round
// black iron pot on three stubby feet, heaped over its rim with gold coins that glint now and then,
// and its lid for when someone comes nosing about. Not an ability itself.
//
// potProp() is the pot standing on a surface (it stays on it when the window moves): its coin heap
// is drawn behind whoever sits in it and the pot in front, so the leprechaun can sit in his gold.
// With `front` off all of it is drawn behind (the leprechaun sits on its lid, his legs in front).

import { env, rand, pick, hash } from '../core.js';
import { props } from '../stage.js';
import { changesBy } from '../changes.js';
import { blit } from '../pixels.js';
import * as fx from '../particles.js';

export const GOLD = { Y: '#FFD23F', J: '#FFE98A', j: '#D9A21E', W: '#FFFFFF' };
const IRON = { K: '#2B2A31', k: '#4A4952', i: '#6A6973', x: '#1A191F' };
const COLORS = { ...GOLD, ...IRON };
const COINS = [GOLD.Y, GOLD.J, GOLD.j];

// Rows from the top down, 15 wide; each part's last row sits on the row above the next part. Its
// shadow fills the ground between its feet (so nothing sitting in it shows through there).
const HEAP_BACK = [
  '.....jYJYj.....',
  '..jYJYjYJYjYj..',
];
const HEAP_FRONT = [
  '.jYJYjYJYJYjYj.',
];
const POT = [
  'iiiiiiiiiiiiiii',
  'KkkKKKKKKKKKKKx',
  'KkKKKKKKKKKKKKx',
  '.KKKKKKKKKKKxx.',
  '..xKKKKKKKKKx..',
  '..KKxxxKxxxKK..',
];
const LID = [
  '......iK.......',
  '...KkKKKKKKK...',
  '..iiiiiiiiiii..',
];
// Its sizes, in its own pixels: how high its rim is, the top of its heap and of its lid.
export const POT_W = 15, RIM = POT.length, HEAP = RIM + HEAP_FRONT.length + HEAP_BACK.length, LIDDED = RIM + LID.length - 1;

// Pixels with their bottom-middle at (0, 0), the bottom row `up` rows above the ground.
const cells = (rows, up) => rows.flatMap((row, r) => [...row].flatMap((ch, c) => (ch === '.' ? [] : [[c - 7, r - rows.length - up, COLORS[ch]]])));
const BACK = cells(HEAP_BACK, RIM + HEAP_FRONT.length), FRONT_HEAP = cells(HEAP_FRONT, RIM), BODY = cells(POT, 0), LID_PX = cells(LID, RIM - 1);

// The pot on `ledge` at x (screen), in pixels of size s. Its fields: alpha, lid (0: off, 1: on;
// in between it's coming down from above, or lifted a crack), front (its front drawn in front of
// the companions). A coin of the heap glints now and then.
export function potProp(owner, { ledge = null, x, y, s, lid = 0, front = true }) {
  const q = ledge?.geom();
  const pot = { kind: 'potOfGold', redraw: 'drift', owner, ledge: q ? ledge : null, dx: q ? x - q.x1 : 0, x, y: q ? q.y : y, s, alpha: 1, lid, front, seed: Math.floor(rand(1, 999)) };
  // Which coin of these glints at a time (-1: none), and they with it.
  const which = (px, now) => { const k = Math.floor(now / 140); return hash(k, pot.seed, 4) < 0.35 ? Math.floor(hash(k, pot.seed, 3) * px.length) : -1; };
  const glint = (px, now) => { const i = which(px, now); return i < 0 ? px : px.map((p, j) => (j === i ? [p[0], p[1], GOLD.W] : p)); };
  changesBy(pot, now => `${which(BACK, now)}|${which(FRONT_HEAP, now + 70)}`);
  const lidPx = () => LID_PX.map(([c, r, col]) => [c, r - Math.round((1 - pot.lid) * 6), col]);
  const back = now => {
    if (pot.lid < 1) blit(glint(BACK, now), pot.x - s / 2, pot.y, s, now, null);
    if (!pot.front) frontPart(now);
  };
  const frontPart = now => {
    if (pot.lid < 1) blit(glint(FRONT_HEAP, now + 70), pot.x - s / 2, pot.y, s, now, null);
    blit(BODY, pot.x - s / 2, pot.y, s, now, null);
    if (pot.lid > 0) {
      const a = env.ctx.globalAlpha;
      env.ctx.globalAlpha = a * Math.min(1, pot.lid * 2);
      blit(lidPx(), pot.x - s / 2, pot.y, s, now, null);
      env.ctx.globalAlpha = a;
    }
  };
  pot.draw = back;
  pot.drawFront = now => { if (pot.front) frontPart(now); };
  props.add(pot);
  return pot;
}

// It appears (a puff and a twinkle) or goes (the same, and it's gone).
export function popIn(pot) {
  fx.puff(pot.x, pot.y - HEAP * pot.s, pot.s, '#FFF3C4');
  fx.star(pot.x + 4 * pot.s, pot.y - (HEAP + 1) * pot.s, 520);
  glitter(pot, 6);
}
export function popOut(pot) {
  props.delete(pot);
  fx.puff(pot.x, pot.y - HEAP * pot.s, pot.s, '#FFF3C4');
  fx.star(pot.x - 3 * pot.s, pot.y - (HEAP - 1) * pot.s, 420);
}

// A few golden glints over its heap.
export function glitter(pot, n = 4) {
  const s = pot.s;
  for (let i = 0; i < n; i++) fx.emit({ kind: 'square', x: pot.x + rand(-5, 5) * s, y: pot.y - rand(RIM, HEAP + 2) * s, vx: rand(-2, 2) * s, vy: -rand(3, 7) * s,
    life: rand(320, 520), size: rand(0.4, 0.7), color: pick([GOLD.J, GOLD.W, GOLD.Y]), shrink: true, fade: 0.95 });
}

// Coins splashing up out of it (something landed in it), falling back down.
export function splash(pot, n = 10) {
  const s = pot.s;
  for (let i = 0; i < n; i++) fx.emit({ kind: 'square', x: pot.x + rand(-4, 4) * s, y: pot.y - (HEAP - 1) * s, vx: rand(-9, 9) * s, vy: -rand(14, 26) * s, g: 70 * s,
    life: rand(380, 560), size: rand(0.6, 0.9), color: pick(COINS), fade: 1 });
}
