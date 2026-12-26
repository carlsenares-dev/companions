// A pretend desktop with windows of any kind, snow on them and a person's hand in it, for tests that hold the snow against its rules and never against its code: the real runtime and the real weather, and
// everything the weather draws is kept in single pixels, so a test can ask what can really be seen somewhere.
//
//   const desk = await handDesk({ size: 3, unit: 2, windows: { a: [100, 300, 700, 700] } });      windows as [left, top, right, bottom] in points, from the back to the front
//   desk.windows.b = [200, 340, 800, 760];         from the next frame on (`delete`, change, `raise('a')` as well)
//   desk.regions();                                what the host was told last of the snow, the ball and the snowmen: [{ id, parts, ... }]
//   desk.shows(x, y);                              whether the weather drew something solid there in the last frame
//   desk.mouse.to(p); desk.mouse.down(); ...       the pointer, in page pixels; what took a press
//   const man = await desk.stack(600, [10, 8]);    one's own snowman, of balls so many units large; desk.takes(), carries(), holds(), lifts(): the steps of it
//   desk.now, desk.clock                           the page's time, and the runtime's, which stands still while that is paused
//   await desk.frame(33);                          one frame; `desk.each` is asked after every one of them
//   desk.shift += 3600000;                         the computer's time jumps; desk.W and desk.H: another screen from the next frame on
//
// Without `who` there is one companion that does nothing with the snow and stands at the bottom, at the left (it needs 150 points there, else it goes somewhere else). `unit`: page pixels to a point. `ago`: for so long it has been snowing when the page opens (ms; the snow of that time lies there), null for none. `chosen`: more of the choice for the weather.
import { randomFrom, seedOf } from '../../preview/gallery/random.js';

const whole = v => Math.round(v), solid = color => color !== 'transparent' && !/^#(...0|......[0-7].)$/.test(color);

// A picture in single pixels: which color each of them has (its number in `colors`; 0: none).
const colors = [null], numberOf = color => { const at = colors.indexOf(color); return at > 0 ? at : colors.push(color) - 1; };
export class Pixels {
  constructor() { this.w = 300; this.h = 150; this.dots = null; this.pen = pen(this); }
  get width() { return this.w; } set width(v) { this.w = v; this.dots = null; }
  get height() { return this.h; } set height(v) { this.h = v; this.dots = null; }
  getContext() { return this.pen; }
  addEventListener() {}
  at(x, y) { return x >= 0 && y >= 0 && x < this.w && y < this.h && this.dots ? this.dots[y * this.w + x] : 0; }
  put(x, y, w, h, on) {
    if (!this.dots) { if (!on) return; this.dots = new Uint8Array(this.w * this.h); }
    const l = Math.max(0, whole(x)), r = Math.min(this.w, whole(x + w)), b = Math.min(this.h, whole(y + h));
    if (r > l) for (let row = Math.max(0, whole(y)); row < b; row++) this.dots.fill(on, row * this.w + l, row * this.w + r);
  }
}
const nothing = () => {}, state = { odd: [] };
const numbers = (what, all) => { if (!all.every(Number.isFinite)) state.odd.push(new Error(`${what}(${all.join()})`)); };
function pen(on) {
  const kept = [], own = {
    canvas: on, fillStyle: '#000000', globalAlpha: 1,
    save() { kept.push([own.fillStyle, own.globalAlpha]); }, restore() { if (kept.length) [own.fillStyle, own.globalAlpha] = kept.pop(); },
    fillRect(x, y, w, h) { numbers('fillRect', [x, y, w, h]); if (own.globalAlpha >= 0.5 && solid(own.fillStyle)) on.put(x, y, w, h, numberOf(own.fillStyle)); },
    clearRect(x, y, w, h) { on.put(x, y, w, h, 0); },
    drawImage(from, ...at) {
      if (!(from?.width > 0 && from.height > 0)) throw new Error('Drew an empty picture');
      const [sx, sy, sw, sh, x, y, w, h] = placed(from, at);
      if (from.at) for (let row = whole(y); row < whole(y + h); row++) for (let col = whole(x); col < whole(x + w); col++) {
        const color = from.at(Math.floor(sx + (col + 0.5 - x) * sw / w), Math.floor(sy + (row + 0.5 - y) * sh / h));
        if (color) on.put(col, row, 1, 1, color);
      }
    },
    getImageData(x, y, w, h) { const data = new Uint8ClampedArray(w * h * 4); for (let i = 0; i < w * h; i++) if (on.at(x + i % w, y + Math.floor(i / w))) data[i * 4 + 3] = 255; return { width: w, height: h, data }; },
    createImageData: (w, h) => ({ width: w, height: h, data: new Uint8ClampedArray(w * h * 4) }),
    // (As with what is filled: only what is clear by more than a half can really be seen.)
    putImageData({ width, data }, x, y, l, t, w, h) { for (let row = t; row < t + h; row++) for (let col = l; col < l + w; col++) { const k = (row * width + col) * 4; on.put(x + col, y + row, 1, 1, data[k + 3] >= 128 ? numberOf('single pixels') : 0); } },
    measureText: text => ({ width: text.length * 6 }),
    createLinearGradient: () => ({ addColorStop: nothing }), createRadialGradient: () => ({ addColorStop: nothing }),
  };
  return new Proxy(own, { get: (t, k) => (k in t ? t[k] : nothing), set: (t, k, v) => { t[k] = v; return true; } });
}
const placed = (from, at) => (at.length === 8 ? at : [0, 0, from.width, from.height, at[0], at[1], at[2] ?? from.width, at[3] ?? from.height]);

globalThis.document = { createElement: () => new Pixels() };
const { live } = await import('./live.mjs');
const { env, tick } = await import('../../engine/core.js');
const { hooks } = await import('../../engine/hooks.js');
const { clockNow } = await import('../../engine/clock.js');
const { nextSnow } = await import('../../engine/weather/showers.js');
const { SNOW_WEATHER } = await import('../../engine/weather/snow.js');
export { env, hooks, SNOW_WEATHER };

const { coal, twig, carrot } = SNOW_WEATHER.colors.man, MARKS = new Set([coal, twig, ...carrot]);
export const SECOND = 1000, MINUTE = 60 * SECOND;
// (A time at which it snows only when somebody asks for it.)
let NOON = Date.UTC(2026, 11, 22, 12);
while (nextSnow(NOON, NOON + 20 * 60 * MINUTE, 'rarely', 0) < NOON + 20 * 60 * MINUTE) NOON += 60 * MINUTE;

// What is drawn on the page while the weather draws: each picture with where it is, and the single squares that have one of these `marks` (a snowman's things; the rest are flakes).
function watched(ctx, pictures, marks) {
  let at = [1, 0, 0, 1, 0, 0];
  const kept = [], turn = (a, b, c, d, e, f) => { const [A, B, C, D, E, F] = at; at = [A * a + C * b, B * a + D * b, A * c + C * d, B * c + D * d, A * e + C * f + E, B * e + D * f + F]; };
  const { drawImage } = ctx;
  Object.assign(ctx, {
    save() { kept.push([at, ctx.globalAlpha]); }, restore() { if (kept.length) [at, ctx.globalAlpha] = kept.pop(); },
    setTransform(...m) { at = m.length === 6 ? m : [1, 0, 0, 1, 0, 0]; }, resetTransform() { at = [1, 0, 0, 1, 0, 0]; }, transform: turn,
    translate: (x, y) => turn(1, 0, 0, 1, x, y), scale: (x, y) => turn(x, 0, 0, y, 0, 0), rotate: a => turn(Math.cos(a), Math.sin(a), -Math.sin(a), Math.cos(a), 0, 0),
    drawImage(from, ...where) { numbers('drawImage', where); drawImage.call(ctx, from, ...where); if (pictures.on && from.at && ctx.globalAlpha >= 0.5) pictures.push({ from, at, where: placed(from, where) }); },
    fillRect(x, y, w, h) { numbers('fillRect', [x, y, w, h]); if (pictures.on && marks.has(ctx.fillStyle)) { const color = numberOf(ctx.fillStyle); pictures.push({ from: { at: () => color }, at, where: [0, 0, 1, 1, x, y, w, h] }); } },
  });
}
// (Its color there, as a number; 0: nothing.)
function hits({ from, at: [a, b, c, d, e, f], where: [sx, sy, sw, sh, x, y, w, h] }, px, py) {
  const det = a * d - b * c, u = (d * (px - e) - c * (py - f)) / det, v = (a * (py - f) - b * (px - e)) / det;
  return u >= x && v >= y && u < x + w && v < y + h ? from.at(Math.floor(sx + (u - x) * sw / w), Math.floor(sy + (v - y) * sh / h)) : 0;
}
// (Whether any of it can be in there.)
function meets({ at: [a, b, c, d, e, f], where: [, , , , x, y, w, h] }, l, t, r, u) {
  const xs = [x, x + w].flatMap(px => [y, y + h].map(py => a * px + c * py + e)), ys = [x, x + w].flatMap(px => [y, y + h].map(py => b * px + d * py + f));
  return Math.max(...xs) >= l && Math.min(...xs) <= r && Math.max(...ys) >= t && Math.min(...ys) <= u;
}

// (Each page begins a day after the one before it, as the weather remembers for the whole program when it did something last. Snow of each falls on the same noon.)
let later = 0;
const isHill = ({ id }) => /^snow-\d/.test(id);
export async function handDesk({ who = null, windows = {}, size = 3, unit = 1, wide = 1200, high = 800, seed = 'hand', ago = 4.5 * MINUTE, chosen = {}, inset = 4, every = 33, over = [], ...more } = {}) {
  const wallNow = Date.now, pictures = [], released = [];
  let send = nothing, weather = null, theirs = null, regions = [], listening = false;
  Object.assign(state, { odd: [] });
  const rects = () => Object.entries(desk.windows).map(([id, [l, t, r, b]], i) => ({ id, z: i + 1, l: l * unit, t: t * unit, r: r * unit, b: b * unit }));
  const desk = {
    windows, unit, every, over, W: wide * unit, H: high * unit, each: null, seen: [], released, odd: state.odd, shift: 0,
    get weather() { return weather; }, get S() { return env.S; }, get now() { return desk.world.now; }, get clock() { return clockNow(); }, get host() { return theirs; },
    raise(id) { const it = desk.windows[id]; delete desk.windows[id]; desk.windows[id] = it; },
    // What the host was told last: of the weather's things only. all(): of the companions, too.
    regions: () => regions.filter(r => /^snow/.test(r.id)), all: () => regions,
    shows: (x, y) => pictures.some(one => hits(one, x, y)),
    // The color of the uppermost of it there, or null.
    color(x, y) { for (let i = pictures.length - 1; i >= 0; i--) { const color = hits(pictures[i], x, y); if (color) return colors[color]; } return null; },
    // Every pixel around there that has one of these colors (of large ones only some, for the time it takes).
    find(these, { x, y, r }) {
      const all = [], near = pictures.filter(one => meets(one, x - r, y - r, x + r, y + r)).reverse(), wanted = these.map(numberOf), step = Math.max(1, Math.floor(env.S / 3));
      for (let py = Math.floor(y - r) + 0.5; py < y + r; py += step) for (let px = Math.floor(x - r) + 0.5; px < x + r; px += step) for (const one of near) { const color = hits(one, px, py); if (color) { if (wanted.includes(color)) all.push([px, py]); break; } }
      return all;
    },
    pictures: () => pictures.length,
    ball: () => hooks.weather?.ball?.() ?? null,
    men: () => hooks.weather?.snowmen?.().men ?? [],
    own: () => desk.men().filter(man => man.own),
    // Where a snowman's uppermost ball is: its middle and how large it is, in page pixels.
    top(man) { const { dc, top, tall, across } = man.balls.at(-1); return { x: man.x + dc * man.s, y: man.y + (top + tall / 2) * man.s, r: Math.max(tall, across) / 2 * man.s }; },
    edge: id => ({ id: id === 'floor' ? id : `${id}:top`, ownerId: id, geom: () => (id === 'floor' ? { x1: 0, x2: desk.W, y: desk.H - 20 * unit } : surfaces().find(s => s.ownerId === id)) }),
    // How much lies on an edge, in columns times units (whole if the window is so many columns wide and all of it can be seen).
    lies(id) { const { x1, x2 } = desk.edge(id).geom(); let all = 0; for (let x = x1 + env.S / 2; x < x2; x += env.S) all += hooks.weather.depthAt(desk.edge(id), x); return all; },
    // (started: since when it snows, by the computer's clock.)
    choose(next) { if (next.started) desk.started = next.started; desk.runtime.setOptions({ weather: next }); },
    snows(more = {}) { desk.choose({ kind: 'snow', often: 'rarely', started: Date.now(), bottom: false, ...more }); },
    async frame(ms = desk.every) { desk.seen = rects(); await desk.world.frame(ms); desk.each?.(ms); },
    async play(ms, each = desk.every) { for (const end = desk.now + ms; desk.now < end;) await desk.frame(each); },
    async until(cond, most = 60 * SECOND, each = desk.every) { for (const end = desk.now + most; !cond();) { if (desk.now > end) throw new Error(`Still waiting after ${most} ms: ${cond}`); await desk.frame(each); } },
    hears: e => send(e), listens: () => listening,
    async close() { desk.each = null; try { await desk.world.close(); } finally { Date.now = wallNow; } },
  };
  const surfaces = () => rects().filter(w => w.r - w.l > 2 * inset * unit).map(({ id, l, r, t }) => ({ id: `${id}:top`, ownerId: id, kind: 'edge', x1: l + inset * unit, x2: r - inset * unit, y: t }));
  const module = async () => {
    const { createWeather, ...rest } = await import('../../engine/weather/index.js');
    return { ...rest, createWeather(host) {
      weather = createWeather(theirs = host);
      for (const layer of ['drawBehind', 'drawFeet', 'drawFront']) { const draw = weather[layer]; weather[layer] = now => { if (layer === 'drawBehind') pictures.length = 0; pictures.on = true; try { return draw.call(weather, now); } finally { pictures.on = false; } }; }
      return weather;
    } };
  };
  const input = { subscribe(fn) { send = fn; listening = true; return () => { send = nothing; listening = false; }; }, release(id) { released.push(id); } };
  const snapshot = () => ({ viewport: { width: desk.W, height: desk.H, dpr: 1 }, surfaces: surfaces(), occluders: rects(), floor: { x1: 0, x2: desk.W, y: desk.H - 20 * unit }, home: null, over: desk.over.map(([l, t, r, b]) => ({ l: l * unit, t: t * unit, r: r * unit, b: b * unit })) });
  const before = Date.now, start = more.start ?? (later += 24 * 60 * MINUTE);
  Date.now = () => NOON;                                       // (until its clock is here)
  try { desk.world = await live(who ?? ['bit'], { start, size, seed, weather: module, width: desk.W, height: desk.H, ...more, host: { input, world: { snapshot }, ...more.host }, options: { pixelScale: unit, ...more.options } }); } catch (e) { Date.now = before; throw e; }
  Date.now = () => NOON + desk.world.now - start + desk.shift;
  Object.assign(desk, { began: start, runtime: desk.world.runtime, errors: desk.world.errors, me: desk.world.me });
  watched(env.ctx, pictures, MARKS);
  desk.runtime.on('hitRegions', list => { regions = list; desk.told?.(desk.regions()); });
  // The pointer. (A browser says of every release once more that its capture has ended.)
  let x = 5, y = 5, on = false;
  desk.mouse = {
    get at() { return { x, y }; }, get pressed() { return on; },
    to(p, more = {}) { ({ x, y } = p); return send({ type: 'move', pointerId: 1, pointerType: 'mouse', x, y, pressed: on, ...more }); },
    down(button = 0) { on = true; send({ type: 'activity', x, y }); return send({ type: 'down', pointerId: 1, button, x, y }); },
    up() { on = false; send({ type: 'up', pointerId: 1, x, y }); send({ type: 'cancel', pointerId: 1, x, y }); },
    cancel() { on = false; send({ type: 'cancel', pointerId: 1, x, y }); },
    wheel() { send({ type: 'activity', wheel: true, x, y }); },
    out() { send({ type: 'out' }); },
    press(p) { this.to(p); return this.down(); },
    // On its way for so long, a move every 8 ms and the frames between them as they come.
    async drag(p, ms = 200) {
      const from = { x, y };
      let due = 0;
      for (let t = 0; t < ms;) {
        const step = Math.min(8, ms - t);
        desk.world.pass(step); due += step; t += step;
        this.to({ x: from.x + (p.x - from.x) * t / ms, y: from.y + (p.y - from.y) * t / ms });
        if (due >= desk.every) { due -= desk.every; await desk.frame(0); }
      }
    },
  };
  const held = () => { const ball = desk.ball(); if (ball?.state !== 'inHand') throw new Error(`Nothing is in the hand (${ball?.state})`); return ball; };
  // What a person does with the balls, once there are hills on some edge. Lengths in page pixels, but `r` in units.
  Object.assign(desk, {
    async dry() { await desk.until(() => !hooks.weather.falling(), 10 * MINUTE, 100); await desk.play(2 * SECOND, 100); },
    // Out of the hill that is furthest from all that stands there into the hand, and up over it; made `r` units large, if that is given (else it is as large as the way of `ms` made it).
    async takes({ r = null, ms = 80, way = 0 } = {}) {
      const wide = 24 * unit, hills = () => desk.regions().filter(isHill).flatMap(one => one.parts).filter(q => q.width > wide), far = q => Math.min(1e9, ...desk.men().map(man => Math.abs(man.x - q.x - q.width / 2)));
      desk.mouse.to({ x: 3, y: 3 });
      do { await desk.until(() => hills().length, 20 * SECOND); await desk.play(200); } while (!hills().length);
      const q = hills().reduce((a, b) => (far(b) > far(a) ? b : a)), from = { x: q.x + (q.width - Math.max(way * q.width, 8 * unit)) / 2, y: q.y + q.height / 2 };
      // (Beside whoever stands in front of it.)
      const taken = () => desk.all().some(one => !isHill(one) && one.parts.some(p => from.x >= p.x - 2 * unit && from.x <= p.x + p.width + 2 * unit && from.y >= p.y && from.y <= p.y + p.height));
      for (let i = 1; taken() && i < 20; i++) from.x = q.x + 4 * unit + (q.width - 16 * unit) * i / 20;
      desk.mouse.press(from);
      await desk.mouse.drag({ x: from.x + Math.max(way * q.width, 8 * unit), y: from.y }, ms);
      held();
      await desk.mouse.drag({ x: desk.mouse.at.x, y: Math.max(5, from.y - 60 * env.S) }, 200);
      if (r) held().r = r;
      await desk.play(300);
    },
    // What is in the hand, over everything to there, and held still. (Its middle comes to the pointer.)
    async carries(p, ms = 250) { const { x, y } = desk.mouse.at, up = Math.min(y, p.y); await desk.mouse.drag({ x, y: up }, 80); await desk.mouse.drag({ x: p.x, y: up }, ms); await desk.mouse.drag(p, ms / 2); await desk.play(300); },
    // Where the middle of a ball of so many units is, once it sits on that one.
    seat(man, r) { const t = desk.top(man), own = r * env.S; return { x: t.x, y: t.y - t.r - own + 2 * SNOW_WEATHER.stack.sits * Math.min(t.r, own) }; },
    // One of `r` units comes to lie on the snow of window `id` at x, and one is held over that one, so far beside and above its place.
    async sets(x, r, id = 'a') { await desk.takes({ r }); await desk.carries({ x, y: desk.windows[id][1] * unit - ((r ?? held().r) + 8) * env.S }); if (r) held().r = r; desk.mouse.up(); await desk.play(SECOND); return desk.own().at(-1); },
    async holds(man, r, dx = 0, up = 0) { await desk.takes({ r }); const seat = desk.seat(man, r ?? held().r); await desk.carries({ x: seat.x + dx, y: seat.y - up }); if (r) held().r = r; await desk.play(60); },
    async stack(x, rs, id = 'a') { const man = await desk.sets(x, rs[0], id); for (const r of rs.slice(1)) { await desk.holds(man, r); desk.mouse.up(); await desk.play(400); } return man; },
    // That one stands about from now on as companions do while they rest (engine/acts.js), only that nothing else ever comes to its mind than what the weather has for it.
    rests(id) { desk.runtime.commands.run(desk.me(id), async g => { const { me } = g; for (me.idle = true; ; await tick(g)) { const noticed = hooks.weather?.notice?.(me); if (noticed) { me.idle = false; await noticed(g); me.idle = true; } } }); },
    // One of `r` units comes flying at it from a side, `fast` units a second, at the height of its uppermost ball.
    async throws(man, r, side, fast, down = 0) {
      const t = desk.top(man), x = t.x + side * (t.r + (r + 14) * env.S), y = t.y + down * env.S;
      await desk.takes({ r }); await desk.carries({ x: x + side * fast * env.S / 5, y }); if (r) held().r = r;
      await desk.mouse.drag({ x, y }, 200); desk.mouse.up();
    },
    // The uppermost one of that into the hand.
    async lifts(man) { const { x, y } = desk.top(man); desk.mouse.press({ x, y }); await desk.mouse.drag({ x: x + 6 * env.S, y: y - 8 * env.S }, 80); },
  });
  if (!who) { desk.runtime.setCompanion('bit', { does: { weather: false } }); desk.world.place('bit', 'floor', 75 * unit); }
  if (ago !== null) { desk.choose({ kind: 'snow', often: 'rarely', started: Date.now() - ago, bottom: false, ...chosen }); await desk.until(() => hooks.weather?.depthAt); await desk.play(200); }
  return desk;
}

// Again for each seed, and what goes wrong says for which (HAND_SEED=7,12: only these).
export async function eachSeed(what, seeds, test) {
  const only = process.env.HAND_SEED?.split(',').map(Number), wrong = [];
  for (const seed of only ?? Array.from({ length: seeds }, (_, i) => i + 1)) {
    try { await test(randomFrom(seedOf(`${what} ${seed}`)), seed); } catch (e) { wrong.push([seed, e]); }
  }
  if (!wrong.length) return;
  const [[seed, first]] = wrong;
  throw new Error(`${wrong.length} went wrong. Seed ${seed}: ${first.stack}${wrong.slice(1, 60).map(([other, e]) => `\nSeed ${other}: ${e.message.split('\n')[0]}`).join('')}`);
}
export const between = (random, lo, hi) => lo + random() * (hi - lo), oneOf = (random, list) => list[Math.floor(random() * list.length)];
