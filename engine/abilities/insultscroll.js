// Ratatoskr's post: his words, his paper, and how he stands to read it out. Not an ability itself:
// his moves use it (insultpost.js, worldtree.js, poisonpen.js, grawlix.js).
//
// The insults are nonsense on purpose: rude in tone, harmless in what they say, and short, so they
// fit a bubble in every language.

import { pick } from '../core.js';
import { props } from '../stage.js';
import { blit } from '../pixels.js';
import { saying } from '../speech.js';
import { cellPoint } from './heads.js';
import { turnTo } from './jump.js';

export const RUDE = [
  saying('You smell like old cheese!'),
  saying('You dance like a wardrobe!'),
  saying('You snore like a tuba!'),
  saying('You sing like a rusty door!'),
  saying('You run like a teapot!'),
  saying('Even moss is faster!'),
  saying('Your socks are boring!'),
  saying('You soggy biscuit!'),
];
// The rudest he has: so silly that whoever gets one can only laugh.
export const RUDEST = [
  saying('You wobbly pudding!'),
  saying('You turnip in a hat!'),
  saying('You pickled potato!'),
];

// One he hasn't used just now.
export function insult(me, list = RUDE) {
  const words = pick(list.filter(w => w !== me.lastInsult));
  me.lastInsult = words;
  return words;
}

// Side-on toward dir at once in one of his side looks ("up": on his hind legs, "upshout": his mouth
// wide open, "leap": stretched out), at the size it's drawn.
export function lookAs(me, name, dir = me.face) {
  const art = me.design.body.side?.variants?.[name]?.art;
  if (!art) { turnTo(me, dir); return; }
  me.pose.variant = name;
  me.view = 'side'; me.face = dir;
  me.shape = { bw: art[0].length, bh: art.length, leg: me.shapes.side.leg };
  me.target = { ...me.shape, view: 'side', face: dir };
}
// Back in his plain drawing at once, side-on toward dir or (0) facing you.
export function asDrawn(me, dir = 0) {
  me.pose.variant = null;
  turnTo(me, dir);
}

const PAWS = [8.5, 7];               // where his paws hold the paper, on his hind legs
const W = 7;                         // how wide his paper is
const WORDS = ['kk.kkk', 'kkkk.k', 'k.kkkk', 'kkk.k.'];   // what's on it: a scrawl, every other row

// His paper, held out in front of him: `rows` of it are unrolled, the first `ink` (0..1) of what
// fits on it written. While it's out, his rolled-up note is put away. close() takes it away again.
export function openScroll(me, { rows = 0, ink = 1 } = {}) {
  const scroll = { kind: 'insultscroll', owner: me, rows, ink, lift: 0, drawFront(now) {
    if (scroll.rows < 0.5 || me.alpha <= 0) return;
    const at = cellPoint(me, PAWS), n = Math.round(scroll.rows), px = [], x0 = me.face > 0 ? 0 : -W;
    for (let r = 0; r < n; r++) for (let c = 0; c < W; c++) {
      const written = r % 2 && r - 1 + c / W < scroll.ink * n && WORDS[(r >> 1) % WORDS.length][c - 1] === 'k';
      px.push([x0 + c, r + 1, written ? '#6A4A2C' : c === W - 1 ? '@v' : '@V']);
    }
    for (let c = -1; c <= W; c++) {                                 // rolled up at both ends
      const end = c < 0 || c === W;
      px.push([x0 + c, 0, end ? '@q' : '@V'], [x0 + c, n + 1, end ? '@q' : '@v']);
    }
    blit(px, Math.round(at.x), Math.round(at.y - scroll.lift * me.s), me.s, now, me.look);
  } };
  me.pose.grip = 'none';
  props.add(scroll);
  scroll.close = () => { props.delete(scroll); if (me.pose.grip === 'none') me.pose.grip = null; };
  return scroll;
}
