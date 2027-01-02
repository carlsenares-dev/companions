// Throwing back. Whoever the person hit with a snowball looks at them, once it is on its feet again, makes a ball of the snow that lies there, and lobs it over to beside
// the pointer. There it lies for a moment for the next throw, a game of catch, and crumbles when nobody takes it (ball.js). It is the last part of what a hit does (reactions.js), in the same run. The numbers are `back` in snow.js.
// Where no snow can be seen beside it, it only looks: there is nothing to make one of.
//
// It is the page's one ball (ball.js), made and held out like any other (offers.js), so whatever ends this, none is left lying about. It is never in the way: none
// comes while the person works, or while one lies on the page already, and it is aimed beside where the pointer was a moment ago, never at it (teasing.js throws one that comes closer, by rules of its own). If they begin to work meanwhile, it does
// something else with it (endings.js). Where it can't be thrown to, because it's too far, too close, or something is in between, it is held out as ever.
//
// Every second one goes somewhere else: at the person themselves, against the glass of the screen (glass.js), and whoever threw it laughs. Where there is no free place for that, it's a game of catch again.
//
// Who doesn't want any snow thrown at them ("Snow thrown at you") gets each held out.
//
// Everybody throws with what it has: with an arm, or, without hands or as small as the ball, with a kick.
import { env, tick, wait, animate, lerp, easeOut, easeInOut } from '../core.js';
import { clockNow } from '../clock.js';
import { idleIsHeld, pointOf, pulse, spanOf } from '../companion.js';
import { can } from '../catalog.js';
import { keepsStill } from '../activity.js';
import { eyesOn } from '../pointer-moves.js';
import { pointerAt, pointerWas } from '../pointer.js';
import { everyFrame } from '../abilities/footing.js';
import { glint } from '../abilities/moonlight.js';
import { SPARKS } from '../abilities/gilded.js';
import { leanBack, kickHop } from '../abilities/snowballfight.js';
import { stands } from './hits.js';
import { eyeLine } from './reactions.js';

// resting(): how long the person hasn't worked (runtime/README.md, Weather); not known, nobody throws one back. free(): nobody throws one at anybody else just now; until then it is held out. glass: glass.js, and laughs(g, dir): what it does when that one
// has burst there. wanted(): the person wants snow thrown at them. What this gives: that part of a reaction, throwsBack(g).
export function createThrowBack({ kind, ball, offers, glass = null, laughs = async () => {}, resting = () => 0, free = () => true, wanted = () => true }) {
  const own = kind.back;
  let atGlass = false;                                   // whether the next one goes against the glass
  let last = -Infinity;                                  // when somebody on this page threw one back

  // Where it is to lie: { dir: to which side of it that is, x, y: how high the pointer was, close: too close to its thrower for a throw }. Null: the person is busy,
  // their pointer wasn't here, it doesn't play in the snow (any more), or the host holds everybody still.
  function aim(me) {
    const p = !idleIsHeld() && can(me, 'weather') && resting() >= own.rests && pointerWas(own.ago);
    if (!p) return null;
    const dir = Math.sign(p.x - me.x) || 1, x = p.x - dir * own.beside * env.S;
    return { dir, x, y: p.y, close: dir * (x - me.x) < Math.abs(spanOf(me)[dir > 0 ? 1 : 0]) * me.s + kind.ball.size * env.S };
  }
  const may = me => stands(me) && !me.evil && !keepsStill(me) && clockNow() - last >= own.again && !ball.now() && offers.nobodyHas() && aim(me) !== null;

  async function throwsBack(g) {
    const { me } = g;
    if (!may(me)) return;
    // It looks at who that was.
    const { dir } = aim(me), look = everyFrame(g, () => watches(me, pointerAt()));
    watches(me, pointerAt());
    twinkles(me, dir);
    await wait(own.looks, look);
    const side = may(me) && offers.sideFor(me, pointerAt());
    if (side) await offers.holdOut(g, side, { throws: its => throws(g, its, () => { last = clockNow(); }) });
  }

  // It has the ball: true if it's to hold it out, false if it's thrown (threw() hears of that) or the person works again.
  async function throws(g, { arm, low, keeps, inHand, atFeet }, threw) {
    const { me } = g, p = me.pose, to = aim(me);
    if (!to) return false;
    keeps(low ? atFeet : inHand);
    if (!wanted() || !free()) return true;
    const place = atGlass && glass?.placeFor(me), its = place ? Math.sign(place.x - me.x) || to.dir : to.dir;
    if (!place && (to.close || !ball.reaches(to.x, to.y))) return true;
    // Back as far as it goes, and a moment longer: here it comes.
    const look = everyFrame(g, () => watches(me, pointerAt()));
    if (!low) p[arm] = 'up';
    await leanBack(look, its, own.winds, own.leans);
    await wait(own.stays, look);
    if (place) {
      const how = await throwsAtGlass(g, { arm, low }, threw);
      if (how !== null) return how;
    }
    const at = aim(me), goes = !!at && !at.close && free() && ball.lob(at.x, at.y, me);
    if (!goes) {
      if (!low) p[arm] = 'hold';
      await animate(own.winds / 2, g, t => { me.rot = -its * own.leans * (1 - easeOut(t)); });
      return !!at;
    }
    threw();
    atGlass = !!glass;
    const thrown = clockNow(), follow = everyFrame(g, () => watches(me, ball.now()));
    if (low) await kickHop(follow, to.dir, own.leans); else await swings(follow, to.dir, arm);
    // Its eyes go along with the ball until it lies there.
    while (clockNow() - thrown < own.watches && ball.now()?.state === 'flying') await tick(follow);
    return false;
  }
  // Out of the screen with it. False: it's thrown. Null: there is no place for it any more, it still has it.
  async function throwsAtGlass(g, { arm, low }, threw) {
    const { me } = g, at = aim(me) && wanted() && free() ? glass.placeFor(me) : null, its = at && ball.gives(g);
    if (!its) return null;
    threw();
    atGlass = false;
    const one = glass.flies(its, at), dir = Math.sign(at.x - me.x) || 1, follow = everyFrame(g, () => watches(me, one));
    if (low) await kickHop(follow, dir, own.leans); else await swings(follow, dir, arm);
    while (one.state === 'flying') await tick(follow);
    if (one.state === 'burst') await laughs(everyFrame(g, () => watches(me, pointerAt() ?? one)), Math.sign((pointerAt() ?? one).x - me.x) || dir);
    return false;
  }
  // The rest of a throw with an arm: over it goes, after the ball, and back up again.
  async function swings(g, dir, arm) {
    const { me } = g, p = me.pose, back = own.leans, over = back * own.follows;
    p[arm] = 'hold';
    pulse(me, 'stretch');
    await animate(own.throws, g, t => {
      if (t > 0.25) p[arm] = 'side';
      me.rot = dir * (t < 0.3 ? lerp(-back, over, easeOut(t / 0.3)) : over * (1 - easeInOut((t - 0.3) / 0.7)));
    });
    me.rot = 0;
  }

  return { throwsBack };
}

// Its eyes on something, as long as that is there.
function watches(me, at) { if (at) eyesOn(me, at); }
// The glint in its eye: in the one on that side.
export function twinkles(me, dir) {
  const { at } = me.design.body.eyes ?? {}, eye = at?.length ? at.map(cell => pointOf(me, cell)).reduce((a, b) => ((b.x - a.x) * dir > 0 ? b : a)) : { x: me.x + 2.5 * dir * me.s, y: me.y - (eyeLine(me) + 1) * me.s };
  for (const [color, arm] of [[SPARKS[2], 3], [SPARKS[0], 1]]) glint(me, eye.x + 0.5 * dir * me.s, eye.y - 0.5 * me.s, { color, arm, life: 480, delay: 140 });
}
