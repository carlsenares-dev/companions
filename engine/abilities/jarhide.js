// A glass jar to hide in, an octopus's favorite hideout (real ones squeeze into jars much smaller
// than themselves, and can unscrew the lid from the inside). Now and then it springs up, a jar half
// full of water appears under it in a puff, and it lands on the rim and pours itself in through the
// narrow neck, squeezing thin. Inside, a bubble or two rises, a tentacle curls up out of the jar
// and waves, and it peeks out over the rim, eyes darting, sinks back with a blub, and finally pours
// itself back out and hops down; the jar's gone in a puff.
//
// The jar and getting in and out are shared with its nap (jarnap.js). The jar stands where it
// stands, so it never leaves its spot: up and down is all me.jump.

import { clockNow } from '../clock.js';
import { env, wait, animate, rand, lerp, clamp, easeOut, easeInOut } from '../core.js';
import { setShape, snapShape, pulse } from '../companion.js';
import { standHere } from '../acts.js';
import { baseOf } from '../travel.js';
import { props } from '../stage.js';
import { blit } from '../pixels.js';
import * as fx from '../particles.js';
import { bubbles, waterOf } from './water.js';
import { tentacleProp, rootOf, reachOut, pullBack } from './tentacle.js';

// ---------- the jar ----------
// A glass jar, its bottom middle at (0, 0): the glass (G, its highlights H, the screw thread at its
// neck R), drawn in front of the octopus and see-through; the water inside, a little in front and a
// little behind; and its gold lid (L, l), screwed on `lid.down` (0: off, 1: on), turned `lid.turn`.
const GLASS = { G: '#BFDDEB', H: '#FFFFFF', R: '#9CC8DC' };
const JAR = [
  '...RRRRRRRRRRRR...',
  '...R..........R...',
  '..G............G..',
  '.G..............G.',
  'G................G',
  'G.H..............G',
  'G.H..............G',
  'G.H..............G',
  'G.H..............G',
  'G................G',
  'G................G',
  'G................G',
  'G................G',
  'G................G',
  'G................G',
  'G................G',
  '.GGGGGGGGGGGGGGGG.',
];
const art = (rows, colors, top) => rows.flatMap((row, r) => [...row].flatMap((ch, c) => (ch === '.' ? [] : [[c - row.length / 2, top + r, colors[ch]]])));
const GLASS_PX = art(JAR, GLASS, -JAR.length);
const LID = ['...LLLLLLLLLLLL...', '..lLlLlLlLlLlLlL..'];
const LID_COLORS = { L: '#F2CF62', l: '#B88C2A' };
const LID_PX = [0, 1].map(turn => art(LID.map(row => (turn ? row.replace(/L/g, 'x').replace(/l/g, 'L').replace(/x/g, 'l') : row)), LID_COLORS, -JAR.length - 2));
export const RIM = JAR.length;          // rows from the ground to the top of the jar's neck
const BOTTOM = 1;                       // rows of glass under what's in it
const WATER = { top: -12, bottom: -2, l: -8, r: 7 };   // where the water is (rows and columns)

export function jarProp(me) {
  const j = { kind: 'octoJar', owner: me, alpha: 1, lid: { down: 0, turn: 0, off: 0 }, x: me.x, y: me.y };
  const base = me.anchor && baseOf(me.anchor), q = base?.geom();
  if (q) Object.assign(j, { ledge: base, dx: me.x - q.x1 });                // it stays on its surface if that moves
  const water = (now, a) => {
    const ctx = env.ctx, k = ctx.globalAlpha, s = me.s, w = waterOf(me);
    ctx.globalAlpha = k * a;
    for (let c = WATER.l; c <= WATER.r; c++) {
      const wave = Math.round(Math.sin(c * 0.9 + now / 300) * 0.6);         // its surface laps a little
      ctx.fillStyle = w[1];
      ctx.fillRect(Math.round(j.x + c * s), Math.round(j.y + (WATER.top + wave) * s), s, s);
      ctx.fillStyle = w[2];
      ctx.fillRect(Math.round(j.x + c * s), Math.round(j.y + (WATER.top + wave + 1) * s), s, (WATER.bottom - WATER.top - wave) * s);
    }
    ctx.globalAlpha = k;
  };
  j.draw = now => water(now, 0.35);
  j.drawFront = now => {
    const ctx = env.ctx, a = ctx.globalAlpha, s = me.s;
    water(now, 0.25);
    ctx.globalAlpha = a * 0.9;
    blit(GLASS_PX, j.x, j.y, s, now, null);
    ctx.globalAlpha = a;
    const lid = j.lid;
    if (lid.down > 0 || lid.off > 0) {
      const up = (1 - lid.down) * 6 + lid.off * 4, aside = lid.off * 10 * (lid.side || 1);
      ctx.globalAlpha = a * (lid.off ? 1 - lid.off : Math.min(1, lid.down * 3));
      blit(LID_PX[lid.turn % 2], j.x + Math.round(aside) * s, j.y - Math.round(up) * s, s, now, null);
      ctx.globalAlpha = a;
    }
  };
  props.add(j);
  return j;
}

// ---------- getting in and out ----------
// It springs up and the jar appears under it in a puff, it lands on the rim, and pours itself in
// through the neck, squeezing thin, to sit on the jar's bottom. Returns the jar.
export async function getIn(g) {
  const me = g.me, s = me.s, p = me.pose;
  standHere(me);
  setShape(me, 'normal', 'front');
  snapShape(me);
  p.eyes = 'up';
  pulse(me, 'squash');
  await wait(140, g);
  let jar = null;
  const top = RIM + 5;
  await animate(560, g, t => {
    me.jump = t < 0.6 ? top * s * easeOut(t / 0.6) : lerp(top, RIM, easeInOut((t - 0.6) / 0.4)) * s;
    if (t > 0.35 && !jar) {
      jar = jarProp(me);
      jar.alpha = 0;
      fx.puff(me.x, me.y - 8 * s, s, '#E4F3FA');
    }
    if (jar) jar.alpha = Math.min(1, jar.alpha + 0.12);
  });
  jar.alpha = 1;
  me.jump = RIM * s;
  pulse(me, 'squash');
  p.eyes = 'down';
  await wait(260, g);
  await pour(g, RIM, BOTTOM);
  fx.burst(me.x, me.y - 12 * s, s, waterOf(me).slice(0, 2), 6, 5, 30, 380);
  bubbles(me, me.x, me.y - 10 * s, waterOf(me), 3);
  p.eyes = 'center';
  return jar;
}

// Through the neck, from `from` rows up to `to` (its feet), squeezing thin on the way.
export async function pour(g, from, to) {
  const me = g.me, s = me.s, n = me.shapes.normal;
  const shape = sh => { me.shape = sh; me.target = { ...sh, view: 'front', face: me.face }; };
  await animate(950, g, t => {
    const u = easeInOut(t), squeeze = Math.sin(Math.PI * t);
    me.jump = lerp(from, to, u) * s;
    shape({ bw: Math.round(n.bw - 5 * squeeze), bh: Math.round(n.bh + 3 * squeeze), leg: n.leg });
  });
  shape({ ...n });
}

// Out again: it pours itself up out of the neck and hops down, and the jar's gone in a puff.
export async function getOut(g, jar) {
  const me = g.me, s = me.s, p = me.pose;
  setShape(me, 'normal', 'front');
  snapShape(me);
  p.eyes = 'up';
  await pour(g, me.jump / s, RIM);
  pulse(me, 'squash');
  await wait(180, g);
  p.eyes = 'down';
  const from = me.jump;
  await animate(480, g, t => {
    me.jump = lerp(from, 0, t) + 4 * 5 * s * t * (1 - t);
    if (t > 0.5 && props.has(jar)) { props.delete(jar); fx.puff(me.x, me.y - 8 * s, s, '#E4F3FA'); }
  });
  props.delete(jar);
  me.jump = 0;
  pulse(me, 'squash');
  p.eyes = 'center';
  await wait(120, g);
}

// ---------- hiding ----------
const AGAIN = [60000, 160000];   // ms between hidings, on its own

export default {
  label: 'Hides in a jar and peeks out',
  async idle(g) {
    const me = g.me, s = me.s, p = me.pose, now = clockNow();
    if (me.idle && now < (me.jarAgain || 0)) return;        // not long ago (asked to, a Show me, always)
    me.jarAgain = now + rand(...AGAIN);
    let jar = null, wave = null;
    try {
      jar = await getIn(g);
      await wait(500, g);
      // A bubble or two, and a tentacle curls up out of the jar and waves.
      bubbles(me, me.x + 2 * s, me.y - 12 * s, waterOf(me), 2);
      const dir = Math.random() < 0.5 ? 1 : -1, tip = { x: jar.x + dir * 3 * s, y: jar.y - (RIM + 6) * s };
      wave = tentacleProp(me, { from: () => rootOf(me, dir), to: () => ({ x: tip.x + Math.sin(clockNow() / 160) * 2 * s, y: tip.y }), bend: -dir * 0.25 });
      await reachOut(g, wave, 380);
      wave.curl = 1;
      p.eyes = dir > 0 ? 'right' : 'left';
      await wait(1400, g);
      await pullBack(g, wave, 300);
      wave = null;
      await wait(400, g);
      // It peeks out over the rim, eyes darting, and sinks back down with a blub.
      const peek = RIM - 9;
      await animate(700, g, t => { me.jump = lerp(BOTTOM, peek, easeInOut(t)) * s; });
      for (const e of ['left', 'right', 'left', 'center']) { p.eyes = e; await wait(rand(450, 750), g); }
      p.blink = true; await wait(140, g); p.blink = false;
      await animate(450, g, t => { me.jump = lerp(peek, BOTTOM, easeInOut(t)) * s; });
      bubbles(me, me.x, me.y - 10 * s, waterOf(me), 4);
      await wait(rand(1200, 2200), g);
      await getOut(g, jar);
      jar = null;
    } finally {
      if (wave) props.delete(wave);
      if (jar) props.delete(jar);
      me.jump = 0;
      me.shape = { ...me.shapes.normal };
      p.blink = false;
    }
  },
};
