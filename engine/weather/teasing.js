// Throws for the person. Now and then, a few times in a snowfall, somebody who stands in the snow looks at the pointer, a glint in its eye, winds up and lobs a snowball that bursts beside its tip. And at most
// every few minutes, where the host says which window somebody types in, a ball that comes down on that window's top edge and leaves a little heap there.
//
// The pointer is the person's (engine/pointer.js), so this is the one thing that comes close to it, and only one that rests: for a moment already, but not for long, with nobody working, no other snowball about and
// no window over the whole page (a film, a talk). The ball stays on its thrower's side of the tip, takes no click, leaves nothing, and is gone at once when the person goes on working. Never with less motion. Nobody
// does it whose "Plays with the pointer" the person has switched off. (For most it is off from the start: that alone says nothing about snowballs, which have a switch of their own.) The ball for the typing never comes down over the window itself, and it stays away from the pointer.
//
// These are balls of the thrower's own, as in a snowball fight (fight.js), and not the page's one that a person can take (ball.js). The numbers are `teases` in snow.js.
import { env, clamp, isCurrent, pick, rand, wait, Cancelled } from '../core.js';
import { clockNow } from '../clock.js';
import { hooks } from '../hooks.js';
import { baseOf, heightOf, idleIsHeld } from '../companion.js';
import { can } from '../catalog.js';
import { gatherings } from '../activity.js';
import { calm, eyesOn, pointerAt, restingFor, stoppable, working } from '../pointer.js';
import * as fx from '../particles.js';
import * as world from '../world.js';
import { props } from '../stage.js';
import { blit } from '../pixels.js';
import { happyHop } from '../acts.js';
import { everyFrame, placeOn } from '../abilities/footing.js';
import { lob, SNOW, splat } from '../abilities/snowball.js';
import { handless } from '../abilities/snowballfight.js';
import { drops, lets, makes, ready, yardOn } from './fight.js';
import { standsInIt } from './moves.js';
import { twinkles } from './throwback.js';

// The ball in the air: with a rim, as the one that can be taken has it (balllook.js), or it couldn't be seen in front of a white page.
const ROUND = [' rrr ', 'r001r', 'r012r', 'r123r', ' rrr '].flatMap((row, r) => [...row].map((k, c) => [c - 2, r - 2, k]).filter(([, , k]) => k !== ' '));
const PIECES = 12;                                         // so many places of a ball's way are looked at before it is thrown

// free(): nobody makes the person a snowball or has one for them, and none is in the hand or on its way. resting(): how long the person hasn't worked. typed(): { ago, owner }: how long ago a key was pressed (ms), and
// whose window that was in; null: not known. less(): whether there is to be less motion.
// A window lies over the whole page: a film, a talk.
export function covered() { const { S, W } = env, top = world.ceiling() ?? 0; return world.windowList().some(({ l, r, t, b }) => l <= S && r >= W - S && t <= top + S && b >= world.floorY() - S); }

export function createTeasing({ kind, cast, free, resting, typed = () => null, less = () => false }) {
  const own = kind.teases, { rim } = kind.colors, round = ROUND.map(([c, r, k]) => [c, r, k === 'r' ? rim : SNOW[k]]);
  let snowfall = null, n = 0;                            // how many were thrown at the pointer in this snowfall
  let last = -Infinity, lastTyped = -Infinity, looked = -Infinity;      // when the last one of each kind was, and when somebody was looked for
  let out = null;                                        // whoever does it now (their run's token)

  // ---------- when ----------
  // It is played with where it is now: it came to rest a moment ago, and nobody works.
  const atRest = () => { const p = pointerAt(); return !!p?.hover && calm() && restingFor() >= own.rests && restingFor() <= own.moved && resting() >= own.free ? p : null; };
  const typing = () => { const it = typed(); return it && it.ago < own.typing.since ? it : null; };
  const pause = ms => { const { wait: pace } = gatherings(); return pace < Infinity ? ms * pace : Infinity; };
  const joins = me => can(me, 'weather') && !me.evil && standsInIt(me) && (hooks.joins?.(me, null) ?? true);

  // ---------- where to ----------
  const handOf = me => ({ x: me.x, y: me.y - heightOf(me) * 0.7 });
  // The way of a ball from there: { ms, up: how high over the straight line (page pixels) }. Never over the top of the screen.
  function arcTo(from, to, s) {
    const far = Math.hypot(to.x - from.x, to.y - from.y) / s, room = Math.max(0, Math.min(from.y, to.y) - (world.ceiling() ?? 0) - 3 * s);
    return { ms: clamp(far * 7, ...own.flies), up: Math.min(clamp(Math.abs(to.x - from.x) / s * 0.3, 5, 16) * s, room) };
  }
  const along = (from, to, up, t) => ({ x: from.x + (to.x - from.x) * t, y: from.y + (to.y - from.y) * t - 4 * up * t * (1 - t) });
  const near = (x, y, r) => cast().some(({ bbox: b, alpha }) => b && alpha > 0 && x > b.l - r && x < b.r + r && y > b.t - r && y < b.b + r);
  // Beside the pointer's tip, on the side of whoever throws it; right above it for one that is over it.
  function besideTip(me) {
    const p = atRest(), { S } = env;
    if (!p || covered()) return null;
    const from = handOf(me), dx = from.x - p.x, side = Math.abs(dx) > own.beside * S ? Math.sign(dx) : 0;
    const to = side ? { x: p.x + side * own.beside * S, y: p.y } : { x: p.x, y: p.y - own.beside * S }, far = Math.hypot(to.x - from.x, to.y - from.y) / S;
    if (far < own.near[0] || far > own.near[1] || (!side && from.y > p.y) || near(to.x, to.y, 4 * S)) return null;
    return to;
  }
  // On the top edge of the window that is typed in: the nearest place that shows, with nobody on it and the pointer elsewhere, to which the ball comes from above. { x, y, ledge, heap: true }
  function onEdge(me) {
    const it = typing(), { S } = env, win = it && world.windowList().find(({ id }) => id === it.owner);
    const ledge = win && world.discoverLedges().find(one => one.ownerId === win.id && one.kind === 'edge' && one.geom()?.y === win.t), q = ledge?.geom();
    if (!q) return null;
    const from = handOf(me), p = pointerAt(), clear = own.typing.clear * S, s = me.s, all = [];
    for (let x = q.x1 + 6 * S; x < q.x2 - 6 * S; x += 6 * S) all.push(x);
    all.sort((a, b) => Math.abs(a - from.x) - Math.abs(b - from.x));
    for (const x of all) {
      const to = { x, y: q.y }, far = Math.hypot(to.x - from.x, to.y - from.y) / S;
      if (far < own.near[0] || far > own.near[1] || !(hooks.weather.mayLie(ledge, x) > 0) || near(x, q.y - 2 * S, 4 * S)) continue;
      const { up } = arcTo(from, to, s);
      let free = true;
      for (let k = 0; k <= PIECES && free; k++) {
        const { x: a, y: b } = along(from, to, up, k / PIECES);
        free = !(a > win.l && a < win.r && b > win.t + 0.5) && !(p && Math.hypot(a - p.x, b - p.y) < clear);
      }
      if (free) return { ...to, ledge };
    }
    return null;
  }

  // Asked by one that rests: its script, or null. `began`: the last snowfall; plays(): whether anybody still plays in the snow of it.
  function notice(me, began, plays = () => true) {
    const now = clockNow();
    if (began !== snowfall) { snowfall = began; n = 0; }
    if (out && !isCurrent(out)) out = null;
    if (out || began === null || idleIsHeld() || less() || !joins(me)) return null;
    const teases = n < own.most && now - last > pause(own.again) && free() && me.does?.pointer !== false && !!atRest(), edge = !teases && now - lastTyped > pause(own.typing.every) && !!typing();
    if (!(teases || edge) || now - looked < own.looksFor) return null;
    looked = now;
    if (!plays()) return null;
    const aim = teases ? besideTip : onEdge;
    return aim(me) && (g => throws(g, aim, teases));
  }

  // ---------- what it does ----------
  async function throws(g, aim, teases) {
    const { me } = g, yard = yardOn(baseOf(me.anchor)), at = aim(me);
    if (!at) return;
    const dir = Math.sign(at.x - me.x) || 1, one = { g, me, dir, bare: handless(me) }, still = () => me.anchor && free() && aim(me);
    // Its eyes on the pointer, or on the window.
    const watch = everyFrame(g, () => eyesOn(me, (teases && pointerAt()) || at));
    out = g;
    try {
      ready(one);
      eyesOn(me, at);
      twinkles(me, dir);
      await wait(own.looks, watch);
      if (!still()) return;
      const ball = await makes(yard, one), to = still();
      // The person works again, or is somewhere else: it lets it drop.
      if (!to) { drops(yard, ball, { power: 0.4 }); return; }
      if (teases) { n++; last = clockNow(); } else lastTyped = clockNow();
      await lets(yard, one, ball, from => flies(g, yard, ball, from, to, teases));
      me.pose.eyes = 'closed';
      await happyHop(g, 1);
    } finally {
      if (out === g) out = null;
      for (const ball of yard.balls) drops(yard, ball, { power: 0.4 });
      if (yard.loose) yard.puts(yard.loose.at().x, yard.loose.units);
      Object.assign(me.pose, { armsFront: false, armL: 'side', armR: 'side', eyes: 'center', grip: null });
      Object.assign(me, { rot: 0, jump: 0 });
    }
  }
  async function flies(g, yard, ball, from, to, teases) {
    const { me } = g, start = from(), { ms, up } = arcTo(start, to, me.s), mine = teases ? stoppable(g, () => working()) : g;
    ball.drawFront = at => blit(round, ball.x - me.s / 2, ball.y - me.s / 2, me.s, at, null);
    const goal = teases ? to : placeOn(to.ledge, to.x, to.y);
    try { await lob(mine, ball, from, goal, ms, up / me.s); } catch (e) {
      if (!(e instanceof Cancelled) || !isCurrent(g)) throw e;
      yard.balls.delete(ball); props.delete(ball);        // (they work: nothing of it comes to the pointer any more)
      return;
    }
    yard.balls.delete(ball); props.delete(ball);
    if (teases) { bursts(ball, me.s); return; }
    splat(ball.x, ball.y - me.s, me.s, { power: 0.7 });
    for (let k = -2; k <= 2; k++) hooks.weather?.put?.(to.ledge, ball.x + k * env.S, own.typing.units * (3 - Math.abs(k)) / 9);
  }
  // All around, a few specks that are gone in a moment. (Every third one is as dark as the rim, for a white page.)
  function bursts({ x, y }, s) {
    for (let k = 0; k < own.specks; k++) {
      const a = 2 * Math.PI * (k + rand(-0.3, 0.3)) / own.specks, v = rand(12, 26) * s;
      fx.emit({ kind: 'square', x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 7 * s, g: 50 * s, life: rand(0.7, 1) * own.bursts, size: rand(1, 2), color: k % 3 ? pick(SNOW) : rim, shrink: true, fade: 1 });
    }
  }

  return { notice, busy: () => !!out && isCurrent(out), thrown: () => n };
}
