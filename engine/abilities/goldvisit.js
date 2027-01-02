// The leprechaun's gold (King Midas). With the leprechaun on screen, now and then Midas goes nosing
// about while the leprechaun counts his gold: it's the leprechaun's own counting (countgold.js),
// with Midas as the friend who comes to see, in his own way. He strolls over, eyes shining at all
// that gold ("Gold?"), and rubs his hands; the leprechaun slams the lid on, hops up and sits on
// the pot, whistling innocently. Midas leans in and reaches out a finger toward it, thinks better
// of it, shrugs and strolls back, and the leprechaun checks his gold is all still there.
//
// Alone, he daydreams of gold: a dream bubble over his head with a heap of shining coins in it.
//
// The visit needs the host's hooks.playWith (runtime/index.js) and the leprechaun's counting; Midas
// does only what every companion does (walking, a pose, a bubble). meetLeprechaun() is the meeting.

import { clockNow } from '../clock.js';
import { env, wait, animate, rand, easeOut } from '../core.js';
import { cast, setShape, handPoint } from '../companion.js';
import { travelTo, baseOf } from '../travel.js';
import { hooks, standHere, lookAround } from '../acts.js';
import { gatherings } from '../activity.js';
import { props } from '../stage.js';
import { blit } from '../pixels.js';
import { say } from '../speech.js';
import * as fx from '../particles.js';
import { free } from './company.js';
import { counting, spotToSee } from './countgold.js';
import { coinPx } from './goldcoin.js';
import { cellPoint } from './heads.js';
import { headTop } from './ontop.js';
import { glints } from './gilded.js';

const AGAIN = 4 * 60000;         // on his own, at most one visit in this long (ms), at normal activity
const APART = 40;                // the leprechaun won't take his gold out with Midas closer than this (his pixels)

// ---------- the visit ----------
// Midas (gM) goes to see the leprechaun's (L's) gold: `set` is the pot and the stack (countgold.js).
async function midasVisit(gM, L, set) {
  const M = gM.me, s = M.s, p = M.pose, home = { ...M.anchor }, spot = spotToSee(M, L, set);
  if (!spot) return;
  await travelTo(spot, gM);
  const toward = Math.sign(set.pot.x - M.x) || 1;
  setShape(M, 'normal', 'front');
  try {
    // His eyes shine at all that gold.
    p.eyes = toward > 0 ? 'right' : 'left';
    for (const cell of [[2.5, 4.5], [6.5, 4.5]]) { const q = cellPoint(M, cell); fx.star(q.x, q.y, 520); }
    p.swap = { M: 'o' };
    say(gM, 'Gold?', 1200).catch(() => {});
    // He rubs his hands.
    p.armsFront = true;
    for (let k = 0; k < 4; k++) { Object.assign(p, { armL: k % 2 ? -0.5 : -0.8, armR: k % 2 ? -0.8 : -0.5 }); await wait(200, gM); }
    Object.assign(p, { armsFront: false, armL: 'side', armR: 'side' });
    p.swap = null;
    await wait(500, gM);
    // Up close to the pot (the leprechaun sitting on it by now), a lean in, a finger out toward
    // it... and he thinks better of it.
    const q = set.base.geom(), near = set.pot.x - toward * (M.shapes.normal.bw / 2 + 13) * s;
    if (q && Math.abs(near - M.x) > 3 * s && near > q.x1 + 6 * s && near < q.x2 - 6 * s) await travelTo({ ledge: set.base, dx: near - q.x1, rest: 'stand' }, gM, 'walk');
    setShape(M, 'side', 'side', toward);
    M.rotAround = 'feet';
    await animate(260, gM, t => { M.rot = toward * 0.1 * easeOut(t); });
    p.armR = 'hold';
    const f = handPoint(M, 'R');
    glints(f.x + toward * s, f.y, s, 2, 1);
    await wait(700, gM);
    p.armR = 'side';
    await animate(240, gM, t => { M.rot = toward * 0.1 * (1 - t); });
    M.rot = 0;
    setShape(M, 'normal', 'front');
    p.eyes = 'up';
    await wait(500, gM);
    await lookAround(gM);
  } finally {
    M.rot = 0;
    p.swap = null;
    Object.assign(p, { armsFront: false, armL: 'side', armR: 'side', eyes: 'center' });
  }
  await travelTo(home, gM);
}

// The meeting, with both run tokens (Midas's first): a little further off first if he's standing
// right by the leprechaun, then the leprechaun counts his gold and Midas comes to see.
export async function meetLeprechaun(gM, gL) {
  const M = gM.me, L = gL.me, s = M.s;
  if (Math.abs(M.x - L.x) < APART * s && Math.abs(M.y - L.y) < 16 * s && M.anchor) {
    const base = baseOf(M.anchor), q = base.geom(), away = Math.sign(M.x - L.x) || 1;
    if (q) {
      const x = Math.max(q.x1 + 9 * s, Math.min(q.x2 - 9 * s, L.x + away * (APART + 4) * s));
      await travelTo({ ledge: base, dx: x - q.x1, rest: 'stand' }, gM);
    }
  }
  await counting([gL, gM], midasVisit);
}

// ---------- alone: a daydream of gold ----------
// A dream bubble over his head, `open` (0..1) of the way grown, with a heap of coins in it.
function dreamProp(me) {
  const o = { kind: 'goldDream', owner: me, open: 0, alpha: 1 };
  o.drawFront = now => {
    const s = me.s, top = headTop(me), ctx = env.ctx, k = o.open;
    if (k <= 0) return;
    const X = Math.round(top.x + 6 * s), Y = Math.round(top.y - 4 * s), put = (c, r, col) => { ctx.fillStyle = col; ctx.fillRect(X + c * s, Y + r * s, s, s); };
    put(-5, 3, '#FFFFFF');                                   // two little bubbles up from his head
    if (k > 0.4) { put(-3, 1, '#FFFFFF'); put(-2, 1, '#FFFFFF'); }
    if (k < 0.8) return;
    for (let r = -8; r <= -1; r++) for (let c = -1; c <= 11; c++) {   // the cloud, its corners rounded
      const corner = (r === -8 || r === -1) && (c <= 0 || c >= 10);
      if (!corner) put(c, r, '#FFFFFF');
    }
    const spin = Math.floor(now / 160);
    for (const [c, r, i] of [[2, -3, 0], [5, -3, 1], [8, -3, 2], [3.5, -5, 3], [6.5, -5, 4], [5, -7, 5]]) {   // a little heap of coins
      for (const [dc, dr, col] of coinPx(spin + i)) put(Math.round(c + dc), r + dr + 1, col);
    }
  };
  props.add(o);
  return o;
}

async function daydream(g) {
  const me = g.me, p = me.pose;
  standHere(me);
  setShape(me, 'normal', 'front');
  const dream = dreamProp(me);
  try {
    p.eyes = 'up';
    await animate(500, g, t => { dream.open = t; });
    p.swap = { M: 'o' };
    for (let k = 0; k < 4; k++) {
      const top = headTop(me);
      fx.star(top.x + rand(8, 16) * me.s, top.y - rand(6, 11) * me.s, 420);
      await wait(450, g);
    }
    p.eyes = 'closed';
    fx.heart(me.x, headTop(me).y, me.s);
    await wait(700, g);
    p.swap = null;
    p.eyes = 'up';
    fx.puff(headTop(me).x + 11 * me.s, headTop(me).y - 8 * me.s, me.s, '#FFFFFF');
    props.delete(dream);
    await wait(400, g);
  } finally {
    props.delete(dream);
    p.swap = null;
    p.eyes = 'center';
  }
}

export default {
  label: 'Wants more gold',
  size: ['small', 'medium'],
  // Who it does this with (Show me brings him on screen when he isn't: runtime/showme.js).
  partners: ['leprechaun'],
  async idle(g) {
    const me = g.me, now = clockNow();
    if (!me.anchor || me.anchor.rest === 'lean') return;
    // Not too often (or never, as the screen's pace for getting together says); asked to, always.
    const due = !me.idle || now - (me.lepAt ?? -Infinity) > AGAIN * gatherings().wait;
    const lep = due && cast.find(o => o.design.id === 'leprechaun' && free(me, o));
    if (lep && hooks.playWith?.(me, [lep], ([gM, gL]) => meetLeprechaun(gM, gL))) { me.lepAt = now; return; }   // together from here
    await daydream(g);
  },
};
