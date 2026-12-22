// Parts for Binny's moves: what turns up in a bin that can't throw anything away, itself crumpled up into a ball of
// paper, and the green arrows running round. Not an ability itself.

import { env, animate, wait, lerp } from '../core.js';
import { pointOf } from '../companion.js';
import { props } from '../stage.js';
import { blit, mirror, sprite } from '../pixels.js';
import * as fx from '../particles.js';

const tags = Object.fromEntries([...'RrIBHbGg'].map(k => [k, '@' + k]));
const PALE = { W: '#FFFFFF', k: '#20292D' };
const from = (art, legend) => { const rows = art.trim().split('\n'); return sprite(art, legend, -Math.floor(rows[0].length / 2), -rows.length); };

// Binny crumpled up, eyes and all. (0, 0) is the middle under it, as for everything here.
export const BALL = from(`
..HBb..
.BWkBBb
HGWkWkB
BGGBWkg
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
export function thing(me, px, x, y, { front = true, owner = me } = {}) {
  const draw = now => {
    const ctx = env.ctx, s = it.s, half = it.turn ? Math.max(...it.px.map(([, r]) => -r)) / 2 * s : 0;
    ctx.save();
    it.clip?.(ctx);
    ctx.translate(Math.round(it.x), Math.round(it.y));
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
export const rim = me => { const p = pointOf(me, [5.5, 1]); return { x: p.x, y: p.y + me.s / 2 }; };
export function inside(me) {
  return ctx => {
    const q = rim(me), s = me.s, art = me.design.body.art;
    ctx.beginPath();
    ctx.rect(q.x - 60 * s, q.y - 80 * s, 120 * s, 80 * s);
    ctx.rect(q.x - 4 * s, q.y, 8 * s, (art.length - 3) * s);
    ctx.clip();
  };
}

// ---------- the arrows ----------
// The way they run: once round the front of it, square by square.
const TRACK = [[4, 7], [5, 7], [6, 7], [7, 7], [8, 8], [8, 9], [8, 10], [8, 11], [7, 12], [6, 12], [5, 12], [4, 12], [3, 11], [3, 10], [3, 9], [3, 8]];
const LONG = 4;
// The arrows of its drawing go out, and three run round in their place, one after the other. Live: at (how far they
// are, in rounds).
export function arrowsProp(me) {
  const run = { kind: 'arrows', owner: me, at: 0, drawFront(now) {
    const ctx = env.ctx, s = me.s, o = pointOf(me, [0, 0]), X = Math.round(o.x - s / 2), Y = Math.round(o.y - s / 2), n = TRACK.length, lead = Math.floor(run.at * n);
    for (let a = 0; a < 3; a++) for (let k = 0; k < LONG; k++) {
      const [c, r] = TRACK[(((lead + Math.round(a * n / 3) - k) % n) + n) % n];
      ctx.fillStyle = me.look.color(k < 3 ? '@G' : '@g', c, r, now);
      ctx.fillRect(X + c * s, Y + r * s, s, s);
    }
  } };
  props.add(run);
  me.pose.swap = { G: 'B', g: 'B' };
  return run;
}
// They run, faster and faster, and there's a ping.
export async function recycles(g, ms = 1700) {
  const me = g.me, run = arrowsProp(me);
  try {
    await animate(ms, g, t => { run.at = 5.5 * t * t; me.rot = 0.05 * Math.sin(t * 40) * t; });
  } finally {
    props.delete(run);
    me.pose.swap = null; me.rot = 0;
  }
  const q = rim(me);
  fx.star(q.x, q.y - 5 * me.s, 500);
  await wait(120, g);
}
