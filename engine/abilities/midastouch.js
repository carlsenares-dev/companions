// His golden touch on a friend (King Midas). Now and then he goes over to a friend standing about,
// holds out a finger, its tip twinkling, and taps it: ting! Gold runs down over it from the top
// (the shared Gold skin, for a while: coat() in paintover.js), and the friend looks itself over,
// wide-eyed, and hops for joy in a shower of glints while he laughs "Golden!". It stays gold a while
// and fades back to its own colors.
//
// With no friend about (or not long since the last), a little rose comes up beside him. He bends
// down to smell it, touches it, and it turns to gold from the bloom down: delighted, he picks it,
// holds it up to the light and pockets it, as in the myth, when everything he touched turned to
// gold and he was still glad of it.
//
// Playing with the others needs the host's hooks.playWith (runtime/index.js), and only what every
// companion has (where it is, walking, hopping, a pose). goldenTouch() is the meeting itself.

import { clockNow } from '../clock.js';
import { env, wait, animate, rand, pick, lerp, easeOut } from '../core.js';
import { cast, setShape, pulse, handPoint } from '../companion.js';
import { hooks, standHere, happyHop } from '../acts.js';
import { gatherings } from '../activity.js';
import { props } from '../stage.js';
import { blit, sprite } from '../pixels.js';
import { say } from '../speech.js';
import * as fx from '../particles.js';
import { free } from './company.js';
import { canMeet, comeBeside } from './gatherflowers.js';
import { coat, spread } from './paintover.js';
import { roomBeside } from './roombeside.js';
import { pocket } from './goldtouch.js';
import { gilded, glints, ting, SPARKS } from './gilded.js';

const AGAIN = 3 * 60000;         // on his own, at most one golden friend in this long (ms), at normal activity
const GOLDEN = [16000, 24000];   // how long the friend stays gold (ms)

// His fingertip (the end of his right hand, held out side-on), on screen.
const fingertip = (me, dir) => { const h = handPoint(me, 'R'); return { x: h.x + dir * me.s, y: h.y }; };

// Finger out, its tip twinkling.
async function ready(g, dir) {
  const me = g.me;
  me.pose.armR = 'hold';
  for (let k = 0; k < 3; k++) { const f = fingertip(me, dir); glints(f.x, f.y, me.s, 2, 1); await wait(120, g); }
}

// ---------- with a friend ----------
// gM's Midas goes over to gF's friend (or calls it over, with no room by it) and turns it gold.
export async function goldenTouch(gM, gF) {
  const M = gM.me, F = gF.me, s = M.s, p = M.pose;
  const gap = Math.ceil((M.shapes.normal.bw + F.shapes.normal.bw) / 2 + 2);
  if (!(await comeBeside(gM, gF, gap)) && !(await comeBeside(gF, gM, gap))) return;
  const toward = Math.sign(F.x - M.x) || 1;
  setShape(M, 'side', 'side', toward);
  F.pose.eyes = toward > 0 ? 'left' : 'right';
  try {
    await ready(gM, toward);
    // A lean in, and a tap: ting!
    M.rotAround = 'feet';
    await animate(170, gM, t => { M.rot = toward * 0.09 * easeOut(t); });
    const b = F.bbox, at = { x: b ? (toward > 0 ? b.l : b.r) : F.x, y: b ? lerp(b.t, b.b, 0.4) : F.y - 8 * s };
    ting(at.x, at.y, s);
    F.pose.eyes = 'wide';
    pulse(F, 'stretch');
    // Gold runs down over it from the top, glinting at the edge.
    const state = coat(F, 'gold', rand(...GOLDEN));
    await spread(900, gM, F, state, t => {
      M.rot = toward * 0.09 * (1 - Math.min(1, t * 3));
      const q = F.bbox;
      if (q && Math.random() < 0.5) fx.emit({ kind: 'square', x: rand(q.l, q.r), y: lerp(q.t, q.b, t), vx: rand(-3, 3) * s, vy: -rand(2, 6) * s, life: 360, size: rand(0.4, 0.7), color: pick(SPARKS), shrink: true, fade: 0.95 });
    });
    M.rot = 0;
    p.armR = 'side';
    // The friend looks itself over, and hops for joy; he laughs.
    F.pose.eyes = 'down';
    await wait(500, gF);
    F.pose.eyes = 'wide';
    await wait(250, gF);
    F.pose.eyes = 'closed';
    p.swap = { M: 'o' };
    say(gM, 'Golden!', 1300).catch(() => {});
    const q = F.bbox;
    if (q) for (let k = 0; k < 4; k++) fx.star(rand(q.l, q.r), rand(q.t, q.b), rand(400, 600));
    await happyHop(gF, 2);
    F.pose.eyes = 'center';
    await wait(500, gM);
  } finally {
    M.rot = 0;
    p.swap = null;
    Object.assign(p, { armR: 'side', eyes: 'center' });
    F.pose.eyes = 'center';
  }
  setShape(M, 'normal', 'front');
}

// ---------- alone: the golden rose ----------
const ROSE_COLORS = { R: '#E8344A', r: '#B81E36', W: '#FF8A98', G: '#6BC25A', g: '#3E9A44' };
const ROSE_ROWS = ['.rRr.', 'rWRRr', '.rRr.', '..g..', '.Gg..', '..g..'];
const ROSE = sprite(ROSE_ROWS.join('\n'), ROSE_COLORS, -2, -ROSE_ROWS.length);
const GOLD_ROSE = ROSE.map(([c, r, col]) => [c, r, gilded(col)]);

// The rose standing on `ledge` at x: it comes up from the ground (grow 0..1), turns gold from the
// bloom down (gold 0..1), and shrinks away into his pocket (scale).
function roseProp(me, ledge, dx) {
  const s = me.s, q = ledge.geom(), H = ROSE_ROWS.length;
  const rose = { kind: 'goldRose', owner: me, ledge, dx, x: q.x1 + dx, y: q.y, grow: 0, gold: 0, scale: 1, alpha: 1 };
  rose.drawFront = now => {
    const shown = Math.round(H * rose.grow), px = [];
    for (let i = 0; i < ROSE.length; i++) {
      const [c, r] = ROSE[i];
      if (r < -shown) continue;
      px.push([c, r + H - shown, (r + H) / H < rose.gold ? GOLD_ROSE[i][2] : ROSE[i][2]]);
    }
    const ctx = env.ctx;
    ctx.save();
    ctx.translate(Math.round(rose.x), Math.round(rose.y));
    ctx.scale(rose.scale, rose.scale);
    blit(px, -s / 2, 0, s, now, null);
    ctx.restore();
  };
  props.add(rose);
  return rose;
}

async function goldenRose(g) {
  const me = g.me, s = me.s, p = me.pose;
  standHere(me);
  const room = roomBeside(me, 5, { gap: 3 });
  if (!room) return;
  const dir = room.side;
  let rose = null;
  try {
    // A little rose comes up beside him.
    rose = roseProp(me, room.ledge, room.dx);
    p.eyes = dir > 0 ? 'right' : 'left';
    fx.burst(rose.x, rose.y - s, s, ['#6BC25A', '#A8E07A'], 4, 4, 0, 260);
    await animate(600, g, t => { rose.grow = easeOut(t); });
    fx.star(rose.x, rose.y - 6 * s, 420);
    // He bends down to smell it: mm.
    setShape(me, 'side', 'side', dir);
    await wait(200, g);
    me.rotAround = 'feet';
    await animate(300, g, t => { me.rot = dir * 0.14 * easeOut(t); });
    p.eyes = 'closed';
    fx.heart(rose.x, rose.y - 8 * s, s);
    await wait(700, g);
    // A touch, and it turns to gold from the bloom down: ting!
    p.eyes = dir > 0 ? 'right' : 'left';
    await ready(g, dir);
    ting(rose.x, rose.y - 5 * s, s);
    await animate(450, g, t => { rose.gold = t; });
    rose.gold = 1;
    await animate(260, g, t => { me.rot = dir * 0.14 * (1 - t); });
    me.rot = 0;
    p.armR = 'side';
    // Wide-eyed, then delighted: a golden rose!
    p.eyes = 'wide';
    await wait(400, g);
    p.swap = { M: 'o' };
    glints(rose.x, rose.y - 4 * s, s, 4, 2);
    await animate(260, g, t => { me.jump = 4 * 3 * s * t * (1 - t); });
    me.jump = 0;
    await wait(250, g);
    p.swap = null;
    // Picked, admired, and into his pocket.
    await pocket(g, rose, dir);
    rose = null;
  } finally {
    if (rose) props.delete(rose);
    me.rot = 0; me.jump = 0;
    p.swap = null;
    Object.assign(p, { armR: 'side', eyes: 'center' });
  }
  setShape(me, 'normal', 'front');
}

export default {
  label: 'Golden friend',
  size: ['small', 'medium'],
  async idle(g) {
    const me = g.me, now = clockNow();
    if (me.anchor?.rest === 'lean') return;
    // Not too often (or never, as the screen's pace for getting together says); asked to, always.
    const due = !me.idle || now - (me.goldenAt ?? -Infinity) > AGAIN * gatherings().wait;
    const friends = due ? cast.filter(o => free(me, o) && !o.look.coat) : [];
    if (friends.length) {
      const friend = friends.sort((a, b) => Math.abs(a.x - me.x) + Math.abs(a.y - me.y) - Math.abs(b.x - me.x) - Math.abs(b.y - me.y))[0];
      if (canMeet(me, friend, Math.ceil((me.shapes.normal.bw + friend.shapes.normal.bw) / 2) + 2) && hooks.playWith?.(me, [friend], ([gM, gF]) => goldenTouch(gM, gF))) { me.goldenAt = now; return; }   // together from here
    }
    await goldenRose(g);
  },
};
