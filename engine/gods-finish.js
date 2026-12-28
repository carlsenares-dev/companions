// How two gods end it (fight-help.js: exchange). Who wins is settled by then. Mostly the winner lets its big attack loose, and it hits. Three times in
// ten the one that is losing tries it first: its own comes, whole, and in the last moment the other gets away from it (getaway.js) and it comes down on
// the empty place (abilities/miss.js). Then, with nothing of it left on screen, comes the winner's. One big attack at a time, always.
import { ability } from './abilities.js';
import { spotPoint } from './companion.js';
import { chooseSpot } from './acts.js';
import { chance, isCurrent, tick, wait, theirs } from './core.js';
import { clockNow } from './clock.js';
import { findWay, getAway } from './getaway.js';

const MISSES = 0.3;                       // how often the one that is losing tries it first
const LOOKS = 500, AT_LEAST = 200;        // ms: how long the two look at each other then, from when it is over (whoever got away may still be glad about that)

export default function godsFinish(moves) {
  const { foeOf, fighterOf, span, crowded, face, drop, both, perform, awe, unleash, guard, mark, popBack, dazed } = moves;

  // The one that is losing first, with an attack that goes past the other. Nothing at all, mostly; and never where that attack can't miss, or the
  // other has nowhere to go. (`saved`: somebody will come between the last blow and the one that is losing. That is another end.)
  async function triesFirst(D, saved) {
    const { winner } = D.favor, loser = foeOf(D, winner), attack = ability(fighterOf(D, loser).ultra);
    const kit = { span: (me, base) => span(me, base, D), crowded, face, drop: g => drop(D, g), home: { x: loser.x, y: loser.y }, ledges: D.ledges().filter(l => l.kind === 'edge' || l.kind === 'floor') };
    if (!attack?.clear || saved) return;
    // (As the attack sees it, from where both stand when it begins.)
    const ways = attack.clear(loser, winner), here = () => ({ x: winner.x, y: winner.y }), way = place => findWay(winner, loser, place, ways, kit), planned = way(here());
    if (!planned || !(D.gods.tries ?? chance(MISSES))) return;
    const { g } = fighterOf(D, winner);
    let goes = null;
    // (The attack asks. From here on the one that was there is gone, wherever to: with no way left now, by the one there was at the start; and with
    // that place gone as well, straight up.)
    const slips = (target, ms) => {
      const U = D.ultra, place = here();
      if (target !== winner || goes || !U.on || !D.live() || !isCurrent(fighterOf(D, loser).g)) return null;
      U.claimed.add(winner);                            // (its awe has no say any more, nor has what keeps the two apart)
      goes = { place, by: clockNow() + ms, way: way(place) ?? (spotPoint(winner, planned.spot) && planned) };
      return place;
    };
    let over = 0;
    const tries = async me => { await perform(D, me, 'tries it first', act => unleash(D, act, null, slips), true); over = clockNow(); };
    const dodges = async () => {
      const looks = awe(D, g);
      looks.catch(() => {});
      while (!goes && D.ultra.on) await tick(g);
      if (goes) await getAway(g, loser, goes.place, goes.way, goes.by - clockNow(), kit);
      while (D.ultra.on) await guard(D, g, 80);
      await looks;
    };
    await both(theirs(tries)(loser), theirs(dodges)(winner));
    if (!D.live()) return;
    // It has missed. A look at each other.
    face(loser, winner);
    face(winner, loser);
    loser.pose.eyes = 'wide';
    mark(loser);
    await wait(Math.max(LOOKS - (clockNow() - over), AT_LEAST), g);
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
