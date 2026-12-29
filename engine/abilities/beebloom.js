// Little meadow flowers that come up out of the ground: a stalk with two leaves and a blossom that
// opens on top. The bee dances the way to one, dives into them and sleeps in a big one, and the frog
// says sorry with one. Not an ability itself.

import { props } from '../stage.js';
import { blit, sprite } from '../pixels.js';

const BLOSSOM = ['..P.P..', '.PPpPP.', 'PPpYpPP', '.pYyYp.', 'PPpYpPP', '.PPpPP.', '..P.P..'];
const STEM = 8;                              // how tall the stalk is, its pixels
const CENTER = { Y: '#FFD23F', y: '#F2A324' }, GREEN = ['#5DB84A', '#3F8F3A'];
export const PETALS = [['#FF9EC2', '#F06A9E'], ['#FFFFFF', '#DCE6F5'], ['#B79CF2', '#8E6BE0'], ['#FF8A5C', '#E8603C'], ['#8FC7FF', '#5A9DF0']];
const blossoms = new Map(PETALS.map(colors => [colors, sprite(BLOSSOM.join('\n'), { P: colors[0], p: colors[1], ...CENTER }, -3, -3)]));

// A flower of `owner`'s standing on `ledge` at screen x, or wherever at() says its foot is: grown
// (0..1) how far it's up and open, nod how far its head is bent to the side (its pixels).
export function bloomProp(owner, { ledge = null, x = owner.x, at = null, colors = PETALS[0], tall = STEM, front = false, scale = 1 } = {}) {
  const q = ledge?.geom(), s = owner.s * scale;
  const p = { kind: 'bloom', owner, x, y: q?.y ?? owner.y, s, grown: 0, nod: 0, tall, alpha: 1, ...(q ? { ledge, dx: x - q.x1 } : {}) };
  const draw = now => {
    const foot = at ? at() : p, up = Math.round(p.tall * Math.min(1, p.grown * 1.6)), px = [];
    const unit = scale === 1 ? s : owner.s * scale;
    const bend = k => Math.round(p.nod * (k / p.tall) ** 2);
    for (let k = 1; k <= up; k++) px.push([bend(k), -k, k % 3 ? GREEN[0] : GREEN[1]]);
    if (up >= 4) px.push([-1, -3, GREEN[0]], [-2, -4, GREEN[1]]);
    if (up >= 6) px.push([1, -4, GREEN[0]], [2, -5, GREEN[1]]);
    const open = 3.6 * Math.max(0, p.grown * 1.6 - 0.6);
    if (open > 0.4) for (const [c, r, t] of blossoms.get(colors)) if (Math.hypot(c, r) <= open + 0.3) px.push([c + bend(p.tall), r - up - 2, t]);
    blit(px, Math.round(foot.x - unit / 2), Math.round(foot.y), unit, now, null);
  };
  if (front) p.drawFront = draw; else p.draw = draw;
  props.add(p);
  return p;
}

// The middle of its blossom, on screen.
export const blossomOf = p => ({ x: p.x + p.nod * p.s, y: p.y - (p.tall + 2) * p.s });
