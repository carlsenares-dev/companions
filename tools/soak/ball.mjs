// Two hours with the snowball (engine/weather/ball.js, offers.js): some companions live on a pretend desktop with a shower after five minutes and another
// one in the second hour, and somebody whose pointer rests here and there, who takes a ball now and then, rolls it, throws it, sets it on one of their own that lies there, throws it at somebody or at a snowman and now and then
// one that is large enough to take that one along, or only looks at it. It counts the balls, how they ended, what became of those that nobody took, how many were thrown back, who went along in one and what became of the snowmen, and
// looks at every frame: one ball at most, no boxes without one, none that moves under its boxes, none that lies there but the person's (one that was thrown back to them for a moment), none thrown back too soon after
// another one, nobody in one that lies there or for too long, nothing left at the end and everybody free. And somebody has to hold one out in every snowfall.
//
//   node tools/soak/ball.mjs 20 [--minutes 120] [--seed a] [--idle]
//
// --idle: the pointer rests, but nobody ever takes one.   Exit 1 when a rule was broken.
import { snowballDesk } from '../lib/snowball-desk.mjs';
import { leftOn } from '../lib/left-on.mjs';
import { env } from '../../engine/core.js';
import { hooks } from '../../engine/hooks.js';
import { randomFrom, seedOf } from '../../preview/gallery/random.js';
import { SNOW_WEATHER } from '../../engine/weather/snow.js';
import { crowd } from './snow.mjs';

const SECOND = 1000, MINUTE = 60 * SECOND, SHOWERS = [5 * MINUTE, 75 * MINUTE], FRAME = 32;

export async function hours(who, { minutes = 120, seed = 'a', takes = true } = {}) {
  const chance = randomFrom(seedOf(`person:${seed}`)), between = (a, b) => a + chance() * (b - a), some = list => list[Math.floor(chance() * list.length)];
  const desk = await snowballDesk(who, { seed, alive: true, every: FRAME, snow: false, lies: null, windows: [[60, 560, 520], [700, 1180, 380, 600], [1220, 1560, 640]], host: { hintDue: () => true } });
  const got = { who, minutes, offered: 0, taken: 0, thrown: 0, aimed: 0, large: 0, along: new Map(), men: { aimed: 0, all: new Set(), stood: new Set(), headless: new Set(), begun: 0, finished: 0 }, own: { all: new Set(), set: 0, woke: new Set(), given: new Set(), most: 0 }, returned: [], gifts: {}, ends: {}, longest: 0, by: new Map(), wrong: new Set() };
  const wrong = text => { if (got.wrong.size < 20) got.wrong.add(text); }, from = desk.world.now, t = () => desk.world.now - from;
  const had = new WeakSet();                               // those that the person had in the hand
  let was = null, last = null, since = 0, lies = null, counted = null, before = {};
  // (Counted from the start again with every snowfall that is chosen.)
  function gifts() {
    const now = hooks.weather?.gifts?.() ?? null;
    if (now && hooks.weather === counted) for (const [what, n] of Object.entries(now)) got.gifts[what] = (got.gifts[what] ?? 0) + n - (before[what] ?? 0);
    counted = hooks.weather; before = now ?? {};
  }
  function look() {
    gifts();
    const ball = desk.ball(), boxes = desk.boxes();
    if (ball?.state === 'inHand') had.add(ball);
    lies = ball?.state === 'lying' && !had.has(ball) ? lies ?? t() : null;
    if (lies !== null && !ball.from) wrong(`one that nobody had in the hand lies there at ${t()}`);
    if (lies !== null && t() - lies > SNOW_WEATHER.ball.lies.back + SNOW_WEATHER.ball.sinks + 2 * SECOND) wrong(`one that was thrown back lies there for ${t() - lies} ms at ${t()}`);
    if (ball !== was) {
      if (was) { const end = was.put ? 'set down' : last.state; got.ends[end] = (got.ends[end] ?? 0) + 1; }
      if (ball) { since = t(); got.offered++; const { id } = ball.offer?.g.me.design ?? {}; got.by.set(id, (got.by.get(id) ?? 0) + 1); }
    }
    if (ball) got.longest = Math.max(got.longest, t() - since);
    const inPaws = desk.left().filter(o => o.kind === 'snowball' && o.owner.pose.armsFront);
    if (ball?.state === 'offered' && inPaws.some(o => o.owner === ball.offer.g.me)) wrong(`two balls at ${t()}`);
    if (!desk.one() && boxes) wrong(`boxes without a ball at ${t()}`);
    if (ball && ball === was && last.boxes && ball.state !== 'inHand' && last.state !== 'inHand' && Math.hypot(ball.x - last.x, ball.y - last.y) > 8) wrong(`${last.state} went ${Math.hypot(ball.x - last.x, ball.y - last.y).toFixed(0)} px under its boxes at ${t()}`);
    if (ball && !(ball.r >= 0.9 && ball.r <= SNOW_WEATHER.ball.most.floor && Number.isFinite(ball.x + ball.y + ball.angle))) wrong(`a ball of ${ball.r} at ${ball.x}, ${ball.y} at ${t()}`);
    if (ball?.state === 'lying' && !ball.going && ball.on.hangs === false && (ball.x < 0 || ball.x > 1600 || ball.y > 880)) wrong(`it lies at ${ball.x}, ${ball.y} at ${t()}`);
    if (ball && ball === was && last.state === 'offered' && ball.state === 'flying' && ball.let === 'gently' && ball.vx) {
      const before = got.returned.at(-1) ?? -Infinity;
      if (t() - before < SNOW_WEATHER.back.again) wrong(`thrown back at ${t()}, ${t() - before} ms after another one`);
      got.returned.push(t());
    }
    if (ball?.since != null) {
      const far = me => Math.hypot(me.x - ball.x, me.y - ball.y), [nearest] = who.map(desk.me).filter(me => me?.moving && !me.held).sort((a, b) => far(a) - far(b));
      if (!nearest || far(nearest) > 3 * ball.r * env.S) wrong(`nobody is in the ball at ${t()}`);
      else if (!last?.inside) got.along.set(nearest.design.id, (got.along.get(nearest.design.id) ?? 0) + 1);
      if (ball.state !== 'flying' && ball.state !== 'rolling') wrong(`somebody is in one that is ${ball.state} at ${t()}`);
      if (desk.world.now - ball.since > SNOW_WEATHER.riding.lasts + 2 * FRAME) wrong(`somebody is in it for ${desk.world.now - ball.since} ms at ${t()}`);
    }
    const snowmen = hooks.weather?.snowmen();
    // The person's own ones, of one ball to three.
    const own = snowmen?.men.filter(man => man.own) ?? [], theirs = snowmen?.men.filter(man => !man.own) ?? [], stands = own.filter(man => man.leaves === null).length;
    got.own.most = Math.max(got.own.most, stands);
    if (stands > SNOW_WEATHER.stack.most) wrong(`${stands} of the person's own at ${t()}`);
    for (const man of own) {
      got.own.all.add(man);
      if (man.woke !== null) got.own.woke.add(man);
      if (man.gets?.at === null) got.own.given.add(man);
      if (man.stack.length > SNOW_WEATHER.stack.high || !man.stack.length) wrong(`${man.stack.length} balls on one another at ${t()}`);
      if (!Number.isFinite(man.x + man.y) || man.y > 881 || man.stack.some(({ r }) => !(r > 0 && r <= SNOW_WEATHER.ball.most.floor))) wrong(`one of the person's own at ${man.x}, ${man.y} of ${man.stack.map(({ r }) => r)} at ${t()}`);
      if (man.stack.length < 2 && man.woke !== null) wrong(`a single ball with a face at ${t()}`);
    }
    for (const man of theirs) {
      got.men.all.add(man);
      if (!man.site) got.men.stood.add(man);
      if (man.headless) got.men.headless.add(man);
      if (!Number.isFinite(man.x + man.y) || man.y > 881) wrong(`a snowman at ${man.x}, ${man.y} at ${t()}`);
    }
    if (snowmen) Object.assign(got.men, { begun: snowmen.claimed, finished: snowmen.finished });
    if (theirs.length > SNOW_WEATHER.snowman.most) wrong(`${theirs.length} snowmen at ${t()}`);
    was = ball; last = ball && { inside: ball.since != null, state: ball.state, x: ball.x, y: ball.y, boxes: !!boxes };
  }
  const play = async ms => { for (const end = desk.world.now + ms; desk.world.now < end;) { await desk.play(1); look(); } };
  // (In pieces of one frame at most, to look at each.)
  const mouse = async (x, y, ms) => {
    const { x: x0, y: y0 } = desk.mouse.at, n = Math.ceil(ms / FRAME);
    for (let k = 1; k <= n; k++) { await desk.mouse.moves([{ x: x0 + (x - x0) * k / n, y: y0 + (y - y0) * k / n, ms: ms / n }]); look(); }
  };
  // A large one, rolled at somebody along what they are on.
  async function bowls({ x, y }) {
    const to = some([-1, 1]), r = between(SNOW_WEATHER.hits.large, SNOW_WEATHER.ball.most.floor), R = r * env.S, low = Math.min(y, 880) - R - 4;
    await mouse(desk.mouse.at.x, 200, 300);
    if (desk.ball()?.state !== 'inHand') return;
    desk.ball().r = r;
    const from = Math.max(R, Math.min(1600 - R, x - to * between(150, 450)));
    await mouse(from, 200, 300); await mouse(from, low, 300); await mouse(from + to * between(60, 140), low, 80);
    desk.mouse.up();
  }
  // On one of their own that lies there.
  async function sets(man) {
    const { stack, balls: { length }, s } = man, { top, across } = man.balls[length - 1], n = stack.length;
    await mouse(man.x, Math.max(20, man.y + top * s - across * s), 500);
    await play(200);
    desk.mouse.up();
    await play(1000);
    if (man.stack.length > n) got.own.set++;
  }
  async function person() {
    const me = desk.me(some(who)), ball = desk.one(), b = me.bbox;
    if (chance() < 0.65 && b) {                            // beside somebody
      const side = chance() < 0.5 ? -1 : 1, far = between(20, 90);
      await mouse(side > 0 ? b.r + far : b.l - far, between(b.t, b.b), 400);
    } else if (ball?.state === 'lying' && chance() < 0.5) await mouse(ball.x + between(-60, 60), ball.y - between(0, 60), 400);
    else await mouse(between(20, 1580), between(40, 860), 600);
    await play(between(1000, 14000));
    if (!takes || chance() < 0.4 || !desk.one() || !desk.boxes()) return;
    const took = desk.mouse.press()?.thing;
    if (!/^snow(ball|man-\d)$/.test(took ?? '')) { desk.mouse.up(); return; }
    // (One of their own comes off the snow with the first move.)
    if (took !== 'snowball') await mouse(desk.mouse.at.x, desk.mouse.at.y - 20, 60);
    if (desk.ball()?.state !== 'inHand') { desk.mouse.up(); return; }
    got.taken++; look();
    const own = hooks.weather?.snowmen().men.filter(one => one.own && one.shown && one.stack.length < SNOW_WEATHER.stack.high) ?? [];
    if (own.length && chance() < 0.5) { await sets(some(own)); return; }
    // Or put down on the snow beside somebody.
    if (chance() < 0.3) { await mouse(me.x + some([-1, 1]) * between(50, 140), me.y - desk.ball().r * env.S - 8, 500); await play(200); desk.mouse.up(); await play(1000); return; }
    // At a snowman, if one stands there: with this one, or with a large one.
    const man = hooks.weather?.snowmen().men.find(one => one.shown);
    if (man && chance() < 0.4) {
      got.thrown++; got.men.aimed++;
      if (chance() < 0.3) await bowls(man); else await desk.throwsAt({ x: man.x, bbox: { t: man.y - 18 * man.s } }, { from: some([-1, 1]) * between(150, 450), r: some([null, 8]) });
      await play(300);
      return;
    }
    const way = Math.floor(chance() * 6), { x, y } = desk.mouse.at;
    if (chance() < 0.3 && me.bbox) { got.thrown++; got.large++; await bowls(me); await play(300); return; }
    if (way > 3 && me.bbox) { got.thrown++; got.aimed++; await desk.throwsAt(some(who.filter(id => desk.me(id)?.bbox)), { from: some([-1, 1]) * between(150, 450) }); await play(300); return; }
    if (way < 2) for (let k = 0; k < 4; k++) await mouse(between(80, 1540), y + between(-20, 10), 700);     // rolled
    if (way === 2) await mouse(x, y - 200, 500);
    if (way > 0) { await mouse(desk.mouse.at.x + between(-160, 160), desk.mouse.at.y + between(-100, 40), 80); got.thrown++; }
    if (chance() < 0.1) desk.runtime.pause();
    desk.mouse.up();
    await play(300);
    desk.runtime.resume();
  }
  try {
    let shower = 0;
    while (t() < minutes * MINUTE) {
      if (t() >= SHOWERS[shower]) desk.snows({ bottom: shower++ > 0 });      // (at the bottom of the screen only in the second one)
      desk.world.touch();
      await person();
      await play(between(3000, 40000));
    }
    // Everybody stops, and the weather is switched off with whatever there is: nothing stays.
    desk.runtime.setOptions({ alive: false });
    for (const id of who) desk.runtime.commands.run(desk.me(id), async () => {});
    await play(1500);
    // (One can be on its way somewhere again by then: it gets the time to arrive.)
    for (let left = 600; left-- && who.some(id => leftOn(desk.me(id)).length);) await play(FRAME);
    for (const id of who) for (const what of leftOn(desk.me(id))) wrong(`${id} at the end: ${what}`);
    const { weather } = hooks;
    desk.choose({ kind: 'off' });
    await play(20000);
    if (desk.ball() || desk.boxes() || desk.left().length) wrong('something is left');
    if (weather?.snowmen().men.length || weather?.snowmen().air.length) wrong('something of a snowman is left');
    // It has to be played with, too: one is held out in every snowfall, and somebody took one.
    const falls = SHOWERS.filter(at => at + 10 * MINUTE <= minutes * MINUTE).length;
    if (got.offered < falls) wrong(`${got.offered} balls in ${falls} snowfalls`);
    if (falls && takes && !got.taken) wrong('nobody ever had one in the hand');
    got.wrong = [...desk.errors.map(String), ...got.wrong];
    return got;
  } finally { await desk.close(); }
}

if (process.argv[1]?.endsWith('soak/ball.mjs')) {
  const args = process.argv.slice(2), value = (name, or) => (args.includes(name) ? args[args.indexOf(name) + 1] : or), t0 = performance.now();
  const most = (times, within) => Math.max(0, ...times.map((from, i) => times.slice(i).filter(at => at < from + within).length));
  const got = await hours(crowd(Number(args[0]) || 5), { minutes: +value('--minutes', 120), seed: value('--seed', 'a'), takes: !args.includes('--idle') });
  console.log(`${got.who.length} for ${got.minutes} minutes: ${got.offered} held out by ${got.by.size}, ${got.taken} times taken, ${got.thrown} times thrown (${Math.round((performance.now() - t0) / 1000)} s)`);
  console.log(`  how they ended: ${Object.entries(got.ends).map(([state, n]) => `${n} ${state}`).join(', ')}; the longest was there for ${Math.round(got.longest / 1000)} s`);
  const { along } = got, rides = [...along.values()].reduce((sum, n) => sum + n, 0);
  console.log(`  a large one rolled at somebody ${got.large} times: ${rides} times somebody went along in it (${[...along].map(([id, n]) => `${id} ${n}`).join(', ')})`);
  const { men } = got;
  console.log(`  snowmen: ${men.begun} begun, ${men.finished} finished (${[...men.all].map(({ who }) => who.map(me => me.design.id).join(' and ')).join(', ')}); thrown at one ${men.aimed} times, ${men.headless.size} lost their heads`);
  const { own } = got;
  console.log(`  the person's own: ${own.all.size}, ${own.most} at a time at most, ${own.set} times one was set on another, ${own.woke.size} got a face and ${own.given.size} something to wear`);
  const often = list => { const gaps = list.slice(1).map((at, i) => at - list[i]); return `${list.length} times: at most ${most(list, 10 * MINUTE)} in ten minutes${gaps.length ? `, at least ${Math.round(Math.min(...gaps) / 1000)} s apart` : ''}`; };
  console.log(`  thrown at somebody ${got.aimed} times, thrown back ${often(got.returned)}`);
  console.log(`  what became of those that nobody took: ${Object.entries(got.gifts).filter(([what]) => what !== 'held').map(([what, n]) => `${n} ${what}`).join(', ')}`);
  for (const text of got.wrong) console.log('  WRONG ' + text);
  process.exit(got.wrong.length ? 1 : 0);
}
