// Starting up (Tux). Lights out, and then line by line, as Linux does it, on a little black screen over its head: its
// eyes, they go round once. OK. Its beak, clack. OK. Its wings. OK. Its feet... The light runs to and fro. It looks
// down: belly. It leans over a little: belly. A little more. A little more than that. It just catches itself, and
// falls flat on it. And there, behind it, two feet are kicking in the air. There they are! OK.
//
// Along the top of the screen stands a row of tiny ones, as Linux shows one for every core. They do everything along
// with it, falling over included.

import { env, tick, wait, animate, clamp, easeOut, isCurrent, readable } from '../core.js';
import { clockNow } from '../clock.js';
import { setShape, pulse } from '../companion.js';
import { baseOf } from '../travel.js';
import { standHere } from '../acts.js';
import { props } from '../stage.js';
import { sprite } from '../pixels.js';
import { spoken } from '../speech.js';
import { drawText, textWidth } from '../pixelfont.js';
import * as fx from '../particles.js';
import { popIn, unitOf } from './badge.js';
import { flop, getUp } from './slide.js';
import { itsTurn } from './nowandthen.js';
import { headTop } from './ontop.js';
import { drawTurned } from './weapons.js';

const DARK = '#0D0E12', EDGE = '#3A3D48', TEXT = '#D9DCE3', DIM = '#80848F', OK = '#4ADE80', RED = '#F2555A';
const PITCH = 8, PAD = 4, STATUS = 25;      // the screen's own pixels: from line to line, round the text, and what "[ OK ]" takes
const CORES = 4, CORE = 11;                 // how many tiny ones stand on it, and from one to the next
const OVER = 3;                             // how far over its head the screen hangs, hat and all (Tux's pixels)

// A tiny one, its feet at (0, 0): as it stands, its eyes shut, its beak open, its wings out.
const tiny = rows => sprite(rows, { B: '@B', W: '@W', E: '@E', Y: '@Y', y: '@y', K: '#18181D' }, -4, -7);
const TINY = {
  stand: tiny(`
...BBB...
..BEBEB..
..BYYYB..
..WyyyW..
.BWWWWWB.
.BWWWWWB.
..BWWWB..
..YY.YY..`),
  shut: tiny(`
...BBB...
..BBBBB..
..BYYYB..
..WyyyW..
.BWWWWWB.
.BWWWWWB.
..BWWWB..
..YY.YY..`),
  beak: tiny(`
...BBB...
..BEBEB..
..BYYYB..
..WKKKW..
.BWyyyWB.
.BWWWWWB.
..BWWWB..
..YY.YY..`),
  wings: tiny(`
B..BBB..B
BBBEBEBBB
..BYYYB..
..WyyyW..
..WWWWW..
..WWWWW..
..BWWWB..
..YY.YY..`),
};
// A foot, seen from below, kicking from (0, 0).
const FOOT = sprite(`
FFF
FFF
.f.
.f.`, { F: '@F', f: '@f' }, -1, -3);

// The screen as a prop: `open` 0..1, its lines { text, ok } with a light that runs while one isn't done, the tiny ones.
// It stands over the place where Tux stands, or beside it where there's no room over it.
function screenProp(me, words, dir) {
  const u = unitOf(readable(me.s)), head = Math.max(15, (me.y - headTop(me).y) / me.s) + OVER, wide = Math.max(CORES * CORE, STATUS + Math.max(...words.map(w => textWidth(w)))) + 2 * PAD, high = words.length * PITCH + 2 * PAD - 2;
  const prop = { kind: 'startscreen', owner: me, open: 0, lines: [], cores: Array.from({ length: CORES }, () => ({ look: 'shut', turn: 0, up: 0, size: 0 })), drawFront(now) {
    if (prop.open <= 0) return;
    const ctx = env.ctx, s = me.s, W = wide * u, H = high * u, reach = 10 * u;
    const above = me.y - head * s - H - reach >= 2;
    const x = Math.round(clamp(above ? me.x - W / 2 : me.x - dir * (11 * s + W / 2) - W / 2, 2, Math.max(2, env.W - W - 2)));
    const y = Math.round(above ? me.y - head * s - H : Math.max(2 + reach, me.y - 6 * s - H));
    // It comes on as a line of light that opens, as screens do.
    const h = Math.max(u, H * clamp(prop.open * 2 - 1, 0, 1)), w = W * clamp(prop.open * 2, 0, 1), top = y + (H - h) / 2;
    ctx.fillStyle = EDGE; ctx.fillRect(x + (W - w) / 2, top, w, h);
    if (h <= 2 * u) { ctx.fillStyle = '#FFFFFF'; ctx.fillRect(x + (W - w) / 2, top, w, h); return; }
    ctx.fillStyle = DARK; ctx.fillRect(x + u, top + u, W - 2 * u, h - 2 * u);
    if (prop.open < 1) return;
    prop.lines.forEach((line, i) => {
      const ly = y + (PAD + i * PITCH) * u, lx = x + PAD * u;
      // The brackets (the pixel font has none), and between them how far it is.
      ctx.fillStyle = TEXT;
      for (const [bx, foot] of [[0, 0], [20, -1]]) { ctx.fillRect(lx + bx * u, ly, u, 5 * u); for (const r of [0, 4]) ctx.fillRect(lx + (bx + foot) * u, ly + r * u, 2 * u, u); }
      if (line.ok) drawText(ctx, 'OK', lx + 7 * u, ly, u, OK);
      else {
        // The light, to and fro between the brackets.
        const k = Math.abs((now / 110) % 10 - 5);
        for (let c = 0; c < 6; c++) { const near = 1 - Math.abs(c - k) / 1.6; if (near > 0) { ctx.globalAlpha = 0.35 + 0.65 * near; ctx.fillStyle = RED; ctx.fillRect(lx + Math.round(4.5 + c * 2.3) * u, ly + 2 * u, 2 * u, 2 * u); ctx.globalAlpha = 1; } }
      }
      drawText(ctx, line.text, lx + STATUS * u, ly, u, line.ok ? TEXT : DIM);
    });
    prop.cores.forEach((q, i) => {
      if (q.size <= 0) return;
      ctx.save();
      ctx.translate(Math.round(x + W / 2 + (i - (CORES - 1) / 2) * CORE * u), y - q.up * u); ctx.scale(q.size, q.size);
      // Falling over, one goes round the foot it falls over, not round its middle.
      const off = Math.sign(q.turn) * 3 * u * Math.min(1, Math.abs(q.turn) * 3);
      ctx.translate(off, 0); ctx.rotate(q.turn); ctx.translate(-off, 0);
      drawTurned(TINY[q.look], u / 2, -u / 2, u, 0, me.look, now);
      ctx.restore();
    });
  } };
  props.add(prop);
  return prop;
}

export async function startUp(g) {
  const me = g.me, s = me.s, p = me.pose;
  standHere(me);
  if (!me.anchor) return;
  // It will fall over to the side with more room.
  const q = baseOf(me.anchor).geom(), dir = !q || Math.min(q.x2, env.W) - me.x >= me.x - Math.max(q.x1, 0) ? 1 : -1;
  const words = [spoken('Eyes'), spoken('Beak'), spoken('Wings'), spoken('Feet')];
  const screen = screenProp(me, words, dir), all = f => screen.cores.forEach(f);
  let feet = null;
  const line = async text => { const l = { text, ok: false }; screen.lines.push(l); await wait(300, g); return l; };
  const done = async l => { l.ok = true; await wait(220, g); };
  try {
    // Lights out.
    setShape(me, 'normal', 'front');
    p.eyes = 'closed';
    await animate(360, g, t => { me.bob = 0.8 * s * easeOut(t); });
    await animate(300, g, t => { screen.open = t; });
    await animate(360, g, t => all((c, i) => { c.size = clamp(popIn(clamp(t * 2 - i * 0.25, 0, 1)), 0, 1.15); }));
    // Eyes. They go round once.
    let l = await line(words[0]);
    me.bob = 0;
    p.eyes = 'wide'; all(c => { c.look = 'stand'; });
    await wait(200, g);
    for (const eyes of ['left', 'up', 'right', 'down']) { p.eyes = eyes; await wait(130, g); }
    p.eyes = 'center';
    await done(l);
    // Beak. Clack, clack.
    l = await line(words[1]);
    for (let i = 0; i < 3; i++) {
      p.swap = { y: 'B' }; all(c => { c.look = 'beak'; });
      await wait(140, g);
      p.swap = null; all(c => { c.look = 'stand'; });
      await wait(90, g);
    }
    await done(l);
    // Wings.
    l = await line(words[2]);
    for (let i = 0; i < 3; i++) {
      p.armL = p.armR = 2.3; all(c => { c.look = 'wings'; });
      await animate(120, g, t => { me.jump = 2 * s * Math.sin(Math.PI * t / 2); all(c => { c.up = 2 * Math.sin(Math.PI * t / 2); }); });
      p.armL = p.armR = 0.5; all(c => { c.look = 'stand'; });
      await animate(120, g, t => { me.jump = 2 * s * Math.cos(Math.PI * t / 2); all(c => { c.up = 2 * Math.cos(Math.PI * t / 2); }); });
    }
    me.jump = 0; p.armL = p.armR = 'side';
    await done(l);
    // Feet. Feet?
    l = await line(words[3]);
    p.eyes = 'down';
    await wait(520, g);
    setShape(me, 'side', 'side', dir);
    p.eyes = 'down';
    await wait(320, g);
    const lean = (to, ms) => { const from = me.rot; return animate(ms, g, t => { me.rot = from + (dir * to - from) * easeOut(t); all(c => { c.turn = me.rot; }); }); };
    await lean(0.16, 240); await wait(240, g);
    await lean(0.3, 240); await wait(280, g);
    await lean(0.48, 320);
    // Whoa.
    p.eyes = 'wide';
    p.armL = p.armR = 'reach';
    const from = me.rot;
    await animate(620, g, t => { me.rot = from + dir * 0.06 * Math.sin(t * Math.PI * 6); all(c => { c.turn = me.rot; }); p.armR = Math.floor(t * 8) % 2 ? 'up' : 'reach'; });
    p.armL = p.armR = 'side';
    await lean(0, 240);
    p.eyes = 'closed';
    await wait(340, g);
    p.eyes = 'center';
    // Bump.
    const falls = domino(g, screen, dir);
    falls.catch(() => {});
    await flop(g, dir);
    pulse(me, 'squash');
    await wait(360, g);
    // There they are!
    feet = feetProp(me);
    p.swap = { F: 'B', f: 'B' };
    p.eyes = 'wide';
    await animate(520, g, t => { feet.up = Math.min(1, t * 2); });
    await falls;
    p.eyes = 'closed';
    fx.star(me.x - me.face * 8 * s, me.y - 10 * s, 520);
    await done(l);
    all((c, i) => { c.look = i % 2 ? 'stand' : 'shut'; });
    await wait(1000, g);
    await animate(200, g, t => { feet.up = 1 - t; });
    props.delete(feet); feet = null; p.swap = null;
    p.eyes = 'center';
    await getUp(g);
    setShape(me, 'normal', 'front');
    // The screen goes off with a last look at them, all standing again.
    await animate(320, g, t => all((c, i) => { c.look = 'stand'; c.turn = c.fell * (1 - easeOut(clamp(t * 2 - (CORES - 1 - i) * 0.3, 0, 1))); }));
    await wait(300, g);
    await animate(180, g, t => all(c => { c.size = 1 - t; }));
    await animate(220, g, t => { screen.open = 1 - t; });
    p.eyes = 'closed';
    fx.star(me.x + dir * 5 * s, me.y - 16 * s, 500);
    await wait(200, g);
  } finally {
    props.delete(screen);
    if (feet) props.delete(feet);
    p.swap = null;                                     // (resetPose leaves it, also when something else has begun)
    if (isCurrent(g)) {
      Object.assign(me, { rot: 0, jump: 0, bob: 0, rotAround: 'feet' });
      Object.assign(p, { eyes: 'center', armL: 'side', armR: 'side', legs: 'stand', variant: null });
      setShape(me, 'normal', 'front');
    }
  }
  await wait(200, g);
}

// The tiny ones go down one against the other; the last one goes all the way.
async function domino(g, screen, dir) {
  const row = dir > 0 ? screen.cores : [...screen.cores].reverse();
  await wait(250, g);
  const t0 = clockNow(), to = row.map((_, i) => (i === row.length - 1 ? Math.PI / 2 : 0.95));
  for (;;) {
    const ms = clockNow() - t0;
    row.forEach((c, i) => { const t = clamp((ms - i * 90) / 170, 0, 1); c.turn = c.fell = dir * to[i] * t * t; });
    if (ms > row.length * 90 + 170) return;
    await tick(g);
  }
}

// Its feet, up in the air behind it while it lies on its belly.
function feetProp(me) {
  const prop = { kind: 'tuxfeet', owner: me, up: 0, drawFront(now) {
    if (me.pose.variant !== 'slide' || prop.up <= 0) return;
    const s = me.s, x = me.x - me.face * 7 * s, y = me.y - 4 * s, a = -me.face * (1.9 - 1.6 * prop.up);
    for (const k of [1, 0]) drawTurned(FOOT, x + me.face * k * 3 * s, y, s, a + 0.45 * Math.sin(now / 95 + k * Math.PI) * prop.up, me.look, now);
  } };
  props.add(prop);
  return prop;
}

export default {
  label: 'Starts up',
  size: 'big',
  async idle(g) {
    if (itsTurn(g.me, 'startsup', 8, 16)) await startUp(g);
  },
};
