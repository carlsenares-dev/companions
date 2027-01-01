// A pretend desktop with snow on it, for the tests of the snowball: the real runtime with its own things that can be grabbed and the real weather, and a
// mouse whose moves come at their own times, between the frames.
//
//   const desk = await snowballDesk(['bit'], { windows: [[200, 1400, 520]] });
//   await desk.aBall();                            // one lies there: rubbed together, if none does yet
//   desk.mouse.press(desk.ball());                 // (at its middle)
//   await desk.mouse.moves([{ x, y, ms }, ...]);   // so far within so many ms, a move every 8
//   desk.mouse.up();
//   await desk.throwsAt('bit');                    // or, once it is taken: throws it at somebody
//   await desk.close();
//
// A window is [left, right, top, bottom], the later the further in front. `every`: ms between two frames. `lies`: so many units of snow lie there from the start, on the windows and at the
// bottom, about as deep everywhere (null: it comes by itself, in the drifts it has everywhere else).
import { live } from './live.mjs';
import { env } from '../../engine/core.js';
import { cast } from '../../engine/companion.js';
import { hooks } from '../../engine/hooks.js';
import { props } from '../../engine/stage.js';
import { nextSnow } from '../../engine/weather/showers.js';
import { SNOW_WEATHER } from '../../engine/weather/snow.js';
import { FLOOR } from '../../engine/world.js';
import { evenDrifts, layOn } from './snow-lays.mjs';

const MINUTE = 60000, MOVES = 8;
// (A time at which it snows only when somebody asks for it.)
let NOON = Date.UTC(2026, 11, 22, 12);
while (nextSnow(NOON, NOON + 3 * 60 * MINUTE, 'rarely', 0) < NOON + 3 * 60 * MINUTE) NOON += 60 * MINUTE;

const surfacesOf = windows => windows.map(([x1, x2, y], i) => ({ id: `w${i}:top`, ownerId: `w${i}`, kind: 'edge', x1, x2, y }));
const occludersOf = windows => windows.map(([l, r, t, b = 860], i) => ({ id: `w${i}`, l, r, t, b, z: i + 1 }));

export async function snowballDesk(who, { windows = [[200, 1400, 520]], every = 16, host = {}, snow = true, lies = 3, ...more } = {}) {
  const wallNow = Date.now, uneven = lies === null ? () => {} : evenDrifts(SNOW_WEATHER, lies);
  let send = () => {}, given = null, weather = null, big = null;
  const input = { subscribe(fn) { send = fn; return () => { send = () => {}; }; }, release() {} };
  const sent = [], steps = [], singles = new WeakMap();
  let told = 0, last = '[]';
  const module = async () => {
    const { createWeather, ...rest } = await import('../../engine/weather/index.js'), { createBig } = host.bigSnow ? await import('../../engine/weather/big.js') : {};
    // (A host that says who else may be watching gets the big ones, too, as from with-big.js.)
    return { ...rest, createWeather: theirs => (weather = createWeather(given = { ...theirs, ...host, ...(host.wraps?.(theirs) ?? {}) }, { createBig: createBig && (its => (big = createBig(its))) })) };
  };
  const world = await live(who, { surfaces: surfacesOf(windows), occluders: occludersOf(windows), seed: 'snowball', weather: module, host: { input }, ...more });
  const from = world.now;
  Date.now = () => NOON + world.now - from;
  world.runtime.on('hitRegions', list => { const its = JSON.stringify(list.filter(r => /^snow/.test(r.id))); if (its !== last) { last = its; told++; } sent.push(list); if (sent.length > 4) sent.shift(); });
  const edge = i => ({ id: `w${i}:top`, ownerId: `w${i}`, geom: () => world.screen.surfaces.find(s => s.ownerId === `w${i}`) });
  const desk = {
    world, steps, every,
    runtime: world.runtime, me: world.me, screen: world.screen, errors: world.errors,
    get weather() { return weather; },
    get given() { return given; },
    get big() { return big; },
    ball: () => hooks.weather?.ball?.() ?? null,
    // The same, or, once the person let go of it on lying snow, the snowman of one ball that it is from then on (stacks.js), seen as a ball that lies there: { man, state, x, y, r, sunk, on }.
    one() {
      const man = desk.ball() ? null : hooks.weather?.snowmen?.().men.findLast(({ own, stack }) => own && stack.length === 1);
      if (!man) return desk.ball();
      if (!singles.has(man)) singles.set(man, { man, state: 'lying', going: false, get x() { return man.x; }, get y() { const [{ top, tall }] = man.balls; return man.y + (top + tall / 2) * man.s; },
        get r() { return man.stack[0].r; }, get angle() { return man.stack[0].angle; }, get sunk() { return man.sunk; }, get on() { return { heap: man.heap, units: man.units }; } });
      return singles.get(man);
    },
    // Its boxes as the host has them, and whoever gets a press there.
    boxes: () => sent.at(-1)?.find(r => r.id === 'snowball' || (r.id.startsWith('snowman-') && desk.one()?.man))?.parts ?? null,
    // The hills that can be pressed into, as the host has them: { id, parts }; and how often it was told of other boxes than before of anything here that can be grabbed.
    hills: () => (sent.at(-1) ?? []).filter(r => /^snow-\d/.test(r.id)).map(({ id, parts }) => ({ id, parts })),
    told: () => told,
    let(windows) { world.screen.surfaces = surfacesOf(windows).filter((_, i) => windows[i].length); world.screen.occluders = occludersOf(windows).filter((_, i) => windows[i].length); },
    choose(weather) { world.runtime.setOptions({ weather }); },
    snows(more = {}) { desk.choose({ kind: 'snow', often: 'rarely', started: Date.now(), bottom: true, ...more }); },
    play: ms => world.play(ms, desk.every),
    async until(cond, most = 120000) { for (const end = world.now + most; !cond();) { if (world.now > end) throw new Error(`Still waiting after ${most} ms: ${cond}`); await world.frame(desk.every); } },
    // One of the person's own that lies there: if none does they rub one together, and the mouse is back where it was. (And nobody clicks sooner.)
    async aBall() {
      await desk.until(() => !desk.ball() || (desk.ball().state === 'lying' && !desk.ball().going));
      if (!desk.ball()) {
        // (Whoever is only just coming onto the page gets there first.)
        for (const end = world.now + 5000; !more.alive && world.now < end && cast.some(me => !me.idle || me.moving);) await world.frame(desk.every);
        let at = null;
        await desk.until(() => (at = forRubbing()));
        const { x: back, y: up } = desk.mouse.at, there = seen;
        await desk.together(...at);
        if (there) desk.mouse.to({ x: back, y: up }); else desk.mouse.out();
      }
      await desk.until(() => desk.boxes());
      await desk.play(200);
      return desk.ball();
    },
    // Takes it, the way a person does: from beside it, and not the moment it is there. (One that came to the pointer waits until that has left it.)
    async grab() { desk.mouse.to({ x: 5, y: 5 }); await desk.until(() => desk.boxes()); await desk.play(200); return desk.mouse.press(); },
    // Another one, in the hand: rubbed together out of the snow at x (rub.js), for which there is as much of it there as that needs, and no hill.
    async thin(x = 400, i = 0) {
      const { S } = env;
      for (let at = x - 20 * S; at < x + 36 * S; at += S) desk.take(at, Math.max(0, desk.depth(at, i) - SNOW_WEATHER.press.deep + 0.5), i);
      await desk.play(1.2 * SNOW_WEATHER.press.every);
    },
    async rubs(x = 400, i = 0) { const { S } = env, y = windows[i][2] - 2 * S; await desk.mouse.moves([{ x, y: y - 60, ms: 100 }, { x, y, ms: 60 }, ...[1, 0, 1].map(k => ({ x: x + 16 * k * S, y, ms: 240 }))]); },
    async together(x = 400, i = 0) {
      await desk.thin(x, i);
      await desk.rubs(x, i);
      await desk.until(() => desk.ball()?.state === 'lying', 2000);
    },
    async another(x = 400, i = 0) {
      await desk.until(() => !desk.ball()?.going);
      await desk.together(x, i);
      return desk.grab();
    },
    // The snow on a window: how high it lies at x, all of it between two places (in columns times units), and taking some away.
    depth: (x, i = 0) => hooks.weather.depthAt(edge(i), x),
    snow(from = 0, to = 1600, i = 0) { let sum = 0; for (let x = from + 2; x < to; x += 4) sum += desk.depth(x, i); return sum; },
    take: (x, units, i = 0) => hooks.weather.take(edge(i), x, units),
    // Any other input signal: { type: 'key' }, the wheel, ... (runtime/README.md)
    hears: e => send(e),
    speaks: () => [...props].some(o => o.kind === 'speech'),
    left: () => [...props].filter(o => ['snowball', 'flake'].includes(o.kind)),
    async lie(units = lies) { await desk.until(() => hooks.weather?.depthAt); await desk.play(1); for (const [i] of windows.entries()) layOn(hooks.weather, edge(i), env.S, units); layOn(hooks.weather, FLOOR, env.S, units); },
    async close() { try { await world.close(); } finally { Date.now = wallNow; uneven(); } },
  };
  // Where one can be rubbed together: [x, which window], the first place from the left of the first window where enough lies all along the way, and where the ball then is no snowman and nobody stands.
  function forRubbing() {
    if (!hooks.weather?.depthAt) return null;
    const { S } = env, { deep } = SNOW_WEATHER.rub, { men } = hooks.weather.snowmen?.() ?? { men: [] };
    const taken = (l, r) => men.some(man => man.x + 12 * S > l && man.x - 12 * S < r) || cast.some(({ bbox: b, anchor }) => b && anchor && b.r > l && b.l < r);
    for (let i = 0; i < windows.length; i++) {
      const g = edge(i).geom();
      if (g) for (let x = Math.max(g.x1, 0) + 25 * S; x + 40 * S < Math.min(g.x2, env.W); x += 10 * S) {
        let sum = 0;
        for (let at = x; at < x + 16 * S; at += S) sum += desk.depth(at, i);
        if (sum >= 16 * (deep + 0.2) && desk.depth(x + 22 * S, i) > 0 && !taken(x + 17 * S, x + 38 * S)) return [x, i];
      }
    }
    return null;
  }
  // The mouse. A move that takes its time is one every 8 ms, and the frames come between them as they do.
  let x = 5, y = 5, due = 0, seen = false;
  desk.mouse = {
    get at() { return { x, y }; },
    to(p) { ({ x, y } = p); seen = true; return send({ type: 'move', pointerId: 1, x, y }); },
    down() { return send({ type: 'down', pointerId: 1, x, y }); },
    // Where the ball is, or a point: what took the press.
    press(p = desk.one()) { this.to({ x: p.x, y: p.y }); return this.down(); },
    // (A browser says of every release once more that its capture has ended.)
    up() { const took = send({ type: 'up', pointerId: 1, x, y }); send({ type: 'cancel', pointerId: 1, x, y }); return took; },
    out() { seen = false; send({ type: 'out' }); },
    async moves(way) {
      for (const step of way) {
        const x0 = x, y0 = y;
        for (let t = 0; t < step.ms;) {
          const ms = Math.min(MOVES, step.ms - t);
          world.pass(ms); due += ms; t += ms;
          this.to({ x: x0 + (step.x - x0) * t / step.ms, y: y0 + (step.y - y0) * t / step.ms });
          if (due >= desk.every) { due -= desk.every; await world.frame(0); }
        }
      }
    },
  };
  // Throws what is in the hand at somebody (or at { x, bbox }: a snowman): lets it go so far beside them (`from`; below 0: on their left) and so high that it comes down on their head, if it hasn't
  // met them before (`falls`: how far on its way, pixels). The mouse stays there. `r`: makes it so large; `every`: for the frames from the swing on.
  desk.throwsAt = async (id, { from = -440, falls = 140, r = null, every = desk.every } = {}) => {
    const { throws, gravity, size } = SNOW_WEATHER.ball, { x, bbox } = typeof id === 'string' ? desk.me(id) : id, { S } = env, high = bbox.t - (r ?? size) * S / 2 - falls;
    const went = -from / Math.sqrt(2 * falls / (gravity * S)) * throws.over / 1000, start = x + from - went, up = Math.min(high, 180);
    await desk.mouse.moves([{ x: desk.mouse.at.x, y: up, ms: 160 }, { x: start, y: up, ms: 400 }, { x: start, y: high, ms: 240 }]);
    await desk.play(160);
    if (r) desk.ball().r = r;
    desk.every = every;
    await desk.mouse.moves([{ x: start + went, y: high, ms: throws.over }]);
    desk.mouse.up();
  };
  if (snow) { desk.snows(); if (lies !== null) await desk.lie(); }
  return desk;
}
