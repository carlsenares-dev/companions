// Stuck in a snowball: a middle one that the person threw caught somebody (hits.js), and there is no way for it to roll on. It sits there with them in it, their face in an opening of it and whatever is longer than it sticking out (inside.js). They look
// down at themselves, throw their weight to either side, so that it rocks, hop a little way in it, away from the pointer, and strain: it falls in two, and out they come and shake themselves.
//
// The ball (ball.js) keeps the time from the touch on. How it moves meanwhile, and how who is in it moves with it, is told here for every moment (`movesOf`), and drawn by that: nothing is kept from one frame to the next. The reaction (`stuck`) only sees to
// the face, the arms and the legs, and to how it gets out. The numbers are `caught` in snow.js.
import { env, tick, animate, clamp, lerp, easeInOut } from '../core.js';
import { clockNow } from '../clock.js';
import { arrive, landsOn, pulse, spotPoint } from '../companion.js';
import { fallDown, spotUnder } from '../travel.js';
import { surfaceBelow } from '../world.js';
import { bowled, shakesOff } from './reactions.js';
import { getsIn, getsUp } from './ride.js';
import { crackAt, discsFor, drawnRadius, onPixels } from './balllook.js';

const bow = t => Math.sin(Math.PI * clamp(t, 0, 1));      // up and down again

// How it goes from the touch on. `dir`: to which side the ball went (1 right, -1 left); hops: how many, aside: to which side those go; step: how far each gets (units). Gives at(ms), the moment so long after the touch:
//   what     'hit', 'looks', 'rocks', 'hops' or 'strains'; over: it falls in two now
//   roll     how far the ball is rolled to the right (radians); lean: how much further who is in it is turned; out: how far that one is out of it (units, below 0: further in)
//   along    how far the hops have got (units); up: how high it is; press: by which share of its height it gives; shift: it trembles by so much to the side
//   crack    how far down it has cracked (0 to 1); crumbs: how many have fallen off it by now; to: to which side they move, 1, -1 or 0
export function movesOf({ stuck: own }, { dir, hops, aside, step }) {
  const { tilts, swings, back, settles, looks, rocks, rock, by, hop, high, gives, strains, follows, out } = own;
  const starts = { looks: swings, rocks: swings + looks }, first = starts.hops = starts.rocks + rocks * rock, last = starts.strains = first + hops * hop, ends = last + strains;
  const sideOf = k => (k % 2 ? dir : -dir);               // (the first time against the way it swung)
  // A hop: down a little, up and over, and down onto it again.
  const SETS = 0.3, LANDS = 0.8, air = u => clamp((u - SETS) / (LANDS - SETS), 0, 1);
  function rollAt(ms) {
    if (ms < swings) return dir * tilts * bow(ms / swings);
    if (ms < starts.rocks) return -dir * tilts * back * bow((ms - swings) / settles);
    if (ms < first) { const t = (ms - starts.rocks) / rock, k = Math.floor(t); return sideOf(k) * lerp(...by, k / Math.max(1, rocks - 1)) * bow(t - k); }
    if (ms < last) { const t = (ms - first) / hop; return aside * 0.12 * bow(air(t % 1)); }
    return 0;
  }
  function at(ms) {
    const roll = rollAt(ms), behind = ms < swings + settles + follows, lean = rollAt(ms + (behind ? -follows : follows)) - roll;
    const now = { what: 'hit', roll, lean, out: 0, along: 0, up: 0, press: 0, shift: 0, crack: 0, crumbs: 0, to: 0, over: ms >= ends };
    if (ms < starts.looks) return now;
    if (ms < starts.rocks) return { ...now, what: 'looks', out: 0.7 * out * bow((ms - starts.looks) / looks) };
    if (ms < first) {
      const t = (ms - starts.rocks) / rock, k = Math.floor(t);
      return { ...now, what: 'rocks', to: sideOf(k), out: 0.8 * out * bow(t - k), crumbs: k + (t - k > 0.5) };
    }
    if (ms < last) {
      const t = (ms - first) / hop, k = Math.floor(t), u = t - k, v = air(u);
      return { ...now, what: 'hops', to: aside, along: aside * step * (k + v), up: 4 * high * v * (1 - v), out: out * bow(v), press: gives * (u < SETS ? bow(u / SETS) : u > LANDS ? 0.8 * bow((u - LANDS) / (1 - LANDS)) : 0), crumbs: rocks + k + (u > LANDS) };
    }
    const t = Math.min(1, (ms - last) / strains);
    return { ...now, what: 'strains', along: aside * step * hops, press: gives * easeInOut(t), out: -out * easeInOut(t), shift: (Math.floor(ms / 30) % 2 ? 1 : -1) * 0.5 * t, crack: t, crumbs: rocks + hops };
  }
  return { at, ends };
}

// The reaction. `it` as in ride.js.
export async function stuck(g, it) {
  const { me } = g, { seat, rider, leaves, kind: { riding: { rights }, caught: { lasts, stuck: { shakes } } } } = it, p = me.pose;
  if (!getsIn(me, it, 0)) return bowled(g, it);
  // (`lasts`, as in ride.js: the ball lets it out long before that.)
  for (const from = clockNow(); seat.holds(rider) && clockNow() - from < lasts.stuck;) {
    await tick(g);
    const how = seat.moves();
    if (how) looksLike(p, rider, how);
  }
  const broke = seat.broke();
  leaves();
  if (rider.lets()) { if (broke) await leapsOut(g, it); else await getsUp(g, rights); }
  if (!me.anchor) {
    Object.assign(p, { eyes: 'wide', armL: 'side', armR: 'side', legs: 'stand' });
    await fallDown(g);
  }
  await shakesOff(g, it, shakes);
}
// Its face looks where its mind is, and its arms and legs, as far as they stick out, help as they can.
function looksLike(p, rider, { what, to, up }) {
  const kicks = what === 'rocks' || (what === 'hops' && up > 0), arms = (L, R) => rider.raises(L, R);
  p.legs = kicks ? rider.it.legs : 'stand';
  if (what === 'hit') { p.eyes = rider.opened() < 1 ? 'closed' : 'wide'; arms(1, 1); }
  else if (what === 'looks') { p.eyes = 'down'; arms(0, 0); }
  else if (what === 'rocks') { p.eyes = to > 0 ? 'right' : 'left'; if (to > 0) arms(1, 0); else arms(0, 1); }
  else if (what === 'hops') { p.eyes = up > 0 ? 'wide' : to > 0 ? 'right' : to < 0 ? 'left' : 'down'; const high = up > 0 ? 1 : 0; arms(high, high); }
  else { p.eyes = 'closed'; arms(0.4, 0.4); }
}
// The ball has fallen in two: stretched, its arms up, it leaps out, and comes down on what is under it. (Not where that is far down: there it falls.)
async function leapsOut(g, { kind: { caught: { stuck: { leaps, up, falls } } } }) {
  const { me } = g, p = me.pose, x0 = me.x, y0 = me.y;
  Object.assign(me, { rot: 0, rotAround: 'feet', jump: 0 });
  // (Its middle was in the middle of the ball: one that floats has the place of its feet under the edge then.)
  const to = surfaceBelow(x0, y0 + me.rig.top / 2 * me.s, undefined, undefined, ledge => landsOn(me, ledge)), spot = spotUnder(me, to);
  if (to.g.y - y0 > falls * env.S) return;
  Object.assign(me, { moving: true, dest: spot, anchor: null, along: to.ledge });      // (along: behind the same windows as before and after, engine/cover.js)
  Object.assign(p, { eyes: 'wide', armL: 'up', armR: 'up', legs: 'spread' });
  pulse(me, 'stretch');
  let end = { x: to.g.x1 + spot.dx, y: to.g.y };
  await animate(leaps, g, t => {
    end = spotPoint(me, spot) ?? end;
    Object.assign(me, { x: lerp(x0, end.x, t), y: lerp(y0, end.y, t), jump: 4 * up * me.s * t * (1 - t) });
  });
  Object.assign(me, { jump: 0, along: null });
  arrive(me, spot);
  Object.assign(p, { armL: 'side', armR: 'side', legs: 'stand' });
  pulse(me, 'squash');
}

// ---------- the ball in two ----------
// The two halves of a ball that fell in two: each rolls over onto its round side, away from the other one, and lies there for a moment. Then it is lying snow, and what is still seen of it sinks into that. They take no click.
export function createHalves(kind) {
  const { caught: { halves: own }, colors, mounds: { fine } } = kind, disc = discsFor(kind);
  let pair = null;
  // How far each has rolled over by now (radians): faster and faster, a little too far and back. And how much of it has sunk away.
  function opened(ms) {
    const t = ms / own.falls;
    return own.opens * (t < 1 ? t * t : 1 - 0.1 * bow((ms - own.falls) / own.lies));
  }
  const sunk = ms => clamp((ms - own.falls - own.lies) / own.sinks, 0, 1);
  function lands(sides) { const { lands: tell } = pair; pair.lands = null; tell?.(sides); }
  return {
    // `splits`: how far beside its middle it does (of its radius). `where()`: the middle of the ball as it stood there, on the page, or null when that is gone. lands(sides): they are snow from now on, those two places, or nothing (null).
    begin(ball) { this.clear(); pair = { ...ball, at: clockNow() }; },
    // Each frame.
    step(at) {
      if (!pair) return;
      const where = pair.where(), ms = at - pair.at, R = drawnRadius(pair.r);
      if (!where) { this.clear(); return; }
      if (pair.lands && ms >= own.falls + own.lies) lands([-1, 1].map(side => ({ x: where.x + side * R * own.opens, y: where.y + R })));
      if (sunk(ms) === 1) pair = null;
    },
    any: () => pair !== null,
    // Gone at once.
    clear() { if (pair) lands(null); pair = null; },
    draw(at) {
      const where = pair?.where();
      if (!where) return;
      const { ctx, S } = env, f = S / fine, { r } = pair, R = drawnRadius(r), across = Math.round(2 * R / S), ms = at - pair.at, angle = opened(ms), y = onPixels(where.y, R), low = sunk(ms) * 1.2 * R;
      // (What was inside is up now, with the crack for an edge.)
      const edge = Array.from({ length: 11 }, (_, i) => [(pair.splits + crackAt(i / 10)) * R, (i / 5 - 1) * R]), far = 1.2 * R;
      ctx.save();
      if (low) { ctx.beginPath(); ctx.rect(where.x - 4 * R, y - 2 * R, 8 * R, 3 * R); ctx.clip(); }
      for (const side of [-1, 1]) {
        const x = onPixels(where.x + side * R * angle, R), turned = side * angle;
        ctx.save();
        ctx.translate(x, y + low); ctx.rotate(turned);
        ctx.beginPath();
        ctx.moveTo(side * far, -far);
        for (const [cx, cy] of [[edge[0][0], -far], ...edge, [edge.at(-1)[0], far]]) ctx.lineTo(cx, cy);
        ctx.lineTo(side * far, far);
        ctx.closePath(); ctx.clip();
        ctx.rotate(-turned); ctx.translate(-x, -y - low);
        disc(across, across * fine, x - R, y + low - R, pair.angle + turned);
        ctx.translate(x, y + low); ctx.rotate(turned);
        ctx.strokeStyle = colors.ball.rim[1]; ctx.lineWidth = 2 * f;
        ctx.beginPath();
        edge.forEach(([cx, cy], i) => (i ? ctx.lineTo(cx, cy) : ctx.moveTo(cx, cy)));
        ctx.stroke();
        ctx.restore();
      }
      ctx.restore();
    },
  };
}
