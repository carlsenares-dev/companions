// Up along with a window that goes past the top of the screen: it is zoomed or dragged there, or goes full screen on a Mac. Whoever stands on its top
// edge goes up with that as far as all of them shows, and falls from there, in front of that window.
//
// Only where the host says what is the top (`ceiling`), which no website does (web/build.mjs leaves this file out).
import { clockNow } from '../engine/clock.js';
import { env, clamp, lerp, easeOut, animate } from '../engine/core.js';
import { ceiling, windowList, FLOOR } from '../engine/world.js';
import { highest, onScreen } from '../engine/companion.js';
import { baseOf, fallDown, tooHighUp } from '../engine/travel.js';

const STAYS = 1500;                                          // ms
const KNOWN = 50;                                            // so many windows that have been full screen are remembered, the latest

export function createOverTop() {
  // A window that goes full screen on a Mac is gone in the moment another comes that covers all of the screen, and is back, as large as that, half a
  // second later. So: the windows that cover all of it (id -> since when), and one that didn't a frame ago. But when somebody goes to the Space of an
  // app that is full screen, all windows are gone at once and that one comes, too: one that has been full screen for longer than a window is on its
  // way there (STAYS) isn't taken for another.
  let full = new Map(), nowFull = null;
  const known = new Set();
  const standsOn = me => me.along || (me.anchor && !me.moving ? baseOf(me.anchor) : null);
  return {
    // Every frame, before anybody follows what they are on.
    watch() {
      // (By what the last look saw: while everybody rests there may have been none for long.)
      for (const [id, since] of full) if (clockNow() - since > STAYS) { known.delete(id); known.add(id); }
      while (known.size > KNOWN) known.delete(known.values().next().value);
      // (Not `coversAll`: a zoomed window begins below the menu bar and has its top edge there, so nobody has to climb over anything.)
      const all = ceiling() === null ? [] : windowList().filter(w => w.fullscreen || (w.l <= 0 && w.t <= 0 && w.r >= env.W && w.b >= env.H));
      nowFull = all.find(w => !full.has(w.id) && !known.has(w.id));
      full = new Map(all.map(w => [w.id, full.get(w.id) ?? clockNow()]));
    },
    // The window it stands or walks on, as it is in this frame: `me.win`, and `me.atop`: on its top edge, not on something inside it.
    // (And a fall that begins with a hop from up here doesn't take it past the top.)
    remember(me) {
      if (me.fall && me.jump && ceiling() !== null) me.jump = Math.min(me.jump, Math.max(0, me.y - highest(me)));
      const on = standsOn(me), g = on && on !== FLOOR && ceiling() !== null && on.geom();
      me.win = (g && windowList().find(w => w.id === on.ownerId)) || null;
      me.atop = !!me.win && me.win.t === g.y;
    },
    // When that window has gone past the top since: where along it, up there, it is as before. Else null.
    placeOn(me) {
      const { win } = me, on = win && me.atop && standsOn(me);
      if (!on) return null;
      const to = on.geom() ? tooHighUp(me, on) && windowList().find(w => w.id === win.id) : nowFull;
      return to ? to.l + (me.x - win.l) / (win.r - win.l) * (to.r - to.l) : null;
    },
    // Where its feet are when what it stands on is at y. A window that moves can be told to be where it will be in a moment (`told`: where it is
    // now, desktop/app/ahead.js). As long as only that is past the top it stays as high as all of it shows: the window may stop before.
    level: (me, y) => (baseOf(me.anchor).geom()?.told == null ? y : Math.max(y, Math.min(me.y, highest(me)))),
    // To `x` on the way.
    async rideUp(g, x) {
      const me = g.me, x0 = me.x, y0 = me.y, y1 = Math.min(y0, highest(me)), x1 = clamp(x, ...onScreen(me, me.s, 0, env.W));
      me.moving = true;
      me.pose.eyes = 'wide';
      await animate(250 * Math.min(1, (y0 - y1) / (40 * me.s)), g, t => { me.x = lerp(x0, x1, easeOut(t)); me.y = lerp(y0, y1, easeOut(t)); });
      await fallDown(g);
    },
  };
}
