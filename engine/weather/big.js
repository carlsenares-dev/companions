// The big ones. Whoever has hit several of them with snowballs gets them all back: two of those that were hit put their heads together, one rolls big snowballs, the other puts up a little catapult of twigs (catapult.js),
// and then one after the other flies out of the screen and bursts on the glass (cover.js), until a good part of the page is covered. It slides off by itself, or the person wipes it away with their pointer, the two of them
// cheer, and all is as it was.
//
// For some seconds this lies over what the person has on their screen. So it only comes where all of this is true, and is asked again in every frame, until the last of it is gone (may):
// - they want it (`wanted`: the choice "Snow thrown at you" is on All), in a mode of the screen in which big things happen, without less motion;
// - the host says that nobody else can be watching the screen just now (`bigSnow.alone()`: true; false, null for "can't tell", or no such host: never);
// - they haven't worked for a while: a key, the wheel, a click or a drag ends all of it, at any moment, also what lies there already;
// - no window lies over the page, and those two, the catapult and the stretch of the edge it is on can be seen, all of it, all the time until the last ball has landed: nobody is to wonder where the snow comes from.
// Once in a snowfall (where it always snows, in an hour), and only from an edge on which there is snow to play in. What the host hears of it: `bigSnow.covers('building')` as they begin, 'glass' from just before the first one flies (from then on nothing of ours takes a click), and false when all is over.
//
// The numbers are `big` in snow-big.js. A person's hits count for `within`; those thrown by other companions don't.
import { Cancelled, animate, clamp, easeInOut, easeOut, env, lerp, rand, tick, wait } from '../core.js';
import { clockNow } from '../clock.js';
import { hooks } from '../hooks.js';
import { props } from '../stage.js';
import { baseOf, idleIsHeld, landsOn, pulse, setShape, spanOf } from '../companion.js';
import { can } from '../catalog.js';
import { keepsStill } from '../activity.js';
import { lessFlashing } from '../less-flashing.js';
import { modeOf, screenMode } from '../modes.js';
import { pointerAt } from '../pointer.js';
import { eyesOn } from '../pointer-moves.js';
import * as fx from '../particles.js';
import * as world from '../world.js';
import { travelTo } from '../travel.js';
import { asOne, free as isFree, sameSurface } from '../abilities/company.js';
import { asLongAs, everyFrame, placeOn } from '../abilities/footing.js';
import { SNOW } from '../abilities/snowball.js';
import { handless } from '../abilities/snowballfight.js';
import { EMPTY } from '../abilities/weapons.js';
import { BACK, FRONT, LIES, PIECES, STANDS, TALL, catapultProp, inSpoon } from './catapult.js';
import { createCover, placesFor } from './cover.js';
import { inFrontOf, reachInto, whileAllSeen } from './hidden.js';
import { showsAt, uprightOn } from './moves.js';
import { BIG_SNOW } from './snow-big.js';
import { covered } from './teasing.js';

const LOUD = new Set([null, undefined, 'lively', 'wild']);
const ahead = dir => (dir > 0 ? 'right' : 'left');

// resting(): how long the person hasn't worked. counted(): the snowfall it is counted in, or null. wanted(): they want the big ones, and there is snow. free(): nobody does anything else with a snowball just now, and the person has none in their hand. less(): less motion.
// inFront(ledge, x1, x2): whether something of the snow's stands there. apart(me): that one has something of its own to do in the snow.
export function createBig({ kind = BIG_SNOW, cast, bigSnow = null, resting, wanted, free, counted = () => null, less = () => false, inFront = () => false, apart = () => false }) {
  const own = kind.big, cover = createCover({ kind, lessFlashing });
  let hits = [];                                           // of the person's: { me, at }
  let tried = null;                                        // the snowfall that had its one
  const looked = new WeakMap();                            // a companion -> when it last looked for somebody to do it with
  let scene = null, told = false;                          // what goes on, and what the host was told of it
  let said = null;                                         // what the host said in this frame: asked once in each (step), since a no is only said once
  let from = null;                                         // where what lies on the glass came from: a site, also after the scene is over
  const seen = { scenes: 0, thrown: 0 };

  // ---------- when ----------
  const may = () => !!bigSnow && wanted() && LOUD.has(screenMode.mode) && !less() && !idleIsHeld() && !covered() && resting() >= own.rests && said === true;
  const joins = me => can(me, 'weather') && !me.evil && !me.sleeping && !keepsStill(me) && uprightOn(me) && LOUD.has(modeOf(me)) && (hooks.joins?.(me, null) ?? true) && !apart(me);
  const lately = ({ me, at }) => clockNow() - at < own.within && cast().includes(me);
  function struck(me) { hits = [...hits.filter(lately), { me, at: clockNow() }]; }
  // Who gets back at them: those that were hit, once they are enough, until this snowfall has had its one; or null.
  function victims(turn) {
    if (!bigSnow || busy() || turn === null || tried === turn || hits.length < own.hits) return null;
    hits = hits.filter(lately);
    const those = new Set(hits.map(h => h.me));
    return hits.length >= own.hits && those.size >= clamp(cast().length, 2, own.different) ? those : null;
  }
  // Asked by one that rests: its script, or null.
  function notice(me, turn, plays = () => true, accept = () => true) {
    const at = clockNow(), those = victims(turn);
    if (!those?.has(me) || at - looked.get(me) < own.looksFor || !joins(me) || !free()) return null;
    looked.set(me, at);
    if (!may()) return null;
    const far = o => (sameSurface(me, o) ? 0 : 1e6) + Math.abs(o.x - me.x);
    for (const o of [...those].filter(o => isFree(me, o) && joins(o)).sort((a, b) => far(a) - far(b))) {
      const site = siteFor(me, o) ?? siteFor(o, me);
      if (!site || !accept(o)) continue;
      const bigOnes = async g => { hooks.playWith?.(g.me, [o], asOne(gs => begins(gs, site, turn))); };
      return bigOnes;
    }
    return null;
  }

  // ---------- where ----------
  const half = me => Math.max(...spanOf(me).map(Math.abs), me.shapes.normal.bw / 2) * me.s;
  // The stretch for those two on the edge that the first one is on: { ledge, dir, loads: who makes the balls, builds, x: { loads, pile, middle, builds }, x1, x2 }, or null. Whoever has hands loads; whoever is on the left stays there.
  function siteFor(me, o) {
    const ledge = baseOf(me.anchor), q = ledge.geom(), { S, W } = env;
    if (!q || (!sameSurface(me, o) && !landsOn(o, ledge)) || q.y - own.high * S < (world.ceiling() ?? 0)) return null;
    const [loads, builds] = handless(me) && !handless(o) ? [o, me] : [me, o], first = Math.sign(builds.x - loads.x) || 1, gap = own.gap * S, wide = 3 * own.across * S;
    const steps = { loads: 0, pile: half(loads) + gap + wide / 2 }, at = clamp(loads.x, q.x1, q.x2);
    steps.middle = steps.pile + wide / 2 + gap + BACK * S; steps.builds = steps.middle + FRONT * S + gap + half(builds);
    const before = half(loads) + gap, long = steps.builds + half(builds) + gap, others = cast().filter(c => c !== loads && c !== builds && c.alpha > 0 && c.bbox && Math.abs(c.y - q.y) < own.high * S);
    for (const dir of [first, -first]) for (let k = 0; k < 2 * own.tries; k++) {
      const x = at + (k % 2 ? 1 : -1) * Math.ceil(k / 2) * own.step * S, x1 = dir > 0 ? x - before : x - long, x2 = dir > 0 ? x + long : x + before;
      if (x1 < Math.max(q.x1, 0) || x2 > Math.min(q.x2, W)) continue;
      const site = { ledge, dir, loads, builds, x1, x2, off: q.x1, x: Object.fromEntries(Object.entries(steps).map(([name, far]) => [name, x + dir * far])) };
      if (others.some(({ bbox: { l, r } }) => r > x1 && l < x2) || inFront(ledge, x1, x2) || !['loads', 'builds'].every(name => showsAt(ledge, site.x[name])) || !((hooks.weather?.depthAt?.(ledge, site.x.loads) ?? 0) >= kind.playing.deep) || !inSight(site)) continue;
      return site;
    }
    return null;
  }
  // Whether nothing is in front of any of it.
  function inSight({ ledge, x1, x2, off }) {
    const q = ledge.geom(), wins = world.windowList(), { S } = env;
    if (!q) return false;
    const l = x1 + q.x1 - off, r = x2 + q.x1 - off, t = q.y - own.high * S;
    if (r > q.x2 + 1 || l < 0 || r > env.W || t < (world.ceiling() ?? 0) || reachInto(inFrontOf(ledge), { l, t, r, b: q.y })) return false;
    for (let k = 0; k <= 6; k++) for (const y of [q.y - S, (q.y + t) / 2, t + S]) if (!world.showsAt(ledge, clamp(lerp(l, r, k / 6), l + 1, r - 1), y, wins)) return false;
    return true;
  }
  // Whether both are still on the page, and nothing is in front of where they threw it from.
  const stands = site => [site.loads, site.builds].every(me => cast().includes(me)) && inSight(site);
  const isOn = (me, ledge) => (me.anchor ? baseOf(me.anchor) : me.along)?.id === ledge.id;
  // Where they burst: spread over the page, and none over those two, who are to be seen cheering.
  function aims(site) {
    const { S, W, H } = env, R = cover.reach(), q = site.ledge.geom(), box = { l: site.x1 / S, r: site.x2 / S, t: q.y / S - TALL, b: q.y / S };
    return placesFor(W / S, H / S, R * 0.76, kind.cover, Math.random, (x, y) => Math.hypot(x - clamp(x, box.l, box.r), y - clamp(y, box.t, box.b)) >= R * own.spares).map(({ x, y }) => ({ x: x * S, y: y * S }));
  }

  // ---------- what they do ----------
  const begins = (gs, site, turn) => whileAllSeen(tokens => goesOn(tokens, site, turn))(gs);
  async function goesOn(gs, site, turn) {
    const its = scene = { site, n: 0, met: false, loads: false, fires: false, done: false }, there = () => scene === its && may() && stands(site) && (!its.met || (isOn(site.loads, site.ledge) && isOn(site.builds, site.ledge)));
    const [a, b] = [site.loads, site.builds].map(me => asLongAs(gs, there).find(g => g.me === me));
    let made = null;
    try {
      const { ledge, dir, x } = site, meets = x.loads + dir * (half(a.me) + half(b.me) + env.S);
      await Promise.all([goes(a, ledge, x.loads), goes(b, ledge, meets)]);
      if (![[a, x.loads], [b, meets]].every(([{ me }, to]) => me.anchor && baseOf(me.anchor).id === ledge.id && Math.abs(me.x - to) < 4 * env.S)) throw new Cancelled();
      tried = turn; hits = []; seen.scenes++;
      its.met = true;
      its.aims = aims(site); its.n = its.aims.length;
      if (!its.n) throw new Cancelled();
      await whispers(a, b, dir);
      const at = placeOn(ledge, x.middle, a.me.y), it = made = its.it = catapultProp(b.me, { kind, at, dir });
      await Promise.all([
        makesAll(a, it, site, its.n),
        (async () => { await goes(b, ledge, x.builds); await putsUp(b, it, site); })(),
      ]);
      await aimsAt(a, b, dir);
      its.loads = true;
      while (!cover.makes(its.n)) await tick(a);
      await wait(own.hush, a);
      its.fires = true; from = site;
      for (let k = 0; k < its.n; k++) await fires(a, b, it, its, k);
      its.fires = false;
      while (cover.now().flying.length) await tick(a);
      its.done = true;                                     // (from here on what lies there goes by itself)
      await Promise.all([cheers(a, 0), cheers(b, 0.5)]);
      await packs(b, it, dir);
    } finally {
      // (First what others wait for: an error in the rest is only seen.)
      if (scene === its) scene = null;
      if (!its.done) cover.ends();
      if (made) gone(made);
    }
  }
  async function goes(g, ledge, x) {
    const { me } = g, on = me.anchor && baseOf(me.anchor).id === ledge.id;
    if (!on || Math.abs(x - me.x) >= 1) await travelTo({ ledge, dx: x - ledge.geom().x1, rest: 'stand' }, g, on ? 'walk' : undefined);
    setShape(me, 'normal', 'front');
    Object.assign(me.pose, { grip: EMPTY, armL: 'side', armR: 'side' });
    me.rotAround = 'feet';
  }
  const watching = (g, at) => everyFrame(g, () => { const p = at(); if (p) eyesOn(g.me, p); });
  const armTo = side => (side > 0 ? 'armR' : 'armL');
  // Their heads together, a look at the pointer, a giggle: they are up to something.
  async function whispers(a, b, dir) {
    const [one, other] = [a.me, b.me];
    one.pose.eyes = ahead(dir); other.pose.eyes = ahead(-dir);
    await animate(260, a, t => { one.rot = dir * own.leans * easeOut(t); other.rot = -dir * own.leans * easeOut(t); });
    await wait(own.whispers, a);
    for (const { me } of [a, b]) { const p = pointerAt(); if (p) eyesOn(me, p); }
    await wait(own.looks, a);
    one.pose.eyes = other.pose.eyes = 'closed';
    await animate(480, a, t => { for (const [me, off] of [[one, 0], [other, 0.25]]) me.jump = Math.abs(Math.sin((t + off) * 2 * Math.PI)) * 1.5 * me.s; one.rot = dir * own.leans * (1 - t); other.rot = -dir * own.leans * (1 - t); });
    for (const me of [one, other]) Object.assign(me, { rot: 0, jump: 0 });
    one.pose.eyes = other.pose.eyes = 'center';
  }
  // The places of the balls in their pile, in units from the catapult's middle: two or three side by side, the nearest to the catapult first, and the rest on top of them.
  function slot(site, k, n) {
    const R = own.across / 2, middle = (site.x.pile - site.x.middle) * site.dir / env.S, below = n > 3 ? 3 : Math.min(n, 2), up = k < below ? 0 : 1, col = up ? below - 2 - 2 * (k - below) : below - 1 - 2 * k;
    return { x: middle + col * R, y: -R - up * R * 1.74 };
  }
  // One after the other: it bends down, pats some snow together until that is as large as itself, nearly, and heaves it onto the pile.
  async function makesAll(g, it, site, n) {
    const { me } = g, p = me.pose, { S } = env, { dir, ledge } = site, R = own.across / 2, arm = armTo(dir), side = (site.x.loads - site.x.middle) * dir / S + half(me) / S + 1;
    for (let k = 0; k < n; k++) {
      const ball = { x: side + 1.5, y: -1, r: 1, angle: 0 }, to = slot(site, k, n);
      me.target = { ...me.shapes.squash, view: 'front', face: me.face };
      Object.assign(p, { eyes: ahead(dir), armL: 0.5, armR: 0.5 });
      await wait(200, g);
      hooks.weather?.take?.(ledge, me.x, own.takes);
      it.balls.push(ball);
      await animate(own.rolls, g, t => {
        ball.r = lerp(1, R, easeOut(t)); ball.x = side + ball.r * 0.8; ball.y = -ball.r; ball.angle = 5 * t;
        const pat = Math.sin(t * 6 * Math.PI);
        me.rot = dir * 0.07 * Math.abs(pat); p[arm] = 1 + 0.4 * pat;
        if (Math.random() < 0.25) specks(it.place(ball.x, -1), 1, 0.6);
      });
      setShape(me, 'normal', 'front'); me.rot = 0;
      pulse(me, 'stretch');
      p[arm] = 'reach';
      const from = { ...ball };
      await animate(own.heaves, g, t => { ball.x = lerp(from.x, to.x, t); ball.y = lerp(from.y, to.y, t) - 5 * 4 * t * (1 - t); });
      specks(it.place(to.x, to.y + R), 3, 0.8);
      p.armL = p.armR = 'side';
      await wait(90, g);
    }
    me.pose.eyes = ahead(dir);
  }
  // Piece by piece: it digs a twig thing out of the snow, holds it up and puts it where it belongs, and knocks it firm.
  async function putsUp(g, it, site) {
    const { me } = g, p = me.pose, { S } = env, { dir } = site, arm = armTo(-dir), off = (site.x.builds - site.x.middle) * dir / S;
    for (const name of PIECES) {
      me.target = { ...me.shapes.squash, view: 'front', face: me.face };
      Object.assign(p, { eyes: ahead(-dir), armL: 0.5, armR: 0.5 });
      await wait(170, g);
      specks({ x: me.x, y: me.y - S }, 5, 1);
      setShape(me, 'normal', 'front');
      p.armL = p.armR = 'up'; p.eyes = 'up';
      it.hand = { x: off, y: -(me.shape.bh + me.shape.leg) * me.s / S - 5 };
      it.has[name] = 0;
      pulse(me, 'stretch');
      await wait(own.holds, g);
      p.armL = p.armR = 'side'; p[arm] = 'reach'; p.eyes = ahead(-dir);
      await animate(own.puts, g, t => { it.has[name] = easeInOut(t); });
      specks(it.place(0, -1), 4, 0.8);
      for (let k = 0; k < 2; k++) {
        p[arm] = 'up';
        await wait(90, g);
        p[arm] = 'reach'; pulse(me, 'squash');
        await wait(110, g);
      }
    }
    // (Does it work? Up and down once.)
    await animate(own.proves, g, t => { it.angle = lerp(LIES, STANDS * 0.7, Math.sin(Math.PI * t)); });
    p.armL = p.armR = 'side';
  }
  // They have it all: a look at the pointer, and an arm that points there.
  async function aimsAt(a, b, dir) {
    const at = () => pointerAt() ?? { x: env.W / 2, y: env.H / 2 }, side = Math.sign(at().x - a.me.x) || dir;
    for (const { me } of [a, b]) eyesOn(me, at());
    a.me.pose[armTo(side)] = 'reach';
    pulse(a.me, 'stretch');
    await wait(own.points, watching(a, at));
    a.me.pose.armL = a.me.pose.armR = 'side';
  }
  // Into the spoon with one, and out of the screen.
  async function fires(a, b, it, its, k) {
    const { dir } = its.site, began = clockNow(), R = own.across / 2, ball = it.balls.pop(), from = { ...ball }, arm = armTo(dir), other = armTo(-dir);
    it.balls.push(ball);
    a.me.pose[arm] = 'reach'; a.me.pose.eyes = ahead(dir); pulse(a.me, 'stretch');
    b.me.pose[other] = 'up'; b.me.pose.eyes = ahead(-dir);
    await animate(own.loads, a, t => { const to = inSpoon(it.angle = lerp(it.angle, LIES, t), R); ball.x = lerp(from.x, to.x, t); ball.y = lerp(from.y, to.y, t) - 6 * 4 * t * (1 - t); });
    a.me.pose[arm] = 'side';
    await wait(own.waits, a);
    // (Whoever built it lets go of it, with all it has.)
    b.me.pose[other] = 'side'; pulse(b.me, 'squash');
    let one = null;
    await animate(own.swings, a, t => {
      it.angle = lerp(LIES, STANDS, t * t);
      Object.assign(ball, inSpoon(it.angle, R));
      if (t < 0.75 || one) return;
      it.balls = it.balls.filter(o => o !== ball);
      cover.waits(k < its.n - 1);
      one = cover.flies({ ...it.place(ball.x, ball.y), r: R }, its.aims[k]);
      seen.thrown++;
    });
    const looks = [a, b].map(g => watching(g, () => one)), swung = it.angle;
    await animate(own.swings * 2, looks[0], t => { it.angle = swung - 0.18 * Math.sin(Math.PI * t); });
    while (clockNow() - began < own.every) await tick(looks[clockNow() - began < own.every / 2 ? 0 : 1]);
  }
  // Up with their arms and off the ground, a few times.
  async function cheers(g, off) {
    const { me } = g, p = me.pose;
    await wait(off * 200, g);
    Object.assign(p, { armL: 'up', armR: 'up', eyes: 'closed' });
    for (let k = 0; k < own.cheers; k++) {
      pulse(me, 'stretch');
      await animate(own.hops, g, t => { me.jump = 4 * own.jumps * me.s * t * (1 - t); me.rot = (k % 2 ? 1 : -1) * 0.09 * Math.sin(Math.PI * t); });
      pulse(me, 'squash');
    }
    Object.assign(me, { jump: 0, rot: 0 }); Object.assign(p, { armL: 'side', armR: 'side', eyes: 'center' });
    const at = pointerAt();
    if (at) eyesOn(me, at);
    await wait(own.looks, g);
  }
  // And away with the thing: a knock, and it goes down into the snow.
  async function packs(g, it, dir) {
    const { me } = g, p = me.pose;
    p.eyes = ahead(-dir); p[armTo(-dir)] = 'reach'; pulse(me, 'stretch');
    const from = it.angle;
    await animate(own.packs, g, t => { it.angle = lerp(from, 0, Math.min(1, 1.6 * t)); it.sunk = clamp((t - 0.35) / 0.65, 0, 1) ** 2; if (t > 0.35 && Math.random() < 0.5) specks(it.place(rand(-9, 9), 0), 1, 0.8); });
    it.sunk = 1;
    p.armL = p.armR = 'side'; p.eyes = 'center';
  }
  function specks({ x, y }, n, power) {
    const { S } = env;
    for (let k = 0; k < n; k++) fx.emit({ kind: 'square', x: x + rand(-3, 3) * S, y, vx: rand(-7, 7) * S * power, vy: -rand(5, 13) * S * power, g: 55 * S, life: rand(300, 520), size: rand(0.4, 0.8), color: SNOW[k % 3], fade: 1 });
  }
  // What is left of it goes in a puff of snow, whatever ended it.
  function gone(it) {
    if (!props.has(it)) return;
    props.delete(it);
    if (it.sunk >= 1) return;
    for (const { x, y } of it.balls) specks(it.place(x, y), 6, 1);
    if (Object.keys(it.has).length) specks(it.place(0, -5), 8, 1.2);
  }

  // ---------- each frame ----------
  // It is over, now: what they still do ends with their next frame (there).
  function stops() { scene = null; cover.ends(); }
  function step() {
    // (Somebody has a moment for this only now and then, and the host only looks who else is watching while it is asked: so it is asked as soon as enough were hit.)
    said = busy() || victims(counted()) ? bigSnow.alone() : null;
    // A no in any frame ends all of it. (Whoever threw it and their place have to be there until the last of it is gone, too: nobody is to wonder where it came from.)
    if (busy() && !may()) stops();
    if (cover.busy() && !stands(from)) cover.ends();
    // (After a sleep, or where it takes too long, all of it is over, also what they were only getting ready, and forgotten. Their thing isn't even in this frame.)
    if (cover.step(pointerAt())) { if (scene?.it) props.delete(scene.it); stops(); hits = []; }
    if (scene?.n && !scene.done) cover.makes(scene.n);
    if (!busy()) from = null;
    tells();
  }
  // (`glass` a moment before anything lies there: by then nothing of ours takes a click any more.)
  function tells() {
    const what = cover.busy() || (scene?.loads && !scene.done) ? 'glass' : scene && !scene.done ? 'building' : false;
    if (what === told) return;
    told = what;
    bigSnow?.covers?.(what);
  }
  const busy = () => scene !== null || cover.busy();
  // Nothing of it is there any more, at once. (Also where nobody is on the page any more, and so no step comes.)
  function clear() { scene = from = null; hits = []; cover.clear(); tells(); }
  const level = () => (scene?.fires || (cover.busy() && (cover.now().flying.length || cover.now().slides !== null)) ? 'fast' : busy() ? 'active' : 'still');

  return { notice, struck, step, clear, busy, level, draw: cover.draw, thrower: () => (scene?.site ?? (cover.busy() ? from : null))?.loads ?? null, isAt: me => !!scene && (scene.site.loads === me || scene.site.builds === me), siteFor,
    now: () => ({ scene, hits: hits.length, tried, told, ...seen, cover: cover.now() }) };
}
