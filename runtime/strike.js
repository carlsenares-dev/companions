// Something hits a companion (the weather's snowball: README.md, Hitting a companion): it stops whatever it does where its
// body is, and reacts as the one who hit it says. What the reaction changed on it is put back by its own `restore`, which
// the runtime calls once, whatever ends the reaction.
import { isCurrent, Cancelled } from '../engine/core.js';
import { letGo, resetPose, setShape } from '../engine/companion.js';
import { coveredAt, unseen } from '../engine/cover.js';
import { dueling } from '../engine/duel.js';
import { hooks } from '../engine/hooks.js';
import { partyOn } from '../engine/party.js';
import { fallDown, arrive, spotUnder } from '../engine/travel.js';
import { turnDown } from '../engine/abilities/hang.js';

const LIFT = 4;                              // up to so high (its pixels) a step or a little hop lifts it: it is still on its surface
const hangs = me => me.anchor?.rest === 'hang';

// One that hangs with nothing to do there lets go (a little hit woke it, and it held on: acts.js, aliveLoop). With its head
// down it turns over first.
async function comeDown(g) {
  const me = g.me;
  if (Math.abs(me.rot) > Math.PI / 2) await turnDown(g); else letGo(me);
  resetPose(me); setShape(me, 'normal', 'front'); me.jump = 0;
  await fallDown(g);
}

// `run` and `settle`: index.js. mounted(me): it's on somebody. here(me): it's on this screen, and not in the person's hand.
// engaged(me): it has something with others there.
export function createStrikes({ here, engaged, run, settle, mounted }) {
  hooks.comeDown = comeDown;
  const open = new Map();                    // companion -> the reactions not put back yet, { gen, restore, failed, look }

  // Whether something can hit it (at that place, { x, y }, if it is said): 'no' when it isn't there for it (in the hand, at home, out of
  // sight, or a window over it there), 'busy' when it has something with others, which that would end for all of them, else 'yes'.
  const hittable = (me, at = null) => (!here(me) || me.held || me.atHome || me.riding || me.alpha < 0.5 || unseen(me) || (at && coveredAt(me, at.x, at.y)) ? 'no'
    : engaged(me) || dueling(me) || partyOn()?.host === me || me.hosting || me.dancing ? 'busy'
      : 'yes');

  // Whether it is in the middle of a reaction. (A companion of its own that just wants to do something with it waits, then: only a person or another hit ends that.)
  const reacts = me => !!open.get(me)?.some(({ gen }) => gen === me.gen);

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

  // How one that hangs looks: all a reaction can change on it. The rest of it `settle` puts back.
  const lookOf = ({ rot, rotAround, jump, sink, bob, alpha, s, view, face, shape, target, pose }) =>
    ({ rot, rotAround, jump, sink, bob, alpha, s, view, face, shape: { ...shape }, target: { ...target }, pose: { ...pose } });
  function lookLike(me, { pose, ...look }) {
    Object.assign(me, look);
    for (const key of Object.keys(me.pose)) if (!(key in pose)) delete me.pose[key];
    Object.assign(me.pose, pose);
  }

  // The reaction is over, however it ended: it rests where it is as before any of it. One that goes on hanging looks as it did
  // (`look`); any other that has nothing under it falls.
  async function afterwards(g, look) {
    const { me } = g, holdsOn = !!look && hangs(me);
    if (!me.anchor) { me.y -= me.jump; me.jump = 0; }          // (from where its body is)
    settle(me, false, holdsOn);
    if (holdsOn && me.anchor) lookLike(me, look);
    if (!me.anchor) await fallDown(g);
  }

  // Its body stays where it is: walking it stands there, in the air it has nothing under it. (By how it was at the
  // touch: the run that ended since then has cleaned up.)
  function stopBody(me, at, keep) {
    const ledge = at.along?.geom() && (at.along.pieceAt?.(at.x) ?? at.along);
    if (at.inAir || !(at.anchor || ledge)) Object.assign(me, { x: at.x, y: at.y - at.jump, jump: 0, anchor: null });
    else if (!at.anchor) { me.x = at.x; arrive(me, spotUnder(me, { ledge, g: ledge.geom() })); }
    else me.anchor ??= at.anchor;
    settle(me, false, keep === 'hanging' && at.hanging && hangs(me));
  }

  // failed(error) hears what goes wrong in `start` or `restore`: that's theirs, not the companion's.
  function strike(me, { start, restore, keep, by }, failed) {
    if (hittable(me) !== 'yes') return false;
    if (!import.meta.companionsEmbed) me.around?.end();        // (out of an animation with things in it: it is where its feet were seen)
    // (Hit again while it hangs and reacts: what it looks like then is the first reaction's.)
    const contact = contactOf(me), before = open.get(me)?.find(r => r.look)?.look, its = { restore, failed, look: null };
    run(me, { id: 'hit', by }, async g => {
      const look = its.look = keep === 'hanging' && hangs(me) ? before ?? lookOf(me) : null;
      try { await start(g, contact); }
      catch (e) { if (e instanceof Cancelled || !isCurrent(g)) throw e; failed(e); }
      if (!isCurrent(g)) return;                               // (it handed itself over)
      putBack(me);
      await afterwards(g, look);
    }, { settling: () => stopBody(me, contact, keep) });
    open.set(me, [...open.get(me) ?? [], Object.assign(its, { gen: me.gen })]);
    return true;
  }
  return { hittable, reacts, strike, putBack };
}
