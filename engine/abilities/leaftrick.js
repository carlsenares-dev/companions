// The leaf trick (the Kitsune). In the old stories a fox puts a leaf on its head to take another
// shape, and this one loves to play it on a friend: it trots over with a sly look, a leaf flutters
// down onto its head, it hops, and in a puff of smoke there are two of the friend side by side. The
// friend looks at its double, and back, and again ("?"); the double grins, but behind it the
// kitsune's tails stick out and swish, and give it away. Pop: smoke, it's itself again, the leaf
// flutters off and it giggles, eyes shut. Alone, it turns into a little round bush instead and
// holds very still, but its tails poke out behind it and twitch, and its eyes peek out of the leaves.
//
// The copy is drawn by drawCopy (superposition.js) where the kitsune stands, while the kitsune shows
// only its tails (its looks "tails", "tailsL" and "tailsR": no body, the tails as they swish).

import { clockNow } from '../clock.js';
import { env, wait, animate, pick } from '../core.js';
import { cast, setShape, pulse } from '../companion.js';
import { hooks, standHere, happyHop } from '../acts.js';
import { gatherings } from '../activity.js';
import { props } from '../stage.js';
import { blit } from '../pixels.js';
import { say } from '../speech.js';
import { free } from './company.js';
import { canMeet, comeBeside } from './gatherflowers.js';
import { drawCopy } from './superposition.js';
import { smoke } from './shapeshift.js';
import { hatBack, hatOff } from './hatoff.js';
import { headTop } from './ontop.js';
import { drawTurned } from './weapons.js';

const AGAIN = 3 * 60000;         // on its own, at most one trick on a friend in this long (ms), at normal activity

// The leaf, its stem's foot at (0, 0).
const LEAF = ['..gG', '.gGG.', 'gGGg.', 'gGg..', '.s...'];
export const LEAF_COLORS = { G: '#8BCB6E', g: '#55A04E', s: '#8A6440' };
export const leafPx = () => LEAF.flatMap((row, r) => [...row].flatMap((ch, c) => (ch === '.' ? [] : [[c - 1, r - LEAF.length + 1, LEAF_COLORS[ch]]])));

// The bush it turns into alone, its bottom middle at (0, 0); e: its eyes, when they peek out.
const BUSH = [
  '.....hhBBh.....',
  '...hBBBBBBBb...',
  '..hBBBhBBBBBb..',
  '.hBBBBBBBBhBBb.',
  '.BBBhBBBBBBBBb.',
  'hBBBBBBBbBBBBBb',
  'BBBBBBBBBBBhBBb',
  'BBhBBBBBBBBBBBb',
  'bBBBBBBbBBBBBbb',
  '.bBBBBBBBBBBbb.',
  '..bbbbbbbbbbb..',
];
const BUSH_COLORS = { h: '#9BD884', B: '#64B25C', b: '#3F8945' };
const EYES = [[5, 5], [9, 5]];

// The leaf as a prop: on its head (following it) or fluttering about on its own.
function leafProp(me) {
  const leaf = { kind: 'leaf', owner: me, x: me.x, y: me.y, angle: 0, alpha: 0, on: false, drawFront(now) {
    if (leaf.alpha <= 0) return;
    if (leaf.on) { const h = headTop(me); leaf.x = h.x; leaf.y = h.y; }
    const ctx = env.ctx, a = ctx.globalAlpha;
    ctx.globalAlpha = a * leaf.alpha;
    drawTurned(leafPx(), leaf.x, leaf.y, me.s, leaf.angle, null, now);
    ctx.globalAlpha = a;
  } };
  props.add(leaf);
  return leaf;
}

// Down onto its head, rocking side to side like a falling leaf.
async function settle(g, leaf) {
  const me = g.me, s = me.s;
  const place = t => {
    const h = headTop(me), sway = Math.sin(t * Math.PI * 3);
    leaf.x = h.x + sway * 4 * s * (1 - t); leaf.y = h.y - (1 - t) * 16 * s; leaf.angle = sway * 0.6 * (1 - t);
  };
  place(0);
  leaf.alpha = 1;
  await animate(950, g, place);
  Object.assign(leaf, { on: true, angle: 0 });
}

// Off its head and away, fluttering, fading.
async function flutterOff(g, leaf) {
  const s = g.me.s, x0 = leaf.x, y0 = leaf.y, dir = pick([-1, 1]);
  leaf.on = false;
  await animate(1000, g, t => {
    const sway = Math.sin(t * Math.PI * 4);
    leaf.x = x0 + dir * t * 12 * s + sway * 2 * s; leaf.y = y0 - Math.sin(Math.PI * t) * 6 * s + t * 9 * s;
    leaf.angle = sway * 0.7; leaf.alpha = 1 - Math.max(0, (t - 0.6) / 0.4);
  });
  leaf.alpha = 0;
}

// Its tails swishing behind the disguise.
async function swish(g, n = 4) {
  const p = g.me.pose;
  for (let k = 0; k < n; k++) { p.variant = k % 2 ? 'tailsR' : 'tailsL'; await wait(190, g); }
  p.variant = 'tails';
}

// Into its disguise: a hop, a puff of smoke, and only its tails are left of it. (As a friend it wears what the friend does, so its own hat
// goes, too. The bush has it on.)
async function disguise(g, leaf, friend = false) {
  const me = g.me;
  await happyHop(g, 1);
  smoke(me);
  if (friend) hatOff(me);
  leaf.alpha = 0;
  Object.assign(me.pose, { variant: 'tails', legs: 'none', eyes: 'center' });
  await wait(120, g);
}

// Out of it again: smoke, itself, and the leaf flutters off while it giggles.
async function reveal(g, leaf) {
  const me = g.me, p = me.pose;
  smoke(me);
  hatBack(me);
  Object.assign(p, { variant: null, legs: 'stand' });
  pulse(me, 'stretch');
  leaf.alpha = 1;
  const off = flutterOff(g, leaf);
  off.catch(() => {});
  p.eyes = 'closed';
  await wait(250, g);
  await happyHop(g, 2);
  await off;
}

// The trick on a friend (gF's), the kitsune gK's.
export async function trick(gK, gF) {
  const K = gK.me, F = gF.me, p = K.pose;
  const gap = Math.ceil((K.shapes.normal.bw + F.shapes.normal.bw) / 2 + 6);
  if (!(await comeBeside(gK, gF, gap)) && !(await comeBeside(gF, gK, gap))) return;
  const toward = Math.sign(F.x - K.x) || 1, at = toward > 0 ? 'left' : 'right';
  const leaf = leafProp(K);
  const copy = { kind: 'leafCopy', owner: K, eyes: 'center', drawFront(now) { drawCopy(F, now, { x: K.x, y: K.y, s: K.s, pose: { eyes: copy.eyes, variant: null } }); } };
  try {
    setShape(K, 'normal', 'front');
    p.eyes = toward > 0 ? 'right' : 'left';
    await wait(450, gK);
    p.eyes = 'center';
    await settle(gK, leaf);
    await wait(250, gK);
    await disguise(gK, leaf, true);
    props.add(copy);
    await wait(500, gK);
    // The friend looks at its double, and back, and again.
    F.pose.eyes = at;
    await wait(450, gF);
    F.pose.eyes = 'center';
    await wait(300, gF);
    F.pose.eyes = at;
    pulse(F, 'stretch');
    await say(gF, '?', 900);
    // The double grins, and its tails swish behind it.
    copy.eyes = 'closed';
    await swish(gK, 4);
    F.pose.eyes = 'wide';
    await wait(450, gF);
    props.delete(copy);
    await reveal(gK, leaf);
    F.pose.eyes = 'closed';
    await wait(300, gF);
  } finally {
    props.delete(copy);
    props.delete(leaf);
    Object.assign(p, { variant: null, legs: 'stand', eyes: 'center' });
    hatBack(K);
    F.pose.eyes = 'center';
  }
}

// Alone: a bush, but its tails and eyes give it away.
async function bush(g) {
  const me = g.me, p = me.pose;
  standHere(me);
  setShape(me, 'normal', 'front');
  const leaf = leafProp(me);
  const b = { kind: 'leafBush', owner: me, peek: false, drawFront(now) {
    const s = me.s, W = BUSH[0].length, H = BUSH.length, px = [];
    BUSH.forEach((row, r) => [...row].forEach((ch, c) => { if (ch !== '.') px.push([c, r, BUSH_COLORS[ch]]); }));
    if (b.peek) for (const [c, r] of EYES) px.push([c, r, '#2E2230'], [c, r + 1, '#2E2230']);
    blit(px, Math.round(me.x - (W / 2) * s), Math.round(me.y - H * s), s, now, null);
  } };
  try {
    await settle(g, leaf);
    await wait(250, g);
    await disguise(g, leaf);
    props.add(b);
    await wait(1000, g);
    b.peek = true;
    await wait(600, g);
    b.peek = false;
    await wait(500, g);
    await swish(g, 4);
    b.peek = true;
    await wait(500, g);
    props.delete(b);
    await reveal(g, leaf);
  } finally {
    props.delete(b);
    props.delete(leaf);
    Object.assign(p, { variant: null, legs: 'stand', eyes: 'center' });
  }
  await wait(150, g);
}

export default {
  label: 'Leaf trick',
  size: 'medium',
  async idle(g) {
    const me = g.me, now = clockNow();
    if (!me.anchor) return;
    // Not too often on a friend (or never, as the screen's pace for getting together says); asked to, always.
    const due = !me.idle || now - (me.trickedAt ?? -Infinity) > AGAIN * gatherings().wait;
    const friends = due ? cast.filter(o => free(me, o)) : [];
    const friend = friends.length && pick(friends);
    if (friend && canMeet(me, friend, Math.ceil((me.shapes.normal.bw + friend.shapes.normal.bw) / 2) + 6) && hooks.playWith?.(me, [friend], ([gK, gF]) => trick(gK, gF))) { me.trickedAt = now; return; }   // together from here
    await bush(g);
  },
};
