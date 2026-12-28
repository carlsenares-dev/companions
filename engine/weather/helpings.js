// More snow at once, for whoever asks for it: helpings, each as much as falls within `more.helping` (snow.js). What a page is told is a number and no wish: so many for the shower that was asked for at `started`
// (`more`, runtime/README.md). It lays what it hasn't laid of them yet, on the snow of each field that it has: told the same twice it adds nothing, one word that never came is made up for by the next, and a page that
// begins later, or slept, lays all of them. They settle within `settling.lasts`, each from the moment it was heard of, or are there at once.
//
// There can be any number of them. The more snow there is, the less of the next one stays, down to nothing (snowMore in field.js), and that comes to the same in one go: however many a page lacks, it lays them in one step. Whoever sees them come sees each of them all the same: it snows thicker for a
// moment (thicker), and what there is no more room for slides away.
import { clamp, easeInOut } from '../core.js';
import { COUNTED } from '../weather-options.js';
import { beganAt, snowsUntil } from './showers.js';
import { snowMore } from './field.js';

export function createHelpings({ more: { helping, joins, flurry }, settling: { lasts }, showers: { asked }, melting: { lies, melts, replay } }) {
  // How many a field has, those that still settle too: { of: the shower's `started`, edges, bottom }. (At the bottom of the screen they come again when snow may lie there again.)
  const laid = new WeakMap();
  // Those that settle just now, for each field, on its edges or at the bottom: { field, bottom, started, often, seen, parts: [{ ms: how much snow, done: how much of that lies there, since }] }.
  let comes = [], stepped = -Infinity;                     // (stepped: when some of it came last)
  let from = -Infinity, last = -Infinity;                  // since when it snows thicker for them, and when somebody saw the last one begin to settle
  const isOf = ({ often, started, ended = 0 }, wall) => started > ended && started <= wall && (wall - started < replay || snowsUntil(started, often, started, ended) === Infinity);      // (else none of them can still lie there, since it stopped snowing so long ago)
  const over = (wall, { since }) => !(wall - since >= 0 && wall - since < lasts);      // (that part has settled)
  const all = ({ more }) => clamp(Math.floor(more) || 0, 0, COUNTED);
  function rises(field, { started, often, ended }, bottom, n, since, seen) {
    let its = comes.find(one => one.field === field && one.bottom === bottom && one.started === started && one.seen === seen);
    if (!its) comes.push(its = { field, bottom, started, often, ended, seen, parts: [] });
    // (Pressed very fast, or told of several: one after the other within a moment they are one. So there are never more than a few.)
    const before = its.parts.at(-1);
    if (before && since >= before.since && since - before.since < joins) before.ms += n * helping; else its.parts.push({ ms: n * helping, done: 0, since });
  }
  // Whether one of the parts has settled now and isn't all there yet. (Out here: a function within step() that uses its `wall` has that number made anew in every frame, also when none comes.)
  const settled = wall => comes.some(({ parts }) => parts.some(one => over(wall, one)));
  return {
    busy: () => comes.length > 0,
    // Whatever hasn't settled by now never comes.
    stops() { comes = []; from = last = -Infinity; },
    // The rest of it is there with the next step.
    hurries() { for (const { parts } of comes) for (const one of parts) one.since = -Infinity; },
    // This field has all there are of them already.
    has(field, choice) { laid.set(field, { of: choice.started, edges: all(choice), bottom: choice.bottom ? all(choice) : 0 }); },
    // What this field lacks of them settles from now on (`since`; -Infinity: it is there with the next step). Whether it lacked any. `seen`: this is the field that is drawn.
    asks(field, choice, wall, since, seen = true) {
      if (!(choice.more > 0) || !isOf(choice, wall)) return false;
      const n = all(choice), { started } = choice;
      let its = laid.get(field), lacks = false;
      if (its?.of !== started) laid.set(field, its = { of: started, edges: 0, bottom: 0 });
      if (!choice.bottom && its.bottom) { its.bottom = 0; comes = comes.filter(one => !one.bottom); }
      if (n > its.edges) { rises(field, choice, false, n - its.edges, since, seen); its.edges = n; lacks = true; }
      if (choice.bottom && n > its.bottom) { rises(field, choice, true, n - its.bottom, since, seen); its.bottom = n; }
      return lacks;
    },
    // Whether some of it came in this step: every so many ms (`each`), as often as the snow that settles is drawn. (Asked in every frame: nothing is made here while none comes.)
    step(wall, each) {
      if (!comes.length) return false;
      if (wall >= stepped && wall - stepped < each && !settled(wall)) return false;
      stepped = wall;
      for (const { field, bottom, started, often, ended, seen, parts } of comes) {
        let ms = 0, shows = false;
        for (const one of parts) {
          const goal = over(wall, one) ? one.ms : one.ms * easeInOut((wall - one.since) / lasts);
          ms += goal - one.done; one.done = goal; shows ||= seen && one.since > -Infinity;
        }
        snowMore(field, ms, bottom, beganAt(started, often, started, ended), clamp(field.at, started, started + asked), shows);
      }
      for (const its of comes) its.parts = its.parts.filter(({ done, ms }) => done < ms);
      comes = comes.filter(({ parts }) => parts.length);
      return true;
    },
    // Somebody sees one begin to settle now: from now on it snows thicker for a moment, or goes on doing so.
    shows(wall) { from = wall - this.thicker(wall) * flurry.comes; last = wall; },
    // How much thicker it snows for that, from 0 to 1. (Asked in every frame.)
    thicker: wall => (!(wall - last < flurry.lasts + flurry.goes) || wall < last ? 0 : clamp(Math.min((wall - from) / flurry.comes, 1 - (wall - last - flurry.lasts) / flurry.goes), 0, 1)),
  };
}
