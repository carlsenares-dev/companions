// When a window that somebody drags goes too quickly for whoever is on it. One rule, fed with the looks at that window and
// nothing else: shaken(was, look) gives what is known of it after that look, to be handed in again with the next one. It
// knows no companions, no host and no clock, and changes nothing it is given.
//
// A look says where the window really was at a time: { at, x, y, w, h }, `at` in ms, by any clock that goes on evenly, the
// rest in points of the screen, whatever a point has of pixels. (x, y) is its top left corner, also where that is off the
// screen; w and h are null where nobody knows them. The same look twice counts once. After a pause (`gap`), and with a window
// that has another size (it is resized, zoomed or put into a half of the screen), everything begins anew: `trail` has one look.
//
// What comes back: `holds`: it goes so quickly that they have to hold on, `vx`, `vy` and `pace`: how it goes, in points per
// second, `most`: the quickest it went since they began to hold on, and `thrown`: with this look it was too much, once each
// time (`hard`: with a lot of force). It is too much when the window was jerked to and fro: `far` points one way, as far back,
// and as far back again, all within `within` ms, while they hold on. So an ordinary drag never is: a straight one has no turn, however
// quick, long or wide, one that goes past its place and back has one, and at less than 3 * far / within (1,133 points a second) no way is long enough.
//
// Only places the window was seen at count, never what may have been between them. So with fewer looks there can be less to and
// fro in a drag than with many, and never more: where they are too far apart to tell, they hold on.
export const RULE = {
  span: 40,                        // ms over which the pace is measured, at least: looks come in bursts
  gap: 200,                        // ms without a look after which nobody knows how it went meanwhile
  quick: 1500, slow: 900,          // points a second: from there on they hold on, and below that no longer ...
  linger: 120,                     // ... once it has been slower for so many ms (in a turn it stands still for a moment)
  turn: -0.5,                      // the cosine between two ways from which on it was a turn (120 degrees and more)
  turns: 2, far: 170, within: 450, // so many turns, with so many points before, between and after them, in so many ms are too much
  hard: 3000,                      // points a second at which they are thrown off hard
};
const CALM = { holds: false, vx: 0, vy: 0, pace: 0, most: 0, thrown: false, hard: false, fast: -Infinity };

const differs = (a, b) => a != null && b != null && Math.abs(a - b) > 1.5;   // (more than the rounding of its two sides)

// Whether it came to the last of these places by so many turns: from one of them to a later one and on, each way long enough and
// against the one before it. (Looked for from the end: `after` is the way that came next.)
function jerked(trail, { far, turn, turns }) {
  const came = (to, end, after, left) => trail.slice(0, end).some((from, k) => {
    const x = to.x - from.x, y = to.y - from.y, long = Math.hypot(x, y);
    if (long < far || (after && x * after.x + y * after.y > turn * long * after.long)) return false;
    return left === 0 || came(from, k, { x, y, long }, left - 1);
  });
  return came(trail.at(-1), trail.length - 1, null, turns);
}

export function shaken(was, look, rule = RULE) {
  const last = was?.trail.at(-1), since = last ? look.at - last.at : Infinity;
  if (since <= 0 && since > -rule.gap) return was;
  if (since < 0 || since > rule.gap || differs(last.w, look.w) || differs(last.h, look.h)) return { ...CALM, trail: [look] };

  // How it goes: from the newest look that is old enough to here.
  const before = was.trail.filter(q => look.at - q.at <= rule.within), trail = [...before, look];
  const from = before.findLast(q => look.at - q.at >= rule.span) ?? before[0], seconds = Math.max(rule.span, look.at - from.at) / 1000;
  const vx = (look.x - from.x) / seconds, vy = (look.y - from.y) / seconds, pace = Math.hypot(vx, vy);
  const fast = pace >= (was.holds ? rule.slow : rule.quick) ? look.at : was.fast;
  if (look.at - fast > rule.linger) return { ...CALM, trail, vx, vy, pace };

  const most = Math.max(was.most, pace), thrown = pace >= rule.slow && jerked(trail, rule);
  // (Thrown off once, it takes all of that again: only from here on.)
  return { trail: thrown ? [look] : trail, holds: true, vx, vy, pace, most, fast, thrown, hard: thrown && most >= rule.hard };
}
