// Hades' last resort, the hand from below (engine/abilities/handfrombelow.js), by itself on a pretend screen: whoever it is for is pulled
// under the ground, struck once by that, and spat out again, wherever they stand, in the time it may take, and nothing is left of it, also when it's cut off.
// (In a real duel: tools/fights-ultra.test.mjs.)
//   node --test tools/ultra-hades.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { setImmediate } from 'node:timers/promises';
import { randomFrom, seedOf } from '../preview/gallery/random.js';

// A canvas that counts what is painted on it: rectangles and pictures. It knows where it is moved to (so the engine
// paints squares of one color beside each other as one rectangle, as it does on a screen).
let painted = 0, darkest = 0, dark = [];                               // (and how dark the dark from below is, and where in this frame)
let top = Infinity, area = 0, smoke = [], pillar = 0;                  // how high up something was painted, how many pixels of pictures, where a burp's smoke, and how high one narrow thing is
class Context {
  constructor(canvas) { Object.assign(this, { canvas, m: [1, 0, 0, 1, 0, 0], kept: [], globalAlpha: 1, seen: new Set() }); }
  save() { this.kept.push([this.m, this.globalAlpha]); }
  restore() { assert.ok(this.kept.length, 'restored once too often'); [this.m, this.globalAlpha] = this.kept.pop(); }
  setTransform(...m) { this.m = m; }
  getTransform() { const [a, b, c, d, e, f] = this.m; return { a, b, c, d, e, f }; }
  by(a, b, c, d, e, f) { const [A, B, C, D, E, F] = this.m; this.m = [A * a + C * b, B * a + D * b, A * c + C * d, B * c + D * d, A * e + C * f + E, B * e + D * f + F]; }
  translate(x, y) { this.by(1, 0, 0, 1, x, y); }
  scale(x, y) { this.by(x, 0, 0, y, 0, 0); }
  rotate(t) { this.by(Math.cos(t), Math.sin(t), -Math.sin(t), Math.cos(t), 0, 0); }
  fillRect(x, y, w, h) { if (this === env.ctx && w === env.W && this.fillStyle === '#04060A') { darkest = Math.max(darkest, this.globalAlpha); dark.push({ y, h, a: this.globalAlpha }); } if (this === env.ctx && this.fillStyle === '#4A4263') smoke.push(x); if (this === env.ctx && w < env.W / 8) pillar = Math.max(pillar, h); this.paint([x, y, w, h]); }
  drawImage(image, ...at) {
    assert.ok(image.width > 0 && image.height > 0, 'an empty picture');
    const [x, y, w = image.width, h = image.height] = at.length === 8 ? at.slice(4) : at;
    if (this === env.ctx) area += w * h;
    this.paint([x, y, w, h]);
  }
  paint(box) {
    assert.ok([...box, ...this.m, this.globalAlpha].every(Number.isFinite), `painted nowhere: ${box}`);
    assert.ok(this.globalAlpha >= 0 && this.globalAlpha <= 1, `alpha ${this.globalAlpha}`);
    if (this !== env.ctx) return;
    painted++;
    const [x, y, w, h] = box, [, b, , d, , f] = this.m;
    if (w && h && this.globalAlpha) top = Math.min(top, ...[[x, y], [x + w, y], [x, y + h], [x + w, y + h]].map(([X, Y]) => b * X + d * Y + f));
  }
  getImageData(x, y, w, h) { return { width: w, height: h, data: new Uint8ClampedArray(w * h * 4) }; }
  putImageData(image) { this.image = image; this.uploads = (this.uploads ?? 0) + 1; }
}
for (const name of ['clearRect', 'beginPath', 'rect', 'clip', 'moveTo', 'lineTo', 'closePath', 'fill', 'stroke', 'strokeRect', 'ellipse', 'arc', 'quadraticCurveTo', 'bezierCurveTo', 'setLineDash', 'fillText']) Context.prototype[name] = () => {};
class Canvas { constructor() { this.width = this.height = 300; this.context = new Context(this); } getContext() { return this.context; } }
globalThis.document = { createElement: () => new Canvas() };
globalThis.window = { devicePixelRatio: 1 };

const { env, startRun, Cancelled } = await import('../engine/core.js');
const { useClock } = await import('../engine/clock.js');
const { makeCompanion, drawCompanion, morph, snapShape, arrive, cast, spanOf } = await import('../engine/companion.js');
const { findWay, getAway } = await import('../engine/getaway.js');
const { initWorld, refreshWorld, discoverLedges, FLOOR } = await import('../engine/world.js');
const { props, drawStage, drawStageFront, clearProps } = await import('../engine/stage.js');
const { skinEffects, skinsFor, lookFor } = await import('../engine/skins.js');
const { OUTFITS, wardrobe } = await import('../engine/outfits.js');
const { ability, loadAbilities, registerDesigns } = await import('../engine/abilities.js');
const fx = await import('../engine/particles.js');

const design = id => JSON.parse(readFileSync(new URL(`../companions/${id}/design.json`, import.meta.url), 'utf8'));
const ids = JSON.parse(readFileSync(new URL('../companions/index.json', import.meta.url), 'utf8')), designs = Object.fromEntries(ids.map(id => [id, design(id)]));
registerDesigns(designs);
await loadAbilities(designs);

const SCREENS = [{ W: 760, H: 480, S: 3 }, { W: 1920, H: 1080, S: 4 }];
// How they stand: him and the first of them, as parts of the screen's width; `up`: on a window near its top.
const PLACES = { 'from the left': [0.2, 0.75], 'from the right': [0.8, 0.3], 'close by': [0.5, 0.56], 'high above': [0.3, 0.7, 'up'], 'him high above': [0.35, 0.8, 'down'], 'at the left edge': [0.4, 0.02], 'at the right edge': [0.6, 0.98], 'him at the edge': [0.02, 0.1] };
let clock = 0;

// One ultra by `who` on so many (or on `them`), frame by frame until it's over or, with `cut`, until it's cut off after that many ms. What became of it.
// `moved` is called with every frame when everything has moved, right before it is drawn. `off`: cut off as when he is taken off the screen: what is his goes
// at once, before that frame is drawn, and he isn't there any more.
async function play({ who = 'hades', screen: { W, H, S }, place = 'from the left', targets = 1, them, cut = Infinity, off = false, seed = 'a', evil = false, skin, slips, takes = () => true, claim, each = () => {}, moved = () => {} }) {
  targets = them?.length ?? targets;
  const [mine, theirs, high, level = 0.2] = PLACES[place] ?? place, random = Math.random, rejected = [], lost = e => { rejected.push(e); };
  Math.random = randomFrom(seedOf(`${place}:${targets}:${seed}`));
  process.on('unhandledRejection', lost);
  let frames = [], timers = [];
  clock += 100000;
  useClock({ now: () => clock, frame: cb => { frames.push(cb); }, later: (cb, ms = 0) => { timers.push({ cb, at: clock + ms }); } });
  Object.assign(env, { ctx: new Canvas().getContext(), S, W, H });
  props.clear(); fx.clear();
  const top = { id: 'top', ownerId: 'win', kind: 'edge', x1: W * 0.02, x2: W * 0.98, y: H * level };
  initWorld({ snapshot: () => ({ viewport: { width: W, height: H }, floor: { y: H - 6, x1: 0, x2: W }, surfaces: high && !top.gone ? [top] : [], occluders: [] }) });
  const stand = (id, x, up) => {
    const c = makeCompanion(designs[id], S), ledge = up ? discoverLedges().find(l => l.id === 'top') : FLOOR;
    arrive(c, { ledge, dx: x * W - ledge.geom().x1, rest: 'stand' }); snapShape(c);
    return c;
  };
  const me = stand(who, mine, high === 'down' || high === 'both');
  if (skin) me.look = (await import('../engine/skins.js')).lookFor(me.design, skin);
  if (evil) me.evil = { until: Infinity, chased: new Set() };
  const foes = Array.from({ length: targets }, (_, i) => stand(them?.[i] ?? ['terminal', 'clawd', 'duck'][i % 3], i ? (0.04 + 0.13 * i) % 0.96 : theirs, (high === 'up' || high === 'both') && !i));
  cast.splice(0, cast.length, ...foes, me);
  const states = () => foes.map(o => ({ sink: o.sink, jump: o.jump, rot: o.rot, tint: o.tint ?? null, alpha: o.alpha, look: o.look, moving: !!o.moving, x: o.x, y: o.y, eyes: o.pose.eyes, armL: o.pose.armL, armR: o.pose.armR })), before = states();
  const was = { x: me.x, y: me.y, anchor: me.anchor, pose: structuredClone(me.pose), shape: { ...me.shape } };
  const struck = new Map(), t0 = clock, g = startRun(me), got = { me, foes, was, before, states, struck, top, most: 0, errors: rejected };
  let over = false;
  const strike = o => { struck.set(o, [...struck.get(o) ?? [], clock - t0]); got.down = (got.down ?? true) && !o.sink && !o.jump && !o.rot; return takes(o); };
  strike.claim = claim;
  ability(me.design.fight.ultra).ultra(g, foes, strike, slips)
    .then(() => { over = true; }, e => { over = true; if (!(e instanceof Cancelled)) rejected.push(e); });
  const frame = async (ms = 16) => {
    clock += ms;
    for (const t of timers.filter(t => t.at <= clock)) { timers = timers.filter(o => o !== t); t.cb(); }
    const now = frames; frames = [];
    for (const cb of now) cb(clock);
    await setImmediate();
    for (const c of cast) { morph(c, clock); if (!got.ms) skinEffects(c, clock); }   // (once it's over, the flames of his crown don't count)
    if (off && !got.ms && clock - t0 >= cut) { got.ms = clock - t0; cast.splice(cast.indexOf(me), 1); me.gen++; clearProps(me); }
    moved(clock - t0, got);
    painted = area = pillar = 0; smoke = []; dark = [];
    drawStage(clock); for (const c of cast) drawCompanion(c, clock); drawStageFront(clock); fx.draw(clock);
    assert.equal(env.ctx.kept.length, 0, 'the canvas is given back as it was');
    got.most = Math.max(got.most, painted);
    each(clock - t0, got);
  };
  try {
    while (!over && !got.ms && clock - t0 < Math.min(off ? Infinity : cut, 20000)) await frame();
    got.ms ??= clock - t0;
    if (cut < Infinity && !off) me.gen++;                              // (somebody picks him up: the next frame ends it)
    await frame();
    assert.ok(over, 'it has come to an end');
    got.cut = states();
    got.left = [...props].map(({ kind }) => kind);             // what is left at once,
    for (let k = 0; k < 66; k++) await frame(60);              // and after four seconds
    got.later = [...props].map(({ kind }) => kind);
    got.effects = fx.count();
    return got;
  } finally { process.off('unhandledRejection', lost); Math.random = random; useClock(null); }
}
const OWN = ['handfrombelow', 'souls'], SHUTS_AT = 5090;                // (when the fist shuts, in ms)
const theScene = () => [...props].find(({ kind }) => kind === 'handfrombelow'), sitters = () => [...props].findLast(({ kind }) => kind === 'souls')?.souls;
// He stands as he stood, and so do they (what the light of a look is made of aside).
function asBefore({ me, was, before, states }, said) {
  assert.ok(cast.includes(me), said);
  assert.deepEqual({ x: me.x, y: me.y, rot: me.rot, jump: me.jump, bob: me.bob, moving: !!me.moving, tint: me.tint ?? null, alpha: me.alpha, anchor: me.anchor },
    { x: was.x, y: was.y, rot: 0, jump: 0, bob: 0, moving: false, tint: null, alpha: 1, anchor: was.anchor }, said);
  for (const key of ['armL', 'armR', 'legs', 'eyes', 'grip', 'tail', 'wrist']) assert.deepEqual(me.pose[key] ?? null, was.pose[key] ?? null, `${said}: ${key}`);
  whole(before, states(), said);
}
function whole(before, now, said) {
  now.forEach((state, i) => { const { look, ...rest } = state, { look: its, ...as } = before[i]; assert.deepEqual(rest, as, `${said}: the ${i + 1}. of them`); assert.equal(look, its, `${said}: its own colors`); });
}

test('it is his, and has a name', () => {
  assert.equal(designs.hades.fight.ultra, 'handfrombelow');
  assert.equal(ability('handfrombelow').label, 'Hand from below');
});

for (const screen of SCREENS) for (const place of Object.keys(PLACES)) {
  test(`${screen.W} x ${screen.H}, ${place}: everyone is struck once as the fist shuts, and pulled under, in time, and nothing is left`, async t => {
    for (const targets of [1, 3, 8]) {
      const under = new Set(), early = [], said = `${targets}, ${place}`;
      const got = await play({ screen, place, targets, each: (ms, { foes, struck }) => foes.forEach(o => { if (o.sink && !struck.has(o)) early.push(ms); if (o.sink >= 1) under.add(o); }) }), times = [...got.struck.values()];
      assert.deepEqual(got.errors, [], said);
      assert.equal(times.length, targets, said);
      assert.ok(times.every(t => t.length === 1), `${said}: each once`);
      assert.deepEqual([under.size, early.length, got.down], [targets, 0, true], `${said}: every one was under the ground, and stood on it until it was struck`);
      const first = Math.min(...times.flat()), last = Math.max(...times.flat());
      assert.ok(got.ms >= 7000 && got.ms <= 11000, `${said}: ${got.ms} ms`);
      assert.ok(first > SHUTS_AT - 20 && last < SHUTS_AT + 140 && last === first, `${said}: from ${first} to ${last} of ${got.ms}`);
      assert.deepEqual([got.left.filter(kind => OWN.includes(kind)), got.later, got.effects], [[], [], 0], said);
      asBefore(got, said);
      t.diagnostic(`${said}: struck after ${first} of ${got.ms} ms, at most ${got.most} squares and pictures in a frame`);
    }
  });
}

test('nobody to hit, in every outfit, and in a rage: it goes through all the same', async () => {
  for (const options of [{ targets: 0 }, { evil: true }, ...Object.keys(designs.hades.skins).map(skin => ({ skin }))]) {
    const got = await play({ screen: SCREENS[0], ...options });
    assert.deepEqual([got.errors, got.later, got.struck.size], [[], [], options.targets ?? 1], JSON.stringify(options));
  }
});

for (const part of [0, 1, 2, 3]) test(`cut off at forty moments, it leaves nothing, and everybody is above the ground (${part + 1} of 4)`, async () => {
  for (let k = part; k < 40; k += 4) {
    const cut = 30 + k * 250, place = Object.keys(PLACES)[k % 8], got = await play({ screen: SCREENS[Math.floor(k / 4) % 2], place, targets: [1, 3, 8][k % 3], cut }), said = `after ${cut} ms, ${place}`;
    assert.deepEqual(got.errors, [], said);
    assert.ok([...got.struck.values()].every(t => t.length === 1), said);
    assert.ok(got.cut.every(o => !o.sink && o.alpha === 1), `${said}: nobody stays down there`);
    assert.deepEqual([got.left.filter(kind => OWN.includes(kind)), got.later, got.effects], [[], [], 0], said);
    asBefore(got, said);
  }
});

test('one that something else has begun for in the middle of it is let go of at once', async () => {
  for (const at of [4600, 5600, 6600, 8000]) {
    let taken = false;
    const got = await play({ screen: SCREENS[1], targets: 3, each: (ms, { foes: [o] }) => { if (ms > at && !taken) { taken = true; o.gen = (o.gen ?? 0) + 1; o.sink = 0; o.jump = 0; } else if (taken) assert.ok(!o.sink && !o.jump, `after ${ms} ms: ${o.sink} under, ${o.jump} up`); } });
    assert.deepEqual([got.errors, got.struck.size], [[], 3], `${at}`);
  }
});

// (At every sixteenth of a second and a bit, and in every single frame round the moment they are spat out: there a frame is worked out that is never drawn.)
const MOMENTS = [...Array.from({ length: 60 }, (_, k) => 4500 + k * 75), ...Array.from({ length: 48 }, (_, k) => 7400 + k * 16)];
for (const part of [0, 1, 2, 3]) test(`he is taken off the screen, his things gone at once: whoever was under stands there whole, in its own color, at its place (${part + 1} of 4)`, async () => {
  for (let k = part; k < MOMENTS.length; k += 4) {
    const cut = MOMENTS[k], said = `after ${cut} ms`, seen = [], got = await play({ screen: SCREENS[Math.floor(k / 4) % 2], targets: 3, cut, off: true, each: (ms, { ms: over, states }) => { if (over && ms > over + 40) seen.push(states()); } });
    assert.deepEqual([got.errors, got.left.filter(kind => OWN.includes(kind)), got.later], [[], [], []], said);
    // (Three frames later nobody is under the ground, dark, pale or turned any more. One that was up in the air is on its way down.)
    seen[0].forEach((o, i) => { assert.deepEqual([o.sink, o.tint, o.rot, o.jump, o.alpha, o.x], [0, null, 0, 0, 1, got.before[i].x], `${said}: the ${i + 1}. of them`); assert.equal(o.look, got.before[i].look, `${said}: its own colors`); });
    whole(got.before, got.states(), said);
  }
});

// Everybody there is, eight at a time, and while the ground is shut each in all it can have on, one after the other.
const SHUT = [6400, 7400], everybody = Array.from({ length: Math.ceil(ids.length / 8) }, (_, i) => ids.slice(i * 8, i * 8 + 8));
for (const part of [0, 1, 2, 3]) test(`while the ground is shut there is nothing to be seen of anybody, whatever it has on, nor of what flies off it (${part + 1} of 4)`, async t => {
  let tried = 0;
  for (const them of everybody.filter((_, i) => i % 4 === part)) {
    const wears = them.map(id => { const looks = skinsFor(designs[id]).map(skin => lookFor(designs[id], typeof skin === 'string' ? skin : skin.id ?? skin.key)); return [...Object.keys(OUTFITS.head).flatMap(head => Object.keys(wardrobe(designs[id], 'body')).map(body => ({ outfit: { head, body } }))), ...looks.map(look => ({ look }))]; });
    let own = null;
    await play({ screen: SCREENS[tried % 2], them, moved: (ms, { foes }) => {
      if (ms < SHUT[0]) return;
      own ??= foes.map(({ look, outfit }) => ({ look, outfit }));
      if (ms > SHUT[1]) { foes.forEach((o, i) => Object.assign(o, own[i])); return; }
      const ground = env.H - 6, scene = [...props].find(({ kind }) => kind === 'handfrombelow');
      for (let n = Math.floor((ms - SHUT[0]) / 16); n < Math.max(...wears.map(w => w.length)); n += 60) foes.forEach((o, i) => {
        const has = wears[i][n];
        if (!has) return;
        Object.assign(o, own[i], has);
        for (const v of scene.victims) if (v.foe === o) v.show(clock);
        fx.clear(); top = Infinity;
        drawCompanion(o, clock);
        for (let k = 0; k < 3; k++) { skinEffects(o, clock + k * 900); fx.draw(clock); }
        for (const prop of props) if (prop.owner === o) { prop.draw?.(clock); prop.drawFront?.(clock); }
        tried++;
        assert.ok(top >= ground, `${them[i]} in ${JSON.stringify(has.outfit ?? has.look.key ?? n)}: ${Math.round((ground - top) / o.s)} rows over the ground`);
        fx.clear(); Object.assign(o, own[i]);
      });
    } });
  }
  assert.ok(tried > 1000, `${tried}`);
  t.diagnostic(`${tried} tried`);
});

const ownLook = ({ look }) => { while (look.laid) look = look.laid.under; return look; };
test('for one that has gone, or does something else, the ground does not open again: no smoke, and no soul', async () => {
  const goes = { 'taken off': o => { cast.splice(cast.indexOf(o), 1); o.gen++; }, 'something else': o => { o.gen++; } };
  for (const [how, go] of Object.entries(goes)) for (const at of [6000, 7000, 7700, 8000, 8900, 9500]) {
    let left = null, burps = 0, others = 0;
    const said = `${how} after ${at} ms`, got = await play({ screen: SCREENS[1], targets: 3, moved: (ms, { foes }) => { if (ms >= at && left === null) { left = ms; go(foes[1]); } }, each: (ms, { foes, ms: over }) => {
      if (left === null || over) return;
      const scene = [...props].find(({ kind }) => kind === 'handfrombelow'), sitters = [...props].findLast(({ kind }) => kind === 'souls'), near = o => smoke.filter(x => Math.abs(x - o.x) < 20 * o.s).length;
      if (!sitters) return;                                  // (it's over)
      if (ms > left + 20) assert.equal(sitters.souls[1].alpha, 0, `${said}: a soul of it at ${ms}`);
      if (ms > left + 20 && ms > 7300) assert.ok(scene.holes[1].open === 0, `${said}: open at ${ms}`);
      if (at < 7300) burps += near(foes[1]);
      others += near(foes[0]);
      if (ms > left + 40) assert.deepEqual([foes[1].sink, foes[1].jump, foes[1].tint ?? null, foes[1].look], [0, 0, null, ownLook(foes[1])], `${said}: it is itself at ${ms}`);
    } });
    assert.deepEqual([got.errors, got.struck.size, burps], [[], 3, 0], said);
    if (at < 7300) assert.ok(others > 0, `${said}: the others are spat out all the same`);
  }
});

test('at the edge of the screen, too, the ground opens again right where one comes out', async () => {
  for (const screen of SCREENS) for (const place of ['at the left edge', 'at the right edge', 'from the left']) for (const targets of [1, 8]) {
    let looked = 0;
    await play({ screen, place, targets, each: (ms, { foes }) => {
      const scene = [...props].find(({ kind }) => kind === 'handfrombelow');
      if (!scene || ms < 7300) return;
      scene.holes.forEach((hole, i) => { if (hole.open > 0 && foes[i].moving) { looked++; assert.ok(Math.abs(hole.x - foes[i].x) < foes[i].s, `${screen.W} ${place}: the gap at ${hole.x}, the ${i + 1}. at ${foes[i].x}`); } });
    } });
    assert.ok(looked > 5 * targets, `${looked}`);
  }
});

test('overlapping fingers upload once per layer and show every painted square just once', async () => {
  const { handPictures } = await import('../engine/abilities/shadowhand.js');
  const ctx = new Canvas().getContext(), saved = { ...env };
  Object.assign(env, SCREENS[1], { ctx });
  try {
    const pics = handPictures(['#FFFFFF', '#33FFCC', '#228866', '#116644', '#003322'], 8);
    const drawn = new Uint8Array(pics.cols * pics.rows);
    let layer;
    ctx.drawImage = (image, x, y, w, h) => {
      layer = image.getContext();
      for (let r = y; r < y + h; r++) for (let c = x; c < x + w; c++) drawn[r * pics.cols + c]++;
    };
    pics.begin();
    pics.hand({ x: 900, y: 820, k: 1, closed: [0.6, 0.7, 0.8, 0.9, 0.5], ahead: true, ground: 1074 });
    for (const x of [20, 750, 920, 980, 1010, 1320, 1890]) pics.finger({ x, y: 1074, k: 1, side: 1, long: 66, closed: 0.7, ground: 1074, ahead: true });
    pics.done();
    for (const [i, show] of [pics.behind, pics.ahead].entries()) {
      drawn.fill(0);
      layer = null;
      show();
      assert.equal(layer?.uploads, 1);
      assert.ok(pics.seen()[i].every((pixel, j) => !pixel || drawn[j] === 1));
    }
  } finally { Object.assign(env, saved); }
});

test('with eight targets the fingers fit their share of the ground while the hand still rises to full height', async () => {
  for (const screen of SCREENS) {
    let seen = false;
    const got = await play({ screen, targets: 8, each(ms) {
      if (seen || ms < 4400) return;
      const scene = [...props].find(p => p.kind === 'handfrombelow');
      const [hand, ...fingers] = scene.holes;
      assert.ok(scene.size(hand) * 120 > 0.9 * screen.H);
      for (const finger of fingers) {
        assert.ok(scene.size(finger) >= screen.S);
        assert.ok(42 * scene.size(finger) <= Math.max(42 * screen.S, screen.W / 8) + 0.01);
      }
      seen = true;
    } });
    assert.deepEqual([got.errors, seen], [[], true]);
  }
});

test('a window moved after the tap takes the closing hand with it', async () => {
  const screen = SCREENS[0];
  let shifted = false, closed = false;
  const got = await play({ screen, place: 'high above', targets: 2, moved(ms, { top, foes: [o] }) {
    if (!shifted && ms > 1900) {
      shifted = true;
      o.y = top.y = screen.H * 0.6;
      refreshWorld();
    }
  }, each(ms, { foes: [o] }) {
    const scene = [...props].find(p => p.kind === 'handfrombelow');
    if (!scene) return;
    const [back, front] = scene.seen();
    if (ms < 1000) assert.ok(!back.some(Boolean) && !front.some(Boolean));
    if (!scene.holes[0].limb?.closed.every(c => c >= 0.9)) return;
    const { cols, u } = scene;
    closed ||= front.some((pixel, i) => pixel && Math.abs(i % cols * u - o.x) < 10 * u && Math.floor(i / cols) * u > o.y - 10 * u);
  } });
  assert.deepEqual([got.errors, shifted, closed], [[], true, true]);
});

test('its pictures are put on the screen only as far as there is something on them', async t => {
  for (const { W, H, S } of SCREENS) for (const targets of [1, 8]) {
    let most = 0;
    await play({ screen: { W, H, S }, targets, each: () => { most = Math.max(most, area / (W * H)); } });
    t.diagnostic(`${W} x ${H}, ${targets}: ${most.toFixed(2)} of the screen at most`);
    assert.ok(most < (targets > 1 ? 0.45 : 0.3), `${targets}: ${most} times the screen`);
  }
});

test('the hand is drawn in fine squares: 8 pixels on a screen 1080 high, 11 on one of 1440', async () => {
  for (const [H, size] of [[900, 7], [1080, 8], [1440, 11]]) {
    let u;
    await play({ screen: { W: H * 16 / 9, H, S: 4 }, cut: 60, each: () => { u ??= [...props].find(({ kind }) => kind === 'handfrombelow').u; } });
    assert.equal(u, size, `${H}`);
  }
});

// How much of the screen the hand is, from its pictures, one dot a square.
test('the hand is as high as the screen, for somebody on a window, too, comes only out of the ground, and is never all over the screen', async () => {
  for (const screen of SCREENS) for (const place of ['from the left', 'high above']) {
    let highest = 0, widest = 0, low = 0;
    darkest = 0;
    const got = await play({ screen, place, each: () => {
      const scene = [...props].find(({ kind }) => kind === 'handfrombelow');
      if (!scene) return;
      const [back, front] = scene.seen(), { cols } = scene;
      let n = 0;
      for (let i = 0; i < back.length; i++) if (back[i] || front[i]) { n++; const y = Math.floor(i / cols) * scene.u; highest = Math.max(highest, screen.H - y); low = Math.max(low, y + scene.u - scene.holes[0].y); }
      widest = Math.max(widest, n / back.length);
    } });
    assert.deepEqual(got.errors, []);
    assert.ok(highest > 0.93 * screen.H, `${place}: ${highest} of ${screen.H} high`);
    assert.ok(darkest > 0.2 && darkest < 0.334, `${place}: ${darkest} dark`);
    assert.ok(low <= 0, `${place}: ${low} pixels of it under the ground`);
    assert.ok(widest > (place === 'high above' ? 0.025 : 0.05) && widest < 0.4, `${place}: ${widest} of the screen`);
  }
});

test('the dark comes up over nearly all of the screen, in even steps, so that somebody on a high window stands in it', async () => {
  for (const screen of SCREENS) {
    let full = [];
    const most = steps => Math.max(0, ...steps.map(d => d.a));
    await play({ screen, place: 'high above', each: () => { if (most(dark) > most(full)) full = dark; } });
    const rows = full.toSorted((a, b) => b.y - a.y);
    assert.ok(rows.length >= 12, `${rows.length} steps`);
    assert.ok(Math.abs(rows.at(-1).y - 0.08 * screen.H) < 2, `up to ${rows.at(-1).y} of ${screen.H}`);
    rows.forEach((d, i) => { if (i) assert.ok(Math.abs(d.y + d.h - rows[i - 1].y) < 1.01 && d.a < rows[i - 1].a, `the ${i + 1}. step`); });
    assert.ok(rows.find(d => d.y <= 0.2 * screen.H && d.y + d.h > 0.2 * screen.H)?.a > 0.01, 'dark at the height of the window');
  }
});

test('what a frame costs, beside the storm of Ares', async t => {
  for (const screen of SCREENS) for (const targets of [1, 8]) {
    const mine = await play({ screen, targets }), his = await play({ who: 'ares', screen, targets });
    t.diagnostic(`${screen.W} x ${screen.H}, ${targets}: ${mine.most} squares and pictures at the worst moment, Ares ${his.most}; ${mine.ms} ms, Ares ${his.ms}`);
    assert.ok(mine.most < 3000 && mine.most < his.most * 1.2, `${mine.most} in a frame, Ares ${his.most}`);
  }
});

test('the hand closes where the other god stood, even at the edge, then sinks empty', async () => {
  for (const place of ['at the left edge', 'at the right edge']) {
    let spot, closed = false, opens = false;
    const got = await play({ screen: SCREENS[0], place, slips(o, ms) {
      assert.ok(!spot && !o.tint && !o.rot && !o.sink);
      assert.ok(ms >= 420 && ms <= 460);
      spot = { x: o.x, y: o.y, blow: clock + ms };
      Object.assign(o, { x: 380, y: 120, anchor: null, moving: true, rot: 0.3 });
      return spot;
    }, each(ms, { foes: [o] }) {
      if (!spot) return;
      assert.deepEqual([o.x, o.y, o.rot, o.sink, o.tint ?? null], [380, 120, 0.3, 0, null]);
      const hand = [...props].find(p => p.kind === 'handfrombelow')?.holes[0].limb;
      if (!hand) return;
      assert.equal(hand.x, spot.x);
      if (hand.closed.every(c => c >= 0.94)) {
        if (!closed) assert.ok(Math.abs(clock - spot.blow) < 40);
        closed = true;
      }
      opens ||= closed && hand.closed.every(c => c < 0.3);
    } });
    assert.deepEqual([got.errors, closed, opens, got.struck.size, got.left, got.effects], [[], true, true, 0, [], 0]);
  }
});

for (const size of [...SCREENS, { W: 2560, H: 1440, S: 5 }]) test(`on windows the closing fingers miss the whole leap, even on a shared ledge at ${size.W} by ${size.H}`, async () => {
  const hand = ability('handfrombelow'), kit = {
    span(o, ledge) {
      const g = ledge.geom(), half = Math.max(...spanOf(o).map(Math.abs)) * o.s;
      return { lo: g.x1 + half, hi: g.x2 - half, g };
    },
    crowded: () => false, face: (o, by) => { o.pose.eyes = by.x < o.x ? 'left' : 'right'; },
    drop: () => assert.fail('lost the ledge'),
  };
  const crossed = [], out = [];
  for (const level of [0.12, 0.4, 0.6, 0.88, 0.98]) for (const high of ['up', 'both']) for (const side of [-1, 1]) {
    const screen = level === 0.12 && size.W === 760 ? { ...size, S: 2 } : size;
    const place = [0.5 - side * 0.38, 0.5, high, level];
    let by, gone, seen = 0, contact = false;
    const got = await play({ screen, place, them: ['zeus'], moved(ms, { me }) { by = me; }, slips(o, ms) {
      const here = { x: o.x, y: o.y }, way = findWay(o, by, here, hand.clear(by, o), kit);
      assert.ok(way, String(place));
      gone = getAway(startRun(o), by, here, way, ms, kit);
      return here;
    }, each(ms, { foes: [o] }) {
      const scene = [...props].find(p => p.kind === 'handfrombelow');
      if (!gone || !scene) return;
      const [, front] = scene.seen(), { cols, u } = scene, { l, t, r, b } = o.bbox;
      if (t < -2) out.push({ place, ms, t });
      if (!front.some(Boolean)) return;
      seen++;
      for (let y = Math.max(0, Math.floor(t / u)); y < b / u; y++) for (let x = Math.floor(l / u); x < r / u; x++) {
        if (front[y * cols + x] && !contact) { crossed.push({ place, ms, x, y }); contact = true; }
      }
    } });
    await gone;
    assert.deepEqual([got.errors, got.struck.size], [[], 0], String(place));
    assert.ok(seen > 10 && got.foes[0].anchor && side * (got.foes[0].x - screen.W / 2) > 0, String(place));
  }
  assert.deepEqual(crossed, []);
  assert.deepEqual(out, [], 'nobody leaps out over the top of the screen');
});

test('near the top of the screen the way out of it is low over the ground, but not through him', () => {
  const hand = ability('handfrombelow'), S = 4;
  Object.assign(env, { S, W: 1920, H: 1080 });
  const at = (x, y) => ({ x, y, s: S, shape: { bh: 9, leg: 2 } }), low = (me, foe) => hand.clear(me, foe).map(way => [way.side, !!way.low]);
  assert.deepEqual(low(at(400, 1074), at(1200, 150)), [[1, true], [-1, true]], 'he is far below');
  assert.deepEqual(low(at(400, 150), at(1200, 150)), [[1, true], [-1, true]], 'there is room in front of him');
  assert.deepEqual(low(at(900, 150), at(1200, 150)), [[1, true], [-1, false]], 'only behind him');
  assert.deepEqual(low(at(1200, 150), at(900, 150)), [[-1, true], [1, false]], 'and the other way round');
  assert.deepEqual(low(at(400, 1074), at(1200, 600)), [[1, false], [-1, false]], 'far enough down for a leap');
});

test('the hand claims each before touching it, and takes nobody off its feet before the blow', async () => {
  for (const evil of [false, true]) {
    const claimed = new Set(), lifted = new Set(), hidden = new Set(), shades = new Set();
    const got = await play({ screen: SCREENS[0], targets: 3, evil, claim(o) {
      assert.ok(!o.sink && !o.tint && !o.moving && !claimed.has(o));
      claimed.add(o);
    }, each(ms, { foes, before, struck }) {
      foes.forEach((o, i) => {
        if (o.sink > 1) hidden.add(o);
        if (o.tint) {
          const color = o.tint('#FFFFFF88');
          assert.equal(color, o.tint('#FFFFFF') + '88');
          shades.add(color);
        }
        if (o.y < before[i].y - 10) {
          assert.ok(!o.anchor && o.moving && !o.jump);
          lifted.add(o);
        }
        if (o.sink || o.moving) assert.ok(claimed.has(o) && struck.has(o));
      });
    } });
    assert.deepEqual([got.errors, claimed.size, lifted.size, hidden.size, got.struck.size], [[], 3, 3, 3, 3]);
    assert.ok(shades.size >= 8, 'the shadow deepens as the fingers spread');
  }
});

test('the grab is the blow: light up to the top of the screen, a ring, cracks and sparks as the fist shuts, and not before somebody is struck', async () => {
  const { hooks } = await import('../engine/hooks.js'), behind = hooks.effectBehind;
  for (const screen of SCREENS) for (const targets of [1, 3]) {
    const seen = {};
    let blow = 0, fist = null, light = 0, bits = [], flown = [], sparks = null;
    // (What flies off in one frame. The dust and rubble of the blow start right at the ground, his sparks anywhere up to the height of the fist.)
    hooks.effectBehind = (x, y, owner) => { bits.push({ x, y }); return behind?.(x, y, owner); };
    const got = await play({ screen, targets, moved: () => { flown = bits; bits = []; }, each(ms, { me, struck }) {
      const scene = theScene();
      if (!scene) return;
      const kinds = [...props].map(p => p.kind), flares = scene.holes.filter(h => Number.isFinite(h.flare)).length;
      if (!struck.size) { assert.deepEqual([flares, kinds.includes('cracks'), kinds.includes('shockwave'), pillar < 0.5 * screen.H], [0, false, false, true], `at ${ms}`); return; }
      blow ||= ms;
      sparks ??= scene.holes.map(h => flown.filter(({ x, y }) => y < h.y - 3 * me.s && Math.abs(x - h.x) <= 18 * scene.size(h) * (h.hand ? 1 : 0.4)).length);
      if (ms > blow + 200) return;
      Object.assign(seen, { flares: Math.max(seen.flares ?? 0, flares), cracks: Math.max(seen.cracks ?? 0, kinds.filter(k => k === 'cracks').length), rings: Math.max(seen.rings ?? 0, kinds.filter(k => k === 'shockwave').length) });
      fist ??= scene.holes[0].limb.closed.every(c => c >= 0.94);
      light = Math.max(light, pillar);
    } }).finally(() => { hooks.effectBehind = behind; });
    assert.deepEqual(got.errors, []);
    assert.ok(sparks.length === targets && sparks.every((n, i) => n >= (i ? 2 : 12)), `sparks: ${sparks}`);
    assert.deepEqual([seen.flares, seen.cracks, fist], [targets, targets, true], 'all of it in the moment the fist is shut');
    assert.ok(seen.rings >= targets && light > 0.95 * screen.H, `${seen.rings} rings, light ${light} high`);
  }
});

test('whoever the fist does not get stands there untouched, in its own color, while it opens again and sinks, even beside a hit', async () => {
  // (The first is the hand's, the second a finger's. `only`: nobody else is there, or everybody is refused: then it is over with that.)
  for (const [them, saved] of [[['aphrodite'], [0]], [['aphrodite', 'clawd'], [0]], [['terminal', 'aphrodite'], [1]], [['aphrodite', 'clawd', 'duck'], [0, 1, 2]]]) for (const screen of SCREENS) {
    const said = `${them}, ${screen.W}`, limbs = new Map(saved.map(i => [i, []])), none = saved.length === them.length;
    let blow = 0, hit = false, last = 0;
    const got = await play({ screen, them, takes: o => !saved.includes(them.indexOf(o.design.id)), each(ms, { foes, struck, before, ms: over }) {
      const scene = theScene();
      if (!scene || over || !struck.size) return;
      blow ||= ms;
      last = ms;
      const souls = sitters();
      foes.forEach((o, i) => {
        const hole = scene.holes[i];
        if (!saved.includes(i)) { hit ||= Number.isFinite(hole.flare) && o.sink > 1; return; }
        const { x, y, sink, tint, rot, jump, moving, look } = before[i];
        assert.deepEqual([o.x, o.y, o.sink, o.tint ?? null, o.rot, o.jump, !!o.moving, o.look, o.pose.armL, o.pose.armR], [x, y, sink, tint, rot, jump, moving, look, 'side', 'side'], `${said}: at ${ms}`);
        assert.ok(o.anchor && !Number.isFinite(hole.flare) && !souls[i].alpha, `${said}: at ${ms}`);
        if (hole.limb) limbs.get(i).push({ closed: [hole.limb.closed].flat()[0], y: hole.limb.y, light: hole.light, open: hole.open });
      });
      if (none) assert.ok(![...props].some(p => p.kind === 'cracks') && !smoke.length, `${said}: at ${ms}`);
    } });
    assert.deepEqual([got.errors, got.struck.size, hit], [[], them.length, !none], said);
    for (const [i, all] of limbs) {
      const a = all[0], z = all.findLast(l => l.open > 0);
      assert.ok(a.closed > 0.9 && all.some(l => l.closed < 0.2) && z.y > a.y + 0.1 * screen.H, `${said}: it lets go and sinks`);
      assert.ok(z.light < 0.1 && z.open < 0.2, `${said}: and the light goes out with it`);
      all.forEach((l, k) => { if (k) assert.ok(all[k - 1].light - l.light < 0.07 && all[k - 1].open - l.open < 0.1, `${said}: little by little, the ${i + 1}.`); });
    }
    if (none) assert.ok(last - blow < 900 && got.ms < blow + 900, `${said}: over ${got.ms - blow} ms after that`);
  }
});

test('whoever it does not get does not start at the blows beside it, and keeps the pose it has by then', async () => {
  const { hooks } = await import('../engine/hooks.js'), behind = hooks.effectBehind;
  for (const screen of SCREENS) {
    let saved = null, seen = 0, marks = 0;
    // (The mark over its head is right above it, and nobody's own. The rest of the blow is his.)
    hooks.effectBehind = (x, y, owner) => { if (saved && !owner && x === saved.x) marks++; return behind?.(x, y, owner); };
    try {
      const got = await play({ screen, them: ['terminal', 'aphrodite', 'duck'], takes(o) {
        if (o.design.id !== 'aphrodite') return true;
        saved = o;
        o.gen++;
        Object.assign(o.pose, { eyes: 'left', armL: 'up' });
        return false;
      }, each(ms, { ms: over }) {
        if (!saved || over) return;
        seen++;
        assert.deepEqual([saved.pose.eyes, saved.pose.armL, saved.held, !!saved.anchor], ['left', 'up', false, true], `${screen.W}: at ${ms}`);
      } });
      assert.deepEqual([got.errors, got.struck.size, marks], [[], 3, 0], `${screen.W}: no mark over its head`);
      assert.ok(seen > 200, `${seen}`);                                    // (over the landings of the others, too)
    } finally { hooks.effectBehind = behind; }
  }
});

test('the ground burps and spits everybody out: grey, head over heels, a small soul on its head, and its color comes back from below once it has landed', async () => {
  const grey = color => { const [r, g, b] = [1, 3, 5].map(i => parseInt(color.slice(i, i + 2), 16)); return Math.max(r, g, b) - Math.min(r, g, b) < 24; };
  for (const screen of SCREENS) for (const them of [['bit'], ['bit', 'clawd', 'duck']]) {
    const seen = them.map(() => ({ turns: [], high: 0, soul: 0, burp: 0, back: [] }));
    let marks = 0;
    const got = await play({ screen, them, each(ms, { foes, before }) {
      if (ms < 6500 || !theScene()) return;
      const souls = sitters();
      foes.forEach((o, i) => {
        const s = seen[i], { look } = o, top = look.color('@main', 0, -(o.shape.bh + o.shape.leg) + 1, clock), feet = look.color('@main', 0, -1, clock);
        if (smoke.some(x => Math.abs(x - o.x) < 5 * o.s)) s.burp ||= ms;
        if (o.moving && !o.sink) {
          s.out ??= ms;
          assert.ok(look !== before[i].look && grey(top) && grey(feet), `${i} at ${ms}: ${top} and ${feet}`);
          assert.deepEqual([o.rotAround, o.jump, o.pose.eyes], ['center', 0, 'closed']);
          s.turns.push(Math.abs(o.rot));
          s.high = Math.max(s.high, (before[i].y - o.y) / o.s);
          s.soul = Math.max(s.soul, souls[i].alpha);
        } else if (s.out && look !== before[i].look) {
          s.landed ??= ms;
          assert.equal(o.rot, 0);
          s.back.push([!grey(feet), !grey(top)]);
        }
      });
      if (ms > 7700) marks = Math.max(marks, [...props].filter(p => p.kind === 'cracks').length);
    } });
    assert.deepEqual(got.errors, []);
    seen.forEach((s, i) => {
      const said = `${screen.W}, ${them[i]} of ${them.length}`;
      assert.ok(s.turns.length > 30 && s.turns.at(-1) > 1.8 * Math.PI && s.turns.every((r, k) => !k || r > s.turns[k - 1]), `${said}: once round, ${s.turns.at(-1)}`);
      assert.ok(s.high > 20 && s.high < 31 && s.soul === 1 && Math.abs(s.burp - s.out) < 40, `${said}: ${s.high} high, ${JSON.stringify([s.soul, s.burp, s.out])}`);
      const first = s.back.findIndex(([feet]) => feet), last = s.back.findIndex(([, top]) => top);
      assert.ok(first >= 0 && last > first + 20 && !s.back[0].some(Boolean), `${said}: its feet first, after ${first} frames, its head after ${last}`);
    });
    assert.equal(marks, them.length, 'the ground cracks where each lands');
  }
});

test('the first one to land can leave while the others are still in the air', async () => {
  let left = false, seen = 0;
  const got = await play({ screen: SCREENS[0], place: 'high above', targets: 8, moved(ms, { foes: [o], top }) {
    if (!left && ms > 7700 && o.anchor) {
      left = true;
      o.gen++; o.pose.eyes = 'left'; o.x -= 200;
      top.y += 120;
      refreshWorld();
    }
  }, each(ms, { foes, before }) {
    const [o] = foes;
    if (left && foes.some(f => f.moving)) {
      seen++;
      assert.equal(o.look, before[0].look);
      assert.equal(o.pose.eyes, 'left');
      assert.equal(sitters()[0].alpha, 0);
    }
  } });
  assert.deepEqual(got.errors, []);
  assert.ok(seen > 10);
});

test('a window that is moved takes whoever is under it, or on the way out of it, along with the gap; from one that is closed everybody is let go at once', async () => {
  const screen = SCREENS[1];
  for (const at of [5400, 6800, 7750, 8000]) for (const how of ['moved', 'closed']) {
    const said = `${how} after ${at} ms`;
    let done = 0, seen = 0;
    const got = await play({ screen, place: [0.3, 0.7, 'up', 0.4], them: ['bit'], moved(ms, { top }) {
      if (done || ms < at) return;
      done = ms;
      if (how === 'moved') { top.x1 += 20; top.x2 += 20; top.y += 90; } else top.gone = true;
      refreshWorld();
    }, each(ms, { foes: [o], before: [b], top }) {
      const hole = theScene()?.holes[0];
      if (!done || !hole) return;
      seen++;
      if (how === 'closed') { assert.deepEqual([o.sink, o.rot, o.tint ?? null, o.look, sitters()[0].alpha, o.anchor, o.moving], [0, 0, null, b.look, 0, null, false], `${said}: at ${ms}`); return; }
      assert.ok(Math.abs(o.x - b.x - 20) < 1 && o.y <= top.y + 0.01 && o.y > top.y - 32 * o.s, `${said}: at ${o.x}, ${o.y}`);
      if (hole.open > 0) assert.ok(Math.abs(hole.x - o.x) < o.s && Math.abs(hole.y - top.y) < 1, `${said}: the gap at ${hole.x}, ${hole.y}`);
    } });
    assert.deepEqual([got.errors, got.foes[0].sink, got.foes[0].rot], [[], 0, 0], said);
    assert.ok(seen > (how === 'moved' ? 20 : 10), said);                   // (with nobody left to land it is soon over)
    if (how === 'closed') assert.equal(got.foes[0].anchor, null, `${said}: it does not stand on a window that has gone`);
    if (how === 'moved') assert.ok(got.foes[0].anchor && !got.foes[0].moving && Math.abs(got.foes[0].y - got.top.y) < 0.01, said);
  }
});

test('the first frame back on a ledge uses the window at the body, even if the last box was below the screen', async () => {
  const { drawnIn } = await import('../engine/cover.js');
  let under = false, back = false;
  const got = await play({ screen: SCREENS[1], place: 'high above', moved(ms, { foes: [o] }) {
    if (o.sink > 1 && o.bbox?.t > env.H) under = true;
    if (under && !o.sink && !back) {
      back = true;
      const box = drawnIn(o)();
      assert.ok(box.t < o.y && box.b >= o.y, 'the clipping box includes the ledge');
    }
  } });
  assert.deepEqual([got.errors, under, back], [[], true, true]);
});

test('in a friendly or evil duel whoever was struck goes down only once the ground has given it back', async () => {
  const { scene } = await import('./lib/ultra-bystanders.mjs');
  cast.length = 0;                                         // (whoever played above isn't one of the runtime's)
  for (const evil of [false, true]) {
    await scene('hades', async ({ world, D, B, C, E }) => {
      assert.equal(D.friendly, !evil);
      const hand = D.ultra, hidden = new Set(), lifted = new Set(), back = new Set(), down = new Set();
      let sat = false, popped = false;
      await world.until(() => {
        for (const o of [B, C, E]) {
          // (Its opponent in a friendly duel only sits down. Everybody else pops.)
          if (back.has(o)) { if (o === B && !evil ? o.pose.sit : o.alpha < 0.5) down.add(o); continue; }
          if (o.sink > 1) hidden.add(o);
          if (hidden.has(o)) {
            assert.ok(hand.struck.has(o));
            if (o.anchor) { back.add(o); continue; }
            lifted.add(o);
            assert.ok(!o.pose.sit && !o.jump && o.alpha >= 0.5);
            assert.ok(o !== B || !D.f.get(B).down);
            if (o === B) assert.equal(!!B.evil, evil);
          }
        }
        sat ||= !!D.f.get(B).down;
        popped ||= B.alpha < 0.5;
        return !hand.on && (sat || popped);
      }, 20000);
      assert.deepEqual([hidden.size, lifted.size, hand.struck.size, sat, popped], [3, 3, 3, !evil, evil]);
      assert.deepEqual([B, C, E].map(o => down.has(o)), [true, true, true], 'its opponent and both who only watched');
      assert.deepEqual(world.errors.map(String), []);
    }, { prepare({ runtime, B }) {
      if (!evil) return;
      // At rest the runtime ends evil spells on the next frame.
      runtime.setOptions({ alive: true });
      B.evil = { until: Infinity, chased: new Set() };
    } });
  }
});

test('his foe is in the shadow of the hand for a second before the grab, he stands there calmly meanwhile, and the fist stands for a moment before it sinks', async () => {
  const wrists = [], arms = new Set();
  let shaded = 0, up = 0, blow = 0;
  const got = await play({ screen: SCREENS[1], each(ms, { me, foes: [o], struck }) {
    if (struck.size) blow ||= ms;
    if (o.tint) shaded ||= ms;
    if (o.pose.armL === 'up') up ||= ms;
    if (ms > 700 && ms < SHUTS_AT) arms.add(me.pose.armR);
    if (blow && ms < blow + 400) wrists.push(theScene().holes[0].limb.wrist);
  } });
  assert.deepEqual([got.errors, [...arms]], [[], ['side']]);
  assert.ok(blow - shaded > 900 && blow - shaded < 1100 && blow - up > 400 && blow - up < 620, `${blow}: dark from ${shaded}, looks up at ${up}`);
  assert.ok(wrists.length > 20 && Math.max(...wrists) - Math.min(...wrists) < 2, 'it trembles, and does not sink yet');
});

test('sparks where the light arrives, and dust where the ground shuts', async () => {
  const { hooks } = await import('../engine/hooks.js');
  const at = [], behind = hooks.effectBehind;
  hooks.effectBehind = (...args) => { at.push([clock, args[0]]); return behind?.(...args); };
  let t0 = 0, x = 0;
  try { await play({ screen: SCREENS[1], each: (ms, { foes: [o] }) => { t0 = clock - ms; x = o.x; } }); } finally { hooks.effectBehind = behind; }
  const near = (from, to) => at.filter(([t, q]) => t - t0 >= from && t - t0 <= to && Math.abs(q - x) < 2).length;
  assert.ok(near(1180, 1260) >= 12, `${near(1180, 1260)} as the ground opens`);
  assert.ok(near(6290, 6460) >= 8, `${near(6290, 6460)} as it shuts`);
});

test('on a tall screen the empty fist stays inside the space left by the leap', async () => {
  const { room } = await import('../engine/abilities/miss.js');
  let seen = false;
  await play({ screen: SCREENS[1], slips: o => ({ x: o.x, y: o.y }), each() {
    const scene = [...props].find(p => p.kind === 'handfrombelow'), hole = scene?.holes[0];
    if (!hole?.limb?.closed.every(c => c >= 0.94)) return;
    seen = true;
    const [, front] = scene.seen();
    for (let i = 0; i < front.length; i++) if (front[i]) {
      const x = (i % scene.cols + 0.5) * scene.u;
      assert.ok(Math.abs(x - hole.x) <= room(), 'a finger reached into the landing');
    }
  } });
  assert.ok(seen);
});
