// How a goldfish in a bowl gets about (Marigold): she swims against the glass as fast as she can until the bowl
// rolls. The glass turns over and over with its opening, bumping over the rim each time; the water stays level, piling
// up at the back when it sets off and at the front when it stops, and the castle stays at the bottom. Air goes in
// ("blub") while the opening is under the water, and she's never once wondered why nothing comes out.
//
// Her design has "level" in its body (rig.js: what stays level however the drawing is turned), and the side looks
// "swim1", "swim2" (nose to the glass), the same with "l" and "r" (the water higher behind her, in front of her),
// "empty" (without her) and "spun" (without her, for rolling).
//
// Its opening is a stretch of the glass, whichever way that is turned (patch, "always" in her moves): the bowl is one
// closed ring that stands on the ground, and its bright rim goes round in it.
//
// Also here, for her other moves: turned (the bowl turned by an angle, resting on the ground), swims (her swimming
// look now), slosh, waterIn (its colors), neckOf (its opening on the screen), fishProp (her by herself, outside).

import { clockNow } from '../clock.js';
import { env, wait, tick, animate, lerp, clamp, rand, chance, easeInOut } from '../core.js';
import { setShape } from '../companion.js';
import { props } from '../stage.js';
import { arcHeight } from './bounce.js';
import { turnTo } from './jump.js';
import { isPicture } from '../plays-here.js';
import { drops } from './water.js';

const SPEED = 20;                           // the bowl's pixels per second
const TURN = 2 * Math.PI;

// The colors of its water, from foam to deep, as water.js wants them.
export const waterIn = me => ['i', 's', 'w', 'v', 'v'].map(k => me.look.color('@' + k, 0, 0, 0));
// The middle of its opening on the screen, however it's turned.
export function neckOf(me) {
  const [x, y] = me.design.body.level.at, s = me.s, up = y * s, a = me.rotAround === 'center' ? me.rot : 0;
  return { x: me.x + Math.sin(a) * up, y: me.y - me.jump - (me.design.body.art.length - y) * s - Math.cos(a) * up, mid: x };
}

// The glass, closed all round: where it is in every one of her drawings, but for the opening at the top (which is wider than
// that). The rim laid over it has letters of its own: those it has upright turn smoothly, by themselves ("turns" in her design).
const GLASS = ['....OOOOOO....', '..OO......OO..', '.O..........O.', ...Array(6).fill('o............o'), '.o..........o.', '.o..........o.', '..oo......oo..', '....oooooo....'];
const RIM = 8, STEP = 5;                    // the rim's squares, and how finely it turns (degrees)
const rims = new Map([[0, { col: 3, row: 0, rows: ['UuuuuuuU'] }]]);   // degrees -> what is laid over her drawing: the closed glass with the rim there
const apart = (a, b) => ((a - b) % 360 + 540) % 360 - 180;
function rimAt(deg) {
  if (!rims.has(deg)) {
    const rows = GLASS.map((row, r) => [...row].map(ch => (ch !== '.' ? ch : r ? null : '.')));
    const all = GLASS.flatMap((row, r) => [...row].flatMap((ch, c) => (ch === '.' ? [] : [{ r, c, off: apart(Math.atan2(c - 6.5, 6.5 - r) * 180 / Math.PI, deg) }])));
    const rim = all.sort((a, b) => Math.abs(a.off) - Math.abs(b.off)).slice(0, RIM).sort((a, b) => a.off - b.off);
    rim.forEach(({ r, c }, i) => { rows[r][c] = i && i < RIM - 1 ? 'u' : 'U'; });
    rims.set(deg, { col: 0, row: 0, rows });
  }
  return rims.get(deg);
}
// How far to lift the bowl (its pixels) so that turned by `angle` a hat on it rests on the ground.
function lift(me, angle) {
  const rig = me.rig;
  if (!rig?.level) return 0;
  const [x0, y0] = rig.level, cos = Math.cos(angle), sin = Math.sin(angle), round = -y0;
  let lowest = round;
  for (const { px, level } of rig.layers) if (px && !level) for (const [c, r] of px) {
    for (const x of [c, c + 1]) for (const y of [r, r + 1]) lowest = Math.max(lowest, (x - x0) * sin + (y - y0) * cos);
  }
  return lowest - round;
}
// Turned by angle (radians, clockwise), on the ground.
export function turned(me, angle) {
  me.rotAround = 'center';
  me.rot = angle;
  me.jump = lift(me, angle) * me.s;
}
export const upright = me => { me.rot = 0; me.rotAround = 'feet'; me.jump = 0; };
export const swims = (now = clockNow(), pile = '', ms = 105) => 'swim' + pile + (1 + Math.floor(now / ms) % 2);

// Air going in at the opening while it's under water: bubbles that rise through the water, moving with the bowl.
function air(me) {
  const list = [], surface = 10, prop = { kind: 'bowlair', owner: me, alpha: 1, last: 0, drawFront(now) {
    const s = me.s, ctx = env.ctx, y0 = me.y - me.jump;
    if (Math.cos(me.rot) < 0 && now - prop.last > 120) {
      prop.last = now;
      const a = me.rot;
      list.push({ x: Math.sin(a) * 6 + rand(-1.5, 1.5), y: 6.5 + Math.cos(a) * 5, t: now, big: chance(0.4) });
    }
    const [white, light] = waterIn(me);
    for (let i = list.length - 1; i >= 0; i--) {
      const b = list[i], y = b.y + (now - b.t) / 1000 * 17;
      if (y > surface - 1) { list.splice(i, 1); continue; }
      const X = Math.round(me.x + (b.x + 0.7 * Math.sin((now - b.t) / 90)) * s), Y = Math.round(y0 - y * s);
      if (b.big) { ctx.fillStyle = light; ctx.fillRect(X, Y, 2 * s, 2 * s); }
      ctx.fillStyle = white; ctx.fillRect(X, Y, s, s);
    }
  } };
  props.add(prop);
  return prop;
}

// The water swinging out after a stop, she with it.
export async function slosh(g, dir = 1) {
  const me = g.me, p = me.pose, side = me.view === 'side', looks = side ? ['swimr1', 'swiml2', 'swimr2'] : dir > 0 ? ['sloshr', 'sloshl', 'sloshr'] : ['sloshl', 'sloshr', 'sloshl'];
  try {
    for (const [i, look] of looks.entries()) { p.variant = look; await wait(110 + i * 30, g); }
  } finally { p.variant = null; }
}

// Her by herself, out of the water: a prop at x, y (her middle), turned by `angle`, nose toward `dir`.
const FISH = [
  ['.....dd...', 'd...FPPF..', 'dd.FPPxeFF', '.ddFFFeeFF', '.ddFFFeeFm', 'dd.FffFFF.', 'd...ffff..'],
  ['.....dd...', '....FPPF..', '.d.FPPxeFF', '.ddFFFeeFF', '..dFFFeeFm', '.ddFffFFF.', '.d..ffff..'],
];
export function fishProp(me, more = {}) {
  const prop = { kind: 'goldfish', owner: me, x: me.x, y: me.y, s: me.s, dir: me.face || 1, angle: 0, alpha: 1, every: 110, ...more, drawFront(now) {
    const ctx = env.ctx, s = prop.s, art = FISH[Math.floor(now / prop.every) % 2];
    ctx.save();
    ctx.globalAlpha *= prop.alpha;
    ctx.translate(Math.round(prop.x), Math.round(prop.y));
    if (prop.angle) ctx.rotate(prop.angle);
    for (const [r, row] of art.entries()) for (const [i, k] of [...row].entries()) if (k !== '.') {
      ctx.fillStyle = me.look.color('@' + k, i, r, now);
      ctx.fillRect((prop.dir > 0 ? i - 5 : 4 - i) * s, (r - 3) * s, s, s);
    }
    ctx.restore();
  } };
  props.add(prop);
  return prop;
}

export default {
  label: 'Rolls along in the bowl',
  // The glass as it is turned just now, whatever turns it. (Not over a picture somebody drew for her.)
  patch(me) {
    if (Math.abs(me.rot) < 0.001) return null;
    const { variant, form, fly } = me.pose, shown = variant || form || fly?.(clockNow(), me.view);
    if (shown && isPicture(shown)) return null;
    const steps = Math.round((me.view === 'side' ? me.face : 1) * me.rot * 180 / Math.PI / STEP), all = 360 / STEP;
    return rimAt((steps % all + all) % all * STEP);
  },
  async walk(ledge, toX, g, { stayTurned = false } = {}) {
    const me = g.me, p = me.pose;
    let geo = ledge.geom();
    if (!geo) return false;
    const from = me.x - geo.x1, goal = toX - geo.x1, dir = Math.sign(goal - from), far = Math.abs(goal - from);
    if (far < 0.5) return true;
    p.eyes = 'center';
    setShape(me, 'side', 'side', dir);
    await wait(150, g);
    turnTo(me, dir);
    const bubbles = air(me);
    try {
      // Whole turns, so the opening is on top again when it stops; for a short way it only rocks there.
      const round = far / (me.design.body.level.at[0] * me.s), turns = round > 0.6 * TURN ? Math.max(1, Math.round(round / TURN)) : 0;
      const top = SPEED * me.s * (me.hurry ? 2.1 : 1) * (me.design.moves?.pace ?? 1), pull = top / 0.55;
      let gone = 0, v = 0, last = clockNow();
      // Up against the glass: nothing yet.
      await animate(me.hurry ? 120 : 320, g, t => { p.variant = swims(clockNow(), 'l', 80); turned(me, dir * 0.07 * Math.sin(t * 3 * Math.PI)); });
      last = clockNow();
      while (gone < far) {
        await tick(g);
        const now = clockNow(), dt = Math.min(0.1, (now - last) / 1000), brake = Math.sqrt(2 * pull * (far - gone));
        last = now;
        geo = ledge.geom();
        if (!geo) return false;
        const before = v;
        v = Math.max(2 * me.s, Math.min(top, v + pull * dt, brake));
        gone = Math.min(far, gone + v * dt);
        const u = gone / far;
        me.x = geo.x1 + (gone >= far ? goal : from + dir * gone);
        me.y = geo.y;
        turned(me, dir * (turns ? TURN * turns * u : Math.min(round, 1.1) * Math.sin(Math.PI * u)));
        p.variant = swims(now, v > before + 0.01 ? 'l' : v < before - 0.01 ? 'r' : '');
      }
      upright(me);
      await slosh(g);
    } finally { props.delete(bubbles); upright(me); Object.assign(p, { variant: null, eyes: 'center' }); }
    if (!stayTurned) { setShape(me, 'normal', 'front'); await wait(160, g); }
    return true;
  },
  // A jump: down to the bottom, up against the top of the glass, and the bowl goes with her, once round in the air.
  async hop(target, g, toScale = g.me.s) {
    const me = g.me, p = me.pose, s0 = me.s;
    let end = target();
    if (!end) return false;
    const x0 = me.x, y0 = me.y, dir = Math.abs(end.x - x0) > 2 * s0 ? Math.sign(end.x - x0) : 0, dist = Math.hypot(end.x - x0, end.y - y0);
    turnTo(me, dir || me.face || 1);
    try {
      p.variant = 'low';
      await wait(120, g);
      const over = arcHeight(end.y - y0, clamp(dist * 0.28, 4 * s0, 13 * s0)), bubbles = dir && dist > 14 * s0 ? air(me) : null;
      try {
        await animate(clamp(dist * 1.9, 380, 900), g, t => {
          end = target() || end;
          me.x = lerp(x0, end.x, t); me.y = lerp(y0, end.y, t);
          me.s = Math.round(lerp(s0, toScale, clamp((t - 0.35) / 0.3, 0, 1)));
          me.rotAround = 'center';
          me.rot = bubbles ? dir * TURN * easeInOut(t) : 0;
          me.jump = 4 * over * t * (1 - t);
          p.variant = swims(clockNow(), t < 0.3 ? 'l' : t > 0.8 ? 'r' : '');
        });
      } finally { if (bubbles) props.delete(bubbles); }
      upright(me);
      const q = neckOf(me);
      drops(me, q.x, q.y, waterIn(me), { n: 5, speed: 20, up: 1, life: 420 });
      await slosh(g);
    } finally { upright(me); p.variant = null; }
    setShape(me, 'normal', 'front');
    await wait(110, g);
    return true;
  },
};
