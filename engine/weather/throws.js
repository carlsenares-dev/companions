// Throws at each other. While snow lies somebody who stands in it now and then throws a snowball at somebody else, wherever that one is: in another window, higher or lower, or on its way past. It sees it, ducks and
// sniggers, makes a ball without taking its eyes off it, winds up and throws, ahead of one that walks. The one it hits looks who that was, and every second time throws one back, at most three to and fro.
// Whoever hit laughs, and has nothing to do with it as soon as it is looked at. Two that stand near each other in the snow have a snowball fight instead (fight.js).
//
// Only the thrower has a run for it. The other one isn't asked and goes on with what it does, until the ball is there: what that does to it is what a ball of the person's does (hits.js). If it can't be hit by then
// (somebody has it in their hand, it does something with others) or isn't there any more, the ball flies on, down to the next edge below, and leaves its snow there. In the air it is nobody's: whatever becomes
// of its thrower, it goes its way.
//
// And a ball that was for the person, and that nobody took, is thrown at one of the others, too (`passes`, for endings.js): by these rules, but at whoever can be hit, at once, and past the pointer that it was held out to.
//
// It never comes near the pointer nor goes through a window that is in front of both, and nobody begins while the person works, or did a moment ago. One throw at a time on a page, whoever throws: while somebody has one of
// these, or one at the pointer, or a fight, nobody else begins, and one that was hit throws none back once a fight waits that somebody chose. The numbers are `throws` in snow.js.
import { during, env, tick, wait, animate, chance, clamp, easeInOut, easeOut, hash, isCurrent, lerp, pick, rand, Cancelled, stoppable } from '../core.js';
import { clockNow } from '../clock.js';
import { hooks } from '../hooks.js';
import { baseOf, bodyHere, handPoint, heightOf, idleIsHeld, pulse, setShape, spotPoint, standHere } from '../companion.js';
import { can } from '../catalog.js';
import { gatherings, keepsStill } from '../activity.js';
import { meetsRound } from '../clickable.js';
import { eyesOn } from '../pointer-moves.js';
import { pointerAt } from '../pointer.js';
import * as fx from '../particles.js';
import * as world from '../world.js';
import { props } from '../stage.js';
import { sameSurface } from '../abilities/company.js';
import { everyFrame, placeOn } from '../abilities/footing.js';
import { SNOW, splat, takesOne } from '../abilities/snowball.js';
import { handless, middleOf } from '../abilities/snowballfight.js';
import { createBallLook } from './balllook.js';
import { drops, lets, makes, oops, ready, tilts, yardOn } from './fight.js';
import { isHidden } from './hidden.js';
import { stands } from './hits.js';
import { laugh as giggles } from './reactions.js';
import { showsAt, snowFor, standsInIt } from './moves.js';
import { HALF, laughsAt, ohWell, rimmed } from './teasing.js';

const LONGEST = 100;                                       // ms: no frame takes a ball further than it goes in this
const NEXT_TO = 0.12;                                      // so much of its way a ball is still beside its thrower: whoever stands there isn't in its way
const walks = o => { const g = !o.anchor && o.along?.geom(); return !!g && Math.abs(g.y - o.y) <= 2 && o.x >= g.x1 && o.x <= g.x2; };
const rests = o => !!o.anchor && !o.moving;

// `hits`: hits.js. resting(): how long the person hasn't worked. free(): nothing else is thrown just now nor waits to be, and nobody has a ball for the person. other(): something else is on that companions do with a snowball: the next throw comes only a while after that, too. apart(o): it is about something that a ball would spoil. on(): there
// is snow, and there may be snowballs. less(): whether there is to be less motion.
export function createThrows({ kind, cast, hits, resting, free = () => true, other = () => false, apart = () => false, on = () => true, less = () => false }) {
  const own = kind.throws, look = createBallLook(kind), rim = rimmed(kind);
  let snowfall = null, n = 0;                              // which one it is, and how many there were in it
  let last = 0, looked = -Infinity;                        // when the last one was over, and when somebody was looked for
  let now = null;                                          // the one that goes on: { who: has a ball just now, count: how many balls were thrown, parts: how many runs and balls of it there are, until: somebody may still throw one back, over, looked: whoever was hit looks at who threw, none: there was no snow for one any more, so it doesn't count }
  const thrown = new WeakMap();                            // a companion -> when one was last thrown at it
  const flying = new Set();                                // the balls in the air
  const doers = new Set();                                 // those who are at it now, each with a run for that
  const seen = { throws: 0, hits: 0, misses: 0, exchanges: 0 };       // (to look at)

  // ---------- when ----------
  const busy = () => !!now && (now.parts > 0 || clockNow() < now.until);
  // Each time after another while (never, where nobody gets together), and everybody in a turn of its own. (By numbers of their own: nothing else on the page is any different for it.)
  const share = (k, what) => hash(Math.floor((snowfall ?? 0) / 1000) + n, k, what), between = ([a, b], k) => a + (b - a) * k;
  const due = me => {
    const k = cast().indexOf(me), { wait: pace } = gatherings();
    return clockNow() - last > (between(own.again, share(0, 21)) + share(k, 22) * own.turns) * pace && resting() >= own.free + between(own.more, share(k, 23));
  };
  const mayThrow = me => can(me, 'weather') && !me.evil && standsInIt(me) && (hooks.joins?.(me, null) ?? true);
  // Whether it can be thrown at. (Asked again as the ball leaves the hand, and in part once more as it touches it.)
  const open = o => cast().includes(o) && hits.open(o, { from: true }) === 'yes' && !apart(o);
  const goal = (me, o) => o !== me && !!o.hit && !!o.bbox && (rests(o) || walks(o)) && !o.sleeping && !o.evil && !keepsStill(o) && can(o, 'weather') && open(o);
  // Those two would rather have a fight.
  const fights = (me, o) => sameSurface(me, o) && standsInIt(o) && Math.abs(o.x - me.x) < own.fights * me.s;

  // In every frame: as long as something else goes on with a snowball there is none, and the rest until the next begins after that.
  function step() { if (other()) last = clockNow(); }

  // Asked by one that rests: its script, or null. `began`: the last snowfall.
  function notice(me, began, plays, accept = () => true) {
    const at = clockNow();
    if (now && !busy()) { if (!now.none) { last = now.over; n++; } now = null; }
    if (began !== snowfall) { snowfall = began; n = 0; last = at; }
    if (now || began === null || at - looked < own.looksFor || idleIsHeld() || less() || !on() || !due(me) || !mayThrow(me) || !free()) return null;
    const all = cast().filter(o => goal(me, o) && !fights(me, o) && !(at - thrown.get(o) < own.same)).sort((a, b) => share(cast().indexOf(a), 24) - share(cast().indexOf(b), 24));
    const o = all.slice(0, own.tries).find(o => snowFor(me, Math.sign(o.x - me.x)) && wayTo(me, o, handOf(me), HALF * me.s));
    if (o && !accept(o)) return null;
    looked = at;
    if (!o) return null;
    const throwsOne = g => begins(g, o);
    return throwsOne;
  }
  async function begins(g, o) {
    if (busy() || !free()) return;
    now = { who: null, count: 0, parts: 0, until: -Infinity, over: clockNow(), looked: false };
    await throwsAt(g, o, now);
  }
  // A part of it, a run or a ball, until that is over in whatever way.
  async function part(its, does) {
    its.parts++;
    try { return await does(); } finally { its.parts--; its.over = clockNow(); }
  }

  // ---------- where to ----------
  const handOf = me => ({ x: me.x, y: me.y - heightOf(me) * 0.7 });
  // Where to hit that one with a ball of that radius: its middle, or a little higher, if the ball were on the ground before it is there.
  const middle = (o, R) => { const { x, y } = middleOf(o); return { x, y: o.anchor?.rest === 'hang' ? y : Math.min(y, o.y - R - 1) }; };
  // And where that will be in so many ms, if it goes on like that: as far as it is going, or its edge does. `goes`: how fast it went just now.
  function placeIn(o, R, ms, goes) {
    const { x, y } = middle(o, R), q = o.along?.geom();
    if (!walks(o) || !goes) return { x, y };
    const to = o.dest && spotPoint(o, o.dest), end = to && Math.abs(to.y - o.y) <= 2 && (to.x - o.x) * goes > 0 ? to.x : goes > 0 ? q.x2 : q.x1, far = goes * ms;
    return { x: x + (Math.abs(end - o.x) < Math.abs(far) ? end - o.x : far), y };
  }
  // The way of a ball from there to that one: { from, to, ms, up }, as an arc `up` page pixels over the straight line, all of them at the same pull of gravity; or null, if none is free. It comes down on whom it is meant for,
  // also on one further up, and to one further down it sets out level at the lowest. `keeps`: so far its middle stays from the pointer (page pixels).
  function wayTo(me, o, from, R, goes = 0, keeps = farFrom(R)) {
    const { S } = env, rough = middle(o, R), hand = handOf(me), way = Math.hypot(rough.x - hand.x, rough.y - hand.y) / S;
    if (way < own.near[0] || way > own.near[1]) return null;
    const ledges = world.discoverLedges(), wins = world.windowList(), others = cast().filter(q => q !== me && q !== o && q.alpha > 0 && q.bbox).map(q => q.bbox);
    for (const higher of own.higher) {
      let to = rough, up = 0, ms = 0;
      for (let k = 0; k < 3; k++) {
        const rise = (from.y - to.y) / S;
        up = Math.max(clamp(Math.abs(to.x - from.x) / S * own.arc.share, ...own.arc.up) * higher, Math.abs(rise) / 4 + (rise > 0 ? own.arc.over : 0)) * S;
        ms = clamp(Math.sqrt(8 * up / (own.arc.pull * S)) * 1000, ...own.flies);
        to = placeIn(o, R, ms, goes);
      }
      const it = { from, to, ms, up };
      if (isFree(it, R, me, o, ledges, wins, others, keeps)) return it;
    }
    return null;
  }
  const along = ({ from, to, up }, t) => ({ x: from.x + (to.x - from.x) * t, y: from.y + (to.y - from.y) * t - 4 * up * t * (1 - t) });
  // So far from the pointer the middle of a ball stays, and whether that is nearer.
  const farFrom = R => own.clear * env.S + R, nearPointer = (x, y, far) => { const p = pointerAt(); return !!p && Math.hypot(x - p.x, y - p.y) < far; };
  // What a ball that comes down from there to here falls onto, or null.
  function under(x, from, y, ledges, wins) {
    const it = from < y ? world.surfaceBelow(x, from + 2, ledges, wins) : null;
    return it && it.g.y <= y ? it : null;
  }
  function isFree(way, R, me, o, ledges, wins, others, keeps) {
    const a = baseOf(me.anchor), b = o.anchor ? baseOf(o.anchor) : o.along, top = world.ceiling() ?? 0, step = own.looksEvery * env.S / (Math.hypot(way.to.x - way.from.x, way.to.y - way.from.y) + 2 * way.up);
    // (And on past its goal, down to where it would fall: only the pointer matters there. Near the end of an edge it may as well fall past that.)
    const lands = ({ x1, x2 }, x) => x > x1 + 2 * own.looksEvery * env.S && x < x2 - 2 * own.looksEvery * env.S;
    for (let t = step, was = way.from; t < 4; t += step) {
      const q = along(way, t), { x, y } = q;
      if (nearPointer(x, y, keeps < farFrom(R) ? keeps : keeps + env.S)) return false;
      const falls = under(x, was.y + R, y + R, ledges, wins);
      if (t >= 1) { if ((falls && lands(falls.g, x)) || x < 0 || x > env.W || y > env.H) return true; was = q; continue; }
      if (falls || x < R || x > env.W - R || y < top + R || !(world.showsAt(a, x, y, wins) || world.showsAt(b, x, y, wins))) return false;
      if (t > NEXT_TO && others.some(({ l, r, t: high, b: low }) => x > l - R && x < r + R && y > high - R && y < low + R)) return false;
      was = q;
    }
    return true;
  }

  // ---------- the ball ----------
  // On its way by itself, with a token of its own (`its`): as clear() ends it. How that ends: 'hit', 'missed' or null (it came to nothing), and `over` from then on.
  function flies(its, ball, way, o, { R, r, middle, keeps = farFrom(R), hit }) {
    const flight = { over: false, how: null, stop: { me: { gen: 0 }, n: 0 }, ball }, { stop } = flight;
    const ends = how => {
      flight.how = how; flight.over = true; flying.delete(flight); props.delete(ball);
      if (how === 'hit') { seen.hits++; its.until = clockNow() + own.answers; } else if (how) seen.misses++;
    };
    const speed = t => { const a = along(way, t), b = along(way, t + 0.01), k = 1000 / (0.01 * way.ms); return { vx: (b.x - a.x) * k, vy: (b.y - a.y) * k }; };
    async function goes() {
      let t = 0, was = way.from, at = clockNow(), touched = false;
      const step = 0.5 * R / (Math.hypot(way.to.x - way.from.x, way.to.y - way.from.y) + 2 * way.up);
      for (;;) {
        await tick(stop);
        if (!props.has(ball)) return null;                 // (its thrower has gone from the page, and all it had)
        const now = clockNow(), until = t + Math.min(LONGEST, now - at) / way.ms, ledges = world.discoverLedges(), wins = world.windowList();
        // (A window was put in front of one of them: else it would go on before that, from nobody or at nobody that anybody sees.)
        if (isHidden(o) || isHidden(ball.owner)) { crumbles(ball, R, under(ball.x, ball.y, env.H, ledges, wins)); return null; }
        at = now;
        while (t < until) {
          t = Math.min(until, t + step);
          const q = along(way, t);
          // The pointer has come into its way: it falls apart there. (By a pixel less than was looked for before: on its way it is at other places than those.)
          if (nearPointer(q.x, q.y, keeps < farFrom(R) ? keeps - env.S : keeps)) { crumbles(ball, R, under(q.x, q.y, env.H, ledges, wins)); return null; }
          Object.assign(ball, q, { angle: ball.angle + (way.to.x - way.from.x > 0 ? 1 : -1) * own.spin * step });
          if (!touched && o.hit && cast().includes(o) && meetsRound(o.hit, q.x, q.y, R)) {
            touched = true;
            // (A middle one is only for one that stands.)
            if (open(o) && (!middle || rests(o)) && hits.hit(o, { ...q, r, ...speed(t), thrown: true, ...hit }) !== 'through') { bursts(ball, R, o.anchor ? baseOf(o.anchor) : o.along); return 'hit'; }
          }
          const falls = under(q.x, was.y + R, q.y + R, ledges, wins);
          if (falls) { ball.y = falls.g.y - R; bursts(ball, R, falls.ledge, falls.g); return 'missed'; }
          if (q.x < -R || q.x > env.W + R || q.y > env.H + R) return 'missed';
          was = q;
        }
      }
    }
    flying.add(flight);
    part(its, goes).then(ends, e => { ends(null); if (!(e instanceof Cancelled)) throw e; });
    return flight;
  }
  // It bursts there, and its snow comes down on that surface.
  function bursts({ x, y, units = 0, owner }, R, ledge, ground = null) {
    const { S } = env, wide = Math.max(1, Math.round(2 * R / S));
    splat(x, y, owner.s, { power: clamp(R / (HALF * owner.s), 0.8, 1.7) });
    let lies = 0;
    if (ledge) for (let k = 0; k < wide; k++) lies += hooks.weather?.put?.(ledge, x + (k - (wide - 1) / 2) * S, units / wide) ?? 0;
    if (ground && !lies && units) fx.emit({ kind: 'square', x, y: ground.y - S / 2, life: 900, size: 1.6, color: SNOW[1], fade: 1 });
  }
  // It falls apart in the air, and its snow is where that comes down (`falls`: under(), or null).
  function crumbles({ x, y, units = 0, owner: { s } }, R, falls = null) {
    if (falls && units) hooks.weather?.put?.(falls.ledge, x, units);
    for (let k = 0; k < 8; k++) fx.emit({ kind: 'square', x: x + rand(-0.6, 0.6) * R, y: y + rand(-0.6, 0.6) * R, vx: rand(-3, 3) * s, vy: rand(0, 6) * s, g: 60 * s, life: rand(220, 360), size: rand(0.6, 1.2), color: pick(SNOW), shrink: true, fade: 1 });
  }

  // ---------- what they do ----------
  // It throws one at that one, and sees what comes of it.
  const throwsAt = (g, o, its) => part(its, () => throwing(stoppable(g, () => !on()), g, o, its)).catch(e => { if (!(e instanceof Cancelled) || !isCurrent(g)) throw e; });      // (no snow, no snowballs: that's all)
  // Its eyes on that one, or on whatever its `mark` is (the ball in the air), in every frame of its token `g`. goes(): how fast that one goes (page pixels a ms).
  function eyesAt(g, o) {
    const { me } = g, far = [], its = { mark: o, looks() {
      const at = clockNow();
      far.push({ at, x: o.x });
      while (far.length > 1 && at - far[0].at > own.watches) far.shift();
      eyesOn(me, its.mark === o ? middleOf(o) : its.mark);
      return me.pose.eyes;
    }, goes() { const { at, x } = far[0], ms = clockNow() - at; return walks(o) && ms > 0 ? (o.x - x) / ms : 0; } };
    return Object.assign(its, { g: everyFrame(g, its.looks) });
  }
  // The ball leaves the hand at `from`, if there is a way: from then on it is on its own, and its thrower looks after it. Its flight, or null.
  function letsGo(its, me, o, yard, ball, from, sees, { R, r, middle, keeps }) {
    const way = !!me.anchor && goal(me, o) && wayTo(me, o, from, R, sees.goes(), keeps);
    if (!way) return null;
    yard.balls.delete(ball);
    ball.held = null;
    its.looked = its.none = false; seen.throws++;
    if (++its.count === 2) seen.exchanges++;
    thrown.set(o, clockNow());
    sees.mark = ball;
    return flies(its, ball, way, o, { R, r, middle, keeps, hit: { from: me, back: back => answers(back, me, its) } });
  }
  async function throwing(g, run, o, its) {
    const { me } = g, p = me.pose, yard = yardOn(baseOf(me.anchor)), sees = eyesAt(g, o), { g: watch, looks } = sees;
    const one = { g: watch, me, dir: Math.sign(o.x - me.x) || 1, bare: handless(me), looks, there: x => showsAt(yard.ledge, x) };
    const still = () => !!me.anchor && goal(me, o);
    let flight = null;
    its.who = me; doers.add(me);
    const hasNone = () => { if (its.who === me) its.who = null; };
    try {
      standHere(me);
      ready(one);
      looks();
      await sniggers(watch);
      if (!still()) return;
      let ball = await makes(yard, one);
      if (!ball) { its.none = true; return; }
      const side = Math.sign(o.x - me.x) || one.dir;
      // It is gone, or can't be thrown at any more. (Without hands it can only kick to the side the ball lies on.)
      if (!still() || (one.bare && side !== one.dir)) { drops(yard, ball, { power: 0.4 }); await ohWell(g, watch, own.looks); return; }
      one.dir = side;
      const big = rests(o) && middleFor(me, o, one);
      if (big) ball = await grows(yard, one, ball, big);
      const small = !ball.over, R = small ? HALF * me.s : ball.r * env.S;
      // (What it does goes by how large it is for whom it hits: a huge one's small ball is a small one for a tiny one, too.)
      const r = small ? Math.min(R, 0.9 * kind.hits.middle * o.s) / env.S : ball.r;
      await lets(yard, one, ball, async from => {
        flight = letsGo(its, me, o, yard, ball, { ...from() }, sees, { R, r, middle: !small });
        if (!flight) { drops(yard, ball, { power: 0.4 }); return; }
        if (small) ball.drawFront = at => rim(ball, me.s, at);
        while (!flight.over) await tick(watch);
        hasNone();
      }, { ...own, over: ball.over });
      if (!flight) { await ohWell(g, watch, own.looks); return; }
      await afterIt(g, its, o, sees, flight, one);
    } finally {
      hasNone(); doers.delete(me);
      for (const ball of yard.balls) drops(yard, ball, { power: 0.4 });
      if (yard.loose) yard.puts(yard.loose.at().x, yard.loose.units);
      Object.assign(p, { armsFront: false, armL: 'side', armR: 'side', eyes: 'center', grip: null });
      Object.assign(me, { rot: 0, jump: 0 });
      if (isCurrent(run)) setShape(me, 'normal', 'front');
    }
  }
  // What comes of it: it missed, oh well; or it laughs until that one looks who it was, and sees whether it throws one back.
  async function afterIt(g, its, o, sees, flight, one) {
    const { g: watch } = sees;
    if (flight.how !== 'hit') { await wait(own.looks * 0.6, watch); sees.mark = o; await ohWell(g, watch, own.looks); return; }
    sees.mark = o;
    await laughsAt(watch, one.dir, own);
    // Until that one looks who it was. Who, me?
    for (const until = clockNow() + own.waits; !its.looked && clockNow() < until && cast().includes(o);) await tick(watch);
    if (!its.looked) return;
    await oops({ ...one, g });
    // Does that one make a ball now? It stays where it is and sees it come, and laughs if it goes past.
    const another = () => [...flying].find(({ ball }) => ball.owner === o);
    let comes = null;
    for (const until = clockNow() + own.stands; its.parts > 1 && clockNow() < until && cast().includes(o); await tick(watch)) { comes = another() ?? comes; sees.mark = comes && !comes.over ? comes.ball : o; }
    sees.mark = o;
    if (comes?.how === 'missed') await giggles(watch);
  }

  // ---------- one that was for the person ----------
  // Whom this one could throw it at just now, the nearest first, or null: whoever can be hit, whether it had its turn or was thrown at a moment ago or not. `it`: { side: where it has the ball, low: only to that side, keeps }.
  function goalFor(me, ball, { side, low, keeps }) {
    if (busy() || !on() || !free() || less() || idleIsHeld() || !me.anchor || resting() < kind.offers.free) return null;
    const R = ball.r * env.S, from = low ? { x: ball.x, y: ball.y } : handOf(me), far = o => Math.hypot(o.x - me.x, o.y - me.y);
    return cast().filter(o => goal(me, o) && (!low || Math.sign(o.x - me.x) === side)).sort((a, b) => far(a) - far(b)).find(o => wayTo(me, o, from, R, 0, Math.min(keeps, farFrom(R)))) ?? null;
  }
  // It throws the ball it has, as large as that is, at that one, and sees what comes of it: whether it was thrown. winds(g), swings(g), rests(g): it winds up, throws, and lets it be where there is no way any more. `g`: its run, `run`: as long as there is snow.
  async function passes(g, run, yard, ball, o, { dir, keeps, winds, swings, rests }) {
    if (busy() || !free()) return false;                 // (while it had the idea somebody else began)
    const { me } = g, its = now = { who: me, count: 0, parts: 0, until: -Infinity, over: clockNow(), looked: false, none: true }, sees = eyesAt(run, o), R = ball.r * env.S;
    doers.add(me);
    const hasNone = () => { if (its.who === me) its.who = null; };
    try {
      return await part(its, async () => {
        await winds(sees.g);
        Object.assign(ball, ball.held());
        // (It hits as a small one, however small that one is.)
        const flight = letsGo(its, me, o, yard, ball, { x: ball.x, y: ball.y }, sees, { R, r: Math.min(R, 0.9 * kind.hits.middle * o.s) / env.S, middle: false, keeps: Math.min(keeps, farFrom(R)) });
        if (!flight) { hasNone(); await rests(sees.g); return false; }
        await swings(sees.g);
        while (!flight.over) await tick(sees.g);
        hasNone();
        await afterIt(g, its, o, sees, flight, { g: sees.g, me, dir, bare: handless(me) });
        return true;
      });
    } finally { hasNone(); doers.delete(me); }
  }

  // Hee hee: it makes itself small and shakes with it.
  async function sniggers(g) {
    const { me } = g;
    pulse(me, 'stretch');
    await wait(own.looks * 0.45, g);
    setShape(me, 'squash', 'front');
    await animate(own.looks * 0.75, g, t => { me.jump = Math.abs(Math.sin(t * 3 * Math.PI)) * 0.8 * me.s; });
    me.jump = 0;
    setShape(me, 'normal', 'front');
  }

  // Now and then a middle one, for one that stands: how large it is ({ r: units, takes: how many columns }), if its thrower is large enough for that and there is room to roll it.
  function middleFor(me, o, { dir }) {
    if (!chance(own.middle)) return null;
    const r = kind.hits.middle * own.larger * o.s / env.S, q = baseOf(me.anchor).geom(), R = r * env.S, far = me.x + dir * (me.shape.bw / 2 * me.s + 2.4 * R);
    const room = q && far > Math.max(q.x1, 0) && far < Math.min(q.x2, env.W) && bodyHere(me).t - 3 * R > (world.ceiling() ?? 0);
    return room && R < own.lifts * me.shape.bh * me.s ? r : null;
  }
  // It rolls the ball it has through the snow beside it until it is that large, and gets it up over its head. (Without hands it stays where it is, for the kick.) The ball it is then: `over()`: where it is held.
  async function grows(yard, one, small, r) {
    const { me, dir, bare, g } = one, p = me.pose, arm = dir > 0 ? 'armR' : 'armL', { S } = env, takes = takesOne(me, yard.ledge), half = me.shape.bw / 2 * me.s, first = 1.5 * me.s / S;
    const at = placeOn(yard.ledge, me.x, me.y), start = small.held(), ball = { kind: 'snowball', owner: me, x: start.x, y: start.y, r: first, angle: 0, units: small.units, held: null, alpha: 1 };
    ball.drawFront = at => look(ball.r, at, ball.held ? { ...ball.held(), angle: ball.angle } : ball);
    const beside = () => ({ x: at().x + dir * (half + ball.r * S), y: at().y - ball.r * S });
    yard.balls.delete(small); props.delete(small);
    yard.balls.add(ball); props.add(ball);
    // Down with it, and off it rolls.
    let from = start;
    await animate(140, g, t => { const to = beside(); Object.assign(ball, { x: lerp(from.x, to.x, t), y: lerp(from.y, to.y, t * t) }); });
    p[arm] = 'hold';
    let column = null;
    await animate(own.rolls, g, t => {
      const k = easeInOut(t);
      ball.r = lerp(first, r, k);
      Object.assign(ball, beside(), { angle: dir * 5 * k });
      tilts(me, dir * 0.08 * Math.abs(Math.sin(t * 3 * Math.PI)));
      const here = Math.floor(ball.x / S);
      if (here !== column) { column = here; ball.units += takes(ball.x); }
    });
    tilts(me, 0);
    if (bare) { p[arm] = 'side'; ball.held = placeOn(yard.ledge, ball.x, ball.y); return Object.assign(ball, { over: ball.held }); }
    // Up with it, on both hands.
    const high = () => me.y - me.jump - Math.min(bodyHere(me).t, handPoint(me, 'L').y) + (ball.r - 0.5) * S;
    const over = () => { const h = high(); return { x: me.x + Math.sin(me.rot) * h, y: me.y - me.jump - Math.cos(me.rot) * h }; };
    Object.assign(p, { armL: 'up', armR: 'up' });
    pulse(me, 'squash');
    from = { x: ball.x, y: ball.y };
    await animate(own.lift, g, t => { const to = over(), k = easeOut(t); Object.assign(ball, { x: lerp(from.x, to.x, k), y: lerp(from.y, to.y, k) - 4 * 2 * me.s * t * (1 - t) }); });
    ball.held = over;
    return Object.assign(ball, { over });
  }

  // The last part of what a hit does (reactions.js), once it is up again: it looks who that was. And every second time it throws one back, if it stands on something and there is snow for it.
  async function answers(g, by, its) {
    const { me } = g;
    if (its !== now || !cast().includes(by) || idleIsHeld()) { its.until = -Infinity; return; }
    await part(its, async () => {
      its.until = -Infinity;
      setShape(me, me.view === 'side' ? 'side' : 'normal', me.view === 'side' ? 'side' : 'front', Math.sign(by.x - me.x) || me.face);
      const watch = everyFrame(g, () => eyesOn(me, middleOf(by)));
      eyesOn(me, middleOf(by));
      await wait(own.looks * 0.4, watch);
      its.looked = true;
      await wait(own.looks * 0.6, watch);
      me.pose.eyes = 'center';
    });
    if (its.count >= own.most || !chance(own.back) || !on() || !free() || less() || !me.anchor || me.moving || !stands(me) || keepsStill(me) || me.evil || !can(me, 'weather') || !snowFor(me, Math.sign(by.x - me.x)) || !goal(me, by) || !wayTo(me, by, handOf(me), HALF * me.s)) return;
    await during(g, 'throw', () => throwsAt(g, by, its), [by]);
  }

  // There is no snow any more, or everything has another size: nothing is in the air.
  function clear() {
    const falls = ({ x, y }) => under(x, y, env.H, world.discoverLedges(), world.windowList());
    for (const { ball, stop } of [...flying]) { stop.me.gen++; if (props.delete(ball)) crumbles(ball, HALF * ball.owner.s, falls(ball)); }
  }

  // thrower(): who has a ball for somebody just now, from when it begins to make one until that has come down.
  return { step, notice, busy, goalFor, passes, thrower: () => now?.who ?? [...flying][0]?.ball.owner ?? null, isAt: me => doers.has(me), clear, flies: () => flying.size > 0, seen: () => ({ ...seen, busy: busy(), air: [...flying].map(({ ball }) => ball) }) };
}
