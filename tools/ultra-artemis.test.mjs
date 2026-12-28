// Artemis' last resort, the moon as her bow (engine/abilities/moonbow.js), by itself on a pretend screen: her arrow goes through everyone it is
// for, once, wherever they stand, in the time it may take, she is back where she was, and nothing is left of it, also when it's cut off.
// (In a real duel: tools/fights-ultra.test.mjs.)
//   node --test tools/ultra-artemis.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { setImmediate } from 'node:timers/promises';
import { randomFrom, seedOf } from '../preview/gallery/random.js';

// A canvas that counts what is painted on it: rectangles and pictures. It knows where it is moved to (so the engine
// paints squares of one color beside each other as one rectangle, as it does on a screen).
let painted = 0, darkest = 0;                                          // (and how dark the night is)
class Context {
  constructor(canvas) { Object.assign(this, { canvas, m: [1, 0, 0, 1, 0, 0], kept: [], globalAlpha: 1, bottom: Infinity, stageBottom: 0 }); }
  save() { this.kept.push([this.m, this.globalAlpha, this.bottom]); }
  restore() { assert.ok(this.kept.length, 'restored once too often'); [this.m, this.globalAlpha, this.bottom] = this.kept.pop(); }
  setTransform(...m) { this.m = m; }
  getTransform() { const [a, b, c, d, e, f] = this.m; return { a, b, c, d, e, f }; }
  by(a, b, c, d, e, f) { const [A, B, C, D, E, F] = this.m; this.m = [A * a + C * b, B * a + D * b, A * c + C * d, B * c + D * d, A * e + C * f + E, B * e + D * f + F]; }
  translate(x, y) { this.by(1, 0, 0, 1, x, y); }
  scale(x, y) { this.by(x, 0, 0, y, 0, 0); }
  rotate(t) { this.by(Math.cos(t), Math.sin(t), -Math.sin(t), Math.cos(t), 0, 0); }
  beginPath() { this.pathBottom = -Infinity; }
  rect(x, y, w, h) { this.pathBottom = Math.max(this.pathBottom, this.boxBottom(x, y, w, h)); }
  clip() { this.bottom = Math.min(this.bottom, this.pathBottom); }
  boxBottom(x, y, w, h) {
    const [, b, , d, , f] = this.m;
    return b * x + d * y + f + Math.max(0, b * w) + Math.max(0, d * h);
  }
  fillRect(x, y, w, h) { if (this === env.ctx && this.fillStyle === '#0A0E2A') darkest = Math.max(darkest, this.globalAlpha); this.paint([x, y, w, h]); }
  drawImage(image, x, y, w = image.width, h = image.height) { assert.ok(image.width > 0 && image.height > 0, 'an empty picture'); this.paint([x, y, w, h]); }
  paint(box) {
    assert.ok([...box, ...this.m, this.globalAlpha].every(Number.isFinite), `painted nowhere: ${box}`);
    assert.ok(this.globalAlpha >= 0 && this.globalAlpha <= 1, `alpha ${this.globalAlpha}`);
    if (this === env.ctx) painted++;
    if (this.onStage && this.globalAlpha > 0) this.stageBottom = Math.max(this.stageBottom, Math.min(this.bottom, this.boxBottom(...box)));
  }
  getImageData(x, y, w, h) { return { width: w, height: h, data: new Uint8ClampedArray(w * h * 4) }; }
  putImageData(image) { this.image = image; }
}
for (const name of ['clearRect', 'moveTo', 'lineTo', 'closePath', 'fill', 'stroke', 'strokeRect', 'ellipse', 'arc', 'quadraticCurveTo', 'bezierCurveTo', 'setLineDash', 'fillText']) Context.prototype[name] = () => {};
class Canvas { constructor() { this.width = this.height = 300; this.context = new Context(this); } getContext() { return this.context; } }
let picturesMade = 0;
globalThis.document = { createElement: () => { picturesMade++; return new Canvas(); } };
globalThis.window = { devicePixelRatio: 1 };

const { env, startRun, Cancelled } = await import('../engine/core.js');
const { useClock } = await import('../engine/clock.js');
const { makeCompanion, drawCompanion, morph, snapShape, arrive, cast } = await import('../engine/companion.js');
const { initWorld, discoverLedges, FLOOR } = await import('../engine/world.js');
const { props, clearProps, drawStage, drawStageFront } = await import('../engine/stage.js');
const { skinEffects } = await import('../engine/skins.js');
const { wardrobe } = await import('../engine/outfits.js');
const { ability, loadAbilities, registerDesigns } = await import('../engine/abilities.js');
const { startle } = await import('../engine/abilities/warcry.js');
const fx = await import('../engine/particles.js');

const design = id => JSON.parse(readFileSync(new URL(`../companions/${id}/design.json`, import.meta.url), 'utf8'));
const designs = Object.fromEntries(['artemis', 'ares', 'clawd', 'terminal', 'duck'].map(id => [id, design(id)]));
registerDesigns(designs);
await loadAbilities(designs);

const SCREENS = [{ W: 760, H: 480, S: 3 }, { W: 1920, H: 1080, S: 4 }];
// How they stand: her and the first of them, as parts of the screen's width; `up`: on a window near its top.
const PLACES = { 'from the left': [0.2, 0.75], 'from the right': [0.8, 0.3], 'close by': [0.5, 0.56], 'high above': [0.3, 0.7, 'up'], 'her high above': [0.35, 0.8, 'down'], 'at the left edge': [0.4, 0.02], 'at the right edge': [0.6, 0.98], 'her at the edge': [0.02, 0.1] };
let clock = 0;

// One ultra by `who` on so many, frame by frame until it's over or, with `cut`, until it's cut off after that many ms. What became of it.
async function play({ who = 'artemis', screen: { W, H, S }, place = 'from the left', targets = 1, cut = Infinity, interruption, seed = 'a', evil = false, skin, head, floor = H - 6, topRight = W * 0.98, takes = () => true, slips, each = () => {} }) {
  const [mine, theirs, high] = PLACES[place] ?? place, random = Math.random, rejected = [], lost = e => { rejected.push(e); };
  Math.random = randomFrom(seedOf(`${place}:${targets}:${seed}`));
  process.on('unhandledRejection', lost);
  let frames = [], timers = [];
  clock += 100000;
  useClock({ now: () => clock, frame: cb => { frames.push(cb); }, later: (cb, ms = 0) => { timers.push({ cb, at: clock + ms }); } });
  Object.assign(env, { ctx: new Canvas().getContext(), S, W, H });
  props.clear(); fx.clear();
  const top = { id: 'top', ownerId: 'win', kind: 'edge', x1: W * 0.02, x2: topRight, y: H * 0.2 };
  initWorld({ snapshot: () => ({ viewport: { width: W, height: H }, floor: { y: floor, x1: 0, x2: W }, surfaces: high ? [top] : [], occluders: [] }) });
  const stand = (id, x, up) => {
    const c = makeCompanion(designs[id], S), ledge = up ? discoverLedges().find(l => l.id === 'top') : FLOOR;
    arrive(c, { ledge, dx: x * W - ledge.geom().x1, rest: 'stand' }); snapShape(c);
    return c;
  };
  const me = stand(who, mine, high === 'down');
  if (skin) me.look = (await import('../engine/skins.js')).lookFor(me.design, skin);
  if (head) me.outfit.head = head;
  if (evil) me.evil = { until: Infinity, chased: new Set() };
  const foes = Array.from({ length: targets }, (_, i) => stand(['terminal', 'clawd', 'duck'][i % 3], i ? (0.04 + 0.13 * i) % 0.96 : theirs, high === 'up' && !i));
  cast.splice(0, cast.length, ...foes, me);
  const states = () => foes.map(o => ({ sink: o.sink, jump: o.jump, rot: o.rot, tint: o.tint ?? null, alpha: o.alpha, look: o.look, moving: !!o.moving, x: o.x, y: o.y, eyes: o.pose.eyes, armL: o.pose.armL, armR: o.pose.armR })), before = states();
  const was = { x: me.x, y: me.y, anchor: me.anchor, pose: structuredClone(me.pose), shape: { ...me.shape } };
  const struck = new Map(), t0 = clock, g = startRun(me), got = { me, foes, was, before, states, struck, most: 0, errors: rejected, pictures: [] };
  let counted = picturesMade;
  let over = false;
  ability(me.design.fight.ultra).ultra(g, foes, o => { struck.set(o, [...struck.get(o) ?? [], clock - t0]); got.down = (got.down ?? true) && !o.sink && !o.jump && !o.rot; return takes(o, foes); }, slips)
    .then(() => { over = true; }, e => { over = true; if (!(e instanceof Cancelled)) rejected.push(e); });
  const frame = async (ms = 16) => {
    clock += ms;
    for (const t of timers.filter(t => t.at <= clock)) { timers = timers.filter(o => o !== t); t.cb(); }
    const now = frames; frames = [];
    for (const cb of now) cb(clock);
    await setImmediate();
    for (const c of cast) { morph(c, clock); if (!got.ms) skinEffects(c, clock); }   // (once it's over, what a look does by itself doesn't count)
    painted = 0;
    env.ctx.onStage = true; drawStage(clock); env.ctx.onStage = false;
    for (const c of cast) drawCompanion(c, clock);
    env.ctx.onStage = true; drawStageFront(clock); env.ctx.onStage = false;
    fx.draw(clock);
    if (picturesMade !== counted) { got.pictures.push({ ms: clock - t0, count: picturesMade - counted }); counted = picturesMade; }
    assert.equal(env.ctx.kept.length, 0, 'the canvas is given back as it was');
    got.most = Math.max(got.most, painted);
    each(clock - t0, got);
  };
  try {
    while (!over && clock - t0 < Math.min(cut, 20000)) await frame();
    got.ms = clock - t0;
    if (cut < Infinity) {
      startRun(me);                                             // (the next frame ends the original run)
      if (interruption === 'held') me.held = true;
      if (interruption === 'removed') { cast.splice(cast.indexOf(me), 1); clearProps(me); }
    }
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
const OWN = ['moonbow', 'moonflowers'];
// She stands as she stood, and so do they.
function asBefore({ me, was, before, states }, said) {
  assert.deepEqual({ x: me.x, y: me.y, rot: me.rot, jump: me.jump, bob: me.bob, moving: !!me.moving, tint: me.tint ?? null, alpha: me.alpha, anchor: me.anchor },
    { x: was.x, y: was.y, rot: 0, jump: 0, bob: 0, moving: false, tint: null, alpha: 1, anchor: was.anchor }, said);
  poseAsBefore({ me, was, before, states }, said);
}
function poseAsBefore({ me, was, before, states }, said) {
  assert.deepEqual([me.rot, me.jump, me.bob, !!me.moving, me.tint ?? null, me.alpha, me.dest ?? null], [0, 0, 0, false, null, 1, null], said);
  for (const key of ['armL', 'armR', 'legs', 'eyes', 'grip', 'wrist', 'stride', 'variant']) assert.deepEqual(me.pose[key] || null, was.pose[key] || null, `${said}: ${key}`);
  states().forEach((state, i) => { const { look, ...rest } = state, { look: its, ...as } = before[i]; assert.deepEqual(rest, as, `${said}: the ${i + 1}. of them`); assert.equal(look, its, `${said}: its own colors`); });
}
const sceneNow = () => [...props].find(({ kind }) => kind === 'moonbow');

test('the hunt aims at the original spectators still present and lights only accepted strikes', async () => {
  let release, rings = [], glints = [];
  const got = await play({ screen: SCREENS[0], targets: 5, takes: (o, foes) => o !== foes[3], each: (ms, { foes }) => {
    const scene = sceneNow();
    if (scene?.still) {
      const left = cast.indexOf(foes[1]);
      if (left >= 0) cast.splice(left, 1);
      if (!foes[2].gen) startRun(foes[2]);
    }
    if (!scene || scene.loosed === Infinity) return;
    release ??= [...scene.ahead.map(q => q.o), ...scene.behind];
    rings = scene.rings;
    for (const prop of props) if (prop.kind === 'glint' && !glints.includes(prop)) glints.push(prop);
  } });
  const [main, left, busy, refused, stillWatching] = got.foes;
  assert.deepEqual(got.errors, []);
  assert.ok(release.includes(main) && release.includes(stillWatching));
  assert.ok(!release.includes(left) && !release.includes(busy));
  assert.deepEqual(new Set(got.struck.keys()), new Set([main, refused, stillWatching]));
  assert.deepEqual([rings.length, glints.length], [2, 2]);
});

test('the arrow crosses the high opponent and a hound reaches the spectator almost underneath', async () => {
  const contacts = new Map();
  const got = await play({ screen: SCREENS[0], place: 'high above', targets: 8, takes: o => {
    const scene = sceneNow(), a = scene.along(o.x), y = o.y - o.jump - (o.shape.bh + o.shape.leg) * o.s / 2;
    contacts.set(o, { error: Math.abs(scene.path.y(a) - y), hound: scene.behind.includes(o) });
    return true;
  } });
  assert.deepEqual(got.errors, []);
  const high = got.foes[0], low = got.foes[5];
  assert.ok(Math.abs(high.x - low.x) < 9 * high.s);
  assert.deepEqual(contacts.get(high), { error: 0, hound: false });
  assert.equal(contacts.get(low).hound, true);
  for (const [o, { error, hound }] of contacts) assert.ok(hound || error <= o.s);
});

test('night, hunt and impact stay above the dock, and the arrow pins foes at a screen or window edge', async () => {
  const screen = { ...SCREENS[0], S: 5 }, floor = 380;
  for (const [theirs, high] of [[15, undefined], [745, undefined], [532, 'up']]) {
    let stuck;
    const got = await play({ screen, floor, topRight: theirs + 3, place: [0.5, theirs / screen.W, high], each: () => {
      const scene = sceneNow();
      if (!stuck && scene?.wake && scene.arrow && !scene.arrow.ahead) stuck = scene.at(scene.arrow.a, scene.arrow.y);
    } });
    const [foe] = got.foes;
    assert.deepEqual(got.errors, []);
    assert.equal(env.ctx.stageBottom, floor);
    assert.ok(stuck.x > 0 && stuck.x < screen.W && Math.abs(stuck.x - foe.x) <= 3 * screen.S, JSON.stringify(stuck));
    if (high) assert.ok(stuck.x <= theirs + 3 && stuck.y <= foe.y, JSON.stringify(stuck));
  }
});

test('a startle never resets the wide eyes of a new run', async () => {
  let done = false;
  await play({ screen: SCREENS[0], place: 'close by', each: (ms, { me, foes: [foe] }) => {
    if (ms === 16) {
      startle(me);
      assert.equal(foe.pose.eyes, 'wide');
      startRun(foe);
      foe.pose.eyes = 'wide';
    }
    if (ms === 928) {
      assert.equal(foe.pose.eyes, 'wide');
      done = true;
    }
  } });
  assert.ok(done);
});

test('it is hers, and has a name', () => {
  assert.equal(designs.artemis.fight.ultra, 'moonbow');
  assert.equal(ability('moonbow').label, 'Moon bow');
});

for (const screen of SCREENS) for (const place of Object.keys(PLACES)) {
  test(`${screen.W} x ${screen.H}, ${place}: everyone is struck once, in time, by an arrow with room to fly, and nothing is left`, async t => {
    for (const targets of [1, 3, 8]) {
      const said = `${targets}, ${place}`, saw = { off: 0, long: 0, steep: 0, gap: Infinity };
      const got = await play({ screen, place, targets, each: (ms, { me, foes }) => {
        const scene = sceneNow();
        if (!scene?.O) return;
        if (scene.still) { saw.long = scene.arrow.long; saw.gap = scene.along(foes[0].x) - scene.arrow.a; saw.steep = scene.angle; saw.at = [me.x, me.y]; saw.moon = scene.O; }
        if (scene.loosed < Infinity && me.anchor === null) saw.off = Math.max(saw.off, -me.x, me.x - screen.W, -me.y, me.y - screen.H);
      } }), times = [...got.struck.values()];
      assert.deepEqual(got.errors, [], said);
      assert.equal(times.length, targets, said);
      assert.ok(times.every(t => t.length === 1), `${said}: each once`);
      const first = Math.min(...times.flat()), last = Math.max(...times.flat());
      assert.ok(got.ms >= 7000 && got.ms <= 9000, `${said}: ${got.ms} ms`);
      assert.ok(first > got.ms * 0.52 && last < got.ms * 0.8 && last - first < 600, `${said}: from ${first} to ${last} of ${got.ms}`);
      assert.ok(saw.gap > 0.04 * screen.W, `${said}: ${saw.gap} pixels from the arrow on the string to whom it is for`);
      assert.ok(saw.long > 0.2 * screen.W && Math.abs(saw.steep) < 0.6, `${said}: ${saw.long} long, ${saw.steep} down`);
      assert.ok(saw.off <= 0, `${said}: she is ${saw.off} pixels off the screen`);
      assert.deepEqual([got.left.filter(kind => OWN.includes(kind)), got.later, got.effects], [[], [], 0], said);
      asBefore(got, said);
      t.diagnostic(`${said}: struck from ${first} to ${last} of ${got.ms} ms, the arrow ${Math.round(saw.long)} long, at most ${got.most} squares and pictures in a frame`);
    }
  });
}

test('nobody to hit, in every outfit, and in a rage: it goes through all the same', async () => {
  const skins = Object.keys(designs.artemis.skins).map(skin => ({ skin })), hats = Object.keys(wardrobe(designs.artemis, 'head')).map(head => ({ head }));
  for (const options of [{ targets: 0 }, { evil: true }, ...skins, ...hats]) {
    const got = await play({ screen: SCREENS[0], ...options });
    assert.deepEqual([got.errors, got.later, got.struck.size], [[], [], options.targets ?? 1], JSON.stringify(options));
  }
});

test('the hunt releases its props when held or removed at each change of phase', async t => {
  const screen = SCREENS[0], moments = new Set();
  let last;
  await play({ screen, targets: 3, each: (ms, { me, struck }) => {
    const scene = sceneNow();
    if (!scene) return;
    const { moon, string, arrow, loosed, still, fawn } = scene;
    const phase = [!!me.anchor, me.pose.legs, me.pose.eyes, me.pose.grip, Math.round(moon.k * 6), moon.alpha,
      string > 0, string === 1, !!arrow, !!arrow?.ahead, loosed < Infinity, still, !!fawn, struck.size].join(',');
    if (phase !== last) moments.add(ms);
    last = phase;
  } });
  assert.ok(moments.size >= 20);
  t.diagnostic(`${moments.size} transition frames, with a hold and a removal on each`);
  for (const cut of moments) for (const interruption of ['held', 'removed']) {
    const { errors, left, later, effects, me } = await play({ screen, targets: 3, evil: true, cut, interruption });
    assert.deepEqual([errors, left.filter(kind => OWN.includes(kind)), later, effects, me.held], [[], [], [], 0, interruption === 'held'], `${interruption} at ${cut} ms`);
  }
});

for (const part of [0, 1, 2, 3]) test(`cut off at forty moments, it leaves nothing (${part + 1} of 4)`, async () => {
  for (let k = part; k < 40; k += 4) {
    const cut = 30 + k * 210, place = Object.keys(PLACES)[k % 8], got = await play({ screen: SCREENS[Math.floor(k / 4) % 2], place, targets: [1, 3, 8][k % 3], cut }), said = `after ${cut} ms, ${place}`, { me, was } = got;
    assert.deepEqual(got.errors, [], said);
    assert.ok([...got.struck.values()].every(t => t.length === 1), said);
    assert.deepEqual([got.left.filter(kind => OWN.includes(kind)), got.later, got.effects], [[], [], 0], said);
    // (Up in the air she stands on nothing, and falls from there by herself: comesDown in runtime/index.js.)
    if (me.anchor) asBefore(got, said); else { poseAsBefore(got, said); assert.ok(me.x > 0 && me.x < env.W && me.y > 0 && me.y <= env.H, `${said}: at ${me.x}, ${me.y}`); }
    assert.ok(me.anchor === was.anchor || me.anchor === null, said);
  }
});

test('the breath before the shot is one: nothing moves by itself, and nothing flies about', async () => {
  const seen = [];
  await play({ screen: SCREENS[1], each: (ms, { me }) => { const scene = sceneNow(); if (scene?.still) seen.push([ms, scene.clock, scene.moon.k, me.x, me.y, scene.arrow.a, scene.arrow.y, fx.count()]); } });
  assert.ok(seen.at(-1)[0] - seen[0][0] > 700, `${seen.length} frames`);
  const later = seen.filter(([ms]) => ms > seen[0][0] + 440);
  for (const [, ...what] of later) assert.deepEqual(what, later[0].slice(1));
  assert.equal(later[0].at(-1), 0, 'nothing in the air');
});

test('she lets go, and the arrow flies in the same moment and strikes; the hunt comes out of its trail and runs after it, past whoever is struck', async t => {
  for (const screen of SCREENS) for (const place of Object.keys(PLACES)) {
    const said = `${screen.W} x ${screen.H}, ${place}`, born = new Map(), past = new Map(), over = new Set(), low = new Set();
    let loosed, hit, tip = -Infinity, deepest = -Infinity;
    const got = await play({ screen, place, each: (ms, { foes, struck }) => {
      const scene = sceneNow();
      if (!scene || scene.loosed === Infinity) return;
      loosed ??= ms;
      const x = scene.path.points[1].a;
      if (struck.size) hit ??= ms;
      else {
        assert.ok(scene.arrow.k === 1 && scene.arrow.a > tip, `${said}: the arrow flies on in every frame, whole, until it strikes`);
        tip = scene.arrow.a;
      }
      for (let i = 0; i < 8; i++) {
        const q = scene.runner(i, clock);
        if (!q) continue;
        if (!born.has(i)) born.set(i, { ms, off: Math.abs(q.y - scene.path.y(q.a)), on: q.a > scene.O.a && q.a < x });
        if (q.a > x && !past.has(i)) { past.set(i, ms); (q.lane < 0 ? over : low).add(i); assert.ok(q.lane > 0 || q.y < scene.path.y(x), `${said}: over it`); }
        if (q.lane > 0 && q.a > x) deepest = Math.max(deepest, q.y);
      }
    } });
    assert.deepEqual(got.errors, [], said);
    assert.ok(hit - loosed <= 300, `${said}: struck ${hit - loosed} ms after the shot`);
    assert.equal(born.size, 8, `${said}: all of them`);
    for (const [i, { ms, off, on }] of born) assert.ok(ms > loosed + 100 && on && off < 0.03 * screen.H, `${said}: the ${i + 1}. comes ${ms - loosed} ms after the shot, ${off} pixels off the trail`);
    assert.ok(past.size === 8 && Math.min(...past.values()) > hit, `${said}: struck at ${hit}, and the first of the hunt is there at ${Math.min(...past.values())}`);
    assert.ok(over.size === 4 && low.size === 4 && deepest < screen.H, `${said}: ${[...over]} over it, ${[...low]} along the ground`);
    t.diagnostic(`${said}: struck ${hit - loosed} ms after the shot, the hunt goes by from ${Math.min(...past.values()) - hit} to ${Math.max(...past.values()) - hit} ms after that, over after ${got.ms} ms`);
  }
});

test('no animal of the hunt is ever ahead of the arrow while it flies, however long that takes', async t => {
  const places = { ...PLACES, 'at the very edge': [0.42, 1 - 15 / 760], 'at the very edge, mirrored': [0.58, 15 / 760] };
  for (const screen of SCREENS) for (const [targets, slips] of [[1], [3], [8], [1, ({ x, y }) => ({ x, y })]]) {
    const wrong = [], said = `${screen.W} x ${screen.H}, ${targets}${slips ? ' that got away' : ''}`;
    let closest = Infinity, seen = 0;
    for (const [place, where] of Object.entries(places)) {
      let tip = -Infinity;
      const got = await play({ screen, place: where, targets, slips, each: ms => {
        const scene = sceneNow();
        if (!scene?.arrow?.ahead || scene.loosed === Infinity) return;
        assert.ok(scene.arrow.a >= tip, `${place}: the arrow flies on`);
        tip = scene.arrow.a;
        for (let i = 0; i < 8; i++) {
          const q = scene.runner(i, clock);
          if (!q) continue;
          const { x, w } = scene.herd[q.kind][q.frame], ahead = q.a + (x + w) * scene.c * q.size - tip;
          assert.ok(Number.isFinite(ahead), 'measured');
          seen++;
          closest = Math.min(closest, -ahead);
          if (ahead > 0.01) wrong.push(`${place}: the ${i + 1}. is ${Math.round(ahead)} pixels ahead after ${ms} ms`);
        }
      } });
      assert.deepEqual(got.errors, [], place);
      assert.ok(tip > 0, `${place}: it was shot`);
    }
    assert.deepEqual(wrong, [], said);
    if (targets > 1 || slips) assert.ok(seen, 'the first of them come while it still flies');
    t.diagnostic(`${said}: ${seen ? `never closer than ${Math.round(closest)} pixels behind its tip` : 'none comes before it has struck'}`);
  }
});

test('the moon is as high as the screen, bends as she draws, and the night is never too dark', async () => {
  for (const screen of SCREENS) {
    darkest = 0;
    const steps = new Set();
    let high = 0, bent = Infinity;
    await play({ screen, each: () => { const scene = sceneNow(); if (!scene || scene.string < 1) return; const h = 2 * scene.horn(scene.moon.k).y; if (scene.loosed === Infinity) { steps.add(Math.round(scene.moon.k * 6)); high = Math.max(high, h); bent = Math.min(bent, h); } } });
    assert.ok(high > 0.9 * screen.H && high <= screen.H && bent < 0.9 * high && steps.size === 7, `${high} of ${screen.H}, bent ${bent}, in ${steps.size} drawings`);
    assert.ok(darkest > 0.2 && darkest < 0.334, `${darkest} dark`);
  }
});

test('what a frame costs, beside the storm of Ares', async t => {
  for (const screen of SCREENS) for (const targets of [1, 8]) {
    const mine = await play({ screen, targets }), his = await play({ who: 'ares', screen, targets });
    t.diagnostic(`${screen.W} x ${screen.H}, ${targets}: ${mine.most} squares and pictures at the worst moment, Ares ${his.most}; ${mine.ms} ms, Ares ${his.ms}`);
    assert.ok(mine.most < 3000 && mine.most < his.most * 1.2, `${mine.most} in a frame, Ares ${his.most}`);
  }
});

test('the first hunt prepares the moon, herd, arrow and flowers one picture at a time before drawing the bow', async t => {
  for (const screen of [...SCREENS, { W: 2560, H: 1440, S: 5 }]) {
    const got = await play({ screen, targets: 8 });
    const total = got.pictures.reduce((sum, { count }) => sum + count, 0), peak = Math.max(...got.pictures.map(({ count }) => count));
    t.diagnostic(`${screen.W} × ${screen.H}: ${total} pictures over ${got.pictures.length} frames, at most ${peak} per frame, last at ${got.pictures.at(-1)?.ms} ms`);
    assert.deepEqual(got.errors, []);
    assert.equal(total, 28);
    assert.ok(peak === 1 && got.pictures.at(-1).ms < 1700);
  }
});
