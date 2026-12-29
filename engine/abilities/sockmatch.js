// Looking for its twin: it creeps over to a friend and has a good look. Could this be Righty? At anything
// with stripes it hopes up most. It never is, but nobody minds: they're an odd pair, then. The Elf's
// stockings are stripy, but taken; the spider has eight socks on, and every single one is odd, too.
//
// Alone it puts up a notice: lost, one right sock, with a picture. The friend needs the host's
// hooks.playWith (runtime/index.js), and only what every companion has. match() is the meeting itself,
// with every run token (its own first), for the gallery.

import { clockNow } from '../clock.js';
import { may, easeInOut, env, wait, animate, lerp, easeOut } from '../core.js';
import { cast, setShape, pulse } from '../companion.js';
import { travelTo } from '../travel.js';
import { hooks, happyHop, standHere, lookAround } from '../acts.js';
import { gatherings } from '../activity.js';
import { props } from '../stage.js';
import { say, spoken } from '../speech.js';
import { drawText, textWidth } from '../pixelfont.js';
import * as fx from '../particles.js';
import { beside, free, sameSurface } from './company.js';
import { drawCopy } from './superposition.js';
import { roomBeside } from './roombeside.js';
import { roomierSide, nowhereToPut, tight } from './endsof.js';

const AGAIN = 4 * 60000;               // it asks someone at most once in this long (ms), at normal activity
const STRIPY = ['elf', 'spider'];      // whose stripes it hopes up at most

const toward = (me, o) => Math.sign(o.x - me.x) || 1;
const look = (me, dir) => { me.pose.eyes = dir > 0 ? 'right' : 'left'; };

export async function match([g, gO]) {
  const me = g.me, o = gO.me, id = o.design.id, stripy = STRIPY.includes(id);
  standHere(o);
  look(o, Math.sign(me.x - o.x) || 1);
  look(me, toward(me, o));
  if (stripy) {
    me.pose.eyes = 'wide';
    pulse(me, 'stretch');
    await say(g, 'Stripes!', 650);
  }
  const spot = beside(o, Math.sign(me.x - o.x) || 1);
  if (!spot) return;
  await travelTo(spot, g, 'walk');
  if (!sameSurface(me, o)) return;
  const dir = toward(me, o), s = me.s, p = me.pose, q = o.pose;
  try {
    setShape(me, 'normal', 'front', dir);
    look(o, -dir);
    await wait(250, g);
    p.eyes = 'wide';
    await say(g, 'Righty?', 700);
    // A good look, from its toes to its cuff.
    p.eyes = 'down'; await wait(320, g);
    look(me, dir); await wait(320, g);
    p.eyes = 'up'; await wait(320, g);
    q.eyes = 'wide';
    if (id === 'spider') {
      look(me, dir);
      await say(g, 'Eight socks!', 800);
      p.eyes = 'wide';
      await say(g, 'All odd!', 800);
    } else if (id === 'elf') {
      p.eyes = 'down';
      await say(g, 'Oh. Those are taken.', 1000);
    } else {
      p.eyes = 'down';
      pulse(me, 'squash');
      await say(g, 'Not Righty.', 800);
    }
    look(me, dir); look(o, -dir);
    await wait(260, g);
    await say(g, 'Odd pair?', 700);
    p.eyes = q.eyes = 'closed';
    fx.heart((me.x + o.x) / 2, me.y - 16 * s, s);
    const both = happyHop(gO, 2);
    both.catch(() => {});
    await happyHop(g, 2);
    await both;
    fx.heart(me.x, me.y - 17 * s, s);
    fx.heart(o.x, me.y - 17 * s, s);
    await wait(500, g);
  } finally { p.eyes = q.eyes = 'center'; }
}

// The notice on its stick: `up` (0..1) of it is out of the ground.
const WIDE = 21, TALL = 25, STICK = 4;
function noticeProp(me, x, side = 0) {
  const title = side && spoken('LOST'), mid = title && Math.ceil(title.length / 2);
  const lines = side && (textWidth(title) > 15 ? [title.slice(0, mid), title.slice(mid)] : [title]);
  const wide = side ? Math.max(17, ...lines.map(word => textWidth(word) + 2)) : WIDE;
  const tall = side ? (lines.length > 1 ? 25 : 22) : TALL, stick = side ? 1 : STICK;
  const N = { kind: 'notice', owner: me, up: 0, draw(now) {
    const ctx = env.ctx, s = me.s;
    const X = side ? Math.round(me.x + (side > 0 ? 17 - wide : -17) * s) : Math.round(x - WIDE * s / 2);
    const Y = Math.round(me.y - (side ? Math.round((tall + stick) * N.up) : (TALL + STICK) * N.up) * s);
    if (N.up <= 0) return;
    const rect = (c, r, w, h, color) => { ctx.fillStyle = color; ctx.fillRect(X + c * s, Y + r * s, w * s, h * s); };
    ctx.save();
    ctx.beginPath(); ctx.rect(X, Y, wide * s, me.y - Y); ctx.clip();
    rect((wide - 1) / 2, tall, 1, stick, '#A9773F');
    rect(0, 0, wide, tall, '#FFF9EA'); rect(0, tall - 1, wide, 1, side ? '#9D6746' : '#E2D5BC'); rect(wide - 1, 0, 1, tall, side ? '#B78963' : '#EFE4CD');
    if (side) {
      const col = Math.floor(wide / 2), size = lines.length > 1 ? 10 : 13;
      lines.forEach((word, i) => drawText(ctx, word, X + Math.floor((wide - textWidth(word)) / 2) * s, Y + (1 + 6 * i) * s, s, '#5C1F38'));
      drawCopy(me, now, { x: X + col * s, y: Y + (tall - 2) * s, s, pose: { eyes: 'center', variant: null },
        shape: { bw: size, bh: size, leg: 0, view: 'front', face: -1 } });
      ctx.restore();
      return;
    }
    rect((WIDE - 1) / 2, 1, 1, 1, '#D9486E');
    const word = spoken('LOST'), u = Math.max(1, Math.min(s, Math.floor((WIDE - 2) * s / textWidth(word))));
    drawText(ctx, word, Math.round(x - textWidth(word, u) / 2), Y + 3 * s, u, '#5C1F38');
    drawCopy(me, now, { x: Math.round(x), y: Y + (TALL - 2) * s, s: s > 2 ? s - 1 : s, pose: { eyes: 'center', variant: null }, shape: { ...me.shapes.normal, view: 'front', face: -1 } });
    ctx.restore();
  } };
  props.add(N);
  return N;
}

async function notice(g) {
  const me = g.me, p = me.pose, s = me.s, room = roomBeside(me, WIDE, { gap: 4 });
  if (!room) return;
  setShape(me, 'normal', 'front', room.side);
  await wait(260, g);
  const sign = noticeProp(me, room.x);
  try {
    await animate(420, g, t => { sign.up = easeOut(t); });
    fx.burst(room.x, me.y, s, ['#E9E2D8', '#D8CFC2'], 5, 5, 0, 300);
    pulse(me, 'squash');
    // It points it out to everyone, and looks up and down the road.
    look(me, room.side); await wait(600, g);
    p.eyes = 'center';
    await say(g, 'Seen this sock?', 1300);
    for (const dir of [-1, 1, -1]) { look(me, dir); await wait(420, g); }
    p.eyes = 'down';
    await wait(700, g);
    look(me, room.side);
    fx.heart(room.x, me.y - 31 * s, s);
    await wait(600, g);
    await animate(320, g, t => { sign.up = lerp(1, 0, t); });
  } finally { props.delete(sign); p.eyes = 'center'; }
  await wait(200, g);
}

// It holds up the lost sock notice, studies the picture and smooths the bottom with its toe.
async function quiet(g) {
  const me = g.me, p = me.pose;
  standHere(me);
  if (!me.anchor) return;
  const { target } = me, { eyes, variant } = p;
  if (nowhereToPut(me) || tight(me, 14)) return lookAround(g);
  const side = roomierSide(me);
  let sign;
  try {
    setShape(me, 'normal', 'front', side);
    await wait(600, g);
    sign = noticeProp(me, me.x, side);
    look(me, side);
    await animate(2500, g, t => { sign.up = easeInOut(t); });
    p.eyes = 'up';
    await wait(1200, g);
    look(me, side);
    await wait(1900, g);
    p.eyes = 'down';
    p.variant = 'reach';
    await animate(2600, g, t => { me.target.bw = 13 + Math.round(4 * Math.sin(Math.PI * t) ** 2); });
    p.variant = null;
    look(me, side);
    await animate(2500, g, t => { sign.up = 1 - easeInOut(t); });
  } finally {
    props.delete(sign);
    me.target = target;
    Object.assign(p, { eyes, variant });
  }
}

export default {
  label: 'Looks for twin',
  size: ['small', 'medium'],
  // Who it has most to say to (Show me brings one on screen when nobody is: runtime/showme.js).
  partners: ['spider', 'elf'],
  async idle(g) {
    if (!may(g, 'medium')) return quiet(g);
    const me = g.me;
    standHere(me);
    const due = !me.idle || clockNow() - (me.matchedAt ?? -Infinity) > AGAIN * gatherings().wait;   // (asked to, always)
    const rank = o => (STRIPY.includes(o.design.id) ? 0 : 1e6) + Math.abs(o.x - me.x);
    const friend = due && me.anchor ? cast.filter(o => free(me, o)).sort((a, b) => rank(a) - rank(b))[0] : null;
    if (friend && hooks.playWith?.(me, [friend], match)) { me.matchedAt = clockNow(); return; }
    await notice(g);
  },
};
