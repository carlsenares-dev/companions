// A spectator keeps its own mode, even at a show somebody requested.
import { env } from './core.js';
import { modeOf, screenMode } from './modes.js';

export function bystander(me, what) {
  const mode = modeOf(me);
  return mode !== 'ambient' && (mode !== 'relaxed' || what === 'look' || what === 'flinch');
}

// A probe never sends anybody away. Use the same points and reach as
// makeRoom, including the players unless they will have moved by then.
export function canMakeRoom(players, reach, points = players) {
  if (!screenMode.mode) return true;
  const sends = modeOf(players[0]) !== 'ambient';
  return !screenMode.cast.some(o => !players.includes(o) && o.alpha > 0 && !o.atHome && !o.held &&
    (!sends || !bystander(o, 'aside')) &&
    points.some(p => Math.abs(p.x - o.x) < reach && Math.abs(p.y - o.y) < 10 * env.S));
}
