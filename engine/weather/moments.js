// What somebody does who keeps a snowman company (company.js says who, when and for how long at the most). Four things, each with the body it has:
//
//   greets   it stops to wave, or nods where it has no hands; the snowman winks, its hat goes up a little, and it looks after them
//   hugs     it leans on it with its eyes shut, a little heart goes up, and when it steps back there is snow on its front
//   sits     it sits down beside it and looks where the snowman looks, for a while
//   dances   it dances its own dance beside it, and the snowman's hat hops along
//
// The snowman doesn't go anywhere and says nothing: its face and its hat answer (`answers`, snowman.js). Everything else that a moment puts up goes on the list `left`, with what takes it away, and is gone however it ends.
// How somebody walks, leans, holds out an arm and stands there is building.js's (`does`). The numbers are `company` in snow.js.
import { env, animate, clamp, easeInOut, lerp, pick, wait } from '../core.js';
import { applyRest, bodyAt, cast, handPoint, spotPoint } from '../companion.js';
import { clockNow } from '../clock.js';
import { props } from '../stage.js';
import { pointerAt, restingFor } from '../pointer.js';
import { baseOf } from '../travel.js';
import { FLOOR } from '../world.js';
import { happyHop } from '../acts.js';
import { everyFrame } from '../abilities/footing.js';
import { heartProp } from '../abilities/hearts.js';
import { armOn, hasHands, hoversBy, limbOf, rowsOver, wayBy } from './builders.js';
import { snowOn } from './hits.js';

const LOVE = ['#FFD3E1', '#FF6F96', '#D93D6E'], TURN = 2 * Math.PI;

// `does`: how somebody moves who builds one. placeFor(): nextto.js. dances(): engine/together.js, with what everybody dances, or null while that isn't here. less(): whether there is to be less motion. leaves(man, boxes): handroom.js.
export function createMoments({ kind, men, does, placeFor, dances = () => null, less = () => false, leaves = () => true }) {
  const own = kind.company, { greets, hugs, sits, dances: danced } = own, { ready, goTo, shuffles, looksAt, eyes, arm, aims, tilt, sinks, shaped, topOf } = does;
  const headOf = man => men.middleOf(man, man.balls.length - 1);
  const middleOf = me => ({ x: me.x, y: (topOf(me) * 2 + me.y) / 3 });
  const sees = (part, man) => { const { x, y } = headOf(man); looksAt(part, x, y); };
  // Where its uppermost ball begins.
  const under = man => { const { y } = headOf(man); return y + man.balls.at(-1).tall / 2 * man.s; };
  // The boxes it takes at x, turned to the snowman on its `dir` side, leaning over to that by so much; one around all it is drawn with; and what it takes as it comes there.
  const rows = (me, man, dir, x, leans = 0) => rowsOver(me, dir, x, man.heap.y + hoversBy(me) * me.s, { leans }), whole = (me, man, x) => bodyAt(me, x, man.heap.y, me.s), comes = (me, man, x) => wayBy(me, whole(me, man, x));
  const placed = (me, man, how, { back = own.back, ...more }) => placeFor(me, man, { near: own.near, high: own.high, back }, { ...how, ...more });
  // It steps away along the edge as it is now, on the side where it stands.
  function retreat({ part: { me }, man }, how, more = {}) {
    const place = me.anchor && placed(me, man, how, more);
    if (!place || (me.x - place.ends) * place.dir <= 0) return null;
    const a = whole(me, man, me.x), b = whole(me, man, place.ends), way = { ...a, l: Math.min(a.l, b.l), r: Math.max(a.r, b.r) };
    return !man.own || leaves(man, [way, ...wayBy(me, way)]) ? place : null;
  }
  // The first look at each other, once it is there.
  async function meets({ part, man, place }) {
    await goTo(part, place.ledge, place.near);
    sees(part, man);
    await wait(own.sees, part.g);
  }
  const looksBack = ({ part: { me }, answers }) => answers.looks(() => middleOf(me));

  // ---------- greets it ----------
  // (With the arm on its other side: that one is before nothing of the snowman.)
  async function waves(part) {
    for (let k = 0; k < greets.waves; k++) {
      arm(part, -part.dir, 'up'); await wait(greets.wave * 0.55, part.g);
      arm(part, -part.dir, 'side'); await wait(greets.wave * 0.45, part.g);
    }
  }
  async function nods(part, man) {
    for (let k = 0; k < greets.nods; k++) {
      await animate(greets.nod, part.g, t => { tilt(part, part.dir * greets.bows * Math.sin(Math.PI * t)); part.me.pose.eyes = t > 0.2 && t < 0.8 ? 'closed' : part.me.pose.eyes; if (t >= 0.8) sees(part, man); });
      tilt(part, 0);
    }
  }
  async function greeting(it) {
    const { part, man, answers } = it, { me, g } = part;
    looksBack(it);
    await meets(it);
    shaped(me, 'stretch', 140);
    let done = false;
    const back = wait(greets.answers, g).then(() => { if (!done) { answers.winks(); answers.hops(greets.hop); } });
    back.catch(() => {});
    if (hasHands(me)) await waves(part); else await nods(part, man);
    await back;
    done = true;
    await wait(greets.stays, g);
    const exit = retreat(it, greets);
    if (!exit) return;
    await goTo(part, exit.ledge, exit.ends);
    sees(part, man);
    await wait(greets.looks, g);
  }

  // ---------- hugs it ----------
  const leansOf = me => Math.min(hugs.leans, Math.asin(Math.min(1, 4 / me.shapes.normal.bw)));
  // Where its arm lies on it: on the ball below the uppermost, as high as its shoulder where that can be.
  function belly({ me, dir }, man) {
    const { across, dc } = man.balls.at(-2) ?? man.balls[0], limb = limbOf(me, dir);
    return { x: man.x + (dc - dir * across * 0.22) * man.s, y: clamp(limb?.y ?? me.y, Math.min(under(man) + 2 * me.s, man.y - me.s), man.y - me.s) };
  }
  async function hugging(it) {
    const { part, man, answers, left } = it, { me, g, dir } = part, lean = leansOf(me);
    looksBack(it);
    await meets(it);
    // (One whose arms don't turn holds one out, where that isn't before the ball that somebody may want to take.)
    const holds = hasHands(me) && !limbOf(me, dir) && handPoint(me, armOn(me, dir)).y > under(man);
    await animate(hugs.comes, g, t => {
      sinks(part, t); tilt(part, dir * lean * easeInOut(t)); aims(part, belly(part, man), easeInOut(t));
      if (t > 0.5) { eyes(part, 'closed'); if (holds) arm(part, dir, 'hold'); }
    });
    const heart = heartProp(me, { size: hugs.size, colors: LOVE });
    left.push(() => props.delete(heart));
    // (Over its own head, on the side of the snowman.)
    const up = t => { heart.x = me.x + dir * me.shapes.normal.bw / 4 * me.s; heart.y = topOf(me) - (4 + hugs.rises * t) * me.s; heart.alpha = clamp(Math.min(t * 6, (1 - t) * 3), 0, 1); };
    up(0);
    let winked = false;
    await animate(hugs.holds, g, t => {
      // (It presses it once more, and a little less than all the way at first.)
      tilt(part, dir * lean * (1 - hugs.gives * Math.sin(TURN * t) ** 2)); aims(part, belly(part, man), 1);
      up(t);
      if (t > 0.4 && !winked) { winked = true; answers.winks(); }
    });
    props.delete(heart);
    const snow = snowOn(me, kind, () => cast);
    left.push(snow.clear);
    snow.add(me.x + dir * me.shapes.normal.bw / 2 * me.s, me.y - me.shapes.normal.leg * me.s - me.shapes.normal.bh * 0.4 * me.s, hugs.snow);
    await animate(hugs.lets, g, t => { sinks(part, t, 0); tilt(part, dir * lean * (1 - easeInOut(t))); aims(part, belly(part, man), 1 - easeInOut(t)); });
    tilt(part, 0); arm(part, dir, 'side');
    sees(part, man);
    const exit = retreat(it, {}, { leans: lean, back: hugs.back });
    if (!exit) return;
    await shuffles(part, exit.ends, hugs.backs);
    // It sees what it has got on itself, and shakes that off.
    eyes(part, 'down');
    await wait(hugs.looks, g);
    snow.off(hugs.shakes * 0.7);
    await animate(hugs.shakes, g, t => { tilt(part, 0.1 * Math.sin(TURN * 3 * t) * (1 - t)); part.me.pose.eyes = 'closed'; });
    tilt(part, 0);
    sees(part, man);
    await wait(hugs.stays, g);
  }

  // ---------- sits down beside it ----------
  // On an edge its legs hang over that; on the ground, and where nobody may hang over anything, it sits on what is there.
  function sitsDown(me) {
    if (baseOf(me.anchor) !== FLOOR) { me.anchor = { ...me.anchor, rest: 'sit' }; applyRest(me, me.anchor); }
    if (!me.pose.sit) Object.assign(me.pose, { sit: true, legs: 'none' });
  }
  function getsUp(me) { me.anchor = { ...me.anchor, rest: 'stand' }; applyRest(me, me.anchor); }
  // Whether it looks at the pointer by itself now (gaze.js).
  const seesPointer = man => { const p = pointerAt(), { x, y } = headOf(man), { within, forgets } = kind.gaze; return !!p?.hover && restingFor() < forgets && Math.hypot(p.x - x, p.y - y) <= within * env.unit; };
  // Where its face is turned to, as eyes look.
  const wayOf = ({ face: { eyes: [x, y] } }) => (y < -0.55 ? 'up' : Math.abs(x) > 0.35 ? (x > 0 ? 'right' : 'left') : y > 0.6 ? 'down' : 'center');
  async function sitting(it) {
    const { part, man, answers, place: { dir } } = it, { me, g } = part;
    looksBack(it);
    await meets(it);
    shaped(me, 'squash', 120);
    await wait(90, g);
    sitsDown(me);
    sees(part, man);
    await wait(sits.settles, g);
    answers.winks();
    await wait(sits.settles, g);
    // The snowman looks somewhere, at the pointer when that comes near, and a moment later so does the other: away over its head, up into the sky, along the edge.
    let to = null, way = null, since = 0;
    answers.looks(() => { if (seesPointer(man)) return null; const { x, y } = headOf(man); return { x: x + to[0] * sits.far * env.S, y: y + to[1] * sits.far * env.S }; });
    const follows = everyFrame(g, () => {
      const now = clockNow(), its = wayOf(man);
      if (its !== way) { way = its; since = now; } else if (now - since >= sits.after) me.pose.eyes = way;
    });
    const views = [[pick([-dir, 0.2 * dir]), -0.9], [-dir, -0.1], [dir, -0.3]];
    if (Math.random() < 0.5) views.reverse();
    for (to of views) await wait(lerp(...sits.views, Math.random()), follows);
    // They look at each other once more, and up it gets.
    looksBack(it); sees(part, man);
    await wait(sits.settles, g);
    answers.winks(); me.pose.eyes = 'closed';
    await wait(sits.smiles, g);
    getsUp(me);
    shaped(me, 'stretch', 130);
    sees(part, man);
    await wait(sits.settles / 2, g);
    const exit = retreat(it, sits);
    if (exit) await shuffles(part, exit.ends, sits.backs);
  }

  // ---------- dances beside it ----------
  async function dancing(it) {
    const { part, man, answers, left } = it, { me, g } = part, code = dances();
    if (!code) return;
    looksBack(it);
    await meets(it);
    const from = clockNow(), beatMs = 60000 / code.BPM, beat = now => { const at = Math.max(0, now - from) / beatMs, n = Math.floor(at); return { n, f: at - n }; };
    let last = -1;
    const music = { host: null, plain: true, on: true, beatMs, live: () => true, beat };
    const anchor = me.anchor, dx = anchor?.dx;
    left.push(() => {
      if (dx === undefined || me.anchor !== anchor || anchor.dx === dx) return;
      anchor.dx = dx;
      const at = spotPoint(me, anchor);
      if (at) { me.x = at.x; me.y = at.y; }
    });
    me.dancing = true;
    // (Its hat is up there between the beats and down on each.)
    await code.dance(everyFrame(g, () => { const { n } = beat(clockNow()); if (n !== last) { last = n; answers.hops(danced.hop); } }), music, danced.beats);
    me.dancing = false;
    // (Whose front looks to a side may have turned away from it in the dance.)
    ready(part); sees(part, man);
    await wait(own.sees, g);
    eyes(part, 'closed');
    await happyHop(g, 1);
    answers.winks();
    sees(part, man);
    await wait(danced.stays, g);
  }

  // Each: where somebody would do it with that snowman, as nextto.js has it, with `boxes`: what it takes there on the page, which a snowman of the person's own can say no to; or null. And what it does, `plays`: { part, man, answers, place,
  // left }.
  return {
    greets: { plays: greeting, place(me, man) {
      const place = placed(me, man, greets, {});
      return place && { ...place, boxes: [...rows(me, man, place.dir, place.near), whole(me, man, place.ends), ...comes(me, man, place.near)] };
    } },
    hugs: { plays: hugging, place(me, man) {
      const leans = leansOf(me), place = placed(me, man, {}, { leans, back: hugs.back });
      return place && { ...place, boxes: [...rows(me, man, place.dir, place.near, leans), ...rows(me, man, place.dir, place.near), ...comes(me, man, place.near)] };
    } },
    sits: { plays: sitting, place(me, man) {
      const place = placed(me, man, sits, {});
      return place && { ...place, boxes: [...rows(me, man, place.dir, place.near), ...comes(me, man, place.near)] };
    } },
    // (It has to have a hat for that, and there are steps to the side in it.)
    dances: { plays: dancing, place(me, man) {
      const place = man.has.has('hat') && !less() && placed(me, man, danced, {});
      return place && dances() ? { ...place, boxes: [...rows(me, man, place.dir, place.near + place.dir * danced.steps * me.s, danced.leans), ...comes(me, man, place.near)] } : null;
    } },
  };
}
