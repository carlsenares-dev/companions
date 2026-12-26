// More snow at once, for whoever asks for it: helpings, each as much as falls within `more.helping` (snow.js). What a page is told is a number and no wish: so many for the shower that was asked for at `started`
// (`more`, runtime/README.md). It lays what it hasn't laid of them yet, on the snow of each field that it has: told the same twice it adds nothing, one word that never came is made up for by the next, and a page that
// begins later, or slept, lays all of them. They settle within `settling.lasts`, each from the moment it was heard of, or are there at once.
import { clamp, easeInOut } from '../core.js';
import { MOST_HELPINGS } from '../weather-options.js';
import { beganAt } from './showers.js';
import { snowMore } from './field.js';

export function createHelpings({ more: { helping }, settling: { lasts }, showers: { asked }, melting: { replay } }) {
  // How many a field has, those that still settle too: { of: the shower's `started`, edges, bottom }. (At the bottom of the screen they come again when snow may lie there again.)
  const laid = new WeakMap();
  let comes = [];                                          // those that settle just now: { field, bottom, ms: how much snow, done: how much of that lies there, since, started, often }
  const isOf = ({ started }, wall) => started > 0 && started <= wall && wall - started < replay;      // (none of an older one can still lie there)
  const all = ({ more }) => clamp(Math.floor(more) || 0, 0, MOST_HELPINGS);
  const rises = (field, { started, often }, bottom, n, since) => { comes.push({ field, bottom, ms: n * helping, done: 0, since, started, often }); };
  return {
    busy: () => comes.length > 0,
    // Whatever hasn't settled by now never comes.
    stops() { comes = []; },
    // The rest of it is there with the next step.
    hurries() { for (const one of comes) one.since = -Infinity; },
    // This field has all there are of them already.
    has(field, choice) { laid.set(field, { of: choice.started, edges: all(choice), bottom: choice.bottom ? all(choice) : 0 }); },
    // What this field lacks of them settles from now on (`since`; -Infinity: it is there with the next step).
    asks(field, choice, wall, since) {
      if (!(choice.more > 0) || !isOf(choice, wall)) return;
      const n = all(choice), { started } = choice;
      let its = laid.get(field);
      if (its?.of !== started) laid.set(field, its = { of: started, edges: 0, bottom: 0 });
      if (!choice.bottom && its.bottom) { its.bottom = 0; comes = comes.filter(one => !one.bottom); }
      if (n > its.edges) { rises(field, choice, false, n - its.edges, since); its.edges = n; }
      if (choice.bottom && n > its.bottom) { rises(field, choice, true, n - its.bottom, since); its.bottom = n; }
    },
    step(wall) {
      if (!comes.length) return;
      for (const one of comes) {
        const { field, bottom, ms, done, since, started, often } = one, part = (wall - since) / lasts;
        one.done = part >= 0 && part < 1 ? ms * easeInOut(part) : ms;
        snowMore(field, one.done - done, bottom, beganAt(started, often, started), clamp(field.at, started, started + asked));
      }
      comes = comes.filter(({ done, ms }) => done < ms);
    },
  };
}
