// Two hours with the snowball (engine/weather/ball.js, offers.js): some companions live on a pretend desktop with a shower after five minutes and another
// one in the second hour, and somebody whose pointer rests here and there, who takes a ball now and then, rolls it, throws it, also at somebody, or only looks at
// it. It counts the balls, how they ended and how many were thrown back, and looks at every frame: one ball at most, no boxes without one, none that moves under
// its boxes, none thrown back too soon after another one, nothing left at the end.
//
//   node tools/soak/ball.mjs 20 [--minutes 120] [--seed a] [--idle]
//
// --idle: the pointer rests, but nobody ever takes one.   Exit 1 when a rule was broken.
import { snowballDesk } from '../lib/snowball-desk.mjs';
import { randomFrom, seedOf } from '../../preview/gallery/random.js';
import { SNOW_WEATHER } from '../../engine/weather/snow.js';
import { crowd } from './snow.mjs';

const MINUTE = 60000, SHOWERS = [5 * MINUTE, 75 * MINUTE], FRAME = 32;

export async function hours(who, { minutes = 120, seed = 'a', takes = true } = {}) {
  const chance = randomFrom(seedOf(`person:${seed}`)), between = (a, b) => a + chance() * (b - a), some = list => list[Math.floor(chance() * list.length)];
  const desk = await snowballDesk(who, { seed, alive: true, every: FRAME, snow: false, windows: [[60, 560, 520], [700, 1180, 380, 600], [1220, 1560, 640]], host: { hintDue: () => true } });
  const got = { who, minutes, offered: 0, formed: 0, taken: 0, thrown: 0, aimed: 0, returned: [], ends: {}, longest: 0, by: new Map(), wrong: new Set() };
  const wrong = text => { if (got.wrong.size < 20) got.wrong.add(text); }, from = desk.world.now, t = () => desk.world.now - from;
  let was = null, last = null, since = 0;
  function look() {
    const ball = desk.ball(), boxes = desk.boxes();
    if (ball !== was) {
      if (was) got.ends[last.state] = (got.ends[last.state] ?? 0) + 1;
      if (ball) { since = t(); if (ball.state === 'forming') got.formed++; else { got.offered++; const { id } = ball.offer?.g.me.design ?? {}; got.by.set(id, (got.by.get(id) ?? 0) + 1); } }
    }
    if (ball) got.longest = Math.max(got.longest, t() - since);
    const inPaws = desk.left().filter(o => o.kind === 'snowball' && o.owner.pose.armsFront);
    if (ball?.state === 'offered' && inPaws.some(o => o.owner === ball.offer.g.me)) wrong(`two balls at ${t()}`);
    if (!ball && boxes) wrong(`boxes without a ball at ${t()}`);
    if (ball && ball === was && last.boxes && ball.state !== 'inHand' && last.state !== 'inHand' && Math.hypot(ball.x - last.x, ball.y - last.y) > 8) wrong(`${last.state} went ${Math.hypot(ball.x - last.x, ball.y - last.y).toFixed(0)} px under its boxes at ${t()}`);
    if (ball && !(ball.r >= 0.9 && ball.r <= SNOW_WEATHER.ball.most && Number.isFinite(ball.x + ball.y + ball.angle))) wrong(`a ball of ${ball.r} at ${ball.x}, ${ball.y} at ${t()}`);
    if (ball?.state === 'lying' && !ball.going && ball.on.hangs === false && (ball.x < 0 || ball.x > 1600 || ball.y > 880)) wrong(`it lies at ${ball.x}, ${ball.y} at ${t()}`);
    if (ball && ball === was && last.state === 'offered' && ball.state === 'flying' && ball.let === 'gently' && ball.vx) {
      if (t() - (got.returned.at(-1) ?? -Infinity) < SNOW_WEATHER.back.again) wrong(`thrown back at ${t()}, ${t() - got.returned.at(-1)} ms after another one`);
      got.returned.push(t());
    }
    was = ball; last = ball && { state: ball.state, x: ball.x, y: ball.y, boxes: !!boxes };
  }
  const play = async ms => { for (const end = desk.world.now + ms; desk.world.now < end;) { await desk.play(1); look(); } };
  // (In pieces of one frame at most, to look at each.)
  const mouse = async (x, y, ms) => {
    const { x: x0, y: y0 } = desk.mouse.at, n = Math.ceil(ms / FRAME);
    for (let k = 1; k <= n; k++) { await desk.mouse.moves([{ x: x0 + (x - x0) * k / n, y: y0 + (y - y0) * k / n, ms: ms / n }]); look(); }
  };
  async function person() {
    const me = desk.me(some(who)), ball = desk.ball(), b = me.bbox;
    if (chance() < 0.65 && b) {                            // beside somebody
      const side = chance() < 0.5 ? -1 : 1, far = between(20, 90);
      await mouse(side > 0 ? b.r + far : b.l - far, between(b.t, b.b), 400);
    } else if (ball?.state === 'lying' && chance() < 0.5) await mouse(ball.x + between(-60, 60), ball.y - between(0, 60), 400);
    else await mouse(between(20, 1580), between(40, 860), 600);
    await play(between(1000, 14000));
    if (!takes || chance() < 0.4 || !desk.ball() || !desk.boxes()) return;
    if (desk.mouse.press()?.thing !== 'snowball') return;
    got.taken++; look();
    const way = Math.floor(chance() * 6), { x, y } = desk.mouse.at;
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
      if (t() >= SHOWERS[shower]) { shower++; desk.snows(); }
      desk.world.touch();
      await person();
      await play(between(3000, 40000));
    }
    // Everybody stops, and the weather is switched off with whatever there is: nothing stays.
    desk.runtime.setOptions({ alive: false });
    for (const id of who) desk.runtime.commands.run(desk.me(id), async () => {});
    await play(1500);
    for (const id of who) { const me = desk.me(id), { pose: p } = me; if (p.grip || p.armsFront || me.jump) wrong(`${id} at the end: ${[p.grip && 'grip', p.armsFront && 'its arms', me.jump]}`); }
    desk.choose({ kind: 'off' });
    await play(20000);
    if (desk.ball() || desk.boxes() || desk.left().length) wrong('something is left');
    got.wrong = [...desk.errors.map(String), ...got.wrong];
    return got;
  } finally { await desk.close(); }
}

if (process.argv[1]?.endsWith('soak/ball.mjs')) {
  const args = process.argv.slice(2), value = (name, or) => (args.includes(name) ? args[args.indexOf(name) + 1] : or), t0 = performance.now();
  const most = (times, within) => Math.max(0, ...times.map((from, i) => times.slice(i).filter(at => at < from + within).length));
  const got = await hours(crowd(Number(args[0]) || 5), { minutes: +value('--minutes', 120), seed: value('--seed', 'a'), takes: !args.includes('--idle') });
  console.log(`${got.who.length} for ${got.minutes} minutes: ${got.offered} held out by ${got.by.size}, ${got.formed} rolled together, ${got.taken} times taken, ${got.thrown} times thrown (${Math.round((performance.now() - t0) / 1000)} s)`);
  console.log(`  how they ended: ${Object.entries(got.ends).map(([state, n]) => `${n} ${state}`).join(', ')}; the longest was there for ${Math.round(got.longest / 1000)} s`);
  const gaps = got.returned.slice(1).map((at, i) => at - got.returned[i]);
  console.log(`  thrown at somebody ${got.aimed} times, thrown back ${got.returned.length} times: at most ${most(got.returned, 10 * MINUTE)} in ten minutes${gaps.length ? `, at least ${Math.round(Math.min(...gaps) / 1000)} s apart` : ''}`);
  for (const text of got.wrong) console.log('  WRONG ' + text);
  process.exit(got.wrong.length ? 1 : 0);
}
