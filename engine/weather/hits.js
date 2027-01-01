// What a ball of the weather does to the companion it meets. Whoever throws one (index.js hands it on) calls hit(me, ball) once per throw and
// companion, at the touch: it says whether the ball flies on ('through'), goes on over that one, which costs it some of its speed ('over'), stays there with that one stuck in it ('holds'), or bursts there
// ('stop'), leaves snow on the one it hit and starts what that does about it (reactions.js, ride.js and stuck.js, through the runtime's `strike`). The burst is the ball's.
// Snow that falls on somebody (bury.js) goes by the same rules. A ball that a companion threw (`from`: throws.js) hits only whoever is free just then, and no matter how often: the person's balls go by their own hits alone, and only those catch anybody.
import { modeOf } from '../modes.js';
import { bystander } from '../records.js';
import { env, chance, rand } from '../core.js';
import { clockNow } from '../clock.js';
import { props } from '../stage.js';
import * as fx from '../particles.js';
import { canSee } from '../clickable.js';
import { keepsStill } from '../activity.js';
import { idleIsHeld } from '../companion.js';
import { bowled, flinches, swings } from './reactions.js';
import { whileSeen } from './hidden.js';
import { insideOf } from './inside.js';
import { riderOf, rides } from './ride.js';
import { stuck } from './stuck.js';
import { canGreet, greeter } from '../greeter.js';

const HOP = 4;                       // up to so high (its pixels) it's still on what it walks along, as for the runtime
const hangs = me => me.anchor?.rest === 'hang';
// Nothing under it: it flies, falls or is high up in a jump. (Hovering in one place is its way of standing there.)
function flies(me) {
  const g = me.along?.geom(), walks = g && Math.abs(g.y - me.y) <= 2 && me.x >= g.x1 - 2 && me.x <= g.x2 + 2;
  return !hangs(me) && (me.jump > HOP * me.s || !(me.anchor || walks));
}
// It's on something that snow could lie on, too.
export const stands = me => !hangs(me) && !flies(me) && me.anchor?.ledge.kind !== 'air';
const onSomebody = me => me.anchor?.ledge.kind === 'top';

// `host`: whom it can hit and how (runtime/README.md, Hitting a companion); without one that knows, nobody. back(g): how one hit by the person's throw throws
// one back, as the last part of what it does about it (throwback.js). snowed(me): snow came down on it or hit it, struck(me, thrown): the ball did, whatever it does about that (thrown: the person's own). calm(): there is to be less motion.
export function createHits({ kind, host: { cast, hittable = () => 'no', strike = () => false }, back = null, snowed = () => {}, struck = () => {}, interrupt = () => false, calm = () => false }) {
  const { hits: { middle, large, again, many, within, wakes, aslant }, inside: { most, sticks } } = kind;
  const marks = new WeakMap();       // a companion -> { at: when it was last hit, times: of its hits lately, ducks, over: when one last flew over it, snow, rides: in which ball's seat it is, sits: the rider it is in a ball, until it is out of that and stands there again, caught: the last middle one caught it }
  const markOf = me => { let mark = marks.get(me); if (!mark) marks.set(me, mark = { at: -Infinity, times: [], ducks: false, over: -Infinity, snow: null, rides: null, sits: null, caught: false }); return mark; };

  const lately = new WeakMap();      // a companion -> when another one's ball last hit it: nothing of that counts for the person's

  // Whether something can hit it now, at that place ({ x, y }) if it is said (`from`: a ball of that companion's; nobody throws at one who is in a ball, until it stands there again): 'no', 'busy' (it goes on with what it does with others) or 'yes'.
  // `large`: nobody ducks out of the way of such a one, nor does it fly through somebody because one has just hit them.
  const open = (me, { from = null, at, large = false } = {}) => {
    if (from && !bystander(me, me.sleeping ? 'wake' : 'pose')) return 'no';
    const mark = marks.get(me), now = clockNow(); return (mark && (mark.rides || (!large && (mark.ducks || now - mark.at < again)))) || (from && (mark?.sits || now - lately.get(me) < again)) ? 'no' : hittable(me, at);
  };
  // A visit ends at contact, before the reaction is chosen.
  function contact(me, ball, large = false) {
    const how = open(me, { from: ball.from, at: ball, large });
    return how !== 'no' && interrupt(me) ? hittable(me, ball) : how;
  }
  // To which side it goes: away from the ball, 1 right, -1 left.
  const away = (me, { x, vx = 0, vy = 0 }) => Math.sign(Math.abs(vx) > aslant * Math.hypot(vx, vy) ? vx : me.x - x) || Math.sign(vx) || 1;

  function hit(me, ball) {
    if (ball.from) return hitByOne(me, ball);
    // (One with somebody in it goes on over everybody else, however large it is.)
    const size = ball.r * env.S / me.s, full = !!ball.seat && !ball.seat.free(), big = ball.thrown && (size >= large || full);
    const how = contact(me, ball, ball.thrown && size >= large), now = clockNow(), mark = markOf(me);
    if (how === 'no') { if (mark.ducks) mark.over = now; return 'through'; }
    mark.at = now;
    mark.times = [...mark.times.filter(then => now - then < within), now];
    stick(me, ball.x, ball.y, size);
    struck(me, !!ball.thrown);
    if (how === 'yes' && big) return goesOver(me, mark, ball);
    if (how === 'yes' && size >= middle && size < large) { const way = catches(me, mark, ball, size); if (way) return way; }
    if (how === 'yes') takes(me, mark, away(me, ball), size >= middle, ball);
    return big ? 'through' : 'stop';
  }
  // Another companion's. `ball.back(g)`: what it does about that at last, in place of throwing one at the pointer.
  function hitByOne(me, ball) {
    if (contact(me, ball) !== 'yes') return 'through';
    const size = ball.r * env.S / me.s;
    lately.set(me, clockNow());
    stick(me, ball.x, ball.y, size);
    struck(me);
    takes(me, { times: [], back: ball.back }, away(me, ball), size >= middle, ball);
    return 'stop';
  }
  const isFirm = me => stands(me) && !onSomebody(me) && !keepsStill(me);
  // Whether it really comes down on its body, or flies into it: the middle of the ball would go through that, the way it flies. One that only brushes past with its edge closes round nobody, or it would be drawn to them from beside.
  // (One that is higher than somebody small goes into them from the side as long as their middle is no further from its own than its edge: along the ground it always does.)
  function goesInto(me, { x, y, r, vx = 0, vy = 0 }) {
    const { bw, bh, leg = 0 } = me.shapes.normal, half = bw * me.s / 2, tall = (bh + leg) * me.s, speed = Math.hypot(vx, vy);
    const dx = me.x - x, dy = me.y - me.jump - tall / 2 - y;
    return !speed || Math.abs(vx * dy - vy * dx) <= Math.abs(vx) * Math.max(tall / 2, r * env.S) + Math.abs(vy) * half;
  }
  // A middle one of the person's closes round it, the first time, and then every second time; else it's bowled over, as where that only brushes past it (the next one has its turn). (So it is, too, asleep, with less motion, or where a ball as large as it needs has no room;
  // then the next one catches it.) What it is then: 'over', it rolls on with it, or 'holds', it's stuck there; or null.
  function catches(me, mark, ball, size) {
    const turn = !mark.caught, { seat } = ball;
    if (!goesInto(me, ball)) return null;
    mark.caught = false;
    if (!turn || !seat?.free() || !isFirm(me) || me.sleeping || calm() || idleIsHeld()) return null;
    const { r: needs, x: middle, over } = insideOf(me, kind), its = me.s / env.S;
    if (needs > most) return null;
    const x = me.x + middle * me.s, r = Math.max(ball.r, needs * its), dir = away(me, ball), way = seat.wayFor({ x, y: me.y, r, head: (Math.max(0, over - r / its) + sticks) * its });
    if (!way || !getsIn(me, mark, dir, ball, way === 'rolls' ? rides : stuck)) return null;
    mark.caught = true;
    seat.closes(way, { x, y: me.y, r, dir });
    return way === 'rolls' ? 'over' : 'holds';
  }
  // A large one takes somebody along who has something under it, if there is room for their face, beside those of whoever is in it already; one that comes down only if it comes down on them. Everybody else is bowled over. It bursts only
  // where the host holds everybody still.
  function goesOver(me, mark, ball) {
    const dir = away(me, ball), firm = isFirm(me), held = firm && idleIsHeld(), drops = Math.abs(ball.vy ?? 0) > Math.abs(ball.vx ?? 0);
    if (firm && !held && (!drops || goesInto(me, ball)) && getsIn(me, mark, dir, ball, rides, true)) return 'over';
    const falls = takes(me, mark, dir, true, ball);
    return held ? 'stop' : falls ? 'over' : 'through';
  }
  // Its seat is this one's from now on, and free again when that is over, in whatever way. (The run that was there before has yet to end.)
  function getsIn(me, mark, dir, { seat, thrown, r }, reaction, shares = false) {
    if (!seat) return false;
    const rider = riderOf(me, kind);
    if (shares && !seat.hasRoom(rider)) return false;
    const leaves = () => { seat.leave(rider); if (mark.rides === rider) Object.assign(mark, { rides: null, at: clockNow() }); };
    const stands = () => { if (mark.sits === rider) mark.sits = null; };
    mark.rides = mark.sits = rider;
    seat.reserve(rider);
    if (react(me, reaction, { dir, ...afterwards(me, mark, thrown), seat, rider, leaves, stands }, () => { leaves(); rider.out(); stands(); })) {
      rider.runs();
      // (What stuck to one whose eyes look out over the ball is under that with the rest of it, not on its eyes.)
      const { stalks, x, y } = rider.it;
      if (stalks) { mark.snow?.clear(); stick(me, me.x + x * me.s, me.y - me.jump + y * me.s, r * env.S / me.s); }
      return true;
    }
    leaves(); stands();
    return false;
  }
  // What comes after it: with one hit too many it ducks, else it may throw one back. One with a greeting of its own asks for peace with it after the
  // person's second.
  function afterwards(me, mark, thrown) {
    const ducks = mark.times.length >= many && { begin() { mark.times = []; mark.ducks = true; }, over: () => mark.over, end() { mark.ducks = false; } };
    const hello = mark.times.length === 2 && greeter(me), peace = g => { if (canGreet(me) && !idleIsHeld() && !me.evil && !keepsStill(me)) return hello.greets(g, 'peace'); };
    const last = thrown && !ducks ? mark.back ?? (hello ? peace : back) : null;
    return { ducks, back: last && whileSeen(last) };
  }
  // What it does about it: the first line that fits. Whether it was bowled over.
  function takes(me, mark, dir, hard, ball) {
    if (me.sleeping && !hard) { if (chance(wakes)) me.wakeRequest ||= ball.from && modeOf(me) ? 'noise' : true; return false; }     // (as a click does)
    if (flies(me) && !hard) return false;
    const loose = me.sleeping || hangs(me) || flies(me);                                  // (these fall whether they are at Still or not)
    const reaction = hard && (loose || !keepsStill(me)) ? bowled : hangs(me) ? swings : flinches;
    return react(me, reaction, { by: ball.from, dir, ...afterwards(me, mark, ball.thrown) }) && reaction === bowled;
  }
  // The way there for both: a reaction(g, { kind, contact, off, ...more }) of reactions.js, ride.js or stuck.js. `ends`: also to be put back when it's over.
  function react(me, reaction, { by, ...more } = {}, ends = null) {
    const mark = markOf(me);
    return strike(me, { by, keep: 'hanging', restore() { mark.ducks = false; ends?.(); },
      start: (g, contact) => reaction(g, { kind, contact, off: ms => mark.snow?.off(ms), ...more }) });
  }

  // Snow sticks to it, around the place on the page where it was hit.
  function stick(me, x, y, size) {
    const mark = markOf(me);
    snowed(me);
    if (!mark.snow || !props.has(mark.snow.prop)) mark.snow = snowOn(me, kind, cast);
    mark.snow.add(x, y, size);
  }

  // inBall(me): it sits in a snowball, or is still getting out of it. That holds for everything that others want of it: here for their balls, in the runtime for a friend somebody chose (showme.js), and as any reaction does for all that asks who is free there
  // (strike.js: `reacts`).
  return { open, hit, stick, react, inBall: me => !!marks.get(me)?.sits, touched: me => { markOf(me).at = clockNow(); }, clean: me => marks.get(me)?.snow?.clear() };
}

// ---------- the snow that sticks to it ----------
// Each speck has a place on the body, as shares of its width and height, and is drawn on the square of its drawing nearest to that, turned and
// lifted with it: so it goes along with whatever it does and is never beside it. In front of everyone, as a prop of nobody: it stays when the
// companion begins to do something else. (`sticks`: Infinity, and it stays until off() or clear().)
export function snowOn(me, { specks: { per, least, most, sticks, off: offIn }, colors }, cast) {
  const specks = [];                 // { across, down, color, until }
  const there = () => (cast().includes(me) && me.hit && me.rig ? me.hit : null);
  // Its body's squares that can be seen: the largest layer (its limbs swing; on a bowl whose water stays level the snow goes round with the glass).
  const squares = now => {
    const layers = me.rig.layers.filter(({ px }) => px).map(({ px }) => px), body = layers.reduce((a, b) => (b.length > a.length ? b : a), []);
    return body.filter(canSee(me.look, now));
  };
  const box = ({ L0, R0, top, bottom }) => ({ L0, top, wide: R0 - L0 + 1, tall: bottom - top + 1 });
  const nearest = (from, c, r) => {
    let best = null, least = Infinity;
    for (const q of from) { const d = (q[0] - c) ** 2 + (q[1] - r) ** 2; if (d < least) { least = d; best = q; } }
    return best;
  };
  function add(x, y, size) {
    const at = there();
    if (!at) return;
    const now = clockNow(), cos = Math.cos(at.rot), sin = Math.sin(at.rot), dx = x - at.x, dy = y - at.pivot, { L0, top, wide, tall } = box(me.rig);
    const c = (dx * cos + dy * sin) / at.s - 0.5, r = (dy * cos - dx * sin + at.pivot - at.y) / at.s - at.lift - 0.5, body = squares(now);
    const mid = nearest(body, c, r);
    if (!mid) return;
    // A round patch around there with a ragged edge, a little in the shade at its lower right.
    const n = Math.round(Math.min(most, Math.max(least, per * size)));
    const patch = body.map(q => ({ q, d: Math.hypot(q[0] - mid[0], q[1] - mid[1]) + rand(0, 0.9) })).sort((a, b) => a.d - b.d).slice(0, n);
    for (const { q, d } of patch) specks.push({ across: (q[0] + 0.5 - L0) / wide, down: (q[1] + 0.5 - top) / tall, until: now + sticks + rand(0, offIn),
      color: q[0] - mid[0] + q[1] - mid[1] > 0 && d > 1 ? colors.shade : d > 1.6 ? colors.body : colors.top });
    if (specks.length > 2 * most) specks.splice(0, specks.length - 2 * most);
  }
  // From now on they come off, all of them within `ms`.
  const off = (ms = offIn) => { const now = clockNow(); for (const one of specks) one.until = Math.min(one.until, now + rand(0, ms)); };
  const prop = { kind: 'specks', me, drawFront(now) {
    const at = there();
    if (at && specks.length) draw(at, now);
    let n = 0;
    for (const one of specks) if (one.until > now) specks[n++] = one;
    specks.length = n;
    if (!n) props.delete(prop);
  } };
  function draw(at, now) {
    const { ctx } = env, { s, rot, x, y, pivot, lift, floor } = at, { L0, top, wide, tall } = box(me.rig), cos = Math.cos(rot), sin = Math.sin(rot), body = squares(now);
    ctx.save();
    ctx.globalAlpha = me.alpha;
    ctx.translate(x, pivot); ctx.rotate(rot);
    for (const one of specks) {
      const q = nearest(body, L0 + one.across * wide - 0.5, top + one.down * tall - 0.5);
      if (!q) continue;
      const left = q[0] * s, up = y - pivot + (q[1] + lift) * s, midX = x + (left + s / 2) * cos - (up + s / 2) * sin, midY = pivot + (left + s / 2) * sin + (up + s / 2) * cos;
      if (midY + s / 2 > floor) continue;                    // (dug in)
      if (one.until > now) { ctx.fillStyle = one.color; ctx.fillRect(left, up, s, s); }
      else fx.emit({ kind: 'square', x: midX, y: midY, vx: (midX - x) * 2 + rand(-6, 6) * s, vy: -rand(2, 9) * s, g: 70 * s, life: rand(300, 480), size: rand(0.6, 0.95), color: one.color, fade: 1 });
    }
    ctx.restore();
  }
  props.add(prop);
  return { prop, add, off, clear() { specks.length = 0; props.delete(prop); } };
}
