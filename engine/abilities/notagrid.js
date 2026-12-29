// Nine pictures, and it has to find the robots in them. Some are of whoever is about just now. It is good at this: its tick goes out of
// its box and up to one after the other. One is missing, says the sign. It isn't that one. Then it sees which one it is.

import { clockNow } from '../clock.js';
import { may, during, env, wait, animate, clamp, lerp, easeInOut, easeOut, isCurrent } from '../core.js';
import { cast, setShape, pointOf, heightOf } from '../companion.js';
import { standHere } from '../acts.js';
import { props } from '../stage.js';
import { sprite, blit } from '../pixels.js';
import { spoken } from '../speech.js';
import { drawText, textWidth } from '../pixelfont.js';
import * as fx from '../particles.js';
import { drawCopy } from './superposition.js';
import { RED, drawAerial, inkOf, yes } from './notaparts.js';
import { ROBOTS, checkItself } from './notaask.js';

const CELL = 9, STEP = CELL + 1, WIDE = 3 * STEP + 1, HEAD = 5, TALL = HEAD + 3 * STEP;   // a picture, from one to the next, and the board (its pixels)
const INKS = { k: '#4A5274', g: '#9AA4BF', l: '#D3D9EE', r: RED, y: '#FFC94D', n: '#2FA866', o: '#C8794A', w: '#FFFFFF', d: '#2B3047' };
const PICTURES = {
  toy: `
....r....
....g....
.ggggggg.
.gyggyyg.
.ggggggg.
...kkk...
.glllllg.
.glrlylg.
..gg.gg..`,
  vacuum: `
.........
.........
.........
......n..
.kkkkkkk.
kggggggdk
kkkkkkkkk
.d..d..d.
.........`,
  toaster: `
.........
..oo.oo..
..oo.oo..
.lllllll.
.llllllld
.lkkkkkl.
.lllllll.
.ggggggg.
.k.....k.`,
  light: `
...ddd...
...drd...
...ddd...
...dyd...
...ddd...
...dnd...
...ddd...
....g....
....g....`,
  plant: `
...n.n...
.n.nnn.n.
.nn.n.nn.
..nnnnn..
....n....
..ooooo..
...ooo...
...ooo...
.........`,
  kettle: `
....k....
...yyy...
..ywyyy.k
k.ywyyyyk
kyywyyyy.
.kyyyyyy.
..yyyyyy.
..yyyyyy.
..kkkkkk.`,
};
const THINGS = Object.fromEntries(Object.entries(PICTURES).map(([k, art]) => [k, sprite(art, INKS)]));
const isRobot = id => id === 'toy' || id === 'vacuum' || ROBOTS.has(id);
const TICK = [[4, 0], [3, 1], [4, 1], [0, 2], [2, 2], [3, 2], [0, 3], [1, 3], [2, 3], [1, 4]];
const CROSS = [[0, 0], [4, 0], [1, 1], [3, 1], [2, 2], [1, 3], [3, 3], [0, 4], [4, 4]];
const markOf = s => Math.max(1, Math.round(s * 0.6));             // a mark's own scale: small, in the corner of its picture
const drawMark = (ctx, cells, x, y, s, color) => { ctx.fillStyle = color; for (const [c, r] of cells) ctx.fillRect(Math.round(x) + c * s, Math.round(y) + r * s, s, s); };

// A list in another order.
function shuffle(list) {
  const out = [...list];
  for (let k = out.length - 1; k > 0; k--) { const j = Math.floor(Math.random() * (k + 1)); [out[k], out[j]] = [out[j], out[k]]; }
  return out;
}
// Who and what is in the pictures: itself, up to three others, and things. Each { id, who, art }.
function choose(me) {
  const others = shuffle(cast.filter(o => o !== me && o.alpha > 0.5 && !o.atHome)).slice(0, 3).map(o => ({ id: o.design.id, who: o }));
  const things = ['toy', 'vacuum', 'light', 'toaster', 'plant', 'kettle', 'light', 'plant'].slice(0, 8 - others.length).map(id => ({ id, art: THINGS[id] }));
  const all = shuffle([...others, ...things]);
  all.splice(5, 0, { id: 'itself', who: me });
  return all;
}

// The board, over its head as far as the screen goes; open 0 to 1 (its pictures come one after the other).
function boardProp(me, all) {
  const s = me.s, o = { kind: 'notaboard', owner: me, alpha: 1, open: 0, text: 'Robots?', shake: 0, seen: 0, nudge: 0, marks: [], all };
  const top = () => ({ x: Math.round(clamp(me.x - (WIDE / 2) * s, 2, Math.max(2, env.W - WIDE * s - 2))) + Math.round(o.shake * s), y: Math.round(me.y - heightOf(me) - (TALL + 5) * s) });
  o.at = k => { const q = top(); return { x: q.x + (1 + (k % 3) * STEP) * s, y: q.y + (HEAD + Math.floor(k / 3) * STEP) * s }; };
  o.drawFront = now => {
    const ctx = env.ctx, q = top(), paper = inkOf(me, 'C'), ink = inkOf(me, 'T'), a = ctx.globalAlpha;
    const wide = clamp(o.open * 9, 0, 1);
    if (!wide) return;
    ctx.fillStyle = paper;
    const h = Math.round(TALL * wide) * s;
    ctx.fillRect(q.x, q.y + TALL * s - h, WIDE * s, h);
    ctx.fillRect(q.x + Math.round(clamp((me.x - q.x) / s, 3, WIDE - 4) - 1) * s, q.y + TALL * s, 3 * s, s); ctx.fillRect(q.x + Math.round(clamp((me.x - q.x) / s, 3, WIDE - 4)) * s, q.y + (TALL + 1) * s, s, s);
    if (wide === 1) { const u = Math.max(1, Math.min(Math.round(s * 0.6), Math.floor(((WIDE - 2) * s) / textWidth(o.text)))); drawText(ctx, o.text, q.x + Math.round((WIDE * s - textWidth(o.text, u)) / 2), q.y + Math.round((HEAD * s - 5 * u) / 2), u, ink); }
    all.forEach((one, k) => {
      if (o.open * 10 < k + 1) return;
      const p = o.at(k);
      if (one.who === me) p.x += Math.round(o.nudge * s);
      ctx.save();
      ctx.beginPath(); ctx.rect(p.x, p.y, CELL * s, CELL * s); ctx.clip();
      ctx.fillStyle = '#FFFFFF'; ctx.fillRect(p.x, p.y, CELL * s, CELL * s);
      if (one.art) blit(one.art, p.x, p.y, s, now, null);
      else drawOne(me, one.who, p, now, o.seen);
      ctx.restore();
    });
    const u = markOf(s);
    for (const m of o.marks) {
      const p = o.at(m.k), x = p.x + CELL * s - 7 * u, y = p.y + CELL * s - 7 * u;
      ctx.globalAlpha = a * (m.alpha ?? 1); ctx.fillStyle = m.no ? RED : inkOf(me, 'G'); ctx.fillRect(x, y, 7 * u, 7 * u);
      drawMark(ctx, m.no ? CROSS : TICK, x + u, y + u, u, '#FFFFFF');
    }
    ctx.globalAlpha = a;
  };
  props.add(o);
  return o;
}
// Somebody in a picture, close up, the head at the top of it. Of itself with its aerial out, once it's `seen`.
function drawOne(me, who, p, now, seen) {
  const s = me.s, k = Math.max(1, Math.round((CELL * s) / 14)), own = who === me, shape = !own && who.view === 'side' ? who.shapes.side : who.shapes.normal;
  const x = Math.round(p.x + (CELL / 2) * s + (own ? 3 * k : 0)), tall = (shape.bh + shape.leg) * k, y = Math.round(own ? p.y + CELL * s : tall > (CELL - 1) * s ? p.y + s + tall : p.y + (CELL * s + tall) / 2);
  if (own && seen > 0) drawAerial(me, k, { x: x - 5 * k, y: y - (shape.bh + shape.leg - 1) * k }, seen, now % 520 < 260);
  drawCopy(who, now, { x, y, s: k, shape, pose: own ? { variant: seen ? 'empty' : null, eyes: seen ? 'wide' : 'center', legs: 'stand' } : {} });
}

export async function findRobots(g) {
  const me = g.me, p = me.pose, s = me.s;
  if (me.y - heightOf(me) - (TALL + 7) * s < 0) return false;
  const all = choose(me), own = all.findIndex(one => one.who === me), robots = all.map((one, k) => (isRobot(one.id) ? k : -1)).filter(k => k >= 0);
  // The one it gets wrong: somebody who is about, else the toaster.
  const wrong = [all.findIndex((one, k) => one.who && k !== own && !isRobot(one.id)), all.findIndex(one => one.id === 'toaster')].find(k => k >= 0);
  let o = null, fly = null;
  const look = k => { const q = o.at(k), dx = q.x + (CELL / 2) * s - me.x; p.eyes = Math.abs(dx) < 9 * s ? 'up' : dx < 0 ? 'left' : 'right'; };
  // Its tick, out of the box and up into a picture. (A second one goes from there, or back.)
  const send = async (k, no = false, ms = 420) => {
    look(k);
    const from = pointOf(me, [5, 7]); p.variant = 'empty';
    fly = { kind: 'notatick', owner: me, alpha: 1, t: 0, drawFront() { const b = o.at(k), e = easeInOut(fly.t), u = fly.t < 0.5 ? s : markOf(s), c = CELL * s - 3.5 * markOf(s); drawMark(env.ctx, TICK, lerp(from.x, b.x + c, e) - 2.5 * u, lerp(from.y, b.y + c, e) - 2.5 * u, u, inkOf(me, 'G')); } };
    props.add(fly);
    await animate(ms, g, t => { fly.t = t; });
    props.delete(fly); fly = null;
    const mark = { k, no };
    o.marks.push(mark);
    return mark;
  };
  try {
    setShape(me, 'normal', 'front');
    p.eyes = 'up'; await wait(260, g);
    o = boardProp(me, all); o.text = spoken('Robots?').toUpperCase();
    await animate(900, g, t => { o.open = t; });
    await wait(700, g);
    for (const k of robots) { await send(k); await wait(170, g); p.variant = null; await wait(330, g); }
    p.eyes = 'center'; await wait(500, g);
    o.text = spoken('1 missing').toUpperCase();
    p.eyes = 'up'; p.variant = 'empty'; await wait(900, g);
    p.eyes = 'left'; await wait(300, g); p.eyes = 'right'; await wait(300, g);
    if (wrong !== undefined) {
      const mark = await send(wrong);
      await wait(260, g);
      mark.no = true;
      await animate(420, g, t => { o.shake = 1.4 * Math.sin(t * Math.PI * 5) * (1 - t); });
      o.shake = 0; await wait(500, g);
      await animate(160, g, t => { mark.alpha = 1 - t; });
      o.marks.splice(o.marks.indexOf(mark), 1);
    }
    // And there it is.
    await animate(420, g, t => { o.seen = Math.max(0.01, easeOut(t)); o.nudge = 1.2 * Math.sin(t * Math.PI * 4) * (1 - t); });
    o.nudge = 0;
    look(own); await wait(900, g);
    p.eyes = 'wide'; await wait(800, g);
    for (const eyes of ['left', 'right', 'center']) { p.eyes = eyes; await wait(480, g); }
    await send(own, false, 1300);
    o.text = spoken('All found').toUpperCase();
    p.eyes = 'closed'; await wait(620, g);
    { const q = o.at(own); fx.star(q.x + CELL * s, q.y, 460); }
    await wait(300, g);
    p.eyes = 'left'; await wait(280, g);
    await animate(260, g, t => { o.open = 1 - t; if (t > 0.1) o.marks = []; });
    props.delete(o); o = null;
    p.eyes = 'center'; await yes(g);
    await wait(500, g);
  } finally {
    if (fly) props.delete(fly);
    if (o) props.delete(o);
    if (isCurrent(g)) Object.assign(p, { variant: null, eyes: 'center' });
  }
  return true;
}

export default {
  label: 'Finds robots',
  size: 'small',
  async idle(g) {
    const me = g.me;
    standHere(me);
    if (!me.anchor) return;
    if (!may(g, 'big') || !await findRobots(g)) await during(g, 'notaask', () => checkItself(g));
  },
};
