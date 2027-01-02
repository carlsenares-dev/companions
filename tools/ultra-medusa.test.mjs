// Medusa's still life (engine/abilities/stonestill.js) by itself, on a pretend screen: whoever it is for is struck once, wherever they stand; each way it
// can go is played; it is only as dark as it may be, and nothing flickers; and cut short at any moment it leaves nothing behind. And the stone
// itself (petrify.js), on everybody there is.
//   node --test tools/ultra-medusa.test.mjs
import assert from 'node:assert/strict';
import test from 'node:test';
import { BoundsCanvas, BoundsContext } from './lib/bounds-canvas.mjs';
import { designs, ids } from './lib/live.mjs';
import { testDesign } from './skin/test-design.mjs';

globalThis.document = { createElement: () => new BoundsCanvas() };
const { makeStage, crooked, props, cast, fx, ability, loadAbilities, env, Cancelled } = await import('./lib/pretend-stage.mjs');
const { rigOf, spanOf } = await import('../engine/companion.js');
const { colorOf } = await import('../engine/pixels.js');
const { clearProps } = await import('../engine/stage.js');
const { startRun } = await import('../engine/core.js');
const { skinsFor } = await import('../engine/skins.js');
const { petrify } = await import('../engine/abilities/petrify.js');
const skin = testDesign('gardener');
await loadAbilities({ ...designs, [skin.id]: skin });
const move = ability('stonestill');

// What is drawn on the screen itself: its rectangles ([x, y, w, h, color, alpha]), since the frame began.
const NIGHT = '#0C1311';
let painted = [];
class Watched extends BoundsContext {
  fillRect(x, y, w, h) { if (!this.matrix[1] && !this.matrix[2]) painted.push([...this.box(x, y, w, h), this.fillStyle, this.globalAlpha]); super.fillRect(x, y, w, h); }
  // (What was made for another kind of canvas counts as nothing here. Pieces of the dark come as one picture over all of the screen.)
  drawImage(image, ...to) {
    if (!image.getContext('2d').bounds) return;
    if (to.length === 4 && to[2] >= 0.9 * env.W && to[3] >= 0.9 * env.H) painted.push([...to, NIGHT, this.globalAlpha]);
    super.drawImage(image, ...to);
  }
  reset() { painted = []; super.reset(); }
}
class Screen extends BoundsCanvas { constructor() { super(); this.ctx = Object.preventExtensions(new Watched(this)); this.width = this.height = 300; } }

const SIZES = { '1920 by 1080': { w: 384, h: 216, s: 5 }, '760 by 480': { w: 253, h: 160, s: 3 }, '760 by 480, large': { w: 152, h: 96, s: 5 } };
// Where she stands and the others ([along the screen, how high up, of the screen]).
const PLACES = { 'on the right': [0.3, [[0.7]]], 'on the left': [0.75, [[0.25]]], 'close by': [0.5, [[0.57]]], 'in the same place': [0.5, [[0.5]]], 'at the edge': [0.4, [[0.96]]], 'on a window': [0.3, [[0.7, 0.45]]],
  'right under the top': [0.3, [[0.7, 0.74]]], three: [0.45, [[0.75], [0.1], [0.6, 0.4]]], eight: [0.5, [[0.08], [0.2], [0.33], [0.66], [0.78], [0.9], [0.25, 0.5], [0.72, 0.5]]] };
const WHO = ['clawd', 'duck', 'terminal', 'ghost', 'cerberus', 'bee', 'zeus', 'snail'];
const OWN = /^(gorgon|petrified|stone|rubble|splinter|butterfly|item)/;
const half = me => Math.max(...spanOf(me).map(Math.abs)) * me.s;

// One of them. each(saw) is asked in every frame; true ends it. how: what slips answers; refuse: who can't be struck (its number).
async function play(size, where, { how, refuse = -1, who = WHO, each = () => {}, cut = Infinity, seed = '' } = {}) {
  const { w, h } = SIZES[size], [x, others] = PLACES[where], windows = others.flatMap(([at, up], i) => (up ? [{ id: `w${i}`, x1: Math.max(0, at - 0.13) * w, x2: Math.min(1, at + 0.13) * w, rise: up * h }] : []));
  const stage = makeStage({ ...SIZES[size], canvas: new Screen(), seed: `${size} ${where} ${seed}`, windows });
  const me = stage.add(designs.medusa, 'floor', x * w), foes = others.map(([at, up], i) => stage.add(designs[who[i % who.length]], up ? `w${i}` : 'floor', at * w));
  for (const o of cast) o.auraNext = Array(9).fill(Infinity);
  const saw = { stage, me, foes, struck: new Map(), asked: [], back: 0, dark: [], over: null, t: 0 };
  try {
    await stage.play(200);
    const t0 = stage.now(), before = foes.map(o => JSON.stringify([o.x, o.y, o.jump, o.pose]));
    let ended = false;
    const job = stage.run(me, async g => {
      const strike = foe => { saw.struck.set(foe, [...(saw.struck.get(foe) ?? []), stage.now() - t0]); return foes.indexOf(foe) !== refuse; };
      strike.back = one => { assert.equal(one, me); saw.back++; };
      strike.claim = foe => { assert.ok(foes.includes(foe) && !(saw.claims ??= new Set()).has(foe), 'said once'); saw.claims.add(foe); };
      await move.ultra(g, [...foes], strike, how && ((foe, ms) => { saw.asked.push([stage.now() - t0, ms]); saw.blow = stage.now() - t0 + ms; return how(foe, saw); }));
      saw.over = stage.now() - t0;
    });
    job.then(() => { ended = true; });
    await stage.play(20000, () => {
      saw.t = stage.now() - t0;
      saw.dark.push(Math.max(0, ...painted.filter(([, , , , color]) => color === NIGHT).map(q => q[5])));
      if (saw.t >= cut) { me.gen++; return true; }
      return each(saw) === true || saw.over !== null || stage.errors.length > 0;
    });
    assert.ok(await stage.play(3000, () => ended), 'it ends');
    saw.first = [...props].filter(p => OWN.test(p.kind)).map(p => p.kind);
    saw.veils = cast.filter(o => o.veil).length;
    saw.changed = foes.map((o, i) => JSON.stringify([o.x, o.y, o.jump, o.pose]) !== before[i]);
    saw.crooked = [crooked(me), ...foes.filter(o => !saw.struck.has(o) && !o.held && o.gen < 2).map(crooked)].flat();
    await stage.play(900, () => !(props.size + fx.count()));
    saw.left = [...props].map(p => p.kind); saw.sparks = fx.count();
    assert.deepEqual(stage.errors.filter(e => !(e instanceof Cancelled)).map(e => e.stack ?? String(e)), []);
    return saw;
  } finally { stage.done(); }
}

for (const size of Object.keys(SIZES)) test(`everyone is struck once, in time, and stands by himself afterwards: ${size}`, async t => {
  for (const where of Object.keys(PLACES)) {
    const said = `${where}, ${size}`, tops = [], saw = await play(size, where, { each: ({ foes }) => { for (const o of foes) if (o.veil && o.bbox) tops.push(o.bbox.t); } });
    const hits = [...saw.struck.values()].flat();
    assert.deepEqual(saw.foes.map(o => saw.struck.get(o)?.length), saw.foes.map(() => 1), said);
    assert.ok(saw.over >= 8000 && saw.over <= 11500, `${said}: ${saw.over} ms`);
    assert.ok(Math.min(...hits) > 0.6 * saw.over && Math.max(...hits) < saw.over - 1000, `${said}: struck at ${hits} of ${saw.over} ms`);
    assert.deepEqual([saw.first, saw.veils, saw.left, saw.sparks, saw.crooked], [[], 0, [], 0, []], said);
    assert.ok(Math.min(...tops) >= -2 * env.S, `${said}: a statue up to ${Math.min(...tops)}`);
    for (const o of saw.foes) if (where !== 'eight' && Math.abs(o.y - saw.me.y) < 5) assert.ok(Math.abs(o.x - saw.me.x) > half(o) + half(saw.me) - 2 * env.S, `${said}: she stands in ${o.design.id}`);
    t.diagnostic(`${said}: ${Math.round(saw.over)} ms, struck at ${hits.map(Math.round)}`);
  }
});

test('a third darker at most, and nothing flickers: it gets dark once and light once', async () => {
  for (const where of ['on the right', 'eight']) {
    const { dark } = await play('1920 by 1080', where), turns = dark.filter((v, i) => i > 1 && (v - dark[i - 1]) * (dark[i - 1] - dark[i - 2]) < 0).length;
    assert.ok(Math.max(...dark) > 0.2 && Math.max(...dark) <= 1 / 3, `${where}: ${Math.max(...dark)}`);
    assert.ok(turns <= 1, `${where}: lighter and darker again ${turns} times`);
    assert.ok(dark.every((v, i) => !i || Math.abs(v - dark[i - 1]) < 0.05), `${where}: never at once`);
  }
});

test('the statue stands still, and so does everything else before the crack', async () => {
  let still = 0, moved = 0, was = null;
  await play('1920 by 1080', 'on the right', { each({ foes: [foe], me }) {
    const stone = [...props].find(p => p.kind === 'petrified'), now = stone?.level === 1 && !stone.cracks ? JSON.stringify(foe.veil(foe.rig, 0)) : null;
    if (now && was) { if (now === was) still++; else moved++; }
    was = now;
    if (stone?.level === 1 && me.pose.pace === 0) assert.equal(me.pose.variant === 'hiss', false);
  } });
  assert.ok(still > 80 && !moved, `${still} the same, ${moved} another`);
});

test('it climbs: never down again, from the feet up, slower in between, and the other one fights it', async () => {
  const levels = [], arms = new Set(), turns = new Set();
  await play('1920 by 1080', 'on the right', { who: ['zeus'], each({ foes: [foe] }) {
    const stone = [...props].find(p => p.kind === 'petrified');
    if (!stone?.level || stone.level >= 1) return;
    levels.push(stone.level); arms.add(Math.round(10 * foe.pose.armR)); turns.add(Math.round(50 * foe.rot));
    const layers = foe.veil(foe.rig, 0), grey = layers.flatMap(l => l.px ?? []).filter(q => /^#/.test(q[2])).map(q => q[1]);
    if (stone.level > 0.2 && stone.level < 0.5) assert.ok(Math.min(...grey) > foe.rig.top + 0.2 * (foe.rig.bottom - foe.rig.top), 'not at the head yet');
  } });
  assert.ok(levels.length > 60 && levels.every((v, i) => !i || v >= levels[i - 1]), 'up and up');
  assert.ok(levels.filter((v, i) => i && v === levels[i - 1]).length > 10, 'it is held up twice');
  assert.ok(arms.size > 8 && turns.size > 2, 'arms and a tug at the feet');
});

// ---------- it doesn't hit ----------
const stays = how => foe => (foe ? { x: foe.x, y: foe.y, how } : how);
for (const how of ['dodged', 'blocked', 'returned']) test(`told that it is ${how}: nobody is struck, and it is over soon`, async () => {
  for (const size of Object.keys(SIZES)) for (const where of ['on the right', 'on the left', 'close by', 'at the edge', 'on a window']) for (const who of [['ares'], ['athena'], ['zeus'], ['aphrodite']]) {
    const said = `${how}, ${where}, ${size}, ${who}`;
    let touched = 0, shadow = null;
    const saw = await play(size, where, { how: stays(how), who, each({ foes: [foe] }) {
      if (foe.veil) touched++;
      const block = [...props].find(p => p.kind === 'stoneBlock');
      if (block && foe.bbox) shadow = Math.abs(block.x - foe.x) / env.S;
    } }), none = [[], 0, [], 0, []];
    assert.deepEqual([saw.struck.size, touched, saw.asked.length, saw.back], [0, 0, 1, how === 'returned' ? 1 : 0], said);
    assert.ok(saw.asked[0][1] >= 350, `${said}: ${saw.asked[0][1]} ms`);
    assert.deepEqual([saw.first, saw.veils, saw.left, saw.sparks, saw.crooked], none, said);
    if (how === 'returned') assert.ok(saw.over - saw.blow < 6500, `${said}: over after ${saw.over - saw.blow}`);
    else { assert.ok(saw.over - saw.blow <= 1220, `${said}: over after ${saw.over - saw.blow}`); assert.ok(shadow > 8, `${said}: the shadow is ${shadow} from it`); }
  }
});

test('sent back it is she who turns to stone, from below, and her snakes last', async () => {
  let body = 0, hair = 0, whole = 0, early = 0;
  await play('1920 by 1080', 'on the right', { how: stays('returned'), who: ['athena'], each({ me }) {
    const stone = [...props].find(p => p.kind === 'petrified');
    if (!stone) return;
    if (stone.level < 1) { body++; if (stone.late) early++; } else if (stone.late < 1) hair++; else whole++;
    if (stone.level === 1 && stone.late > 0.3 && stone.late < 0.7) {
      const px = me.veil(me.rig, 0).flatMap(l => l.px ?? []), snakes = px.filter(q => q[2] === '@G' || q[2] === '@H');
      assert.ok(snakes.length > 5, 'some of her snakes are still alive');
      assert.ok(!px.some(q => q[2] === '@S' || q[2] === '@B' || q[2] === '@K'), 'and the rest of her is stone');
    }
  } });
  assert.ok(body > 60 && hair > 40 && whole > 30 && !early, `${[body, hair, whole, early]}`);
});

test('one that has got away is left alone, and only its shadow is stone, where it stood', async () => {
  for (const size of Object.keys(SIZES)) for (const where of ['on the right', 'on the left', 'at the edge', 'on a window']) {
    let was = null, other = 0, at = null;
    const now = foe => JSON.stringify([foe.x, foe.y, foe.jump, foe.rot, foe.pose, !!foe.veil]);
    const saw = await play(size, where, { who: ['hermes'], how(foe, saw) {
      saw.place = { x: foe.x, y: foe.y };
      Object.assign(foe, { x: foe.x < env.W / 2 ? env.W * 0.95 : env.W * 0.05, y: 70, moving: true, anchor: null });
      was = now(foe);
      return saw.place;
    }, each({ foes: [foe] }) {
      if (was && now(foe) !== was) other++;
      at ??= [...props].find(p => p.kind === 'stoneBlock') ?? null;
    } });
    assert.deepEqual([saw.struck.size, other, at?.x, at?.y], [0, 0, saw.place.x, saw.place.y], `${where}, ${size}`);
    assert.ok(saw.over - saw.blow <= 1220, `${where}, ${size}: over after ${saw.over - saw.blow}`);
    assert.deepEqual([saw.first, saw.left, saw.sparks], [[], [], 0]);
  }
});

test('its ways out are as an attack says them', () => {
  const stage = makeStage({ ...SIZES['1920 by 1080'] });
  try {
    const me = stage.add(designs.medusa, 'floor', 100), foe = stage.add(designs.ares, 'floor', 250), ways = move.clear(me, foe);
    assert.ok(ways.length > 1 && ways.every(({ side, over = 0, after = 0 }) => [-1, 0, 1].includes(side) && over >= 0 && after >= 0 && after < 1200));
    assert.equal(ways[0].side, 1);
  } finally { stage.done(); }
});

test('somebody saves it: no blow, and it stands there as before', async () => {
  for (const where of ['on the right', 'three']) {
    const saw = await play('760 by 480', where, { refuse: 0 });
    assert.deepEqual([...saw.struck.values()].map(list => list.length), saw.foes.map(() => 1));
    assert.deepEqual(crooked(saw.foes[0]).filter(s => s !== 'shape'), [], where);
  }
});

test('one that is picked up, or has something else to do, is out of the stone with the next picture, and nobody touches it again', async () => {
  for (const held of [true, false]) for (const when of [2100, 2600, 3500, 4600, 5600, 6400, 7000]) for (const where of ['on the right', 'three']) {
    let was = null, wrong = 0;
    const now = foe => JSON.stringify([foe.x, foe.y, foe.jump, foe.rot, foe.pose, foe.tint]);
    const saw = await play('1920 by 1080', where, { each({ foes: [foe], t }) {
      if (was === null && t >= when) { startRun(foe); foe.held = held; Object.assign(foe, { x: 400, y: 300, jump: 3, rot: 0.3, anchor: null, moving: true }); was = now(foe); } else if (was && (now(foe) !== was || foe.veil)) wrong++;
    } });
    assert.equal(wrong, 0, `${held}, ${when}, ${where}`);
    assert.equal(saw.struck.size, saw.foes.length - 1);
    assert.deepEqual([saw.first, saw.left, saw.sparks], [[], [], 0], `${held}, ${when}, ${where}`);
  }
});

test('cut short at forty moments, in each way it can go, nothing stays', async () => {
  const ways = { hits: [undefined, 'three', 9600], dodged: [stays('dodged'), 'on the right', 3300], returned: [stays('returned'), 'on the left', 7600] };
  for (const [name, [how, where, long]] of Object.entries(ways)) for (let k = 0; k < 40; k++) {
    const cut = 30 + k * (long - 30) / 40, said = `${name}, cut after ${Math.round(cut)} ms`, saw = await play('760 by 480', where, { how, cut, who: ['ares', 'ghost', 'duck'] });
    assert.deepEqual([saw.first, saw.veils, saw.left, saw.sparks], [[], 0, [], 0], said);
    assert.ok(saw.foes.every(o => saw.struck.has(o) || (!o.jump && !o.rot && o.pose.eyes === 'center')), said);
  }
});

test('everybody can be turned to stone, can cover its eyes and can send it back', async () => {
  const ways = [undefined, stays('dodged'), stays('returned')];
  for (const [i, id] of ids.entries()) if (id !== 'medusa') {
    const how = ways[i % 3], saw = await play('1920 by 1080', 'on the right', { how, who: [id] }), said = `${id}, ${how?.() ?? 'hit'}`;
    assert.deepEqual([saw.struck.size, saw.first, saw.veils, saw.left, saw.sparks, saw.crooked], [how ? 0 : 1, [], 0, [], 0, []], said);
  }
});

// ---------- the stone itself ----------
const grey = color => { const [r, g, b] = [1, 3, 5].map(i => parseInt(color.slice(i, i + 2), 16)); return Math.max(r, g, b) - Math.min(r, g, b) <= 20; };
const inkOf = (me, layers) => layers.flatMap((l, i) => (l.px ?? l.limb.px).map(q => [i, q[0], q[1], colorOf(q[2], q[0], q[1], 0, me.look, q[3])]));
test('on everybody, in every look and skin: as much of it as there was, all of it grey at the end, and off again as if nothing had been', () => {
  const stage = makeStage({ w: 200, h: 120, s: 4 });
  try {
    for (const design of [...ids.map(id => designs[id]), skin]) for (const look of [null, ...Object.keys(design.skins ?? {})]) for (const pose of [{}, { armL: 'up', armR: 1.1, eyes: 'wide' }]) {
      const me = stage.add(design, 'floor', 100, { skin: look ?? undefined }), said = `${design.id}, ${look}`;
      Object.assign(me.pose, pose);
      const rig = rigOf(me, 1000), was = JSON.stringify([me.x, me.y, me.jump, me.rot, me.pose, me.tint]), plain = inkOf(me, rig.layers ?? [{ px: rig.px }]);
      const stone = petrify(me), seen = [];
      for (const level of [0, 0.3, 0.6, 1]) {
        stone.level = level;
        const all = inkOf(me, me.veil(rig, 1000) ?? rig.layers ?? [{ px: rig.px }]);
        assert.deepEqual(all.map(q => q.slice(0, 3)), plain.map(q => q.slice(0, 3)), said);
        seen.push(all.filter((q, i) => q[3] !== plain[i][3]).length);
        if (level === 1) assert.ok(all.every(q => grey(q[3]) || (q[3].length === 9 && parseInt(q[3].slice(7), 16) < 48)), `${said}: all stone`);
      }
      assert.ok(seen[0] === 0 && seen[1] > 0 && seen[1] < seen[2] && seen[2] <= seen[3] + 2, `${said}: ${seen}`);
      stone.plinth(12); stone.crackAt(me.x, me.y); stone.cracks = 1;
      me.veil(rig, 1000);
      assert.ok(stone.fall() && stone.fall() === null, 'once');
      assert.deepEqual([me.veil ?? null, JSON.stringify([me.x, me.y, me.jump, me.rot, me.pose, me.tint]), [...props].some(p => p.kind === 'petrified')], [null, was, false], said);
      cast.length = 0; props.clear();
    }
  } finally { stage.done(); }
});

test('whoever takes its thing away, or the one in it, ends it', () => {
  const stage = makeStage({ w: 200, h: 120, s: 4 });
  try {
    const me = stage.add(designs.clawd, 'floor', 100), by = stage.add(designs.medusa, 'floor', 60), rig = rigOf(me, 1000);
    for (const end of [() => clearProps(by), () => startRun(me), () => { me.held = true; }]) {
      const stone = petrify(me, { owner: by });
      stone.level = 0.7;
      assert.ok(me.veil(rig, 1000) && stone.on);
      end();
      assert.equal(me.veil(rig, 1000), null);
      assert.deepEqual([me.veil ?? null, stone.on, props.has(stone)], [null, false, false]);
      me.held = false;
    }
  } finally { stage.done(); }
});
