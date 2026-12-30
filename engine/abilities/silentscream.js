// Everything startles it. A friend says hi, and it screams, without a sound: the sky runs in waves, and the friend is
// blown askew. And then stands there askew, comes back like that, and says hi again, very quietly this time.
//
// With nobody about it's a note that there are no new messages.
//
// Friends need the host's hooks.playWith (runtime/index.js), and only what every companion has. startled() is the
// scene with every run token, its own first, for the gallery.

import { clockNow } from '../clock.js';
import { env, wait, animate, lerp, clamp, easeOut, easeInOut, isCurrent, readable, may } from '../core.js';
import { cast, setShape, pulse } from '../companion.js';
import { baseOf } from '../travel.js';
import { FLOOR, castleLeft } from '../world.js';
import { hooks, standHere } from '../acts.js';
import { gatherings } from '../activity.js';
import { props } from '../stage.js';
import { drawText, textWidth } from '../pixelfont.js';
import { say, spoken } from '../speech.js';
import * as fx from '../particles.js';
import { free, sameSurface } from './company.js';
import { footing } from './footing.js';
import { skyProp, skyTo, scream, blow, askew } from './skywaves.js';

const AGAIN = 7 * 60000;         // with a friend at most once in this long (ms), at normal activity, whichever of its moves it was
const NEAR = 60;                 // how far off a friend may stand (its pixels)
const FAR = 11;                  // how far one is blown away (its own pixels)

// Whether there's room behind a friend to be blown away.
function room(me, F) {
  const base = baseOf(F.anchor), q = base.geom(), side = Math.sign(F.x - me.x) || 1;
  if (!q || q.at) return false;
  const end = F.x + side * (F.shapes.normal.bw / 2 + FAR + 6) * F.s;
  return end >= q.x1 && end <= (base === FLOOR ? castleLeft() : q.x2);
}

// It jumps, holds its breath, and then there's no holding it.
async function fright(g) {
  const me = g.me, p = me.pose, s = me.s;
  p.eyes = 'wide'; p.variant = 'loud';
  pulse(me, 'stretch');
  await animate(230, g, t => { me.jump = 4 * s * 4 * t * (1 - t); });
  me.jump = 0;
  p.variant = 'mute'; pulse(me, 'squash');
  await animate(520, g, t => { me.rot = 0.03 * Math.sin(clockNow() / 19) * t; });
  me.rot = 0;
}
// Hands before its mouth. Oh dear.
async function sorry(g, dir) {
  const p = g.me.pose;
  p.variant = 'mute'; p.eyes = 'center'; await wait(420, g);
  p.eyes = dir > 0 ? 'right' : 'left'; await wait(520, g);
}

export async function startled([g, fF]) {
  const me = g.me, F = fF.me, p = me.pose;
  standHere(me); standHere(F);
  if (!me.anchor || !F.anchor) return;
  const side = Math.sign(F.x - me.x) || 1, back = side > 0 ? 'left' : 'right';
  let sky = null;
  try {
    p.variant = 'calm'; p.eyes = side > 0 ? 'left' : 'right';      // (it looks the other way)
    F.pose.eyes = back;
    await wait(450, g);
    await say(fF, 'Hi!', 500);
    sky = skyProp(me);
    await fright(g);
    const foot = footing(F);
    let held = 0;
    F.pose.eyes = 'closed';
    await scream(g, 1900, { sky, each: (t, gust) => { held = Math.max(held * 0.995, gust); blow(F, foot, side, held, { far: FAR }); } });
    // Over. The friend stays as it is.
    p.variant = 'calm'; p.eyes = 'center';
    skyTo(g, sky, 0, 900).catch(() => {});
    askew(F, side * 0.6); F.pose.eyes = 'wide';
    await wait(900, g);
    F.pose.eyes = 'closed'; await wait(130, g); F.pose.eyes = 'wide'; await wait(420, g);
    F.pose.eyes = back;
    await sorry(g, side);
    // Back it comes, askew, one little hop after the other.
    const far0 = FAR * F.s;
    for (let k = 0; k < 4; k++) {
      await animate(240, g, t => { foot.by(side * far0 * (1 - (k + easeInOut(t)) / 4)); askew(F, side * 0.6); F.jump += 1.6 * F.s * 4 * t * (1 - t); });
      await wait(70, g);
    }
    await wait(300, g);
    await say(fF, 'hi', 700);
    // Very well. It waves, a little.
    p.variant = 'hi';
    for (let k = 0; k < 3; k++) { me.rot = 0.05; await wait(130, g); me.rot = -0.03; await wait(130, g); }
    me.rot = 0;
    await wait(250, g);
    // And upright again, with a swing.
    await animate(620, g, t => { askew(F, side * 0.6 * Math.cos(t * Math.PI * 2.5) * (1 - t) ** 2); });
    askew(F, 0); F.pose.eyes = 'center';
    p.variant = 'calm'; p.eyes = 'closed'; await wait(450, g);
  } finally {
    if (sky) props.delete(sky);
    if (isCurrent(g)) { Object.assign(me, { rot: 0, jump: 0 }); Object.assign(p, { variant: null, eyes: 'center', pace: 1 }); }
    if (isCurrent(fF)) { Object.assign(F, { rot: 0, jump: 0 }); F.pose.eyes = 'center'; }
  }
}

// A note that slides in over its head: how much of it shows, rot, and how far off its place it is (dx, dy, in the companion's pixels).
function noteProp(me, side) {
  const text = spoken('No new messages'), o = { kind: 'note', owner: me, show: 0, rot: 0, dx: 0, dy: 0, alpha: 1 };
  o.drawFront = () => {
    const s = me.s, r = readable(s), u = Math.max(1, Math.round(r * 0.5)), w = (textWidth(text) + 17) * u, h = 15 * u, ctx = env.ctx;
    const x = clamp(me.x + side * (w / 2 - 12 * s), w / 2 + 2, env.W - w / 2 - 2) + o.dx * s, y = me.y - 23 * s - 3.75 * (r - s) - (1 - o.show) * 6 * s + o.dy * s;
    ctx.save(); ctx.globalAlpha *= o.show;
    ctx.translate(x, y); ctx.rotate(o.rot);
    ctx.fillStyle = '#2A3142'; ctx.fillRect(-w / 2 + u, -h / 2, w - 2 * u, h); ctx.fillRect(-w / 2, -h / 2 + u, w, h - 2 * u);
    ctx.fillStyle = '#FFFFFF'; ctx.fillRect(-w / 2 + u, -h / 2 + u, w - 2 * u, h - 2 * u);
    ctx.fillStyle = '#6FBF8B'; ctx.fillRect(-w / 2 + 4 * u, -2.5 * u, 5 * u, 5 * u);
    drawText(ctx, text, -w / 2 + 12 * u, -3 * u, u, '#2A3142');
    ctx.restore();
  };
  props.add(o);
  return o;
}

async function alone(g) {
  const me = g.me, p = me.pose, s = me.s, side = me.x < env.W / 2 ? 1 : -1;
  let sky = null, note = null;
  try {
    p.variant = 'calm'; p.eyes = 'closed'; await wait(500, g);
    p.eyes = side > 0 ? 'left' : 'right'; await wait(400, g);
    note = noteProp(me, side);
    await animate(260, g, t => { note.show = easeOut(t); });
    await wait(450, g);
    p.eyes = 'up';
    await wait(600, g);
    sky = skyProp(me);
    await fright(g);
    let held = 0;
    await scream(g, 1900, { sky, each: (t, gust) => { held = Math.max(held, gust); note.rot = side * (0.5 * held + 0.05 * Math.sin(clockNow() / 23) * gust); note.dx = side * 6 * held; note.dy = -7 * held; } });
    p.variant = 'calm'; p.eyes = 'center';
    skyTo(g, sky, 0, 900).catch(() => {});
    await wait(700, g);
    await sorry(g, side);
    // The note hangs there crooked, and then comes down.
    const r = note.rot, x = note.dx, y = note.dy;
    p.eyes = 'up';
    await animate(460, g, t => { note.dy = lerp(y, 19, t * t); note.dx = lerp(x, side * 12, t); note.rot = lerp(r, side * 1.4, t); note.show = 1 - 0.7 * clamp(t * 3 - 2, 0, 1); });
    fx.puff(clamp(me.x + side * 26 * s, 0, env.W), me.y, s);
    props.delete(note); note = null;
    pulse(me, 'stretch'); p.eyes = 'wide'; await wait(500, g);
    p.eyes = 'center'; p.variant = 'calm'; await wait(500, g);
  } finally {
    for (const o of [sky, note]) if (o) props.delete(o);
    if (isCurrent(g)) { Object.assign(me, { rot: 0, jump: 0 }); Object.assign(p, { variant: null, eyes: 'center', pace: 1 }); }
  }
}

// Hands to cheeks, mouth wide open. It waits, looks both ways and closes it again.
async function quiet(g) {
  standHere(g.me);
  const { me } = g, { pose: p, target } = me, { variant, pace, eyes } = p;
  try {
    setShape(me, 'normal', 'front');
    p.pace = 0;
    p.variant = 'calm'; await wait(1200, g);
    p.variant = null; await wait(1100, g);
    p.variant = 'loud'; await wait(2200, g);
    p.eyes = 'left'; await wait(1100, g);
    p.eyes = 'right'; await wait(1100, g);
    p.eyes = 'center';
    p.variant = null; await wait(1100, g);
    p.variant = 'calm'; await wait(1300, g);
  } finally {
    Object.assign(p, { variant, pace, eyes });
    me.target = target;
  }
}

export default {
  label: 'Silent scream',
  size: ['small', 'big'],
  async idle(g) {
    if (!may(g, 'big')) return quiet(g);
    const me = g.me;
    standHere(me);
    if (!me.anchor) return;
    setShape(me, 'normal', 'front');
    // A friend only now and then (as the screen's pace for getting together says); asked to (a Show me), whenever there is one.
    const due = !me.idle || clockNow() - (me.metAt ?? -Infinity) > AGAIN * gatherings().wait, off = o => Math.abs(o.x - me.x);
    const F = due && cast.filter(o => free(me, o) && sameSurface(me, o) && off(o) < NEAR * me.s && room(me, o)).sort((a, b) => off(a) - off(b))[0];
    if (F && hooks.playWith?.(me, [F], startled)) { me.metAt = clockNow(); return; }     // together from here
    await alone(g);
  },
};
