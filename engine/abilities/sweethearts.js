// Aphrodite and Ares, the famous lovers of the old songs (Homer sings of them, Botticelli painted
// them). With Ares on screen and free, a heart pops up over her head and she goes over to him. Face
// to face, she holds out her rose to him, and the god of war blushes under his helmet: pink comes up
// in his cheeks, steam puffs from the top of his helmet, and he looks away, shuffles, and looks back.
// She giggles; then up on tiptoe she kisses his cheek, a heart pops, he goes pink all over and jumps,
// and the two of them stroll off a few steps together, hearts floating up. Now and then her son
// Eros flutters in first and shoots him with one of his arrows, and a heart beats over him. Without
// him she daydreams about him: a thought bubble with his crested helmet and a heart in it, and a sigh.
//
// Playing with Ares needs the host's hooks.playWith (runtime/index.js), and only what every
// companion has (where it is, walking, jumping, a pose, its tint, where its eyes are drawn): it works
// whatever Ares wears.

import { modeOf } from '../modes.js';
import { canMakeRoom } from '../records.js';
import { clockNow } from '../clock.js';
import { wait, animate, lerp, clamp, easeOut } from '../core.js';
import { cast, setShape, pulse, fits, pointOf } from '../companion.js';
import { travelTo, baseOf } from '../travel.js';
import { hooks, standHere } from '../acts.js';
import { props } from '../stage.js';
import { blit } from '../pixels.js';
import { blendHex } from '../color.js';
import * as fx from '../particles.js';
import { another } from './another.js';
import { floatHeart, heartProp, heartPx, heartColors } from './hearts.js';
import { erosProp, flyEros, shoot } from './eros.js';
import { shove } from './weapons.js';

const GAP = 24;                 // between the two of them, face to face (her pixels)
const KISS = 10;                // ...and as she kisses his cheek
const AGAIN = 120000;           // on her own, at most one meeting with Ares in this long (ms)
const BLUSH = ['#FF9EB5', '#FF6F91', '#F04A78'];
const PINK = '#FF7FA0';

// Free to play: on screen, standing somewhere, not busy.
const free = (me, o) => o !== me && o.alpha > 0.5 && o.anchor && !o.moving && !o.held && !o.sleeping && !o.atHome && !o.dancing;
const at = (ledge, x) => { const q = ledge.geom(); return q && { ledge, dx: x - q.x1, rest: 'stand' }; };
const both = (...runs) => { runs.forEach(r => r.catch(() => {})); return Promise.all(runs); };
const top = me => (me.bbox ? me.bbox.t : me.y - 17 * me.s);

// Where someone's cheeks are, as drawn now: a pixel under each of its eyes (toward the back of its
// face when it's turned), or under the middle of its head when its design has no eyes drawn.
function cheeks(o) {
  const body = o.design.body, side = o.view === 'side' && body.side;
  const eyes = side ? body.side.eyes : body.eyes?.at;
  if (!eyes?.length || body.kind !== 'art') return [{ x: o.x, y: top(o) + 6 * o.s }];
  return eyes.map(([c, r]) => pointOf(o, [c - (side ? 1 : 0), r + 1]));
}

// A blush on someone's cheeks, drawn over it: `glow` 0..1 from faint pink to deep, pulsing a little.
function blushProp(owner, o) {
  const prop = { kind: 'blush', owner, alpha: 1, glow: 0 };
  prop.drawFront = now => {
    if (prop.glow <= 0) return;
    const s = o.s, k = Math.min(2, Math.floor(prop.glow * 2.99 + 0.3 * Math.sin(now / 160)));
    for (const q of cheeks(o)) blit([[0, 0, BLUSH[Math.max(0, k)]], [1, 0, BLUSH[Math.max(0, k - 1)]]], Math.round(q.x - s), Math.round(q.y - s / 2), s, now, null);
  };
  props.add(prop);
  return prop;
}

function meeting(A, B) {
  const s = A.s;
  const base = B.anchor && baseOf(B.anchor), q = base?.geom();
  if (!q || !fits(A, base)) return null;
  const from = Math.sign(A.x - B.x) || 1, room = k => B.x + k * GAP * s > q.x1 + 9 * s && B.x + k * GAP * s < q.x2 - 9 * s;
  const side = [from, -from].find(room);
  if (!side) return null;
  return canMakeRoom([A, B, { x: B.x + side * GAP * s, y: B.y }], 14 * s) ? { base, side } : null;
}

// She goes over to him, face to face on his surface: which side of him she's on, or 0.
async function goTo(gA, gB) {
  const A = gA.me, B = gB.me, s = A.s;
  standHere(A); standHere(B);
  const place = meeting(A, B);
  if (!place) return 0;
  const { base, side } = place;
  if (hooks.makeRoom?.([A, B, { x: B.x + side * GAP * s, y: B.y }], 14 * s) === false) return 0;
  floatHeart(A, A.x, top(A) - 2 * s, { size: 1 });
  B.pose.eyes = side > 0 ? 'right' : 'left';                 // he sees her coming
  await travelTo(at(base, B.x + side * GAP * s), gA);
  if (!A.anchor || baseOf(A.anchor).id !== base.id) return 0;
  setShape(A, 'side', 'side', -side); setShape(B, 'side', 'side', side);
  await wait(400, gA);
  return side;
}

// Eros flutters in behind her and shoots him: a heart beats over him a moment.
async function cupid(gA, gB, side) {
  const A = gA.me, B = gB.me, s = A.s;
  const eros = erosProp(A, { x: A.x + side * 50 * s, y: A.y - 70 * s, dir: -side });
  let beat = null;
  try {
    await flyEros(gA, eros, { x: A.x + side * 6 * s, y: A.y - 22 * s }, 1100, { lift: -6 });
    await shoot(gA, eros, () => ({ x: B.x, y: B.y - 10 * s }));
    fx.star(B.x, B.y - 12 * s, 380);
    beat = heartProp(A, { x: B.x, y: top(B) - 4 * s, size: 2, beat: 320 });
    B.pose.eyes = 'closed';
    await animate(900, gA, () => { beat.x = B.x; beat.y = top(B) - 4 * s; });
    props.delete(beat); beat = null;
    B.pose.eyes = side > 0 ? 'right' : 'left';
    await flyEros(gA, eros, { x: A.x + side * 40 * s, y: A.y - 80 * s }, 1000, { lift: 4, fn: t => { eros.alpha = t > 0.6 ? (1 - t) / 0.4 : 1; } });
  } finally {
    props.delete(eros);
    if (beat) props.delete(beat);
  }
}

// The meeting itself (with Eros shooting him first, now and then, or as `eros` says).
export async function sweethearts(gA, gB, { eros = another(gA.me, 'sweethearts', { eros: 0.35, rose: 0.65 }) === 'eros' } = {}) {
  const A = gA.me, B = gB.me, s = A.s, pa = A.pose, pb = B.pose;
  const side = await goTo(gA, gB);
  if (!side) return;
  const toHim = -side, toHer = side;                       // which way each faces the other
  let blush = null, tint = null, kiss = null;
  try {
    if (eros) await cupid(gA, gB, side);
    // She holds out her rose to him...
    pa.eyes = toHim > 0 ? 'right' : 'left';
    await animate(300, gA, t => { pa.armR = lerp(0, 1.4, easeOut(t)); });
    await wait(300, gA);
    // ...and he blushes under his helmet, steam puffing from the top of it.
    blush = blushProp(A, B);
    await animate(700, gA, t => { blush.glow = t; });
    for (let k = 0; k < 2; k++) { fx.puff(B.x - toHer * 2 * s, top(B) + s, s * 0.45, '#FFFFFF'); await wait(220, gA); }
    // He looks away, shuffles from foot to foot, and looks back.
    setShape(B, 'side', 'side', -toHer);
    pb.eyes = 'down';
    for (let k = 0; k < 2; k++) {
      await animate(220, gB, t => { B.jump = Math.sin(Math.PI * t) * 1.5 * s; });
      await wait(120, gB);
    }
    B.jump = 0;
    setShape(B, 'side', 'side', toHer);
    pb.eyes = toHer > 0 ? 'right' : 'left';
    await wait(300, gA);
    // She giggles.
    pa.armR = 'side';
    pa.eyes = 'closed';
    await animate(200, gA, t => { A.jump = Math.sin(Math.PI * t) * 2 * s; });
    A.jump = 0;
    floatHeart(A, A.x + toHim * 3 * s, top(A), { size: 0 });
    await wait(250, gA);
    // Up on tiptoe, a kiss on his cheek: a heart pops, he goes pink all over and jumps.
    pa.eyes = toHim > 0 ? 'right' : 'left';
    const x0 = A.x;
    await shove(gA, B.x + side * KISS * s, 380, easeOut);
    pulse(A, 'stretch');
    pa.eyes = 'closed';
    const cheek = cheeks(B)[0];
    kiss = heartProp(A, { x: cheek.x, y: cheek.y - 2 * s, size: 1 });
    tint = c => (c[0] === '#' ? blendHex(c.slice(0, 7), PINK, 0.35) : c);
    B.tint = tint;
    blush.glow = 1;
    pb.eyes = 'wide';
    await animate(420, gB, t => { B.jump = Math.sin(Math.PI * t) * 7 * s; });
    B.jump = 0;
    for (let k = 0; k < 3; k++) floatHeart(A, B.x + (k - 1) * 3 * s, top(B), { size: k === 1 ? 1 : 0 });
    props.delete(kiss); kiss = null;
    await wait(500, gA);
    if (B.tint === tint) B.tint = null;
    await shove(gA, x0, 300);
    pa.eyes = toHim > 0 ? 'right' : 'left';
    pb.eyes = 'closed';
    await wait(600, gA);
    // They stroll off a few steps together, hearts floating up.
    const base = baseOf(A.anchor), q = base.geom();
    pb.eyes = 'center';
    if (q) {
      const way = Math.max(A.x, B.x) + 16 * s < q.x2 - 9 * s ? 1 : -1, to = x => at(base, clamp(x + way * 16 * s, q.x1 + 9 * s, q.x2 - 9 * s));
      const hearts = (async () => { for (let k = 0; k < 4; k++) { await wait(380, gA); floatHeart(A, (A.x + B.x) / 2, top(A) - s, { size: k % 2 }); } })();
      await both(travelTo(to(A.x), gA, 'walk'), travelTo(to(B.x), gB, 'walk'), hearts);
    }
    setShape(A, 'side', 'side', toHim); setShape(B, 'side', 'side', toHer);
    await animate(500, gA, t => { blush.glow = 1 - t; });
  } finally {
    if (blush) props.delete(blush);
    if (kiss) props.delete(kiss);
    if (tint && B.tint === tint) B.tint = null;
    A.jump = 0; B.jump = 0;
    for (const me of [A, B]) Object.assign(me.pose, { armR: 'side', eyes: 'center' });
  }
  await wait(300, gA);
  for (const me of [A, B]) setShape(me, 'normal', 'front');
}

// Alone, she daydreams about him: a thought bubble with his crested helmet and a heart in it.
const HELMET = [
  '.rRr.',
  '.BBB.',
  'BBBBB',
  'BkBkB',
  'BB.BB',
].flatMap((row, r) => [...row].flatMap((ch, c) => (ch === '.' ? [] : [[c, r, { r: '#931A22', R: '#D12A2A', B: '#D99A3F', k: '#3A1E10' }[ch]]])));
function dreamProp(me) {
  const prop = { kind: 'dream', owner: me, alpha: 0 };
  prop.drawFront = now => {
    const s = me.s, x = Math.round(me.x), y = Math.round(top(me) - 11 * s), px = [];
    for (let r = 0; r < 9; r++) for (let c = -7; c <= 7; c++) if (!((r === 0 || r === 8) && Math.abs(c) === 7)) px.push([c, r, r === 8 ? '#E9E2EC' : '#FFFFFF']);
    px.push([-4, 9, '#FFFFFF'], [-3, 9, '#FFFFFF'], [-2, 11, '#FFFFFF']);
    blit(px, x, y, s, now, null);
    blit(HELMET, x - 6 * s, y + 2 * s, s, now, null);
    const beat = (now % 700) < 160 ? 1 : 0;
    blit(heartPx(1 + beat, heartColors(me)), x + 3 * s, y + 4 * s, s, now, null);
  };
  props.add(prop);
  return prop;
}

async function daydream(g) {
  const me = g.me, s = me.s, p = me.pose;
  setShape(me, 'normal', 'front');
  await wait(150, g);
  let dream = null;
  try {
    Object.assign(p, { eyes: 'up', armL: 'crossed', armR: 'crossed', armsFront: true });
    dream = dreamProp(me);
    await animate(300, g, t => { dream.alpha = t; });
    await wait(1400, g);
    // A sigh.
    p.eyes = 'closed';
    pulse(me, 'stretch');
    fx.puff(me.x + 4 * s, me.y - 13 * s, s * 0.4, '#FFFFFF');
    for (let k = 0; k < 3; k++) { floatHeart(me, me.x + (k - 1) * 3 * s, top(me) + 2 * s, { size: k === 1 ? 1 : 0 }); await wait(260, g); }
    await wait(900, g);
    await animate(300, g, t => { dream.alpha = 1 - t; });
  } finally {
    if (dream) props.delete(dream);
    Object.assign(p, { eyes: 'center', armL: 'side', armR: 'side', armsFront: false });
  }
  await wait(200, g);
}

export default {
  label: 'Loves Ares',
  size: ['small', 'big'],
  // Who it does this with (Show me brings one on screen when none is: runtime/showme.js).
  roomForPair: meeting,
  partners: ['ares'],
  async idle(g) {
    const me = g.me, ares = cast.find(o => o.design.id === 'ares' && free(me, o));
    if (!me.anchor || me.anchor.rest === 'lean') return;
    // (On her own, not too often; asked to, any time.)
    const due = !me.idle || clockNow() - (me.metAresAt ?? -Infinity) > AGAIN;
    if (ares && due && (!modeOf(me) || meeting(me, ares)) && hooks.playWith?.(me, [ares], ([gA, gB]) => sweethearts(gA, gB))) { me.metAresAt = clockNow(); return; }   // together from here
    standHere(me);
    await daydream(g);
  },
};
