// Spelling a word with friends (Glyph): now and then it gets friends nearby to stand in a row beside
// it, and a letter pops up over each one's head, typed one after another, until together they spell
// a little word ("Hi", "Yay", "Wow", "Love"...) and Glyph, at its end, turns into the "!" (a heart,
// for love). Everyone hops, and the letters flash and pop away. With nobody about it types the word
// out in the air over its head. The words come in the language in use (where the pixel font can't
// write it, in English), and a word is picked that has as many letters as there are friends.
//
// The friends need the host's hooks.playWith (runtime/index.js), and only what every companion has
// (walking, a hop, where its head is). spell() is the word itself, with every run token (its own
// first), for the gallery.

import { clockNow } from '../clock.js';
import { wait, chance, pick, rand, isCurrent } from '../core.js';
import { cast, fits, pulse } from '../companion.js';
import { travelTo, baseOf } from '../travel.js';
import { FLOOR, castleLeft } from '../world.js';
import { hooks, standHere, happyHop } from '../acts.js';
import { gatherings } from '../activity.js';
import { spoken, saying } from '../speech.js';
import { props } from '../stage.js';
import * as fx from '../particles.js';
import { turn } from './bounce.js';
import { free } from './company.js';
import { flipTo, setLetter, tileProp, typeTile, overHead } from './glyphlooks.js';

const WORDS = [saying('Hi'), saying('Ok'), saying('Yay'), saying('Wow'), saying('Hey'), saying('Fun'), saying('Cool'), saying('Love'), saying('Hugs')];
const LOVE = 'Love';             // the word it ends with a heart
const MOST = 4;                  // friends in a row at most
const NEAR = 110;                // friends this close (its pixels) come over
const GAP = 3;                   // its pixels between two in the row
const AGAIN = 3 * 60000;         // with friends at most once in this long (ms), at normal activity

// A word's letters in the language in use (spaces and marks left out).
const lettersOf = word => [...spoken(word).toUpperCase()].filter(ch => /\p{L}/u.test(ch));
const halfOf = o => (o.shapes.normal.bw / 2) * o.s;

// Where the row goes on its surface: the friends' middles, left to right, ending beside it (and
// where it stands itself, moved over if there's no room to its left). Null when they don't fit.
function rowFor(me, friends) {
  const base = baseOf(me.anchor), q = base.geom(), s = me.s;
  if (!q) return null;
  const lo = q.x1 + 4 * s, hi = (base === FLOOR ? castleLeft() : q.x2) - 4 * s;
  const widths = friends.map(o => 2 * halfOf(o));
  const row = widths.reduce((sum, w) => sum + w + GAP * s, 0);
  const at = Math.max(me.x, lo + row + halfOf(me));
  if (at + halfOf(me) > hi) return null;
  const xs = [];
  let x = at - halfOf(me) - GAP * s;
  for (let i = friends.length - 1; i >= 0; i--) { xs[i] = x - widths[i] / 2; x -= widths[i] + GAP * s; }
  return { base, at, xs };
}

// The word with friends (their run tokens after its own; none: it spells it alone in the air).
export async function spell([g, ...gFs], word = null) {
  const me = g.me, s = me.s;
  standHere(me);
  if (!me.anchor) return;
  const friends = gFs.map(gf => gf.me);
  word = word || pick(WORDS.filter(w => lettersOf(w).length === (friends.length || lettersOf(w).length)));
  if (!word) return;
  const letters = lettersOf(word);
  // Friends in the order they stand, left to right, so nobody walks through another.
  const order = gFs.map((gf, i) => i).sort((a, b) => friends[a].x - friends[b].x);
  const row = friends.length ? rowFor(me, order.map(i => friends[i])) : null;
  if (friends.length && !row) return;
  const tiles = [];
  try {
    if (row && Math.abs(row.at - me.x) > s) await travelTo({ ledge: row.base, dx: row.at - row.base.geom().x1, rest: 'stand' }, g, 'walk');
    if (row && (!me.anchor || baseOf(me.anchor) !== row.base || !row.base.geom())) return;   // (its window went away under it)
    turn(me, 0);
    // Over they come, into the row.
    if (row) {
      me.pose.eyes = 'left';
      await Promise.allSettled(order.map((i, k) => travelTo({ ledge: row.base, dx: row.xs[k] - row.base.geom().x1, rest: 'stand' }, gFs[i], 'walk')));
      for (const gf of gFs) if (isCurrent(gf)) gf.me.pose.eyes = 'right';
      await wait(300, g);
    }
    // Who stands where: a friend in the row, or (alone, or one that didn't get there) a place in the air.
    // Alone, the word goes in the air over its head. (A word longer than the row, after the language
    // changed, goes on in the air after the row.)
    const there = gf => isCurrent(gf) && gf.me.anchor && row && baseOf(gf.me.anchor) === row.base;
    const inRow = row ? row.xs.length : 0, AIR = 10 * s, n = letters.length, up = (me.shapes.normal.bh + 4) * s;
    const holders = letters.map((ch, k) => {
      const gf = k < inRow ? gFs[order[k]] : null;
      const slot = k < inRow ? row.xs[k] : row ? row.xs[inRow - 1] + (k - inRow + 1) * AIR : me.x + (k - (n - 1) / 2) * AIR;
      return { gf, at: () => (gf && there(gf) ? overHead(gf.me, 2) : { x: slot, y: me.y - up }) };
    });
    // The letters, typed one after another, each holder looking up at its own.
    me.pose.eyes = row ? 'left' : 'up';
    for (let k = 0; k < letters.length; k++) {
      const h = holders[k], tile = tileProp(me, letters[k], h.at);
      tiles.push(tile);
      if (h.gf && there(h.gf)) { h.gf.me.pose.eyes = 'up'; pulse(h.gf.me, 'squash'); }
      await typeTile(g, tile);
      await wait(rand(180, 260), g);
    }
    // And it's the end of the word: "!" (a heart for love).
    await wait(250, g);
    await flipTo(g, word === LOVE ? '♥' : '!');
    me.pose.eyes = 'center';
    await wait(500, g);
    // Everyone hops; the letters flash and pop away.
    for (const t of tiles) t.glow = 1;
    const hoppers = holders.filter(h => h.gf && there(h.gf)).map(h => h.gf);
    for (const gf of hoppers) gf.me.pose.eyes = 'closed';
    await Promise.allSettled([g, ...hoppers].map(gx => happyHop(gx, 2)));
    tiles.forEach((t, k) => {
      const q = holders[k].at();
      fx.burst(q.x, q.y - 4 * s, s, ['#FFFFFF', '#FFE38A'], 5, 6, 0, 260);
      props.delete(t);
    });
    tiles.length = 0;
    if (word === LOVE) for (const o of [me, ...hoppers.filter(isCurrent).map(gf => gf.me)]) if (o.bbox) fx.heart(o.x, o.bbox.t - 2 * o.s, o.s);
    await wait(300, g);
    await flipTo(g, 'A');
  } finally {
    for (const t of tiles) props.delete(t);
    setLetter(me, 'A');
    me.pose.eyes = 'center';
    for (const gf of gFs) if (isCurrent(gf)) gf.me.pose.eyes = 'center';
  }
}

// Friends that could spell with it: free, close, and able to stand on its surface.
function friendsFor(me) {
  const base = baseOf(me.anchor), close = o => Math.hypot(o.x - me.x, o.y - me.y) < NEAR * me.s;
  return cast.filter(o => free(me, o) && close(o) && fits(o, base))
    .sort((a, b) => (baseOf(a.anchor) === base ? 0 : 1) - (baseOf(b.anchor) === base ? 0 : 1) || Math.abs(a.x - me.x) - Math.abs(b.x - me.x))
    .slice(0, MOST);
}

export default {
  label: 'Spells words with friends',
  async idle(g) {
    const me = g.me;
    standHere(me);
    if (!me.anchor) return;
    // Friends only now and then (less often, or never, as the screen's pace for getting together
    // says); asked to (a Show me), whenever some are about.
    const due = !me.idle || clockNow() - (me.spelledAt ?? -Infinity) > AGAIN * gatherings().wait;
    const near = due && chance(me.idle ? 0.6 : 1) ? friendsFor(me) : [];
    // A word with as many letters as there are friends (or fewer friends for a shorter word), that fits in a row.
    for (let n = near.length; n >= 2; n--) {
      const words = WORDS.filter(w => lettersOf(w).length === n);
      const friends = near.slice(0, n);
      if (!words.length || !rowFor(me, friends)) continue;
      const word = pick(words);
      if (hooks.playWith?.(me, friends, gs => spell(gs, word))) { me.spelledAt = clockNow(); return; }   // together from here
      break;
    }
    await spell([g]);
  },
};
