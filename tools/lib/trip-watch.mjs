// Observe decisions and the way that actually starts, including replacements
// inside a way. Keep this out of the shipped code.
import { registerHooks } from 'node:module';
import assert from 'node:assert/strict';

export function observeTrips(watch) {
  globalThis.tripWatch = watch;
  registerHooks({ load(url, context, next) {
    const result = next(url, context);
    if (!/\/engine\/(travel|mode-trips)\.js$/.test(url)) return result;
    let source = result.source.toString();
    function change(where, replacement) {
      assert.equal(source.split(where).length, 2, where);
      source = source.replace(where, replacement);
    }
    if (url.endsWith('/mode-trips.js')) {
      change('const choice = select(check, p);', '$& check.tried = choice;');
      change('check.far ??=', 'tripWatch.far?.(check); $&');
      change('if (answer === \'there\') return answer;', 'tripWatch.result?.(check, answer); $&');
      change('const { best } = compare(me, reason, near, skip);',
        'const comparison = compare(me, reason, near, skip), { best } = comparison; tripWatch.options?.(me, reason, comparison);');
      change('export const trips = {', '$& measure: (me, spot, from, way) => path(me, spot, from)?.measure(way),');
    } else {
      change('function travelTo(spot, g, how, ownHop = false, purpose) {', `$&
        const end = tripWatch.request?.(g, spot, purpose);
        const result = recordedTrip(spot, g, how, ownHop, purpose);
        if (end) result.then(end, end);
        return result;
      }
      function recordedTrip(spot, g, how, ownHop, purpose) {`);
      change('trip.what.id = way.route ? \'route\' : way.name ?? way;', '$& tripWatch.depart?.(me, spot, from, way, checked);');
      change('trips?.substitute(g, way, spot) ?? way', 'tripWatch.substitute(g.me, $&)');
      change('const player = ownHop ? playsFor(me.design)', 'tripWatch.hop?.(me); $&');
    }
    return { ...result, source };
  } });
}

// Check also the way that ran. A sorted list by itself cannot show that
// the caller actually took its first choice.
export function checkRescue({ best, choices }, way) {
  assert.ok(best && choices.length && choices.includes(best), 'no rescue choices');
  for (const other of choices) {
    assert.ok(other.rank >= best.rank, 'louder rescue');
    if (other.rank === best.rank) assert.ok(other.direct >= best.direct, 'farther rescue');
  }
  assert.equal(way.name ?? way, best.name, 'different rescue at departure');
}
