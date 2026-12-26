// A page with snow and companions on it, seen from outside: for the tests that hold what companions do with snowballs against what was promised of it, and never against the code. It is the pretend desktop of
// snowball-desk.mjs, and somebody who looks at it after every frame and writes down each ball, whose it is, where it goes and whom it hits.
//
//   const page = await open(['bit', 'cat'], { seed: 3, numbers: { throws: { again: [500, 900] } } });   `numbers`: other ones than engine/weather/snow.js has, until the page is closed
//   page.stand('bit', 0, 700); page.rests('bit');       on window 0 at x; from now on it does nothing but what the snow gives it to do
//   await page.play(5000); await page.until(() => page.held());
//   page.balls;                                         every ball a companion had so far: { who, kind, gift, from, air, end, away, ... } (times in seconds since the page is open)
//   page.together(); page.strikes; page.sites();        two throws at once; whom a ball hit; the snowmen that are being built, with who builds them
//   await page.close();
//
// `dry`: it has snowed and does no more, `lies` units lie on every window, and there is room for more: then snow can be counted (page.snow()). `alive`: they live a life of their own.
import { randomFrom, seedOf } from '../../preview/gallery/random.js';
import { snowballDesk } from './snowball-desk.mjs';
import { evenDrifts } from './snow-lays.mjs';
import { env, tick } from '../../engine/core.js';
import { cast } from '../../engine/companion.js';
import { hooks } from '../../engine/hooks.js';
import { props } from '../../engine/stage.js';
import { SNOW_WEATHER } from '../../engine/weather/snow.js';
export { cast, env, hooks, props, SNOW_WEATHER };

export const SECOND = 1000, MINUTE = 60 * SECOND, ENDS = ['somebody', 'snowman', 'itself', 'crumbled', 'burst'];
// Numbers with which nothing of the kind begins by itself, so that a test sees only what it is about; and with which it begins as often as it may.
export const NEVER = { throws: { again: [1e12, 1e12] }, teases: { most: 0 }, building: { first: 1e12, late: 1e12 }, offers: { until: 0 } };
export const OFTEN = { throws: { again: [300, 900], free: 500, more: [0, 300] }, teases: { again: 4000, most: 100, moved: 1500 }, offers: { ignored: [1000, 1000, 1000], until: 1e12 }, building: { first: 1000, late: 1500, again: 1000 } };
export const mixed = (...all) => { const sum = {}; for (const one of all) for (const [part, its] of Object.entries(one)) sum[part] = { ...sum[part], ...its }; return sum; };

const isBall = p => /^(big)?snowball$/i.test(p.kind);
// (Each page begins a day after the one before it: the weather remembers for the whole program when it did something last.)
let day = 0;
export async function open(ids, { seed = 1, numbers = {}, dry = false, lies = 3, windows = [[200, 1400, 620]], every = 33, alive = false, wraps = null, ...more } = {}) {
  const had = Object.fromEntries(Object.keys(numbers).map(part => [part, { ...SNOW_WEATHER[part] }]));
  for (const [part, its] of Object.entries(numbers)) Object.assign(SNOW_WEATHER[part], its);
  const uneven = dry ? evenDrifts(SNOW_WEATHER, 8) : () => {};
  const back = () => { uneven(); for (const [part, its] of Object.entries(had)) Object.assign(SNOW_WEATHER[part], its); };
  const page = { strikes: [], balls: [], t: 0, frames: 0, each: null, seed };
  let desk;
  const strikes = theirs => ({ ...wraps?.(theirs), strike(me, it) {
    const got = theirs.strike(me, { ...it, restore(who) { hit.over = page.t; it.restore?.(who); } }), hit = { t: page.t, me: page.name(me), got, by: page.name(hooks.weather?.thrower?.()), back: !!hooks.weather?.ball?.()?.from, over: null };
    if (got) page.strikes.push(hit);
    return got;
  } });
  try {
    desk = await snowballDesk(ids, { start: 100000 + (day += 24 * 60 * MINUTE), seed: `outside ${seed}`, alive, every, windows, ...more, ...(dry && { snow: false }), ...((dry || more.lies === null) ? { lies: null } : { lies }), host: { ...more.host, wraps: strikes } });
  } catch (e) { back(); throw e; }
  const from = desk.world.now, names = new Map(Object.entries(desk.runtime.inspect.all).map(([id, me]) => [me, id])), going = new Map(), asked = new Map();
  let thrown = null;
  Object.assign(page, {
    desk, runtime: desk.runtime, errors: desk.errors, screen: desk.screen, mouse: desk.mouse,
    name: me => (me ? names.get(me) ?? '?' : null), me: desk.me,
    get weather() { return hooks.weather ?? null; },
    get S() { return env.S; },
    play: async (ms, each = every) => { for (const end = desk.world.now + ms - 0.01; desk.world.now < end;) await desk.world.frame(each); },
    async until(cond, most = MINUTE, each = every) { for (const end = desk.world.now + most; !cond();) { if (desk.world.now > end) return false; await desk.world.frame(each); } return true; },
    stand(id, window, x) { desk.world.place(id, window === 'floor' ? 'floor' : `w${window}:top`, x); return desk.me(id); },
    // It stands about as companions do while they rest, only that nothing else ever comes to its mind than what the weather has for it. (And again after anything else that it did meanwhile, or that was done to it.)
    rests(...all) { for (const id of all) { asked.set(id, page.t); desk.runtime.commands.run(desk.me(id), async g => { const { me } = g; for (me.idle = true; ; await tick(g)) { asked.set(id, page.t); const noticed = hooks.weather?.notice?.(me); if (noticed) { me.idle = false; await noticed(g); me.idle = true; } } }); } },
    // The person picks one up; what comes back lets it go again.
    pickUp(id) {
      const me = desk.me(id), { l, r, t } = me.bbox, x = (l + r) / 2, y = (t + (me.sink > 0 ? Math.min(me.bbox.b, me.y) : me.bbox.b)) / 2;
      desk.hears({ type: 'move', pointerId: 1, x, y });
      if (!desk.hears({ type: 'down', pointerId: 1, x, y })) throw new Error(`Nobody to pick up where ${id} is`);
      desk.hears({ type: 'move', pointerId: 1, x: x + 20, y: y - 60 });
      return () => { desk.hears({ type: 'up', pointerId: 1, x: x + 20, y: y - 60 }); };
    },
    // What was asked for with Show me: { over, played, reason }, filled in when it is over.
    shows(id, key, how) { const show = { over: null, t: page.t }; desk.runtime.showMe.play(id, key, how).then(got => Object.assign(show, got, { over: page.t })); return show; },
    // One builds a snowman there by itself, as it does when it comes to its mind (needs numbers with which it may: OFTEN.building); and which one, as in sites().
    async builds(id) {
      let script = null;
      if (!await page.until(() => (script = hooks.weather?.builds?.(desk.me(id), null, false)), 20 * SECOND)) throw new Error(`seed ${seed}: ${id} can't build one there`);
      desk.runtime.commands.run(desk.me(id), script);
      if (!await page.until(() => page.sites().length, 20 * SECOND)) throw new Error(`seed ${seed}: ${id} doesn't begin`);
      return page.sites()[0];
    },
    // The ball that is held out for the person, or used up since: { who, at: 'page' (it can be taken), 'hand' or 'air', x, y, r }; every one there is.
    gifts() {
      const all = [], ball = hooks.weather?.ball?.();
      if (ball?.offer && !ball.mine) all.push({ who: page.name(ball.offer.g.me), at: 'page', ready: ball.offer.ready, x: ball.x, y: ball.y, r: ball.r });
      for (const p of props) if (p.kind === 'snowball' && p.gift) all.push({ who: page.name(p.owner), at: p.held ? 'hand' : 'air', x: p.x, y: p.y, r: p.r });
      return all;
    },
    held: () => hooks.weather?.gifts?.()?.held ?? 0,
    // Who builds just now, and at whose place: { man, x, who, window }.
    sites: () => (hooks.weather?.snowmen?.().men ?? []).filter(man => man.site).map(man => ({ man, x: man.x, who: man.who.map(one => page.name(one.me ?? one)), window: man.heap.owner })),
    // Those that went through the air away from whoever had them: thrown at somebody, at the pointer or in a fight. (One tossed up comes down on its own head.)
    thrown: () => page.balls.filter(ball => ball.air !== null && ball.away > 15),
    // Two of them at once, from somebody having the first in its hands until it is down. (One that is held out for the person is nobody's throw before it leaves the hand.)
    together() {
      const all = page.thrown().map(ball => ({ ball, from: ball.gift ? ball.air : ball.from, to: ball.end ?? Infinity })), both = [];
      for (const [i, a] of all.entries()) for (const b of all.slice(0, i)) if (a.ball.who !== b.ball.who && a.from < b.to - 0.01 && b.from < a.to - 0.01) both.push(`${page.say(b.ball)} and ${page.say(a.ball)}`);
      return both;
    },
    say: ({ who, kind, gift, from: at, air, end, away }) => `${who}'s ${gift ? 'gift' : kind} (there from ${at.toFixed(1)} s, in the air ${air?.toFixed(1)} to ${end?.toFixed(1)} s, ${away.toFixed(0)} units away)`,
    // All the snow on a window (in columns times units).
    snow(window = 0) { const { x1, x2 } = desk.screen.surfaces.find(s => s.ownerId === `w${window}`); let sum = 0; for (let x = x1 + env.S / 2; x < x2; x += env.S) sum += desk.depth(x, window); return sum; },
    async close() { try { await desk.close(); } finally { back(); } },
  });
  function look() {
    page.t = (desk.world.now - from) / 1000; page.frames++;
    const now = new Set(), thrower = page.name(hooks.weather?.thrower?.());
    for (const p of props) if (isBall(p) && p.owner) {
      now.add(p);
      let ball = going.get(p);
      if (!ball) { ball = { who: page.name(p.owner), kind: p.kind, gift: !!p.gift, from: page.t, x: p.x, y: p.y, air: null, end: null, away: 0, by: new Set() }; going.set(p, ball); page.balls.push(ball); }
      if (thrower) ball.by.add(thrower);
      if (p.held) Object.assign(ball, { inHand: true, air: null, away: 0 });
      else if (ball.air === null && (ball.inHand || p.kind !== 'snowball')) Object.assign(ball, { air: page.t, x0: p.x });
      if (ball.air !== null) ball.away = Math.max(ball.away, Math.min(Math.abs(p.x - p.owner.x), Math.abs(p.x - ball.x0)) / env.S);
      Object.assign(ball, { x: p.x, y: p.y });
    }
    for (const [p, ball] of going) if (!now.has(p)) { ball.end = page.t; going.delete(p); }
    // (One that is thrown back at the person is the page's own from the moment it leaves the hand.)
    const back = hooks.weather?.ball?.();
    if (back?.from && back !== thrown?.its) { thrown = { its: back, who: page.name(back.from), kind: 'back', gift: false, from: page.t, air: page.t, x0: back.x, x: back.x, y: back.y, end: null, away: 0, by: new Set(), lay: 0 }; page.balls.push(thrown); }
    if (thrown) {
      if (back !== thrown.its) { thrown.end ??= page.t; thrown.gone = page.t; thrown = null; } else {
        if (thrown.end === null) { thrown.away = Math.max(thrown.away, Math.abs(back.x - thrown.x0) / env.S); if (back.state !== 'flying') thrown.end = page.t; }
        Object.assign(thrown, { x: back.x, y: back.y, state: back.state });
      }
    }
    for (const [id, at] of asked) { const me = desk.me(id); if (page.t - at > 0.5 && me.idle && !me.moving && cast.includes(me)) page.rests(id); }
    page.each?.();
  }
  const { frame } = desk.world;
  desk.world.frame = async ms => { await frame(ms); look(); };
  desk.play = page.play;
  if (dry) {
    desk.snows({ started: Date.now() - 4.98 * MINUTE });
    await page.until(() => hooks.weather?.depthAt);
    await page.play(1.5 * SECOND);
    await page.until(() => !hooks.weather.falling(), 2 * MINUTE);
    await desk.lie(lies);
  }
  return page;
}

// Counting what was seen, and that it was: total(sum, { hits: 1 }), and at the end some(sum, 'hits') fails if there was none, for then nothing was tested (but not when only some seeds were asked for).
export const total = (sum, more) => { for (const [what, n] of Object.entries(more)) sum[what] = (sum[what] ?? 0) + n; };
export const some = (sum, ...whats) => { if (!process.env.OUTSIDE_SEED) for (const what of whats) if (!(sum[what] > 0)) throw new Error(`Nothing was seen of this, so nothing was tested: ${what} (${JSON.stringify(sum)})`); };

// Again for each seed, and what goes wrong says for which (OUTSIDE_SEED=7,12: only these).
export async function eachSeed(seeds, test) {
  const only = process.env.OUTSIDE_SEED?.split(',').map(Number), wrong = [];
  for (const seed of only ?? Array.from({ length: seeds }, (_, i) => i + 1)) try { await test(seed); } catch (e) { wrong.push([seed, e]); }
  if (wrong.length) throw new Error(`${wrong.length} went wrong. Seed ${wrong[0][0]}: ${wrong[0][1].stack}${wrong.slice(1, 40).map(([seed, e]) => `\nSeed ${seed}: ${e.message.split('\n')[0]}`).join('')}`);
}
// Random numbers of a test's own, so that the page's stay as they are.
export function chance(seed) { const random = randomFrom(seedOf(`chance ${seed}`)); return { random, between: (lo, hi) => lo + random() * (hi - lo), oneOf: list => list[Math.floor(random() * list.length)] }; }
