// Nothing there but a log (Nessie). Every sighting of her has been explained away since: a floating
// log, a few ducks in a row, an upturned boat. She knows. As soon as somebody looks closely she's
// gone with a splash, and there's a log in her water. The friend who came to see says so, looks
// away, and up she comes behind its back, grinning; it looks again, and there are ducks. Alone she
// practises, and the mouse pointer coming close gets the log too, with two eyes looking out beside
// it now and then to see whether it has gone.
//
// Friends need the host's hooks.playWith (runtime/index.js), and only what every companion has.

import { clockNow } from '../clock.js';
import { tick, wait, animate, chance, isCurrent, still } from '../core.js';
import { cast, setShape, pulse } from '../companion.js';
import { travelTo } from '../travel.js';
import { hooks, standHere } from '../acts.js';
import { gatherings } from '../activity.js';
import { target } from '../pointer-moves.js';
import { calm, working } from '../pointer.js';
import { say, saying } from '../speech.js';
import * as fx from '../particles.js';
import { another } from './another.js';
import { free, beside, sameSurface } from './company.js';
import { apart, together, headTo, thingTo, thingsTo, bubble, plop, HUMPS, PEEK, GONE, UP } from './lochparts.js';

const AGAIN = 3 * 60000;         // friends come to look at most once in this long (ms), at normal activity
const NEAR = 28;                 // a pointer this close (her pixels) is looking at her
const HOLD = 16000;              // ms she stays a log for a pointer that stays, at most

// What there is to see instead of her, and what the friend says to it, first and the second time.
const GUISES = [
  { item: 'log', just: saying('Just a log.'), now: saying('A log now?') },
  { item: 'ducks', just: saying('Just some ducks.'), now: saying('Ducks now?') },
  { item: 'boat', just: saying('Just an old boat.'), now: saying('A boat now?') },
];

// Gone, in no time, and something quite ordinary comes up where she was.
async function hide(g, loch, item) {
  const me = g.me;
  me.pose.eyes = 'wide';
  await wait(120, g);
  const humps = thingsTo(g, loch, 0, { ms: 170, gap: 40 });
  humps.catch(() => {});
  await headTo(g, GONE, 230);
  plop(me, 3, 0.8);
  await humps;
  const thing = { item, at: -1, up: 0, bobs: true };
  loch.things = [thing];
  await thingTo(g, loch, thing, 1, 320);
  return thing;
}

// Two eyes beside it: left, right. Has it gone?
async function peek(g, looks = ['left', 'right'], ms = 420) {
  const p = g.me.pose;
  bubble(g.me, 3, 2);
  p.eyes = looks[0];
  await headTo(g, PEEK, 260);
  for (const e of looks) { p.eyes = e; await wait(ms, g); }
}

// Up she comes again, very pleased with herself.
async function grin(g, loch, thing, ms = 900) {
  const me = g.me, p = me.pose;
  const down = thingTo(g, loch, thing, 0, 240);
  down.catch(() => {});
  p.eyes = 'closed';
  plop(me, 3);
  await headTo(g, UP, 300);
  await down;
  loch.things = HUMPS().map(h => ({ ...h, up: 0 }));
  const up = thingsTo(g, loch, 1, { ms: 260, gap: 90 });
  up.catch(() => {});
  me.rotAround = 'feet';
  await animate(ms, g, t => { me.rot = 0.045 * Math.sin(t * Math.PI * 6) * Math.sin(Math.PI * t); });
  me.rot = 0;
  await up;
}

async function alone(g) {
  const me = g.me, p = me.pose;
  setShape(me, 'normal', 'front');
  const loch = apart(me);
  try {
    p.eyes = 'left'; await wait(300, g);
    p.eyes = 'center'; await wait(300, g);
    const thing = await hide(g, loch, another(me, 'justalog', GUISES).item);   // (somebody's looking!)
    await wait(1500, g);
    await peek(g);
    p.eyes = 'center'; await wait(300, g);
    await grin(g, loch, thing);
    await say(g, 'Hee hee!', 900);
  } finally { together(me, loch); p.eyes = 'center'; }
}

// The friend comes to see for itself; it never sees her. Every run token: hers first.
export async function nothingThere([g, gF]) {
  const me = g.me, F = gF.me, p = me.pose, order = [...GUISES].sort(() => Math.random() - 0.5);
  // The friend's part of it; should it be called away meanwhile, she goes on without it.
  const friend = async play => { if (isCurrent(gF)) { try { await play(gF); } catch (e) { still(g); if (isCurrent(gF)) throw e; } } };
  const toward = () => (me.x < F.x ? 'left' : 'right'), away = () => (me.x < F.x ? 'right' : 'left');
  standHere(me);
  if (!me.anchor) return;
  setShape(me, 'normal', 'front', Math.sign(F.x - me.x) || me.face);
  await wait(me.face === Math.sign(F.x - me.x) ? 60 : 420, g);
  const loch = apart(me);
  try {
    await friend(async o => {
      F.pose.eyes = toward();
      pulse(F, 'stretch');
      await say(o, 'Was that...?', 900);
    });
    let thing = await hide(g, loch, order[0].item);
    await friend(async o => {
      const spot = beside(me, Math.sign(F.x - me.x) || 1);
      if (spot && (!sameSurface(me, F) || Math.abs(F.x - me.x) > (me.shape.bw / 2 + 14) * me.s)) await travelTo(spot, o);
      F.pose.eyes = toward();
      await wait(700, o);
      await say(o, order[0].just, 1100);
      F.pose.eyes = away();
      await wait(250, o);
    });
    // Behind its back...
    await grin(g, loch, thing, 1000);
    p.eyes = F.x < me.x ? 'left' : 'right';
    await wait(260, g);
    // It looks again.
    await friend(async o => { F.pose.eyes = toward(); await wait(60, o); });
    thing = await hide(g, loch, order[1].item);
    await friend(async o => {
      F.pose.eyes = 'wide';
      pulse(F, 'stretch');
      await wait(420, o);
      F.pose.eyes = toward();
      await say(o, order[1].now, 1200);
      F.pose.eyes = 'closed'; await wait(200, o);
      F.pose.eyes = 'center'; await wait(300, o);
    });
    await peek(g, [F.x < me.x ? 'left' : 'right'], 500);
    const giggle = say(g, 'Hee hee!', 1100);
    giggle.catch(() => {});
    await grin(g, loch, thing);
    if (isCurrent(gF)) fx.star(F.x, (F.bbox?.t ?? F.y - 14 * F.s) - 2 * F.s, 500);
    await giggle;
  } finally { together(me, loch); p.eyes = 'center'; }
}

// The pointer comes close: a log. While it stays there her eyes come up now and then to see.
async function play(g, { shown }) {
  const me = g.me, p = me.pose, s = me.s;
  if (!target(me, shown)) return;
  setShape(me, 'normal', 'front');
  const loch = apart(me), thing = await hide(g, loch, another(me, 'justalog', GUISES).item).catch(e => { together(me, loch); throw e; });
  const watching = () => { const q = target(me, shown); return !!q && Math.hypot(q.x - me.x, q.y - (me.y - 7 * s)) < NEAR * s; };
  const busy = () => !shown && (working() || !calm());
  try {
    const t0 = clockNow(), most = shown ? 5200 : HOLD;
    let next = t0 + 2200;
    while (clockNow() - t0 < most && !busy() && (watching() || clockNow() - t0 < 2600)) {
      await tick(g);
      if (clockNow() < next) continue;
      const q = target(me, shown);
      await peek(g, [q && q.x < me.x ? 'left' : 'right', 'up'], 380);
      if (watching()) await headTo(g, GONE, 160);
      next = clockNow() + 2400;
    }
    await grin(g, loch, thing, busy() ? 200 : 900);
  } finally { together(me, loch); p.eyes = 'center'; }
}

export default {
  label: 'Plays log',
  size: ['small', 'medium'],
  pointer: { size: 'small', again: [50, 130], play },
  async idle(g) {
    const me = g.me;
    standHere(me);
    if (!me.anchor) return;
    const due = !me.idle || clockNow() - (me.logAt ?? -Infinity) > AGAIN * gatherings().wait;
    const friend = due && chance(me.idle ? 0.6 : 1) ? cast.filter(o => free(me, o) && Math.abs(o.y - me.y) < 60 * me.s)
      .sort((a, b) => Math.abs(a.x - me.x) - Math.abs(b.x - me.x))[0] : null;
    if (friend && hooks.playWith?.(me, [friend], nothingThere, { alone: true })) { me.logAt = clockNow(); return; }   // together from here
    await alone(g);
  },
};
