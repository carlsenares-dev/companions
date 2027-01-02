// What companions do when it snows, each of them with the body it has. Once in a snowfall it catches a flake: it notices the first ones,
// looks up and holds out a hand, a flake of its own sinks onto it, twinkles gold and is gone, and it hops for joy. About
// two and a half seconds.
//
// Where it catches it goes by its body (catcher): on a hand with nothing in it that isn't up already; without one on its nose, if it has one; else
// on top of its head or of the hat it wears, stretching up to it. Upside down without hands it gets it in the face.
//
// And where it stands in snow it plays with it now and then (thingsInSnow): a ball thrown up that comes down on its own head, or a snowball
// fight with a friend that stands in it too (fight.js). Who stands somewhere else goes up into it now and then (goingup.js). The Snowman throws one up all year round, and has a fight of his own where no snow lies
// (abilities/snowballfight.js). A few have a way with snow that is only theirs ("weather" in their moves, `snow` in the ability it names): that is what
// they mostly do there by themselves.
//
// Once begun it needs nothing of the weather's, so it ends as ever when the snow is switched off meanwhile.

import { ability } from '../abilities.js';
import { clockNow } from '../clock.js';
import { doing, during, env, pick, tick, wait, animate, clamp, rand, chance, Cancelled } from '../core.js';
import { cast, handPoint, setShape, pulse, standHere } from '../companion.js';
import { keepsStill } from '../activity.js';
import { modeOf } from '../modes.js';
import { armOf, armsKind, armsSeen, soleArm } from '../arms.js';
import { props } from '../stage.js';
import { hooks, findSpots, happyHop, lookAround, spots } from '../acts.js';
import { can } from '../catalog.js';
import { baseOf, travelTo } from '../travel.js';
import { aloft } from '../wander.js';
import { ownPart, mouthOf } from '../abilities/anybody.js';
import { headPoint } from '../abilities/headglow.js';
import { crown } from '../abilities/ontop.js';
import { sameSurface } from '../abilities/company.js';
import { fight, fightDue, handless, practise, rival } from '../abilities/snowballfight.js';
import { speck } from '../abilities/twinkle.js';
import { SPARKS } from '../abilities/gilded.js';
import { snowFight } from './fight.js';
import { isHidden, whileSeen } from './hidden.js';
import { SNOW_WEATHER } from './snow.js';

const HIGH = 16, FALL = 1150;          // how far above where it lands the flake begins (its pixels), and how long it takes down (ms)
const HELD_OUT = 1.2;                  // an arm that rests turned out this far (radians) or further is held out already
const AT_HAND = new Set([undefined, 'side', 'down', 'crossed']);      // how an arm is that it can hold out: hanging down, or folded
const OTHER_WAY = { up: 'down', down: 'up', left: 'right', right: 'left' };

// `report(error)` hears of an error in it; the companion goes on with its life as if nothing had been.
export async function catchFlake(g, report) {
  try { await caught(g, report); } catch (e) {
    if (e instanceof Cancelled) throw e;
    report(e);
  }
}

async function caught(g, report) {
  const { me } = g, p = me.pose, { eyes, armL, armR, legs } = p, { target, rot, rotAround } = me;
  const over = Math.cos(rot) < 0, front = target.view === 'front', { at, arm, sees } = catcher(me, over);
  const look = way => { p.eyes = over ? OTHER_WAY[way] : way; };      // (where it looks is told on the screen, and turned with it)
  let flake = null;
  try {
    // It notices them, and looks up.
    p.eyes = 'wide';
    if (front) pulse(me, 'stretch');
    await wait(220, g);
    look('up');
    await wait(260, g);
    if (arm) p[arm] = 'hold';
    else if (front && !over) setShape(me, 'tall');
    // One comes down, and it watches it land.
    flake = flakeFor(me, at, report);
    await wait(FALL * 0.75, g);
    look(sees);
    await wait(FALL * 0.25 + 260, g);
    // It twinkles and is gone.
    const { x, y } = at(), s = me.s;
    for (let k = 0; k < 8; k++) speck(me, x, y - s, { vx: 13 * s * Math.cos(k * Math.PI / 4 + 0.4), vy: 13 * s * Math.sin(k * Math.PI / 4 + 0.4), star: 0 });
    await animate(400, g, t => { flake.twinkle = t; });
    props.delete(flake);
    // What a joy: a little hop. (Hanging it swings instead.)
    p.eyes = 'closed';
    if (arm) p[arm] = 'up';
    me.target = target;
    if (over) await animate(420, g, t => { me.rot = rot + 0.1 * Math.sin(t * 2 * Math.PI); });
    else await happyHop(g, 1);
  } finally {
    props.delete(flake);
    Object.assign(p, { eyes, armL, armR, legs });
    Object.assign(me, { target, rot, rotAround, jump: 0 });
  }
}

// Where it catches a flake: { at(): the point on the screen it comes to lie on, now, arm: the arm it holds out for that
// ('armL', 'armR' or null), sees: where on the screen it looks to see it lie there }.
function catcher(me, over) {
  const body = (me.look?.design || me.design).body, side = me.target.view === 'side', forward = me.target.face < 0 ? 'left' : 'right';
  const which = freeHand(me, body, side);
  if (which) {
    const arm = body.arms?.style === 'block' ? armOf(body.arms, which) : { width: 1 }, w = arm.width / 2;
    const out = typeof arm.rest === 'number' ? arm.rest : { forward: side ? Math.PI / 2 : 0, up: Math.PI }[arm.rest] ?? 0;
    const held = out >= HELD_OUT || arm.rest === 'forward', angle = held ? out : Math.PI / 2;
    // (The hand's point is the middle of the arm's last row. It lies on the upper side of that, or on its end.)
    const lift = held && arm.rest === 'forward' && !side ? 2 * w - 0.5 : w * Math.abs(Math.sin(angle)) + 0.5 * Math.abs(Math.cos(angle));
    const inward = (w - 0.5) * Math.abs(Math.sin(angle));
    return { arm: held ? null : 'arm' + which, sees: side ? forward : which === 'L' ? 'left' : 'right',
      at: () => { const q = handPoint(me, which); return { x: q.x - Math.sign(q.x - me.x) * inward * me.s, y: q.y - lift * me.s }; } };
  }
  const nose = !body.level && ownPart(side ? body.side : body, 'nose');       // (what stays level is in a bowl: under glass)
  if (nose) return { arm: null, sees: side ? forward : 'down', at: () => headPoint(me, 'nose') };
  if (over) return { arm: null, sees: 'down', at: () => mouthOf(me) };
  return { arm: null, sees: 'up', at: () => crown(me) };
}

// A hand it can hold out with nothing in it, not up for something else (behind its head as it lounges) and not off the screen: 'L' or 'R' as its
// pose names them, or null. (From the front the left and the right one, by chance; side-on the near one, which armR moves.)
function freeHand(me, body, side) {
  if (armsKind(body) === 'none') return null;
  const { arms = {} } = body, p = me.pose, full = p.hold || p.grip ? p.holdArm || 'R' : null;
  if (side) return full || arms.grip || arms.gripL || !AT_HAND.has(p.armR) ? null : 'R';
  const reach = me.s * (me.shape.bw / 2 + (arms.style === 'block' ? arms.length ?? 4 : 3));
  const free = armsSeen(body).filter(which => {
    if (which === 'L' ? me.x - reach < 0 : me.x + reach > env.W) return false;
    // (One arm alone holds whatever is held, and does what the missing one is told to.)
    const pose = arms.only ? soleArm(p, which).pose : p['arm' + which], holds = arms.only ? full || arms.grip : which === full || arms[which === 'L' ? 'gripL' : 'grip'];
    return !holds && AT_HAND.has(pose);
  });
  return free.length < 2 ? free[0] ?? null : chance(0.5) ? 'L' : 'R';
}

// A flake of its own coming down onto at(), swaying less and less, where it lies until `twinkle` (0 to 1) makes it a gold
// sparkle that grows and is gone. It is a prettier one than the weather's others: a little star.
const STAR = [[0, -2], [0, -1], [0, 1], [0, 2], [-1, 0], [1, 0], [-2, -1], [2, -1], [-2, 1], [2, 1], [-1, -1], [1, -1], [-1, 1], [1, 1]];
function flakeFor(me, at, report) {
  const flake = { kind: 'flake', owner: me, at, twinkle: 0 }, t0 = clockNow(), sway = rand(0, 2 * Math.PI);
  // (What throws while it's drawn would cost its owner the place on the screen: runtime/index.js.)
  flake.drawFront = now => {
    try { drawFlake(at(), me.s, clamp((now - t0) / FALL, 0, 1), sway, flake.twinkle); } catch (e) { props.delete(flake); report(e); }
  };
  props.add(flake);
  return flake;
}
// k: how far down it is, 0 to 1.
function drawFlake(to, s, k, sway, twinkle) {
  const { colors } = SNOW_WEATHER, ctx = env.ctx, u = Math.max(1, Math.round(env.S / 2));
  const X = Math.round(to.x - u / 2 + Math.sin(sway + k * 6) * 2 * s * (1 - k)), Y = Math.round(to.y - u / 2 - 2 * u - HIGH * s * (1 - k));
  const dot = (c, r, color, down = 0) => { ctx.fillStyle = color; ctx.fillRect(X + c * u, Y + r * u + down, u, u); }, seen = Math.min(1, k * 6);
  if (twinkle < 0.25) {
    // (As with the others, a faint darker edge under it shows it on something light.)
    ctx.globalAlpha = 0.45 * seen;
    for (const [c, r] of STAR) dot(c, r, colors.under, Math.max(1, Math.round(u / 2)));
    ctx.globalAlpha = seen;
    for (const [c, r] of STAR) dot(c, r, twinkle ? SPARKS[2] : colors.top);
    dot(0, 0, twinkle ? SPARKS[0] : colors.cross);
  } else {
    const size = Math.round(5 * Math.sin(Math.PI * twinkle));
    for (let n = size; n > 0; n--) for (const [c, r] of [[n, 0], [-n, 0], [0, n], [0, -n]]) dot(c, r, n > 1 ? SPARKS[2] : SPARKS[1]);
    for (let n = size >> 1; n > 0; n--) for (const [c, r] of [[n, n], [-n, n], [n, -n], [-n, -n]]) dot(c, r, n > 1 ? SPARKS[3] : SPARKS[2]);
    dot(0, 0, SPARKS[0]);
  }
  ctx.globalAlpha = 1;
}

// ---------- in the snow ----------
const UPRIGHT = new Set(['stand', 'sit', 'lounge']), ROOM = 6;           // how it is on a surface to play there; what is left between two that fight (its pixels)
export const uprightOn = me => UPRIGHT.has(me.anchor?.rest);
export const standsInIt = me => uprightOn(me) && hooks.weather?.depthAt?.(baseOf(me.anchor), me.x) >= SNOW_WEATHER.playing.deep;

// A ball is made only where so much is drawn that everybody sees what it is made of (`playing.shows` units), whatever the field says about that place: on that edge at x; and for this one where it stands, or would (`at`: { ledge, x }), where its hands go
// down, or, without hands, beside its feet on that side (0: on either). (`is`: what is asked about there, instead.)
export const showsAt = (ledge, x) => { const { S } = env, { shows } = SNOW_WEATHER.playing; return [0, -S, S].some(off => hooks.weather?.drawnAt?.(ledge, x + off) >= shows); };
export function snowFor(me, side = 0, { ledge, x } = { ledge: me.anchor && baseOf(me.anchor), x: me.x }, is = showsAt) {
  if (!ledge) return false;
  return handless(me) ? (side ? [side] : [1, -1]).some(to => is(ledge, x + to * (me.shape.bw / 2 + 1) * me.s)) : is(ledge, x);
}

// Whether the two could have a snowball fight where they are: both in the snow on the same surface, not right beside each other.
export const inIt = (me, o) => sameSurface(me, o) && standsInIt(o) && Math.abs(o.x - me.x) > ((me.shape.bw + o.shape.bw) / 2 + ROOM) * me.s;
// (Somebody wants to see it: then a friend may as well.)
export const isAsked = me => doing(me)?.asked || undefined;
// Who would have one with it: the nearest one free there. (Neither where that would spoil something, before a snowman that is being built or across one: `apart` and `across` in index.js.)
const apart = me => hooks.weather?.apart?.(me) ?? false, across = (me, o) => hooks.weather?.across?.(me, o) ?? false;
export const friendFor = me => (apart(me) ? undefined : rival(me, o => can(o, 'weather', isAsked(me)) && (hooks.joins?.(o, me) ?? true) && inIt(me, o) && !apart(o) && !across(me, o)));
// Begins it, for somebody who has a friend already (the Snowman), if both play in the snow and stand in it like that. Whether it did.
export const bothHaveSnow = (me, o) => snowFor(me, Math.sign(o.x - me.x)) && snowFor(o, Math.sign(me.x - o.x));
export function fights(me, friend) {
  const began = can(me, 'weather') && can(friend, 'weather', isAsked(me)) && standsInIt(me) && inIt(me, friend) && bothHaveSnow(me, friend) && fight(me, friend, { game: snowFight });
  // Only this version of the Snowman's game depends on the weather.
  const play = began && modeOf(me) && doing(me);
  if (play?.id === 'snowballfight') play.snow = true;
  return began;
}

// When each may do something in the snow by itself again: now and then, not all the time while it lies there. (After a fight a little sooner. The page has its next one after the shorter of the two at the earliest.)
const again = new WeakMap();
export const fightsAgain = () => fightDue(SNOW_WEATHER.playing.rematch[0]);
export const enough = (me, wait = SNOW_WEATHER.playing.again) => again.set(me, clockNow() + rand(...wait));
export const had = me => clockNow() < again.get(me);
// Whether nobody else is on the page, for anybody to see, who would do anything in the snow with it. (It builds this snowfall's snowman as soon as it can: nobody else ever would.)
export const onItsOwn = me => !cast.some(o => o !== me && !o.evil && !o.atHome && can(o, 'weather') && !keepsStill(o) && !isHidden(o));

// What only this one does in the snow: whether it has done it. (It says false where there is no room for it.)
const OFTEN = 2 / 3;                                                     // how often, of the times it plays there by itself
const hasOwnWay = ({ design }) => (design.moves?.weather ?? []).some(name => ability(name)?.snow);
const ownWay = ({ design }) => { const names = (design.moves?.weather ?? []).filter(name => ability(name)?.snow); return names.length ? pick(names) : null; };
async function itsOwn(g, way) {
  try { return await way.snow(g) !== false; } finally { hooks.weather?.wades?.(g, 0); }
}
// Draw the wait in its usual place, even when two play separately.
// With a mode the chosen way can be refused, so wait for an actual play.
export function soloPlay(me) {
  if (!modeOf(me)) { enough(me); return alone; }
  const until = clockNow() + rand(...SNOW_WEATHER.playing.again);
  return g => alone(g, false, () => again.set(me, until));
}
// By itself: that, or a ball thrown up, where there is snow for one. For some never the ball (`always`: true, or whether it is so for this one now): it would spoil the joke. (`asked`: for a Show me, with snow or without.)
export async function alone(g, asked = false, began) {
  const id = ownWay(g.me), way = ability(id), always = typeof way?.always === 'function' ? way.always(g.me) : way?.always;
  if (way && (always || chance(OFTEN)) && await during(g, { id, snow: true }, () => itsOwn(g, way))) {
    began?.();
    return;
  }
  if (always || !(asked || snowFor(g.me))) { await lookAround(g); return; }
  began?.();
  await practise(g, { there: x => !!g.me.anchor && showsAt(baseOf(g.me.anchor), x), must: asked });
}

// What it could do next where it stands in the snow, for nextThings (engine/acts.js), all of it together as likely as `share`, and one as likely as the other. `fights`: whether
// there may be one now. builds(me, friend): how it would build a snowman (building.js), or null.
export function thingsInSnow(me, share, fights, builds = () => null) {
  const sole = onItsOwn(me);
  if (!standsInIt(me) || (had(me) && !sole)) return [];
  const friend = friendFor(me), rival = fights && fightsAgain() && friend && bothHaveSnow(me, friend) && friend, snowman = builds(me, friend), itself = !had(me) && (snowFor(me) || hasOwnWay(me)), part = share / (!!itself + !!rival + !!snowman);
  const byItself = g => soloPlay(me)(g);
  const instead = g => during(g, 'snowball', byItself);
  // (It may begin while the person types, like any meeting: all it waits for is the time since the last one, gatherings().)
  const hasFight = g => {
    if (hooks.weather.thrower?.() || !bothHaveSnow(me, rival) || !fight(me, rival, { game: snowFight })) return instead(g);      // (one throw at a time)
    for (const one of [me, rival]) enough(one, SNOW_WEATHER.playing.rematch);
  };
  const plays = [];
  if (itself) plays.push(['weather', part, byItself, 1.3, 'snowball']);
  if (rival) plays.push(['weather', part, hasFight, 2, 'snowFight', [rival]]);
  if (snowman) plays.push(['weather', part * (sole ? SNOW_WEATHER.up.eager : 1), async g => {
    if (!await snowman(g)) return instead(g);
    enough(me); if (friend) enough(friend);
  }, 2, 'snowman', snowman.others]);
  return plays;
}

// For a Show me: where it plays. Null, if it can lie deep enough where that one is (mayCome in index.js); else a place where it can, the nearest one, and rather one where it does already. (Null, too, where there is none.)
export const canLie = (ledge, x) => hooks.weather?.mayLie?.(ledge, x) >= SNOW_WEATHER.playing.room, canCome = (ledge, x) => hooks.weather?.mayCome?.(ledge, x) >= SNOW_WEATHER.playing.room;
function placeInSnow(me) {
  const { mayCome, depthAt } = hooks.weather ?? {}, { deep } = SNOW_WEATHER.playing;
  if (!mayCome || standsInIt(me) || (uprightOn(me) && canCome(baseOf(me.anchor), me.x))) return null;
  let place = null, nearest = Infinity;
  for (let tries = 0; tries < 6 && !place; tries++) for (const { spot, x, y } of findSpots(me)) {      // (one place on each, another one every time)
    const far = Math.hypot(x - me.x, y - me.y) * (depthAt(spot.ledge, x) >= deep ? 0.5 : 1);
    if (UPRIGHT.has(spot.rest) && canCome(spot.ledge, x) && far < nearest) { place = spot; nearest = far; }
  }
  return place;
}
// Where it doesn't stand in some yet that is enough for a ball that can be seen (where that can be: beside a narrow one's feet the edge may be over), a lot comes down there now, very fast, and it watches that until all of it is there.
// `wide`: so many of its pixels to either side, and then there has to be enough all the way, not only at its feet: its own way with the snow goes as far as that, and may find nothing to do there else.
async function firstSnow(g, wide) {
  const { me } = g, { settles } = SNOW_WEATHER.playing;
  if (me.anchor?.rest === 'lean') standHere(me);             // (one that leans plays on its feet anyway: it gets up to wait)
  const near = () => standsInIt(me) && (snowFor(me) || !snowFor(me, 0, undefined, canCome)), lies = () => near() && (!wide || allAlong(me, wide * me.s));
  if (lies()) return;
  let came = false;
  for (const since = clockNow(); uprightOn(me) && canCome(baseOf(me.anchor), me.x) && clockNow() - since < settles;) {
    hooks.weather.snowsOn(g, wide && [me.x - wide * me.s, me.x + wide * me.s]);
    const comes = hooks.weather.comes(g);
    if (!comes && near() && (came || lies())) break;
    came ||= comes;
    me.pose.eyes = 'up';
    await tick(g);
  }
  me.pose.eyes = 'center';
}
// Whether enough lies from its feet on up to `far` page pixels to either side, wherever some can come. (Under it feet have pressed it down.)
function allAlong(me, far) {
  const { S } = env, ledge = baseOf(me.anchor);
  for (let off = (me.shape.bw / 2 + 1) * me.s; off < far; off += S) for (const x of [me.x - off, me.x + off]) if (canCome(ledge, x) && hooks.weather.depthAt(ledge, x) < SNOW_WEATHER.playing.along) return false;
  return true;
}

// Asked to (Show me): what only it does, if there is something and room for it; else now and then a snowman, where one can be built, or a fight if there is snow and somebody for it,
// or a ball in the air. Its own and the ball also without any snow. First it goes where snow can lie, if it isn't there and there is such a place; falls(me): it is there now, and it has to snow
// if it doesn't yet and none lies there. `friend`: whoever a friend is needed for does it with that one, wherever it is. `what`: a 'fight' or a 'snowman' (goingup.js, plays), and nothing else: tells(reason)
// hears why it can't be, and tells(null) when it begins.
export async function playInSnow(g, falls = () => {}, { friend: named = null, what = null, tells = () => {} } = {}) {
  const { me } = g, { comes } = SNOW_WEATHER.playing;
  // (Switched on for this alone, the weather is there in a moment; one that was melting away hears of it then.)
  for (const t0 = clockNow(); (!hooks.weather?.mayCome || hooks.weather.on?.() === false) && clockNow() - t0 < comes;) await tick(g);
  if (what) { await hooks.weather?.plays?.(g, what, named, { falls, tells }); return; }
  const way = ability(ownWay(me));
  if (!way && named && await withFriend(g, named, falls, tells)) return;      // (they look for a place for that themselves)
  for (let again = true; again;) {
    const place = placeInSnow(me) ?? (aloft(me) ? spots.near(me) || spots.far(me) : null);   // (from up in the air down onto something first)
    if (place) await travelTo(place, g);
    falls(me);
    await firstSnow(g, way?.wide);
    again = isHidden(me) && !!await hooks.intoSight?.(g);  // (a window was put in front of it meanwhile: it comes out, and looks for a place there)
  }
  await whileSeen(g => playsThere(g, way, falls, named, tells))(g);
}
async function withFriend(g, named, falls, tells) {
  for (const one of chance(0.5) ? ['snowman', 'fight'] : ['fight']) if (await hooks.weather?.plays?.(g, one, named, { falls, tells })) return true;
  return false;
}
async function playsThere(g, way, falls, named, tells) {
  const { me } = g;
  if (way && await itsOwn(g, way)) return;
  if (named) {
    if (!way || !await withFriend(g, named, falls, tells)) await alone(g, true);
    return;
  }
  const friend = standsInIt(me) && friendFor(me), snowman = standsInIt(me) && chance(0.5) && hooks.weather.builds?.(me, friend, 'any');
  if (snowman && await snowman(g)) return;
  if (!friend || hooks.weather.thrower?.() || !bothHaveSnow(me, friend) || !fight(me, friend, { game: snowFight })) await alone(g, true);
}
