// The little catapult of twigs that throws the big snowballs (big.js), side-on, with its snowballs beside it. All of it is one prop, in units, around the place `at` (a function: { x, y } on the screen) where the middle of its
// base stands. `dir`: to which side whoever built it stands; its spoon lies down to the other one, to the pile and whoever loads it.
//
// It comes piece by piece (`has`: how far each is on its way from a hand to its place, 0 to 1; `hand`: where that is, and what it has to get `over` on its way), its arm turns as one piece (`angle`, 0: it lies level, to the pile), and in the end it goes down into the snow (`sunk`).
import { env, clamp, lerp } from '../core.js';
import { props } from '../stage.js';
import { discsFor } from './balllook.js';
import { shades } from './manlook.js';

export const PIECES = ['base', 'frame', 'arm'];
export const BACK = 21, FRONT = 11, TALL = 27;             // how far it reaches to the pile and to the other side, and up, with its arm standing
const PIVOT = [0, -7], REACH = 15;                         // where its arm turns, and how far out on that the ball lies
export const LIES = 0.24, STANDS = 1.62;                   // how its arm is, loaded and once it has thrown (radians)

const row = (x1, x2, y, k) => [x1, y, x2 - x1 + 1, 1, k], post = (x, y1, y2, k) => [x, y1, 1, y2 - y1 + 1, k];
const wheel = x => [row(x - 1, x + 1, -5, 'm'), row(x - 2, x + 2, -4, 'm'), row(x - 2, x + 2, -3, 'm'), row(x - 2, x + 2, -2, 'm'), row(x - 1, x + 1, -1, 'd'), [x, -3, 1, 1, 'l'], post(x + 2, -4, -2, 'd')];
// [x, y, how wide, how high, tone] each, up from its base's middle.
const DRAWN = {
  base: [...wheel(-7), ...wheel(6), row(-10, 9, -7, 'l'), row(-10, 9, -6, 'm'), row(-10, 9, -5, 'd')],
  frame: [post(2, -17, -8, 'm'), post(3, -17, -8, 'd'), ...[0, 1, 2, 3, 4].map(k => [4 + k, -14 + k, 2, 2, 'd']), row(0, 4, -18, 'l'), row(0, 4, -17, 'r')],
  // (Along its arm, from where that turns: outward, and up from its upper side.)
  arm: [[-2, -1, 12, 1, 'l'], [-2, 0, 12, 1, 'm'], [9, -1, 12, 2, 'm'], [9, 0, 12, 1, 'd'], [9, -3, 1, 2, 'l'], [20, -3, 1, 2, 'm'], [-2, -1, 2, 3, 'r']],
};

// Where the middle of a ball of r units is that lies in its spoon, in units from its base's middle.
export function inSpoon(angle, r) {
  const up = r + 1, x = PIVOT[0] - Math.cos(angle) * REACH + Math.sin(angle) * up, y = PIVOT[1] - Math.sin(angle) * REACH - Math.cos(angle) * up;
  return { x, y };
}

// `balls`: [{ x, y: the middle of it, in units like that, r, angle }], those that lie beside it or in its spoon.
export function catapultProp(owner, { kind, at, dir }) {
  const tones = { ...shades(kind.colors.man.twig), r: kind.big.rope }, disc = discsFor(kind);
  const it = { kind: 'catapult', owner, at, dir, has: {}, hand: { x: 0, y: -20 }, angle: LIES, sunk: 0, balls: [], x: at().x, y: at().y };
  const place = (x, y) => { const q = at(); return { x: q.x + dir * x * env.S, y: q.y + y * env.S }; };
  it.arc = far => {
    const up = (5 + (it.hand.over ?? 0)) * 4 * far * (1 - far);
    return [lerp(it.hand.x, 0, far), lerp(it.hand.y + 6, 0, far) - up];
  };
  function piece(ctx, name) {
    const far = it.has[name];
    if (far == null) return;
    ctx.save();
    // (On its way it goes in a low arc, and turns upright as it comes down.)
    if (far < 1) { ctx.translate(...it.arc(far)); ctx.rotate(-0.35 * (1 - far)); }
    if (name === 'arm') { ctx.translate(...PIVOT); ctx.scale(-1, 1); ctx.rotate(-it.angle); }
    for (const [x, y, w, h, k] of DRAWN[name]) { ctx.fillStyle = tones[k]; ctx.fillRect(x, y, w, h); }
    ctx.restore();
  }
  it.drawFront = () => {
    const { ctx, S } = env, q = at(), low = clamp(it.sunk, 0, 1) * TALL;
    Object.assign(it, q);
    if (it.sunk >= 1) return;
    ctx.save();
    if (low) { ctx.beginPath(); ctx.rect(q.x - 60 * S, q.y - 60 * S, 120 * S, 60 * S); ctx.clip(); }
    ctx.save();
    ctx.translate(Math.round(q.x), Math.round(q.y) + Math.round(low * S)); ctx.scale(dir * S, S);
    for (const name of ['arm', 'base', 'frame']) piece(ctx, name);
    ctx.restore();
    const { fine } = kind.mounds;
    for (const { x, y, r, angle = 0 } of it.balls) {
      const across = Math.max(1, Math.round(2 * r)), p = place(x, y);
      disc(across, across * fine, p.x - across * S / 2, p.y - across * S / 2 + low * S, angle);
    }
    ctx.restore();
  };
  it.place = place;
  props.add(it);
  return it;
}
