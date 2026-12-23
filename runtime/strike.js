// Something hits a companion (the weather's snowball: README.md, Hitting a companion): it stops whatever it does where its
// body is, and reacts as the one who hit it says. What the reaction changed on it is put back by its own `restore`, which
// the runtime calls once, whatever ends the reaction.
import { isCurrent, Cancelled } from '../engine/core.js';
import { fallDown, arrive, spotUnder } from '../engine/travel.js';

const LIFT = 4;                              // up to so high (its pixels) a step or a little hop lifts it: it is still on its surface
const hangs = me => me.anchor?.rest === 'hang';

// `hittable`, `run` and `settle`: index.js. mounted(me): it's on somebody.
export function createStrikes({ hittable, run, settle, mounted }) {
  const open = new Map();                    // companion -> the reactions not put back yet, { gen, restore, failed }

  // Puts back what is open on it, but for the run `gen`.
  function putBack(me, gen) {
    const all = open.get(me);
    if (!all) return;
    const rest = all.filter(r => r.gen === gen);
    if (rest.length) open.set(me, rest); else open.delete(me);
    for (const { gen: its, restore, failed } of all) if (its !== gen) try { restore?.(me); } catch (e) { failed(e); }
  }

  // How it was at the touch, before anything is settled. In the air: flying, falling, high in a jump, or on somebody's back.
  function contactOf(me) {
    const { x, y, jump, rot, rotAround, anchor, along } = me, hanging = hangs(me), g = along?.geom();
    const walking = g && Math.abs(g.y - y) <= 2 && x >= g.x1 - 2 && x <= g.x2 + 2;   // (or it is on its way there through the air)
    return { x, y, jump, rot, rotAround, anchor: anchor && { ...anchor }, along, asleep: !!me.sleeping, hanging,
      inAir: !hanging && (mounted(me) || jump > LIFT * me.s || !(anchor || walking)) };
  }

  // Its body stays where it is: walking it stands there, in the air it has nothing under it. (By how it was at the
  // touch: the run that ended since then has cleaned up.)
  function stopBody(me, at, keep) {
    const g = at.along?.geom();
    if (at.inAir || !(at.anchor || g)) Object.assign(me, { x: at.x, y: at.y - at.jump, jump: 0, anchor: null });
    else if (!at.anchor) { me.x = at.x; arrive(me, spotUnder(me, { ledge: at.along, g })); }
    else me.anchor ??= at.anchor;
    settle(me, false, keep === 'hanging' && at.hanging && hangs(me));
  }

  // failed(error) hears what goes wrong in `start` or `restore`: that's theirs, not the companion's.
  function strike(me, { start, restore, keep }, failed) {
    if (hittable(me) !== 'yes') return false;
    const contact = contactOf(me);
    run(me, async g => {
      try { await start(g, contact); }
      catch (e) { if (e instanceof Cancelled || !isCurrent(g)) throw e; failed(e); }
      if (!isCurrent(g)) return;                               // (it handed itself over)
      putBack(me);
      if (hangs(me)) settle(me, false);                        // it lets go
      if (me.anchor) me.moving = false; else await fallDown(g);
    }, { settling: () => stopBody(me, contact, keep) });
    open.set(me, [...open.get(me) ?? [], { gen: me.gen, restore, failed }]);
    return true;
  }
  return { strike, putBack };
}
