// How two gods end it (fight-help.js: exchange). Who wins is settled by then. Mostly the winner lets its big attack loose, and it hits. Three times in
// ten the one that is losing tries it first: its own comes, whole, and in the last moment the other gets away from it (getaway.js) and it comes down on
// the empty place (abilities/miss.js). Then, with nothing of it left on screen, comes the winner's. One big attack at a time, always.
import { ability } from './abilities.js';
import { spotPoint } from './companion.js';
import { chooseSpot } from './acts.js';
import { chance, isCurrent, tick, theirs } from './core.js';
import { clockNow } from './clock.js';
import { props } from './stage.js';
import { findWay, getAway } from './getaway.js';
import * as fx from './particles.js';

const MISSES = 0.3;                       // how often the one that is losing tries it first
const LOOKS = 280, CLEARS = 500;          // ms: how long it stands there with its attack gone wrong, and how long at the most until all of that is gone

export default function godsFinish(moves) {
  const { foeOf, fighterOf, span, crowded, face, drop, both, perform, awe, unleash, guard, mark, popBack, dazed } = moves;

  // The one that is losing first, with an attack that goes past the other. Nothing at all, mostly; and never where that attack can't miss, or the
  // other has nowhere to go. (`saved`: somebody will come between the last blow and the one that is losing. That is another end.)
  async function triesFirst(D, saved) {
    const { winner } = D.favor, loser = foeOf(D, winner), attack = ability(fighterOf(D, loser).ultra);
    const kit = { span: (me, base) => span(me, base, D), crowded, face, drop: g => drop(D, g), home: { x: loser.x, y: loser.y }, ledges: D.ledges().filter(l => l.kind === 'edge' || l.kind === 'floor') };
    if (!attack?.clear || saved) return;
    // (As the attack sees it, from where both stand when it begins.)
    const ways = attack.clear(loser, winner), here = () => ({ x: winner.x, y: winner.y }), way = place => findWay(winner, loser, place, ways, kit);
    if (!way(here()) || !(D.gods.tries ?? chance(MISSES))) return;
    const { g } = fighterOf(D, winner), before = new Set(props);
    let goes = null;
    // (The attack asks. From here on the one that was there is gone, wherever to: the way it had may have gone meanwhile, then it's straight up.)
    const slips = (target, ms) => {
      const U = D.ultra, place = here();
      if (target !== winner || goes || !U.on || !D.live() || !isCurrent(fighterOf(D, loser).g)) return null;
      U.claimed.add(winner);                            // (its awe has no say any more, nor has what keeps the two apart)
      goes = { place, by: clockNow() + ms, way: way(place) };
      return place;
    };
    const dodges = async () => {
      const looks = awe(D, g);
      looks.catch(() => {});
      while (!goes && D.ultra.on) await tick(g);
      if (goes) await getAway(g, loser, goes.place, goes.way, goes.by - clockNow(), kit);
      while (D.ultra.on) await guard(D, g, 80);
      await looks;
    };
    await both(theirs(me => perform(D, me, 'tries it first', act => unleash(D, act, null, slips), true))(loser), theirs(dodges)(winner));
    if (!D.live()) return;
    // It has missed. A look at each other, until all of it is gone.
    const from = clockNow(), left = () => fx.count() || [...props].some(p => !before.has(p) && p.owner === loser);
    face(loser, winner);
    face(winner, loser);
    loser.pose.eyes = 'wide';
    mark(loser);
    while (clockNow() - from < LOOKS || (left() && clockNow() - from < CLEARS)) await tick(g);
    loser.pose.eyes = 'center';
  }

  // Struck by the winner's, and all of that is over: on its feet it can't be, but it is there, and sits.
  async function lies(D, me) {
    const f = fighterOf(D, me);
    if (!D.live() || me.evil || f.hp > 0) return;
    if (me.alpha >= 0.5 && me.anchor && spotPoint(me, me.anchor) && f.down) return;
    if (me.alpha < 0.5) popBack(me, chooseSpot(me, { only: 'floor' }), D); else if (!me.anchor) await drop(D, f.g);
    f.down = true;
    await dazed(D, f.g, () => true);
  }
  return { triesFirst, lies };
}
