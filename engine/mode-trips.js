// Travel in Ambient and Relaxed. A refusal still has the original pose and
// anchor. Once a trip starts, losing the goal ends the run even for scripts
// that catch the cancellation and wait only on the other participants.
import { Cancelled, still, isCurrent, env, clockNow } from './core.js';
import { modeOf, MODES } from './modes.js';
import { hooks } from './hooks.js';
import { arrive, spotPoint } from './companion.js';
import { FLOOR, newName, floorStretches, castleLeft } from './world.js';
import { fallDown } from './travel.js';

function quiet(me) {
  const row = MODES[modeOf(me)];
  return row && row.largest !== 'big';
}

const place = (me, spot, allowed) => allowed(me, newName(spot), newName);

function land(g, spot, allowed) {
  still(g);
  const { me } = g;
  const here = place(me, spot, allowed);
  const at = here && spotPoint(me, here);
  if (!at || !(Math.hypot(me.x - at.x, me.y - at.y) <= 2)) return;
  arrive(me, here);
  return 'there';
}

async function go(spot, g, how, ownHop, purpose, journey) {
  const { me } = g;
  const off = how === 'hop' && ['chair', 'bed'].includes(me.anchor?.ledge.kind) && spot?.ledge === FLOOR;
  let answer;
  try {
    answer = await journey(spot, g, how, ownHop, true);
  } catch (e) {
    // An intercepted descent can already be at rest. A stopped token
    // belongs to whoever stopped it, including a local stop in a chase.
    if (!(e instanceof Cancelled) || !isCurrent(g)) throw e;
  }
  still(g);
  if (answer === 'there') return answer;
  if (purpose === 'down') me.napLater = clockNow() + 60000;
  if (answer === 'refused') {
    if (purpose) return answer;
    if (off) await fallDown(g);
  } else if (!me.anchor || !spotPoint(me, me.anchor)) await fallDown(g);
  if (off) return 'refused';
  hooks.lostTrip?.(g);
  throw new Cancelled();
}

// Check the whole height and width again with today's floor and scale.
// On an unrestricted floor it needs room only on the side it will use.
function room(me, w, dir, tall) {
  const s = env.S, end = me.x + dir * (w + 10) * s, floor = FLOOR.geom();
  return me.anchor?.ledge === FLOOR && Math.abs(me.y - floor.y) <= 2 &&
    floorStretches(Math.max(floor.x1, 12 * s), Math.min(floor.x2, castleLeft() - 12 * s), 0, tall)
      .some(([a, b]) => Math.min(me.x, end) >= a && Math.max(me.x, end) <= b);
}

export const trips = { quiet, go, land, room, place };
