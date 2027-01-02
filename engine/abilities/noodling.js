// Thinking very, very hard (Clawd). A little spark turns over its head with a word beside it, and its
// body does what the word says: "Noodling..." and it's a noodle, "Percolating..." and it bubbles like a
// coffee pot, "Moonwalking...", "Levitating...", "Simmering...", "Shimmying...". Then the spark stops: it
// has it! It takes one tiny step to the side. It looks. And one tiny step back. Perfect.
//
// Now and then the thinking gets so big that it goes rainbow all over and rises off the ground, for the
// same tiny step.

import { clockNow } from '../clock.js';
import { env, may, wait, animate, clamp, rand, chance, isCurrent, easeInOut, easeOut } from '../core.js';
import { setShape, reachOf } from '../companion.js';
import { baseOf } from '../travel.js';
import { standHere } from '../acts.js';
import { props } from '../stage.js';
import { say, spoken, saying } from '../speech.js';
import { drawText, textWidth } from '../pixelfont.js';
import { blendHex } from '../color.js';
import * as fx from '../particles.js';
import { popIn } from './badge.js';
import { shove } from './weapons.js';
import { coat, spread } from './paintover.js';
import { sized, inkUnit } from './crabparts.js';
import { footing } from './footing.js';

const BACK = '#26211E', EDGE = '#4A403A', INK = '#F0936F', BRIGHT = '#FFE1D2';
const BIG = 0.18;                                    // how often it gets as big as that
const RAINBOW = ['#FF6B6B', '#FFA94D', '#FFE066', '#69DB7C', '#4DABF7', '#B197FC'];

// The spark: it opens and closes, five pixels wide.
const SPARK = ['...../...../..#../...../.....', '...../..#../.###./..#../.....', '..#../..#../#####/..#../..#..', '#.#.#/.###./#####/.###./#.#.#', '#...#/.#.#./..#../.#.#./#...#', '...../.#.#./..#../.#.#./.....']
  .map(art => art.split('/').flatMap((row, r) => [...row].flatMap((ch, c) => (ch === '#' ? [[c, r]] : []))));

// The word over its head on a dark strip: the spark turns, and a light runs along the letters. Set its
// `word` to change it (it pops again), `stopped` to hold the spark open wide, `big` for all colors, `unit` for another size
// (screen pixels a square of it has).
export function wordOver(me, word, bare = false) {
  const born = clockNow();
  const prop = { kind: 'thinkingWord', owner: me, word, since: born, stopped: false, big: false, alpha: 1, drawFront(now) {
    const b = me.bbox;
    if (!b || me.alpha <= 0) return;
    if (bare) {
      const ctx = env.ctx, s = me.s, alpha = ctx.globalAlpha, frame = prop.frame ?? 0;
      const k = frame % 1, i = Math.floor(frame) % 4;
      const from = SPARK[i + 1], to = SPARK[(i + 1) % 4 + 1];
      const x = Math.round(me.x) - 2 * s, y = Math.round(b.t) - 5 * s;
      ctx.fillStyle = '#B45D47';
      for (let r = 0; r < 5; r++) for (let c = 0; c < 5; c++) {
        const a = from.some(q => q[0] === c && q[1] === r), b = to.some(q => q[0] === c && q[1] === r);
        if (!a && !b) continue;
        ctx.globalAlpha = alpha * (a && b ? 1 : a ? 1 - k : k);
        ctx.fillRect(x + c * s, y + r * s, s, s);
      }
      ctx.globalAlpha = alpha;
      return;
    }
    const ctx = env.ctx, u = prop.unit ?? inkUnit(), text = spoken(prop.word).toUpperCase(), wide = textWidth(text);
    const w = (prop.word ? wide + 4 : 0) + 9, h = 9, k = popIn(clamp((now - prop.since) / 180, 0, 1));
    const hop = Math.round((k - 1) * 2 * u);
    // Over its head, on the screen; where there's no room over it, beside it.
    const over = b.t - (h + 4) * u >= 2, right = env.W - b.r > b.l;
    const x = Math.round(clamp(over ? (b.l + b.r) / 2 - w * u / 2 : right ? b.r + 3 * u : b.l - (w + 3) * u, 2, Math.max(2, env.W - w * u - 2)));
    const y = Math.round(clamp((over ? b.t - (h + 3) * u : b.t) - hop, 2, Math.max(2, env.H - h * u - 2)));
    const box = (c, r, cw, ch, fill) => { ctx.fillStyle = fill; ctx.fillRect(x + c * u, y + r * u, cw * u, ch * u); };
    box(1, 0, w - 2, h, EDGE); box(0, 1, w, h - 2, EDGE); box(2, 1, w - 4, h - 2, BACK); box(1, 2, w - 2, h - 4, BACK);
    const at = Math.floor(now / 60), colorAt = i => (prop.big ? RAINBOW[(((i - at) % 6) + 6) % 6] : INK);
    for (const [c, r] of SPARK[prop.stopped ? 3 : Math.floor((now - born) / 130) % SPARK.length]) box(2 + c, 2 + r, 1, 1, prop.stopped ? BRIGHT : colorAt(c));
    if (!prop.word) return;
    // Letter by letter, so the light can run along them.
    const shine = ((now - prop.since) / 45) % (text.length + 14) - 4;
    let c = 9;
    [...text].forEach((ch, i) => {
      const near = Math.max(0, 1 - Math.abs(i - shine) / 2.5);
      drawText(ctx, ch, x + c * u, y + 2 * u, u, blendHex(colorAt(Math.floor(i / 2)), BRIGHT, prop.big ? 0 : near));
      c += textWidth(ch + 'I') - textWidth('I');
    });
  } };
  props.add(prop);
  prop.say = next => { prop.word = next; prop.since = clockNow(); };
  return prop;
}

// ---------- what its body does ----------
const top = me => me.y - me.jump + me.bob - (me.shape.bh + me.shape.leg) * me.s;
const steam = (me, side, much = 1) => fx.emit({ kind: 'square', x: me.x + side * (me.shape.bw / 2 - 1) * me.s, y: top(me) - me.s, vx: side * rand(1, 4) * me.s, vy: -rand(7, 12) * me.s * much,
  life: rand(500, 800), size: rand(0.7, 1.1), color: '#F4EFE8', shrink: true, fade: 0.8 });

// A noodle: long and thin it sways about, and slowly it slumps into a flat one.
async function noodle(g) {
  const me = g.me, p = me.pose, q = me.anchor && baseOf(me.anchor).geom();
  const long = q ? clamp(Math.floor(2 * Math.min(me.x - q.x1, q.x2 - me.x) / me.s) - 4, 12, 26) : 12;   // no longer than there's room
  p.eyes = 'center';
  sized(me, 7, 15, 1);
  await animate(1500, g, t => { me.rot = 0.2 * Math.sin(t * Math.PI * 4) * Math.min(1, t * 4); });
  me.rot = 0;
  sized(me, long, 2, 1);
  p.legs = 'spread';
  await animate(1250, g, t => { if (t > 0.5) me.target.bw = long - 1 + Math.round(Math.sin(t * 26)); p.eyes = t > 0.78 ? 'left' : t > 0.56 ? 'right' : 'center'; });
}

// A coffee pot: up and down it goes, and at every blub a bubble comes out of it.
async function percolate(g) {
  const me = g.me, p = me.pose, own = me.look.color('@^body', 0, 0, clockNow());
  p.eyes = 'up';
  for (let i = 0; i < 6; i++) {
    const s = me.s, side = [-3, 2, 0, 4, -4, 1][i];
    sized(me, 11, 6, 1);
    await wait(160, g);
    for (const [color, size, dx] of [[own, 1.6, 0], ['#FFFFFF', 0.6, 0.4]]) fx.emit({ kind: 'square', x: me.x + (side + dx) * s, y: top(me) - (1 + dx) * s, vx: side * 0.5 * s, vy: -17 * s, g: 15 * s, life: 800, size, color, fade: 1 });
    if (i % 2) steam(me, i % 4 === 1 ? 1 : -1);
    sized(me, 13, 4, 1);
    await wait(160, g);
  }
}

// It walks one way and glides the other, there and back.
async function moonwalk(g) {
  const me = g.me, p = me.pose, s = me.s, q = me.anchor && baseOf(me.anchor).geom(), edge = (reachOf(me) + 1) * s;
  const left = q ? me.x - q.x1 - edge : 0, right = q ? q.x2 - me.x - edge : 0, way = right > left ? 1 : -1, far = clamp(Math.max(left, right), 0, 9 * s);
  p.eyes = 'closed'; p.glasses = true;
  for (const dir of [way, -way]) {
    sized(me, 9, 4, 1, { view: 'side', face: -dir });
    await wait(220, g);
    await shove(g, me.x + dir * far, 950, t => t, t => { p.legs = Math.floor(t * 8) % 2 ? 'walkA' : 'walkB'; });
    p.legs = 'stand';
  }
  p.glasses = false;
}

// Up it floats with its eyes shut, legs tucked in, and comes down softly.
async function levitate(g) {
  const me = g.me, p = me.pose, s = me.s;
  p.eyes = 'closed'; p.armL = p.armR = 'up';
  await wait(260, g);
  p.legs = 'none';
  sized(me, 12, 4, 0);
  await animate(2000, g, t => {
    const up = Math.min(1, t / 0.3, (1 - t) / 0.16);
    me.jump = Math.round(easeInOut(clamp(up, 0, 1)) * 7 + Math.sin(t * 15) * 0.8 * Math.min(1, up)) * s;
    if (chance(0.12)) fx.emit({ kind: 'square', x: me.x + rand(-6, 6) * s, y: me.y - rand(0, 2) * s, vy: -6 * s, life: 700, size: 0.5, color: INK, fade: 0.8 });
  });
  me.jump = 0;
}

// It gets hot: red from the bottom up to its ears, trembling, steam on both sides. Then it lets it all out.
async function simmer(g) {
  const me = g.me, p = me.pose, s = me.s;
  p.eyes = 'wide';
  let puffs = 0;
  await animate(1500, g, t => {
    me.tint = color => blendHex(color, '#E8261C', 0.62 * easeOut(t));
    me.rot = t > 0.3 ? 0.035 * Math.sin(t * 95) * t : 0;
    if (t * 9 > puffs) { puffs++; steam(me, puffs % 2 ? 1 : -1, 0.6 + t); }
  });
  me.rot = 0;
  sized(me, 13, 3, 1);
  p.eyes = 'closed';
  for (let i = 0; i < 12; i++) steam(me, i % 2 ? 1 : -1, 1.6);
  await animate(500, g, t => { me.tint = color => blendHex(color, '#E8261C', 0.62 * (1 - t)); });
  me.tint = null;
}

// Its claws up, it shakes from side to side.
async function shimmy(g) {
  const me = g.me, p = me.pose, s = me.s, own = footing(me);
  p.eyes = 'closed';
  await animate(1700, g, t => {
    const beat = Math.floor(t * 12);
    own.by(Math.round(Math.sin(t * Math.PI * 12) * 1.4) * s);
    p.armL = beat % 4 < 2 ? 'up' : 'side'; p.armR = beat % 4 < 2 ? 'side' : 'up';
    p.legs = beat % 2 ? 'walkA' : 'walkB';
  });
  own.by(0);
}

export const WORDS = [
  [saying('Noodling...'), noodle], [saying('Percolating...'), percolate], [saying('Moonwalking...'), moonwalk],
  [saying('Levitating...'), levitate], [saying('Simmering...'), simmer], [saying('Shimmying...'), shimmy],
];
const plain = me => { Object.assign(me.pose, { eyes: 'center', legs: 'stand', armL: 'side', armR: 'side', glasses: false }); me.rot = me.jump = me.bob = 0; me.tint = null; setShape(me, 'normal', 'front'); };

// The biggest thought there is: all colors, and off the ground.
async function allColors(g, word) {
  const me = g.me, p = me.pose, s = me.s, paint = coat(me, 'rainbow', 5200);
  word.big = true;
  word.say(saying('Thinking so hard...'));
  p.eyes = 'closed'; p.armL = p.armR = 'head';
  await spread(700, g, me, paint);
  await animate(2600, g, t => {
    me.jump = Math.round(easeInOut(clamp(Math.min(t / 0.6, (1 - t) / 0.1), 0, 1)) * 11) * s;
    me.rot = 0.05 * Math.sin(t * 60) * t;
    if (chance(0.3)) { const a = rand(0, Math.PI * 2); fx.star(me.x + Math.cos(a) * 11 * s, me.y - me.jump - 3 * s + Math.sin(a) * 7 * s, 420, { color: RAINBOW[Math.floor(rand(0, 6))] }); }
  });
  me.rot = me.jump = 0;
  fx.puff(me.x, me.y, s);
}

export async function thinking(g, { words = [...WORDS].sort(() => Math.random() - 0.5).slice(0, 3), big = chance(BIG) } = {}) {
  const me = g.me, p = me.pose;
  standHere(me);
  setShape(me, 'normal', 'front');
  if (big) words = words.slice(0, 1);
  const word = wordOver(me, words[0][0]);
  try {
    p.eyes = 'up';
    await wait(500, g);
    for (const [i, [text, act]] of words.entries()) {
      if (i) word.say(text);
      await act(g);
      plain(me);
      await wait(320, g);
    }
    if (big) { await allColors(g, word); plain(me); }
    // It has it!
    word.big = false; word.stopped = true; word.say('');
    p.eyes = 'wide'; p.armL = p.armR = 'up';
    sized(me, 10, 5, 2);
    await wait(620, g);
    p.armL = p.armR = 'side';
    setShape(me, 'normal', 'front');
    p.eyes = 'center';
    await wait(260, g);
    props.delete(word);
    // One tiny step to the side. Hm. And one back.
    const s = me.s, q = me.anchor && baseOf(me.anchor).geom(), dir = q && me.x + s > q.x2 - (reachOf(me) + 1) * s ? -1 : 1;
    const step = async way => {
      p.legs = 'walkA';
      await shove(g, me.x + way * s, 130, easeOut, t => { me.jump = Math.round(Math.sin(t * Math.PI)) * s; });
      me.jump = 0; p.legs = 'stand';
    };
    await step(dir);
    await wait(300, g);
    for (const [eyes, ms] of [['down', 460], ['left', 340], ['right', 340], ['center', 260]]) { p.eyes = eyes; await wait(ms, g); }
    await step(-dir);
    await wait(240, g);
    p.eyes = 'closed';
    fx.star(me.x + 7 * s, me.y - 6 * s, 520, { color: '#FFD25A' });
    await say(g, 'Perfect.', 750);
  } finally {
    props.delete(word);
    me.tint = null;                                          // (whoever takes it away: nothing else would cool it down)
    if (isCurrent(g)) { plain(me); me.moving = false; }
  }
}

// It settles into a thinking pose, watches a turning spark, and nods.
async function quiet(g) {
  const me = g.me, p = me.pose;
  standHere(me);
  const eyes = p.eyes;
  if (!me.anchor) return;
  const spark = wordOver(me, '', true);
  spark.alpha = 0;
  try {
    setShape(me, 'normal', 'front');
    p.eyes = 'up';
    sized(me, 13, 3, 1);
    await animate(900, g, t => { spark.alpha = easeInOut(t); });
    await animate(4800, g, t => { spark.frame = 5 * t; });
    await animate(900, g, t => { spark.alpha = 1 - easeInOut(t); });
    p.eyes = 'closed';
    sized(me, 13, 2, 1);
    await wait(650, g);
    setShape(me, 'normal', 'front');
    await wait(700, g);
  } finally {
    props.delete(spark);
    p.eyes = eyes;
    setShape(me, 'normal', 'front');
  }
}

export default {
  label: 'Thinks hard',
  size: 'small',
  idle: g => may(g, 'medium') ? thinking(g) : quiet(g),
};
