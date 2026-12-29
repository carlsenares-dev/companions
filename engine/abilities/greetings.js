// Saying hello in other languages (Duo): it turns to you, waves a wing and says hello in one of
// the languages it teaches ("¡Hola!", "Bonjour!", "Ciao!", "Hallo!", ...), with a happy little hop.
// Now and then it picks a friend standing about on the same surface and gives it a quick lesson
// instead: it walks over and greets the friend, who turns and says it back (Duo cheers, confetti!)
// or just looks puzzled ("?") and gets the meaningful look and the word once more, slowly, until
// it says it right.
//
// The greetings are the words themselves, the same in every language: they're picked from a list
// that isn't marked with saying(), so tools/strings.mjs doesn't collect them and no language's table
// translates them (spoken() keeps a text it has no translation for as written). Playing with the
// friend needs the host's hooks.playWith (runtime/index.js), and only what every companion has.

import { clockNow } from '../clock.js';
import { wait, chance, pick } from '../core.js';
import { cast, setShape, pulse, fits } from '../companion.js';
import { hooks, standHere, happyHop } from '../acts.js';
import { travelTo, baseOf } from '../travel.js';
import { FLOOR, castleLeft } from '../world.js';
import { gatherings } from '../activity.js';
import { say } from '../speech.js';
import { confetti } from './confetti.js';

const HELLOS = ['¡Hola!', 'Bonjour!', 'Ciao!', 'Hallo!', 'Olá!', 'Hej!', 'Привет!', 'Konnichiwa!'];
const AGAIN = 3 * 60000;         // on its own, a lesson with a friend at most once in this long (ms), at normal activity
const NEAR = 150;                // how far away a friend can be (its pixels)
const GAP = 4;                   // between them for the lesson (its pixels, besides their own widths)
const OUT = 2.4, IN = 1.6;       // its wing waving, out and in (arm angles)

// Free for a lesson: on screen, standing about on the same surface not far off (not upside down,
// nor evil).
const free = (me, o) => o !== me && o.alpha > 0.5 && o.anchor && o.anchor.rest !== 'hang' && !o.moving && !o.held && !o.sleeping
  && !o.atHome && !o.dancing && !o.evil && baseOf(o.anchor).id === baseOf(me.anchor).id && Math.abs(o.x - me.x) < NEAR * me.s;

// It waves a wing while it says hello: facing you, beak open; side-on, the near wing, forward.
async function hello(g, word, ms = 1300) {
  const me = g.me, p = me.pose, side = me.view === 'side', way = side ? -1 : 1;
  const said = say(g, word, ms);
  said.catch(() => {});
  p.variant = side ? null : 'talk';
  try {
    for (let k = 0; k < 3; k++) { p.armR = way * OUT; await wait(170, g); p.armR = way * IN; await wait(150, g); }
    p.armR = 'side';
    await said;
  } finally { p.variant = null; p.armR = 'side'; }
}

// Hello to you: facing front, a wave and a hop.
async function greetYou(g) {
  const me = g.me;
  standHere(me);
  setShape(me, 'normal', 'front');
  me.pose.eyes = 'center';
  await wait(200, g);
  await hello(g, pick(HELLOS));
  me.pose.variant = 'joy';
  await happyHop(g, 1);
  me.pose.variant = null;
}

// The lesson: Duo (gD) walks over to the friend (gF) and greets it, and the friend says it back,
// maybe after a puzzled try. (Exported for the gallery's strip of it.)
export async function lesson(gD, gF) {
  const duo = gD.me, friend = gF.me, s = duo.s, word = pick(HELLOS);
  standHere(duo); standHere(friend);
  const base = baseOf(friend.anchor), q = base.geom();
  if (!q || !fits(duo, base)) { await greetYou(gD); return; }      // (no room there: hello to you, then)
  // Over beside the friend, on the side it comes from if there's room.
  const gap = (duo.shapes.side.bw + friend.shapes.side.bw) / 2 + GAP, hi = (base === FLOOR ? castleLeft() : q.x2) - 8 * s, lo = q.x1 + 8 * s;
  const from = Math.sign(duo.x - friend.x) || 1, side = [from, -from].find(k => friend.x + k * gap * s >= lo && friend.x + k * gap * s <= hi);
  if (!side) { await greetYou(gD); return; }
  friend.pose.eyes = side > 0 ? 'right' : 'left';
  if (Math.abs(duo.x - (friend.x + side * gap * s)) > 2 * s) await travelTo({ ledge: base, dx: friend.x + side * gap * s - q.x1, rest: 'stand' }, gD);
  if (!duo.anchor || baseOf(duo.anchor).id !== base.id) return;      // (it couldn't get there)
  // They turn to each other.
  const dir = -side;
  setShape(duo, 'side', 'side', dir);
  setShape(friend, 'side', 'side', -dir);
  duo.pose.eyes = dir > 0 ? 'right' : 'left';
  friend.pose.eyes = dir > 0 ? 'left' : 'right';
  await wait(300, gD);
  await hello(gD, word);
  // The friend tries. Puzzled, it gets the meaningful look and the word again, slowly.
  if (chance(0.4)) {
    pulse(friend, 'squash');
    await say(gF, '?', 900);
    setShape(duo, 'normal', 'front');
    duo.pose.variant = 'stare';
    await wait(900, gD);
    duo.pose.variant = null;
    setShape(duo, 'side', 'side', dir);
    await hello(gD, word, 1800);
  }
  friend.pose.eyes = 'center';
  await say(gF, word, 1200);
  // It got it!
  setShape(duo, 'normal', 'front');
  Object.assign(duo.pose, { variant: 'joy', eyes: 'center', armL: 'up', armR: 'up' });
  confetti((duo.x + friend.x) / 2, duo.y - 8 * duo.s, duo.s, 18);
  setShape(friend, 'normal', 'front');
  await Promise.all([happyHop(gD, 2), happyHop(gF, 2)]);
  Object.assign(duo.pose, { variant: null, armL: 'side', armR: 'side' });
}

export default {
  label: 'Many hellos',
  size: ['small', 'medium'],
  async idle(g) {
    // On its own a friend only now and then (and less often, or never, as the screen's pace for
    // getting together says); asked to (Show me), it always looks for one.
    const me = g.me, due = !me.idle || clockNow() - (me.lessonAt ?? -Infinity) > AGAIN * gatherings().wait;
    if (!me.anchor) return;
    const friend = due && chance(me.idle ? 0.5 : 1) && cast.filter(o => free(me, o)).sort((a, b) => Math.abs(a.x - me.x) - Math.abs(b.x - me.x))[0];
    if (friend && hooks.playWith?.(me, [friend], ([gD, gF]) => lesson(gD, gF))) { me.lessonAt = clockNow(); return; }
    await greetYou(g);
  },
};
