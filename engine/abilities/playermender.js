// A player skin up on a giant of its own (playergiantbody.js) that blocks are knocked out of: it sees the hole, has a new block in its
// hand, and closes it at once, one block after the other. What is near the top it reaches from up there; for what is further down it climbs
// along its giant, and up again. playergiantfight.js lets it loose and says what happens to it; the rest it does by itself. Not an ability
// itself.
//
// Where it is, is a point of its giant's body, in the giant's pixels: x from the middle, y down from the ground (above it: less than 0).

import { clockNow } from '../clock.js';
import { clamp, lerp, easeInOut } from '../core.js';
import { handPoint } from '../companion.js';
import { props } from '../stage.js';
import { blockInHand } from './playerblocks.js';

const NEAR = 34;                       // what is no further under the top of the head than this it reaches from up there
const TOGETHER = 42;                   // holes so near each other are one job
const FLIES = 115;                     // ms a block takes from its hand into the hole

// every: ms from one block to the next. owner: whose thing the block in its hand is (as its giant).
export function menderOn(me, giant, { every = 62, owner = me } = {}) {
  const p = me.pose, k = me.s / giant.u, hand = blockInHand(me, 'R', Math.min(0.6, 0.8 / k));
  // (up: it goes up to the top and stays there, whatever is missing.)
  const M = { x: 0, y: -giant.over(0), every, up: false, working: false };
  let job = null, way = null, next = 0, put = -Infinity, arm = 'R', jolt = null;
  Object.assign(hand, { shown: false, owner });
  const top = x => -giant.over(x, 3 * k), onTop = () => M.y <= top(M.x) + 2;
  // It is thrown about for so many ms: up to `high` of its own pixels off its giant, or, turning `turns` times, all the way up onto the head.
  M.jolt = (ms, high, turns = 0) => { jolt = { t0: clockNow(), ms, high, turns, x: M.x, y: M.y }; next = Math.max(next, jolt.t0 + ms + 40); way = null; };
  // Those holes first (wants(h), a hole of playergiantbody.js), whatever it is at just now.
  let wants = null;
  M.goesFor = which => { wants = which; job = null; };
  M.ends = () => { props.delete(hand); me.jump = 0; };

  // The holes it goes for now, those nearest to it, and where it does that from: beside them, on the side of the middle, so that one sees them.
  function choose() {
    const all = giant.holes, asked = wants ? all.filter(wants) : [], open = asked.length ? asked : all;
    job = job?.filter(h => open.includes(h)) ?? [];
    if (!job.length && open.length) {
      const at = h => giant.holeOn(h), far = h => Math.hypot(at(h).x - M.x, at(h).y - M.y), first = open.reduce((a, b) => (far(b) < far(a) ? b : a)), q = at(first);
      job = open.filter(h => Math.hypot(at(h).x - q.x, at(h).y - q.y) < TOGETHER);
      way = null;
    }
    if (!job.length) { job = null; return null; }
    const at = job.map(giant.holeOn), x = at.reduce((sum, q) => sum + q.x, 0) / at.length, y = at.reduce((sum, q) => sum + q.y, 0) / at.length, side = Math.sign(x) || 1;
    arm = side > 0 ? 'R' : 'L';
    if (y < top(0) + NEAR) { const on = clamp(x - side * (5 + 4 * k), -30, 30); return { x: on, y: top(on) }; }
    return { x: x - side * (12 + 4 * k), y: Math.min(0, y + 5 * k) };
  }
  function goes(to, now) {
    if (!way || Math.hypot(to.x - way.to.x, to.y - way.to.y) > 9) way = { from: { x: M.x, y: M.y }, to, t0: now, ms: clamp(Math.hypot(to.x - M.x, to.y - M.y) * 2.9, 0, 330) };
    const t = way.ms ? clamp((now - way.t0) / way.ms, 0, 1) : 1;
    M.x = lerp(way.from.x, to.x, easeInOut(t)); M.y = lerp(way.from.y, to.y, easeInOut(t));
    return t === 1;
  }
  // A frame of it. False: it stands on top and has its hands free (for whoever steers with them).
  M.frame = now => {
    const spot = M.up ? null : choose(), there = jolt ? false : goes(spot ?? { x: 0, y: top(0) }, now), high = onTop();
    if (jolt && (spot === null || high)) M.y = Math.min(M.y, top(M.x));
    M.working = !!spot;
    if (spot && there && now >= next) {
      const h = job.reduce((a, b) => (b.y - a.y > 3 || (Math.abs(b.y - a.y) <= 3 && Math.abs(b.x) < Math.abs(a.x)) ? b : a));
      giant.put(h, handPoint(me, arm), FLIES);
      next = now + M.every; put = now;
    }
    const t = jolt ? Math.min(1, (now - jolt.t0) / jolt.ms) : 1;
    if (jolt?.turns) { M.x = lerp(jolt.x, 0, t); M.y = lerp(jolt.y, top(0), t); }
    const q = giant.spot(M.x, M.y);
    Object.assign(me, { x: q.x, y: q.y, rot: q.rot, rotAround: 'feet', jump: 0 });
    if (t < 1) {
      me.jump = 4 * jolt.high * me.s * t * (1 - t);
      if (jolt.turns) Object.assign(me, { rotAround: 'center', rot: q.rot + jolt.turns * 2 * Math.PI * easeInOut(t) });
      Object.assign(p, { armL: 'up', armR: 'up', legs: high ? 'spread' : 'kick', eyes: 'wide' });
      hand.shown = false;
      return true;
    }
    jolt = null;
    hand.shown = !!spot && now - put > 0.4 * M.every; hand.arm = arm;
    if (!spot && there) return false;
    const other = arm === 'R' ? 'L' : 'R', step = Math.floor(now / 70) % 2, throws = clamp((now - put) / M.every, 0, 1);
    if (!there) Object.assign(p, high ? { armL: 'up', armR: 'up', legs: step ? 'walkA' : 'walkB' } : { armL: step ? 2.9 : 2, armR: step ? 2 : 2.9, legs: step ? 'walkA' : 'walkB' });
    else Object.assign(p, { ['arm' + arm]: lerp(1.2, 2.4, throws), ['arm' + other]: high ? 0.5 : 2.8, legs: high ? 'stand' : 'spread' });
    p.eyes = spot ? (arm === 'R' ? 'right' : 'left') : 'center';
    return true;
  };
  return M;
}
