// Holding hands with the capybara, as sea otters hold hands so they don't drift apart: with the
// capybara on screen and free, the otter goes over to it. Most often the capybara makes its hot
// spring big enough for two (onsen.js) and settles in up to its chin; the otter hops in beside it,
// turns onto its back and floats over, reaches out and takes its paw, hearts float up, and the two
// of them doze off together, holding hands, while the steam rises. Now and then (and when there's no
// room for the spring) the capybara lies down like a loaf instead, and the otter climbs up onto
// its back and naps there on its own back, the capybara dozing too. Then the otter wakes, waves,
// and off it goes.
//
// Playing together needs the host's hooks.playWith (runtime/index.js); hands() and nap() are the
// meeting itself, with both run tokens (the otter's first), for the gallery.

import { clockNow } from '../clock.js';
import { wait, animate, rand, chance, lerp, tick } from '../core.js';
import { cast, setShape, snapShape } from '../companion.js';
import { travelTo, baseOf } from '../travel.js';
import { hooks, standHere } from '../acts.js';
import { gatherings } from '../activity.js';
import * as fx from '../particles.js';
import { splash } from './water.js';
import { pond, pondRoom, walkOver, rise, waterLine, waterOf, shakeDry } from './pond.js';
import { soakIn, soakOut, springSign } from './onsen.js';
import { loafDown, loafUp } from './loaf.js';
import { free, beside } from './company.js';
import { topLedge, headTop } from './ontop.js';
import { onBack, floatHeight, bobbing, floatOut } from './backfloat.js';

const AGAIN = 2.5 * 60000;            // at most once in this long (ms), at normal activity
const R = 21;                         // the spring for two: its water either side of its middle (their pixels)
const APART = 19;                     // the otter's middle from the capybara's, holding paws (their pixels)
const DOZE = [4500, 6500];            // how long they doze off together (ms)

// Waits for all of them, then passes on the first error (one of them was interrupted).
async function both(...runs) {
  const out = await Promise.allSettled(runs);
  const bad = out.find(r => r.status === 'rejected');
  if (bad) throw bad.reason;
}

// They doze off together for a while: eyes shut, z's rising off both of them, the otter bobbing.
async function doze(gO, gC, base) {
  const otter = gO.me, capy = gC.me, end = clockNow() + rand(...DOZE);
  otter.pose.eyes = 'closed'; capy.pose.eyes = 'closed';
  let nextZ = clockNow() + 600, k = 0;
  while (clockNow() < end) {
    await tick(gO);
    const now = clockNow();
    if (base !== null) bobbing(otter, base, now);
    if (now > nextZ) {
      nextZ = now + 900;
      const who = k++ % 2 ? capy : otter, q = headTop(who);
      fx.zed(q.x, q.y - who.s, who.s);
    }
  }
  otter.pose.eyes = 'center'; capy.pose.eyes = 'center';
}

// A wave goodbye, standing up: its paw up by its head, down, up again.
async function waveBye(g, toward) {
  const me = g.me, p = me.pose;
  setShape(me, 'normal', 'front');
  await wait(250, g);
  for (let k = 0; k < 3; k++) { p.variant = toward > 0 ? 'throwR' : 'throwL'; await wait(220, g); p.variant = null; await wait(180, g); }
}

// In the hot spring, holding paws.
export async function hands(gO, gC) {
  const otter = gO.me, capy = gC.me, s = capy.s;
  standHere(otter); standHere(capy);
  if (!otter.anchor || !capy.anchor) return;
  const side = Math.sign(otter.x - capy.x) || 1;                 // the otter's side of the capybara
  // Room for the spring for two, the capybara in its near end and the otter in the far one.
  const room = pondRoom(capy, R + 6, capy.x + side * (APART / 2) * s);
  if (!room) return nap(gO, gC);
  const base = room.ledge, q = base.geom(), mid = room.x, capyX = mid - side * (APART / 2) * s;
  const rim = { ledge: base, dx: mid + side * (R + 5) * s - q.x1, rest: 'stand' };
  let prop = null;
  // The capybara goes to its end and makes the spring; the otter comes over to the far rim.
  await both(
    (async () => {
      await walkOver(gC, base, capyX);
      setShape(capy, 'normal', 'front');
      await wait(200, gC);
      prop = pond(capy, base, capy.x + side * (APART / 2) * s, { r: R, look: 'spring' });
      await rise(gC, prop);
      await soakIn(gC, prop);
      springSign(capy, prop.x, capy.bbox ? capy.bbox.t - 4 * s : capy.y - 16 * s);
    })(),
    (async () => {
      await travelTo(rim, gO);
      setShape(otter, 'side', 'side', -side);
      await wait(300, gO);
    })(),
  );
  // (If it didn't get there, the capybara just has a soak on its own.)
  if (!otter.anchor || baseOf(otter.anchor).id !== base.id) {
    await wait(rand(3000, 5000), gC);
    capy.pose.variant = null;
    return soakOut(gC, prop);
  }
  // In it hops, over the rim, onto its back, and it floats over to the capybara.
  const x0 = otter.x, otterX = () => prop.x + side * (APART / 2) * s;
  let h = 0;
  otter.moving = true;
  try {
    await animate(520, gO, t => { otter.x = lerp(x0, otterX() + side * 4 * s, t); otter.jump = Math.sin(Math.PI * t) * 10 * s + t * 3 * s; });
    onBack(otter, -side);
    h = floatHeight(otter, prop);
    splash(otter, otter.x, waterLine(prop), waterOf(prop), 1);
    const x1 = otter.x;
    await animate(1400, gO, t => { otter.x = lerp(x1, otterX(), t); otter.jump = lerp(3 * s, h, Math.min(1, t * 3)); });
  } finally {
    otter.moving = false;
    const q = base.geom();
    if (q && otter.anchor) otter.anchor = { ...otter.anchor, dx: otter.x - q.x1 };   // it stays where it floats
  }
  otter.jump = h;
  // It reaches out, and the capybara gives it its paw.
  await wait(400, gO);
  onBack(otter, -side, 'reach');
  await wait(300, gO);
  capy.pose.variant = side > 0 ? 'pawR' : 'pawL';
  for (let k = 0; k < 3; k++) { fx.heart(lerp(capy.x, otter.x, 0.5), waterLine(prop) - (10 + k * 2) * s, s); await wait(300, gO); }
  await doze(gO, gC, h);
  // Awake again: the otter lets go, climbs out, shakes itself dry and waves goodbye.
  onBack(otter, -side);
  capy.pose.variant = 'bliss';
  await wait(500, gO);
  await floatOut(gO, prop, side);
  await both(shakeDry(gO, waterOf(prop)), wait(600, gC));
  await waveBye(gO, -side);
  // The capybara soaks a little longer, and gets out too.
  await wait(rand(800, 1400), gC);
  capy.pose.variant = null;
  const water = waterOf(prop);
  await soakOut(gC, prop);
  await shakeDry(gC, water);
}

// A nap on the capybara: it lies down like a loaf, and the otter climbs up and lies on its back on it.
export async function nap(gO, gC) {
  const otter = gO.me, capy = gC.me;
  standHere(otter); standHere(capy);
  if (!otter.anchor || !capy.anchor) return;
  const side = Math.sign(otter.x - capy.x) || 1, face = -side;     // the capybara faces away from where the otter comes from
  if (!await loafDown(gC, face)) return;
  await travelTo(beside(capy, side), gO);
  await travelTo({ ledge: topLedge(capy, side * 0.2), dx: 0, rest: 'sit' }, gO, 'hop');
  if (!otter.anchor || otter.anchor.ledge.kind !== 'top') { await loafUp(gC); setShape(capy, 'normal', 'front'); return; }
  onBack(otter, face);
  fx.heart(otter.x, otter.y - 8 * otter.s, otter.s);
  await wait(500, gO);
  await doze(gO, gC, null);
  // Up, a stretch, and down it hops.
  Object.assign(otter.pose, { legs: 'stand', variant: null });
  setShape(otter, 'side', 'side', side);
  snapShape(otter);
  await wait(300, gO);
  await travelTo(beside(capy, side), gO, 'hop');
  await both(waveBye(gO, -side), (async () => { await wait(600, gC); await loafUp(gC); setShape(capy, 'normal', 'front'); })());
}

export default {
  label: 'Holds hands',
  size: [null, 'big'],
  // Who it does this with (Show me brings one on screen when none is: runtime/showme.js).
  partners: ['capybara'],
  async idle(g) {
    const me = g.me;
    // Only now and then (less often, or never, as the screen's pace for getting together says);
    // asked to (the preview's test button), whenever the capybara is free.
    const due = !me.idle || clockNow() - (me.handsAt ?? -Infinity) > AGAIN * gatherings().wait;
    const capy = due ? cast.find(o => o.design.id === 'capybara' && free(me, o)) : null;
    if (capy && hooks.playWith?.(me, [capy], ([gO, gC]) => (chance(0.7) ? hands(gO, gC) : nap(gO, gC)))) { me.handsAt = clockNow(); return; }
    // Without it, it looks about for its friend, one way and the other.
    for (const face of chance(0.5) ? [1, -1] : [-1, 1]) { setShape(me, 'side', 'side', face); await wait(rand(700, 1100), g); }
    setShape(me, 'normal', 'front');
    await wait(200, g);
  },
};
