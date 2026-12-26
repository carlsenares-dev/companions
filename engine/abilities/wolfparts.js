// The wolf. He is hers (Red Riding Hood), and only here while a move of hers needs him: a companion made for the moment, drawn as a prop,
// with a run token of his own that stops when hers does (as cerberuscall.js has it for Cerberus). He comes up from behind the edge, ears
// first, and goes down there again. Not an ability itself.

import { animate, lerp, clamp, rand, easeOut, isCurrent } from '../core.js';
import { makeCompanion, drawCompanion, morph, setShape, snapShape, spotPoint, scaleOf } from '../companion.js';
import { baseOf, arrive } from '../travel.js';
import { FLOOR, castleLeft } from '../world.js';
import { props } from '../stage.js';
import { blit } from '../pixels.js';
import * as fx from '../particles.js';

const FRONT = [
  '..g.....g..',
  '.gG.....Gg.',
  '.GGg...gGG.',
  '.GGGGGGGGG.',
  'GGGGGGGGGGG',
  'GGGGGGGGGGG',
  'GGGGTTTGGGG',
  'TGGTTTTTGGT',
  '.TTTNNNTTT.',
  '..TTTNTTT..',
  '..NTTTTTN..',
  '...NENEN...',
  '...GTTTG...',
  '..GGTTTGG..',
  '..GGTTTGG..',
];
const SIDE = [
  '................g..g....',
  '...............gG.gG....',
  '...............GGGGGG...',
  '...............GGGGGGG..',
  'gG............GGGGGGGGGN',
  'GGG.........GGGGGGGTTTTN',
  'GGGG.GGGGGGGGGGGGTTTT...',
  '.GGGGGGGGGGGGGGGTTT.....',
  '..GGGGGGGGGGGGGGT.......',
  '....GGGGGGGGGGGTT.......',
  '....gGGTTTTTGGGT........',
];
const GAPE = [
  '................g..g....',
  '...............gG.gGNNN.',
  '...............GGGGGNTN.',
  '...............GGNGGGTT.',
  'gG............GGGGGGT...',
  'GGG.........GGGGGGGTKK..',
  'GGGG.GGGGGGGGGGGGGGTKKT.',
  '.GGGGGGGGGGGGGGGTTTTTTT.',
  '..GGGGGGGGGGGGGGGTTTTT..',
  '....GGGGGGGGGGGTT.......',
  '....gGGTTTTTGGGT........',
];
const LIE = [
  '................g..g....',
  '...............gG.gG....',
  '...............GGGGGG...',
  '......GGGGG....GGNNGGG..',
  '...GGGGGGGGGGGGGGGGGGGGN',
  '..GGGGGGGGGGGGGGGGGTTTTN',
  '.GGGGGGGGGGGGGGGGGTTTT..',
  'gGGGgGGGGGGGGTTTGGGG....',
  'ggggGGGGGGGTTTTTTGGGgg..',
];
// ...and with one eye open.
const WATCH = LIE.map((row, r) => (r === 2 ? row.slice(0, 18) + 'N' + row.slice(19) : r === 3 ? row.slice(0, 17) + 'GNGGGG.' : row));
const GRAY = { G: '#7E8894', g: '#5B6470', T: '#D5DADF', N: '#25282E', E: '#FFFFFF', K: '#C4606A' };
// What he looks like beside a hood of another color: in her own skins he goes with her.
const COATS = { snow: { G: '#C7D2DD', g: '#93A5B8', T: '#F4F8FB' }, woodcut: { G: '#4A433B', g: '#26211C', T: '#E4D6BE' }, moss: { G: '#8A7F6E', g: '#5F5546', T: '#E2D9C8' } };
const WOLF = {
  id: 'red-hood-wolf', name: 'Wolf',
  body: {
    kind: 'art', art: FRONT, palette: GRAY, main: 'G',
    eyes: { style: 'bead', at: [[2, 5], [8, 5]], w: 1, h: 2, iris: '#1E181B', white: '#FFFFFF' },
    arms: { style: 'block', row: 12, at: 2, width: 1, length: 3, sleeve: 3, art: ['G', 'G', 'g'] },
    legs: { style: 'block', cols: [3, 7], width: 1, length: 2, art: ['G', 'g'], sideArt: ['G', 'G', 'g'] },
    head: { cols: [1, 9], top: 3 },
    side: { art: SIDE, eyes: [[18, 3]], eye: { w: 1 }, legs: [5, 8, 13, 15], armRow: 9, armCol: 14, head: { cols: [15, 20], top: 2 },
      variants: { gape: { art: GAPE, eyes: [] }, lie: { art: LIE, eyes: [], arms: false }, watch: { art: WATCH, eyes: [], arms: false } } },
  },
};
const coats = new Map();
function wolfIn(skin) {
  if (!coats.has(skin)) coats.set(skin, { ...WOLF, body: { ...WOLF.body, palette: { ...GRAY, ...COATS[skin] } } });
  return coats.get(skin);
}

export const BACK = 10;           // how high his back is (his pixels)
const DUST = ['#E9E2D8', '#D8CFC2'];

// He is there: at x on `ledge`, looking `face`, out of sight below the edge (`up`: standing on it already). `front`: in front of everybody.
// c: himself, gC: his run token. more(now) is drawn right after him (what he holds).
export function wolf(g, ledge, x, { face = 1, view = 'side', up = false, front = false } = {}) {
  const me = g.me, q = ledge.geom();
  if (!q) return null;
  const c = makeCompanion(wolfIn(me.chosen?.skin), Math.min(scaleOf(me), me.s));
  arrive(c, { ledge, dx: x - q.x1, rest: 'stand' });
  setShape(c, view === 'side' ? 'side' : 'normal', view, face);
  snapShape(c);
  Object.assign(c, { sink: up ? 0 : 1 });
  const gC = { me: c, duel: g.duel, get tempo() { return g.tempo; }, get n() { return isCurrent(g) ? c.gen : -1; } };
  const his = { kind: 'wolf', owner: me, alpha: 1, c, gC, more: null, ledge };
  const paint = now => {
    // (Nobody else sees to it that he goes along with the window he stands on.)
    const at = !c.moving && c.anchor && spotPoint(c, c.anchor);
    if (at) { c.x = at.x; c.y = at.y; }
    morph(c, now); drawCompanion(c, now); his.more?.(now);
  };
  if (front) his.drawFront = paint; else his.draw = paint;
  props.add(his);
  return his;
}

// Up from behind the edge: his ears, his eyes (they look about), and all of him. `far`: how far (1: he stands there).
export async function comesUp(g, his, far = 1, ms = 420) {
  const { c } = his, from = c.sink;
  await animate(ms, g, t => { c.sink = lerp(from, 1 - far, easeOut(t)); });
  if (far === 1) c.sink = 0;
}
export async function goesDown(g, his, ms = 340) {
  const { c } = his, from = c.sink;
  delete his.redraw;                               // (lying there he said that he keeps still: liesDown)
  await animate(ms, g, t => { c.sink = lerp(from, 1, t * t); });
  props.delete(his);
}

// A leap to to() (a point, read live), `high` of his pixels.
export async function leaps(g, his, to, high, ms, fn = () => {}) {
  const { c } = his, a = { x: c.x, y: c.y };
  c.moving = true;
  Object.assign(c.pose, { legs: 'walk' });
  let last = null;
  await animate(ms, g, t => {
    const b = to(), x = lerp(a.x, b.x, t), y = lerp(a.y, b.y, t) - 4 * high * c.s * t * (1 - t);
    if (last) c.rot = clamp(Math.atan2(y - last.y, Math.abs(x - last.x) + 0.01), -0.5, 0.5) * c.face * Math.min(1, 6 * t * (1 - t));
    last = { x, y };
    c.x = x; c.y = y;
    c.pose.stride = 1.1 + 0.9 * Math.sin(t * Math.PI);
    fn(t);
  });
  Object.assign(c, { rot: 0 }); Object.assign(c.pose, { legs: 'stand', stride: 0 });
  dust(c.x, c.y, c.s);
}
export const dust = (x, y, s, n = 6) => fx.burst(x, y, s, DUST, n, 7, 16, 300);

// His back, where somebody sits: right behind his shoulders.
export const backOf = c => {
  const h = BACK * c.s, off = -c.face * 3 * c.s, cos = Math.cos(c.rot), sin = Math.sin(c.rot);
  return { x: c.x + off * cos + h * sin, y: c.y - c.jump + c.bob + off * sin - h * cos };
};
// His mouth, side-on.
export const mouthOf = c => ({ x: c.x + c.face * 10 * c.s, y: c.y - c.jump - 6.5 * c.s });

// Room for him `far` of her pixels from her on `ledge`: on the side `prefer`, or the other one; 0: on neither. `half`: how much of him has to be on it.
export function sideFor(me, far, prefer = 1, half = 7) {
  const base = me.anchor && baseOf(me.anchor), q = base?.geom();
  if (!q || q.at) return 0;
  const lo = q.x1 + half * me.s, hi = (base === FLOOR ? Math.min(q.x2, castleLeft()) : q.x2) - half * me.s;
  return [prefer, -prefer].find(d => me.x + d * far * me.s >= lo && me.x + d * far * me.s <= hi) ?? 0;
}

// Glad: his tail (all of him behind the shoulders) wags, for ms.
export async function wags(g, his, ms = 700) {
  const { c } = his;
  await animate(ms, g, t => { c.rot = 0.07 * Math.sin(t * ms / 38) * Math.sin(Math.PI * t); });
  c.rot = 0;
}
export const crumbs = (me, x, y, n = 6) => {
  for (let k = 0; k < n; k++) fx.emit({ kind: 'square', x: x + rand(-2, 2) * me.s, y, vx: rand(-6, 6) * me.s, vy: rand(-8, -1) * me.s, g: 30 * me.s, life: rand(260, 460), size: rand(0.4, 0.7), color: k % 2 ? '#F4D9A0' : '#FFF9EE', fade: 0.9 });
};

// He lies down where he stands, and looks out over his paws.
export function liesDown(his) {
  const { c } = his;
  Object.assign(c.pose, { variant: 'lie', legs: 'none', eyes: 'sleep' });
  c.target = { bw: LIE[0].length, bh: LIE.length, leg: 0, view: 'side', face: c.face };
  snapShape(c);
  his.redraw = 'still';
}
// The end of his tail over somebody who leans on him (in front of everybody).
export function tailOver(his) {
  const { c } = his, rows = LIE.slice(-3), px = rows.flatMap((row, r) => [...row.slice(0, 11)].flatMap((ch, k) => (ch === '.' || (r === 0 && k > 8) ? [] : [[k - 12, r - 3, '@' + ch]])));
  const o = { kind: 'tail', owner: his.owner, alpha: 1, redraw: 'still', drawFront(now) { blit(c.face > 0 ? px : px.map(([k, r, ch]) => [-k - 1, r, ch]), Math.round(c.x), Math.round(c.y), c.s, now, c.look); } };
  props.add(o);
  return o;
}
