// Parts for Binny's moves: what turns up in a basket that can't throw anything away, itself crumpled up into a ball,
// and how it spins. Not an ability itself.

import { env, animate, wait, lerp } from '../core.js';
import { pointOf } from '../companion.js';
import { props } from '../stage.js';
import { blit, mirror, sprite } from '../pixels.js';
import * as fx from '../particles.js';

const tags = Object.fromEntries([...'RrIBHbG'].map(k => [k, '@' + k]));
const PALE = { W: '#FFFFFF', k: '#20292D' };
const from = (art, legend) => { const rows = art.trim().split('\n'); return sprite(art, legend, -Math.floor(rows[0].length / 2), -rows.length); };

// Binny crumpled up, eyes and all. (0, 0) is the middle under it, as for everything here.
export const BALL = from(`
..HBb..
.BWkBBb
HGWkWkB
BGGBWkG
bBBHBGb
.bbBbb.
`, { ...tags, ...PALE });
const BIRD = { N: '#7C8DA6', n: '#64748C', d: '#4C5A70', w: '#E8EDF3', y: '#E9B53A', o: '#C98A24', p: '#D9C9A0', ...PALE };
export const DODO = {
  up: from(`
.........NNN...
........NNNNN..
........NkWNppp
........NNNpppp
.........NNyyop
..ww....NNN.yo.
.wwwN..NNNN....
wwwNNNNNNNN....
.wNNnnNNNNN....
..NnwwnNNNN....
..NNnnNNNNd....
...NNNNNNd.....
....dNNdd......
.....y..y......
.....y..y......
....yy.yy......
`, BIRD),
  down: from(`
...............
...............
.........NNN...
........NNNNN..
.......NNkWNN..
.......NNNNppp.
..ww....NNyyppp
.wwwN..NNNNNyop
wwwNNNNNNNN..o.
.wNNnnNNNNN....
..NnwwnNNNN....
..NNnnNNNNd....
...NNNNNNd.....
....dNNdd......
.....y..y......
....yy.yy......
`, BIRD),
};
export const SOCK = from(`
.tts...
.sst...
.tts...
.sstt..
.tttsst
..sttts
`, { s: '#E0473F', t: '#FFC93C' });
// A pink note, crumpled up: folds rather than dots.
export const NOTE = from(`
...LL.p
.LLLPPp
LLPPpPd
.PPpPPd
PPpPPdd
.pdd.d.
`, { L: '#FFD3E2', P: '#FF9CBF', p: '#EE77A3', d: '#C9557F' });
export const NOTE_BITS = ['#FFD3E2', '#FF9CBF', '#EE77A3'];
export const CROWN = from(`
y...y...y
yy.yyy.yy
yyyyyyyyy
yeyyeyyey
ooooooooo
`, { y: '#FFD23F', e: '#FFF3B0', o: '#E09A1F' });
const bloom = art => from(art, { F: '#FF6FA5', f: '#FFB3CF', e: '#FFE27A', c: '#3EB6F2', v: '#A8E0FA', s: '#E0473F', E: '#3E8E4F', V: '#B58CF0', u: '#8F62DC', y: '#FFC93C', b: '#8A5A2B' });
export const FLOWERS = [`
.yy.yy.
.yybyy.
..bbb..
.yybyy.
.yy.yy.
...E...
...E.E.
...EE..
...E...
...E...
`, `
.c.c.c.
.ccccc.
.cvccc.
..ccc..
...E...
...E...
.E.E...
..EE...
...E...
...E...
`, `
..F.F..
.FFfFF.
..fef..
.FFfFF.
..F.F..
...E...
...E.E.
...EE..
...E...
...E...
`, `
..VVV..
.VuVVV.
.VVuVV.
..VVV..
...E...
.E.E...
..EE...
...E...
...E...
...E...
`].map(bloom);
const MOTH = { u: '#FF9B2E', v: '#FFD23F', k: '#5A3A1C' };
const WINGS = [from(`
uu.uu
uvkvu
.uku.
uu.uu
`, MOTH), from(`
.u.u.
.vkv.
.uku.
.u.u.
`, MOTH)];

// One of the drawings above as a prop at x, y: `px` which, `dir` the way it faces, `turn` radians about its middle.
// `front`: in front of everybody, or behind them (seen through a see-through one); it.front changes that.
export function thing(me, px, x, y, { front = true, owner = me, at = null } = {}) {
  const draw = now => {
    const ctx = env.ctx, s = at ? me.s : it.s, q = at?.() ?? it, half = it.turn ? Math.max(...it.px.map(([, r]) => -r)) / 2 * s : 0;
    ctx.save();
    it.clip?.(ctx);
    ctx.translate(Math.round(q.x), Math.round(q.y));
    if (it.turn) { ctx.translate(0, -half); ctx.rotate(it.turn); ctx.translate(0, half); }
    blit(it.dir < 0 ? mirror(it.px) : it.px, 0, 0, s, now, me.look);
    ctx.restore();
  };
  const it = { kind: 'binthing', owner, px, x, y, s: me.s, dir: 1, turn: 0, alpha: 1, clip: null, front, draw: now => { if (!it.front) draw(now); }, drawFront: now => { if (it.front) draw(now); } };
  props.add(it);
  return it;
}
export const butterfly = now => WINGS[Math.floor(now / 120) % 2];

// Thrown from where it is to `to()` in an arc, `high` squares up, turning `turns` times on the way.
export async function toss(g, it, to, ms, high, turns = 0) {
  const x0 = it.x, y0 = it.y, s = g.me.s, t0 = it.turn;
  await animate(ms, g, t => {
    const end = to();
    it.x = lerp(x0, end.x, t); it.y = lerp(y0, end.y, t) - 4 * high * s * t * (1 - t);
    it.turn = t0 + turns * 2 * Math.PI * t;
  });
  it.turn = 0;
}

// Its opening: the middle of its rim on screen, and a clip for what is in it: nothing shows below the rim but what's
// inside its sides.
export const rim = me => { const p = pointOf(me, [5.5, 2]); return { x: p.x, y: p.y + me.s / 2 }; };
export function inside(me) {
  return ctx => {
    const q = rim(me), s = me.s, art = me.design.body.art;
    ctx.beginPath();
    ctx.rect(q.x - 60 * s, q.y - 80 * s, 120 * s, 80 * s);
    ctx.rect(q.x - 4 * s, q.y, 8 * s, (art.length - 3) * s);
    ctx.clip();
  };
}

// ---------- how it spins ----------
// Its weave in the rows it is in: the squares between two strands (letter "B" in its drawing) lie one further along
// in each row, every third one.
const WEAVE = [{ row: 7, from: 1, to: 9, gap: 0 }, { row: 8, from: 2, to: 8, gap: 2 }, { row: 9, from: 2, to: 8, gap: 1 }];
const SQUARES = 36;                // how far it spins, in squares of its weave
// The weave runs round it, as on a basket that spins where it stands. Live: at (how far it has come, in squares).
export function spinProp(me) {
  const spin = { kind: 'spin', owner: me, at: 0, drawFront(now) {
    const ctx = env.ctx, s = me.s, o = pointOf(me, [0, 0]), X = Math.round(o.x - s / 2), Y = Math.round(o.y - s / 2), step = Math.floor(spin.at);
    for (const { row, from, to, gap } of WEAVE) for (let c = from; c <= to; c++) {
      if ((c + step) % 3 === gap) continue;
      ctx.fillStyle = me.look.color('@G', c, row, now);
      ctx.fillRect(X + c * s, Y + row * s, s, s);
    }
  } };
  props.add(spin);
  me.pose.swap = { G: 'B' };
  return spin;
}
// It spins, faster and faster, and there's a ping.
export async function remakes(g, ms = 1700) {
  const me = g.me, spin = spinProp(me);
  try {
    await animate(ms, g, t => { spin.at = SQUARES * t * t; me.rot = 0.05 * Math.sin(t * 40) * t; });
  } finally {
    props.delete(spin);
    me.pose.swap = null; me.rot = 0;
  }
  const q = rim(me);
  fx.star(q.x, q.y - 5 * me.s, 500);
  await wait(120, g);
}
