// Pests get thrown off the property (Lodger): it's inside before they can blink, door shut, not a
// sound. The pest comes up to have a look... and the door flies open, the big claw shoots out and
// snaps shut on it, gives it a good shake and flings it away. In a duel the claw reaches out for the
// other one where it stands.

import { env, wait, animate, clamp, lerp, easeOut } from '../core.js';
import { setShape } from '../companion.js';
import { props } from '../stage.js';
import { miteTo } from '../acts.js';
import * as fx from '../particles.js';
import { knockFlying } from './knockback.js';
import { goIn, comeOut, rockHome, showHome } from './homes.js';

const REACH = 26;                // how far the claw reaches out of the door, its pixels
const SNAP = ['#FFFFFF', '#FFE38A'];

// The claw, its wrist at (0, 0), reaching right: open and shut.
const cells = art => art.trim().split('\n').flatMap((row, r) => [...row].flatMap((ch, c) => (ch === '.' ? [] : [[c, r - 4, '@' + ch]])));
const OPEN = cells(`
...VVVV.
.VVVVVVV
.VlVV...
vVlV....
vVVV....
vVVV....
.vVVV...
.vvVVVVV
...vvvv.
`), SHUT = cells(`
........
..VVVV..
.VlllVVV
vVlVVVVV
vVVVvvvv
vVVVVVVV
.vVVVVVV
..vvvv..
........
`);

// The claw on its arm, out of the door toward `dir`, `out` pixels long.
function clawProp(me, dir) {
  const claw = { kind: 'claw', owner: me, out: 0, open: true, lift: 0, drawFront(now) {
    if (claw.out <= 0) return;
    const s = me.s, y = me.y - 3 * s, n = Math.round(claw.out);
    const cell = (c, r, tag) => { env.ctx.fillStyle = me.look.color(tag, c, r, now); env.ctx.fillRect(Math.round(me.x + (dir > 0 ? c : -1 - c) * s), Math.round(y + (r - claw.lift * c / Math.max(1, n)) * s), s, s); };
    for (let c = 0; c < n; c++) for (const r of [-1, 0]) cell(c, r, Math.floor(c / 3) % 2 ? '@C' : '@c');
    for (const [c, r, tag] of claw.open ? OPEN : SHUT) cell(n + c, r + 0.5, tag);
  } };
  props.add(claw);
  return claw;
}

const CLAW = {
  label: 'Throws it off the property',
  async attack(g, mite) {
    const me = g.me, s = me.s, p = me.pose, dir = Math.sign(mite.x - me.x) || 1;
    let claw = null;
    try {
      await goIn(g, { quick: true });
      const door = me.x + dir * 6 * s;
      if (!mite.foe) {
        // On it comes, up to the door, and listens.
        await miteTo(g, mite, door + dir * 15 * s, 480);
        await wait(320, g);
        await miteTo(g, mite, door + dir * 10 * s, 420);
        await wait(420, g);
      } else await wait(260, g);
      // Snap!
      showHome(me, 'empty');
      claw = clawProp(me, dir);
      const far = clamp(Math.abs(mite.x - me.x) / s - 5, 5, REACH);
      await animate(110, g, t => { claw.out = far * t; });
      claw.open = false;
      mite.hit = 1;
      fx.burst(mite.x, mite.y - 3 * s, s, [...SNAP, mite.colors?.[0] || SNAP[0]], 9, 10, 0, 300);
      if (!mite.foe) {
        // Held up and shaken.
        const x0 = mite.x, y0 = mite.y, ledge = mite.ledge;
        mite.ledge = null;
        await animate(520, g, t => {
          claw.lift = 4 * easeOut(Math.min(1, t * 3)) + 1.5 * Math.sin(t * Math.PI * 8);
          mite.x = x0; mite.y = y0 - claw.lift * s; mite.hit = Math.floor(t * 8) % 2;
        });
        mite.ledge = ledge;
      } else await wait(90, g);
      claw.open = true;
      const gone = knockFlying(g, mite, dir, mite.foe ? { far: 14, high: 9, ms: 600 } : { far: 26, high: 14, ms: 700 });
      gone.catch(() => {});
      const l0 = claw.lift;
      await animate(200, g, t => { claw.lift = lerp(l0, 0, t); });
      await animate(240, g, t => { claw.out = far * (1 - t); });
      props.delete(claw); claw = null;
      showHome(me, 'in');
      await rockHome(g, 200, { amount: 0.05, times: 1 });    // slam
      await gone;
      if (!mite.foe) await wait(200, g);
      await comeOut(g, { peek: mite.foe ? 0 : 420 });
      if (mite.foe) return;                                  // no time to wave: the other's up again
      p.armR = 'up';
      await wait(260, g);
      p.armR = 'side';
    } finally {
      if (claw) props.delete(claw);
      Object.assign(p, { variant: null, armR: 'side' });
      me.rot = 0;
      setShape(me, 'normal', 'front');
    }
  },
};

// One move, listed so a duel knows how far it reaches.
export default { ...CLAW, moves: [{ id: 'claw', move: CLAW, reach: 20 }] };
